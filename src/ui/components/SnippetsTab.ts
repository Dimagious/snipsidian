import { App, Notice, ToggleComponent, setIcon } from "obsidian";
import type SnipSidianPlugin from "../../main";
import { isCodeGroup, withCodeGroup } from "../../store/code-groups";
import { splitKey, slugifyGroup } from "../../store/keys";
import { dropEmptyCodeGroups, forgetDeletedGroup, GroupManager, hasPatternRulesIn, renameGroupInSettings } from "../utils/group-utils";
import { UIStateManager } from "../utils/ui-state";
import { renderPlaceholderHint } from "../utils/placeholder-hint";
import { AddSnippetModal, ConfirmModal, FixTriggersModal, GroupPickerModal, SELECTION_TRIGGER_HINT, TextPromptModal, type SnippetOpResult } from "./Modals";
import { applyAddSnippet, planEditSnippet } from "../../core/snippet-ops";
import { commitSnippets } from "../../core/commit-snippets";
import { isSelectionTrigger, normalizeTrigger } from "../../engine/triggers";
import {
    applyDeadTriggerRenames,
    planDeadTriggerFix,
    validateDeadTriggerRenames,
} from "../../core/fix-dead-triggers";
import { sanitizeForNotice } from "../../shared/notice-text";

export class SnippetsTab {
    private groupManager: GroupManager;
    private uiState: UIStateManager;
    /** Cached root for re-renders triggered outside `render()` (e.g. after
     *  a modal resolves). Re-renders always target the list container,
     *  never the whole tab — the toolbar/heading stay mounted. */
    private listEl: HTMLElement | null = null;
    /** Search input is read by the list renderer for the result-count
     *  badge (B-099). Re-renders never recreate it, so focus and cursor
     *  position survive typing. */
    private searchInput: HTMLInputElement | null = null;
    /** Result-count badge — shown only when search is non-empty. */
    private countBadge: HTMLSpanElement | null = null;
    /** Bulk bar wrapper — toggled by selection state, never re-mounted. */
    private bulkBar: HTMLElement | null = null;
    /** B-052: persist the count span so we update its text in place
     *  rather than empty()+recreate on every checkbox toggle. */
    private bulkBarCountEl: HTMLSpanElement | null = null;
    /** B-183: host for the "can't be typed" warning; refreshed in place. */
    private fixWarningEl: HTMLElement | null = null;

    constructor(
        private app: App,
        private plugin: SnipSidianPlugin,
    ) {
        this.groupManager = new GroupManager();
        this.uiState = new UIStateManager(this.plugin.settings, () => this.plugin.saveSettings());
    }

    render(root: HTMLElement) {
        root.empty();

        // No redundant page heading (AUDIT X3 / redesign principle
        // "say it once") — the active tab button already says
        // "Snippets", and the tabpanel carries
        // `aria-labelledby="snipsy-tab-snippets"` (SettingsTab.ts),
        // so screen-reader users still get an accessible name for
        // this region without a duplicate heading.
        const wrap = root.createDiv({ cls: "snipsy-snippet-list" });

        this.fixWarningEl = wrap.createDiv({ cls: "snipsy-fix-warning-host" });
        this.renderFixWarning();
        this.renderToolbar(wrap);
        this.renderBulkBar(wrap);

        this.listEl = wrap.createDiv({ cls: "snippet-list" });
        this.renderList();
    }

    /**
     * B-183: muted callout when stored triggers contain `:` (unreachable,
     * `:` is a separator). Hidden when there are none. The Fix button
     * opens a preview; nothing is written until Apply.
     */
    private renderFixWarning(): void {
        const host = this.fixWarningEl;
        if (!host) return;
        host.empty();
        const plan = planDeadTriggerFix(this.plugin.settings.snippets);
        if (plan.dead.length === 0) return;

        const box = host.createDiv({
            cls: "snipsy-fix-warning",
            attr: { role: "status" },
        });
        const n = plan.dead.length;
        const head = box.createDiv({ cls: "snipsy-fix-warning-head" });
        head.createSpan({
            text: `${n} snippet${n === 1 ? "" : "s"} can't be typed: ${n === 1 ? "its trigger contains a colon" : "their triggers contain colons"}`,
        });
        if (plan.renames.length > 0) {
            const btn = head.createEl("button", {
                cls: "snippet-action",
                text: "Fix triggers",
                attr: { type: "button" },
            });
            btn.addEventListener("click", () => this.openFixTriggers());
        }
        const shown = plan.dead.slice(0, 5);
        const list = box.createDiv({ cls: "snipsy-fix-warning-list" });
        list.setText(
            shown.join(", ") + (plan.dead.length > shown.length ? ` and ${plan.dead.length - shown.length} more` : ""),
        );
    }

    private openFixTriggers(): void {
        const plan = planDeadTriggerFix(this.plugin.settings.snippets);
        if (plan.renames.length === 0) {
            this.renderFixWarning();
            new Notice("No triggers to fix");
            return;
        }
        new FixTriggersModal(this.app, {
            renames: plan.renames,
            skipped: plan.skipped,
            onApply: () => this.applyFixTriggers(),
        }).open();
    }

    private async applyFixTriggers(): Promise<void> {
        const current = this.plugin.settings.snippets;
        // Re-plan at apply time: the library may have changed since the preview.
        const plan = planDeadTriggerFix(current);
        if (plan.renames.length === 0) {
            this.renderFixWarning();
            new Notice("No triggers to fix");
            return;
        }

        const gate = validateDeadTriggerRenames(current, plan.renames);
        if (!gate.ok) {
            new Notice(`Cannot fix triggers: ${sanitizeForNotice(gate.error)}`);
            return;
        }
        try {
            // B-181: rolls the in-memory map back if the save rejects.
            await commitSnippets(
                this.plugin.settings,
                applyDeadTriggerRenames(current, plan.renames),
                () => this.plugin.saveSettings(),
            );
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Fix failed: ${sanitizeForNotice(message)}`);
            return;
        }
        // Selection and the inline-edit pointer hold old keys: remap the
        // selection through the rename map, drop an edit on a vanished key.
        const renamed = new Map(plan.renames.map((r) => [r.from, r.to]));
        const selected = this.uiState.getSelected();
        for (const key of Array.from(selected)) {
            const to = renamed.get(key);
            if (to !== undefined) {
                selected.delete(key);
                selected.add(to);
            }
        }
        this.discardEditIfMissing();
        const skipped = plan.skipped.length > 0 ? `, skipped ${plan.skipped.length}` : "";
        new Notice(`Fixed ${plan.renames.length} trigger${plan.renames.length === 1 ? "" : "s"}${skipped}`);
        this.renderList();
        this.updateBulkBar();
    }

    private renderToolbar(root: HTMLElement) {
        const toolbar = root.createDiv({ cls: "snipsy-snippet-toolbar" });

        // Search input — wrapped in `.snipsy-search` so the icon overlays
        // correctly (the icon is absolutely positioned inside the wrapper).
        const searchWrap = toolbar.createDiv({ cls: "snipsy-search" });
        const iconEl = searchWrap.createSpan({ cls: "snipsy-search-icon" });
        setIcon(iconEl, "search");

        const input = searchWrap.createEl("input", {
            type: "text",
            attr: {
                placeholder: "Filter triggers or replacements",
                "aria-label": "Filter snippets",
            },
        });
        input.value = this.uiState.getSearchQuery();
        input.addEventListener("input", () => {
            this.uiState.setSearchQuery(input.value);
            this.renderList(false);
        });
        this.searchInput = input;

        // Result-count badge (B-099/F5g). Lives inside the search
        // field itself, like a search suffix, so the toolbar doesn't
        // shift while typing (mockup: "the match count moves inside
        // the search field on the right"). Hidden by default; the
        // list renderer fills it in when there's a non-empty query.
        this.countBadge = searchWrap.createSpan({ cls: "snipsy-filter-count is-hidden" });

        // Select and Expand-all are clickable icons with tooltips
        // (owner decision #2), not text buttons — `setIcon` + an
        // `aria-label`/`title` tooltip carries the meaning instead of
        // visible text, matching the "Select" chip in Obsidian's own
        // Hotkeys/Community-plugins lists.
        const selBtn = toolbar.createEl("button", {
            cls: "snippet-icon-action",
            attr: { type: "button" },
        });
        setIcon(selBtn, "list-checks");
        this.refreshSelectionButton(selBtn);
        selBtn.addEventListener("click", () => {
            const next = !this.uiState.getSelectionMode();
            this.uiState.setSelectionMode(next);
            if (!next) this.uiState.setSelected(new Set());
            this.refreshSelectionButton(selBtn);
            this.renderList();
        });

        const expandBtn = toolbar.createEl("button", {
            cls: "snippet-icon-action",
            attr: { type: "button" },
        });
        setIcon(expandBtn, "unfold-vertical");
        this.refreshExpandButton(expandBtn);
        expandBtn.addEventListener("click", () => {
            const groups = this.groupManager.allGroupsFrom(this.plugin.settings.snippets);
            const allOpen =
                groups.length > 0 &&
                groups.every((g) => this.uiState.loadOpenState(g, false));
            const target = !allOpen;
            for (const g of groups) {
                this.uiState.setGroupOpen(g, target);
            }
            this.refreshExpandButton(expandBtn);
            this.renderList();
        });

        // Single primary CTA. Plain `.mod-cta` class wires it to the
        // accent color via the scoped stylesheet.
        const addBtn = toolbar.createEl("button", {
            cls: "snippet-action mod-cta",
            text: "Add snippet",
            attr: { type: "button" },
        });
        addBtn.addEventListener("click", () => this.showAddSnippetModal());
    }

    private refreshSelectionButton(btn: HTMLButtonElement) {
        const active = this.uiState.getSelectionMode();
        const label = active ? "Done selecting" : "Select snippets";
        btn.setAttr("aria-label", label);
        btn.setAttr("title", label);
        btn.setAttr("aria-pressed", active ? "true" : "false");
        btn.toggleClass("is-active", active);
    }

    private refreshExpandButton(btn: HTMLButtonElement) {
        const groups = this.groupManager.allGroupsFrom(this.plugin.settings.snippets);
        const allOpen =
            groups.length > 0 &&
            groups.every((g) => this.uiState.loadOpenState(g, false));
        const label = allOpen ? "Collapse all" : "Expand all";
        btn.setAttr("aria-label", label);
        btn.setAttr("title", label);
    }

    private renderBulkBar(root: HTMLElement) {
        // Sticky bar lives above the list. Hidden when nothing's selected
        // so it never wastes vertical space (designer Q3).
        //
        // B-088: aria-live="polite" so AT users hear "3 selected" /
        // "5 selected" announced as the count changes — without
        // moving keyboard focus.
        this.bulkBar = root.createDiv({
            cls: "snipsy-bulk-bar is-hidden",
            attr: { "aria-live": "polite", "aria-atomic": "true" },
        });
    }

    private updateBulkBar() {
        if (!this.bulkBar) return;
        const count = this.uiState.getSelected().size;
        const visible = this.uiState.getSelectionMode() && count > 0;
        this.bulkBar.toggleClass("is-hidden", !visible);

        // B-052: if the bar is already built, just update the count
        // text in place — empty()+recreate on every checkbox toggle
        // produced a visible flicker on the count and re-allocated
        // the buttons' event listeners every time.
        if (this.bulkBarCountEl && this.bulkBar.children.length > 0) {
            this.bulkBarCountEl.setText(`${count} selected`);
            return;
        }

        this.bulkBar.empty();
        if (!visible) return;

        this.bulkBarCountEl = this.bulkBar.createSpan({
            text: `${count} selected`,
        });

        const moveBtn = this.bulkBar.createEl("button", {
            cls: "snippet-action",
            text: "Move to group",
            attr: { type: "button" },
        });
        moveBtn.addEventListener("click", () => {
            const groups = this.groupManager.allGroupsFrom(this.plugin.settings.snippets);
            const modal = new GroupPickerModal(this.app, {
                title: "Move to group:",
                groups,
                allowUngrouped: true,
            });
            modal.onSubmit = (targetGroup) => {
                if (targetGroup === null) return;
                void this.moveSelectedSnippets(targetGroup);
            };
            modal.open();
        });

        const deleteBtn = this.bulkBar.createEl("button", {
            cls: "snippet-action mod-warning",
            text: "Delete",
            attr: { type: "button" },
        });
        deleteBtn.addEventListener("click", () => {
            const n = this.uiState.getSelected().size;
            const modal = new ConfirmModal(this.app, {
                title: "Delete snippets",
                message: `Delete ${n} snippet(s)?`,
                confirmText: "Delete",
                danger: true,
                onConfirm: async () => {
                    const leftGroups = new Set<string>();
                    for (const key of this.uiState.getSelected()) {
                        leftGroups.add(splitKey(key).group);
                        delete this.plugin.settings.snippets[key];
                    }
                    dropEmptyCodeGroups(this.plugin.settings, leftGroups);
                    await this.plugin.saveSettings();
                    this.uiState.setSelected(new Set());
                    this.discardEditIfMissing();
                    this.renderList();
                    new Notice(`Deleted ${n} snippet(s).`);
                },
            });
            modal.open();
        });

        const clearBtn = this.bulkBar.createEl("button", {
            cls: "snippet-action",
            text: "Clear",
            attr: { type: "button" },
        });
        clearBtn.addEventListener("click", () => {
            this.uiState.setSelected(new Set());
            this.updateBulkBar();
            this.renderList();
        });
    }

    /** `refreshWarning` is false only for the per-keystroke search filter:
     *  the dead-trigger plan does not depend on the filter, and replanning
     *  (sort + validate) on every keystroke is wasted work. Every other
     *  caller is a mutation or toggle, so the warning stays in sync. */
    private renderList(refreshWarning = true) {
        if (!this.listEl) return;
        if (refreshWarning) this.renderFixWarning();
        this.listEl.empty();

        const rawQuery = this.uiState.getSearchQuery();
        const searchQuery = rawQuery.toLowerCase();
        const allEntries = Object.entries(this.plugin.settings.snippets);
        const entries = allEntries
            .filter(
                ([key, value]) =>
                    !searchQuery ||
                    key.toLowerCase().includes(searchQuery) ||
                    value.toLowerCase().includes(searchQuery),
            )
            .sort(([a], [b]) => a.localeCompare(b));

        // Result-count badge (B-099). Shown only when there is an active
        // query — empty state is signaled by the empty-state block below.
        if (this.countBadge) {
            const visible = rawQuery.length > 0;
            this.countBadge.toggleClass("is-hidden", !visible);
            this.countBadge.textContent = visible
                ? `${entries.length} of ${allEntries.length}`
                : "";
        }

        this.updateBulkBar();

        if (entries.length === 0) {
            const empty = this.listEl.createDiv({ cls: "snipsy-empty" });
            if (allEntries.length === 0) {
                empty.createEl("p", { text: "No snippets yet." });
                empty.createEl("p", {
                    text: "Add your first snippet or install a community package.",
                });
            } else {
                empty.createEl("p", { text: "No snippets match your filter." });
            }
            return;
        }

        // Group snippets by folder.
        const groups = new Map<string, Array<[string, string]>>();
        for (const e of entries) {
            const [k] = e;
            const { group } = splitKey(k);
            if (!groups.has(group)) groups.set(group, []);
            groups.get(group)!.push(e);
        }

        for (const g of groups.keys()) {
            if (!this.uiState.getGroupOpen().has(g)) {
                this.uiState.setGroupOpen(g, this.uiState.loadOpenState(g, false));
            }
        }

        for (const [group, items] of groups.entries()) {
            const isOpen = this.uiState.getGroupOpen().get(group) ?? false;
            const title = group === "" ? "Ungrouped" : this.groupManager.displayGroupTitle(group);
            this.renderGroup(group, title, items, isOpen);
        }
    }

    private renderGroup(
        group: string,
        title: string,
        items: Array<[string, string]>,
        isOpen: boolean,
    ) {
        if (!this.listEl) return;

        // B-138: ungrouped entries can never be disabled — there's no
        // group slug to record in `disabledGroups` for them.
        const isDisabled = group !== "" && (this.plugin.settings.disabledGroups ?? []).includes(group);

        const groupEl = this.listEl.createDiv({
            cls: `snippet-group${isDisabled ? " snippet-group-disabled" : ""}`,
        });
        const header = groupEl.createDiv({ cls: "group-header" });

        // B-124: click handler is on the entire header, not only on
        // the tiny chevron button. CSS has `cursor: pointer` on the
        // header which had been lying about clickability for ages —
        // users (correctly) tried to click the title text "Ungrouped"
        // and nothing happened. The 14×14 chevron was the only
        // hit-target. Action buttons inside the header still
        // `stopPropagation()` so they don't double-toggle. Keyboard
        // activation on the chevron button still works: Enter/Space
        // generates a click on the button which bubbles to the header.
        header.addEventListener("click", () => {
            this.uiState.setGroupOpen(group, !isOpen);
            this.renderList();
        });

        // F5b: select-all sits at the left edge, before the chevron —
        // the same edge row checkboxes use — so it can no longer be
        // mistaken for the mute toggle (AUDIT: "two identical
        // checkboxes in the header"). Indeterminate (some, not all,
        // selected) is a DOM property, not an attribute/class.
        //
        // `refreshSelectAll` is also handed to each row's own
        // checkbox (below) — a row toggle doesn't trigger a full
        // `renderList()` (same B-052 rationale as `updateBulkBar`:
        // avoid a flicker + listener-reallocation on every click), so
        // without this the header's checked/indeterminate state would
        // go stale after checking/unchecking a single row.
        let refreshSelectAll: (() => void) | undefined;
        if (this.uiState.getSelectionMode()) {
            const selectAllCb = header.createEl("input", {
                type: "checkbox",
                cls: "group-select-all",
                attr: { "aria-label": `Select all in group ${title}` },
            });
            refreshSelectAll = () => {
                const selectedCount = items.filter(([key]) => this.uiState.getSelected().has(key)).length;
                selectAllCb.checked = items.length > 0 && selectedCount === items.length;
                selectAllCb.indeterminate = selectedCount > 0 && selectedCount < items.length;
            };
            refreshSelectAll();
            // Same pattern as the other header controls: stop the
            // click reaching the header's own listener so toggling
            // selection doesn't also collapse/expand the accordion.
            selectAllCb.addEventListener("click", (e) => e.stopPropagation());
            selectAllCb.addEventListener("change", () => {
                if (selectAllCb.checked) {
                    items.forEach(([key]) => this.uiState.getSelected().add(key));
                } else {
                    items.forEach(([key]) => this.uiState.getSelected().delete(key));
                }
                this.renderList();
            });
        }

        // Chevron is the AT-accessible affordance + visual indicator.
        // setIcon renders an SVG; we toggle the `.open` class to
        // rotate it 90° via CSS (no glyph swap). No own click handler —
        // the header listener above handles toggle for both mouse and
        // keyboard (button click event bubbles up).
        const toggle = header.createEl("button", {
            cls: `group-toggle${isOpen ? " open" : ""}`,
            attr: {
                type: "button",
                "aria-expanded": isOpen ? "true" : "false",
                "aria-label": `${isOpen ? "Collapse" : "Expand"} group ${title}`,
            },
        });
        setIcon(toggle, "chevron-right");

        header.createSpan({ text: title, cls: "group-title" });
        header.createSpan({ text: `${items.length}`, cls: "group-count" });
        // A muted group shows an "Off" flair so the state is readable
        // without hovering (AUDIT: "only dims the title... no visible
        // off state when not hovering").
        if (isDisabled) {
            header.createSpan({ text: "Off", cls: "group-off-flair" });
        }
        // B-168: the same for a group that also expands in code and math: the
        // button that switches it is hover-revealed, the state is not.
        const inCode = group !== "" && isCodeGroup(this.plugin.settings, group);
        if (inCode) {
            header.createSpan({ text: "In code", cls: "group-code-flair" });
        }

        // F5a: the mute toggle is its own wrapper, NOT inside
        // `.group-actions` — it stays visible on hover-capable devices
        // where Rename/Delete are hover-revealed (AUDIT: mockup #2,
        // "always visible, right of the name"). `margin-left: auto`
        // (main.css) on this wrapper pushes it — and `.group-actions`
        // right after it — to the header's right edge; kept even for
        // Ungrouped (no toggle inside) so that push still happens.
        const muteWrap = header.createDiv({ cls: "group-mute" });

        // B-138: per-group enable/disable — mute a group's expansion
        // + picker visibility without the destructive round-trip of
        // deleting and reinstalling it. Ungrouped has no toggle: it's
        // not a real group slug, there's nothing to record.
        //
        // Real `ToggleComponent` (not a bare `<input type=checkbox>`)
        // so it reads as Obsidian's own on/off switch instead of a
        // second checkbox easily confused with selection mode's
        // select-all checkbox (AUDIT: "two identical checkboxes sit
        // side by side"). `toggleEl` is the `label.checkbox-container`
        // that WRAPS the real `<input type=checkbox>` (verified against
        // real Obsidian 1.13.7 — it's the focusable element, the input
        // itself is `tabindex="-1"`), in both the real API and the
        // test stub, so `.checked` (on the wrapped input) /
        // `.snipsy-group-enable-toggle` (on the wrapper) stay
        // queryable exactly as before. No explicit `aria-label` call
        // here: `setTooltip()` below already sets one on `toggleEl`
        // (verified live — its own `aria-label` matches the tooltip
        // text), so a second identical `setAttr` was redundant.
        if (group !== "") {
            const toggle = new ToggleComponent(muteWrap)
                .setValue(!isDisabled)
                .setTooltip(`Enable/disable group ${title}`);
            toggle.toggleEl.addClass("snipsy-group-enable-toggle");
            // Same pattern as the other header action controls: stop
            // the click reaching the header's own listener so toggling
            // doesn't also collapse/expand the accordion.
            toggle.toggleEl.addEventListener("click", (e: Event) => e.stopPropagation());
            toggle.onChange((value) => {
                void this.setGroupEnabled(group, value);
            });
        }

        const actions = header.createDiv({ cls: "group-actions" });

        // B-168: per-group opt-in, off by default. A button, not a second
        // switch next to the mute toggle (two alike controls side by side read
        // as one). Ungrouped has none: there is no slug to record.
        if (group !== "") {
            const codeBtn = actions.createEl("button", {
                cls: `snippet-icon-action snipsy-group-code-toggle${inCode ? " is-active" : ""}`,
                attr: {
                    type: "button",
                    "aria-label": `Expand ${title} snippets in code and math`,
                    "aria-pressed": inCode ? "true" : "false",
                },
            });
            setIcon(codeBtn, "code");
            codeBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                void this.setGroupInCode(group, !inCode);
            });
        }

        const renameBtn = actions.createEl("button", {
            cls: "snippet-icon-action",
            attr: { type: "button", "aria-label": `Rename group ${title}` },
        });
        setIcon(renameBtn, "pencil");
        renameBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const modal = new TextPromptModal(this.app, {
                // B-153/wording: "Rename group:" drops the trailing colon.
                title: "Rename group",
                initial: title,
                cta: "Rename",
                validate: (v) => {
                    const trimmed = v.trim();
                    if (!trimmed) return "Group name cannot be empty";
                    if (!slugifyGroup(trimmed))
                        return "Group name must contain at least one letter or number";
                    return null;
                },
                // B-051: surface the lossy slug round-trip. The user
                // types "My Project 2024!" → it slugifies to
                // `my-project-2024` → display reconstructs as
                // "My project 2024" (lost the !, lost the case).
                // Show what we'll actually save so there are no
                // surprises after Submit.
                formatHint: (v) => {
                    if (!v) return null;
                    const slug = this.groupManager
                        ? this.groupManager.displayGroupTitle(slugifyGroup(v))
                        : v;
                    if (!slug || slug === v) return null;
                    return `Will be saved as: ${slug}`;
                },
                onSubmit: (newTitle) => {
                    void this.renameGroup(group, title, items, isOpen, newTitle);
                },
            });
            modal.open();
        });

        const deleteBtn = actions.createEl("button", {
            cls: "snippet-icon-action is-danger",
            attr: { type: "button", "aria-label": `Delete group ${title}` },
        });
        setIcon(deleteBtn, "trash");
        deleteBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            // B-053: preview the first 5 trigger names so the user
            // knows what's about to disappear — matches the 1.1.6
            // Uninstall pack confirmation pattern.
            const triggerNames = items.map(([k]) => splitKey(k).name);
            const sample = triggerNames.slice(0, 5).join(", ");
            const more =
                triggerNames.length > 5
                    ? ` (and ${triggerNames.length - 5} more)`
                    : "";
            const message =
                `Delete ${items.length} snippet${items.length === 1 ? "" : "s"}` +
                ` from "${title}": ${sample}${more}.\n\nThis cannot be undone.`;
            const modal = new ConfirmModal(this.app, {
                title: `Delete group "${title}"?`,
                message,
                confirmText: "Delete",
                danger: true,
                onConfirm: async () => {
                    for (const [key] of items) {
                        delete this.plugin.settings.snippets[key];
                    }
                    // B-138: a deleted group's slug is meaningless
                    // going forward — drop it from `disabledGroups` too,
                    // so a future group that happens to slugify to the
                    // same name doesn't inherit a stale disabled state.
                    // B-265: unless pattern rules are still filed under it.
                    forgetDeletedGroup(this.plugin.settings, group);
                    await this.plugin.saveSettings();
                    this.uiState.getGroupOpen().delete(group);
                    this.discardEditIfMissing();
                    this.renderList();
                    new Notice(`Deleted ${items.length} snippet(s) from "${title}".`);
                },
            });
            modal.open();
        });

        if (isOpen) {
            const content = groupEl.createDiv({ cls: "group-content" });
            for (const [key, replacement] of items) {
                this.renderSnippetRow(content, key, replacement, refreshSelectAll);
            }
        }
    }

    private renderSnippetRow(
        content: HTMLElement,
        key: string,
        replacement: string,
        onRowSelectionChange?: () => void,
    ) {
        const { name: triggerName } = splitKey(key);
        const editing = this.uiState.isEditing(key);

        const row = content.createDiv({
            cls: `snippet-row${editing ? " is-editing" : ""}`,
        });

        if (editing) {
            this.renderEditForm(row, key, triggerName, replacement);
            return;
        }

        // Trigger column: checkbox + name in selection mode, name only
        // otherwise. The grid layout (`.snippet-row`) is 3 columns:
        // trigger / replacement / actions — so we always render exactly
        // one element here.
        const triggerCell = row.createDiv({ cls: "snippet-trigger" });
        if (this.uiState.getSelectionMode()) {
            const cb = triggerCell.createEl("input", {
                type: "checkbox",
                attr: { "aria-label": `Select snippet ${triggerName}` },
            });
            cb.checked = this.uiState.getSelected().has(key);
            if (cb.checked) row.addClass("is-selected");
            cb.addEventListener("change", () => {
                if (cb.checked) this.uiState.getSelected().add(key);
                else this.uiState.getSelected().delete(key);
                this.updateBulkBar();
                row.toggleClass("is-selected", cb.checked);
                onRowSelectionChange?.();
            });
            triggerCell.createSpan({ text: ` ${triggerName}` });
        } else {
            triggerCell.setText(triggerName);
        }

        const preview = row.createDiv({ cls: "snippet-replacement" });
        this.renderReplacementPreview(preview, replacement || "");

        const actionsContainer = row.createDiv({ cls: "snippet-actions" });

        const editBtn = actionsContainer.createEl("button", {
            cls: "snippet-icon-action",
            attr: { type: "button", "aria-label": `Edit snippet ${triggerName}` },
        });
        setIcon(editBtn, "pencil");
        editBtn.addEventListener("click", () => this.beginEdit(key, triggerName, replacement));

        const delBtn = actionsContainer.createEl("button", {
            cls: "snippet-icon-action is-danger",
            attr: { type: "button", "aria-label": `Delete snippet ${triggerName}` },
        });
        setIcon(delBtn, "trash");
        delBtn.addEventListener("click", () => {
            const modal = new ConfirmModal(this.app, {
                title: "Delete snippet",
                message: `Delete snippet "${triggerName}"?`,
                confirmText: "Delete",
                danger: true,
                onConfirm: async () => {
                    delete this.plugin.settings.snippets[key];
                    dropEmptyCodeGroups(this.plugin.settings, [splitKey(key).group]);
                    await this.plugin.saveSettings();
                    if (this.uiState.isEditing(key)) this.uiState.setEditing(null, null);
                    this.uiState.getSelected().delete(key);
                    this.renderList();
                },
            });
            modal.open();
        });
    }

    /** Renders a single-line-height replacement preview where each
     *  embedded newline shows as a faint ↵ marker instead of
     *  flattening to invisible whitespace (AUDIT: "Newlines are
     *  flattened with no ellipsis cue"). CSS `text-overflow: ellipsis`
     *  on the container still clips an overlong single line. */
    private renderReplacementPreview(container: HTMLElement, replacement: string) {
        const lines = replacement.split("\n");
        lines.forEach((line, i) => {
            if (i > 0) container.createSpan({ cls: "nl", text: "↵" });
            container.appendChild(activeDocument.createTextNode(line));
        });
    }

    private renderEditForm(row: HTMLElement, key: string, triggerName: string, replacement: string) {
        const draft = this.uiState.getEditingDraft() ?? { triggerName, replacement };

        const form = row.createDiv({ cls: "snippet-edit" });

        const triggerField = form.createDiv({ cls: "field" });
        triggerField.createEl("label", { text: "Trigger" });
        const triggerInput = triggerField.createEl("input", {
            type: "text",
            attr: { "aria-label": "Snippet trigger" },
        });
        triggerInput.value = draft.triggerName;
        // Input mutates the live draft in UIStateManager; no re-render
        // until save. This is the core of B-021's fix.
        triggerInput.addEventListener("input", () => {
            draft.triggerName = triggerInput.value;
            updateHint();
        });
        // B-257: an edit such as `sig` to `sig.` turns typing off for this trigger, so say it here.
        const hint = triggerField.createDiv({ cls: "snipsy-hint", text: SELECTION_TRIGGER_HINT, attr: { "aria-live": "polite" } });
        const updateHint = (): void => {
            hint.toggle(isSelectionTrigger(normalizeTrigger(triggerInput.value)));
        };
        updateHint();

        const replacementField = form.createDiv({ cls: "field is-full" });
        replacementField.createEl("label", { text: "Replacement" });
        const replacementInput = replacementField.createEl("textarea", {
            attr: { "aria-label": "Snippet replacement", rows: "4" },
        });
        replacementInput.value = draft.replacement;
        replacementInput.addEventListener("input", () => {
            draft.replacement = replacementInput.value;
        });
        // B-195: placeholder cheat-line under the textarea.
        renderPlaceholderHint(replacementField);

        const actions = form.createDiv({ cls: "actions" });
        const cancelBtn = actions.createEl("button", {
            cls: "snippet-action",
            text: "Cancel",
            attr: { type: "button" },
        });
        cancelBtn.addEventListener("click", () => {
            this.uiState.setEditing(null, null);
            this.renderList();
        });

        const saveBtn = actions.createEl("button", {
            cls: "snippet-action mod-cta",
            text: "Save",
            attr: { type: "button" },
        });
        saveBtn.addEventListener("click", () => {
            void this.saveEdit(key);
        });

        // Focus the trigger on entry. We schedule this so the input is
        // attached to the document before `focus()` fires.
        if (!triggerInput.matches(":focus")) {
            window.setTimeout(() => triggerInput.focus(), 0);
        }
    }

    private beginEdit(key: string, triggerName: string, replacement: string) {
        // Single-edit-mode: opening a second row discards the prior
        // unsaved draft. The previous behavior re-rendered the list and
        // wiped the user's typing anyway (B-021); this is at least
        // explicit and predictable.
        this.uiState.setEditing(key, { triggerName, replacement });
        this.renderList();
    }

    /** B-138: toggle a group's disabled state from the header checkbox.
     *  Extracted to a named async method (rather than an async arrow
     *  passed straight to `addEventListener`) so the listener itself
     *  stays a sync `void`-returning callback — DOM listeners must not
     *  return a Promise (@typescript-eslint/no-misused-promises). Same
     *  pattern as `saveEdit` below. */
    private async setGroupEnabled(group: string, enabled: boolean) {
        const current = new Set(this.plugin.settings.disabledGroups ?? []);
        if (enabled) {
            current.delete(group);
        } else {
            current.add(group);
        }
        this.plugin.settings.disabledGroups = Array.from(current);
        try {
            await this.plugin.saveSettings();
        } catch {
            new Notice("Failed to save changes");
        } finally {
            // Re-render either way: on success this reflects the saved
            // state, on failure it re-syncs the grey-out styling with
            // the in-memory `disabledGroups` change above (which stands
            // even though the save failed) so the UI doesn't show a
            // checkbox state that disagrees with the row styling.
            this.renderList();
        }
    }

    /** B-168: lets a group expand inside code and math, or stops it. A failed save is put back. */
    private async setGroupInCode(group: string, on: boolean) {
        const settings = this.plugin.settings;
        const previous = settings.codeGroups;
        const next = withCodeGroup(settings, group, on);
        settings.codeGroups = next;
        try {
            await this.plugin.saveSettings();
        } catch (err) {
            if (settings.codeGroups === next) settings.codeGroups = previous;
            console.error(`[snipsy] failed to change the in-code switch of group "${group}"`, err);
            new Notice("Failed to save changes");
        } finally {
            this.renderList();
        }
    }

    private async saveEdit(originalKey: string) {
        const draft = this.uiState.getEditingDraft();
        if (!draft) return;

        const plan = planEditSnippet(
            originalKey,
            { triggerName: draft.triggerName.trim(), replacement: draft.replacement },
            this.plugin.settings,
        );
        if (!plan.ok) {
            new Notice(plan.reason);
            return;
        }

        try {
            const { newKey, value, renamedFrom } = plan.data;
            if (renamedFrom) {
                delete this.plugin.settings.snippets[renamedFrom];
                if (this.uiState.getSelected().has(renamedFrom)) {
                    this.uiState.getSelected().delete(renamedFrom);
                    this.uiState.getSelected().add(newKey);
                }
            }
            this.plugin.settings.snippets[newKey] = value;
            await this.plugin.saveSettings();
            this.uiState.setEditing(null, null);
            this.renderList();
        } catch {
            new Notice("Failed to save changes");
        }
    }

    /** Called after destructive operations (delete group / bulk delete)
     *  to drop the editing pointer if the snippet it referenced is gone. */
    private discardEditIfMissing() {
        const editingKey = this.uiState.getEditingKey();
        if (editingKey && this.plugin.settings.snippets[editingKey] === undefined) {
            this.uiState.setEditing(null, null);
        }
    }

    private async moveSelectedSnippets(targetGroup: string) {
        const keys = Array.from(this.uiState.getSelected());
        if (keys.length === 0) return;

        const { moved, skipped } = this.groupManager.bulkMoveKeys(
            this.plugin.settings.snippets,
            targetGroup,
            keys,
        );
        if (moved > 0) dropEmptyCodeGroups(this.plugin.settings, keys.map((k) => splitKey(k).group));
        if (moved === 0) {
            new Notice(`Moved 0 item(s)${skipped ? `, skipped ${skipped} (conflicts)` : ""}.`);
            return;
        }

        try {
            await this.plugin.saveSettings();
            this.uiState.setSelected(new Set());
            this.discardEditIfMissing();
            this.renderList();
            new Notice(`Moved ${moved} item(s)${skipped ? `, skipped ${skipped} (conflicts)` : ""}.`);
        } catch {
            new Notice("Failed to move snippets");
        }
    }

    private async renameGroup(
        group: string,
        title: string,
        items: Array<[string, string]>,
        isOpen: boolean,
        newTitle: string,
    ) {
        if (!newTitle || newTitle === title) return;

        const newSlug = slugifyGroup(newTitle);
        if (newSlug === group) return;

        // B-168: a rename into a group that already exists merges the two; the target keeps its in-code setting.
        const merged =
            Object.keys(this.plugin.settings.snippets).some((k) => splitKey(k).group === newSlug) ||
            hasPatternRulesIn(this.plugin.settings, newSlug);
        const { moved, skipped } = this.groupManager.bulkMoveKeys(
            this.plugin.settings.snippets,
            newSlug,
            items.map(([k]) => k),
        );
        if (moved === 0) {
            new Notice(`Renamed group failed: no snippets moved${skipped ? `, skipped ${skipped}` : ""}.`);
            return;
        }

        // B-138: carry the disabled state across the rename — the
        // group's snippets already moved to `newSlug` above, so
        // `disabledGroups` must follow or a renamed disabled group
        // silently re-enables (and the stale old slug would later
        // mis-disable some unrelated future group of the same name).
        // Same hygiene pattern as the delete-group cleanup above. B-265: the
        // pattern rules filed under the group are renamed with it.
        renameGroupInSettings(this.plugin.settings, group, newSlug, merged, skipped > 0);

        try {
            await this.plugin.saveSettings();
            this.uiState.setGroupOpen(newSlug, isOpen);
            this.uiState.getGroupOpen().delete(group);
            this.discardEditIfMissing();
            this.renderList();
            const groupName =
                newSlug === "" ? "Ungrouped" : this.groupManager.displayGroupTitle(newSlug);
            new Notice(
                `Renamed group to "${groupName}" (${moved} moved${skipped ? `, skipped ${skipped}` : ""}).`,
            );
        } catch {
            new Notice("Failed to rename group");
        }
    }

    private showAddSnippetModal() {
        // B-133: report success/failure back to the modal instead of
        // firing a Notice — the modal renders `plan.reason` inline and
        // only closes on `{ ok: true }`, so an invalid trigger or a
        // collision no longer discards what the user typed.
        const modal = new AddSnippetModal(this.app, async (snippet): Promise<SnippetOpResult> => {
            if (!snippet.trigger || !snippet.replacement) {
                return { ok: false, error: "Trigger and replacement are required." };
            }

            const plan = applyAddSnippet(snippet, this.plugin.settings);
            if (!plan.ok) {
                return { ok: false, error: plan.reason };
            }

            await this.plugin.saveSettings();
            this.renderList();
            return { ok: true };
        }, this.plugin.settings.expansion);
        modal.open();
    }
}

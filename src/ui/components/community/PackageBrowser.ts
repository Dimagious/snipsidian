import { App, ExtraButtonComponent, Modal, Notice, setIcon } from "obsidian";
import type SnipSidianPlugin from "../../../main";
import { loadAllCommunityPackages } from "../../../services/community-packages";
import type { CommunityFetchError } from "../../../services/community-cache";
import { ConfirmModal, PackagePreviewModal } from "../Modals";
import { splitKey } from "../../../store/keys";
import type { DiffResult } from "../../../store/diff";
import {
    countAppliedChanges,
    isPackageInstalled,
    listPackageKeys,
    planGroupedInstall,
    removePackageSnippets,
} from "../../../core/install-plan";
import { commitSnippets } from "../../../core/commit-snippets";
import { renderSettingGroup } from "../../utils/setting-group";
import { dropEmptyCodeGroups } from "../../utils/group-utils";
import { formatTriggerList, sanitizeForNotice } from "../../../shared/notice-text";

interface PackageItem {
    id?: string;
    label: string;
    description?: string;
    author?: string;
    version?: string;
    tags?: string[];
    verified?: boolean;
    snippets?: { [trigger: string]: string };
}

/**
 * Decides whether a `keydown` bubbling up to a package row should
 * open the package-details modal (B-135).
 *
 * The row itself is `role="button"` + `tabindex="0"` so Enter/Space
 * open details when the row is focused directly. But keydown always
 * bubbles regardless of the inner Install/Uninstall buttons' click
 * handlers `stopPropagation()`-ing — those only stop the `click`
 * event, not `keydown`. Without this guard, a keyboard user tabbed
 * onto the Install button and pressing Enter would have the row's
 * listener `preventDefault()` the event, cancelling the browser's
 * native "activate the focused button" default action before the
 * button's own click handler ever runs — the install silently never
 * fires and the details modal opens instead.
 *
 * Pure so the hijack case (event target is a descendant, e.g. the
 * Install button) and the row case (event target is the row itself)
 * can be unit-tested without mounting the full component.
 */
export function shouldOpenPackageDetailsOnKeydown(
    key: string,
    eventTarget: EventTarget | null,
    row: EventTarget,
): boolean {
    if (eventTarget !== row) return false;
    return key === "Enter" || key === " ";
}

/**
 * Community package browser. Per the 1.1.0 redesign (HANDOFF §2d):
 * - List-of-rows layout (table replaced — tables waste columns at the
 *   600px settings width and force long descriptions to clip).
 * - Loading skeleton state on first fetch and on refresh.
 * - Empty + error states with retry.
 * - Install ALWAYS opens the preview modal, even when conflicts ===
 *   0. Old behavior silently installed in the no-conflict path; users
 *   complained they couldn't see what was about to land in their
 *   library (B-040).
 */
export class PackageBrowser {
    private packages: PackageItem[] = [];
    private filteredPackages: PackageItem[] = [];
    private searchQuery = "";
    private state: "loading" | "ready" | "error" = "loading";
    private section: HTMLElement | null = null;
    private listEl: HTMLElement | null = null;
    private refreshBtn: ExtraButtonComponent | null = null;
    private filterCountEl: HTMLSpanElement | null = null;

    constructor(
        private app: App,
        private plugin: SnipSidianPlugin,
    ) {}

    async render(root: HTMLElement): Promise<void> {
        // Group with a Refresh clickable icon next to the heading —
        // the same pattern Obsidian's own "Installed plugins" section
        // uses — and a search docked at the top of the group.
        const group = renderSettingGroup(root, "Community packages");
        group.addExtraButton((b) => {
            this.refreshBtn = b;
            b.setIcon("refresh-cw")
                .setTooltip("Refresh packages")
                .onClick(() => void this.refresh());
        });

        this.section = group.bodyEl;
        // V2 fix (2026-09 UI-redesign follow-up, same root cause as
        // EspansoSection's intro): a bare `<p>` dropped directly into
        // the group's body relied on `.setting-items` itself carrying
        // the row inset as container padding — true on Obsidian 1.12,
        // not on 1.13 (verified against the real 1.13.7 app.css),
        // which moved that inset onto each `.setting-item` row
        // individually. A real (nameless) row's `descEl` gets the
        // correct inset on any Obsidian version, same pattern as
        // `PackageSubmissionSection`'s "Share a package" intro.
        group.addSetting((s) => {
            s.descEl.setText("Curated snippet collections from the community.");
        });

        group.addSearch((s) => {
            s.setPlaceholder("Filter packages");
            s.inputEl.setAttr("aria-label", "Filter community packages");
            s.onChange((value) => {
                this.searchQuery = value.toLowerCase();
                this.filterPackages();
                this.renderList();
            });
        });

        // B-088: visually-hidden aria-live region announcing the
        // filtered count after every input. Sighted users see the
        // list change; AT users get a polite announcement.
        this.filterCountEl = this.section.createSpan({
            cls: "snipsy-visually-hidden",
            attr: { "aria-live": "polite", "aria-atomic": "true" },
        });

        this.listEl = this.section.createDiv({ cls: "packages-list" });

        await this.load();
    }

    /** Outcome of the last `load()` call. Held on the instance so
     *  `refresh()` can word the Notice based on what actually
     *  happened (fresh vs. cache vs. fallback-after-error). */
    private lastLoad: { source: "cache" | "live" | "fallback"; error?: CommunityFetchError } | null = null;

    private async load() {
        if (!this.listEl) return;
        this.state = "loading";
        // B-088: announce loading state to AT.
        this.refreshBtn?.extraSettingsEl.setAttr("aria-busy", "true");
        this.renderSkeleton();
        try {
            const result = await loadAllCommunityPackages(this.plugin);
            const items = [...result.packages];
            items.sort((a, b) => a.label.localeCompare(b.label));
            this.packages = items;
            this.lastLoad = { source: result.source, error: result.error };
            this.filterPackages();
            this.state = "ready";
            this.renderList();
        } catch (err) {
            console.error("[snipsy] failed to load community packages", err);
            this.state = "error";
            this.lastLoad = null;
            this.renderError();
        } finally {
            this.refreshBtn?.extraSettingsEl.removeAttribute("aria-busy");
        }
    }

    private async refresh() {
        // Invalidate cache so the next load hits GitHub.
        if (this.plugin.settings.communityPackages?.cache) {
            this.plugin.settings.communityPackages.cache.lastUpdated = 0;
            await this.plugin.saveSettings();
        }
        await this.load();
        if (this.state !== "ready") return;
        new Notice(this.refreshOutcomeMessage());
    }

    /** Human-readable Notice text for the refresh outcome. The
     *  pre-fix unconditional "Community packages refreshed" lied
     *  when the live load silently returned empty after a 403 /
     *  network error. */
    private refreshOutcomeMessage(): string {
        const count = this.packages.length;
        const load = this.lastLoad;

        if (load?.source === "fallback") {
            const why =
                load.error === "rate_limited"
                    ? "GitHub rate-limited"
                    : load.error === "network"
                      ? "Network unavailable"
                      : "GitHub fetch failed";
            return count > 0
                ? `${why}; showing ${count} cached package${count === 1 ? "" : "s"}`
                : `${why}; no cached packages to show`;
        }

        if (count === 0) return "Refreshed — no community packages available";
        return `Refreshed ${count} community package${count === 1 ? "" : "s"}`;
    }

    private filterPackages() {
        if (!this.searchQuery) {
            this.filteredPackages = this.packages;
            return;
        }
        this.filteredPackages = this.packages.filter(
            (pkg) =>
                pkg.label.toLowerCase().includes(this.searchQuery) ||
                pkg.description?.toLowerCase().includes(this.searchQuery) ||
                pkg.tags?.some((tag) => tag.toLowerCase().includes(this.searchQuery)),
        );
    }

    private renderSkeleton() {
        if (!this.listEl) return;
        this.listEl.empty();
        for (let i = 0; i < 4; i++) {
            const row = this.listEl.createDiv({ cls: "package-row is-skeleton" });
            const meta = row.createDiv({ cls: "package-meta-block" });
            meta.createDiv({ cls: "snipsy-skeleton snipsy-skeleton-title" });
            meta.createDiv({ cls: "snipsy-skeleton snipsy-skeleton-line" });
            meta.createDiv({ cls: "snipsy-skeleton snipsy-skeleton-line is-short" });
            row.createDiv({ cls: "snipsy-skeleton snipsy-skeleton-button" });
        }
    }

    private renderError() {
        if (!this.listEl) return;
        this.listEl.empty();
        const empty = this.listEl.createDiv({ cls: "snipsy-empty" });
        empty.createEl("p", { text: "Couldn't reach the package index." });
        empty.createEl("p", { text: "Check your connection and try again." });
        const retry = empty.createEl("button", {
            cls: "snippet-action",
            text: "Try again",
            attr: { type: "button" },
        });
        retry.addEventListener("click", () => void this.refresh());
    }

    private renderList() {
        if (!this.listEl) return;
        this.listEl.empty();

        // B-088: announce filtered count to AT (visually-hidden live
        // region). Only updates when there's an active filter; an
        // empty query produces an empty announcement so AT doesn't
        // get noisy on first render.
        if (this.filterCountEl) {
            this.filterCountEl.setText(
                this.searchQuery
                    ? `Showing ${this.filteredPackages.length} of ${this.packages.length} packages`
                    : "",
            );
        }

        if (this.filteredPackages.length === 0) {
            const empty = this.listEl.createDiv({ cls: "snipsy-empty" });
            empty.createEl("p", {
                text: this.searchQuery
                    ? "No packages match your filter."
                    : "No community packages available yet.",
            });
            return;
        }

        for (const pkg of this.filteredPackages) {
            this.renderRow(pkg);
        }
    }

    private renderRow(pkg: PackageItem) {
        if (!this.listEl) return;
        const row = this.listEl.createDiv({ cls: "package-row" });
        row.setAttr("role", "button");
        row.setAttr("tabindex", "0");
        row.setAttr("aria-label", `View details for ${pkg.label}`);

        const installed = isPackageInstalled(
            pkg.snippets,
            pkg.label,
            this.plugin.settings.snippets,
        );

        const meta = row.createDiv({ cls: "package-meta-block" });

        const nameLine = meta.createDiv({ cls: "package-name-line" });
        nameLine.createSpan({ cls: "package-name", text: pkg.label });
        // F5c: a quiet accent flair with an icon, not loud accent text
        // (mockup: "'Verified' becomes a quiet accent flair with an
        // icon instead of loud accent text").
        if (pkg.verified) {
            const verifiedFlair = nameLine.createSpan({ cls: "verified-badge" });
            setIcon(verifiedFlair, "badge-check");
            verifiedFlair.createSpan({ text: "Verified" });
        }
        // F5c: an "Installed" flair makes the state visible before
        // reading the row's buttons (mockup: "An 'Installed' flair
        // makes the state visible before reading the buttons").
        if (installed) {
            nameLine.createSpan({ cls: "installed-badge", text: "Installed" });
        }

        if (pkg.description) {
            meta.createEl("p", { cls: "package-desc", text: pkg.description });
        }

        const submeta = meta.createDiv({ cls: "package-meta" });
        submeta.createSpan({ text: pkg.author ?? "Unknown" });
        submeta.createSpan({ text: `v${pkg.version ?? "1.0.0"}` });
        const count = Object.keys(pkg.snippets ?? {}).length;
        submeta.createSpan({
            text: `${count} snippet${count === 1 ? "" : "s"}`,
        });

        const actions = row.createDiv({ cls: "package-actions" });

        if (installed) {
            // B-042: replace the dead-end "Installed" disabled state
            // with two affordances. Reinstall re-routes through the
            // preview modal so user edits surface as conflicts with
            // "Keep current" defaulted (B-017). Uninstall removes
            // all of the pack's keys after a confirmation modal.
            const reinstallBtn = actions.createEl("button", {
                text: "Reinstall",
                cls: "snippet-action",
                attr: {
                    type: "button",
                    "aria-label": `Reinstall ${pkg.label}`,
                },
            });
            reinstallBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                this.installPackage(pkg);
            });

            const uninstallBtn = actions.createEl("button", {
                text: "Uninstall",
                cls: "snippet-action",
                attr: {
                    type: "button",
                    "aria-label": `Uninstall ${pkg.label}`,
                },
            });
            uninstallBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                this.uninstallPackage(pkg);
            });
        } else {
            // F5c: no accent CTA in the list — a catalog of a dozen
            // packages each carrying `mod-cta` reads as a dozen
            // "primary" actions (mockup: "No accent buttons in a list
            // of twelve"). The "Installed" flair above now carries the
            // state instead of an accented button doing double duty.
            const btn = actions.createEl("button", {
                text: "Install",
                cls: "snippet-action",
                attr: {
                    type: "button",
                    "aria-label": `Install ${pkg.label}`,
                },
            });
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                this.installPackage(pkg);
            });
        }

        const openDetails = () => this.showPackageDetails(pkg);
        row.addEventListener("click", openDetails);
        row.addEventListener("keydown", (e) => {
            if (!shouldOpenPackageDetailsOnKeydown(e.key, e.target, row)) return;
            e.preventDefault();
            openDetails();
        });
    }

    private installPackage(pkg: PackageItem) {
        try {
            if (!pkg.snippets || Object.keys(pkg.snippets).length === 0) {
                // B-034 (finding #7): `pkg.label` comes from the
                // community catalog (GitHub-fetched, untrusted) —
                // sanitize before it reaches the Notice.
                new Notice(`Package "${sanitizeForNotice(pkg.label)}" has no snippets to install.`);
                return;
            }

            // B-140: validate → cross-group collision gate → diff, all via
            // the one shared planner both this class and `EspansoSection`
            // call. Re-validating at install time (even though the
            // submission flow ran the same checks) matters because
            // content fetched from GitHub bypasses that path (it's
            // already-approved content) — catches attacker-controlled
            // triggers / replacements / size before they land in settings
            // (S-009).
            const packageGroup = pkg.label;
            const plan = planGroupedInstall(pkg.snippets, packageGroup, this.plugin.settings);

            if (!plan.validation.isValid) {
                const first = plan.validation.errors[0] ?? "Package failed install-time validation";
                const more =
                    plan.validation.errors.length > 1
                        ? ` (and ${plan.validation.errors.length - 1} more)`
                        : "";
                // B-034: both the package label and the validation
                // errors can echo back untrusted text from the package
                // (an oversized or control-char label, an echoed
                // trigger name) — sanitize both before the Notice.
                new Notice(
                    `Cannot install "${sanitizeForNotice(pkg.label)}": ${sanitizeForNotice(`${first}${more}`)}`,
                );
                console.error(
                    "[snipsy] install validation failed for",
                    pkg.label,
                    plan.validation.errors,
                );
                return;
            }

            if (plan.collisions.length > 0) {
                // B-034 (finding #7): `plan.collisions` are bare
                // trigger names from the (GitHub-fetched, still not
                // fully trusted) package's own `snippets` map — same
                // unbounded-join issue `EspansoSection`'s identical
                // Notice had.
                new Notice(
                    `Skipped install: trigger name collision with existing snippets (${formatTriggerList(plan.collisions)})`,
                );
                return;
            }

            // Always preview (HANDOFF §2d) — even with zero conflicts the
            // user should see the diff before the install happens.
            const modal = new PackagePreviewModal(this.app, this.plugin, pkg.label, plan.diff);
            modal.onConfirm = async (resolved) => {
                await this.applyResolvedInstallation(pkg, plan.diff, resolved);
            };
            modal.open();
        } catch (error) {
            new Notice(
                `Failed to install package: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    private async applyResolvedInstallation(
        pkg: PackageItem,
        diff: DiffResult,
        resolved: Record<string, string>,
    ) {
        try {
            // B-181: rolls the in-memory map back if the save rejects.
            await commitSnippets(this.plugin.settings, resolved, () => this.plugin.saveSettings());
            // Fold-in (ux#7): report what actually changed given the
            // user's per-conflict choices, not the full pack size — a
            // "Reinstall, keep everything" run used to claim
            // "Installed N snippets" when nothing changed.
            const changedCount = countAppliedChanges(diff, resolved);
            // B-034 (finding #7): same untrusted-`pkg.label` rationale
            // as `installPackage`'s guard above.
            const safeLabel = sanitizeForNotice(pkg.label);
            new Notice(
                changedCount === 0
                    ? `No changes — "${safeLabel}" already matches your library`
                    : `Installed ${safeLabel} (${changedCount} snippet${changedCount === 1 ? "" : "s"})`,
            );
            this.renderList();
        } catch (error) {
            new Notice(
                `Failed to install package: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    private showPackageDetails(pkg: PackageItem) {
        const modal = new Modal(this.app);
        modal.titleEl.setText(pkg.label);
        const content = modal.contentEl;
        content.empty();
        content.addClass("snipsidian-modal");

        if (pkg.verified) {
            content.createDiv({ cls: "verified-badge", text: "Verified" });
        }
        if (pkg.description) {
            content.createEl("p", { text: pkg.description, cls: "package-desc" });
        }

        // Wording: same "author · version · count" format as the
        // catalog row — the "Author:"/"Version:" labels go, so the
        // meta line reads identically in both places.
        const meta = content.createDiv({ cls: "package-meta" });
        meta.createSpan({ text: pkg.author ?? "Unknown" });
        meta.createSpan({ text: `v${pkg.version ?? "1.0.0"}` });
        const snippetCount = Object.keys(pkg.snippets ?? {}).length;
        meta.createSpan({ text: `${snippetCount} snippet${snippetCount === 1 ? "" : "s"}` });

        if (pkg.tags && pkg.tags.length > 0) {
            const tagsContainer = content.createDiv({ cls: "package-tags" });
            for (const tag of pkg.tags) {
                // Shown with a leading # so tags read like tags in
                // notes (Obsidian's own tag colours, see main.css).
                tagsContainer.createSpan({ text: `#${tag}`, cls: "package-tag" });
            }
        }

        if (pkg.snippets && snippetCount > 0) {
            const list = content.createDiv({ cls: "package-snippet-preview" });
            for (const [trigger, replacement] of Object.entries(pkg.snippets)) {
                const row = list.createDiv({ cls: "snippet-row" });
                row.createSpan({ cls: "snippet-trigger", text: trigger });
                row.createSpan({ cls: "arrow", text: "→" });
                row.createSpan({ cls: "snippet-replacement", text: replacement });
            }
        }

        const footer = content.createDiv({ cls: "modal-button-container" });
        const installed = isPackageInstalled(
            pkg.snippets,
            pkg.label,
            this.plugin.settings.snippets,
        );
        // B-087: focusBtn holds the affordance that should grab focus
        // on modal open. Primary action varies with install state.
        let focusBtn: HTMLButtonElement;
        if (installed) {
            // B-042: same affordances as the row (Reinstall +
            // Uninstall) instead of a disabled "Installed" button.
            const reinstallBtn = footer.createEl("button", {
                text: "Reinstall",
                attr: { "aria-label": `Reinstall ${pkg.label}` },
            });
            reinstallBtn.onclick = () => {
                modal.close();
                this.installPackage(pkg);
            };
            const uninstallBtn = footer.createEl("button", {
                text: "Uninstall",
                attr: { "aria-label": `Uninstall ${pkg.label}` },
            });
            uninstallBtn.onclick = () => {
                modal.close();
                this.uninstallPackage(pkg);
            };
            focusBtn = reinstallBtn;
        } else {
            const installBtn = footer.createEl("button", {
                text: "Install",
                cls: "mod-cta",
                attr: { "aria-label": `Install ${pkg.label}` },
            });
            installBtn.onclick = () => {
                modal.close();
                this.installPackage(pkg);
            };
            focusBtn = installBtn;
        }
        footer.createEl("button", { text: "Close" }).onclick = () => modal.close();

        modal.open();
        // B-087: focus the primary action so keyboard / AT users
        // land on the install/reinstall entry point, not the title.
        focusBtn.focus();
    }

    /**
     * Uninstall flow (B-042): list the package's keys, confirm with
     * the user (showing the first 5 trigger names per B-053), then
     * apply `removePackageSnippets` and persist.
     */
    private uninstallPackage(pkg: PackageItem) {
        const packageGroup = pkg.label;
        const keys = listPackageKeys(packageGroup, this.plugin.settings.snippets);
        if (keys.length === 0) {
            // B-034 (finding #7): same untrusted-`pkg.label` rationale
            // as `installPackage`'s guard above.
            new Notice(`"${sanitizeForNotice(pkg.label)}" is not installed.`);
            return;
        }

        const triggerNames = keys.map((k) => splitKey(k).name);
        const sample = triggerNames.slice(0, 5).join(", ");
        const more =
            triggerNames.length > 5
                ? ` (and ${triggerNames.length - 5} more)`
                : "";
        const message =
            `This will remove ${keys.length} snippet${keys.length === 1 ? "" : "s"}` +
            ` from "${pkg.label}": ${sample}${more}.\n\nThis cannot be undone.`;

        new ConfirmModal(this.app, {
            title: `Uninstall ${pkg.label}?`,
            message,
            confirmText: "Uninstall",
            danger: true,
            onConfirm: async () => {
                try {
                    this.plugin.settings.snippets = removePackageSnippets(
                        packageGroup,
                        this.plugin.settings.snippets,
                    );
                    // B-168: the pack's group is gone; its "In code" switch goes with it.
                    dropEmptyCodeGroups(this.plugin.settings, [packageGroup]);
                    await this.plugin.saveSettings();
                    // B-034 (finding #7): same untrusted-`pkg.label`
                    // rationale as `installPackage`'s guard above.
                    new Notice(
                        `Uninstalled ${sanitizeForNotice(pkg.label)} (${keys.length} snippet${
                            keys.length === 1 ? "" : "s"
                        } removed)`,
                    );
                    this.renderList();
                } catch (error) {
                    new Notice(
                        `Failed to uninstall package: ${
                            error instanceof Error ? error.message : String(error)
                        }`,
                    );
                }
            },
        }).open();
    }
}

import { App, Notice, Setting } from "obsidian";
import type SnipSidianPlugin from "../../../main";
import {
  TEXT_SNIPPETS_GROUP_SLUG,
  sameCharacters,
  TEXT_SNIPPETS_PLUGIN_ID,
  textSnippetsDataToSnippets,
  withSelectionNotes,
  type TextSnippetsImportResult,
} from "../../../packages/text-snippets";
import { PackagePreviewModal } from "../Modals";
import { countAppliedChanges, planGroupedImport } from "../../../core/install-plan";
import { commitSettings } from "../../../core/commit-snippets";
import { describeSeparators, triggersCutBy } from "../../../core/word-separators";
import { effectivePrefix, effectiveSeparators } from "../../../store/expansion-mode";
import { getDict } from "../../../store/snippets";
import { isCodeGroup, withCodeGroup } from "../../../store/code-groups";
import { renderSettingGroup } from "../../utils/setting-group";
import { sanitizeForNotice } from "../../../shared/notice-text";

const SOURCE_PLUGIN_ID = TEXT_SNIPPETS_PLUGIN_ID;
const GROUP_SLUG = TEXT_SNIPPETS_GROUP_SLUG;

const NOT_FOUND_MESSAGE = "Text Snippets settings not found in this vault";

/** How many names a one-line summary lists before "…". */
const SUMMARY_SHOWN = 3;

/**
 * One-line, sanitized summary of a parse: imported count, skipped
 * records with reasons, and imported snippets that were changed on the
 * way (a literal `{{tab:N}}` that becomes a field, a literal `$N` escaped, extra cursor markers). Every name and reason
 * comes from a file on disk (untrusted), so each goes through
 * `sanitizeForNotice` before it reaches a Notice or the DOM (B-034).
 */
export function formatTextSnippetsSummary(
  importedCount: number,
  parsed: Pick<TextSnippetsImportResult, "skipped" | "warnings"> &
    Partial<Pick<TextSnippetsImportResult, "notes">>,
): string {
  const parts = [`${importedCount} imported`];
  const { skipped, warnings, notes = [] } = parsed;
  if (skipped.length > 0) {
    const shown = skipped
      .slice(0, SUMMARY_SHOWN)
      .map((s) => `${sanitizeForNotice(s.trigger, 40)} (${sanitizeForNotice(s.reason, 80)})`);
    const more = skipped.length > SUMMARY_SHOWN ? ", …" : "";
    parts.push(`${skipped.length} skipped: ${shown.join(", ")}${more}`);
  }
  if (warnings.length > 0) {
    const shown = warnings
      .slice(0, SUMMARY_SHOWN)
      .map((w) => `${sanitizeForNotice(w.trigger, 40)} (${sanitizeForNotice(w.message, 80)})`);
    const more = warnings.length > SUMMARY_SHOWN ? ", …" : "";
    parts.push(`${warnings.length} changed: ${shown.join(", ")}${more}`);
  }
  for (const note of notes) parts.push(sanitizeForNotice(note, 200));
  return parts.join("; ");
}

function hasReport(parsed: TextSnippetsImportResult): boolean {
  return parsed.skipped.length > 0 || parsed.warnings.length > 0 || parsed.notes.length > 0;
}

/**
 * B-174: import snippets from the Text Snippets plugin
 * (`text-snippets-obsidian`). Same pipeline as `EspansoSection`: pure
 * parser -> `planGroupedImport` (which runs `validatePackageForInstall`,
 * S-009) -> always-on preview -> write. The other plugin's files
 * are only ever read.
 */
export class TextSnippetsSection {
  constructor(
    private app: App,
    private plugin: SnipSidianPlugin,
  ) {}

  render(root: HTMLElement): void {
    const group = renderSettingGroup(root, "Text Snippets import");
    group.bodyEl.addClass("snipsy-text-snippets-section");

    let statusEl!: HTMLDivElement;
    group.addSetting((s) => {
      s.setName("Import snippets");
      s.setDesc(
        `Copies the snippets of the Text Snippets plugin into the "${GROUP_SLUG}" group. Its own files are not changed. By default Snipsy expands a trigger as you type; turn off "Expand while typing" and turn on "Expand on Tab" in General to work the way Text Snippets did. Disable the group or turn on prefix mode if a trigger fires too often.`,
      );
      statusEl = s.controlEl.createDiv({
        cls: "snipsy-espanso-skip-status",
        attr: { "aria-live": "polite" },
      });
      statusEl.hide();
      s.addButton((b) => {
        b.setButtonText("Import").setCta();
        b.buttonEl.setAttr("aria-label", "Import snippets from the Text Snippets plugin");
        b.onClick(() => {
          void this.runImport(statusEl);
        });
      });
    });
  }

  /**
   * The text to import: the other plugin's data.json. `null` = not
   * installed or never saved.
   */
  private async readSourceFile(): Promise<string | null> {
    const adapter = this.app.vault.adapter;
    const path = `${this.app.vault.configDir}/plugins/${SOURCE_PLUGIN_ID}/data.json`;
    if (!(await adapter.exists(path))) return null;
    return adapter.read(path);
  }

  private async runImport(statusEl: HTMLElement): Promise<void> {
    statusEl.hide();

    let raw: string | null;
    try {
      raw = await this.readSourceFile();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      new Notice(`Could not read Text Snippets settings: ${sanitizeForNotice(message)}`);
      return;
    }
    if (raw === null) {
      new Notice(NOT_FOUND_MESSAGE);
      return;
    }

    let parsed: TextSnippetsImportResult;
    try {
      parsed = textSnippetsDataToSnippets(raw);
    } catch (err) {
      // The parser's messages can echo a slice of the file (JSON.parse
      // errors) — sanitize like every other untrusted-text Notice.
      const message = err instanceof Error ? err.message : String(err);
      new Notice(sanitizeForNotice(message));
      return;
    }

    if (Object.keys(parsed.snippets).length === 0) {
      const msg =
        parsed.skipped.length > 0
          ? `Nothing to import: ${formatTextSnippetsSummary(0, parsed)}`
          : "Nothing to import: Text Snippets has no snippets";
      statusEl.setText(msg);
      statusEl.show();
      new Notice(msg);
      return;
    }

    // S-009: validation (count/size/charset) runs inside the planner,
    // before the diff and before any write. B-184: triggers owned by
    // ANOTHER group are left out (listed as skipped), the rest proceeds.
    const plan = planGroupedImport(parsed.snippets, GROUP_SLUG, this.plugin.settings, {
      allowUnicode: true,
      allowSelectionTriggers: true,
    });

    if (!plan.validation.isValid) {
      const first = plan.validation.errors[0] ?? "Import failed validation";
      const more =
        plan.validation.errors.length > 1
          ? ` (and ${plan.validation.errors.length - 1} more)`
          : "";
      new Notice(`Cannot import Text Snippets: ${sanitizeForNotice(`${first}${more}`)}`);
      console.error("[snipsy] Text Snippets import validation failed", plan.validation.errors);
      return;
    }

    const skippedAll = [
      ...parsed.skipped,
      ...plan.skippedCollisions.map((c) => ({ trigger: c.trigger, reason: c.reason })),
    ];
    // A trigger left out because another group owns it must not also be
    // reported as "changed" (its tab stops were never imported).
    const warningsKept = parsed.warnings.filter((w) =>
      Object.prototype.hasOwnProperty.call(plan.importable, w.trigger),
    );
    // B-258: how many triggers need a selection depends on the separators, and the import may offer others.
    const rawNotes = parsed.notes;
    const importedTriggers = Object.keys(plan.importable);
    const withSeparators = (separators?: string): TextSnippetsImportResult => ({
      ...parsed,
      skipped: skippedAll,
      warnings: warningsKept,
      notes: withSelectionNotes(rawNotes, importedTriggers, separators),
    });
    parsed = withSeparators();
    const parsedCount = Object.keys(plan.importable).length;
    const summary = formatTextSnippetsSummary(parsedCount, parsed);
    if (parsedCount === 0) {
      // Every parsed trigger belongs to another group: nothing to write.
      const msg = `Nothing to import: ${summary}`;
      statusEl.setText(msg);
      statusEl.show();
      new Notice(msg);
      return;
    }

    // Always preview, even with zero conflicts: the user sees what will
    // land before anything is written (same as the community install).
    const modal = new PackagePreviewModal(
      this.app,
      this.plugin,
      "Import from Text Snippets",
      plan.diff,
    );
    let takeSeparators = false;
    const offered = parsed.separators;
    // In prefix mode the prefix character ends a word whatever the set says.
    const prefix = effectivePrefix(this.plugin.settings);
    const offeredInEffect =
      offered === undefined ? undefined : prefix === undefined || offered.includes(prefix) ? offered : offered + prefix;
    const reported = (): TextSnippetsImportResult =>
      takeSeparators ? withSeparators(offeredInEffect) : parsed;
    // B-168: Text Snippets expanded everywhere, Snipsy stays quiet in code and
    // math unless the group opts in. Offered here, where the difference would
    // first be felt; it shows (and keeps) what the group already has.
    let inCode = isCodeGroup(this.plugin.settings, GROUP_SLUG);
    modal.onConfirm = async (resolved) => {
      // The modal only logs a rejected onConfirm, so surface it here.
      try {
        // B-181: rolls the in-memory map back if the save rejects.
        const { settings } = this.plugin;
        const expansion = takeSeparators
          ? { ...settings.expansion, separators: parsed.separators }
          : settings.expansion;
        const codeGroups = withCodeGroup(settings, GROUP_SLUG, inCode);
        await commitSettings(settings, { snippets: resolved, expansion, codeGroups }, () => this.plugin.saveSettings());
        this.report(statusEl, countAppliedChanges(plan.diff, resolved), parsedCount, reported());
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        new Notice(`Failed to import Text Snippets: ${sanitizeForNotice(message)}`);
      }
    };
    modal.open();
    const codeSetting = new Setting(modal.contentEl)
      .setName("Expand in code and math")
      .setDesc("These snippets also expand inside fenced code, inline code and math. You can change it later with the code button of the group.")
      .addToggle((t) => {
        t.setValue(inCode).onChange((value) => {
          inCode = value;
        });
      });
    modal.contentEl.insertBefore(codeSetting.settingEl, modal.contentEl.querySelector(".modal-button-container"));
    // B-258: the separators are one setting for every snippet, so taking over
    // the ones set in Text Snippets is a choice, with its price next to it.
    const current = effectiveSeparators(this.plugin.settings);
    const theirs = parsed.separators;
    if (theirs !== undefined && !sameCharacters(theirs, current)) {
      const triggers = [...Object.keys(getDict(this.plugin.settings)), ...Object.keys(plan.importable)];
      const cut = triggersCutBy(Array.from(new Set(triggers)), theirs, current);
      const row = new Setting(modal.contentEl)
        .setName("Use its word separators")
        .setDesc(
          sanitizeForNotice(
            `Text Snippets ended a word at ${describeSeparators(theirs)}. Snipsy uses ${describeSeparators(current)}. The change applies to all your snippets, and you can edit it in general settings.${cut === "" ? "" : ` ${cut}`}`,
            500,
          ),
        )
        .addToggle((t) => {
          t.setValue(false).onChange((value) => {
            takeSeparators = value;
            showInfo();
          });
        });
      modal.contentEl.insertBefore(row.settingEl, modal.contentEl.querySelector(".modal-button-container"));
    }
    // Skipped records and warnings are visible BEFORE the user applies
    // (same injection as the Espanso flow). Redrawn when the separators
    // switch changes what the notes count.
    let infoEl: HTMLElement | null = null;
    function showInfo(): void {
      const view = reported();
      if (!hasReport(view)) {
        infoEl?.remove();
        infoEl = null;
        return;
      }
      if (!infoEl) {
        infoEl = modal.contentEl.createDiv({
          cls: "snipsy-espanso-skip-status",
          attr: { "aria-live": "polite" },
        });
        modal.contentEl.insertBefore(infoEl, modal.contentEl.firstChild);
      }
      infoEl.setText(formatTextSnippetsSummary(parsedCount, view));
    }
    showInfo();
  }

  private report(
    statusEl: HTMLElement,
    changedCount: number,
    parsedCount: number,
    parsed: TextSnippetsImportResult,
  ): void {
    const base =
      changedCount === 0
        ? `No changes: "${GROUP_SLUG}" already matches your library`
        : `Imported ${changedCount} snippet${changedCount === 1 ? "" : "s"} into "${GROUP_SLUG}"`;
    if (hasReport(parsed)) {
      const msg = formatTextSnippetsSummary(parsedCount, parsed);
      statusEl.setText(msg);
      statusEl.show();
      new Notice(`${base}. ${msg}`);
    } else {
      new Notice(base);
    }
  }
}

import type { EditorView } from "@codemirror/view";
import type { PackageItem } from "./services/community-packages";
import type { PatternRule } from "./engine/types";

/**
 * Shape of the object `app.setting.openTabById("hotkeys")` returns —
 * Obsidian's internal `HotkeysSettingTab`. Undocumented (not part of
 * `obsidian.d.ts`); every member is optional so callers must feature-
 * detect before use (see `BasicTab.applyHotkeySearchQuery`) rather
 * than assume the shape. Community plugins commonly reach for either
 * a `setQuery` method or the raw `searchComponent` — we try both and
 * no-op if neither is present, so an Obsidian internals change never
 * throws, it just silently loses the search-prefill nicety.
 */
export interface HotkeysTabHandle {
    setQuery?(query: string): void;
    searchComponent?: {
        setValue?(value: string): void;
        onChanged?(): void;
    };
}

// Augment Obsidian's App type with internal APIs we rely on. These exist at
// runtime but aren't part of the public obsidian.d.ts.
declare module "obsidian" {
    interface App {
        setting: {
            open(): void;
            openTabById(id: string): HotkeysTabHandle | undefined;
        };
        version: string;
    }
    // Obsidian's editor wraps a CodeMirror 6 view and exposes it as `cm`
    // (undocumented, absent on a legacy editor), used to drive field sessions.
    interface Editor {
        cm?: EditorView;
    }
}

export interface SnipSidianSettings {
    snippets: Record<string, string>;
    /**
     * B-137: opt-in trigger-prefix mode. Additive, defaults preserve
     * current behavior exactly — `requirePrefix` unset/`false` means
     * "off" (byte-identical to pre-1.3.0). `prefixChar` defaults to
     * `":"` when unset. One global mode; no per-snippet opt-out.
     */
    expansion?: {
        requirePrefix?: boolean;
        prefixChar?: string;
        /** B-176: opt-in. Mark the expanded text and let Backspace
         *  right after an expansion restore `trigger + separator`.
         *  Unset/`false` = off (default). */
        highlight?: boolean;
        /** B-255: expand a trigger as it is typed (on a separator).
         *  Unset = `true` (the behavior before this setting existed). */
        onType?: boolean;
        /** B-255: Tab expands the trigger before the caret. Unset =
         *  `false`. Tab keeps field-session behavior (B-243) first. */
        onTab?: boolean;
        /** B-258: the characters that end a word, besides whitespace.
         *  Unset = `DEFAULT_SEPARATORS`. Stored as typed, read through
         *  `effectiveSeparators`. */
        separators?: string;
    };
    /**
     * B-138: per-group enable/disable. Top-level (not under `ui`) —
     * this is behavior (disabled groups don't expand and are hidden
     * from the picker), not UI display state. Group slugs listed
     * here are skipped by `getDict`/`getAllSnippetsFlat`. Ungrouped
     * entries (empty group slug `""`) can never appear here — the
     * UI has no affordance to disable "Ungrouped".
     */
    disabledGroups?: string[];
    /**
     * B-168: groups whose snippets and pattern rules also expand inside fenced
     * code, inline code and math. Absent or empty = none (the default: Snipsy
     * stays quiet there). YAML frontmatter stays quiet for every group. A group
     * that is in `disabledGroups` too stays off everywhere. Read it through
     * `store/code-groups.ts`.
     */
    codeGroups?: string[];
    /**
     * B-217: ids of the shipped-default upgrades already looked at (`table@1.11.0`), see
     * `src/core/defaults-upgrade.ts`. An id in here is never run again, so a value the user sets back is kept.
     */
    defaultsUpgraded?: string[];
    /**
     * ADR-0008: regex triggers. Local only, additive (absent = none). Every
     * rule goes through the S-015 gate (`engine/patterns.ts`) before it can
     * reach the hot path, whichever way it got in; a rule that fails is
     * disabled alone. `group` follows `disabledGroups`.
     */
    patterns?: PatternRule[];
    ui?: {
        groupOpen?: Record<string, boolean>;
        /** Stored as a string for forward-compatibility — runtime narrowing
         *  + migration of pre-1.1.0 values happens in `UIStateManager.loadActiveTab`. */
        activeTab?: string;
    };
    communityPackages?: {
        cache?: {
            packages: PackageItem[];
            lastUpdated: number;
        };
    };
}

export interface SnippetItem {
    id: string;            // stable id, can use folder/trigger as key
    folder: string;        // "arrows", "callouts", ...
    trigger: string;       // "->"
    replacement: string;   // "→" or callout block
    keywords?: string[];   // optional: for search
}

export interface SnippetSearchQuery {
    text: string;          // search string
    folder?: string;       // folder filter (optional)
    limit?: number;        // results threshold (e.g., 100)
}

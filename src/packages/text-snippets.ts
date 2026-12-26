// Converter from the "Text Snippets" plugin's data.json (plugin id
// `text-snippets-obsidian`) to { trigger: replacement } (B-174).
//
// Pure: no Obsidian imports, no I/O. The caller reads the file; this
// module only turns its text into snippets plus honest skip/warning
// reports, mirroring `espanso.ts` (B-139).
import { MAX_TABSTOP, codeRanges, countTabstops, escapeLiteralTabstops, explicitTabstop, findExplicitTabstop, mapTabstops } from "../engine/placeholders";
import {
    BLOCK_MARKER_TRIGGER_MESSAGE,
    BLOCK_MARKER_TRIGGER_RE,
    SINGLE_STRUCTURAL_TRIGGER_MESSAGE,
    SINGLE_STRUCTURAL_TRIGGER_RE,
    TRIGGER_CHARSET_UNICODE_DESCRIPTION,
    describeEmojiProblem,
    findInvisibleTriggerChar,
    isBadTrigger,
    isCompoundTrigger,
    isWordlessTrigger,
    WORDLESS_TRIGGER_MESSAGE,
    isSelectionTrigger,
    isSelectionTriggerWith,
    RESERVED_TRIGGER,
    RESERVED_TRIGGER_MESSAGE,
    selectionCharsetProblem,
    matchesTriggerCharset,
    normalizeTrigger,
} from "../engine/triggers";
import { DEFAULT_SEPARATORS, cleanSeparators } from "../shared/delimiters";
import { INSTALL_MAX_REPLACEMENT_LEN, INSTALL_MAX_TRIGGER_LEN } from "../services/package-validator";

/** Id of the abandoned "Text Snippets" community plugin (B-174). */
export const TEXT_SNIPPETS_PLUGIN_ID = "text-snippets-obsidian";

/** Group the imported snippets land in (already a valid slug). */
export const TEXT_SNIPPETS_GROUP_SLUG = "text-snippets";

/** One record that couldn't be imported, and why. */
export interface TextSnippetsSkip {
    /** Best-effort label: the trimmed trigger, or the start of the
     *  record when it has no ` : ` separator. Untrusted: sanitize
     *  before showing it in a Notice. */
    trigger: string;
    reason: string;
}

/** A snippet that was imported, but not byte-for-byte as written. */
export interface TextSnippetsWarning {
    trigger: string;
    message: string;
}

export interface TextSnippetsImportResult {
    snippets: Record<string, string>;
    skipped: TextSnippetsSkip[];
    warnings: TextSnippetsWarning[];
    /** Import-wide remarks that belong to no single snippet (today: how
     *  triggers with spaces expand). Plain text made here, never from the
     *  file. */
    notes: string[];
    /** B-258: the word delimiters set there, as Snipsy separators. Absent
     *  when they are that plugin's defaults. */
    separators?: string;
}

/** Defaults of the source plugin (`main.ts` v0.1.2). */
const DEFAULT_END = "$end$";
const DEFAULT_NEWLINE = "$nl$";
const DEFAULT_STOP = "$tb$";
const DEFAULT_PASTE = "$pst$";

/** A bare `$N` goes up to `$9`; past it a field is written `{{tab:N}}`. */
const MAX_BARE_STOP = 9;

/** Private-use stand-ins for a stop and the end marker until their spelling is known. */
const STOP_MARK = "\uE004";
const END_MARK = "\uE006";
const MARKS_RE = /[\uE004\uE006]/g;

/** What follows `$N` when Snipsy would not read it as a field (mirrors the
 *  lookahead of `TABSTOP_RE` in `engine/placeholders.ts`). */
const STOP_GLUED_RE = /^(?:[\p{L}\p{N}_]|[.,][0-9])/u;

/** Separator between trigger and replacement in one record. */
const PAIR_SEPARATOR = " : ";

/** Same cap as `validatePackageForInstall` (trigger length). */
const MAX_TRIGGER_LEN = INSTALL_MAX_TRIGGER_LEN;

/** The sample record the source plugin ships as its default
 *  `snippets_file`; importing it would just add a junk `snippets` snippet. */
const SAMPLE_TRIGGER = "snippets";
const SAMPLE_REPLACEMENT = "It is an obsidian plugin, that replaces your selected text.";

/** Longest record preview kept as a skip label. */
const LABEL_MAX = 40;

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function markerOrDefault(value: unknown, fallback: string): string {
    return typeof value === "string" && value.length > 0 ? value : fallback;
}

/**
 * Splits the raw textarea into records on `\n` NOT preceded by the
 * newline marker (their `(?<!\$nl\$)\n`). Done by hand instead of a
 * lookbehind regex: lookbehind is missing on older iOS WebViews and
 * this runs on mobile. Empty (or whitespace-only) records are dropped.
 */
function splitRecords(text: string, newlineMarker: string): string[] {
    const records: string[] = [];
    let acc: string | null = null;
    for (const chunk of text.replace(/\r\n?/g, "\n").split("\n")) {
        acc = acc === null ? chunk : `${acc}\n${chunk}`;
        if (!acc.endsWith(newlineMarker)) {
            records.push(acc);
            acc = null;
        }
    }
    if (acc !== null) records.push(acc);
    return records.filter((r) => r.trim().length > 0);
}

interface Markers {
    end: string;
    newline: string;
    stop: string;
    paste: string;
}

/**
 * Translates one replacement's escapes in a SINGLE pass, so the order
 * of substitutions can't interfere (a produced `\n` is never re-stripped,
 * a produced `$clipboard` never re-scanned):
 *   - raw newline          -> removed (the source plugin deletes them)
 *   - <newline marker>     -> "\n"
 *   - first <end marker>   -> "$|" (but see below); later ones removed (warning)
 *   - <paste marker>       -> "$clipboard"
 *   - <stop marker>        -> field 1, 2, ... in order of appearance (Tab
 *     walks them). Written `$N` where Snipsy reads that as a field, and
 *     `{{tab:N}}` where it would not: right before a letter, a digit, `_` or
 *     `.5`, right after a backslash, inside fenced or inline code, and from
 *     the tenth stop on (a lone such stop is just the cursor, `$|`). Past
 *     ninety-nine they are removed (warning).
 *   - ONE stop and an end marker: the source plugin puts the cursor at the
 *     stop and drops the end. In Snipsy a single field is only the caret and
 *     `$|` wins over it, so the end marker becomes field 2: the caret starts
 *     at the stop and Tab goes on to the end.
 *   - a literal `$1`..`$9` in a record that has stop markers would turn
 *     into a field, so it is escaped (`\$5`) with a warning.
 */
function translateReplacement(
    raw: string,
    markers: Markers,
): { text: string; warnings: string[] } {
    const alternation = [markers.newline, markers.end, markers.paste, markers.stop]
        .sort((a, b) => b.length - a.length)
        .map(escapeRegExp)
        .concat("\\n")
        .join("|");
    let endSeen = false;
    let extraEnd = false;
    // The stand-in characters themselves must not come from the data.
    let translated = raw.replace(MARKS_RE, "").replace(new RegExp(alternation, "g"), (token) => {
        if (token === "\n") return "";
        if (token === markers.newline) return "\n";
        if (token === markers.end) {
            if (endSeen) {
                extraEnd = true;
                return "";
            }
            endSeen = true;
            return END_MARK;
        }
        if (token === markers.paste) return "$clipboard";
        return STOP_MARK;
    });
    const warnings: string[] = [];
    // Snipsy reads `{{tab:N}}` as a field, with a number of its own that can repeat one given to a stop marker.
    const literalStop = findExplicitTabstop(translated);
    if (literalStop !== undefined) {
        warnings.push(`"${literalStop}" in the text becomes a Tab stop in Snipsy`);
    }
    if (translated.includes(STOP_MARK)) {
        const escaped = escapeLiteralTabstops(translated);
        if (escaped !== translated) {
            translated = escaped;
            warnings.push("literal $1 to $9 escaped (\\$N) so it stays text next to tab stops");
        }
    }
    // Second pass: how a field is written depends on the text around it. The
    // stand-ins are no backticks, so the code ranges are those of the result.
    const oneStop = translated.split(STOP_MARK).length === 2;
    const endIsField = oneStop && endSeen;
    // A lone field is only the caret, and `$|` says that in fewer characters.
    const loneStop = oneStop && !endSeen && !translated.includes("$|");
    const ranges = codeRanges(translated);
    let r = 0;
    const spell = (n: number, at: number): string => {
        while (r < ranges.length && (ranges[r]?.[1] ?? 0) <= at) r++;
        const range = ranges[r];
        const inCode = range !== undefined && at >= range[0];
        const glued = translated[at - 1] === "\\" || STOP_GLUED_RE.test(translated.slice(at + 1, at + 3));
        if (n <= MAX_BARE_STOP && !inCode && !glued) return `$${n}`;
        return loneStop ? "$|" : explicitTabstop(n);
    };
    let stops = 0;
    let overflow = false;
    const text = translated.replace(MARKS_RE, (mark: string, at: number) => {
        if (mark === END_MARK) return endIsField ? spell(2, at) : "$|";
        stops++;
        if (stops <= MAX_TABSTOP) return spell(stops, at);
        overflow = true;
        return "";
    });
    // A literal `$|` wins over one field when the snippet is inserted, so the stop would be dropped.
    // A literal `{{tab:N}}` makes a second field, and then the fields are kept.
    if (oneStop && !endSeen && !loneStop && countTabstops(text) < 2) {
        warnings.push("literal $| in the text: Snipsy puts the cursor there and drops the one tab stop");
    }
    if (overflow) warnings.push(`more than ${MAX_TABSTOP} tab stops, the extra ones removed`);
    if (extraEnd) warnings.push("extra cursor markers removed, only the first is kept");
    return { text, warnings };
}

/** Returns a skip reason when Snipsy can't take this trigger, else null.
 *  Mirrors what `validatePackageForInstall` rejects per trigger with
 *  `allowUnicode` and `allowSelectionTriggers` on (the import opts in), so one
 *  bad trigger is reported here instead of failing the whole import. */
function triggerProblem(trigger: string): string | null {
    if (trigger.length === 0) return "empty trigger";
    if (trigger.length > MAX_TRIGGER_LEN) return `trigger is longer than ${MAX_TRIGGER_LEN} characters`;
    if (SINGLE_STRUCTURAL_TRIGGER_RE.test(trigger)) return `trigger not allowed: ${SINGLE_STRUCTURAL_TRIGGER_MESSAGE}`;
    if (BLOCK_MARKER_TRIGGER_RE.test(trigger)) return `trigger not allowed: ${BLOCK_MARKER_TRIGGER_MESSAGE}`;
    if (trigger === RESERVED_TRIGGER) return `trigger ${RESERVED_TRIGGER_MESSAGE}`;
    if (isWordlessTrigger(trigger)) return `trigger ${WORDLESS_TRIGGER_MESSAGE}`;
    if (isBadTrigger(trigger)) return "trigger contains /, \\, $, a tab or a special space, which Snipsy can't use";
    const invisible = findInvisibleTriggerChar(trigger);
    if (invisible) return `trigger contains an invisible character (${invisible})`;
    const emojiProblem = describeEmojiProblem(trigger);
    if (emojiProblem) return emojiProblem;
    if (isCompoundTrigger(trigger)) {
        const problem = selectionCharsetProblem(trigger, true);
        return problem === null ? null : `trigger ${problem}`;
    }
    if (!matchesTriggerCharset(trigger, true)) return `trigger can only contain ${TRIGGER_CHARSET_UNICODE_DESCRIPTION}`;
    return null;
}

/** In the default `wordDelimiters` of the source plugin, not in Snipsy's default separators: `$ < > \ /`. */
const EXTRA_DEFAULT_DELIMITERS = "$<>\\/";

/**
 * B-258: the source plugin's `wordDelimiters` as Snipsy separators, or
 * `undefined` when they come to Snipsy's own default. Its defaults also hold
 * `$ < > \ /`; those are always left out, even from a set someone changed,
 * because `<` and `>` would turn off arrows such as `->` for a person who only
 * added `-`. A character that was added is kept; one that was removed stays gone.
 */
export function customSeparators(wordDelimiters: unknown): string | undefined {
    if (typeof wordDelimiters !== "string") return undefined;
    const chars = Array.from(cleanSeparators(wordDelimiters))
        .filter((ch) => !EXTRA_DEFAULT_DELIMITERS.includes(ch))
        .join("");
    return sameCharacters(chars, DEFAULT_SEPARATORS) ? undefined : chars;
}

/** Two sets of characters, each without repeats: equal whatever the order. */
export function sameCharacters(a: string, b: string): boolean {
    return a.length === b.length && Array.from(a).every((ch) => b.includes(ch));
}

const SELECTION_NOTE_RE = /^\d+ triggers? (?:has|have) spaces or separators: /;

/** B-257: these came across but typing will not expand them, so say how to. */
function selectionNotes(triggers: Iterable<string>, separators?: string): string[] {
    const isSep = separators === undefined ? isSelectionTrigger : (key: string): boolean =>
        isSelectionTriggerWith(key, (ch) => /^\s$/.test(ch) || separators.includes(ch));
    const count = Array.from(triggers).filter(isSep).length;
    if (count === 0) return [];
    return [
        `${count} trigger${count === 1 ? " has" : "s have"} spaces or separators: select the text and run "Expand trigger at cursor", or press Tab with "Expand on Tab" on`,
    ];
}

/**
 * The parser counts the phrase triggers it found; a later step can drop some (a trigger another group already
 * holds, one the install gate refuses). Replaces that count in `notes` with one over the triggers that are
 * really imported, so the note never promises more than was written. `separators`: count with these characters
 * (plus whitespace) instead of the ones in effect, for the set the import preview offers.
 */
export function withSelectionNotes(notes: readonly string[], imported: Iterable<string>, separators?: string): string[] {
    return [...selectionNotes(imported, separators), ...notes.filter((note) => !SELECTION_NOTE_RE.test(note))];
}

function preview(record: string): string {
    const flat = record.replace(/\s+/g, " ").trim();
    return flat.length > LABEL_MAX ? `${flat.slice(0, LABEL_MAX)}…` : flat;
}

/**
 * Parses the text of `<configDir>/plugins/text-snippets-obsidian/data.json`.
 *
 * `snippets_file` (the raw textarea) is the source of truth; `snippets`
 * (their derived cache, possibly stale) is used only when
 * `snippets_file` is absent. The four markers are user-configurable and
 * read from the file, falling back to the defaults when missing, empty
 * or not a string. Other fields are ignored.
 *
 * Throws an `Error` with a readable message on malformed JSON or on a
 * wrong-typed `snippets_file` / `snippets`; the UI surfaces it.
 *
 * Decision: replacements that already contain Snipsy placeholder syntax
 * (`$date`, `$|`, `$1`) are left untouched. The source plugin has no
 * such syntax, so a literal occurrence is far more likely intended
 * (the user may already have switched to Snipsy placeholders) than an
 * accident, and rewriting user text is the worse failure.
 */
export function textSnippetsDataToSnippets(jsonText: string): TextSnippetsImportResult {
    let data: unknown;
    try {
        data = JSON.parse(jsonText);
    } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        throw new Error(`Text Snippets data.json is not valid JSON: ${detail}`, { cause: err });
    }
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
        throw new Error("Text Snippets data.json must contain a JSON object");
    }
    const obj = data as Record<string, unknown>;

    const markers: Markers = {
        end: markerOrDefault(obj.endSymbol, DEFAULT_END),
        newline: markerOrDefault(obj.newlineSymbol, DEFAULT_NEWLINE),
        stop: markerOrDefault(obj.stopSymbol, DEFAULT_STOP),
        paste: markerOrDefault(obj.pasteSymbol, DEFAULT_PASTE),
    };

    let records: string[];
    if (obj.snippets_file !== undefined && obj.snippets_file !== null) {
        if (typeof obj.snippets_file !== "string") {
            throw new Error("Text Snippets data.json: 'snippets_file' must be a string");
        }
        records = splitRecords(obj.snippets_file, markers.newline);
    } else if (obj.snippets !== undefined && obj.snippets !== null) {
        const cache = obj.snippets;
        if (!Array.isArray(cache) || !cache.every((s): s is string => typeof s === "string")) {
            throw new Error("Text Snippets data.json: 'snippets' must be a list of strings");
        }
        records = cache.filter((r) => r.trim().length > 0);
    } else {
        records = [];
    }

    // A Map, not a plain object: attacker-controlled triggers such as
    // `__proto__` / `constructor` must never hit object-prototype
    // semantics while deduplicating (S-004/S-008 family).
    const found = new Map<string, { replace: string; warnings: string[] }>();
    const skipped: TextSnippetsSkip[] = [];

    for (const record of records) {
        const idx = record.indexOf(PAIR_SEPARATOR);
        if (idx < 0) {
            skipped.push({ trigger: preview(record), reason: "no ' : ' separator" });
            continue;
        }
        // NFC: one canonical spelling per trigger (the matcher also tries the
        // composed form of what was typed). Done before validation and the
        // duplicate check.
        const trigger = normalizeTrigger(record.slice(0, idx)).normalize("NFC");
        const problem = triggerProblem(trigger);
        if (problem) {
            // An empty trigger has nothing to show: label by the replacement
            // so the line never starts with the bare separator.
            const label = trigger || `(no trigger) ${preview(record.slice(idx + PAIR_SEPARATOR.length))}`.trim();
            skipped.push({ trigger: label, reason: problem });
            continue;
        }
        // Everything after the FIRST separator, ` : ` inside the text
        // preserved (their own importer truncates there, issue #51).
        const { text, warnings } = translateReplacement(record.slice(idx + PAIR_SEPARATOR.length), markers);
        if (trigger === SAMPLE_TRIGGER && text === SAMPLE_REPLACEMENT) {
            skipped.push({ trigger, reason: "sample snippet from the Text Snippets plugin" });
            continue;
        }
        if (text.length === 0) {
            skipped.push({ trigger, reason: "empty replacement" });
            continue;
        }
        // Only cursor markers and stops (`$N` or `{{tab:N}}`) insert nothing; the engine decides what a stop is.
        if (mapTabstops(text, () => "").split("$|").join("").length === 0) {
            skipped.push({ trigger, reason: "only tab stops or cursor markers, nothing to insert" });
            continue;
        }
        if (text.length > INSTALL_MAX_REPLACEMENT_LEN) {
            skipped.push({ trigger, reason: `replacement is longer than ${INSTALL_MAX_REPLACEMENT_LEN} characters` });
            continue;
        }
        if (found.has(trigger)) {
            skipped.push({ trigger, reason: "duplicate trigger, later one kept" });
        }
        found.set(trigger, { replace: text, warnings });
    }

    const warningList: TextSnippetsWarning[] = [];
    for (const [trigger, { warnings }] of found) {
        for (const message of warnings) warningList.push({ trigger, message });
    }
    // fromEntries defines own properties, so a `__proto__` key stays data.
    const snippets = Object.fromEntries(
        Array.from(found, ([trigger, { replace }]): [string, string] => [trigger, replace]),
    );
    return {
        snippets,
        skipped,
        warnings: warningList,
        notes: selectionNotes(found.keys()),
        separators: customSeparators(obj.wordDelimiters),
    };
}

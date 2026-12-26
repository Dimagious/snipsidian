/**
 * Trigger-key normalisation and validation.
 *
 * Triggers are the user-typed strings that the expander watches for
 * between separators (see `src/shared/delimiters.ts`). Normalising
 * and validating them is an `engine/` concern — these helpers live
 * here so all the install paths (community packages, Espanso import,
 * Settings Add-snippet) call the same shape-check.
 *
 * Moved from `services/utils.ts` in 1.1.6 (B-026); regex literals
 * lifted out of `isBadTrigger`'s function body in the same change
 * (B-072) since the function runs on the per-keystroke hot path.
 */
import { isSeparator } from "../shared/delimiters";

/**
 * Normalise a trigger key for storage in Snipsy's settings.
 *
 * Espanso convention is `:foo` or `:foo:` (leading colon, sometimes
 * trailing too). Snipsy's engine treats `:` as a separator
 * (`src/shared/delimiters.ts`), so a stored key like `:foo:` is
 * unreachable — typing `:foo:<space>` produces an empty trigger
 * candidate, and typing `:foo<space>` produces candidate `foo`.
 *
 * Strip leading + trailing colons so the stored key is what the
 * engine will actually match. This is what the install paths for
 * both community packages and Espanso imports call before writing
 * to `settings.snippets`.
 */
export function normalizeTrigger(raw: string): string {
    return raw.trim().replace(/^:+/, "").replace(/:+$/, "");
}

/**
 * Characters that disqualify a string from being a trigger key: `/` and
 * `\` (the store key is `<group>/<trigger>`, S-006), `$` (placeholder
 * syntax) and any whitespace but a plain space. Hyphen is NOT forbidden:
 * word-bound matching handles `--` and `a-b` fine (B-171). A space or a
 * separator (`src/shared/delimiters.ts`) makes a trigger that expands from a
 * selection only, see {@link isSelectionTrigger} (B-257).
 */
const FORBIDDEN_CHARS_RE = /[/\\$]|[^\S ]/;

/**
 * Strict ASCII allowlist for triggers arriving from untrusted sources
 * (community submission + install gate): letters, digits, `:` `_` and the
 * symbols `- < > = + ~ * ^ | &`. Excludes `/` `\` `$` and all separators.
 * Shared by `package-validator.ts` so both gates stay in sync (B-171).
 */
export const TRIGGER_CHARSET_RE = /^[a-zA-Z0-9:_<>=+~*^|&-]+$/;

/**
 * Wider allowlist for the Text Snippets import only (opt-in, never used by
 * community packs): every visible character a hand-added trigger may hold, so
 * `прив`, `δ`, `café`, `日付`, `@me`, `#t`, `50%`, `€` and `→` survive. That is
 * Unicode letters, combining marks (nonspacing and spacing, not enclosing),
 * numbers, punctuation and symbols, minus `FORBIDDEN_CHARS_RE` and minus the
 * backtick: an unpaired one opens inline code, where
 * nothing expands (a paired `x` could fire, but the import skips every backtick).
 * Whitespace, format characters (zero-width joiner/space, bidi overrides
 * `\p{Cf}`), controls and private-use stay out. {@link matchesTriggerCharset}
 * pairs it with the emoji sequence rule, {@link TRIGGER_INVISIBLE_RE} and
 * {@link TRIGGER_LEADING_MARK_RE}: some letters, marks and symbols draw nothing.
 */
export const TRIGGER_CHARSET_UNICODE_RE =
    /^(?:(?![.,!?;()[\]{}"'/\\$`])[\p{L}\p{Mn}\p{Mc}\p{N}\p{P}\p{S}])+$/u;

/**
 * One emoji as the keyboard types it, with the invisible code points that
 * belong to it: a keycap (`1` U+FE0F U+20E3), the flags of England, Scotland
 * and Wales (tag characters), or a pictograph with an optional variation
 * selector or skin tone, joined to more of them by U+200D (the family, the
 * heart on fire). Those code points are allowed here and nowhere else: a
 * joiner or a selector next to a letter still makes a trigger that looks like
 * another one. Flags of countries are pairs of ordinary symbols and need no rule.
 *
 * A pictograph is an assigned code point that has the Extended_Pictographic
 * property: that property also covers the reserved, still unassigned ranges
 * (U+1FC00 and the like), which are not emoji and stay refused. Built on first
 * use, not at load: if an old WebView does not know these Unicode properties,
 * the plugin must still load ({@link emojiPatterns}).
 */
const PICTOGRAPH_SOURCE = "(?!\\p{Cn})\\p{Extended_Pictographic}";
const PICTOGRAPH_UNIT_SOURCE = `${PICTOGRAPH_SOURCE}(?:\\uFE0E|\\uFE0F|\\p{Emoji_Modifier})?`;
const EMOJI_SEQUENCE_SOURCE =
    "[0-9#*]\\uFE0F\\u20E3|\\u{1F3F4}\\u{E0067}\\u{E0062}(?:\\u{E0065}\\u{E006E}\\u{E0067}|\\u{E0073}\\u{E0063}\\u{E0074}|\\u{E0077}\\u{E006C}\\u{E0073})\\u{E007F}|" +
    `${PICTOGRAPH_UNIT_SOURCE}(?:\\u200D${PICTOGRAPH_UNIT_SOURCE})*`;

/** A pictograph this engine's Unicode tables do not assign yet: an emoji newer
 *  than the device, or a reserved code point. */
const UNKNOWN_PICTOGRAPH_SOURCE = "(?=\\p{Cn})\\p{Extended_Pictographic}";

/** `undefined`: not built yet. `null`: this engine cannot build it. */
let emojiSequenceRe: RegExp | null | undefined;
let unknownPictographRe: RegExp | null = null;

/** The emoji pattern, or null when the engine does not know the Unicode
 *  properties it needs. Logged once; the callers then treat a trigger as
 *  having no emoji: plain symbol emoji still pass as symbols, and sequences
 *  with joiners or selectors (`❤️`, keycaps, the flags of England, Scotland and
 *  Wales) are skipped as invisible characters. */
function emojiPatterns(): RegExp | null {
    if (emojiSequenceRe !== undefined) return emojiSequenceRe;
    try {
        emojiSequenceRe = new RegExp(EMOJI_SEQUENCE_SOURCE, "gu");
        unknownPictographRe = new RegExp(UNKNOWN_PICTOGRAPH_SOURCE, "u");
    } catch (err) {
        emojiSequenceRe = null;
        unknownPictographRe = null;
        console.error("[snipsy] emoji triggers are limited: this Obsidian cannot read Unicode emoji properties", err);
    }
    return emojiSequenceRe;
}

/** Forget the built pattern (tests only). */
export function resetEmojiPatternsForTests(): void {
    emojiSequenceRe = undefined;
    unknownPictographRe = null;
}

/** `trigger` with every whole emoji replaced by a plain letter, so the checks
 *  below see only the code points outside emoji. */
function withoutEmoji(trigger: string): string {
    const re = emojiPatterns();
    return re ? trigger.replace(re, "x") : trigger;
}

/** True when a combining mark follows a whole emoji: it would stick to the
 *  placeholder letter {@link withoutEmoji} leaves, and the pair would pass. */
function hasMarkAfterEmoji(trigger: string): boolean {
    const re = emojiPatterns();
    if (!re) return false;
    for (const m of trigger.matchAll(re)) {
        if (TRIGGER_LEADING_MARK_RE.test(trigger.slice(m.index + m[0].length))) return true;
    }
    return false;
}

/** A keycap (digit, `#` or `*` plus U+20E3) without U+FE0F between them. */
const BARE_KEYCAP_RE = /[0-9#*]\u20E3/;

/** The specific reason a trigger is refused because of how an emoji is
 *  written, or null when emoji are not the problem. */
export function describeEmojiProblem(trigger: string): string | null {
    if (BARE_KEYCAP_RE.test(trigger)) {
        return "trigger has a keycap without the variation selector U+FE0F, so it is not a whole emoji";
    }
    if (hasMarkAfterEmoji(trigger)) return "trigger has a combining mark right after an emoji";
    emojiPatterns(); // builds unknownPictographRe too
    const unknown = unknownPictographRe?.exec(trigger);
    if (unknown) {
        const cp = (unknown[0].codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0");
        return `trigger has a character this device does not know as an emoji (U+${cp})`;
    }
    return null;
}

/** Code points that render as nothing yet pass the letter/mark classes:
 *  combining grapheme joiner, Hangul fillers (U+115F, U+1160, U+3164, U+FFA0),
 *  Khmer inherent vowels (U+17B4, U+17B5), Mongolian free variation selectors,
 *  variation selectors (BMP and supplement), Khitan filler (U+16FE4), Brahmi
 *  number joiner (U+1107F), Duployan thick letter selector (U+1BC9D), Egyptian
 *  hieroglyph mirror (U+13440); and the blank symbols: the empty Braille
 *  pattern (U+2800), the object replacement character (U+FFFC) and the musical
 *  null notehead (U+1D159). */
export const TRIGGER_INVISIBLE_RE =
    // eslint-disable-next-line no-misleading-character-class -- code points to REJECT, matched one by one
    /[\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2800\u3164\uFE00-\uFE0F\uFFA0\uFFFC\u{16FE4}\u{1107F}\u{1BC9D}\u{13440}\u{1D159}\u{E0100}-\u{E01EF}]/u;

/** A trigger that opens with a combining mark has nothing to attach to. */
export const TRIGGER_LEADING_MARK_RE = /^\p{M}/u;

/** Joiners that are legitimate in some scripts (Persian, Indic) but invisible;
 *  triggers with them are skipped and the skip reason names the character. */
const TRIGGER_JOINER_RE = /[\u200C\u200D]/;

/** Any other format character (soft hyphen, ZWSP, U+2060, bidi marks and overrides). */
const TRIGGER_FORMAT_RE = /\p{Cf}/u;

/** The first invisible code point in `trigger` as `U+XXXX`, or null. Covers
 *  {@link TRIGGER_INVISIBLE_RE}, the ZWNJ/ZWJ joiners and any `\p{Cf}` code point,
 *  except the ones that are part of an emoji (the emoji sequence rule). */
export function findInvisibleTriggerChar(trigger: string): string | null {
    const plain = withoutEmoji(trigger);
    const m = TRIGGER_INVISIBLE_RE.exec(plain) ??
        TRIGGER_JOINER_RE.exec(plain) ??
        TRIGGER_FORMAT_RE.exec(plain);
    if (!m) return null;
    const cp = m[0].codePointAt(0) ?? 0;
    return `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
}

/** True when `trigger` passes the charset: ASCII only by default, the
 *  wider Unicode set when `allowUnicode` is on (Text Snippets import). */
export function matchesTriggerCharset(trigger: string, allowUnicode = false): boolean {
    if (!allowUnicode) return TRIGGER_CHARSET_RE.test(trigger);
    const plain = withoutEmoji(trigger);
    return (
        TRIGGER_CHARSET_UNICODE_RE.test(plain) &&
        !TRIGGER_INVISIBLE_RE.test(plain) &&
        !TRIGGER_LEADING_MARK_RE.test(plain) &&
        !hasMarkAfterEmoji(trigger)
    );
}

/**
 * A lone `-`, `+`, `*`, `>` or `|` would fire on every Markdown list bullet,
 * blockquote marker or table pipe. Multi-char forms (`--`, `->`, `>=`) are fine.
 */
export const SINGLE_STRUCTURAL_TRIGGER_RE = /^[-+*>|]$/;

export const SINGLE_STRUCTURAL_TRIGGER_MESSAGE =
    "a single -, +, *, > or | would rewrite Markdown lists, quotes and tables";

/**
 * `#` to `######` and `%%`: a space follows them in every heading and every
 * Obsidian comment, so as triggers they would rewrite those. Checked on the
 * Text Snippets import only. A hand-added one stays allowed, as it always was:
 * refusing it now would lock a snippet someone already has out of editing and
 * out of their own JSON backup.
 */
export const BLOCK_MARKER_TRIGGER_RE = /^(?:#{1,6}|%%)$/;

export const BLOCK_MARKER_TRIGGER_MESSAGE =
    "# to ###### and %% would rewrite Markdown headings and Obsidian comments";

/** Human-readable form of `TRIGGER_CHARSET_RE` for error messages / hints. */
export const TRIGGER_CHARSET_DESCRIPTION =
    "letters, numbers, colons, underscores, and the symbols - < > = + ~ * ^ | &";

/** Human-readable form of `TRIGGER_CHARSET_UNICODE_RE`. */
export const TRIGGER_CHARSET_UNICODE_DESCRIPTION =
    "letters of any language, numbers, emoji and symbols, but no spaces, separators, backticks, / \\ or $";

/** The JSON backup keeps the pattern rules under this key (`core/json-backup.ts`), so no snippet may be named so:
 *  exported without a group, it would take the rules' place. */
export const RESERVED_TRIGGER = "snipsy patterns";

/** Why `snipsy patterns` is refused, for the places that show a reason. */
export const RESERVED_TRIGGER_MESSAGE = `"${RESERVED_TRIGGER}" is reserved for the JSON backup`;

/** A space or any other separator: typing one ends the word, so a trigger that holds one is never typed. */
export const HAS_SEPARATOR_RE = /[\s.,!?;:()[\]{}"']/;

/** `...`, `()` or `?!`: separators only, so no word could ever be typed or selected as the trigger. */
export function isWordlessTrigger(key: string): boolean {
    return HAS_SEPARATOR_RE.test(key) && key.split(HAS_SEPARATOR_RE).every((word) => word.length === 0);
}

/** Completes "trigger ..." or "Invalid trigger: it ...". */
export const WORDLESS_TRIGGER_MESSAGE = "has only spaces and punctuation, no letter, number or symbol";

function isBadTriggerShape(key: string): boolean {
    if (key.length === 0 || key !== key.trim() || key === RESERVED_TRIGGER) return true;
    return FORBIDDEN_CHARS_RE.test(key) || SINGLE_STRUCTURAL_TRIGGER_RE.test(key);
}

export function isBadTrigger(key: string): boolean {
    return isBadTriggerShape(key) || isWordlessTrigger(key);
}

/**
 * B-257: a trigger with a space or punctuation in it (`best regards`, `e.g.`,
 * `a:b`). Colons at the ends do not count: `:smile:` is the Espanso spelling
 * of `smile` ({@link normalizeTrigger}). What a trigger looks like, not how it
 * fires: that depends on the separators in effect, {@link isSelectionTrigger}.
 */
export function isCompoundTrigger(key: string): boolean {
    return HAS_SEPARATOR_RE.test(key) && normalizeTrigger(key) === key && !isBadTrigger(key);
}

/**
 * B-257: a trigger that holds one of the separators in effect. Typing cannot
 * fire it, because its first separator already ends the word; it expands when
 * exactly this text is selected and Tab or the command "Expand trigger at
 * cursor" is pressed, as in the Text Snippets plugin. With the "Word
 * separators" setting (B-258) `e.g.` can become a typed trigger and `->` one
 * that needs a selection.
 */
export function isSelectionTrigger(key: string): boolean {
    return isSelectionTriggerWith(key, isSeparator);
}

/** {@link isSelectionTrigger} for separators that are not the ones in effect yet (the import preview offers a set). */
export function isSelectionTriggerWith(key: string, isSep: (ch: string) => boolean): boolean {
    return Array.from(key).some(isSep) && normalizeTrigger(key) === key && !isBadTrigger(key);
}

/**
 * Why an {@link isCompoundTrigger} trigger fails its charset check, or `null` when it passes: it needs at least one
 * word between the default separators (`...` and `()` have none), and each word has to pass
 * {@link matchesTriggerCharset}. The text continues a sentence that starts with the trigger. The words are cut at
 * the default separators, not the live ones: what a trigger may contain does not change with the setting.
 */
export function selectionCharsetProblem(trigger: string, allowUnicode = false): string | null {
    const words = trigger.split(HAS_SEPARATOR_RE).filter((word) => word.length > 0);
    if (words.length === 0) return WORDLESS_TRIGGER_MESSAGE;
    const bad = words.find((word) => !matchesTriggerCharset(word, allowUnicode));
    if (bad === undefined) return null;
    const shown = bad.length > 20 ? `${bad.slice(0, 20)}…` : bad;
    return `has the word "${shown}", which can only contain ${
        allowUnicode ? TRIGGER_CHARSET_UNICODE_DESCRIPTION : TRIGGER_CHARSET_DESCRIPTION
    }`;
}

/** {@link selectionCharsetProblem} as a yes or no. */
export function matchesCompoundCharset(trigger: string, allowUnicode = false): boolean {
    return selectionCharsetProblem(trigger, allowUnicode) === null;
}

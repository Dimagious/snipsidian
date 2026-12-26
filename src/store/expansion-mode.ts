import { cleanSeparators, DEFAULT_SEPARATORS } from "../shared/delimiters";
import type { SnipSidianSettings } from "../types";

/**
 * B-255: manual expansion mode. Two independent switches under
 * `settings.expansion`; the defaults keep every existing install exactly as it
 * was (typing expands, Tab does not).
 */

/**
 * B-137: the prefix character in effect (`undefined` = prefix mode off). Anything but `:` or `;` falls back to `:`,
 * so corrupt or foreign saved data cannot silently kill expansion in prefix mode.
 */
export function effectivePrefix(settings: Pick<SnipSidianSettings, "expansion">): string | undefined {
    if (!settings.expansion?.requirePrefix) return undefined;
    const char = settings.expansion.prefixChar;
    return char === ":" || char === ";" ? char : ":";
}

/** Does typing a separator after a trigger expand it? Unset = yes. */
export function expandsOnType(settings: Pick<SnipSidianSettings, "expansion">): boolean {
    return settings.expansion?.onType !== false;
}

/** Does Tab expand the trigger before the caret? Unset = no. */
export function expandsOnTab(settings: Pick<SnipSidianSettings, "expansion">): boolean {
    return settings.expansion?.onTab === true;
}

let cleanedFrom = DEFAULT_SEPARATORS;
let cleaned = DEFAULT_SEPARATORS;
let joinedFrom = DEFAULT_SEPARATORS;
let joinedPrefix = "";
let joined = DEFAULT_SEPARATORS;

/**
 * B-258: the characters that end a word, besides whitespace. In prefix mode the prefix character always is one: the
 * engine finds the prefix by stopping at it. Runs for every character of a lookup, so the cleaned text and the
 * result with the prefix are kept: the same input gives back the same string without building a new one.
 */
export function effectiveSeparators(settings: Pick<SnipSidianSettings, "expansion">): string {
    const raw = settings.expansion?.separators;
    let chars = DEFAULT_SEPARATORS;
    if (typeof raw === "string") {
        if (raw !== cleanedFrom) {
            cleanedFrom = raw;
            cleaned = cleanSeparators(raw);
        }
        chars = cleaned;
    }
    const prefix = effectivePrefix(settings);
    if (prefix === undefined || chars.includes(prefix)) return chars;
    if (joinedFrom !== chars || joinedPrefix !== prefix) {
        joinedFrom = chars;
        joinedPrefix = prefix;
        joined = chars + prefix;
    }
    return joined;
}

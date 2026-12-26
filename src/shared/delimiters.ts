// delimiters.ts

/** Always separators, whatever the setting says. */
const WHITESPACE = [" ", "\t", "\n"];

/** The characters that end a word when the "Word separators" setting is untouched. */
export const DEFAULT_SEPARATORS = ".,!?;:()[]{}\"'";

export const DEFAULT_DELIMITERS = [...WHITESPACE, ...DEFAULT_SEPARATORS];

/** B-258: open inline code and math, so they cannot end a word. */
const NEVER_SEPARATORS = "`$";

let source: () => string = () => DEFAULT_SEPARATORS;
let cachedFor = DEFAULT_SEPARATORS;
let cached = DEFAULT_DELIMITERS;

/**
 * B-258: where the characters come from (the plugin passes its settings). One
 * set for the whole plugin on purpose: typing, Tab, patterns, the settings
 * pages and the trigger checks must agree on where a word ends. Read at use
 * time, so a changed setting needs no reload.
 */
export function readSeparatorsFrom(next: () => string): void {
    source = next;
}

/** What fires a trigger when typed after it: space, Tab, Enter and the characters in effect. */
export function wordDelimiters(): string[] {
    const chars = source();
    if (chars !== cachedFor) {
        cachedFor = chars;
        cached = [...WHITESPACE, ...chars];
    }
    return cached;
}

/** Does `ch` end a word? Any whitespace does, and the characters in effect. */
export function isSeparator(ch: string): boolean {
    return /^\s$/.test(ch) || wordDelimiters().includes(ch);
}

/**
 * The usable characters of what someone typed or of a foreign settings file:
 * punctuation and symbols of one UTF-16 unit, each once. Letters and digits
 * would cut triggers in half, whitespace is always a separator, and an emoji
 * cannot be told apart from half of another one. A backtick and `$` are never
 * separators: they open inline code and math, and the Markdown context is read
 * after the closing one, so as a separator it would expand inside them.
 */
export function cleanSeparators(raw: string): string {
    return Array.from(new Set(Array.from(raw).filter((ch) => /^[\p{P}\p{S}]$/u.test(ch) && ch.length === 1 && !NEVER_SEPARATORS.includes(ch)))).join("");
}

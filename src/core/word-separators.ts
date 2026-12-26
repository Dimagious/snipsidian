import { isBadTrigger } from "../engine/triggers";

/** B-258: what the settings row and the Text Snippets import say about a set of word separators. */

const SHOWN = 5;

/** The characters one by one, so `()` does not read as a word. */
export function describeSeparators(separators: string): string {
    return separators === "" ? "none" : Array.from(separators).join(" ");
}

/**
 * The triggers that stop expanding as you type when the separators go from `before` to `after`: they hold a character
 * that ends a word now and did not before. One sentence for the user, or "" when there are none.
 */
export function triggersCutBy(triggers: readonly string[], after: string, before: string): string {
    const added = Array.from(after).filter((ch) => !before.includes(ch));
    const cut = triggers.filter((t) => !isBadTrigger(t) && added.some((ch) => t.includes(ch)));
    if (cut.length === 0) return "";
    const names = `${cut.slice(0, SHOWN).join(", ")}${cut.length > SHOWN ? ", \u2026" : ""}`;
    return cut.length === 1
        ? `1 trigger holds one of the added characters and expands only when you select it: ${names}`
        : `${cut.length} triggers hold one of the added characters and expand only when you select them: ${names}`;
}

import { isSeparator, wordDelimiters } from "../shared/delimiters";
import { isSelectionTrigger } from "./triggers";
import type { Dict, ExpandInput, TriggerMatch } from "./types";

/**
 * Maximum number of characters to walk back from a separator while
 * looking for the trigger candidate. Real triggers are short (≤ 20
 * chars typically — `markdown-essentials`/`obsidian-callouts` etc.).
 * Beyond `MAX_LOOKBACK` we know there's no trigger here, and walking
 * further is a per-separator-keystroke pathological cost:
 *
 *   - Paste a 50k-char base64 blob → without the cap, every
 *     subsequent space in the same line scans 50k chars before
 *     concluding "nope, no trigger".
 *   - Long URLs in markdown source: same story.
 *
 * 64 is well clear of any legitimate trigger length. Increase if a
 * trigger needs >64 chars (unlikely — engine would rebel before
 * users want this).
 *
 * Closes B-019 (1.1.7).
 */
const MAX_LOOKBACK = 64;

const NON_ASCII_RE = /[\u0080-\uffff]/;

/** `typed` as a key of `dict`, or null. See `findTrigger` for why it is an own-property check. */
function dictKey(typed: string, dict: Dict): string | null {
  if (Object.prototype.hasOwnProperty.call(dict, typed)) return typed;
  // Some keyboards type text that is neither NFC nor NFD (Windows
  // Vietnamese: `ê` + U+0301). Imported triggers are stored in NFC, so on
  // a raw miss retry with the composed form. Pure-ASCII candidates (the hot
  // path) never reach `normalize`.
  if (!NON_ASCII_RE.test(typed)) return null;
  const composed = typed.normalize("NFC");
  return composed !== typed && Object.prototype.hasOwnProperty.call(dict, composed) ? composed : null;
}

/**
 * B-257: the selected text as a trigger with spaces or separators, or null. No
 * boundary check and no prefix mode: selecting exactly the phrase says enough.
 * A plain word is not taken here, the rules for it are in `findTrigger`.
 */
function findSelected(typed: string, fromCh: number, toCh: number, dict: Dict): TriggerMatch | null {
  const trigger = dictKey(typed, dict);
  return trigger !== null && isSelectionTrigger(trigger) ? { trigger, fromCh, toCh } : null;
}

export function findTrigger(
  input: ExpandInput,
  dict: Dict,
  delimiters: string[] = wordDelimiters()
): TriggerMatch | null {
  const { textBefore, sepCh, lastTyped, prefix, opener } = input;
  // B-168: in inline code or math the opening backtick / `$` is a boundary too.
  const isBoundary = (ch: string): boolean => isSeparator(ch) || ch === opener;
  if (!delimiters.includes(lastTyped)) return null;
  if (input.fromCh !== undefined) return findSelected(textBefore.slice(input.fromCh, sepCh), input.fromCh, sepCh, dict);

  const line = textBefore + lastTyped;
  let i = sepCh - 1;
  // Lookback limit can be negative when sepCh < MAX_LOOKBACK — in
  // that case the limit is effectively "off the start of the line",
  // which the existing `i >= 0` check already handles.
  const lookbackLimit = sepCh - 1 - MAX_LOOKBACK;

  // Walk backwards. Three exit conditions:
  //   1. `i < 0`        — reached the start of the line (valid, trigger starts at column 0)
  //   2. separator      — found the boundary, trigger lives between here and sepCh
  //   3. `i < lookbackLimit` — walked MAX_LOOKBACK chars without finding either (pathological run)
  while (i >= 0 && i >= lookbackLimit && !isBoundary(line[i] ?? "")) i--;

  // Case 3 only: we stopped INSIDE the line because of the lookback
  // cap, not because of a separator. No real trigger could be that long.
  if (i >= 0 && !isBoundary(line[i] ?? "")) return null;

  const fromCh = i + 1;
  const toCh = sepCh;
  if (fromCh >= toCh) return null;

  const typed = line.slice(fromCh, toCh);
  if (!typed) return null;

  // Use hasOwnProperty.call, NOT `dict[trigger] === undefined`: a bare
  // property access resolves inherited `Object.prototype` members, so
  // typing `constructor`, `toString`, `valueOf`, `hasOwnProperty`,
  // `__proto__` (etc.) before a separator would resolve to a function /
  // the prototype object — `findTrigger` would report a phantom match and
  // `expand` would then call `.replace` on a non-string and throw on the
  // per-keystroke hot path. This is the read-side counterpart to the
  // write-side defence in `ui/utils/group-utils.ts`. See security S-008.
  // The returned `trigger` is the dict key; `fromCh`/`toCh` stay the raw
  // typed range, which is what gets replaced.
  const trigger = dictKey(typed, dict);
  if (trigger === null) return null;

  // B-137: opt-in trigger-prefix mode. `prefix` is unset for the
  // overwhelming majority of calls (mode off) — this block is a
  // no-op then, so the mode-off contract stays byte-identical.
  //
  // When set, the char immediately before the candidate
  // (`line[fromCh - 1]`) must equal `prefix` exactly. That position
  // is either the separator that ended the backward walk above (a
  // real character on the line) or, when the walk ran off the start
  // of the line (`fromCh === 0`), `undefined` — which never equals a
  // real prefix char, so a trigger sitting at column 0 can never
  // match in prefix mode (there's nowhere for a prefix to live).
  //
  // On a match, `fromCh` extends one char left so the prefix is
  // CONSUMED by the replacement (`...:todo ` → the whole `:todo`
  // disappears, not just `todo`). Only the single adjacent prefix
  // char is consumed — `::todo` leaves one leading `:` behind as
  // literal text, matching the "one prefix, right next to the
  // trigger" model rather than stripping every leading prefix char.
  if (prefix) {
    if (line[fromCh - 1] !== prefix) return null;
    return { trigger, fromCh: fromCh - 1, toCh };
  }

  return { trigger, fromCh, toCh };
}

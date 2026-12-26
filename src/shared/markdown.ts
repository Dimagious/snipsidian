/**
 * Pure helpers for determining Markdown contexts.
 * Work via the provided getLine/lastLine callbacks (no dependencies on the Obsidian API).
 */

export function isInYamlFrontmatter(
    getLine: (i: number) => string,
    lastLine: number,
    curLine: number
): boolean {
    const first = (getLine(0) ?? "").trim();
    if (first !== "---") return false;

    for (let i = 1; i <= Math.min(curLine, lastLine); i++) {
        const t = (getLine(i) ?? "").trim();
        if (t === "---") return false;
        if (i === curLine) return true;
    }
    return curLine > 0; // no closing found, but cursor is below the first line
}

export function isInFencedCode(
    getLine: (i: number) => string,
    lastLine: number,
    curLine: number
): boolean {
    let inFence = false;
    let fenceToken: "`" | "~" | null = null;

    for (let i = 0; i <= Math.min(curLine, lastLine); i++) {
        const t = (getLine(i) ?? "");
        const m = t.match(/^\s*(```|~~~)/);
        if (!m) continue;
        const token = m[1] === "```" ? "`" : "~";
        if (!inFence) {
            inFence = true; fenceToken = token;
        } else if (fenceToken === token) {
            inFence = false; fenceToken = null;
        }
    }
    return inFence;
}


/**
 * Is the caret inside an inline code span? CommonMark over the whole line (the text after the caret decides whether
 * an opener closes): a run of n backticks opens a span that the next run of exactly n closes. An opener that never
 * closes is literal text, except while it is still being typed (no other backtick run between it and the caret,
 * and no space right after it).
 * One left-to-right pass over the runs.
 */
export function isInInlineCode(line: string, cursorCh: number): boolean {
    // The backtick runs of the line (escaped backticks and runs of 3+, fence markers, are not inline code).
    const runs: { start: number; len: number }[] = [];
    let i = 0;
    while (i < line.length) {
        if (line[i] === "\\") { i += 2; continue; }
        if (line[i] !== "`") { i++; continue; }
        let end = i;
        while (line[end] === "`") end++;
        if (end - i < 3) runs.push({ start: i, len: end - i });
        i = end;
    }
    // For each run, the index of the next run of the same length (one backward pass).
    const next: number[] = new Array<number>(runs.length).fill(-1);
    const nextOfLen = [-1, -1, -1];
    for (let k = runs.length - 1; k >= 0; k--) {
        const run = runs[k];
        if (run === undefined) continue;
        next[k] = nextOfLen[run.len] ?? -1;
        nextOfLen[run.len] = k;
    }
    let k = 0;
    while (k < runs.length) {
        const run = runs[k];
        if (run === undefined || run.start >= cursorCh) return false;
        const closer = next[k] ?? -1;
        const closerRun = closer >= 0 ? runs[closer] : undefined;
        if (closerRun !== undefined) {
            // A closer at or after the caret: the caret is inside. Otherwise the span ended before it.
            if (closerRun.start >= cursorCh) return true;
            k = closer + 1;
            continue;
        }
        // Intentional: an unclosed opener followed by a space is prose, not a span being typed.
        // Never closed on this line: inside only while it is still being typed, that is no other run up to the caret
        // and the text right after the opener is not a space ("a `` b" is two stray backticks, "``x" is a span being typed).
        const following = runs[k + 1];
        const after = line[run.start + run.len];
        const typing = after === undefined || run.start + run.len >= cursorCh || !/\s/.test(after);
        if (typing && (following === undefined || following.start >= cursorCh)) return true;
        k++; // literal text: the next run may open a span of its own
    }
    return false;
}

// ---------------------------------------------------------------------------
// Math ($…$ inline, $$…$$ display) — B-167
// ---------------------------------------------------------------------------

const MATH_FENCE_RE = /^\s*(```|~~~)/;
const WHITESPACE_RE = /\s/;
const DIGIT_RE = /[0-9]/;

/** Pandoc/Obsidian closing-`$` rule: preceded by non-space, not followed by a digit
 *  (and not part of a `$$`). */
function isInlineCloser(line: string, j: number): boolean {
    const prev = line[j - 1];
    const next = line[j + 1];
    if (prev === undefined || WHITESPACE_RE.test(prev)) return false;
    if (next === "$") return false;
    return next === undefined || !DIGIT_RE.test(next);
}

/** Index of the closing `$` for an inline opener at `from`, or -1. Skips `\x` escapes
 *  and inline-code spans (same rule as the main scan: an unclosed run is literal). */
function findInlineCloser(line: string, from: number): number {
    for (let j = from + 1; j < line.length; j++) {
        const c = line[j];
        if (c === "\\") { j++; continue; }
        if (c === "`") {
            let n = 1;
            while (line[j + n] === "`") n++;
            const close = line.indexOf("`".repeat(n), j + n);
            j = close === -1 ? j + n - 1 : close + n - 1; // loop's j++ lands after the run
            continue;
        }
        if (c !== "$") continue;
        if (line[j + 1] === "$") { j++; continue; }
        if (isInlineCloser(line, j)) return j;
    }
    return -1;
}

/**
 * Scans `line[0, endCh)` for math state. `inDisplay` carries a `$$` block
 * opened on an earlier line. Honors `\$` escapes and skips inline-code spans
 * (outside display math). Inline math never carries across lines.
 */
function scanMathLine(
    line: string,
    endCh: number,
    inDisplay: boolean
): { inDisplay: boolean; inInline: boolean } {
    const end = Math.min(endCh, line.length);
    let i = 0;
    // Once one opener finds no closer, no later `$` can close either (closer
    // validity is positional), so skip the rescans: keeps the scan O(n).
    // Known exception: a lone backtick inside a same-line `$$…$$` span can
    // misalign the sub-scan and report math where there is none (fail-safe:
    // a trigger just doesn't expand). Fix if needed: treat `$$…$$` as opaque
    // in findInlineCloser.
    let noCloserLeft = false;
    while (i < end) {
        const c = line[i];
        if (c === "\\") { i += 2; continue; }
        if (inDisplay) {
            if (c === "$" && line[i + 1] === "$") { inDisplay = false; i += 2; continue; }
            i++;
            continue;
        }
        if (c === "`") {
            let n = 1;
            while (line[i + n] === "`") n++;
            const close = line.indexOf("`".repeat(n), i + n);
            i = close === -1 ? i + n : close + n; // unclosed run = literal backticks
            continue;
        }
        if (c !== "$") { i++; continue; }
        if (line[i + 1] === "$") { inDisplay = true; i += 2; continue; }

        const next = line[i + 1];
        if (next === undefined || WHITESPACE_RE.test(next)) { i++; continue; } // opener needs non-space after
        const closer = noCloserLeft ? -1 : findInlineCloser(line, i);
        if (closer === -1) {
            noCloserLeft = true;
            // Still being typed: treat as math unless it looks like a price (`$5`).
            if (DIGIT_RE.test(next)) { i++; continue; }
            return { inDisplay, inInline: true };
        }
        if (end <= closer) return { inDisplay, inInline: true }; // cursor sits inside $…$
        i = closer + 1;
    }
    return { inDisplay, inInline: false };
}

/**
 * True when the cursor (`curLine`, `curCh`) sits inside inline math (`$…$`)
 * or display math (`$$…$$`, single- or multi-line). One top-down pass, like
 * `isInFencedCode`: fenced code and YAML frontmatter lines are skipped, and
 * lines without `$` cost one `indexOf`. A lone `$` before a digit (`costs $5
 * and $10`) is a price, not math. An opener with no closer yet counts as math
 * while it is being typed (the closer may not exist yet).
 */
export function isInMath(
    getLine: (i: number) => string,
    lastLine: number,
    curLine: number,
    curCh: number
): boolean {
    let inFence = false;
    let fenceToken: "`" | "~" | null = null;
    let inDisplay = false;
    let inFront = (getLine(0) ?? "").trim() === "---" && curLine > 0;

    for (let i = 0; i <= Math.min(curLine, lastLine); i++) {
        const t = getLine(i) ?? "";
        if (inFront) {
            if (i > 0 && t.trim() === "---") inFront = false;
            continue;
        }
        const m = t.match(MATH_FENCE_RE);
        if (m) {
            const token = m[1] === "```" ? "`" : "~";
            if (!inFence) { inFence = true; fenceToken = token; }
            else if (fenceToken === token) { inFence = false; fenceToken = null; }
            continue;
        }
        if (inFence) continue;
        if (i < curLine) {
            if (t.includes("$")) inDisplay = scanMathLine(t, t.length, inDisplay).inDisplay;
            continue;
        }
        const r = scanMathLine(t, curCh, inDisplay);
        return r.inDisplay || r.inInline;
    }
    return false;
}

/**
 * In-memory Editor mock — promoted from `adapters/obsidian-editor.test.ts`
 * so multiple test suites (adapter, integration, future UI) share a
 * single implementation. Backlog B-077.
 *
 * Implements the surface of `obsidian.Editor` that Snipsy actually
 * uses: cursor + selection + line access + range replacement. The
 * stub deliberately doesn't try to model every Obsidian Editor
 * method — only what the code under test calls. Adding new fields
 * here is cheap; modelling fold/transaction state is not necessary.
 */

import type { Editor } from "obsidian";

export interface CursorPos {
    line: number;
    ch: number;
}

export class MockEditor {
    /** Document content as line array. Last element is the line the
     *  cursor sits on for single-line documents. */
    lines: string[];
    /** Current cursor position. */
    cursor: CursorPos = { line: 0, ch: 0 };
    /** Currently selected text (or empty string for no selection).
     *  The mock treats selection as a string only — we don't model
     *  selection anchors because Snipsy doesn't depend on anchor
     *  positions, only on `getSelection()` returning the text. */
    selection: string = "";
    /** The other end of the selection when the caret (`cursor`, the head) is not at its end: set it before the
     *  caret for a backward selection. Left `null`, the selection ends at the cursor. */
    anchor: CursorPos | null = null;

    constructor(text: string = "") {
        this.lines = text.split("\n");
    }

    setCursor(pos: CursorPos): void {
        this.cursor = { line: pos.line, ch: pos.ch };
    }

    getCursor(mode?: "from" | "to" | "head" | "anchor"): CursorPos {
        // The mock tracks one position. A selection is assumed to END at
        // the cursor on a single line (same assumption as
        // `replaceSelection`), so `"from"` is that many characters back.
        // Every other mode returns the cursor itself.
        if (this.anchor && this.selection) {
            const before = this.anchor.line < this.cursor.line || (this.anchor.line === this.cursor.line && this.anchor.ch <= this.cursor.ch);
            if (mode === "anchor") return { ...this.anchor };
            if (mode === "from") return { ...(before ? this.anchor : this.cursor) };
            if (mode === "to") return { ...(before ? this.cursor : this.anchor) };
            return { ...this.cursor };
        }
        if (mode === "from" && this.selection) {
            return { line: this.cursor.line, ch: this.cursor.ch - this.selection.length };
        }
        return { ...this.cursor };
    }

    /** Text between `from` and `to` (B-199 staleness check). */
    getRange(from: CursorPos, to: CursorPos): string {
        if (from.line === to.line) return this.getLine(from.line).slice(from.ch, to.ch);
        const parts = [this.getLine(from.line).slice(from.ch)];
        for (let l = from.line + 1; l < to.line; l++) parts.push(this.getLine(l));
        parts.push(this.getLine(to.line).slice(0, to.ch));
        return parts.join("\n");
    }

    /** B-176: document offset of a position (lines joined by `\n`). */
    posToOffset(pos: CursorPos): number {
        let offset = 0;
        for (let l = 0; l < pos.line; l++) offset += this.getLine(l).length + 1;
        return offset + pos.ch;
    }

    getLine(i: number): string {
        return this.lines[i] ?? "";
    }

    lastLine(): number {
        return this.lines.length - 1;
    }

    getSelection(): string {
        return this.selection;
    }

    /**
     * Fold-in (2026-08 improvement audit, tests#6): the pre-fix
     * version spliced `text` into the selection's line verbatim,
     * never splitting on embedded `\n` — a multi-line wrap result
     * (e.g. a snippet's `$1` replaced by a multi-line selection)
     * produced a single "line" that actually contained newline
     * characters, an editor state no real Obsidian document can be
     * in. Delegates to `replaceRange` (which already splits
     * correctly) over the selection's `[from, to)` span — the
     * selection itself is assumed single-line (Snipsy never selects
     * across lines for the wrap-with-snippet flow this mock backs),
     * so only the FROM/TO computation stays a same-line approximation;
     * the inserted `text` is free to be multi-line.
     */
    replaceSelection(text: string): void {
        if (this.selection) {
            const cursor = this.getCursor();
            const from: CursorPos = { line: cursor.line, ch: cursor.ch - this.selection.length };
            const to: CursorPos = { line: cursor.line, ch: cursor.ch };
            this.replaceRange(text, from, to);
            this.selection = "";

            // `replaceRange` only auto-advances the cursor for a
            // zero-width `from === to` insert (the hot-path
            // expansion case) — a selection replacement always has
            // `from.ch !== to.ch`, so land the cursor here instead,
            // at the real end of the inserted text.
            const insertLines = text.split("\n");
            this.cursor =
                insertLines.length === 1
                    ? { line: from.line, ch: from.ch + text.length }
                    : {
                          line: from.line + insertLines.length - 1,
                          ch: insertLines[insertLines.length - 1]?.length ?? 0,
                      };
        } else {
            const cursor = this.getCursor();
            this.replaceRange(text, cursor, cursor);
        }
    }

    /**
     * Replace the range `[from, to)` with `text`. Supports multi-line
     * inserts (text containing `\n`). Mirrors Obsidian's contract
     * closely enough for the engine's edit plans.
     */
    replaceRange(text: string, from: CursorPos, to: CursorPos): void {
        const startLine = this.lines[from.line] ?? "";
        const endLine = this.lines[to.line] ?? "";
        const before = startLine.slice(0, from.ch);
        const after = endLine.slice(to.ch);

        const insertLines = text.split("\n");

        if (from.line === to.line) {
            if (insertLines.length === 1) {
                this.lines[from.line] = before + text + after;
            } else {
                const newLines = [
                    before + insertLines[0],
                    ...insertLines.slice(1, -1),
                    insertLines[insertLines.length - 1] + after,
                ];
                this.lines.splice(from.line, 1, ...newLines);
            }
        } else {
            const head = this.lines.slice(0, from.line);
            const tail = this.lines.slice(to.line + 1);
            const midFirst = before + insertLines[0];
            const midLast = insertLines[insertLines.length - 1] + after;
            const mids = insertLines.slice(1, -1);
            this.lines = [...head, midFirst, ...mids, midLast, ...tail];
        }

        // Only auto-advance the cursor on the simple-insert case; the
        // engine's edit plans set the cursor explicitly otherwise.
        if (from.line === to.line && insertLines.length === 1 && from.ch === to.ch) {
            this.cursor.ch = from.ch + text.length;
        } else if (
            this.cursor.line > to.line ||
            (this.cursor.line === to.line && this.cursor.ch > to.ch)
        ) {
            // B-182: like CM6, map a cursor sitting strictly AFTER the
            // replaced range (e.g. past a typed separator) through the
            // change, so it keeps pointing at the same text. Only a cursor
            // strictly after `to` is mapped here; CM6 maps one exactly at
            // `to` to the end of the insert and one inside the range to its
            // start, so don't rely on this mock for those cases.
            const endLine = from.line + insertLines.length - 1;
            const endCh =
                insertLines.length === 1
                    ? from.ch + text.length
                    : (insertLines[insertLines.length - 1]?.length ?? 0);
            if (this.cursor.line === to.line) {
                this.cursor = { line: endLine, ch: endCh + (this.cursor.ch - to.ch) };
            } else {
                this.cursor = {
                    line: this.cursor.line + (endLine - to.line),
                    ch: this.cursor.ch,
                };
            }
        }
    }

    /** Convenience for tests: render the document back to a single
     *  string so assertions can be `expect(editor.value()).toBe(...)`. */
    value(): string {
        return this.lines.join("\n");
    }
}

/**
 * Builds a `MockEditor` with optional initial content and cursor
 * position. Default cursor: end of document.
 */
export function makeMockEditor(opts: {
    text?: string;
    cursor?: CursorPos;
    selection?: string;
} = {}): MockEditor {
    const editor = new MockEditor(opts.text ?? "");
    if (opts.cursor) {
        editor.setCursor(opts.cursor);
    } else {
        // Default to end of document.
        const lastLine = editor.lastLine();
        const lastLineText = editor.getLine(lastLine);
        editor.setCursor({ line: lastLine, ch: lastLineText.length });
    }
    if (opts.selection) editor.selection = opts.selection;
    return editor;
}

/**
 * The one place a `MockEditor` is presented as an `obsidian.Editor`. The
 * mock models only the members Snipsy calls, so the production code's
 * `Editor` parameter cannot accept it without this step.
 */
export function asEditor(mock: MockEditor): Editor {
    return mock as unknown as Editor;
}

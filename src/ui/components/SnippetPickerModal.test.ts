import { describe, it, expect, beforeEach, vi } from "vitest";
import { SnippetPickerService } from "../../core/snippet-picker";
import { makeMockApp, makeMockEditor } from "../../test/factories/plugin";
import { makeSnippet, makeSnippetCollection } from "../../test/factories/snippet";
import { SnippetPickerModal } from "./SnippetPickerModal";
import type { App } from "obsidian";
import { nth } from "../../test/helpers";
import type { SnippetItem } from "../../types";
import { EditorState } from "@codemirror/state";
import { buildFieldSessionExtension, fieldSessionField } from "../../adapters/field-session";

/**
 * Mount tests for SnippetPickerModal — covers the surface that
 * shipped in 1.1.1 (B-040 UX cluster + A-006 WAI-ARIA combobox).
 *
 * What's pinned:
 *   - Title flips Insert ↔ Wrap selection based on initial selection
 *     (U-002 contract — surfaces "wrap" framing for selection users)
 *   - Result count badge shows up only when truncation happened
 *     (U-003 contract — exact-limit boundary stays silent)
 *   - WAI-ARIA combobox/listbox/option attributes are wired (A-006)
 *   - aria-activedescendant tracks the selected row as the user navigates
 *   - Single-click-handler-per-row (U-006 double-click race fix)
 *   - "Group" label replaced "Folder" everywhere (U-004)
 *
 * What's NOT here:
 *   - Snippet insertion into the editor: that's the adapter's
 *     responsibility, already covered by adapter unit tests and
 *     the integration suite. Mocking out `getActiveViewOfType` and
 *     re-testing the adapter would be double-coverage.
 *   - Picker search algorithm: covered in core/snippet-picker.test.ts.
 */

let app: App;
beforeEach(() => {
    document.body.innerHTML = "";
});

function mount(opts: {
    snippets: SnippetItem[];
    selection?: string;
    activeFile?: { name: string; basename: string };
}) {
    const editor = opts.selection !== undefined
        ? makeMockEditor({ text: "hello world", selection: opts.selection })
        : makeMockEditor({ text: "hello world" });
    app = makeMockApp({ activeEditor: editor, activeFile: opts.activeFile }) as unknown as App;
    const api = new SnippetPickerService(opts.snippets);
    const modal = new SnippetPickerModal(app, api);
    modal.open();
    return { modal, api, editor };
}

describe("SnippetPickerModal — host class (B-189)", () => {
    // Replaces the scorecard-flagged `.modal:has(.snippet-picker-modal)`.
    it("adds snipsy-picker-host to the modal element on open and removes it on close", () => {
        const { modal } = mount({ snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })] });
        expect(modal.modalEl.classList.contains("snipsy-picker-host")).toBe(true);
        modal.close();
        expect(modal.modalEl.classList.contains("snipsy-picker-host")).toBe(false);
    });
});

describe("SnippetPickerModal: tab stops in the preview", () => {
    // Only `{{tab:1}}` and `$2` are fields: `$10`, `\\$3`, `$4` in code and `$0` stay plain.
    const RAW = "`f({{tab:1}}, $4)` $2 $10 \\$3 $0";
    it("highlights $N and {{tab:N}} whole, and keeps the text as written", () => {
        const { modal } = mount({ snippets: [makeSnippet({ trigger: ":f", replacement: RAW })] });
        const marks = Array.from(modal.contentEl.querySelectorAll(".snippet-highlight-tabstop"), (el) => el.textContent);
        expect(marks).toEqual(["{{tab:1}}", "$2"]);
        expect(modal.contentEl.querySelector(".snippet-preview-text-container")?.textContent).toBe(RAW);
    });
});

describe("SnippetPickerModal — title differentiates Insert vs Wrap (U-002)", () => {
    it("renders 'Insert snippet' when there is no editor selection", () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
        });
        expect(modal.titleEl.textContent).toBe("Insert snippet");
    });

    it("renders 'Wrap selection' when the active editor has a selection", () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
            selection: "selected text",
        });
        expect(modal.titleEl.textContent).toBe("Wrap selection");
    });
});

describe("SnippetPickerModal — WAI-ARIA combobox/listbox pattern (A-006)", () => {
    it("wires role=combobox on the search input with aria-controls and aria-expanded", () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
        });
        const input = modal.contentEl.querySelector(
            "input[role=\"combobox\"]",
        ) as HTMLInputElement;
        expect(input).not.toBeNull();
        expect(input.getAttribute("aria-expanded")).toBe("true");
        expect(input.getAttribute("aria-autocomplete")).toBe("list");
        const listboxId = input.getAttribute("aria-controls");
        expect(listboxId).toBeTruthy();
        const listbox = modal.contentEl.querySelector(`#${listboxId}`);
        expect(listbox?.getAttribute("role")).toBe("listbox");
    });

    it("renders each row with role=option and tracks aria-selected on the active row", () => {
        const { modal } = mount({
            snippets: [
                makeSnippet({ trigger: ":one", replacement: "1" }),
                makeSnippet({ trigger: ":two", replacement: "2" }),
                makeSnippet({ trigger: ":three", replacement: "3" }),
            ],
        });
        const rows = modal.contentEl.querySelectorAll(".snippet-item");
        expect(rows.length).toBe(3);
        rows.forEach((row) => {
            expect(row.getAttribute("role")).toBe("option");
        });
        // First row is selected by default.
        expect(nth(rows, 0).getAttribute("aria-selected")).toBe("true");
        expect(nth(rows, 1).getAttribute("aria-selected")).toBe("false");
    });

    it("points aria-activedescendant at the currently selected row", () => {
        const { modal } = mount({
            snippets: [
                makeSnippet({ trigger: ":one", replacement: "1" }),
                makeSnippet({ trigger: ":two", replacement: "2" }),
            ],
        });
        const input = modal.contentEl.querySelector(
            "input[role=\"combobox\"]",
        ) as HTMLInputElement;
        const initialActive = input.getAttribute("aria-activedescendant");
        expect(initialActive).toBeTruthy();
        const initialRow = modal.contentEl.querySelector(`#${initialActive}`);
        expect(initialRow?.getAttribute("aria-selected")).toBe("true");

        // ArrowDown advances activedescendant to the next row.
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
        const nextActive = input.getAttribute("aria-activedescendant");
        expect(nextActive).not.toBe(initialActive);
        expect(modal.contentEl.querySelector(`#${nextActive}`)?.getAttribute("aria-selected"))
            .toBe("true");
    });

    it("supports Home / End keys to jump first / last (per A-006 keyboard nav)", () => {
        const { modal } = mount({
            snippets: makeSnippetCollection(5),
        });
        const input = modal.contentEl.querySelector(
            "input[role=\"combobox\"]",
        ) as HTMLInputElement;
        const rows = modal.contentEl.querySelectorAll(".snippet-item");

        input.dispatchEvent(new KeyboardEvent("keydown", { key: "End" }));
        expect(nth(rows, rows.length - 1).getAttribute("aria-selected")).toBe("true");

        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Home" }));
        expect(nth(rows, 0).getAttribute("aria-selected")).toBe("true");
    });
});

describe("SnippetPickerModal — result count badge (U-003)", () => {
    it("hides the badge when the result count is below the limit", () => {
        const { modal } = mount({
            snippets: makeSnippetCollection(5),
        });
        const badge = modal.contentEl.querySelector(".snipsy-picker-count");
        expect(badge?.classList.contains("is-hidden")).toBe(true);
    });

    it("shows 'Showing 100 of N' when more matches exist than fit", () => {
        const { modal } = mount({
            snippets: makeSnippetCollection(150),
        });
        const badge = modal.contentEl.querySelector(".snipsy-picker-count");
        expect(badge?.classList.contains("is-hidden")).toBe(false);
        expect(badge?.textContent).toBe("Showing 100 of 150");
    });

    it("hides the badge again at the exact-limit boundary (no 'Showing 100 of 100' noise)", () => {
        // The boundary the picker explicitly silences: when the
        // limit equals the match count, "Showing N of N" would
        // surface as anxiety-inducing noise. Pin the silence so a
        // future refactor (e.g. `>=` instead of `>`) gets caught.
        const { modal } = mount({
            snippets: makeSnippetCollection(100),
        });
        const badge = modal.contentEl.querySelector(".snipsy-picker-count");
        expect(badge?.classList.contains("is-hidden")).toBe(true);
    });
});

describe("SnippetPickerModal — naming + microcopy (U-004 / U-005)", () => {
    it("labels the group meta as 'Group:' in the preview (not 'Folder:')", () => {
        // U-004 fix: "Folder" was inconsistent with every other
        // surface in the plugin where the concept is called Group.
        // Pin the lexicon so it doesn't drift.
        const { modal } = mount({
            snippets: [makeSnippet({
                trigger: ":hi",
                replacement: "hello",
                folder: "greetings",
            })],
        });
        const meta = modal.contentEl.querySelector(".snippet-preview-meta");
        expect(meta?.textContent).toContain("Group:");
        expect(meta?.textContent).not.toContain("Folder:");
    });

    it("renders one quiet instructions line, dropping 'Click any snippet to insert' as obvious (UI redesign)", () => {
        // Obsidian's own prompts (Command palette, Quick switcher) use
        // a single instructions line, not a two-line block with a
        // redundant "click to insert" reminder. The old "directly"
        // qualifier (B-040 / U-005) is gone along with the whole line.
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
        });
        const hints = modal.contentEl.querySelector(".snippet-hints");
        expect(hints?.textContent).not.toContain("directly");
        expect(hints?.textContent).not.toContain("Click");
        expect(hints?.textContent).not.toContain("any snippet to insert");
        expect(hints?.querySelector("br")).toBeNull();
        expect(hints?.textContent).toBe("↑↓ to navigate, ↵ to insert, Esc to close");
    });

    it("renders each result row's group as an icon flair, not '(folder)' parens", () => {
        // Redesign #2: the result list's group label used to be plain
        // parenthesised text, `(greetings)`. The mockup replaces it
        // with a folder-icon flair. Pin both that the parens are gone
        // and that the group name and an icon element are still there.
        const { modal } = mount({
            snippets: [makeSnippet({
                trigger: ":hi",
                replacement: "hello",
                folder: "greetings",
            })],
        });
        const groupEl = modal.contentEl.querySelector(".snippet-folder");
        expect(groupEl?.textContent).toBe("greetings");
        expect(groupEl?.textContent).not.toContain("(");
        expect(groupEl?.textContent).not.toContain(")");
        expect(groupEl?.querySelector(".snippet-folder-icon")).not.toBeNull();
    });
});

// B-134: the modal used to carry only `.snippet-picker-modal` for
// layout while a separate viewport cap was designed on `.snipsy-picker`
// — a class no TypeScript ever added, so the cap never applied and
// `min-width: 520px` alone overflowed phone-width viewports. The fix
// folds the viewport-bounded width onto the class that's actually
// wired here. Pin the wiring so the CSS selector always has a live
// target.
describe("SnippetPickerModal — viewport-bounded width class is wired (B-134)", () => {
    it("contentEl carries .snippet-picker-modal, the class the width-cap CSS targets", () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
        });
        expect(modal.contentEl.classList.contains("snippet-picker-modal")).toBe(true);
    });

    it("keyboard hints row keeps its class for the coarse-pointer media query to target", () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
        });
        const hints = modal.contentEl.querySelector(".snippet-hints");
        expect(hints).not.toBeNull();
    });
});

describe("SnippetPickerModal — search filters live", () => {
    it("re-renders the results list when the user types (after the debounce)", async () => {
        const { modal } = mount({
            snippets: [
                makeSnippet({ trigger: ":hello", replacement: "Hi" }),
                makeSnippet({ trigger: ":bye", replacement: "Cya" }),
            ],
        });
        expect(modal.contentEl.querySelectorAll(".snippet-item").length).toBe(2);

        const input = modal.contentEl.querySelector(
            "input[role=\"combobox\"]",
        ) as HTMLInputElement;
        input.value = "hello";
        input.dispatchEvent(new Event("input"));

        // 200ms debounce — wait it out.
        await new Promise((r) => setTimeout(r, 250));

        const rows = modal.contentEl.querySelectorAll(".snippet-item");
        expect(rows.length).toBe(1);
        expect(nth(rows, 0).textContent).toContain(":hello");
    });

    it("renders an empty state when the query matches nothing", async () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hello", replacement: "Hi" })],
        });
        const input = modal.contentEl.querySelector(
            "input[role=\"combobox\"]",
        ) as HTMLInputElement;
        input.value = "no-such-trigger";
        input.dispatchEvent(new Event("input"));
        await new Promise((r) => setTimeout(r, 250));

        expect(modal.contentEl.querySelector(".empty-state")).not.toBeNull();
        expect(modal.contentEl.querySelectorAll(".snippet-item").length).toBe(0);
    });
});

describe("SnippetPickerModal: close after insert is safe (B-199)", () => {
    it("a throwing close() after the insert settles is logged, not an unhandled rejection", async () => {
        const { modal } = mount({
            snippets: [makeSnippet({ trigger: ":hi", replacement: "hello" })],
        });
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        const closeSpy = vi.spyOn(modal, "close").mockImplementation(() => {
            throw new Error("already closed");
        });
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);
        try {
            const input = modal.contentEl.querySelector(
                "input[role=\"combobox\"]",
            ) as HTMLInputElement;
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
            await new Promise((r) => setTimeout(r, 20));

            expect(closeSpy).toHaveBeenCalled();
            expect(errorSpy).toHaveBeenCalledWith("Error closing snippet picker:", expect.any(Error));
            expect(unhandled).not.toHaveBeenCalled();
        } finally {
            process.off("unhandledRejection", unhandled);
            errorSpy.mockRestore();
        }
    });
});

describe("SnippetPickerModal: B-243 field sessions after insert", () => {
    async function pressEnter(modal: SnippetPickerModal): Promise<void> {
        const input = modal.contentEl.querySelector("input[role=\"combobox\"]");
        input?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        await new Promise((r) => setTimeout(r, 20));
    }

    it("a snippet with two fields opens a session in the editor's CM6 view", async () => {
        const { modal, editor } = mount({
            snippets: [makeSnippet({ trigger: ":lnk", replacement: "[$1]($2)" })],
        });
        const state = EditorState.create({ doc: "hello world[]()", extensions: [buildFieldSessionExtension()] });
        const view = {
            state,
            composing: false,
            dispatch(spec: Parameters<EditorState["update"]>[0]) {
                this.state = this.state.update(spec).state;
            },
        };
        Object.assign(editor, { cm: view });
        await pressEnter(modal);
        expect(editor.value()).toBe("hello world[]()");
        expect(view.state.field(fieldSessionField)?.stops.map((s) => s.from)).toEqual([12, 14]);
    });

    it("a snippet with {{tab:N}} fields opens a session too", async () => {
        const { modal, editor } = mount({
            snippets: [makeSnippet({ trigger: ":lnk", replacement: "[{{tab:1}}]({{tab:2}})" })],
        });
        const state = EditorState.create({ doc: "hello world[]()", extensions: [buildFieldSessionExtension()] });
        const view = {
            state,
            composing: false,
            dispatch(spec: Parameters<EditorState["update"]>[0]) {
                this.state = this.state.update(spec).state;
            },
        };
        Object.assign(editor, { cm: view });
        await pressEnter(modal);
        expect(editor.value()).toBe("hello world[]()");
        expect(view.state.field(fieldSessionField)?.stops.map((s) => s.from)).toEqual([12, 14]);
    });

    it("without a CM6 view the insert still works and nothing throws", async () => {
        const { modal, editor } = mount({
            snippets: [makeSnippet({ trigger: ":lnk", replacement: "[$1]($2)" })],
        });
        await pressEnter(modal);
        expect(editor.value()).toBe("hello world[]()");
    });
});

describe("SnippetPickerModal: B-204 the note's basename reaches the placeholder pipeline", () => {
    async function pressEnter(modal: SnippetPickerModal): Promise<void> {
        // The insert is async; the modal closes once it has settled.
        const closeSpy = vi.spyOn(modal, "close");
        const input = modal.contentEl.querySelector("input[role=\"combobox\"]");
        input?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        await vi.waitFor(() => expect(closeSpy).toHaveBeenCalled());
    }

    it("insert: {{title}} is the open note's name without its extension", async () => {
        const { modal, editor } = mount({
            snippets: [makeSnippet({ trigger: ":t", replacement: "{{title}}|$filename" })],
            activeFile: { name: "Plan.md", basename: "Plan" },
        });
        await pressEnter(modal);
        expect(editor.value()).toBe("hello worldPlan|Plan.md");
    });

    it("wrap: {{title}} is substituted around the selection", async () => {
        const { modal, editor } = mount({
            snippets: [makeSnippet({ trigger: ":t", replacement: "{{title}}: $1" })],
            selection: "hello",
            activeFile: { name: "Plan.md", basename: "Plan" },
        });
        await pressEnter(modal);
        expect(editor.value()).toContain("Plan: hello");
    });
});

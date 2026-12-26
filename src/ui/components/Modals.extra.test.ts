import { describe, it, expect, beforeEach, vi } from "vitest";

// Stub `new Notice(msg)` so tests can assert toast copy.
const noticeCalls: string[] = [];
vi.mock("obsidian", async () => {
    const actual = await vi.importActual("../../test/stubs/obsidian");
    return {
        ...actual,
        Notice: vi.fn().mockImplementation(function (msg: string) {
            noticeCalls.push(msg);
        }),
    };
});

import { makeMockApp } from "../../test/factories/plugin";
import {
    JSONModal,
    GroupPickerModal,
    TextPromptModal,
    AddSnippetModal,
    ConfirmModal,
    SELECTION_TRIGGER_HINT,
    computeTriggerHint,
} from "./Modals";
import { nth } from "../../test/helpers";
import type { App } from "obsidian";

let app: App;
beforeEach(() => {
    document.body.innerHTML = "";
    noticeCalls.length = 0;
    app = makeMockApp() as unknown as App;
});

// ---------- JSONModal ----------

describe("JSONModal", () => {
    it("renders title + textarea seeded with `text` + Apply / Close buttons", () => {
        const modal = new JSONModal(app, "{\"a\":1}", "Export");
        modal.open();
        expect(modal.titleEl.textContent).toBe("Export");
        const ta = modal.contentEl.querySelector("textarea") as HTMLTextAreaElement;
        expect(ta).toBeTruthy();
        expect(ta.value).toBe("{\"a\":1}");
        // aria-label inherits from title (B-085).
        expect(ta.getAttribute("aria-label")).toBe("Export");
        const buttons = Array.from(modal.contentEl.querySelectorAll("button"));
        expect(buttons.map((b) => b.textContent)).toEqual(["Apply", "Close"]);
    });

    it("Apply forwards the textarea value to onApply", () => {
        const onApply = vi.fn();
        const modal = new JSONModal(app, "old", "JSON");
        modal.onApply = onApply;
        modal.open();
        const ta = modal.contentEl.querySelector("textarea") as HTMLTextAreaElement;
        ta.value = "new content";
        const apply = Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Apply") as HTMLButtonElement;
        apply.click();
        expect(onApply).toHaveBeenCalledWith("new content");
    });

    it("Close does NOT call onApply (preserves the original text)", () => {
        const onApply = vi.fn();
        const modal = new JSONModal(app, "original", "JSON");
        modal.onApply = onApply;
        modal.open();
        const close = Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Close") as HTMLButtonElement;
        close.click();
        expect(onApply).not.toHaveBeenCalled();
    });
});

// ---------- ConfirmModal ----------

describe("ConfirmModal", () => {
    it("renders title + message + custom buttons", () => {
        const modal = new ConfirmModal(app, {
            title: "Delete?",
            message: "Are you sure?",
            confirmText: "Yes",
            cancelText: "No",
            onConfirm: vi.fn(),
        });
        modal.open();
        expect(modal.titleEl.textContent).toBe("Delete?");
        expect(modal.contentEl.textContent).toContain("Are you sure?");
        const buttons = Array.from(modal.contentEl.querySelectorAll("button"));
        expect(buttons.map((b) => b.textContent)).toEqual(["No", "Yes"]);
    });

    it("uses default 'Cancel' / 'Confirm' when confirmText/cancelText omitted", () => {
        const modal = new ConfirmModal(app, {
            title: "T",
            message: "M",
            onConfirm: vi.fn(),
        });
        modal.open();
        const buttons = Array.from(modal.contentEl.querySelectorAll("button"));
        expect(buttons.map((b) => b.textContent)).toEqual(["Cancel", "Confirm"]);
    });

    it("Confirm button fires onConfirm", () => {
        const onConfirm = vi.fn();
        const modal = new ConfirmModal(app, { title: "T", message: "M", onConfirm });
        modal.open();
        const confirm = Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Confirm") as HTMLButtonElement;
        confirm.click();
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it("Cancel does NOT fire onConfirm", () => {
        const onConfirm = vi.fn();
        const modal = new ConfirmModal(app, { title: "T", message: "M", onConfirm });
        modal.open();
        const cancel = Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Cancel") as HTMLButtonElement;
        cancel.click();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    // UI redesign: destructive confirms (delete group/snippet, bulk
    // delete, uninstall package) use `mod-warning` instead of the
    // accent `mod-cta` — Obsidian's own convention for "hard to undo"
    // actions (AUDIT: "Delete group confirm uses mod-cta (accent) for
    // a destructive action").
    it("danger:true maps the confirm button to mod-warning instead of mod-cta", () => {
        const modal = new ConfirmModal(app, {
            title: "Delete group?",
            message: "This cannot be undone.",
            confirmText: "Delete",
            danger: true,
            onConfirm: vi.fn(),
        });
        modal.open();
        const confirm = Array.from(modal.contentEl.querySelectorAll("button")).find(
            (b) => b.textContent === "Delete",
        ) as HTMLButtonElement;
        expect(confirm.classList.contains("mod-warning")).toBe(true);
        expect(confirm.classList.contains("mod-cta")).toBe(false);
    });

    it("danger omitted (or false) keeps the non-destructive default mod-cta styling", () => {
        const modal = new ConfirmModal(app, {
            title: "Replace library?",
            message: "M",
            confirmText: "Replace",
            onConfirm: vi.fn(),
        });
        modal.open();
        const confirm = Array.from(modal.contentEl.querySelectorAll("button")).find(
            (b) => b.textContent === "Replace",
        ) as HTMLButtonElement;
        expect(confirm.classList.contains("mod-cta")).toBe(true);
        expect(confirm.classList.contains("mod-warning")).toBe(false);
    });
});

// ---------- TextPromptModal (incl. B-051 formatHint) ----------

describe("TextPromptModal", () => {
    function getInput(modal: TextPromptModal): HTMLInputElement {
        return modal.contentEl.querySelector(
            "input[type='text']",
        ) as HTMLInputElement;
    }
    function getOkButton(modal: TextPromptModal): HTMLButtonElement {
        return Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent !== "Cancel") as HTMLButtonElement;
    }

    it("renders title + seeded input + Cancel/OK buttons", () => {
        const modal = new TextPromptModal(app, {
            title: "Rename:",
            initial: "old name",
            onSubmit: vi.fn(),
        });
        modal.open();
        expect(modal.titleEl.textContent).toBe("Rename:");
        expect(getInput(modal).value).toBe("old name");
    });

    it("OK forwards the trimmed value to onSubmit", () => {
        const onSubmit = vi.fn();
        const modal = new TextPromptModal(app, {
            title: "T",
            onSubmit,
        });
        modal.open();
        const input = getInput(modal);
        input.value = "  new value  ";
        input.dispatchEvent(new Event("input"));
        getOkButton(modal).click();
        expect(onSubmit).toHaveBeenCalledWith("new value");
    });

    it("rejects empty input with inline error", () => {
        const onSubmit = vi.fn();
        const modal = new TextPromptModal(app, { title: "T", onSubmit });
        modal.open();
        getOkButton(modal).click();
        expect(onSubmit).not.toHaveBeenCalled();
        const err = modal.contentEl.querySelector(".snipsidian-error");
        expect(err?.textContent).toContain("Value cannot be empty");
    });

    it("rejects when validate returns a message", () => {
        const onSubmit = vi.fn();
        const modal = new TextPromptModal(app, {
            title: "T",
            initial: "x",
            validate: (v) => (v.length < 3 ? "too short" : null),
            onSubmit,
        });
        modal.open();
        getOkButton(modal).click();
        expect(onSubmit).not.toHaveBeenCalled();
        const err = modal.contentEl.querySelector(".snipsidian-error");
        expect(err?.textContent).toContain("too short");
    });

    it("Enter in the input submits", () => {
        const onSubmit = vi.fn();
        const modal = new TextPromptModal(app, {
            title: "T",
            initial: "ok",
            onSubmit,
        });
        modal.open();
        const input = getInput(modal);
        input.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
        expect(onSubmit).toHaveBeenCalledWith("ok");
    });

    it("[B-051] shows live hint when formatHint returns a non-null string", () => {
        const modal = new TextPromptModal(app, {
            title: "Rename group",
            initial: "My Project 2024!",
            formatHint: (v) => {
                // Mimic the SnippetsTab use case: pretend the slugify
                // round-trip produces "My project 2024".
                if (!v) return null;
                const reconstructed = "My project 2024";
                return v === reconstructed ? null : `Will be saved as: ${reconstructed}`;
            },
            onSubmit: vi.fn(),
        });
        modal.open();
        const hint = modal.contentEl.querySelector(".snipsidian-prompt-hint");
        expect(hint?.textContent).toBe("Will be saved as: My project 2024");
    });

    it("[B-051] hides hint when formatHint returns null", () => {
        const modal = new TextPromptModal(app, {
            title: "T",
            initial: "matching",
            formatHint: () => null,
            onSubmit: vi.fn(),
        });
        modal.open();
        const hint = modal.contentEl.querySelector(".snipsidian-prompt-hint") as HTMLElement;
        expect(hint?.style.display).toBe("none");
    });

    it("[B-051] updates hint live as the user types", () => {
        const modal = new TextPromptModal(app, {
            title: "T",
            initial: "",
            formatHint: (v) => (v ? `Echo: ${v}` : null),
            onSubmit: vi.fn(),
        });
        modal.open();
        const input = getInput(modal);
        const hint = modal.contentEl.querySelector(
            ".snipsidian-prompt-hint",
        ) as HTMLElement;

        // Initially empty: no hint.
        expect(hint.style.display).toBe("none");

        // Type "abc".
        input.value = "abc";
        input.dispatchEvent(new Event("input"));
        expect(hint.textContent).toBe("Echo: abc");
        expect(hint.style.display).not.toBe("none");
    });
});

// ---------- AddSnippetModal ----------

describe("AddSnippetModal", () => {
    function getInputByPlaceholder(
        modal: AddSnippetModal,
        placeholder: string,
    ): HTMLInputElement | HTMLTextAreaElement {
        return modal.contentEl.querySelector(
            `input[placeholder="${placeholder}"], textarea[placeholder="${placeholder}"]`,
        ) as HTMLInputElement | HTMLTextAreaElement;
    }
    function getAddButton(modal: AddSnippetModal): HTMLButtonElement {
        return Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Add snippet") as HTMLButtonElement;
    }

    it("renders title + 3 fields + Add/Cancel buttons", () => {
        const modal = new AddSnippetModal(app);
        modal.open();
        expect(modal.titleEl.textContent).toBe("Add snippet");
        expect(getInputByPlaceholder(modal, "Example: brb")).toBeTruthy();
        expect(getInputByPlaceholder(modal, "Example: hello, world!")).toBeTruthy();
        expect(getInputByPlaceholder(modal, "Example: greetings")).toBeTruthy();
        const buttons = Array.from(modal.contentEl.querySelectorAll("button"));
        expect(buttons.map((b) => b.textContent)).toEqual(["Add snippet", "Cancel"]);
    });

    // B-189: replaces the scorecard-flagged `.setting-item:has(textarea)`
    // rule — the stacked full-width layout now hangs on this class.
    it("[B-189] tags the Replacement row (and only it) with snipsy-setting-textarea", () => {
        const modal = new AddSnippetModal(app);
        modal.open();
        const tagged = modal.contentEl.querySelectorAll(".setting-item.snipsy-setting-textarea");
        expect(tagged.length).toBe(1);
        expect(tagged[0]?.querySelector("textarea")).toBeTruthy();
    });

    it("[B-195] shows the placeholder cheat-line in the Replacement row only", () => {
        const modal = new AddSnippetModal(app);
        modal.open();
        const hints = modal.contentEl.querySelectorAll(".snipsidian-placeholder-hint");
        expect(hints.length).toBe(1);
        expect(hints[0]?.closest(".setting-item")?.querySelector("textarea")).toBeTruthy();
        expect(hints[0]?.textContent).toContain("$| cursor");
        expect(hints[0]?.textContent).toContain("$clipboard");
        expect(hints[0]?.querySelector("a")?.getAttribute("href")).toContain("#placeholders");
    });

    it("prefills the replacement (multi-line preserved) and leaves the trigger empty (B-175)", () => {
        const modal = new AddSnippetModal(app, undefined, undefined, "a\nb\n$date");
        modal.open();
        const replacementInput = getInputByPlaceholder(modal, "Example: hello, world!") as HTMLTextAreaElement;
        const triggerInput = getInputByPlaceholder(modal, "Example: brb") as HTMLInputElement;
        expect(replacementInput.value).toBe("a\nb\n$date");
        expect(triggerInput.value).toBe("");
    });

    it("Add forwards trimmed trigger + replacement + trimmed group", () => {
        const onConfirm = vi.fn();
        const modal = new AddSnippetModal(app, onConfirm);
        modal.open();
        const triggerInput = getInputByPlaceholder(modal, "Example: brb") as HTMLInputElement;
        const replacementInput = getInputByPlaceholder(modal, "Example: hello, world!") as HTMLTextAreaElement;
        const groupInput = getInputByPlaceholder(modal, "Example: greetings") as HTMLInputElement;

        triggerInput.value = "  brb  ";
        triggerInput.dispatchEvent(new Event("input"));
        replacementInput.value = "be right back";
        replacementInput.dispatchEvent(new Event("input"));
        groupInput.value = "  Work  ";
        groupInput.dispatchEvent(new Event("input"));

        getAddButton(modal).click();
        expect(onConfirm).toHaveBeenCalledWith({
            trigger: "brb",
            replacement: "be right back",
            group: "Work",
        });
    });

    it("rejects empty trigger or empty replacement with inline error", () => {
        const onConfirm = vi.fn();
        const modal = new AddSnippetModal(app, onConfirm);
        modal.open();
        // Both empty by default → click Add.
        getAddButton(modal).click();
        expect(onConfirm).not.toHaveBeenCalled();
        const err = modal.contentEl.querySelector(".snipsidian-error");
        expect(err?.textContent).toContain("required");
    });

    it("rejects group label that slugifies to empty", () => {
        const onConfirm = vi.fn();
        const modal = new AddSnippetModal(app, onConfirm);
        modal.open();
        (getInputByPlaceholder(modal, "Example: brb") as HTMLInputElement).value = "brb";
        (getInputByPlaceholder(modal, "Example: brb") as HTMLInputElement).dispatchEvent(new Event("input"));
        (getInputByPlaceholder(modal, "Example: hello, world!") as HTMLTextAreaElement).value = "be right back";
        (getInputByPlaceholder(modal, "Example: hello, world!") as HTMLTextAreaElement).dispatchEvent(new Event("input"));
        const groupInput = getInputByPlaceholder(modal, "Example: greetings") as HTMLInputElement;
        groupInput.value = "!!! ???";
        groupInput.dispatchEvent(new Event("input"));

        getAddButton(modal).click();
        expect(onConfirm).not.toHaveBeenCalled();
        const err = modal.contentEl.querySelector(".snipsidian-error");
        expect(err?.textContent).toContain("at least one letter or number");
    });

    it("Cancel does NOT fire onConfirm", () => {
        const onConfirm = vi.fn();
        const modal = new AddSnippetModal(app, onConfirm);
        modal.open();
        const cancel = Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Cancel") as HTMLButtonElement;
        cancel.click();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    // ---- B-137 (ux#5): live "Will expand when you type: …" hint ----
    describe("live trigger hint", () => {
        function getHint(modal: AddSnippetModal): HTMLElement {
            return modal.contentEl.querySelector(".snipsidian-addsnippet-hint") as HTMLElement;
        }
        function typeTrigger(modal: AddSnippetModal, value: string) {
            const input = getInputByPlaceholder(modal, "Example: brb") as HTMLInputElement;
            input.value = value;
            input.dispatchEvent(new Event("input"));
        }

        it("is hidden when the field is empty", () => {
            const modal = new AddSnippetModal(app);
            modal.open();
            expect(getHint(modal).style.display).toBe("none");
        });

        it("is hidden when typing a bare word and prefix mode is off (no lossy transform)", () => {
            const modal = new AddSnippetModal(app);
            modal.open();
            typeTrigger(modal, "brb");
            expect(getHint(modal).style.display).toBe("none");
        });

        it("shows when a leading colon gets stripped by normalization (mode off)", () => {
            const modal = new AddSnippetModal(app);
            modal.open();
            typeTrigger(modal, ":hello");
            expect(getHint(modal).style.display).not.toBe("none");
            expect(getHint(modal).textContent).toBe("Will expand when you type: hello");
        });

        it("shows the prefix-aware form when prefix mode is on and the user types a bare word", () => {
            const modal = new AddSnippetModal(app, undefined, { requirePrefix: true, prefixChar: ":" });
            modal.open();
            typeTrigger(modal, "hello");
            expect(getHint(modal).textContent).toBe("Will expand when you type: :hello");
        });

        it("hides when prefix mode is on and the user already typed the matching prefix", () => {
            const modal = new AddSnippetModal(app, undefined, { requirePrefix: true, prefixChar: ":" });
            modal.open();
            typeTrigger(modal, ":hello");
            // Nothing to warn about — what they typed is exactly what will fire it.
            expect(getHint(modal).style.display).toBe("none");
        });

        it("uses the configured \";\" prefix char, not a hardcoded \":\"", () => {
            const modal = new AddSnippetModal(app, undefined, { requirePrefix: true, prefixChar: ";" });
            modal.open();
            typeTrigger(modal, "hello");
            expect(getHint(modal).textContent).toBe("Will expand when you type: ;hello");
        });

        it("clears again when the field is emptied back out", () => {
            const modal = new AddSnippetModal(app);
            modal.open();
            typeTrigger(modal, ":hello");
            expect(getHint(modal).style.display).not.toBe("none");
            typeTrigger(modal, "");
            expect(getHint(modal).style.display).toBe("none");
        });
    });
});

// ---------- computeTriggerHint (pure) ----------

describe("computeTriggerHint", () => {
    it("returns null for an empty/whitespace-only input", () => {
        expect(computeTriggerHint("")).toBeNull();
        expect(computeTriggerHint("   ")).toBeNull();
    });

    it("returns null when the input normalises to itself and prefix mode is off", () => {
        expect(computeTriggerHint("brb")).toBeNull();
    });

    it("returns the normalized form when a leading colon is stripped", () => {
        expect(computeTriggerHint(":brb")).toBe("Will expand when you type: brb");
    });

    it("returns null when the input normalises to empty (colon-only)", () => {
        expect(computeTriggerHint(":")).toBeNull();
    });

    it("B-257: a trigger with a space or a separator says it needs a selection, prefix mode or not", () => {
        for (const raw of ["best regards", "e.g.", ":my name:"]) {
            expect(computeTriggerHint(raw)).toBe(SELECTION_TRIGGER_HINT);
            expect(computeTriggerHint(raw, { requirePrefix: true, prefixChar: ":" })).toBe(SELECTION_TRIGGER_HINT);
        }
    });

    it("B-257: a wordless trigger gets no selection hint, saving refuses it", () => {
        for (const raw of ["...", "?!", "()"]) {
            expect(computeTriggerHint(raw), raw).not.toBe(SELECTION_TRIGGER_HINT);
        }
    });

    it("B-257: the hint quotes the setting name as the settings do", () => {
        expect(SELECTION_TRIGGER_HINT).toContain('press Tab if "Expand on Tab" is on');
    });

    it("is prefix-aware: mode on + bare word → shows the prefixed form", () => {
        expect(computeTriggerHint("brb", { requirePrefix: true, prefixChar: ":" })).toBe(
            "Will expand when you type: :brb",
        );
    });

    it("is prefix-aware: mode on + already-prefixed input matching the configured char → null", () => {
        expect(computeTriggerHint(":brb", { requirePrefix: true, prefixChar: ":" })).toBeNull();
    });

    it("defaults the prefix char to \":\" when requirePrefix is on but prefixChar is unset", () => {
        expect(computeTriggerHint("brb", { requirePrefix: true })).toBe(
            "Will expand when you type: :brb",
        );
    });

    it("requirePrefix:false with a prefixChar set still behaves like mode-off", () => {
        expect(computeTriggerHint("brb", { requirePrefix: false, prefixChar: ";" })).toBeNull();
    });

    it("trims surrounding whitespace before comparing", () => {
        expect(computeTriggerHint("  :brb  ")).toBe("Will expand when you type: brb");
    });
});

// ---------- GroupPickerModal ----------

describe("GroupPickerModal", () => {
    function getSelect(modal: GroupPickerModal): HTMLSelectElement {
        return modal.contentEl.querySelector("select") as HTMLSelectElement;
    }
    function getMoveButton(modal: GroupPickerModal): HTMLButtonElement {
        return Array.from(modal.contentEl.querySelectorAll("button"))
            .find((b) => b.textContent === "Move") as HTMLButtonElement;
    }

    it("renders heading + select with all groups + Move/Cancel buttons", () => {
        const modal = new GroupPickerModal(app, {
            title: "Move to group:",
            groups: ["work", "personal"],
            allowUngrouped: true,
        });
        modal.open();
        expect(modal.titleEl.textContent).toBe("Move to group:");
        const select = getSelect(modal);
        // Ungrouped + 2 groups + "New group…"
        expect(select.options.length).toBe(4);
        expect(nth(select.options, 0).value).toBe("");                  // ungrouped
        expect(nth(select.options, 1).value).toBe("work");
        expect(nth(select.options, 2).value).toBe("personal");
        expect(nth(select.options, 3).value).toBe("__new__");
    });

    it("Move forwards the selected group key to onSubmit", () => {
        const onSubmit = vi.fn();
        const modal = new GroupPickerModal(app, {
            title: "T",
            groups: ["work", "personal"],
        });
        modal.onSubmit = onSubmit;
        modal.open();
        const select = getSelect(modal);
        select.value = "personal";
        getMoveButton(modal).click();
        expect(onSubmit).toHaveBeenCalledWith("personal");
    });

    it("'New group…' picker reveals an input and submits the slugified value", () => {
        const onSubmit = vi.fn();
        const modal = new GroupPickerModal(app, {
            title: "T",
            groups: ["work"],
        });
        modal.onSubmit = onSubmit;
        modal.open();

        const select = getSelect(modal);
        const newWrap = modal.contentEl.querySelector(
            ".snipsidian-newgroup-wrap",
        ) as HTMLElement;
        // Initially hidden.
        expect(newWrap.style.display).toBe("none");

        // Pick "New group…"
        select.value = "__new__";
        select.dispatchEvent(new Event("change"));
        expect(newWrap.style.display).not.toBe("none");

        // Type and Move.
        const input = newWrap.querySelector("input") as HTMLInputElement;
        input.value = "My Notes 2024!";
        getMoveButton(modal).click();
        // Slug "my-notes-2024" forwarded.
        expect(onSubmit).toHaveBeenCalledWith("my-notes-2024");
    });

    it("'New group…' with empty input shows inline error and does NOT submit", () => {
        const onSubmit = vi.fn();
        const modal = new GroupPickerModal(app, { title: "T", groups: [] });
        modal.onSubmit = onSubmit;
        modal.open();
        const select = getSelect(modal);
        select.value = "__new__";
        select.dispatchEvent(new Event("change"));
        getMoveButton(modal).click();
        expect(onSubmit).not.toHaveBeenCalled();
        const err = modal.contentEl.querySelector(".snipsidian-error");
        expect(err?.textContent).toContain("cannot be empty");
    });
});

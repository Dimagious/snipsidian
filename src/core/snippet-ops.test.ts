import { describe, it, expect } from "vitest";
import { applyAddSnippet, planAddSnippet, planEditSnippet } from "./snippet-ops";
import { RESERVED_TRIGGER_MESSAGE } from "../engine/triggers";
import { makeDefaultSettings } from "../test/factories/plugin";
import type { SnipSidianSettings } from "../types";

function withSnippets(snippets: Record<string, string>): SnipSidianSettings {
    return { ...makeDefaultSettings(), snippets };
}

describe("snippet-ops.planAddSnippet", () => {
    it("happy path: builds the composite <group>/<trigger> key + carries the value through", () => {
        const settings = withSnippets({});
        const plan = planAddSnippet(
            { trigger: "todo", replacement: "- [ ]", group: "Markdown" },
            settings,
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data).toEqual({ key: "markdown/todo", value: "- [ ]" });
        // Input untouched (purity check)
        expect(settings.snippets).toEqual({});
    });

    it("ungrouped: empty group string produces a bare-trigger key", () => {
        const plan = planAddSnippet(
            { trigger: "todo", replacement: "- [ ]", group: "" },
            withSnippets({}),
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data).toEqual({ key: "todo", value: "- [ ]" });
    });

    it("rejects empty/whitespace-only trigger", () => {
        const plan = planAddSnippet(
            { trigger: "   ", replacement: "x", group: "" },
            withSnippets({}),
        );
        expect(plan).toEqual({
            ok: false,
            reason: "Invalid trigger: empty, or contains /, \\, $, a tab or a special space",
        });
    });

    it("names the reserved trigger instead of the generic reason", () => {
        const plan = planAddSnippet({ trigger: "snipsy patterns", replacement: "x", group: "" }, withSnippets({}));
        expect(plan).toEqual({ ok: false, reason: `Invalid trigger: ${RESERVED_TRIGGER_MESSAGE}` });
    });

    it("takes a trigger with spaces or separators (B-257), stored as written", () => {
        for (const trigger of ["best regards", "e.g.", "a:b"]) {
            const plan = planAddSnippet({ trigger, replacement: "x", group: "Mail" }, withSnippets({}));
            expect(plan).toEqual({ ok: true, data: { key: `mail/${trigger}`, value: "x" } });
        }
    });

    it("rejects a trigger with /, \\, $ or a tab", () => {
        for (const bad of ["a/b", "a\\b", "a$b", "a\tb"]) {
            const plan = planAddSnippet(
                { trigger: bad, replacement: "x", group: "" },
                withSnippets({}),
            );
            expect(plan.ok).toBe(false);
        }
    });

    it("rejects empty replacement", () => {
        const plan = planAddSnippet(
            { trigger: "todo", replacement: "", group: "" },
            withSnippets({}),
        );
        expect(plan).toEqual({ ok: false, reason: "Replacement cannot be empty" });
    });

    it("rejects when the exact <group>/<trigger> key already exists", () => {
        const plan = planAddSnippet(
            { trigger: "todo", replacement: "new", group: "Markdown" },
            withSnippets({ "markdown/todo": "old" }),
        );
        expect(plan).toEqual({
            ok: false,
            reason: 'Snippet "todo" already exists',
        });
    });

    it("rejects when the trigger name collides in another group (hasTriggerCollision)", () => {
        const plan = planAddSnippet(
            { trigger: "todo", replacement: "new", group: "Daily" },
            withSnippets({ "markdown/todo": "anything" }),
        );
        expect(plan).toEqual({
            ok: false,
            reason: 'Trigger "todo" already exists in another group',
        });
    });

    it("normalises Espanso-style :trigger: keys (closes B-117 at this layer too)", () => {
        const plan = planAddSnippet(
            { trigger: ":smile:", replacement: "😄", group: "Emojis" },
            withSnippets({}),
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        // Leading + trailing colons stripped — the engine treats `:`
        // as a separator, so the stored key needs to be the bare word.
        expect(plan.data.key).toBe("emojis/smile");
    });
});

describe("snippet-ops: symbol triggers (B-171)", () => {
    it("add accepts `--`, `->`, `<->`", () => {
        for (const t of ["--", "->", "<->"]) {
            const plan = planAddSnippet({ trigger: t, replacement: "x", group: "Typo" }, withSnippets({}));
            if (!plan.ok) throw new Error(`${t}: ${plan.reason}`);
            expect(plan.data.key).toBe(`typo/${t}`);
        }
    });

    it("an installed `--` snippet can be edited (hyphen no longer forbidden)", () => {
        const plan = planEditSnippet(
            "typo/--",
            { triggerName: "--", replacement: "\u2014" },
            withSnippets({ "typo/--": "-" }),
        );
        if (!plan.ok) throw new Error(plan.reason);
        expect(plan.data.newKey).toBe("typo/--");
    });

    it("add and edit reject single structural chars (- + * > |) with a clear reason; `--` and `->` stay valid", () => {
        for (const t of ["-", "+", "*", ">", "|"]) {
            const add = planAddSnippet({ trigger: t, replacement: "x", group: "Typo" }, withSnippets({}));
            expect(add.ok, t).toBe(false);
            if (!add.ok) expect(add.reason).toMatch(/single -, \+, \*, > or \|/);
            const edit = planEditSnippet(`typo/${t}`, { triggerName: t, replacement: "x" }, withSnippets({ [`typo/${t}`]: "y" }));
            expect(edit.ok, t).toBe(false);
            if (!edit.ok) expect(edit.reason).toMatch(/single -, \+, \*, > or \|/);
        }
        for (const t of ["--", "->"]) {
            expect(planAddSnippet({ trigger: t, replacement: "x", group: "Typo" }, withSnippets({})).ok, t).toBe(true);
        }
    });

    it("add still rejects `$x` and backslash", () => {
        for (const t of ["$x", "a\\b"]) {
            expect(planAddSnippet({ trigger: t, replacement: "x", group: "" }, withSnippets({})).ok).toBe(false);
        }
    });
});

describe("snippet-ops.planEditSnippet", () => {
    it("replacement-only edit (no rename): key stays, no renamedFrom in plan", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "todo", replacement: "- [ ] $|" },
            withSnippets({ "markdown/todo": "- [ ]" }),
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data.newKey).toBe("markdown/todo");
        expect(plan.data.value).toBe("- [ ] $|");
        expect(plan.data.renamedFrom).toBeUndefined();
    });

    it("rename within the same group: plan carries renamedFrom", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "task", replacement: "- [ ]" },
            withSnippets({ "markdown/todo": "- [ ]" }),
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data.newKey).toBe("markdown/task");
        expect(plan.data.renamedFrom).toBe("markdown/todo");
    });

    it("ungrouped rename: bare-trigger keys handled", () => {
        const plan = planEditSnippet(
            "todo",
            { triggerName: "task", replacement: "- [ ]" },
            withSnippets({ todo: "- [ ]" }),
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data.newKey).toBe("task");
        expect(plan.data.renamedFrom).toBe("todo");
    });

    it("rejects rename to a name already used in the SAME group", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "done", replacement: "anything" },
            withSnippets({ "markdown/todo": "old", "markdown/done": "existing" }),
        );
        expect(plan).toEqual({
            ok: false,
            reason: 'Trigger "done" already exists',
        });
    });

    it("rejects rename to a name that collides in ANOTHER group", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "task", replacement: "x" },
            withSnippets({ "markdown/todo": "old", "daily/task": "elsewhere" }),
        );
        expect(plan).toEqual({
            ok: false,
            reason: 'Trigger "task" already exists in another group',
        });
    });

    it("rejects when the original key doesn't exist (defensive)", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "todo", replacement: "x" },
            withSnippets({}),
        );
        expect(plan).toEqual({ ok: false, reason: "Original snippet missing" });
    });

    it("rejects empty replacement on edit (same rule as add)", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "todo", replacement: "" },
            withSnippets({ "markdown/todo": "- [ ]" }),
        );
        expect(plan).toEqual({ ok: false, reason: "Replacement cannot be empty" });
    });

    it("rejects invalid trigger (contains a slash) on edit", () => {
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "a/b", replacement: "x" },
            withSnippets({ "markdown/todo": "- [ ]" }),
        );
        expect(plan.ok).toBe(false);
    });

    it("prototype-key defence: rejects rename to '__proto__' if already present as own property", () => {
        // Direct assignment to literal `__proto__` triggers the
        // setter, not own-property creation, so we construct the
        // collision via JSON.parse (the realistic attack surface).
        const settings = withSnippets(
            JSON.parse('{"markdown/todo":"-","markdown/__proto__":"evil"}') as Record<
                string,
                string
            >,
        );
        const plan = planEditSnippet(
            "markdown/todo",
            { triggerName: "__proto__", replacement: "x" },
            settings,
        );
        // `hasOwnProperty.call` should catch this regardless of
        // prototype-chain shenanigans (S-004 defence in safeRenameKey,
        // lifted into the plan).
        expect(plan.ok).toBe(false);
    });

    it("normalises Espanso-style :trigger: keys on edit too", () => {
        const plan = planEditSnippet(
            "emojis/smile",
            { triggerName: ":heart:", replacement: "❤️" },
            withSnippets({ "emojis/smile": "😄" }),
        );
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data.newKey).toBe("emojis/heart");
        expect(plan.data.renamedFrom).toBe("emojis/smile");
    });
});

// B-175: shared by the Settings modal and "Add snippet from selection".
describe("snippet-ops.applyAddSnippet", () => {
    it("happy path: writes the planned key/value into settings.snippets", () => {
        const settings = withSnippets({});
        const plan = applyAddSnippet({ trigger: "sig", replacement: "Best,\nDima", group: "" }, settings);
        expect(plan.ok).toBe(true);
        expect(settings.snippets).toEqual({ sig: "Best,\nDima" });
    });

    it("keeps a multi-line selection byte-for-byte (newlines, tabs, trailing newline)", () => {
        const settings = withSnippets({});
        const text = "line1\n\tline2\r\nline3\n";
        applyAddSnippet({ trigger: "ml", replacement: text, group: "" }, settings);
        expect(settings.snippets["ml"]).toBe(text);
    });

    it("keeps placeholder-looking text as is (no escaping)", () => {
        const settings = withSnippets({});
        const text = "$| $date $clipboard $1";
        applyAddSnippet({ trigger: "ph", replacement: text, group: "" }, settings);
        expect(settings.snippets["ph"]).toBe(text);
    });

    it("rejects an existing trigger and leaves settings untouched", () => {
        const settings = withSnippets({ brb: "be right back" });
        const plan = applyAddSnippet({ trigger: "brb", replacement: "x", group: "" }, settings);
        expect(plan.ok).toBe(false);
        expect(settings.snippets).toEqual({ brb: "be right back" });
    });

    it("rejects a trigger that exists in another group", () => {
        const settings = withSnippets({ "a/brb": "x" });
        const plan = applyAddSnippet({ trigger: "brb", replacement: "y", group: "b" }, settings);
        expect(plan.ok).toBe(false);
        expect(Object.keys(settings.snippets)).toEqual(["a/brb"]);
    });

    it("rejects a lone structural trigger (-) and an empty replacement without writing", () => {
        const settings = withSnippets({});
        expect(applyAddSnippet({ trigger: "-", replacement: "x", group: "" }, settings).ok).toBe(false);
        expect(applyAddSnippet({ trigger: "ok", replacement: "", group: "" }, settings).ok).toBe(false);
        expect(settings.snippets).toEqual({});
    });

    // S-013 (B-179)
    it("rejects a replacement over 10000 chars with a clear reason and writes nothing", () => {
        const settings = withSnippets({});
        const plan = applyAddSnippet({ trigger: "big", replacement: "x".repeat(12345), group: "" }, settings);
        expect(plan).toEqual({
            ok: false,
            reason: "Replacement is 12,345 characters; the limit is 10,000",
        });
        expect(settings.snippets).toEqual({});
    });

    it("boundary: exactly 10000 chars is accepted, 10001 rejected (add)", () => {
        const settings = withSnippets({});
        expect(applyAddSnippet({ trigger: "ok", replacement: "x".repeat(10000), group: "" }, settings).ok).toBe(true);
        expect(planAddSnippet({ trigger: "big", replacement: "x".repeat(10001), group: "" }, settings).ok).toBe(false);
        expect(Object.keys(settings.snippets)).toEqual(["ok"]);
    });
});

describe("snippet-ops.planEditSnippet replacement cap (S-013, B-179)", () => {
    it("boundary: exactly 10000 accepted, 10001 rejected", () => {
        const settings = withSnippets({ a: "short" });
        expect(planEditSnippet("a", { triggerName: "a", replacement: "x".repeat(10000) }, settings).ok).toBe(true);
        const plan = planEditSnippet("a", { triggerName: "a", replacement: "x".repeat(10001) }, settings);
        expect(plan).toEqual({
            ok: false,
            reason: "Replacement is 10,001 characters; the limit is 10,000",
        });
        expect(settings.snippets).toEqual({ a: "short" });
    });

    it("allows renaming a pre-existing oversize snippet when the replacement is unchanged", () => {
        const big = "x".repeat(20000);
        const settings = withSnippets({ g: "keep", "grp/old": big });
        const plan = planEditSnippet("grp/old", { triggerName: "new", replacement: big }, settings);
        if (!plan.ok) throw new Error(`expected ok, got: ${plan.reason}`);
        expect(plan.data.newKey).toBe("grp/new");
        expect(plan.data.renamedFrom).toBe("grp/old");
    });

    it("rejects growing a pre-existing oversize snippet", () => {
        const big = "x".repeat(20000);
        const settings = withSnippets({ a: big });
        expect(planEditSnippet("a", { triggerName: "a", replacement: big + "y" }, settings).ok).toBe(false);
    });

    it("rejects replacing an in-range snippet with an oversize one even on rename", () => {
        const settings = withSnippets({ a: "short" });
        expect(planEditSnippet("a", { triggerName: "b", replacement: "x".repeat(10001) }, settings).ok).toBe(false);
    });
});

describe("snippet-ops: triggers with no word (B-257)", () => {
    it.each(["...", "()", "?!", "  "])("planAddSnippet refuses %j with the no-word reason", (t) => {
        const plan = planAddSnippet({ trigger: t, replacement: "x", group: "" }, withSnippets({}));
        expect(plan.ok).toBe(false);
        if (!plan.ok && t.trim() !== "") expect(plan.reason).toBe("Invalid trigger: it has only spaces and punctuation, no letter, number or symbol");
    });

    it("planEditSnippet refuses renaming a snippet to ...", () => {
        const plan = planEditSnippet("a", { triggerName: "...", replacement: "x" }, withSnippets({ a: "y" }));
        expect(plan.ok).toBe(false);
        if (!plan.ok) expect(plan.reason).toContain("has only spaces and punctuation");
    });

    it.each(["e.g.", "(c)", "a b"])("still accepts %j", (t) => {
        expect(planAddSnippet({ trigger: t, replacement: "x", group: "" }, withSnippets({})).ok).toBe(true);
    });
});

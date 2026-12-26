import { describe, it, expect } from "vitest";
import { canExpandAtCursor, tryExpandAtCursor, tryExpandAtSeparator, tryExpandInstant } from "../../adapters/obsidian-editor";
import { codeDictOf, getCodeDict, getDict } from "../../store/snippets";
import { getCompiledPatterns } from "../../store/patterns";
import type { SnipSidianSettings } from "../../types";
import { asEditor, makeMockEditor } from "../factories/editor";

/**
 * B-168: a group can opt in to expanding inside code and math. Settings in,
 * note text out, through the real store -> adapter -> engine path. `|` in a
 * text is the caret (after what was typed last).
 */
const NOW = new Date("2026-12-26T10:00:00Z");

const SETTINGS: SnipSidianSettings = {
    snippets: {
        "latex/al": "\\alpha",
        "latex/frac": "\\frac{$1}{$2}",
        "latex/sig": "LATEX",
        "prose/sig": "Best, D",
        "prose/HOME": "house",
        loose: "ungrouped",
        "latex/HOME": "latex house",
    },
    codeGroups: ["latex"],
};

type Mode = "separator" | "command" | "tab" | "instant";

async function run(text: string, over: Partial<SnipSidianSettings> = {}, mode: Mode = "separator", prefix?: string) {
    const settings = { ...SETTINGS, ...over };
    const at = text.indexOf("|");
    const before = text.slice(0, at).split("\n");
    const editor = makeMockEditor({
        text: text.slice(0, at) + text.slice(at + 1),
        cursor: { line: before.length - 1, ch: before[before.length - 1]?.length ?? 0 },
    });
    const patterns = getCompiledPatterns(settings).rules;
    const deps = { now: NOW, prefix, patterns, codeDict: codeDictOf(() => settings) };
    const dict = getDict(settings);
    const result =
        mode === "separator" ? await tryExpandAtSeparator(asEditor(editor), dict, deps)
        : mode === "instant" ? await tryExpandInstant(asEditor(editor), patterns, deps)
        : await tryExpandAtCursor(asEditor(editor), dict, { ...deps, manual: mode === "tab" });
    return { text: editor.value(), fields: result?.session?.fields.length ?? 0, editor };
}

const text = async (...args: Parameters<typeof run>): Promise<string> => (await run(...args)).text;

describe("a group that opted in expands in code and math (B-168)", () => {
    it.each([
        ["a fenced block", "```tex\nx al |", "```tex\nx \\alpha "],
        ["a tilde fence", "~~~\nal |", "~~~\n\\alpha "],
        ["an indented line of a fence", "```\n    al |", "```\n    \\alpha "],
        ["inline code", "see `x al |`", "see `x \\alpha `"],
        ["the first word of inline code", "see `al |`", "see `\\alpha `"],
        ["inline math", "see $x al |$", "see $x \\alpha $"],
        ["the first word of inline math", "see $al |$", "see $\\alpha $"],
        ["inline math not closed yet", "see $al |", "see $\\alpha "],
        ["display math", "$$\nal |\n$$", "$$\n\\alpha \n$$"],
        ["one-line display math", "$$al |$$", "$$\\alpha $$"],
        ["a new line after Enter", "```\nal\n|", "```\n\\alpha\n"],
    ])("%s", async (_name, typed, expected) => {
        expect(await text(typed)).toBe(expected);
    });

    it.each([
        ["fenced code", "```\nloose |"],
        ["inline code", "`x loose |`"],
        ["inline math", "$x loose |$"],
    ])("an ungrouped snippet stays quiet in %s", async (_name, typed) => {
        expect(await text(typed)).toBe(typed.replace("|", ""));
    });

    it("no group opted in (the default): everything stays as typed", async () => {
        for (const codeGroups of [undefined, []]) {
            for (const typed of ["```\nal |", "`x al |`", "$x al |$", "$$\nal |"]) {
                expect(await text(typed, { codeGroups }), typed).toBe(typed.replace("|", ""));
                expect(await text(typed.replace(" |", "|"), { codeGroups }, "tab"), typed).toBe(typed.replace(" |", ""));
            }
        }
    });

    it("frontmatter stays quiet for a group that opted in", async () => {
        expect(await text("---\ntitle: al |\n---")).toBe("---\ntitle: al \n---");
        expect(await text("---\ntitle: al|\n---", {}, "tab")).toBe("---\ntitle: al\n---");
    });

    it("prose is unchanged: every group expands, and an opener is not a word boundary there", async () => {
        expect(await text("al |")).toBe("\\alpha ");
        expect(await text("loose |")).toBe("ungrouped ");
        expect(await text("x`al |", { codeGroups: [] })).toBe("x`al ");
    });

    it("a trigger two groups share: prose keeps its first-wins value, code takes the group that opted in", async () => {
        const over = { snippets: { "a-prose/sig": "Best, D", "latex/sig": "LATEX" } };
        expect(await text("sig |", over)).toBe("Best, D ");
        expect(await text("```\nsig |", over)).toBe("```\nLATEX ");
    });

    it("a muted group stays off in code too", async () => {
        expect(await text("```\nal |", { disabledGroups: ["latex"] })).toBe("```\nal ");
    });

    it("`$NAME` in a fenced script is a variable, not a trigger", async () => {
        expect(await text("```sh\necho $HOME |")).toBe("```sh\necho $HOME ");
        expect(await text("```sh\ncd HOME |")).toBe("```sh\ncd latex house ");
    });

    it("a backtick in a fenced line is text too, not the start of inline code", async () => {
        expect(await text("```js\nf(`HOME |")).toBe("```js\nf(`HOME ");
    });

    it("every backtick or $ on the line ends a word, not only the opening one", async () => {
        expect(await text("``x`al |``")).toBe("``x`\\alpha ``");
        expect(await text("$$\nx$al |\n$$")).toBe("$$\nx$\\alpha \n$$");
    });

    it("fields open a session in code, as in prose", async () => {
        const r = await run("$x frac |$");
        expect(r.text).toBe("$x \\frac{}{} $");
        expect(r.fields).toBe(2);
        expect((await run("```\nfrac |")).fields).toBe(2);
    });

    it("prefix mode: the prefix is still required, right after the opener too", async () => {
        expect(await text("`:al |`", {}, "separator", ":")).toBe("`\\alpha `");
        expect(await text("`al |`", {}, "separator", ":")).toBe("`al `");
    });

    it.each(["command", "tab"] as const)("%s: between an auto-paired backtick or $ and in a fence", async (mode) => {
        expect(await text("`al|`", {}, mode)).toBe("`\\alpha`");
        expect(await text("$al|$", {}, mode)).toBe("$\\alpha$");
        expect(await text("```\nx al|", {}, mode)).toBe("```\nx \\alpha");
        expect(await text("`loose|`", {}, mode)).toBe("`loose`");
        expect(await text("al|", {}, mode)).toBe("\\alpha");
    });

    it("Tab inside a word takes the word up to the closing backtick, and not the start of a word", async () => {
        expect(await text("`a|l`", {}, "tab")).toBe("`\\alpha`");
        expect(await text("`|al`", {}, "tab")).toBe("`al`");
    });

    it("the Tab check agrees with the expansion (it decides whether the key is taken)", () => {
        const check = (line: string, ch: number, settings: SnipSidianSettings) =>
            canExpandAtCursor(
                asEditor(makeMockEditor({ text: line, cursor: { line: 0, ch } })),
                getDict(settings),
                undefined,
                [],
                codeDictOf(() => settings),
            );
        expect(check("`al`", 3, SETTINGS)?.codeDict).toEqual(getCodeDict(SETTINGS));
        expect(check("`loose`", 6, SETTINGS)).toBeUndefined();
        expect(check("`al`", 3, { ...SETTINGS, codeGroups: [] })).toBeUndefined();
        expect(check("al", 2, SETTINGS)?.codeDict).toBeUndefined();
        expect(check("al", 2, SETTINGS)?.literal).toBe(true);
    });
});

describe("pattern rules follow their group (B-168)", () => {
    const rule = (id: string, source: string, replacement: string, mode: "instant" | "separator", group?: string) => ({
        id, source, replacement, mode, enabled: true, ...(group ? { group } : {}),
    });
    const patterns = [
        rule("quiet", "/->$/", "PROSE", "instant"),
        rule("loud", "/->$/", "\\to", "instant", "latex"),
        rule("sepQuiet", "/dd(\\d)$/", "PROSE{{1}}", "separator", "prose"),
        rule("sepLoud", "/dd(\\d)$/", "D{{1}}", "separator", "latex"),
    ];

    it("instant: code skips a rule that did not opt in and takes the next one that did", async () => {
        expect(await text("a ->|", { patterns }, "instant")).toBe("a PROSE");
        expect(await text("$a ->|$", { patterns }, "instant")).toBe("$a \\to$");
        expect(await text("```\na ->|", { patterns }, "instant")).toBe("```\na \\to");
        expect(await text("```\na ->|", { patterns, codeGroups: [] }, "instant")).toBe("```\na ->");
        expect(await text("```\na ->|", { patterns, codeGroups: ["prose"] }, "instant")).toBe("```\na ->");
    });

    it("after a separator and on Tab", async () => {
        expect(await text("dd5 |", { patterns })).toBe("PROSE5 ");
        expect(await text("```\ndd5 |", { patterns })).toBe("```\nD5 ");
        expect(await text("```\ndd5|", { patterns }, "tab")).toBe("```\nD5");
        expect(await text("```\ndd5 |", { patterns, codeGroups: [] })).toBe("```\ndd5 ");
    });

    it("works for a group that holds rules only", async () => {
        expect(await text("```\ndd5 |", { patterns, snippets: {} })).toBe("```\nD5 ");
    });

    it("frontmatter stays quiet", async () => {
        expect(await text("---\na ->|", { patterns }, "instant")).toBe("---\na ->");
    });
});

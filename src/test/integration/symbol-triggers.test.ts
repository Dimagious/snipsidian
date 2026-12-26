import { afterEach, describe, it, expect } from "vitest";
import { DEFAULT_SEPARATORS, readSeparatorsFrom } from "../../shared/delimiters";
import { effectiveSeparators } from "../../store/expansion-mode";
import * as YAML from "yaml";
import { tryExpandAtSeparator } from "../../adapters/obsidian-editor";
import type { Dict } from "../../engine/types";
import { asEditor, makeMockEditor } from "../factories/editor";
import { espansoYamlToSnippets } from "../../packages/espanso";
import { convertSnippetsToObject } from "../../services/community-api";
import { textSnippetsDataToSnippets } from "../../packages/text-snippets";
import { filterImportKeys } from "../../services/import-diff";
import { validatePackageForInstall } from "../../services/package-validator";

/**
 * B-167 (math guard) + B-171 (symbol triggers), end to end through the
 * adapter -> engine path. Matching stays word-bound: the candidate is the
 * run of non-separator chars before the separator, so `->`, `--`, `<=` work
 * without any change to the separators.
 */

const NOW = new Date("2026-10-06T10:00:00Z");

async function run(
    text: string,
    dict: Dict,
    opts: { prefix?: string; cursor?: { line: number; ch: number } } = {},
): Promise<string> {
    const lines = text.split("\n");
    const last = lines.length - 1;
    const cursor = opts.cursor ?? { line: last, ch: (lines[last] ?? "").length };
    const editor = makeMockEditor({ text, cursor });
    await tryExpandAtSeparator(asEditor(editor), dict, { now: NOW, prefix: opts.prefix });
    return editor.value();
}

describe("symbol triggers (B-171)", () => {
    const dict: Dict = { "->": "→", "--": "—", "<=": "≤", "<->": "↔", ">=": "≥", "+-": "±", "~=": "≈" };

    it("expands `a -> b`", async () => {
        expect(await run("a -> ", dict)).toBe("a → ");
    });
    it("expands other symbol triggers (<=, >=, <->, +-, ~=)", async () => {
        expect(await run("x <= ", dict)).toBe("x ≤ ");
        expect(await run("x >= ", dict)).toBe("x ≥ ");
        expect(await run("x <-> ", dict)).toBe("x ↔ ");
        expect(await run("x +- ", dict)).toBe("x ± ");
        expect(await run("x ~= ", dict)).toBe("x ≈ ");
    });
    it("`--` defined and `---` typed: no expansion", async () => {
        expect(await run("a --- ", dict)).toBe("a --- ");
        expect(await run("a -- ", dict)).toBe("a — ");
    });
    it("a `---` frontmatter delimiter line is unaffected", async () => {
        const text = "---\ntitle: x\n--- ";
        expect(await run(text, dict)).toBe(text);
    });
    it("`--` inside YAML frontmatter is not expanded", async () => {
        expect(await run("---\ntitle: a -- ", dict)).toBe("---\ntitle: a -- ");
    });
    it("does not expand `->` inside inline code", async () => {
        expect(await run("see `a -> ", dict)).toBe("see `a -> ");
    });
    it("does not expand `->` inside a fenced code block", async () => {
        const text = "```\na -> ";
        expect(await run(text, dict)).toBe(text);
    });
    it("a symbol trigger glued to a word does not match (word-bound)", async () => {
        expect(await run("a-> ", dict)).toBe("a-> ");
    });
    it("prefix mode (B-137): `:->` expands, bare `->` does not", async () => {
        expect(await run("a :-> ", dict, { prefix: ":" })).toBe("a → ");
        expect(await run("a -> ", dict, { prefix: ":" })).toBe("a -> ");
    });
    it("inherited Object.prototype keys still never match (S-008)", async () => {
        expect(await run("a constructor ", dict)).toBe("a constructor ");
        expect(await run("a __proto__ ", dict)).toBe("a __proto__ ");
    });
});

describe("triggers imported from Text Snippets: @ # % and emoji", () => {
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    const source: Dict = {
        "@me": "Dmitriy", "#t": "- [ ]", "50%": "half", "\u{1F600}": "smile", "\u2764\uFE0F": "love",
        [family]: "family", "\u{1F1F7}\u{1F1F8}": "Serbia", t: "plain",
    };
    const { snippets: dict, skipped } = textSnippetsDataToSnippets(
        JSON.stringify({ snippets_file: Object.entries(source).map(([t, r]) => `${t} : ${r}`).join("\n") }),
    );

    it("imports every one of them", () => {
        expect(skipped).toEqual([]);
        expect(dict).toEqual(source);
    });
    it.each(Object.entries(source))("%s and a space expands to %s", async (trigger, replacement) => {
        expect(await run(`a ${trigger} `, dict)).toBe(`a ${replacement} `);
        expect(await run(`${trigger}.`, dict)).toBe(`${replacement}.`);
    });
    it("stays word-bound: 150%, a@me, ##t, a longer tag and an email are left alone", async () => {
        for (const text of ["150% ", "a@me ", "##t ", "#todo ", "x\u{1F600} ", "bob@me "]) {
            expect(await run(text, dict), text).toBe(text);
        }
    });
    it("does not expand in code or math", async () => {
        expect(await run("`a @me ", dict)).toBe("`a @me ");
        expect(await run("```\n#t ", dict)).toBe("```\n#t ");
        expect(await run("$a 50% ", dict)).toBe("$a 50% ");
    });
    it("an unpaired backtick opens inline code and nothing expands, so the import skips backtick triggers", async () => {
        expect(await run("`x ", { "`x": "no" })).toBe("`x ");
    });
    it("a paired backtick trigger can fire, and the import skips it all the same", async () => {
        expect(await run("`x` ", { "`x`": "yes" })).toBe("yes ");
        const r = textSnippetsDataToSnippets(JSON.stringify({ snippets_file: "`x` : yes" }));
        expect(r.snippets).toEqual({});
        expect(r.skipped.map((s) => s.trigger)).toEqual(["`x`"]);
    });
    it("prefix mode works with them", async () => {
        expect(await run(":@me ", dict, { prefix: ":" })).toBe("Dmitriy ");
        expect(await run("@me ", dict, { prefix: ":" })).toBe("@me ");
    });
    it("survive a JSON backup: exported keys are accepted back", () => {
        const stored = Object.fromEntries(Object.entries(dict).map(([t, r]) => [`text-snippets/${t}`, r]));
        const { accepted, rejected } = filterImportKeys(JSON.parse(JSON.stringify(stored)) as Record<string, string>);
        expect(rejected).toEqual([]);
        expect(accepted).toEqual(stored);
    });
});

describe("math guard (B-167)", () => {
    const dict: Dict = { "<=": "≤", today: "2026-10-06" };

    it("does not expand `<=` inside inline math `$a <= b$`", async () => {
        const text = "$a <= b$";
        // cursor right after the space typed after `<=`
        expect(await run(text, dict, { cursor: { line: 0, ch: 6 } })).toBe(text);
    });
    it("does not expand a dict trigger inside inline math `$a today, b$`", async () => {
        const text = "$a today, b$";
        // cursor right after the `,` typed after `today`, closing `$` still ahead
        expect(await run(text, dict, { cursor: { line: 0, ch: 9 } })).toBe(text);
    });
    it("does not expand while the closing $ has not been typed yet", async () => {
        expect(await run("$a <= ", dict)).toBe("$a <= ");
    });
    it("expands right after the closing $", async () => {
        expect(await run("$a$ today ", dict)).toBe("$a$ 2026-10-06 ");
    });
    it("does not expand inside a multi-line $$ block", async () => {
        const text = "$$\nx <= ";
        expect(await run(text, dict)).toBe(text);
    });
    it("expands after a closed multi-line $$ block", async () => {
        expect(await run("$$\nx\n$$\ntoday ", dict)).toBe("$$\nx\n$$\n2026-10-06 ");
    });
    it("does not expand inside single-line $$x today $$", async () => {
        const text = "$$x today $$";
        // cursor right after the space typed after `today`
        expect(await run(text, dict, { cursor: { line: 0, ch: 10 } })).toBe(text);
    });
    it("escaped \\$ does not open math", async () => {
        expect(await run("\\$a today ", dict)).toBe("\\$a 2026-10-06 ");
    });
    it("prices are not math: `costs $5 and $10 today ` still expands", async () => {
        expect(await run("costs $5 and $10 today ", dict)).toBe("costs $5 and $10 2026-10-06 ");
    });
    it("a $$ inside a fenced code block does not make later text math", async () => {
        expect(await run("```\n$$\n```\ntoday ", dict)).toBe("```\n$$\n```\n2026-10-06 ");
    });
});

describe("symbol triggers survive YAML / install gate (B-171)", () => {
    // YAML indicator characters at the start of a plain scalar: & (anchor),
    // * (alias), | and > (block scalars), - (sequence entry), plus the rest.
    const triggers = ["&x", "*x", "||", ">=", "-x", "->", "--", "<->", "~=", "+-", "^2", "=>", "<<", ">>"];

    it("round-trips through YAML.stringify -> Espanso importer -> validatePackageForInstall", () => {
        const yaml = YAML.stringify({
            matches: triggers.map((t, i) => ({ trigger: t, replace: `r${i}` })),
        });
        const { snippets, skipped } = espansoYamlToSnippets(yaml);
        expect(skipped).toEqual([]);
        expect(Object.keys(snippets).sort()).toEqual([...triggers].sort());
        triggers.forEach((t, i) => expect(snippets[t]).toBe(`r${i}`));
        expect(validatePackageForInstall({ label: "Espanso", snippets }).isValid).toBe(true);
    });

    it("round-trips through the community-package path (convertSnippetsToObject)", () => {
        const yaml = YAML.stringify({
            snippets: triggers.map((t, i) => ({ trigger: t, replace: `r${i}` })),
        });
        const parsed = YAML.parse(yaml) as { snippets: { trigger: string; replace: string }[] };
        const obj = convertSnippetsToObject(parsed.snippets);
        expect(Object.keys(obj).sort()).toEqual([...triggers].sort());
        expect(validatePackageForInstall({ label: "Typography", snippets: obj }).isValid).toBe(true);
    });

    it("a pack with a bad-charset trigger is still rejected as a whole (S-009 gate)", () => {
        const r = validatePackageForInstall({ label: "Mixed", snippets: { "->": "→", "a/b": "x" } });
        expect(r.isValid).toBe(false);
    });
});

describe("backtick and $ in the raw Word separators setting (B-258)", () => {
    const dict: Dict = { sig: "Best regards" };

    afterEach(() => readSeparatorsFrom(() => DEFAULT_SEPARATORS));

    function useRaw(raw: string): void {
        readSeparatorsFrom(() => effectiveSeparators({ expansion: { separators: raw } }));
    }

    it("typing the closing backtick does not expand inside inline code", async () => {
        useRaw(DEFAULT_SEPARATORS + "`");
        expect(await run("see `sig`", dict)).toBe("see `sig`");
    });
    it("typing the closing $ does not expand inside inline math", async () => {
        useRaw(DEFAULT_SEPARATORS + "$");
        expect(await run("see $sig$", dict)).toBe("see $sig$");
    });
    it("a separator that is allowed still expands in prose", async () => {
        useRaw(DEFAULT_SEPARATORS + "`$-");
        expect(await run("see sig-", dict)).toBe("see Best regards-");
    });
});

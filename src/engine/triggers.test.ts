import { DEFAULT_SEPARATORS, readSeparatorsFrom } from "../shared/delimiters";
import { describe, it, expect } from "vitest";
import {
    BLOCK_MARKER_TRIGGER_RE,
    findInvisibleTriggerChar,
    isBadTrigger,
    isCompoundTrigger,
    isSelectionTrigger,
    matchesCompoundCharset,
    matchesTriggerCharset,
    normalizeTrigger,
    TRIGGER_CHARSET_RE,
} from "./triggers";

describe("triggers.normalizeTrigger", () => {
    it("trims whitespace", () => {
        expect(normalizeTrigger("  fn  ")).toBe("fn");
    });

    it("strips leading colons (Espanso convention)", () => {
        expect(normalizeTrigger(":todo")).toBe("todo");
        expect(normalizeTrigger("::nested")).toBe("nested");
    });

    it("strips trailing colons (Espanso `:foo:` convention)", () => {
        expect(normalizeTrigger("smile:")).toBe("smile");
        expect(normalizeTrigger("fire::")).toBe("fire");
    });

    it("strips both ends — `:foo:` becomes `foo`", () => {
        expect(normalizeTrigger(":smile:")).toBe("smile");
        expect(normalizeTrigger(":fire:")).toBe("fire");
        expect(normalizeTrigger("  :heart:  ")).toBe("heart");
    });

    it("leaves interior colons alone (rare, but valid e.g. `ns:trigger`)", () => {
        expect(normalizeTrigger("ns:trigger")).toBe("ns:trigger");
        expect(normalizeTrigger(":ns:trigger:")).toBe("ns:trigger");
    });

    it("returns empty string for pure-colon input", () => {
        expect(normalizeTrigger(":::")).toBe("");
        expect(normalizeTrigger("")).toBe("");
    });
});

describe("triggers.isBadTrigger", () => {
    it("rejects empty or untrimmed triggers, / \\ $, other whitespace and the backup's own key", () => {
        expect(isBadTrigger("")).toBe(true);
        expect(isBadTrigger(" a")).toBe(true);
        expect(isBadTrigger("a\tb")).toBe(true);
        expect(isBadTrigger("a\nb")).toBe(true);
        expect(isBadTrigger("a\u00A0b")).toBe(true);
        expect(isBadTrigger("snipsy patterns")).toBe(true);
        expect(isBadTrigger("a/b")).toBe(true);   // slash
        expect(isBadTrigger("a\\b")).toBe(true);  // backslash
        expect(isBadTrigger("$x")).toBe(true);    // placeholder syntax
    });
    it("accepts spaces and separators inside: such a trigger expands from a selection (B-257)", () => {
        for (const ok of ["a b", "a.b", "a:b", "e.g.", "- >", "(c)"]) expect(isBadTrigger(ok), ok).toBe(false);
    });
    it("accepts simple word-like triggers (latin or unicode letters)", () => {
        expect(isBadTrigger("ab")).toBe(false);
        expect(isBadTrigger("пр")).toBe(false);   // cyrillic is allowed
        expect(isBadTrigger("_ab")).toBe(false);  // underscore ok
        expect(isBadTrigger("a1")).toBe(false);
    });
    it("accepts triggers starting with colon", () => {
        expect(isBadTrigger(":plot")).toBe(false);
        expect(isBadTrigger(":scene")).toBe(false);
        expect(isBadTrigger(":character")).toBe(false);
        expect(isBadTrigger(":email")).toBe(false);
    });
    // B-171: symbol triggers; also fixes `--` (valid in the catalog) being un-editable.
    it("accepts hyphen and symbol triggers (B-171)", () => {
        for (const ok of ["--", "a-b", "->", "<-", "<->", "=>", "<=", ">=", "+-", "~=", "<<", ">>", "&x", "*x", "^2", "-x", ":->", "||"]) {
            expect(isBadTrigger(ok), ok).toBe(false);
        }
    });
    it("rejects single structural chars - + * > | but not multi-char forms", () => {
        for (const bad of ["-", "+", "*", ">", "|"]) expect(isBadTrigger(bad), bad).toBe(true);
        for (const ok of ["--", "->", ">=", "<->", "**"]) expect(isBadTrigger(ok), ok).toBe(false);
    });
    it("still rejects slash, backslash and $ mixed with symbols", () => {
        for (const bad of ["->/", "<\\=", "$->", "a b/c"]) {
            expect(isBadTrigger(bad), bad).toBe(true);
        }
    });
});

describe("triggers.isSelectionTrigger (B-257)", () => {
    it("is a trigger that typing cannot fire: a space or a separator in it", () => {
        for (const yes of ["best regards", "e.g.", "a:b", "т. д.", "don't", "(c)", "👍 ok"]) {
            expect(isSelectionTrigger(yes), yes).toBe(true);
        }
    });
    it("is not a plain word, an Espanso spelling or a trigger no path accepts", () => {
        for (const no of ["", "brb", "->", ":smile:", ":my name:", "re:", " a b", "a b/c", "cost $ 5", "snipsy patterns"]) {
            expect(isSelectionTrigger(no), no).toBe(false);
        }
    });
    it("follows the separators in effect, the shape of a trigger does not (B-258)", () => {
        readSeparatorsFrom(() => ">,");
        try {
            expect([isSelectionTrigger("e.g."), isCompoundTrigger("e.g.")]).toEqual([false, true]);
            expect([isSelectionTrigger("->"), isCompoundTrigger("->")]).toEqual([true, false]);
            expect(isSelectionTrigger("best regards")).toBe(true);
        } finally {
            readSeparatorsFrom(() => DEFAULT_SEPARATORS);
        }
    });
    it("the charset is checked word by word", () => {
        expect(matchesCompoundCharset("best regards")).toBe(true);
        expect(matchesCompoundCharset("с уважением")).toBe(false);
        expect(matchesCompoundCharset("с уважением 👍", true)).toBe(true);
        expect(matchesCompoundCharset("a\u200Bb c", true)).toBe(false);
        expect(matchesCompoundCharset("a `b", true)).toBe(false);
    });
});

describe("triggers.TRIGGER_CHARSET_RE", () => {
    it("accepts the documented charset", () => {
        for (const ok of ["->", "--", "<->", ":smile", "a_b", "ABC123", "&x", "*x", "|", ">=", "-x", "~=", "+-", "^2"]) {
            expect(TRIGGER_CHARSET_RE.test(ok), ok).toBe(true);
        }
    });
    it("rejects /, backslash, $, whitespace, separators and non-ASCII", () => {
        for (const bad of ["a/b", "a\\b", "$x", "a b", "a.b", "a,b", "(", "a'b", "пр", "", "a\n"]) {
            expect(TRIGGER_CHARSET_RE.test(bad), JSON.stringify(bad)).toBe(false);
        }
    });
});

describe("triggers.matchesTriggerCharset", () => {
    it("defaults to the ASCII allowlist (allowUnicode is off)", () => {
        expect(matchesTriggerCharset("abc")).toBe(true);
        expect(matchesTriggerCharset("прив")).toBe(false);
        expect(matchesTriggerCharset("café")).toBe(false);
        expect(matchesTriggerCharset("прив", false)).toBe(false);
    });

    it("accepts Unicode letters, marks and digits when opted in", () => {
        expect(matchesTriggerCharset("прив", true)).toBe(true);
        expect(matchesTriggerCharset("cafe\u0301", true)).toBe(true);
        expect(matchesTriggerCharset("a\u0903", true)).toBe(true); // spacing mark
    });

    it("accepts symbols and punctuation of any script when opted in", () => {
        for (const ok of ["@me", "#t", "50%", "@", "%", "€", "№1", "→x", "«", "…", "x_@#%", "™"]) {
            expect(matchesTriggerCharset(ok, true), ok).toBe(true);
            expect(matchesTriggerCharset(ok), ok).toBe(false);
        }
    });

    it("still rejects separators, / \\ $, a backtick and whitespace when opted in", () => {
        for (const bad of ["", "a b", "a\u00A0b", "a/b", "a\\b", "price$", "t.", "a,b", "(", "a'b", "`x", "@me\n", "\uD83D"]) {
            expect(matchesTriggerCharset(bad, true), JSON.stringify(bad)).toBe(false);
        }
    });

    it.each([
        ["a plain emoji", "\u{1F600}"],
        ["an emoji next to letters", "x\u{1F600}y"],
        ["a heart with its variation selector", "\u2764\uFE0F"],
        ["a heart without it", "\u2764"],
        ["a text-style symbol", "\u263A\uFE0E"],
        ["a skin tone", "\u{1F44B}\u{1F3FD}"],
        ["a family (joiners)", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}"],
        ["a heart on fire", "\u2764\uFE0F\u200D\u{1F525}"],
        ["a detective (selector, joiner, selector)", "\u{1F575}\uFE0F\u200D\u2642\uFE0F"],
        ["a couple with skin tones", "\u{1F469}\u{1F3FD}\u200D\u2764\uFE0F\u200D\u{1F468}\u{1F3FB}"],
        ["the rainbow flag", "\u{1F3F3}\uFE0F\u200D\u{1F308}"],
        ["a country flag", "\u{1F1F7}\u{1F1F8}"],
        ["the flag of Scotland (tag characters)", "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}"],
        ["a keycap", "1\uFE0F\u20E3"],
        ["two emoji in a row", "\u2764\uFE0F\u{1F600}"],
    ])("accepts %s when opted in, and names no invisible character", (_name, t) => {
        expect(matchesTriggerCharset(t, true)).toBe(true);
        expect(findInvisibleTriggerChar(t)).toBeNull();
        expect(matchesTriggerCharset(t)).toBe(false);
    });

    it.each([
        ["a joiner after an emoji, joining nothing", "\u{1F600}\u200D", "U+200D"],
        ["a joiner between an emoji and a letter", "\u{1F600}\u200Da", "U+200D"],
        ["a joiner between letters next to an emoji", "a\u200Db\u{1F600}", "U+200D"],
        ["two selectors on one emoji", "\u2764\uFE0F\uFE0F", "U+FE0F"],
        ["a selector on a digit that is no keycap", "1\uFE0F", "U+FE0F"],
        ["tag characters that spell no known flag", "\u{1F3F4}\u{E0061}\u{E007F}", "U+E0061"],
        ["tag characters on another emoji", "\u{1F600}\u{E0067}\u{E007F}", "U+E0067"],
        ["the empty Braille pattern", "a\u2800", "U+2800"],
        ["the object replacement character", "a\uFFFC", "U+FFFC"],
        ["the musical null notehead", "a\u{1D159}", "U+1D159"],
    ])("rejects %s when opted in, and names it", (_name, t, code) => {
        expect(matchesTriggerCharset(t, true)).toBe(false);
        expect(findInvisibleTriggerChar(t)).toBe(code);
    });

    it.each([
        "\u115F", "\u1160", "\u3164", "\uFFA0", "\u17B4", "\u17B5", "\u{16FE4}",
        "\u0301", "\u0301a", "a\u20DD", "a\u034F", "a\uFE0F", "a\u180B", "a\u{E0100}",
        "a\u180F", "a\u{E01EF}", "a\u{1107F}", "a\u{1BC9D}", "a\u{13440}",
    ])("rejects invisible or mark-led %j when opted in", (t) => {
        expect(matchesTriggerCharset(t, true)).toBe(false);
    });
});

describe("triggers.BLOCK_MARKER_TRIGGER_RE", () => {
    it("matches heading marks and the comment mark, nothing longer or mixed", () => {
        for (const bad of ["#", "##", "######", "%%"]) expect(BLOCK_MARKER_TRIGGER_RE.test(bad), bad).toBe(true);
        for (const ok of ["#t", "#1", "#######", "%", "%%x", "50%", "@"]) {
            expect(BLOCK_MARKER_TRIGGER_RE.test(ok), ok).toBe(false);
        }
    });

    it("is not part of isBadTrigger: a hand-added `##` keeps working and stays editable", () => {
        expect(isBadTrigger("##")).toBe(false);
        expect(isBadTrigger("%%")).toBe(false);
    });
});

describe("triggers.findInvisibleTriggerChar", () => {
    it("names the first invisible code point", () => {
        expect(findInvisibleTriggerChar("a\u200Cb")).toBe("U+200C");
        expect(findInvisibleTriggerChar("a\u200Db")).toBe("U+200D");
        expect(findInvisibleTriggerChar("a\u3164")).toBe("U+3164");
        expect(findInvisibleTriggerChar("a\u{16FE4}")).toBe("U+16FE4");
        expect(findInvisibleTriggerChar("a\u{1107F}")).toBe("U+1107F");
    });

    it("falls back to any format character", () => {
        expect(findInvisibleTriggerChar("при\u00ADвет")).toBe("U+00AD");
        expect(findInvisibleTriggerChar("a\u200Bb")).toBe("U+200B");
        expect(findInvisibleTriggerChar("a\u2060")).toBe("U+2060");
        expect(findInvisibleTriggerChar("a\u202E")).toBe("U+202E");
    });

    it("returns null for visible triggers", () => {
        expect(findInvisibleTriggerChar("прив")).toBeNull();
        expect(findInvisibleTriggerChar("cafe\u0301")).toBeNull();
    });
});

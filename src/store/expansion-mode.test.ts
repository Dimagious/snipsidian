import { describe, it, expect, vi } from "vitest";
import { DEFAULT_SEPARATORS, cleanSeparators } from "../shared/delimiters";
vi.mock("../shared/delimiters", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../shared/delimiters")>();
    return { ...actual, cleanSeparators: vi.fn(actual.cleanSeparators) };
});

import { effectivePrefix, effectiveSeparators, expandsOnTab, expandsOnType } from "./expansion-mode";

describe("store/expansion-mode (B-255)", () => {
    it("defaults keep existing installs unchanged: typing on, Tab off", () => {
        expect(expandsOnType({})).toBe(true);
        expect(expandsOnTab({})).toBe(false);
        expect(expandsOnType({ expansion: {} })).toBe(true);
        expect(expandsOnTab({ expansion: { requirePrefix: true } })).toBe(false);
    });

    it("typing is off only for an explicit false", () => {
        expect(expandsOnType({ expansion: { onType: false } })).toBe(false);
        expect(expandsOnType({ expansion: { onType: true } })).toBe(true);
    });

    it("Tab is on only for an explicit true", () => {
        expect(expandsOnTab({ expansion: { onTab: true } })).toBe(true);
        expect(expandsOnTab({ expansion: { onTab: false } })).toBe(false);
    });

    it("corrupt saved values fall back to the defaults", () => {
        const corrupt = { expansion: { onType: "no", onTab: "yes" } } as unknown as { expansion: { onType: boolean; onTab: boolean } };
        expect(expandsOnType(corrupt)).toBe(true);
        expect(expandsOnTab(corrupt)).toBe(false);
    });

    it("the two switches are independent", () => {
        const manual = { expansion: { onType: false, onTab: true } };
        expect([expandsOnType(manual), expandsOnTab(manual)]).toEqual([false, true]);
        const neither = { expansion: { onType: false, onTab: false } };
        expect([expandsOnType(neither), expandsOnTab(neither)]).toEqual([false, false]);
    });
});

describe("effectivePrefix", () => {
    it("is undefined while prefix mode is off, whatever the character says", () => {
        expect(effectivePrefix({})).toBeUndefined();
        expect(effectivePrefix({ expansion: { requirePrefix: false, prefixChar: ";" } })).toBeUndefined();
    });

    it("is the saved character when it is one of the two supported", () => {
        expect(effectivePrefix({ expansion: { requirePrefix: true, prefixChar: ";" } })).toBe(";");
        expect(effectivePrefix({ expansion: { requirePrefix: true, prefixChar: ":" } })).toBe(":");
    });

    it("falls back to a colon for unset or corrupt data", () => {
        expect(effectivePrefix({ expansion: { requirePrefix: true } })).toBe(":");
        expect(effectivePrefix({ expansion: { requirePrefix: true, prefixChar: "x" } })).toBe(":");
    });
});

describe("effectiveSeparators (B-258)", () => {
    it("is the default until something is saved, an empty string is a choice", () => {
        expect(effectiveSeparators({})).toBe(DEFAULT_SEPARATORS);
        expect(effectiveSeparators({ expansion: { onTab: true } })).toBe(DEFAULT_SEPARATORS);
        expect(effectiveSeparators({ expansion: { separators: "" } })).toBe("");
        expect(effectiveSeparators({ expansion: { separators: 5 as unknown as string } })).toBe(DEFAULT_SEPARATORS);
    });

    it("cleans what was typed", () => {
        expect(effectiveSeparators({ expansion: { separators: ". , a -" } })).toBe(".,-");
    });

    it("keeps the prefix character a separator in prefix mode only", () => {
        const off = { separators: ".", prefixChar: ";" };
        expect(effectiveSeparators({ expansion: off })).toBe(".");
        expect(effectiveSeparators({ expansion: { ...off, requirePrefix: true } })).toBe(".;");
        expect(effectiveSeparators({ expansion: { separators: ".;", prefixChar: ";", requirePrefix: true } })).toBe(".;");
    });

    it("repeated calls give the same value and clean the text once; a change invalidates (hot path)", () => {
        const clean = vi.mocked(cleanSeparators);
        const a = { expansion: { separators: "a.,-", prefixChar: ":", requirePrefix: true } };
        clean.mockClear();
        const first = effectiveSeparators(a);
        for (let i = 0; i < 100; i++) expect(effectiveSeparators(a)).toBe(first);
        expect(first).toBe(".,-:");
        expect(clean).toHaveBeenCalledTimes(1);

        // a changed text, a changed prefix and a switched-off prefix each give the matching value, never the stale one
        expect(effectiveSeparators({ expansion: { separators: ".,", prefixChar: ":", requirePrefix: true } })).toBe(".,:");
        expect(effectiveSeparators({ expansion: { separators: ".,", prefixChar: ";", requirePrefix: true } })).toBe(".,;");
        expect(effectiveSeparators({ expansion: { separators: ".,", prefixChar: ";" } })).toBe(".,");
        expect(effectiveSeparators(a)).toBe(".,-:");
        expect(clean).toHaveBeenCalledTimes(3);
    });
});

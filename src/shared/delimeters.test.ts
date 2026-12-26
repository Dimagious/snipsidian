import { afterEach, describe, it, expect } from "vitest";
import { cleanSeparators, DEFAULT_DELIMITERS, DEFAULT_SEPARATORS, isSeparator, readSeparatorsFrom, wordDelimiters } from "./delimiters";

describe("delimiters", () => {
    it("DEFAULT_DELIMITERS contains common separators", () => {
        for (const ch of [
            " ", "\t", "\n",
            ".", ",", "!", "?", ";", ":",
            "(", ")", "[", "]", "{", "}", "\"", "'",
        ]) {
            expect(DEFAULT_DELIMITERS).toContain(ch);
        }
        expect(DEFAULT_DELIMITERS).not.toContain("-");
        expect(DEFAULT_DELIMITERS).not.toContain("/");
        expect(DEFAULT_DELIMITERS).not.toContain("\\");
        expect(DEFAULT_DELIMITERS).not.toContain("|");
    });

    it("isSeparator returns true for whitespace and punctuation (excluding - / \\ |)", () => {
        for (const ch of [
            " ", "\t", "\n",
            ".", ",", "!", "?", ";", ":",
            "(", ")", "[", "]", "{", "}", "\"", "'",
        ]) {
            expect(isSeparator(ch)).toBe(true);
        }
    });

    it("treats '-', '/', '\\\\', '|' as non-separators to support symbolic triggers", () => {
        for (const ch of ["-", "/", "\\", "|"]) {
            expect(isSeparator(ch)).toBe(false);
        }
    });

    it("isSeparator returns false for letters, digits, and underscore", () => {
        for (const ch of ["a", "Z", "я", "Ж", "é", "0", "5", "_"]) {
            expect(isSeparator(ch)).toBe(false);
        }
    });
});

describe("the characters in effect (B-258)", () => {
    afterEach(() => readSeparatorsFrom(() => DEFAULT_SEPARATORS));

    it("follows the source at use time; whitespace always ends a word", () => {
        let chars = "-\u3002";
        readSeparatorsFrom(() => chars);
        expect(wordDelimiters()).toEqual([" ", "\t", "\n", "-", "\u3002"]);
        expect([isSeparator("-"), isSeparator("\u3002"), isSeparator("."), isSeparator("\u00A0")]).toEqual([true, true, false, true]);
        chars = "";
        expect(wordDelimiters()).toEqual([" ", "\t", "\n"]);
        expect(isSeparator("-")).toBe(false);
        expect(isSeparator("")).toBe(false);
    });

    it("cleanSeparators keeps each punctuation mark or symbol once and drops the rest", () => {
        expect(cleanSeparators(". , - . \u3002 <> a \u0436 5 \u0301\t")).toBe(".,-\u3002<>");
        expect(cleanSeparators("\u{1F600}|\uD83D")).toBe("|");
        expect(cleanSeparators(DEFAULT_SEPARATORS)).toBe(DEFAULT_SEPARATORS);
    });
});

describe("cleanSeparators: characters that open code and math (B-258)", () => {
    it("drops a backtick and $ and keeps the rest", () => {
        expect(cleanSeparators("`")).toBe("");
        expect(cleanSeparators("$")).toBe("");
        expect(cleanSeparators("-`$。")).toBe("-。");
    });
});

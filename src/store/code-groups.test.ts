import { describe, it, expect } from "vitest";
import { isCodeGroup, readCodeGroups, withCodeGroup } from "./code-groups";
import { getCodeDict } from "./snippets";
import type { SnipSidianSettings } from "../types";

const stored = (codeGroups: unknown): SnipSidianSettings => ({ snippets: { "a/x": "1" }, codeGroups }) as SnipSidianSettings;

describe("store/code-groups (B-168)", () => {
    it.each([undefined, null, "a", { a: true }, 5])("reads %j as no groups", (value) => {
        expect(readCodeGroups(stored(value))).toEqual([]);
        expect(getCodeDict(stored(value))).toBeUndefined();
    });

    it("drops entries that are not a group name", () => {
        expect(readCodeGroups(stored(["a", "", 3, null, "b"]))).toEqual(["a", "b"]);
    });

    it("switches a group on once and off, in a new array", () => {
        const s = { codeGroups: ["a"] };
        expect(withCodeGroup(s, "b", true)).toEqual(["a", "b"]);
        expect(withCodeGroup(s, "a", true)).toEqual(["a"]);
        expect(withCodeGroup(s, "a", false)).toEqual([]);
        expect(withCodeGroup(s, "", true)).toEqual(["a"]);
        expect(s.codeGroups).toEqual(["a"]);
        expect(isCodeGroup(s, "a")).toBe(true);
        expect(isCodeGroup(s, "b")).toBe(false);
    });

    it("a listed group with no snippets gives an empty dictionary, not undefined (its pattern rules still count)", () => {
        expect(getCodeDict(stored(["rules-only"]))).toEqual({});
    });
});

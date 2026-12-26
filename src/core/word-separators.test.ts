import { describe, expect, it } from "vitest";
import { DEFAULT_SEPARATORS } from "../shared/delimiters";
import { describeSeparators, triggersCutBy } from "./word-separators";

describe("core/word-separators (B-258)", () => {
    it("describes the characters one by one", () => {
        expect(describeSeparators("().")).toBe("( ) .");
        expect(describeSeparators("")).toBe("none");
    });

    it("names the triggers an added character cuts, not the ones that were cut before", () => {
        const triggers = ["brb", "->", "=>", "a.b", "a>/b"];
        expect(triggersCutBy(triggers, `${DEFAULT_SEPARATORS}>`, DEFAULT_SEPARATORS)).toBe(
            "2 triggers hold one of the added characters and expand only when you select them: ->, =>",
        );
        expect(triggersCutBy(["->"], ">", "")).toBe(
            "1 trigger holds one of the added characters and expands only when you select it: ->",
        );
        expect(triggersCutBy(triggers, ",", DEFAULT_SEPARATORS)).toBe("");
    });

    it("lists five at most", () => {
        expect(triggersCutBy(["-a", "-b", "-c", "-d", "-e", "-f"], "-", "")).toMatch(/: -a, -b, -c, -d, -e, \u2026$/);
    });
});

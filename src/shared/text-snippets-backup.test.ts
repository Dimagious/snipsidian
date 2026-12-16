import { describe, it, expect } from "vitest";
import { textSnippetsBackupPath } from "./text-snippets-backup";

const DIR = ".cfg/plugins/text-snippets-obsidian";

describe("shared/text-snippets-backup", () => {
    it("builds attempt 1 without a number and later attempts with one", () => {
        expect(textSnippetsBackupPath(DIR, 1)).toBe(`${DIR}/text-snippets-backup.json`);
        expect(textSnippetsBackupPath(DIR, 3)).toBe(`${DIR}/text-snippets-backup-3.json`);
    });
});

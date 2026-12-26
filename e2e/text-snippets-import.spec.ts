import { test, expect, readSnippets } from "./fixtures";
import type { AppWithInternals } from "obsidian-plugin-dev-kit/e2e";

/**
 * E2E (NOT run by the maker: needs a real Obsidian window): the Text Snippets
 * import keeps non-Latin, symbol and emoji triggers. A data.json with them is
 * placed where the other plugin keeps it, the Packages page imports it, and
 * typing each trigger plus a space in a note expands it.
 */

/** What the spec reads of the app beyond the kit's `AppWithInternals`. */
type AppWithVault = AppWithInternals & {
    vault: { configDir: string; adapter: { exists(p: string): Promise<boolean>; mkdir(p: string): Promise<void>; write(p: string, data: string): Promise<void> } };
};

/** Trigger and replacement of each record that must import and expand. */
const RECORDS: ReadonlyArray<readonly [string, string]> = [
    ["прив", "Привет!"],
    ["@me", "Dmitriy"],
    ["#t", "todo"],
    ["50%", "half"],
    ["\u{1F600}", "smile"],
    ["\u2764\uFE0F", "love"],
];

test.describe("Text Snippets import: Unicode, symbol and emoji triggers", () => {
    test("`прив`, `@me`, `#t`, `50%` and emoji are imported and expand as you type", async ({ win, obsidian }) => {
        await obsidian.evaluate(async (app: AppWithVault, data: string) => {
            const dir = `${app.vault.configDir}/plugins/text-snippets-obsidian`;
            if (!(await app.vault.adapter.exists(dir))) await app.vault.adapter.mkdir(dir);
            await app.vault.adapter.write(`${dir}/data.json`, data);
        }, JSON.stringify({ snippets_file: `${RECORDS.map(([t, r]) => `${t} : ${r}`).join("\n")}\n# : heading\nbest regards : Best,`, wordDelimiters: ".," }));

        await obsidian.openSettings("snipsidian");
        await win.locator(".setting-item.mod-navigable", { hasText: "Packages" }).first().click();
        await win.getByRole("button", { name: "Import snippets from the Text Snippets plugin" }).click();

        const preview = win.locator(".modal", { hasText: "Import from Text Snippets" }).last();
        await expect(preview).toBeVisible();
        // Only the lone `#` is named as skipped.
        await expect(preview).toContainText("1 skipped");
        await expect(preview).toContainText("1 trigger has spaces or separators");
        // B-258: the changed delimiters are offered, not taken.
        await expect(preview).toContainText("Use its word separators");
        await preview.getByRole("button", { name: "Apply" }).click();

        await expect.poll(async () => (await readSnippets(obsidian))["text-snippets/прив"]).toBe("Привет!");

        await obsidian.closeSettings();
        for (const [trigger, replacement] of RECORDS) {
            await obsidian.editor().clear();
            await obsidian.editor().type(`${trigger} `);
            expect(await obsidian.editor().text(), trigger).toBe(`${replacement} `);
        }
    });
});

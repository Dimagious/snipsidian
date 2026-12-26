import { test, expect, ui, seedSnippets, type SnipsyApp } from "./fixtures";
import type { ObsidianHelpers } from "obsidian-plugin-dev-kit/e2e";

/**
 * E2E (B-168, NOT run by the maker: needs a real Obsidian window): a group that
 * opted in expands in fenced code, inline code and math; every other group
 * stays quiet there, and nothing changes until a group opts in.
 *
 * Contract pinned here:
 *   - the code button on the group's header stores the choice in `codeGroups`
 *   - typing a trigger and a space in a fence expands only the group that opted in
 *   - the first word of inline code and math expands (auto-paired closer included)
 */

const PLUGIN_ID = "snipsidian";

async function readCodeGroups(obsidian: ObsidianHelpers): Promise<string[]> {
    return obsidian.evaluate(
        (app: SnipsyApp, id: string) => app.plugins.plugins[id]?.settings?.codeGroups ?? [],
        PLUGIN_ID,
    );
}

async function setCodeGroups(obsidian: ObsidianHelpers, codeGroups: string[]): Promise<void> {
    await obsidian.evaluate(
        async (app: SnipsyApp, arg: { id: string; codeGroups: string[] }) => {
            const plugin = app.plugins.plugins[arg.id];
            if (!plugin?.settings || !plugin.saveSettings) throw new Error(`${arg.id} plugin is not loaded`);
            plugin.settings.codeGroups = arg.codeGroups;
            await plugin.saveSettings();
        },
        { id: PLUGIN_ID, codeGroups },
    );
}

test.describe("[B-168] a group that expands in code and math", () => {
    test.beforeEach(async ({ obsidian }) => {
        await obsidian.editor().clear();
        await seedSnippets(obsidian, { "latex/al": "ALPHA", "prose/brb": "be right back" });
    });

    test("off by default: nothing expands in a fence", async ({ obsidian }) => {
        await obsidian.editor().type("```\nal brb ");
        expect(await obsidian.editor().text()).toContain("al brb ");
    });

    test("in a fence only the group that opted in expands", async ({ obsidian }) => {
        await setCodeGroups(obsidian, ["latex"]);
        await obsidian.editor().type("```\nal brb ");
        await expect.poll(() => obsidian.editor().text()).toContain("ALPHA brb ");
    });

    test("the first word of inline code and of math expands", async ({ obsidian }) => {
        await setCodeGroups(obsidian, ["latex"]);
        await obsidian.editor().type("`al ");
        await expect.poll(() => obsidian.editor().text()).toContain("`ALPHA ");
        await obsidian.editor().clear();
        await obsidian.editor().type("$al ");
        await expect.poll(() => obsidian.editor().text()).toContain("$ALPHA ");
    });

    test("the code button on the group header stores the choice", async ({ win, obsidian }) => {
        await obsidian.openSettings(PLUGIN_ID);
        await ui.openSnippetsPage(win);
        const button = win.getByRole("button", { name: "Expand Latex snippets in code and math" });
        await win.locator(".group-header", { hasText: "Latex" }).hover();
        await button.click();
        await expect.poll(() => readCodeGroups(obsidian)).toEqual(["latex"]);
        await expect(win.locator(".group-code-flair")).toHaveText("In code");
    });
});

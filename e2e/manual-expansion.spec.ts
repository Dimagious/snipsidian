import { test, expect, seedSnippets, type SnipsyApp } from "./fixtures";
import type { ObsidianHelpers } from "obsidian-plugin-dev-kit/e2e";

/**
 * E2E (B-255, NOT run by the maker: needs a real Obsidian window): manual
 * expansion. "Expand on Tab" makes Tab expand the trigger before the caret;
 * "Expand while typing" off means typing a separator never expands.
 *
 * Contract pinned here:
 *   - Tab with no trigger before the caret still indents a list item
 *   - Tab right after a trigger expands it, no separator needed
 *   - inside a field session Tab is the session's (next field), never a new expansion
 *   - with typing off, a trigger followed by a space stays text
 */

const PLUGIN_ID = "snipsidian";

async function setExpansion(obsidian: ObsidianHelpers, expansion: { onType: boolean; onTab: boolean }): Promise<void> {
    await obsidian.evaluate(
        async (app: SnipsyApp, arg: { id: string; expansion: { onType: boolean; onTab: boolean } }) => {
            const plugin = app.plugins.plugins[arg.id];
            if (!plugin?.settings || !plugin.saveSettings) throw new Error(`${arg.id} plugin is not loaded`);
            plugin.settings.expansion = { ...plugin.settings.expansion, ...arg.expansion };
            await plugin.saveSettings();
        },
        { id: PLUGIN_ID, expansion },
    );
}

test.describe("[B-255] manual expansion", () => {
    test.beforeEach(async ({ obsidian }) => {
        await obsidian.editor().clear();
        await seedSnippets(obsidian, { brb: "be right back", lnk: "[$1]($2)" });
        await setExpansion(obsidian, { onType: false, onTab: true });
    });

    test("Tab indents a list item when no trigger sits before the caret", async ({ win, obsidian }) => {
        await obsidian.editor().type("- first\n");
        await obsidian.editor().type("second");
        await win.keyboard.press("Tab");
        expect(await obsidian.editor().text()).toMatch(/^- first\n\s+- second$/);
    });

    test("Tab expands the trigger before the caret, without a separator", async ({ win, obsidian }) => {
        await obsidian.editor().type("say brb");
        await win.keyboard.press("Tab");
        await expect.poll(() => obsidian.editor().text()).toBe("say be right back");
    });

    test("inside a field session Tab jumps to the next field instead of expanding", async ({ win, obsidian }) => {
        await obsidian.editor().type("lnk");
        await win.keyboard.press("Tab");
        await expect.poll(() => obsidian.editor().text()).toBe("[]()");
        await obsidian.editor().type("text");
        await win.keyboard.press("Tab");
        await obsidian.editor().type("url");
        expect(await obsidian.editor().text()).toBe("[text](url)");
    });

    // B-257: a trigger with spaces or separators has no other way to expand than a selection.
    test("Tab and the command replace a selected trigger with spaces, typing never does", async ({ win, obsidian }) => {
        await seedSnippets(obsidian, { "best regards": "Best,", "e.g.": "for example" });
        await setExpansion(obsidian, { onType: true, onTab: true });

        await obsidian.editor().type("best regards ");
        expect(await obsidian.editor().text()).toBe("best regards ");

        await obsidian.editor().clear();
        await obsidian.editor().type("best regards");
        await win.keyboard.press("Shift+Home");
        await win.keyboard.press("Tab");
        await expect.poll(() => obsidian.editor().text()).toBe("Best,");

        await obsidian.editor().clear();
        await obsidian.editor().type("e.g.");
        await win.keyboard.press("Shift+Home");
        await obsidian.runCommand("snipsidian:expand-trigger");
        await expect.poll(() => obsidian.editor().text()).toBe("for example");
    });

    test("with Expand while typing off, a trigger and a space stay text", async ({ obsidian }) => {
        await obsidian.editor().type("brb ");
        // An expansion is async (it runs after the editor update). Typing more
        // text with a second separator queues behind that cycle, so a pending
        // expansion of the first one would have landed before this is read.
        await obsidian.editor().type("more ");
        expect(await obsidian.editor().text()).toBe("brb more ");

        // Control: the same keystrokes DO expand once typing is on, so the
        // check above was not passing because the snippet never fires here.
        await obsidian.editor().clear();
        await setExpansion(obsidian, { onType: true, onTab: true });
        await obsidian.editor().type("brb ");
        await expect.poll(() => obsidian.editor().text()).toBe("be right back ");
    });
});

// B-258: the characters that end a word are a setting; it applies without a reload.
test.describe("[B-258] word separators", () => {
    test("an added character expands a trigger, a removed one does not and can be part of it", async ({ win, obsidian }) => {
        await seedSnippets(obsidian, { brb: "be right back", "e.g.": "for example" });
        await setExpansion(obsidian, { onType: true, onTab: false });

        await obsidian.openSettings("snipsidian");
        const field = win.locator(".setting-item", { hasText: "Word separators" }).locator("input[type=text]");
        await field.fill(",-");
        await obsidian.closeSettings();

        for (const [typed, expected] of [["brb-", "be right back-"], ["brb.", "brb."], ["e.g. ", "for example "]] as const) {
            await obsidian.editor().clear();
            await obsidian.editor().type(typed);
            await expect.poll(() => obsidian.editor().text(), typed).toBe(expected);
        }
    });
});

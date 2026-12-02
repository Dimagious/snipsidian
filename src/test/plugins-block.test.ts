import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import * as path from "node:path";

// scripts/plugins-block.cjs and the "More from the author" part of
// scripts/site-check.cjs are plain Node CommonJS, like the rest of the site
// scripts: loaded with `require`, tested on fixtures with no network.
const require = createRequire(import.meta.url);

interface Plugin {
    id: string;
    name: string;
    url: string;
    tagline: string;
    color: { light: string; dark: string };
    mark: string;
}

interface Blocks {
    sidebar: string;
    row: string;
}

interface PluginsBlockModule {
    SELF_ID: string;
    MAX_PLUGINS: number;
    validateMark: (mark: string) => string | null;
    parsePlugins: (data: unknown, source: string, selfId?: string) => Plugin[];
    renderBlocks: (plugins: Plugin[]) => Blocks;
    loadPlugins: (root: string, env?: Record<string, string | undefined>) => Promise<Plugin[]>;
}

interface SiteCheckModule {
    SITE_URL: string;
    checkMoreBlocks: (html: string, plugins: Plugin[], selfUrl?: string) => string[];
    fillMore: (html: string, blocks?: Blocks, pagePath?: string) => string;
}

const { SELF_ID, MAX_PLUGINS, validateMark, parsePlugins, renderBlocks, loadPlugins } = require("../../scripts/plugins-block.cjs") as PluginsBlockModule;
const { SITE_URL, checkMoreBlocks, fillMore } = require("../../scripts/site-check.cjs") as SiteCheckModule;

const MARK = '<rect x="2" y="2" width="28" height="28" rx="7" fill="currentColor"/>';

function entry(id: string, over: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        id,
        name: id.toUpperCase(),
        url: `https://example.github.io/${id}/`,
        tagline: `Tagline of ${id}`,
        color: { light: "#112233", dark: "#aabbcc" },
        mark: MARK,
        ...over,
    };
}

const file = (...plugins: unknown[]): { plugins: unknown[] } => ({ plugins });
const SELF = entry("snipsidian", { url: SITE_URL });

describe("plugins-block — parsePlugins", () => {
    it("is built for this site: it leaves snipsidian out", () => {
        expect(SELF_ID).toBe("snipsidian");
    });

    it("returns the other plugins in file order and leaves this one out", () => {
        const out = parsePlugins(file(entry("a"), SELF, entry("b")), "test");
        expect(out.map((p) => p.id)).toEqual(["a", "b"]);
        expect(out[0]).toEqual({ id: "a", name: "A", url: "https://example.github.io/a/", tagline: "Tagline of a", color: { light: "#112233", dark: "#aabbcc" }, mark: MARK });
    });

    it.each([
        ["not an object", null, /"plugins" array/],
        ["no plugins array", {}, /"plugins" array/],
        ["empty list", file(), /1 to 24 plugins, found 0/],
        ["an entry that is not an object", file(SELF, null), /plugins\[1\] is not an object/],
        ["a missing name", file(SELF, entry("a", { name: "" })), /plugins\[1\]\.name must be a non-empty string/],
        ["a non-string tagline", file(SELF, entry("a", { tagline: 5 })), /tagline must be a non-empty string/],
        ["an http url", file(SELF, entry("a", { url: "http://x.y/" })), /must be an https URL/],
        ["a url with a quote", file(SELF, entry("a", { url: 'https://x.y/"' })), /must be an https URL/],
        ["a bad light colour", file(SELF, entry("a", { color: { light: "red", dark: "#aabbcc" } })), /color must be/],
        ["a missing colour", file(SELF, entry("a", { color: null })), /color must be/],
        ["a refused mark", file(SELF, entry("a", { mark: "<script/>" })), /mark is refused/],
        ["a duplicate id", file(SELF, entry("a"), entry("a")), /"a" appears twice/],
        ["no entry for this plugin", file(entry("a")), /no entry for "snipsidian"/],
    ])("fails on %s, naming the source", (_name, data, message) => {
        expect(() => parsePlugins(data, "SRC")).toThrow(message);
        expect(() => parsePlugins(data, "SRC")).toThrow(/SRC/);
    });

    it("accepts MAX_PLUGINS entries and refuses one more", () => {
        const many = (n: number): { plugins: unknown[] } => file(SELF, ...Array.from({ length: n - 1 }, (_, i) => entry(`p${i}`)));
        expect(parsePlugins(many(MAX_PLUGINS), "t")).toHaveLength(MAX_PLUGINS - 1);
        expect(() => parsePlugins(many(MAX_PLUGINS + 1), "t")).toThrow(/found 25/);
    });
});

describe("plugins-block — validateMark", () => {
    it.each([
        ["an svg element with an event handler", "<svg/onload=alert(1)>"],
        ["a closing svg followed by an img", "<rect/></svg><img/src=x/onerror=alert(1)>"],
        ["an anchor with an entity-encoded href", '<a href="java&#115;cript:x">'],
        ["a set element", '<set attributeName="href" to="x">'],
        ["an image with an href", '<image href="https://tracker">'],
        ["text between tags", "<rect/>hello<rect/>"],
        ["an href on an allowed element", '<path href="x" d="M0 0"/>'],
        ["an onload attribute on an allowed element", '<rect onload="x"/>'],
        ["an ampersand in a value", '<rect fill="a&amp;b"/>'],
        ["a single-quoted value", "<rect fill='red'/>"],
        ["an unclosed g", '<g transform="rotate(8)"><rect/>'],
        ["a stray closing g", "<rect/></g>"],
        ["a rect that is not self-closing", "<rect></rect>"],
        ["a style element", "<style>*{}</style>"],
        ["an external url in a paint value", '<rect fill="url(https://tracker/x)"/>'],
        ["a url with a path", '<rect fill="url(#a/b)"/>'],
        ["a comment", "<!-- x --><rect/>"],
    ])("refuses %s", (_name, mark) => {
        expect(validateMark(mark)).toEqual(expect.any(String));
    });

    it("refuses a mark over the length cap", () => {
        expect(validateMark(MARK.repeat(100))).toMatch(/longer than/);
    });

    it("accepts a reference to an id, nested g elements and whitespace", () => {
        expect(validateMark('<rect fill="url(#g1)"/>')).toBeNull();
        expect(validateMark(`\n  ${MARK}\n  <g transform="rotate(8 18 14.5)"><g><path d="M1 1h2" fill="none" stroke-width="2"/></g></g>`)).toBeNull();
    });
});

describe("plugins-block — loadPlugins", () => {
    it("fails with the source named when the file cannot be read", async () => {
        await expect(loadPlugins("/nonexistent-root", { PLUGINS_JSON: "no-such-plugins.json" })).rejects.toThrow(/could not read no-such-plugins\.json.*PLUGINS_JSON/);
    });
});

describe("plugins-block — the author blocks on a page", () => {
    const plugins = parsePlugins(file(entry("a"), SELF, entry("b", { name: "B & C", tagline: "<x>" })), "t");
    const blocks = renderBlocks(plugins);
    const page = `<aside>${blocks.sidebar}<div class="explorer-foot"></div></aside>`;

    it("renders the sidebar block with escaped text and both colours", () => {
        expect(blocks.sidebar).toContain("<b>B &amp; C</b><small>&lt;x&gt;</small>");
        expect(blocks.sidebar).toContain('style="--c-light:#112233;--c-dark:#aabbcc"');
        expect(blocks.sidebar).not.toContain(SITE_URL);
    });

    it("finds nothing wrong with a page that carries them", () => {
        expect(checkMoreBlocks(page, plugins)).toEqual([]);
    });

    it("reports a plugin that is missing from the block", () => {
        const problems = checkMoreBlocks(page, [...plugins, parsePlugins(file(SELF, entry("c")), "t")[0] as Plugin]);
        expect(problems).toEqual(expect.arrayContaining([expect.stringContaining("sidebar: 2 plugins")]));
    });

    it("reports a changed colour", () => {
        const problems = checkMoreBlocks(page.replaceAll("#aabbcc", "#000000"), plugins);
        expect(problems).toEqual(expect.arrayContaining(["sidebar: A (a) is missing its colours", "sidebar: B & C (b) is missing its colours"]));
    });

    it("reports a changed tagline", () => {
        const problems = checkMoreBlocks(page.replaceAll("Tagline of a", "Old tagline"), plugins);
        expect(problems).toEqual(expect.arrayContaining(["sidebar: A (a) is missing its tagline"]));
    });

    it("reports a block that appears twice", () => {
        const twiceSidebar = `<aside>${blocks.sidebar}${blocks.sidebar}<div class="explorer-foot"></div></aside>`;
        expect(checkMoreBlocks(twiceSidebar, plugins)).toContain("the sidebar block appears 2 times, expected once");
    });

    it("reports a page without the blocks", () => {
        expect(checkMoreBlocks("<aside></aside>", plugins)).toEqual(['no "MORE FROM THE AUTHOR" block in the sidebar']);
    });

    it("reports this plugin's own site among the entries", () => {
        const own = `<a class="sibling more-item" href="${SITE_URL}"></a>`;
        const withSelf = page.replace(blocks.sidebar, blocks.sidebar + "\n" + own);
        expect(checkMoreBlocks(withSelf, plugins)).toContain("sidebar: lists this plugin's own site");
    });
});

describe("plugins-block — fillMore placeholders", () => {
    const blocks = { sidebar: "SIDE", row: "ROW" };

    it("throws, naming the page, when the page asks for the sidebar block and none is given", () => {
        expect(() => fillMore("{{more:sidebar}}", undefined, "index.html")).toThrow(/index\.html: has a \{\{more:sidebar\}\} placeholder/);
    });

    it("fills the sidebar placeholder and leaves a row placeholder for runChecks to report", () => {
        expect(fillMore("<aside>{{more:sidebar}}</aside>{{more:row}}", blocks)).toBe("<aside>SIDE</aside>{{more:row}}");
    });

    it("treats a dollar sign in a block as text", () => {
        expect(fillMore("{{more:sidebar}}", { sidebar: "$& $1", row: "" })).toBe("$& $1");
    });

    it("leaves a page without placeholders alone", () => {
        expect(fillMore("<p>x</p>")).toBe("<p>x</p>");
    });
});

describe("plugins-block — the shared fixture", () => {
    it("loads from PLUGINS_JSON without the network and leaves Snipsy out", async () => {
        const plugins = await loadPlugins(path.resolve(import.meta.dirname, "../.."), { PLUGINS_JSON: "scripts/fixtures/plugins.json" });
        expect(plugins.map((p) => p.id)).toEqual(["dashsidian", "garmidian", "flashidian"]);
    });
});

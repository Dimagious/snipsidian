import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);

interface Plugin {
    id: string;
    name: string;
    url: string;
    tagline: string;
    color: { light: string; dark: string };
    mark: string;
}

const { assemble } = require("../../scripts/assemble-site.cjs") as { assemble: (root: string, plugins: Plugin[]) => string };

const plugins: Plugin[] = [
    { id: "a", name: "Alpha", url: "https://example.github.io/a/", tagline: "First", color: { light: "#112233", dark: "#aabbcc" }, mark: '<rect width="32" height="32"/>' },
];

describe("assemble-site — assemble", () => {
    let root = "";
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    function setup(index: string): void {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "snipsy-assemble-"));
        fs.mkdirSync(path.join(root, "site"));
        fs.writeFileSync(path.join(root, "manifest.json"), JSON.stringify({ version: "9.8.7", minAppVersion: "1.5.0" }));
        fs.writeFileSync(path.join(root, "site", "index.html"), index);
    }

    it("fills the author block and the version placeholders", () => {
        setup("<aside>{{more:sidebar}}</aside><p>{{version}}, Obsidian {{minAppVersion}}</p>");
        const html = fs.readFileSync(path.join(assemble(root, plugins), "index.html"), "utf8");
        expect(html).not.toContain("{{");
        expect(html).toContain("<p>9.8.7, Obsidian 1.5.0</p>");
        expect(html.match(/<b>Alpha<\/b>/g)).toHaveLength(1);
        expect(html).toContain("MORE FROM THE AUTHOR");
    });

    it("fails when the page has the sidebar placeholder and no plugins were given", () => {
        setup("{{more:sidebar}}");
        expect(() => assemble(root, undefined as unknown as Plugin[])).toThrow();
    });
});

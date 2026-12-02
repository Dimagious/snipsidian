#!/usr/bin/env node
/**
 * Assembles the deployable `_site/` directory: a straight copy of `site/`.
 * Unlike Dashy, Snipsy's screenshots already live under `site/img/` as
 * checked-in files, so there is no `docs/screens/` merge step here.
 *
 * Also puts the "More from the author" block in place of `{{more:sidebar}}`
 * (sidebar only, there is no bottom row). It comes from the author's plugins.json
 * (`scripts/plugins-block.cjs`), read at build time; a failed read stops the build.
 *
 * Also fills in `{{version}}` and `{{minAppVersion}}` from `manifest.json`.
 * `site/index.html` never hand-writes a version: the Pages workflow deploys
 * from a release tag (see `.github/workflows/pages.yml`), so `manifest.json`
 * at that commit is already the version that just shipped.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { fillMore } = require("./site-check.cjs");
const { loadPlugins, renderBlocks } = require("./plugins-block.cjs");

function copyDir(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const from = path.join(src, entry.name);
        const to = path.join(dest, entry.name);
        if (entry.isDirectory()) copyDir(from, to);
        else fs.copyFileSync(from, to);
    }
}

/** Replaces `{{version}}` and `{{minAppVersion}}` with the values from `manifest` (`{version, minAppVersion}`). */
function substitutePlaceholders(html, manifest) {
    return html.replaceAll("{{version}}", manifest.version).replaceAll("{{minAppVersion}}", manifest.minAppVersion);
}

function assemble(root, plugins) {
    const siteDir = path.join(root, "site");
    const outDir = path.join(root, "_site");
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

    fs.rmSync(outDir, { recursive: true, force: true });
    copyDir(siteDir, outDir);

    const indexPath = path.join(outDir, "index.html");
    const filled = fillMore(fs.readFileSync(indexPath, "utf8"), renderBlocks(plugins), "index.html");
    fs.writeFileSync(indexPath, substitutePlaceholders(filled, manifest));

    return outDir;
}

if (require.main === module) {
    const root = path.resolve(__dirname, "..");
    loadPlugins(root).then(
        (plugins) => {
            const out = assemble(root, plugins);
            console.log(`[assemble-site] wrote ${out}`);
        },
        (err) => {
            console.error(`[assemble-site] ${err.message}`);
            process.exit(1);
        }
    );
}

module.exports = { assemble, substitutePlaceholders };

#!/usr/bin/env node
/**
 * The "More from the author" block, built from the author's plugins.json.
 *
 * `https://dimagious.github.io/plugins.json` lists every plugin of the author
 * (id, name, url, tagline, a colour per theme, the mark as the inside of a
 * 32x32 SVG). Each plugin's site inlines the others from it at build time and
 * leaves itself out. Nothing is fetched in the browser.
 *
 * This file holds the pure part, shared by `assemble-site.cjs` and
 * `site-check.cjs` the way `fillShell` is: `parsePlugins` (validate), the two
 * renderers, and `loadPlugins` (the one function that touches the network or
 * the disk). A failed fetch or a malformed file throws with the source named;
 * there is no fallback list, so a broken block never deploys silently.
 *
 * `PLUGINS_JSON=<path or url>` replaces the live file for offline runs.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const PLUGINS_URL = "https://dimagious.github.io/plugins.json";
const SELF_ID = "snipsidian";
const FETCH_TIMEOUT_MS = 15000;
// A sane ceiling: the file is the author's own, but a page must never grow from a runaway list.
const MAX_PLUGINS = 24;

const HEX = /^#[0-9a-fA-F]{6}$/;
// A mark is markup that lands in every page, so it is held to an allowlist, not a blocklist: see `validateMark`.
const MARK_ELEMENTS = new Set(["rect", "path", "polyline", "polygon", "circle", "ellipse", "line", "g"]);
const MARK_ATTRIBUTES = new Set([
    "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "d", "points", "transform",
    "fill", "fill-opacity", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "opacity",
]);
const MARK_MAX_LENGTH = 4000;
// One tag: `<name attr="value" ...>`, `<name .../>` or `</name>`. Values are double-quoted and carry no `<`, `>` or `&`.
const MARK_TAG = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z][a-zA-Z0-9-]*="[^"<>&]*")*)\s*(\/?)>/;
const MARK_ATTRIBUTE = /\s+([a-zA-Z][a-zA-Z0-9-]*)="/g;

function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Checks a mark, the inside of the 32x32 SVG, and returns the reason it is
 * refused or null. Guaranteed when it returns null: the mark is a sequence of
 * `rect`, `path`, `polyline`, `polygon`, `circle`, `ellipse` and `line` tags
 * (self-closing) and `g` tags (nested, properly closed), whitespace between
 * them and nothing else; every attribute is on the allowlist above, with a
 * double-quoted value free of `<`, `>` and `&`, and a value that uses `url(` is exactly `url(#id)`. So no script, event handler,
 * link, `href`, entity, text node or closing `</svg>` can come through. It does
 * not check that the shapes draw anything sensible.
 */
function validateMark(mark) {
    if (mark.length > MARK_MAX_LENGTH) return `longer than ${MARK_MAX_LENGTH} characters`;
    let rest = mark;
    let depth = 0;
    for (;;) {
        rest = rest.replace(/^\s+/, "");
        if (rest === "") break;
        const m = MARK_TAG.exec(rest);
        if (!m) return `unexpected markup near "${rest.slice(0, 24)}"`;
        const [whole, closing, name, attrs, selfClosing] = m;
        if (!MARK_ELEMENTS.has(name)) return `element <${name}> is not allowed`;
        if (closing) {
            if (name !== "g" || attrs !== "" || selfClosing) return `closing tag </${name}> is not allowed here`;
            if (depth === 0) return "closing </g> without an opening one";
            depth -= 1;
        } else {
            for (const a of attrs.matchAll(MARK_ATTRIBUTE)) {
                if (!MARK_ATTRIBUTES.has(a[1])) return `attribute ${a[1]} is not allowed`;
            }
            for (const v of attrs.matchAll(/="([^"]*)"/g)) {
                if (/url\s*\(/i.test(v[1]) && !/^url\(#[A-Za-z][\w-]*\)$/.test(v[1])) return `value "${v[1]}" is not allowed: url() may only name an id as url(#id)`;
            }
            if (name === "g" && !selfClosing) depth += 1;
            else if (name !== "g" && !selfClosing) return `<${name}> must be self-closing`;
        }
        rest = rest.slice(whole.length);
    }
    return depth === 0 ? null : "a <g> is not closed";
}

/**
 * Validates the parsed JSON and returns the plugins other than `selfId`, in
 * file order. `source` names the file or URL in every error.
 */
function parsePlugins(data, source, selfId = SELF_ID) {
    const fail = (why) => {
        throw new Error(`plugins.json (${source}): ${why}`);
    };
    if (data === null || typeof data !== "object" || !Array.isArray(data.plugins)) fail('expected an object with a "plugins" array');
    if (data.plugins.length === 0 || data.plugins.length > MAX_PLUGINS) fail(`expected 1 to ${MAX_PLUGINS} plugins, found ${data.plugins.length}`);
    const seen = new Set();
    const out = [];
    data.plugins.forEach((p, i) => {
        const at = `plugins[${i}]`;
        if (p === null || typeof p !== "object") fail(`${at} is not an object`);
        for (const key of ["id", "name", "url", "tagline", "mark"]) {
            if (typeof p[key] !== "string" || p[key].trim() === "") fail(`${at}.${key} must be a non-empty string`);
        }
        if (seen.has(p.id)) fail(`${at}.id "${p.id}" appears twice`);
        seen.add(p.id);
        if (!/^https:\/\/[^\s"<>]+$/.test(p.url)) fail(`${at}.url must be an https URL, got "${p.url}"`);
        if (p.color === null || typeof p.color !== "object" || !HEX.test(p.color.light) || !HEX.test(p.color.dark)) {
            fail(`${at}.color must be {light, dark} as #rrggbb`);
        }
        const markProblem = validateMark(p.mark);
        if (markProblem) fail(`${at}.mark is refused: ${markProblem}`);
        if (p.id !== selfId) out.push({ id: p.id, name: p.name, url: p.url, tagline: p.tagline, color: { light: p.color.light, dark: p.color.dark }, mark: p.mark });
    });
    if (!seen.has(selfId)) fail(`has no entry for "${selfId}" (this site's own plugin); the list is incomplete`);
    return out;
}

function itemStyle(p) {
    return `--c-light:${p.color.light};--c-dark:${p.color.dark}`;
}

function markSvg(p) {
    return `<svg class="more-mark" viewBox="0 0 32 32" aria-hidden="true">${p.mark}</svg>`;
}

/** The explorer sidebar block: a label and one `a.sibling` per plugin. */
function renderSidebarBlock(plugins) {
    const items = plugins
        .map(
            (p) =>
                `    <a class="sibling more-item" href="${esc(p.url)}" style="${itemStyle(p)}">\n` +
                `      ${markSvg(p)}\n` +
                `      <span><b>${esc(p.name)}</b><small>${esc(p.tagline)}</small></span>\n` +
                `      <svg class="go" aria-hidden="true"><use href="#i-ext"/></svg>\n` +
                `    </a>`
        )
        .join("\n");
    return `<div class="tree-label" style="margin-top:14px">MORE FROM THE AUTHOR</div>\n${items}`;
}

/** The row at the bottom of every page, for the phone, where the sidebar is a drawer. */
function renderRowBlock(plugins) {
    const items = plugins
        .map(
            (p) =>
                `      <li><a class="sibling more-item" href="${esc(p.url)}" style="${itemStyle(p)}">\n` +
                `        ${markSvg(p)}\n` +
                `        <span><b>${esc(p.name)}</b><small>${esc(p.tagline)}</small></span>\n` +
                `        <svg class="go" aria-hidden="true"><use href="#i-ext"/></svg>\n` +
                `      </a></li>`
        )
        .join("\n");
    return `<section class="more-row" aria-labelledby="moreTitle">\n    <h2 id="moreTitle">More from the author</h2>\n    <ul>\n${items}\n    </ul>\n  </section>`;
}

/** Both blocks, keyed by the placeholders the shell uses. */
function renderBlocks(plugins) {
    return { sidebar: renderSidebarBlock(plugins), row: renderRowBlock(plugins) };
}

/** Reads the file from a URL or a local path, parses and validates it. Throws with the source named. */
async function loadPlugins(root, env = process.env) {
    const override = env.PLUGINS_JSON;
    const source = override ? override : PLUGINS_URL;
    let text;
    try {
        if (/^https?:\/\//i.test(source)) {
            const res = await fetch(source, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            text = await res.text();
        } else {
            text = fs.readFileSync(path.resolve(root, source), "utf8");
        }
    } catch (err) {
        throw new Error(`could not read ${source}: ${err instanceof Error ? err.message : String(err)}. Set PLUGINS_JSON=<path or url> to build from another copy.`);
    }
    let data;
    try {
        data = JSON.parse(text);
    } catch (err) {
        throw new Error(`plugins.json (${source}) is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
    return parsePlugins(data, source);
}

module.exports = { PLUGINS_URL, SELF_ID, MAX_PLUGINS, esc, validateMark, parsePlugins, renderSidebarBlock, renderRowBlock, renderBlocks, loadPlugins };

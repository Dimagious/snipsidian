# Snipsy

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Dimagious/snipsidian/HEAD/docs/banner-dark.svg">
  <img alt="Snipsy: type a trigger and a space, get the text. Typing note and a space turns into a Note callout (snipsidian)"
       src="docs/banner-light.svg">
</picture>

[![Downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24.snipsidian.downloads&label=downloads&color=0f9d7a)](https://community.obsidian.md/plugins/snipsidian)
[![Latest release](https://img.shields.io/github/v/release/Dimagious/snipsidian?color=0f9d7a)](https://github.com/Dimagious/snipsidian/releases)
[![Stars](https://img.shields.io/github/stars/Dimagious/snipsidian?color=0f9d7a)](https://github.com/Dimagious/snipsidian/stargazers)

Type `todo` and a space, get a task. Snipsy turns short triggers into text as you write in
Obsidian, and a regex pattern you add can turn `1/2` and a space into ½. **No scripting, and no templates to
learn.**

<img alt="Typing h2, todo, today and note, each followed by a space, turns them into a heading, a task, today's date and a callout" src="docs/screens/hero.gif" width="100%">

**Install:** Settings → **Community plugins** → **Browse** → search for **Snipsy**. Then open a
note, type `todo` and a space.

[Website](https://dimagious.github.io/snipsidian/) · [Full reference](https://github.com/Dimagious/snipsidian/blob/HEAD/docs/reference.md) · [2-minute video](https://www.youtube.com/watch?v=O1bAmuBuQ1Q)

## Why Snipsy

- **It knows Markdown.** Triggers stay as you typed them in code blocks, inline code, math and
  frontmatter. A group of LaTeX or code snippets can opt in to code and math.
- **Only your typing fires it.** Paste, undo, another plugin's edit and IME composition expand
  nothing.
- **It works on your phone.** Same snippets, same picker.
- **Regex patterns are checked before they run.** A pattern that could backtrack without limit is
  refused when you write it, and a rule that turns out slow is switched off.

<img alt="Typing todo and a space expands into a task in the note, and stays as plain todo inside a code block" src="docs/screens/markdown-aware.gif" width="100%">

## What you can do

**Find a snippet when you forget its trigger.** Run **Snipsy: Insert snippet…** to search
triggers and replacements, preview the result and insert it. You can give it a hotkey.

<img alt="The Insert snippet window: typing meet narrows the list and previews a meeting template, and Enter inserts it into the note" src="docs/screens/picker.gif" width="100%">

**Add your own.** Select text, run **Snipsy: Add snippet from selection** and type a trigger.
Symbols and emoji work too, so `->` can become `→` and `@me` your name. A trigger with spaces, such as
`best regards`, expands when you select it and press a key.

**Install a pack.** Thirteen packs, one click each: Meetings, Daily Journal, Code Review, Symbols &
Math and more. Each pack gets its own group, so you can mute it or delete it whole.

<p>
  <img alt="A signature is selected and Add snippet from selection opens with it filled in. After saving the trigger sig, typing sig and a space on a new line expands into the signature" src="docs/screens/add-from-selection.gif" width="49%">
  <img alt="Install on the Meetings pack opens a preview of 8 new snippets. After Apply, typing mtg and a space expands into a meeting template with the cursor on Attendees" src="docs/screens/install-pack.gif" width="49%">
</p>

**Take an expansion back.** Undo removes it in one step. Turn on **Highlight expansions** and
Backspace restores the trigger too (not for a snippet with fields: the caret moves into the first
field, so there is no highlight and Backspace is a normal Backspace).

**Stop accidental expansions.** Mute a group, or turn on prefix mode so only `:todo` expands and
`todo` stays a word.

<p>
  <img alt="With Highlight expansions on, typing brb and a space expands into be right back with a dotted underline, and Backspace restores brb" src="docs/screens/take-back.gif" width="49%">
  <img alt="Typing now and a space expands into a time. With Require a prefix before triggers on, now stays a word and :now expands into 14:05" src="docs/screens/prefix-mode.gif" width="49%">
</p>

**Use it on your phone.** The same snippets expand as you type, and the same picker opens. Add
**Snipsy: Insert snippet…** to the editor toolbar in Obsidian's settings to open it with one tap.

<img alt="On a phone, typing todo and a space turns the line into a task. The toolbar button opens Insert snippet, and picking today adds the date after Call Sam" src="docs/screens/phone.gif" width="49%">

## Patterns

A trigger is a fixed word. A pattern is a regular expression that must end at the caret, so it
can match a shape: `1/2`, `-->`, `:work:`. Add one in **Settings → Snipsy → Patterns**, or add
the typography set there for 32 ready rules (fractions, arrows, `≠`, `≤`, `≥`, `±`, `…`).

| Pattern | Replacement | You type | You get |
|---|---|---|---|
| `/\b1\/2$/` | `½` | `1/2` and a space | `½` |
| `/-->$/` | `→` | `-->` | `→`, at once |
| `/:(\w+):$/` | `#{{1}}` | `:work:` and a space | `#work` |

Each rule is **Instant** (fires as soon as the text matches) or **After a separator** (fires on a
space, Enter or punctuation, so `1/23` can still be typed). `{{1}}` is what the first group
matched, `{{name}}` a named group. The **Try it** field in the editor replays a line through the
real engine and tells you what fires. Expansion is one undo step, and it stays quiet in code,
math and frontmatter like any trigger. The [reference](https://github.com/Dimagious/snipsidian/blob/HEAD/docs/reference.md#patterns)
has the syntax, the limits and everything that is refused.

<img alt="On the Patterns page, pressing Add typography set adds 32 rules. In a note, typing 1/2 and a space gives ½, then typing a --> b gives a → b" src="docs/screens/patterns.gif" width="100%">

## Coming from another tool

**Text Snippets.** Its last release was in May 2022. On the Packages page, press **Import** under
**Text Snippets import**. Snipsy shows a preview and copies your snippets into their own group,
without changing anything in Text Snippets. Its `$tb$` tab stops become fields you walk with Tab,
in code and next to text too (the [reference](https://github.com/Dimagious/snipsidian/blob/HEAD/docs/reference.md) has the details).
One difference: Snipsy expands as you type instead of waiting for a key. If you prefer to trigger
expansion yourself, bind **Expand trigger at cursor** to the key you used there.

<img alt="Pressing Import on the Packages page opens a preview of four new snippets. After Apply, typing sig and a space expands into a signature" src="docs/screens/text-snippets-import.gif" width="100%">

**Espanso.** Paste the YAML of a package and name a group. `regex:` matches become pattern rules.
Forms, scripts and other things Snipsy can't represent are skipped and named.

**Substitutions.** Its rules, like `1/2` into ½, can be written as patterns here, and the typography
set is ported from its 32 default rules. There is no importer for its settings yet. Copy a rule by
hand and write `{{1}}` where it used `$1`.

**Other system-wide expanders.** Espanso, Raycast, Keyboard Maestro and AutoHotkey work in every
app, and Snipsy works only in Obsidian. Pick Snipsy for Markdown awareness and the same snippets on
your phone.

## What ships with it

Sixteen triggers in one group called **Defaults**. Type the trigger, then a space.

| Trigger | Becomes |
|---|---|
| `todo` · `done` | `- [ ] ` · `- [x] ` |
| `h1` · `h2` · `h3` | `# ` · `## ` · `### ` |
| `bold` · `italic` · `code` | `**\|**` · `_\|_` · `` `\|` ``, cursor inside |
| `note` | a `> [!note]` callout, cursor on the body line |
| `table` | a table, cursor in the first cell |
| `today` · `now` | `2026-09-28` · `14:05` |
| `brb` · `omw` · `ty` · `imo` | be right back · on my way · thank you · in my opinion |

Delete any of them. **Settings → Snipsy → Restore default snippets** brings back the missing ones.

## Placeholders

| Placeholder | Becomes |
|---|---|
| `$\|` | where the cursor lands, or the last stop when Tab walks fields |
| `$1`, `$2`... | fields: Tab jumps from one to the next, Shift+Tab goes back. With only one `$1` it is the cursor. In code, or right next to a letter, write `{{tab:1}}`. From the picker over a selection, `$1` takes the selected text |
| `$date` · `$time` | today · now |
| `{{date:dddd, D MMMM}}` | your own [Moment.js format](https://momentjs.com/docs/#/displaying/format/) |
| `$filename` | the note's file name, with its extension |
| `{{title}}` | the note's name without its extension; empty when no note is open |
| `{{notedate:FORMAT}}` | the date in the note's name (a diary note), written in `FORMAT`, e.g. `{{notedate:GGGG-[W]WW}}` in `2026-12-31` gives `2026-W53`. The name is read with the core Daily notes date format; empty when it is not a date |
| `$clipboard` | what is on your clipboard |

The [reference](https://github.com/Dimagious/snipsidian/blob/HEAD/docs/reference.md#placeholders) has the exact rules.

## What it does not do

- **JavaScript or dynamic templates:** use [Templater](https://github.com/SilentVoid13/Templater).
- **Expansion outside Obsidian:** use [Espanso](https://espanso.org/).
- **Patterns with backreferences, lookahead or Unicode property classes (`\p{L}`).** The
  [reference](https://github.com/Dimagious/snipsidian/blob/HEAD/docs/reference.md#what-a-pattern-cannot-be)
  lists what a pattern cannot be, and why.

## Privacy

No analytics, no telemetry, no account. Snipsy goes online only when you open the Packages page, to
fetch the catalog from GitHub. Your snippets stay in the plugin's `data.json`.

## Questions

<details>
<summary>It keeps expanding <code>now</code> in my sentences</summary>

Delete that snippet, switch off the Defaults group, or turn on prefix mode so only `:now` expands.

</details>

<details>
<summary>My emoji snippets with colons (<code>:smile:</code>) don't expand</summary>

`:` is a separator, so `:smile:` can't be typed as one word. Settings → Snipsy → Snippets shows a
**Fix triggers** button that renames them to `smile` after a preview.

</details>

<details>
<summary>Triggers don't expand on Linux (Wayland)</summary>

Start Obsidian with `--ozone-platform=x11`. If that fixes it, please report it in an issue with your
desktop and input method.

</details>

## If something is wrong, or missing

[Open an issue](https://github.com/Dimagious/snipsidian/issues) with what you typed and what you
got. The feature list is short on purpose, and the fastest way to change it is to say what you
tried to do and could not.

If Snipsy saves you keystrokes, a [star on GitHub](https://github.com/Dimagious/snipsidian) helps
other people find it, and a [coffee](https://buymeacoffee.com/dimagious) says thanks.

**Also by the author:** [Dashy](https://dimagious.github.io/dashsidian/), a dashboard inside an
Obsidian note, built from seven Markdown blocks, with no JavaScript or Dataview.

Development commands are in the [reference](https://github.com/Dimagious/snipsidian/blob/HEAD/docs/reference.md#development).

## License

[MIT](LICENSE) © Dmitriy Yurkin

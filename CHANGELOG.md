# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.12.0] - 2026-12-26

### Added

- **Text Snippets import keeps triggers with symbols and emoji.** `@me`, `#t`, `50%`, `€`, `→`, `😀` used to be skipped by the import and by the first-run conversion of a Text Snippets `data.json`, although the same triggers worked when added by hand. Now they come across as written, with every kind of emoji: `❤️` (variation selector), skin tones, joined ones such as `👨‍👩‍👧`, country flags, keycaps. An invisible character is still refused everywhere else in a trigger, and three blank symbols (U+2800, U+FFFC, U+1D159) join that list. Still skipped and named: triggers with `/`, `\`, `$` or a backtick, and `#` to `######` and `%%`, which would rewrite headings and Obsidian comments as you type, a keycap without U+FE0F and an emoji followed by a combining mark (each named in the preview), and unassigned code points that only look like emoji. If an old Obsidian cannot read Unicode emoji properties, the plugin still loads, plain symbol emoji such as `😀` still work, and every emoji that needs an invisible code point (`❤️`, keycaps, joined emoji, the flags of England, Scotland and Wales) is skipped. A new emoji on its own that an old device does not know yet is skipped with its code point named. Community packs and the Espanso import keep the ASCII set, and the symbol and emoji rules for triggers you add by hand or restore from a JSON backup are unchanged. Snipsy 1.11 expands the new triggers too, so a vault synced to a device that has not updated keeps working.
- **Triggers with spaces, expanded from a selection** (B-257). `best regards`, `e.g.` or `a:b` can now be a trigger. Typing cannot fire one (its first space or punctuation mark ends the word), so select exactly that text and run **Expand trigger at cursor**, or press Tab with **Expand on Tab** on. The Add snippet dialog and the edit form say so when you type such a trigger. The command now also takes a selected plain trigger, as Tab did. The usual quiet places apply unless the group expands in code; prefix mode does not, because selecting the text is deliberate. The Text Snippets import and the first-run conversion of its `data.json` keep these triggers instead of skipping them and say how many there are; if you already imported, run the import again and they are added. `/`, `\`, `$`, tabs and line breaks stay out of triggers, and so does `snipsy patterns`, the key the JSON backup keeps pattern rules under (refused with that reason). A trigger made only of spaces and punctuation, such as `...` or `()`, is refused too. The note after a Text Snippets import counts only the phrase triggers that were really imported. A trigger with a colon inside is no longer listed under "Fix triggers". Packs and the Espanso import still take single words, apart from a colon inside one such as `a:b`, which expands from a selection too, and an older Snipsy leaves these triggers out when it imports a JSON backup.
- **Word separators are a setting** (B-258): General, Expansion group. Add `。` or `-` to expand a trigger before it, or remove `.` to type `e.g.` as a trigger. A space, Tab and Enter always count, letters and digits never do (nor a backtick or `$`, which open inline code and math), and the prefix character stays a separator in prefix mode. The row names the triggers an added character cuts (they still expand from a selection). The default set is the same as before. The Text Snippets import offers the word delimiters you changed there, off by default; the first-run conversion of a Text Snippets `data.json` takes them over and says so in its notice. Either way `$ < > \ /`, which its default set also had, are left out. A **Reset word separators** row puts the default set back. The import note about triggers that need a selection counts with the set the switch offers. Before, the import only told you they were different.
- **A group can expand in code and math** (B-168). Snipsy stays quiet inside fenced code, inline code and math, and still does by default. The new code button on a group's header (Snippets page; the rule menu on the Patterns page) lets that group's snippets and pattern rules expand there too: as you type, on Tab and with "Expand trigger at cursor". The group then shows an "In code" flair. In inline code and math a backtick or `$` ends a word like a space does, so `` `sig `` and `$al` expand right after it. Placeholders, the cursor and fields work as anywhere else. YAML frontmatter stays quiet for every group. Renaming a group keeps the switch (renaming into a group that already exists keeps that group's setting); deleting a group, removing its last snippet or rule, moving it out, or uninstalling its package drops the switch. The Text Snippets import offers the switch in its preview, because that plugin expanded everywhere (the first-run conversion of its settings does not turn it on). Stored as `codeGroups` in `data.json`; an older Snipsy ignores it and stays quiet in code. Not covered yet: Enter after a trigger on an indented code line does not expand (B-271); a space, punctuation or Tab does.
- **Tab stops inside code and right next to text: `{{tab:1}}` to `{{tab:99}}`.** A bare `$1` in a code block or inline code of a snippet stays text (it is an argument in a shell script), and so does one before a letter or digit (`$1x`, `$1.50`), which left no way to put a stop there. `{{tab:N}}` is the same field and works everywhere: `` `git commit -m "{{tab:1}}"` ``, `img{{tab:2}}x`. It shares one order with `$1`..`$9` and works in typed expansions, on Tab, in the picker (over a selection the first one takes the selected text) and in pattern rules, where `{{1}}` is still the capture. A snippet you saved with a literal `{{tab:N}}` in its text now has a field there; every other snippet reads as before. An older Snipsy inserts `{{tab:1}}` as text, so update every device that shares the vault.

### Changed

- **Text Snippets import keeps every tab stop.** Stops in fenced or inline code, glued to text (`a$tb$b$tb$c`) or past the ninth used to be removed with a warning; now they come across as `{{tab:N}}` fields. A snippet with one `$tb$` and an `$end$` now starts at the stop, as it did in Text Snippets, and Tab goes on to the end. If you already imported, run the import again and choose Overwrite for the snippets the preview lists. A Text Snippets record with a literal `{{tab:N}}` in its text is imported with a warning, since Snipsy reads it as a field. So is one with a literal `$|` anywhere in a record with one `$tb$` and no `$end$`: Snipsy puts the cursor at `$|` and drops the stop. A record made only of stops or cursor markers is skipped with a reason. An Espanso match with a literal `{{tab:1}}` in its text is skipped with a reason.
- The dev kit is `obsidian-plugin-dev-kit` 0.7.0 (was 0.6.0), with the workflow pins moved by `opdk kit upgrade`. The release `main.js` is now wrapped at about 1000 characters per line (same code, about 0.1% larger), so this release's `main.js` differs from the last one in line breaks. `opdk build` now also loads `main.js` as a phone would and rejects a dynamic `import()` of a Node builtin; this plugin passes both.

### Removed

- The code for a build under the Text Snippets plugin id (`text-snippets-obsidian`), prepared for an ID takeover that the Obsidian team declined. The "Run snippet replacement" command alias and the first-install defaults of that build (no snippets seeded, Tab on, typing off) go with it. The Text Snippets import on the Packages page and the conversion of a Text Snippets `data.json` stay, as does the Expand while typing and Expand on Tab choice in General.

### Fixed

- **A stray backtick no longer stops expansion for the rest of the line.** Inline code now follows Markdown's backtick pairing, double-backtick spans included, so a lone backtick in prose does not switch Snipsy off after it.

## [1.11.0] - 2026-11-20

### Added

- **`{{title}}`** (B-204): the note's name without its extension, in the same `{{...}}` pass as `{{date}}` (the core Templates token). `# {{title}}` in a note called `v1.2 notes.md` gives `# v1.2 notes`; with no note open it is empty. `$filename` is unchanged and still includes the extension (the docs now say so). Works in the picker, in typed expansions, on Tab, and in pattern rules. The note's name is inserted exactly as written, so a note called `Budget $date` gives `Budget $date`, not a date. The placeholder cheat-line under the Replacement field lists it. **Heads-up:** a snippet you already have that contains the literal text `{{title}}` or `{{notedate}}` now gets it substituted when it expands.
- **`{{notedate:FORMAT}}`** (B-218): the date in the note's **name**, written in `FORMAT`, for diary notes: in `2026-12-31.md`, `{{notedate:GGGG-[W]WW}}` gives `2026-W53`. The name is read strictly with the core Daily notes date format (`YYYY-MM-DD` if none is saved; the Daily notes plugin may be off; a format with folders such as `YYYY/MM/DD` is matched against its last part, the file name), and when the name is not a date in that format the result is empty. An empty or missing `FORMAT` means `YYYY-MM-DD`. The format is cached and re-read when the plugin loads and whenever a note is opened, never while you type. `{{title}}` and `{{notedate}}` are reserved pattern group names, so they are never captures.

### Fixed

- **Packages: a failed load no longer hides every pack for a day** (B-170). When GitHub listed the catalog but none of the pack files could be loaded (a bad connection at the wrong moment, a changed file), the Packages page stored an empty list and showed no packs for 24 hours. That now counts as a failed load: the packs you already had cached stay, the Refresh notice says the fetch failed, and the next open tries again. A catalog that is really empty is still cached as empty.
- **Enter in a list item expands the trigger** (B-246). `- sig` + Enter, `1. sig` + Enter and `- [ ] sig` + Enter (also nested items, items inside a blockquote or a callout, and a numbered item above others, whose numbers shift) gave a new list item and left the trigger as typed; now the trigger on the item above expands, the new item keeps its marker (`-`, `2.`, `- [ ]`, `> -`) and the caret stays after it. Enter in the middle of an item expands the word before the caret and moves the rest to the new item, as on a plain line. A plain quote line (`> sig` + Enter) expands too. Fields (`$1`, `$2`) work too, and the last Tab lands after the new marker. Enter on an empty item still removes its marker, and the usual guards (code, math, frontmatter) apply.
- **Deleting or renaming a snippet group no longer turns its pattern rules back on** (B-265). Snippets and pattern rules share the groups and the Off switch. Deleting a group that was off now keeps it off for the pattern rules still filed under it (the rules are not deleted), and renaming a group renames it on its pattern rules too, so a group that was off stays off.
- **The default `table` snippet no longer renders 4 columns in Live Preview** (B-208). The space you type after `table` landed after the last pipe, and the table widget read it as a fourth cell. The snippet now ends with a line break, so that space goes below the table (the separator you type is left on the line under the table), and it has two body rows, a real 3 x 3 table with the caret in the first body cell. End-to-end test: `e2e/default-table.spec.ts`.
- **Fixed default snippets now reach existing installs** (B-217). Defaults are seeded once, so fixing one never changed anything for anyone already installed. Snipsy now keeps the values each default used to ship with, and on load replaces a stored default (`defaults/<trigger>`, or the ungrouped `<trigger>` older installs still have) only when its value equals an old shipped value exactly. A default you edited, deleted or renamed is left alone, nothing is added back, and the data file is written only when a default was rewritten. Each upgrade runs once and is remembered from the next save on, so a value you later set back to the old text is not replaced again. The new value goes through the same install limits as every other write into your snippets (S-009). First user: `table`. The `tbl2`, `tbl3` and `tbl4` snippets of the Markdown Essentials community pack have the same shape; they live in the catalog and are not touched here.

## [1.10.0] - 2026-11-19

### Added

- **Patterns: regex triggers** (B-074, ADR-0008). The new **Patterns** page (Settings; a page on Obsidian 1.13+, its own tab below it) lists the rules and lets you add, edit, turn off, reorder (drag the handle, Alt+Up and Alt+Down, or the menu) and delete them. The pattern is checked as you type, with a sentence under the field for every refusal and Save disabled until it passes; a Try it field replays a typed line through the real engine and says what fires, which rule or snippet fires first, and when an instant rule fires too early (`1/23` gives `½3`); rules the guard turned off for the session show as Paused, and an instant rule while Expand while typing is off says it will not fire. The typography set adds 32 rules (fractions after a separator, arrows, `≠`, `≤`, `≥`, `±`, `…` and more, from the Substitutions defaults) in one click. `settings.patterns` holds rules written as `/pattern$/flags` (the flag `i` only, as written) with a replacement that can use `{{0}}` (whole match), `{{1}}`..`{{9}}` and `{{name}}` for named groups, next to `$|`, `$1`..`$9` fields, `$date`, `$clipboard`. Captured text is inserted last and literally, so a captured `$1`, `$|` or `{{date}}` stays text and field and caret positions account for it. Each rule is `instant` (tried after every typed character, the match must end at the caret) or `separator` (tried like a literal trigger, on a separator or on "Expand trigger at cursor"). Literal triggers win over every pattern. Separator rules also run on Tab ("Expand on Tab") and on the Text Snippets alias command, after a literal trigger: with the caret inside a word the rule reads the line up to the end of the word and counts only if its match starts at or before the caret (a match that lies wholly after it is left alone, the rules further down are then not tried either because the first matching rule owns the word, and Tab passes through); instant rules never run there, and with "Expand while typing" off they stop running as you type too. Patterns are then tried strictly top to bottom whatever their mode, the first match wins: a separator rule reads the line before the typed separator, an instant rule the line through it. Patterns also run when the literal lookup came back empty (`:(\w+):$` fires on the space after the closing colon), prefix mode does not apply to them, only the last 64 characters of the line are looked at (plus 16 characters of context so `\b` and lookbehind do not see a false line start), the match must end at the caret, and code, math, frontmatter and non-typing edits are skipped as for any trigger. A pattern expansion is its own undo step (Cmd/Ctrl+Z gives back what was typed) and works with Highlight + Backspace in both modes. Rules in a disabled group are skipped. With Obsidian's auto-pairing on ("Auto-pair brackets": brackets and quotes; "Auto-pair Markdown syntax": `*`, `_` and backtick), an instant rule ending in a paired character (`/\(c\)$/i`, `/\*x\*$/`) fires when the closing character is typed, although the editor only steps the caret over the closer it inserted: only a closer the editor just auto-inserted counts (an arrow key or a click onto another `)` does not), a typo fixed with Backspace inside the pair does not lose it, and literal snippets and separator rules are not tried on that step. A rule that ends in the opener (`/:\($/` to a sad face) runs as the pair is inserted and takes the auto-inserted closer with it in the same undo step, so the text is what the same typing gives with auto-pairing off and one Undo, or Backspace with Highlight on, brings back the pair with the caret inside. A rule written without an id (a hand edit or sync) shows as an error and is kept off, also when it is saved from the editor, until you turn it on. Saved data from this version survives a round trip through 1.8.0.
- **Espanso import: `regex:` matches become pattern rules** (B-074, ADR-0008). The import on the Packages page used to skip every `regex:` match; now each one is converted and listed in the preview as its own **Pattern rules** section (pattern, replacement, mode, or the reason it was left out), and Apply writes the snippets and the rules together with one save (a failed save puts both back; the rules go to the end of the list, switched on, in the group named in the import). The conversion: `(?P<name>` becomes `(?<name>`; `{{name}}` in the replacement is the capture of the same name (Espanso has named groups only; a `{{1}}` or a name that is no group of the regex is refused, because here it would mean a numbered capture or stay literal text); the closing `$` is appended when the regex does not end with an unescaped one (`\$` is a dollar sign); a leading `(?i)` becomes the flag `i`. The rule is imported as **Instant**, as Espanso fires it, and as **After a separator** (with a note in the preview) when only the instant limit of one open-ended repeat stops it, as with `(\d+)/(\d+)`. Left out, each with a reason: any other inline flag, Rust class syntax that JavaScript reads differently (`[[:alpha:]]`, nested classes, `&&`, `--`, `~~`), `\p{...}`, backreferences, lookahead, nested quantifiers and everything else the Patterns page refuses (with the sentence it shows), a replacement with `vars:`, a form, a shell, script or choice variable, case propagation, an image, and `word`, `left_word` or `right_word` (a pattern cannot honour them exactly). `\w`, `\d`, `\b` and their negations are Unicode-aware in Espanso and ASCII-based in a pattern, so an imported rule can match differently on text with non-ASCII letters; a leading `(?i)` folds case the simple way here and the Unicode way in Espanso (rare letters such as `ſ` and the Kelvin sign differ); and `^` means the start of the line here, the start of Espanso's buffer there. `{{ name }}` with spaces, `{{name.sub}}` and any other `{{...}}` that is not exactly `{{name}}` of a named group is left out; `{{ clipboard }}` with spaces now maps to `$clipboard` like `{{clipboard}}`, for plain triggers too. A rule with the same pattern and replacement as one you already have is left out as "already there", and rules past the 100 rule limit as "over the 100 rule limit". **What an import inserts is what Espanso inserts, or the match is left out with a reason** (B-266), for plain triggers and regex matches alike. Text that is plain in Espanso but live syntax here is no longer changed silently: `$1` to `$9` in the replacement (`costs $5`, `pay $1 on`) are stored with the escape `\$5` and insert as written (they used to become fields or vanish); plain `$|`, `$date`, `$time`, `$filename`, `$clipboard`, `{{date}}`, `{{time}}`, `{{date:FMT}}` and `{{time:FMT}}` have no escape, so a match that contains one is left out; a `\$1` already written with a backslash is left out too, because here the backslash would be eaten. `{{clipboard}}` or a date variable directly before a letter, digit or `_` (`{{d}}{{d}}a`), or `{{clipboard}}` directly before a date or time variable (`{{clipboard}}{{d}}`), would become dead text, so the match is left out (`{{d}}{{d}}` alone imports as `$date$date`; `{{date}}` / `{{time}}` would end the token, but they render locale digits in some Obsidian languages where Espanso gives ASCII). A lone `vars:` entry of type `clipboard` is mapped like `{{clipboard}}` (plain triggers only), and so is a lone date variable whose only parameter is `format` (`%Y-%m-%d` or `%H:%M`); a date variable with `offset`, `tz` or `locale` is left out (any other parameter is ignored, as Espanso ignores it), and so is one whose name is not a word (empty, `my-var`, `a.b`, `a²`), because Espanso never reads that as a reference; a word is as in Espanso: letters and other alphabetic characters, marks, decimal digits, connector punctuation such as `_`, and joiners, with Unicode whitespace allowed inside the braces. Any other `{{name}}` or `{{name.sub}}` in a plain trigger's replacement is a variable in Espanso, never text (a missing one is an error there, a `global_vars:` one is a value Snipsy does not read), so the match is left out with `uses {{name}}, a variable this match does not declare`; on a regex match such a name is a capture group and is checked by the pattern conversion. An undeclared `{{clipboard}}` still maps to `$clipboard`: that is a Snipsy convenience, not something Espanso does. `\{\{` and `\}\}` in a replacement are left out (Espanso turns them into plain braces). Espanso's `$|$` cursor maps to `$|`; Espanso removes every `$|$` and puts the cursor at the first, so only the first is kept. The reason for a left-out `{{date:{{clipboard}}}}` quotes the text as written. A pasted Espanso YAML over 2 MiB (the size limit of a package install) is refused with a message before it is parsed.
- **JSON backup includes pattern rules** (B-074, ADR-0008). Export JSON in General now also writes your pattern rules, exactly as stored (unknown fields included), and Import JSON previews and applies them: a **Pattern rules** section lists the rules that will be stored, and the ones left out, each with the sentence the Patterns page shows. Merge appends the rules you do not have yet (same pattern and replacement) after yours and leaves yours untouched; Replace all swaps the whole rule list too, and the Replace hint says how many rules it deletes. A file without rules behaves as before and never touches your rules, and a stored `patterns` value that is not a list is never overwritten. Every rule goes through the same pattern check as the editor (S-015) and the 100 rule limit, again when you press Apply, with one save for snippets and rules together (a failed save puts both back); a rule without an id is stored switched off. At most 500 entries of a file are looked at, so a hostile file cannot freeze the preview. **Older Snipsy versions** read the backup as a flat object of strings and refuse a file with an array in it, so the rules travel as one more string entry named `snipsy patterns` (the rule list as JSON text): 1.7.0 and later list it as a skipped key and import everything else, older ones store it as a snippet that can never fire. A hand-written top-level `patterns` array is read too; if a file has both, the `snipsy patterns` entry wins, and a leftover `snipsy patterns` snippet is never exported as a snippet. The Backup rows and the Patterns page now say so.
- A support link in the plugin's listing (`fundingUrl` in `manifest.json`), pointing at Buy Me a Coffee, as Dashy and Garmy have.

### Security

- **S-015: ReDoS guard for patterns, in two parts.** A JS regex cannot be interrupted, and a static check over its syntax can stop exponential backtracking but cannot bound polynomial cost (a lookbehind checked at every backtrack step, case folding under `i`), so the guarantees are split. **1. A static gate** against exponential backtracking and against the parser disagreeing with the engine. Every rule goes through one function that checks the pattern with a small parser (not a regex over the regex) before it is compiled, whichever way it got into `data.json` (editor, import, sync, hand edit), and a rule that fails is disabled alone with its reason. Refused: a missing trailing `$`, backreferences, lookahead, a lookbehind with a quantifier or with more than 8 characters or groups in all its lookbehinds together, a repeated group whose body has a quantifier or an alternation (`(a+)+`, `(a|aa)*`), more than 2 unbounded quantifiers (1 for an instant rule, which runs after every keystroke: the reason says to switch the rule to "After a separator"), too many overlapping optional, ranged or alternating parts (`?`, `{n,m}`, `(a|b)`) next to them (`a?` x16, `(?:a|)` x30 or `\w{0,10}` x5 take 20 ms to minutes), a pattern that can match the empty string, the group names `date`, `time`, `title` and `notedate` (also when written with escapes: a backslash in a group name is refused), a body over 200 characters, a replacement over 10 000 characters, and more than 100 rules. Unicode property escapes are refused: every `\p{...}` and `\P{...}`, in or out of a class, under any flags, with "Unicode property classes like \p{L} aren't supported yet. Use \w or a range such as [а-яё]." V8 compiles one on the first non-Latin-1 `exec`, during typing, and a count cannot bound it: a single `\p{L}{1,4}` next to a short tail (`\p{L}{1,4}-\d{2}-\d{2}$`) took 90-430 ms, depending non-monotonically on the quantifier, the tail and the property. A malformed one (`\pL`, `[\p]`, `\p{RGI_Emoji}`) gets the same hint. **The `u` flag is refused; `i` is the only flag** (owner, round 7): under `u`, V8 compiles adjacent short ranged terms slowly (the checker measured ~38 ms per exec for `\S{1,4}` x5 plus a tail, and 8.6 s over 100 keystrokes for 100 distinct such rules, none switched off), and only under `u`. The editor says "Flag u isn't allowed. Use i or none." Without `u` an emoji is two code units, so an emoji written as plain text (`/:smile:$/`, `/😀x$/`) works, and an emoji or any character outside the basic plane inside a class `[...]` is refused: "Emoji can't go inside [ ] yet. Write them as plain text, or use a group like (?:😀|🙏)." (`[^😀]` would match each half alone). A match never splits an emoji, and no capture holds half of one (round 8): a match that would start on the low half of a pair is dropped (`/(.)x$/` on an emoji followed by `x`), so is one with a capture the replacement uses that begins with a low half or ends with a high half (`/(.)(.)x$/` with `{{1}}`: without `u`, `.`, `\S`, `\W` and `[^a]` take one code unit), a line that ends between the halves of a pair is not matched until the pair is whole, a replacement that itself holds half of an emoji (a hand-edited `data.json`) is refused when the rule is compiled, and a last check refuses any expansion whose insert holds a lone half or would leave one at the edge of the replaced range. A quantifier right after an emoji (`😀+`, `a😀?b`, `😀{2}`) is refused, because it would repeat only the low half: "A repeat can't follow an emoji directly. Put the emoji in a group, like (?:😀)+." A repeated group of emoji alternatives (`(?:😀|🙏)+`) is refused with a hint that does not point at `[ ]` (which refuses emoji), and an escaped emoji (`\😀`, which is a backslash before half of it), in or out of a class, is refused. Escapes are an allowlist: only `\d \w \s` and `\b` with their negations `\D \W \S \B`, `\n \r \t \f \v`, `\0` (not before a digit), complete `\xHH` and `\uHHHH` (not a surrogate), and escaped symbols are read; legacy octal (`\041`), `\c`, an incomplete `\x` or `\u` and escaped letters are refused with "The escape \041 isn't supported. Write the character itself, or use \d, \w, \s or \b." (the escape as written), because the engine reads them differently from how they look. The matcher keeps 16 characters of context before its 64-character window, so a lookbehind sees all it needs and a cut line never looks like a line start, and the window never starts inside a surrogate pair. An instant rule is also skipped, without running its regex, unless the typed character (the last code unit) can end a match. **2. A runtime guard** for polynomial cost, on the typing path only: each pattern match is timed. A slow sample is run again on the same text (up to 2 more times), because V8 compiles a regex lazily and the first runs of a rule can take a few ms, and only counts if the fastest run is still over 2 ms. Measured without `u` (Node, fresh process per run, Cyrillic and emoji text): the first exec of 288 accepted shapes made of adjacent short ranged terms (`\S{1,4}` x5 plus a tail and the like, with and without `i`) took 12 ms at worst, and 100 distinct rules of the `\S{1,4}` x5 shape after a separator cost 727 ms over 100 keystrokes, each keystroke held to the 8 ms budget, none switched off. A rule whose first, second or third exec costs more than 50 ms in all (the sum of that run's samples, re-runs included, so two samples of 43.7 and 48.9 ms count as 92.6) is switched off at once, whatever the cause (the page says "Turned off for this session: it took too long to compile."; the console warning says "Switched off: too expensive to compile (N ms)."). V8 compiles on the first runs and again when the string representation of the input changes, which the text alone cannot predict, so cold is decided by the run count only; a later spike on a warm rule, such as a GC pause, never counts. A rule with such a slow keystroke 3 times within its last 50 runs is switched off until the rules change or Obsidian restarts (the page says "Turned off for this session: it was too slow."; the reason is kept in memory, nothing is written to `data.json`, and one warning goes to the console, "Switched off: slow on this note"), and one keystroke stops trying further rules after 8 ms, re-runs included; how often that happens is counted for the Patterns page too. Saving unrelated settings (the community cache does it after each fetch) no longer resets what the guard learned. Literal snippets are not affected. There is no promise that a pattern runs in under a millisecond: a slow rule can cost a few keystrokes before it is switched off.
- **S-015 on the Espanso import path.** Pattern rules from an Espanso file go through the same gate as rules typed on the Patterns page: each is checked with the pattern check at conversion and again, with the replacement limits, when the rules are planned and when Apply writes them (against the list as it is at that moment), and the 100 rule limit counts the rules you already have, so a file with 500 `regex:` entries or with ReDoS-shaped ones cannot put more than the limit, or an unchecked rule, into the list. The importer converts at most 1000 `regex:` matches of one file and the preview shows at most 50 rows per list. A stored `patterns` value that is not a list is never overwritten by an import.

## [1.9.0] - 2026-11-18

### Added

- **Manual expansion mode** (B-255). Two new switches in Settings, General, Expansion: **Expand while typing** (on by default, nothing changes for existing installs) and **Expand on Tab** (off by default). With typing off, a trigger is never expanded as you type; with Tab on, Tab expands the trigger right before the cursor, with the same guards as the "Expand trigger at cursor" command (code, math, frontmatter, prefix mode, disabled groups). Like the Text Snippets plugin, Tab also takes a selection that is exactly a trigger, and with the caret inside a word it expands the whole word around the caret (a caret at the start of a word does not count, so Tab keeps indenting there). Without a trigger, Tab works as before (list indent, other plugins), and inside a field session Tab still jumps to the next field.
- **First-run migration of Text Snippets data** (B-254). When the plugin finds the saved data of the Text Snippets plugin (`snippets_file` or a `snippets` list), it converts the snippets into the `text-snippets` group, maps `useTab` to Expand on Tab and `useSpace` to Expand while typing, and shows a one-time notice with the counts and the backup path. The original file is first copied to `text-snippets-backup.json` next to `data.json` (an existing backup is never overwritten); if the copy fails, nothing is saved and the original stays untouched, and one notice per session says why changes are not being saved. A file that cannot be converted is also backed up before any later save writes over it, and so is an unrecognised `data.json` under the Text Snippets id. The 500-snippet limit of community packages does not apply to your own migrated library (the per-snippet limits and the 2 MiB total still do; a snippet over a limit is skipped and reported). The Snipsy default snippets are not added for such an install.
- **Command alias for the Text Snippets build** (B-256). Builds that carry the plugin id `text-snippets-obsidian` add the command "Run snippet replacement" (id `text-snippets`) so hotkeys you bound to it keep working. It has no default hotkey (the original Mod+Tab never worked reliably: Cmd+Tab belongs to macOS and Ctrl+Tab switches tabs in Obsidian); plain Tab is the main path. It acts like Tab (selection or the word around the caret). In the `snipsidian` build nothing changes, and there are still no default hotkeys. Remaining differences from the original: Space expanded only on Space and swallowed it, while "Expand while typing" fires on any separator (space, punctuation, Enter) and keeps it; the command needs an active editor. Under this id the plugin's own data is the migrated file, so the Text Snippets import (Settings, Packages) appears only when a `text-snippets-backup*.json` exists, and then imports from the newest backup instead of another plugin's data (a way back when the automatic conversion failed). The conversion failure notice names this path.

### Changed

- **Docs match 1.8.0** (B-252). `docs/wiki/` is removed: its eight pages described the 1.0 settings (four tabs, a Feedback tab), a `CURSOR_PLACEHOLDER` marker, built-in packs and a Google Form that no longer exist, and nothing in the repo or the plugin linked to them. What was still useful moved to `docs/reference.md`: a **Package format** section (the fields and limits `Share a package` checks, the 16 categories, the install caps) and two questions (where snippets live and sync, how to start over). The privacy text in the reference and on the site now says the Packages page fetches every pack file, cached for 24 hours, not only the one you install. The site gets a **Text Snippets import** page, lists all five commands (it said two) with what Add snippet from selection, Expand trigger at cursor and Next field do, suggests Next field for the phone toolbar, adds math to where Snipsy stays quiet, and says `$filename` includes the extension. `llms.txt` lists fields, both imports, the commands and links the reference.

### Fixed

- A `data.json` saved by the Text Snippets plugin was read as a Snipsy snippet map (its `snippets` list became the entries `0`, `1`, ...) and saved back over the original. Such a file is now recognized by its shape and migrated, with a backup (B-254). A Snipsy library that merely carries a stray `snippets_file` key is no longer taken for Text Snippets data.
- The "Set hotkey" rows and "Reveal data file" used the `snipsidian` plugin id even in the build that ships as `text-snippets-obsidian`; they follow the manifest now.
- The empty-field marker of a tab-stop session is created with Obsidian's `createSpan` helper instead of `document.createElement` (public scorecard warning).
- Tab expansions get the highlight and Backspace-undo mark like typed ones, when "Highlight expansions" is on.

## [1.8.0] - 2026-11-17

### Added

- **Tab stops: Tab walks the fields of a snippet** (B-243). A snippet with two or more of `$1`..`$9` expands with the caret in `$1`; Tab jumps to the next field, Shift+Tab goes back, and the last Tab lands on `$|` (without it, where the caret would be with no fields: after the typed separator, or at the end of the insert for the command and the picker) and ends the session. Escape and clicking elsewhere also end it, and expanding a snippet with fields replaces the session (a plain or one-field snippet expanded inside the current field keeps it). Switching away from the editor (the Command Palette, another app) keeps the session. A snippet with fields gets no expansion highlight and no Backspace-undo (the caret moves into the first field). The keys are taken only while a session is open, so list indent and other plugins keep Tab. Empty fields show as a small underlined slot, filled ones with a soft background; nothing is written into the note. The same works from the picker (over a selection `$1` takes the selected text and Tab starts at the next field). A snippet with a single `$1` behaves as before. New command **Next field** for devices without a Tab key (no default hotkey). Text Snippets import: `$tb$` markers now become `$1`, `$2`... instead of being dropped; a stop glued to text still gives the cursor (`a$tb$b` becomes `a$|b`) and a literal `$5` next to stops is escaped.
- **Command "Expand trigger at cursor"** (B-244). Expands the trigger that ends at the caret without typing a separator, with the same guards as typing (code, math, frontmatter, prefix mode, disabled groups). It does nothing inside a word (`sig|nature`). With no trigger at the caret but a field session open, it jumps to the next field, so one hotkey does both. Otherwise it does nothing. No default hotkey.
- **Text Snippets import keeps non-Latin triggers.** Triggers such as `прив`, `δ`, `café` and `日付` are imported instead of skipped; they expand like any trigger typed by hand. An accent written as a base letter plus a combining mark is stored in its composed form, and the matcher also tries the composed form of what you type, so both spellings expand and two spellings of the same trigger count as one. Emoji, other symbols (besides `< > = + ~ * ^ | &`), invisible characters (including the joiners in Persian and Indic words), spaces, `/` and `$` are still skipped; the skip reason names the invisible character, lists what is allowed, or says the trigger has spaces or separators. When the imported file sets custom word delimiters, the import adds a note that Snipsy uses its own word separators. Community packages keep the ASCII-only trigger rule.

### Security

- The integration tests pulled `moment` 2.29.4 through `obsidian` 1.13.1, which has a path traversal advisory
  (GHSA-4p3w-j4w9-5jqw). An npm override in `integration/package.json` pins it to 2.31.0. Tests only; nothing in
  `main.js` changes.

### Changed

- **The dev kit is obsidian-plugin-dev-kit 0.3.1.** The tag in `package.json`, the lockfile and the two kit workflow lines name v0.3.1, moved with `opdk kit upgrade v0.3.1`. Its `opdk scan` now also lints `e2e/` files that a `tsconfig.json` covers. Snipsy keeps its e2e type-checking in the root `tsconfig.e2e.json` (there is no `e2e/tsconfig.json`), so the scan reports nothing new here.

## [1.7.3] - 2026-11-14

### Changed

- **The dev kit is obsidian-plugin-dev-kit 0.3.0, and the plugin moves to TypeScript 6.** The tag in `package.json`, the lockfile and the two kit workflow lines name v0.3.0, moved with `opdk kit upgrade v0.3.0`. `typescript` goes from 5.9 to 6.0.3, which the kit's `opdk scan` now requires because the community scanner type-checks with 6; `npm run typecheck` and `npm run e2e:typecheck` needed no source change. `eslint.config.js` is now `eslint.config.mjs` (same content): the scanner lints a root `.js` config that imports the kit, and without the kit built it reports two `no-unsafe-*` warnings there, while it skips `.mjs`. `npm run lint` lints the same files as before. The new scan reported three findings, all `obsidianmd/no-nodejs-modules` on the `node:fs`, `node:path` and `node:url` imports of `integration/global-setup.ts`, which runs in Node under vitest and never in Obsidian. A dynamic `import()` is reported too, so the file moved to `integration/test/global-setup.ts`, a folder the scanner skips (`integration/vitest.config.ts` points at the new path). `opdk scan` now reports 0 findings in 281 tracked files.

### Removed

- **The narrated README demo.** The README's "60-second demo" link pointed at a 2026-09 recording that shows the settings before 1.13; re-voicing it was dropped, the ten GIFs in the README show every feature. Gone with it: `docs/screens/demo.mp4`, `demo.gif`, `demo-ru.mp4`, `demo-ru.gif` and the voice clips in `docs/screens/voice/` and `voice-ru/` (6.5 MB), the recording and composing scripts `scripts/record-demo.sh`, `build-demo.sh` and `render-cards.py`, the demo spec `e2e/demo/`, and the `demo:rehearse`, `demo:record` and `demo:record:_inner` scripts. The README GIFs and `npm run e2e:record` are not affected.

### Fixed

- **The community scorecard no longer reports the `{{date:FMT}}` formatter.** The public scanner flagged `moment(date).format(...)` in `src/adapters/obsidian-editor.ts` as `no-unsafe-call`, `no-unsafe-member-access` and `no-unsafe-return`: it type-checks with TypeScript 6, under which `moment` imported from `obsidian` is not callable. The call is now typed by hand. Reproduced with `typescript@6.0` installed for the check (`opdk scan`: 3 findings before, 0 after; `tsc --noEmit` passes under 6.0.3 and 5.9.3). Date formatting is unchanged; its three unit tests fail when the formatter is broken on purpose.

### Changed

- **The site pictures are retaken from the repo.** `npm run capture` (`e2e/capture.spec.ts`, skipped by `npm run e2e`) seeds a vault (`e2e/capture-vault/`, a library of 30 snippets in 6 groups, the community catalog from `src/services/__fixtures__/catalog`, no network), freezes the day at 2026-11-05 14:05 and takes the 16 site pictures in light and dark with `demo.still`; `opdk demo` copies them to `site/img`. Before, nothing in the repo could retake them (2026-09-29). They show the current settings: the Expansion group has three switches (Highlight expansions is new on `settings-root` and `prefix`), the Add snippet hints are longer, the Packages page lists the current catalog and the conflict is on `grtd`, as the current Daily Journal pack has no `gratitude` snippet. New sizes (light, 2x): picker 1216x1100, settings-root 1432x916, add-snippet 1216x1048, groups 1448x1116, prefix 1432x564, packages 1448x1208, conflict 1216x820, espanso 1432x1274; `site/index.html` sizes, two alt texts and the conflict caption follow. The same run takes the five pictures of the community directory listing (`docs/listing/listing-{1-note,2-picker,3-settings,4-snippets,5-packages}-dark.png`, the whole window, dark, 2400x1600); before, they existed only in the directory, from 2026-09-29. The README GIFs and the phone clips are unchanged.
- **The e2e specs read the plugin through one typed accessor.** `e2e/fixtures.ts` now holds `readSnippets`, `seedSnippets`, `deleteSnippet` and `setHighlight`, typed with the kit's `AppWithInternals`; each runs one `obsidian.evaluate`, and the specs call the helpers. This replaces 25 copies of an inline `globalThis as unknown as { app?: ... }` cast across nine specs and the hand-written snippet seeding in each of them. The picker specs open the picker with the kit's `obsidian.runCommand`, which fails at once on an unknown command id. No assertion changed.
- **The dev kit is [obsidian-plugin-dev-kit](https://github.com/Dimagious/obsidian-plugin-dev-kit) 0.2.0** (was 0.1.0), moved with its new `opdk kit upgrade` command: the tag in `package.json`, the lockfile and the two kit workflow lines name commit `32a1860`, and `opdk release check` now fails when they disagree. Snipsy's `eslint.config.js` keeps its own `no-restricted-syntax` rule for a bare `window.*`, which replaces the one the kit's preset now brings. Typecheck (src and e2e), lint, unit tests, build, `opdk scan`, `opdk release check`, `site:check` and the e2e pass on it.
- **The unit tests are type-checked and linted** (B-233, B-235): `tsconfig.test.json` covers `src/**/*.ts` with the tests, and `npm run typecheck` runs it next to the build and e2e configs; `npm run lint` now reads every `src/**/*.test.ts` and `src/test/helpers.ts` (the stubs and factories under `src/test/` stay out) with the kit's rules, except `ui/sentence-case`, `prefer-window-timers` and `unbound-method`, which are off for tests only. 57 type errors and about 600 lint findings are fixed in the test files (typed helpers in place of `as any`, `@ts-ignore` and per-call casts); the test count is unchanged and no production file changed.

## [1.7.2] - 2026-11-13

### Changed

- **Integration tests inside a real Obsidian** (B-219): new `integration/` folder with smoke tests that run through `obsidian-integration-testing` against the installed Obsidian (`npm run it`), latest public and catalyst builds (`npm run it:matrix`), or an Android emulator (`npm run it:android`). It is a standalone project with its own `package.json` and lockfile, not a workspace: `npm ci` at the root and CI do not install it, and the `it*` scripts install it on demand. `npm run it:typecheck` and `npm run it:lint` check it. The folder needs Vitest 5: the library imports `inject` from `vitest` at the top of its global setup, which Vitest 3 rejects. The root was on 3 when the folder was added and is on 5 now (see the unit tests entry below). Playwright e2e keeps UI, IME and media.
- **E2E checks which Obsidian it tested** (B-221): set `OBSIDIAN_VERSION` to an explicit `x.y.z` and a test fails when the running Obsidian is another version; the version is added to the report as an annotation. Without it the installed Obsidian is used and only recorded. Channel aliases such as `public-latest` belong to `npm run it:matrix`. Since the move to the kit (below) this is the kit's check.
- **Build, scanner, unit config, e2e fixture and release come from [obsidian-plugin-dev-kit](https://github.com/Dimagious/obsidian-plugin-dev-kit) 0.1.0.** The `opdk` command is installed from the kit's `v0.1.0` tag; Snipsy's own settings are in `opdk.config.mjs` (defaults only today). Deleted: `scripts/build-css.cjs`, `build-vault.cjs`, `scorecard-check.cjs`, `e2e-setup.sh`, `version-sync.cjs`, `assert-versions.cjs`, `make-zip.cjs`, `release-audit.cjs`, `src/test/dom-polyfill.ts` and the e2e harness files `cdp-launch.ts`, `obsidian-install.ts`, `obsidian-version.ts`, `obsidian-windows.ts` and `remove-dir.ts` with their 23 unit tests. The recording scripts of the README demo stay, with one change: `scripts/record-demo.sh` no longer deletes `opdk-e2e-*` folders from the temp directory before a recording (the kit removes its own stale folders, and a glob on a shared prefix would also delete the live folders of another run).
- **The bundle is built for the browser platform, which changes `main.js` on phones.** `npm run build` is `opdk build`. esbuild used `--platform=node`, so it bundled the Node build of `yaml` (which reads `process`, `LOG_TOKENS`, `LOG_STREAM`, `emitWarning`); it now bundles the browser build. `main.js` goes from 227970 to 211090 bytes (gzip -c: 69512 to 64772), and the kit's Node-only check of the bundle, which the old `main.js` failed, passes. `styles.css` grows from 56661 to 56950 bytes: the rebuilt file carries the `.snipsy-expanded` change described below (and the comment on it), nothing else. Smoke-test the next release on a phone before shipping it. `build:vault` writes `main.js`, `styles.css` and `manifest.json` only: it no longer copies `docs/screens`, which nothing in the plugin reads. The `esbuild` devDependency is gone, the kit pins its own.
- **`npm run scorecard:check` is `opdk scan`; `npm run lint` is the kit's config with `--max-warnings=0` and now runs in CI.** The scan reports 0 findings in 285 tracked files, `integration/` included. `integration/global-setup.ts` loads `obsidian-integration-testing` with a dynamic import into `unknown` and a local interface, and the matrix runner is now `integration/run-matrix.mjs` (run with `node`, type-checked through `checkJs`, so the `tsx` devDependency of `integration/` is gone). Without that, a scanner that installs only the root dependencies saw the library as `any` (nine `no-unsafe-*` and `no-nodejs-modules` findings, which would lower the public scorecard). `it:typecheck` and `it:lint` pass; `it`, `it:matrix` and `it:android` were not run after the change. `eslint.config.js` is `obsidianPlugin()` from the kit plus `no-require-imports` as an error. The old gate's check for a bare `window.*` member (other than `window.open` and the timer functions) is not covered by the preset or by `opdk scan`, so it is an ESLint `no-restricted-syntax` error. `eslint-plugin-obsidianmd` 0.4.1 to 0.5.1 (its preset turned `ui/sentence-case` off; `eslint.config.js` sets it back to `error` for `src` with the strict `enforceCamelCaseLower` option it had before, and it reports nothing: all UI strings were already sentence case), ESLint 9 to 10 (the `eslint` override makes npm use it under the plugin too). Fixed because of it: the invalid-JSON error of the Text Snippets importer keeps the parser error as its `cause`, a `null` initialiser in the package details modal, the `moment` devDependency (obsidian brings it; the override stays), and the dotted underline of expanded text (B-176), which used `text-decoration: underline dotted` and is now a dotted bottom border because the scanner reports that value as partially supported. The underline sits slightly lower and has no offset, and the `border-radius` of the mark is gone (with it the dotted line curved up at both ends, so the flash now has square corners). Checked on a screenshot from the e2e fixture, not pixel by pixel.
- **Unit tests are on Vitest 5 and run in jsdom only where they need a DOM.** `vitest.config.ts` is `defineUnitConfig()`: 24 files run in jsdom with the kit's Obsidian DOM helpers (everything under `src/ui`, the clipboard test, the jsdom smoke test), the other 40 in node. 64 files and 1295 tests (1317 before, minus the 23 deleted harness tests, plus one for the error cause), in about 12 s as before. Coverage: lines 97.65 (was 98.00), statements 97.01 (98.00), functions 94.90 (96.88), branches 91.37 (94.15). The percentages moved because Vitest 5 counts statements, branches and functions differently (statements: 2449 now, 4110 before), not because tests stopped running; nothing was excluded and the gate is unchanged (90/80). Six test files that used `vi.fn().mockImplementation(arrow)` as a constructor (`Notice` and the community sections) use function expressions, which Vitest 5 requires. `jsdom` is 30, `vite` 8 and `@types/node` 22 now. lcov and html reports are kept.
- **The e2e harness is the kit's.** `e2e/fixtures.ts` is one `createObsidianTest` call, `playwright.config.ts` is `defineObsidianConfig()`. Each test still has its own Obsidian process, vault copy and user-data folder; the kit installs and trusts the build and waits for the plugin to load, where the old fixture pressed Escape on the trust dialog and slept 800 ms and 500 ms. Specs use `obsidian.openSettings`, `runCommand`, `editor().type/text/clear/compose` and `reload()`; Settings opens in the main window. `ime.spec.ts` keeps a raw CDP session for the uncommitted preedit. All 62 tests pass (6.1 min). The unreleased CDP launch mode (`E2E_LAUNCH=cdp`, `npm run e2e:cdp`, B-220) is removed with the old harness. `npm run e2e` builds first and skips `record.spec.ts` and the demo through `onlyWhen` (the demo runs with `SNIPSY_DEMO=1`, set by its npm scripts) instead of `--grep-invert`; `npm run typecheck` checks `src` and `e2e`. `@playwright/test` is `^1.62.0`, the kit's minimum. The `@electron/asar` devDependency is gone; only the deleted harness used it.
- **The README demo spec runs on the kit's fixture and follows the 1.13+ settings layout.** The recording is still Playwright's video of the Obsidian window, with Snipsy's overlays and narration pacing; `record-demo.sh` takes the `.webm` from the test's output folder. The spec waited for the pre-1.13 tab strip and failed on the installed Obsidian 1.14.5; the warm-up and the settings tour now walk the Snippets and Packages pages and the General and About groups. `npm run demo:rehearse` passes; `demo:record` was not run.
- **Releases are cut with `npx opdk release X.Y.Z`** (`--dry-run` first) in place of `version-sync.cjs`, a hand-pushed commit and tag, and `release:zip`. The tag is pushed first, the kit's workflow builds, attests and drafts the release with the CHANGELOG section as notes, and `opdk release` verifies the draft against a local build before it publishes and pushes the branch. `versions.json` is new (`{"1.7.1": "1.5.0"}`). `npm run release:check` runs the release check, scan, lint, typecheck, tests and the site check; `release:zip`, `release` and `release:audit` are gone. The tag workflow runs the unit tests before it calls the kit's.
- **CI calls the kit's `plugin-ci.yml`.** Lint (never run by the old CI), typecheck, tests, scan, release check, build and the bundle artifact come from it; the project site check and the Codecov upload (from the `snipsidian-coverage` artifact) are jobs of Snipsy's own. Runners are `ubuntu-24.04` and every action is pinned to a commit SHA. The zip is no longer built. GitHub Pages deploy when a release is published (or by hand), not when a tag is pushed.
- **E2E specs wait for what they assert instead of sleeping** (B-228): 21 of the 29 fixed `waitForTimeout` calls in the specs are gone. The picker specs call `ui.fillPickerFilter`, which waits until the list is shorter than the unfiltered one and the selected row shows the wanted trigger, so they no longer race the picker's 200 ms search debounce; the IME specs poll the editor text; the settings search specs rely on the result group's own `toBeVisible`; the undo specs poll for the undo to land; the leaf detach is polled through `obsidian.evaluate`. Eight fixed waits stay, each with a comment saying why: three 700 ms waits that open a new CM6 undo group (history grouping is decided by the time between edits), and five 300 ms waits behind "nothing happens" assertions (no delayed re-expansion after undo or Backspace, an open IME preedit left untouched). Nothing in the plugin changed.
- **E2E key presses are not macOS-only** (B-230): the 13 `win.keyboard.press("Meta+A" | "Meta+Z" | "Meta+V")` calls in the specs are `obsidian.press("Mod+...")`, which the kit maps to Cmd on macOS and Ctrl elsewhere. `Meta+` is the Windows or Super key off macOS, so these shortcuts could not work on Linux or Windows. Not run on Linux or Windows yet.
- **Electron is pinned to `44.10.2`** (B-231), like Garmy and Dashy, in place of `^39.8.3` (the lockfile resolved 39.8.10); Obsidian itself runs Electron 43. All 62 e2e tests pass on it. Same machine, same 62 tests: 39.8.10 took 500 s wall (38.2 s of test bodies, 1692 ms mean launch reported by the kit), 44.10.2 took 181 s (31.8 s of bodies, 1542 ms mean launch). The machine was busy with other work during both runs and the second also lost 21 sleeps (about 6 s of bodies), so treat the gap as an upper bound; the mean launch time, which the kit measures inside the test, moved by about 10 percent.
- **B-232: tests import the plugin type from the source.** Five unit tests imported the plugin type from the wrong `main`: `../../../main` and `../../../../main` resolved to the built root `main.js`, so the plugin was typed `any` there and the editor could not resolve it in a tree without a build. They now point at `src/main.ts` (`CommunityTab`, `PackagePreviewModal`, `EspansoSection`, `PackageSubmissionSection`, `TextSnippetsSection` tests). Tests only; `main.js` is unchanged.
- **B-234: five UI files back in the coverage gate.** The coverage gate takes back `BasicTab.ts`, `FeedbackTab.ts`, `SnippetsTab.ts`, `PackageSubmissionSection.ts` and `SnippetPickerModal.ts`, which had been excluded one by one since 1.1.7 while the totals with them in were above the thresholds (lines 92.4, statements 91.4, functions 91.7, branches 83.9 against 90, 90, 90, 80 over all of `src`). Only `SettingsTab.ts` and `PackageBrowser.ts` stay out, and the exclusion comment says why. Thresholds are unchanged.
- **B-235: a narrower lint ignore in `src/test/`.** The lint ignore for `src/test/` names only the fake Obsidian (`src/test/stubs/`) and the factories (`src/test/factories/`), and its comment no longer mentions the deleted DOM shim. The test files there (`site-check.test.ts` and the four `integration/` tests) are still not linted: the kit ignores `src/**/*.test.ts` and `tsconfig.json` excludes them, so that waits for type-checking the tests.
- **B-237: Dependabot.** Dependabot is on (`.github/dependabot.yml`), monthly and grouped like Garmy and Dashy: one pull request for the npm dev dependencies and one for the actions. The kit (`obsidian-plugin-dev-kit` in `package.json`, and its reusable workflows in `ci.yml` and `release.yml`) is ignored because its three pins move together by hand; TypeScript at 6.1 or later (outside the kit's peer range) and Electron majors are ignored too. `integration/` has its own lockfile and is not covered. The `@codemirror/state` and `@codemirror/view` pins are ignored too: they match `obsidian`'s exact peer versions and move with it.

### Removed

- **B-236: stray files and dead config.** Removed `lint-results.txt` (ESLint output from 1.0.0) and `styles.css.backup`, which nothing referenced, the `e2e/zz-*.spec.ts` exclude in `tsconfig.e2e.json` (no such file exists), and the `coverage` script, which was the same command as `test`.
- **B-240: unused pictures.** Deleted four unused pictures from `docs/screens/`: `basic.png`, `packages.png`, `snippets.png` (screenshots from 2025, before the settings redesign) and `espanso-demo.gif` (9.8 MB). Nothing in the README, the site, the docs, the scripts, the e2e specs or this file referenced them.

## [1.7.1] - 2026-11-09

### Fixed

- **Picker preview on small screens** (B-216): on a phone with little vertical room, the picker's preview is no longer cut off; the results list gives up height first.
- **Commands have icons** (B-215): "Insert snippet…", "Add snippet from selection" and "Open settings" showed a question mark when added to the mobile toolbar. They now show a text-cursor, a text-selection and a settings icon.
- Share a package (B-202): the submission validator rejected every approved catalog pack. It now accepts the catalog categories (`development`, `emojis`, `journaling`, `obsidian`, `research`, `symbols`, `utility`, `work`) and `&` in package names (other whitespace than a plain space is now rejected there), a failed strict-mode check always reports a reason, missing optional fields (category, tags, license, homepage) no longer warn, and the tag length limit is 30. The whole catalog now passes in default (strict) mode.

## [1.7.0] - 2026-10-28

### Added

- **Formatted date and time placeholders** (B-166): `{{date}}`, `{{time}}`, `{{date:FORMAT}}` and `{{time:FORMAT}}`, the same syntax as core Templates, formatted with Obsidian's Moment. Defaults are `YYYY-MM-DD` and `HH:mm`; an empty format (`{{date:}}`) uses the default, `[text]` escapes literals, unknown tokens such as `{{foo}}` stay as typed. `$date` and `$time` are unchanged. The values are resolved before the cursor marker, so `$|` after a long date still lands in the right place.
- **Highlight expansions and Backspace undo** (B-176): new opt-in setting under Expansion (off by default). With it on, the text a trigger just expanded into gets a dotted underline and a short flash (no flash with reduced motion). While the caret is exactly where the expansion left it, Backspace restores the trigger plus the separator you typed (`brb ` or `:brb,`) in one step, and the restored trigger does not expand again. Moving the caret, typing, deleting, undo or another expansion closes the window; edits above or below the expansion move the mark with the text. Several cursors never count, and no undo is offered when Enter ends the trigger and Obsidian continues a list or indentation. Backspace stays a normal Backspace otherwise, and Cmd/Ctrl+Z still restores the trigger after an expansion.
- **Placeholder cheat-line** (B-195): the Add snippet window and the inline Edit form show a one-line reminder of the available placeholders under the Replacement field, with a link to the README section.

### Fixed

- **Snippets with colons in the trigger can be fixed** (B-183): stored triggers such as `:smile:` or `emoji/:smile:` (written by older versions) can never fire, because `:` is a separator and the trigger cannot be typed as one word. Settings → Snipsy → Snippets now shows "N snippets can't be typed" with a **Fix triggers** button. It opens a preview of the renames (`:smile:` to `smile`, same group, replacement unchanged) and nothing is written until you apply. A rename is skipped and listed, never overwritten, when the new trigger already exists in any group, when two keys would become the same trigger (the first key in sort order wins), or when the result is empty or not a valid trigger (for example `a:b`, which cannot be typed either). Renamed triggers go through the install limits check, and a failed save restores the previous library. Nothing is migrated automatically.
- **Triggers expand again when the separator arrives through an input method** (B-191): on some setups (reported on Linux Wayland) every character, including the space after a trigger, is delivered as its own IME composition. The expander correctly never edits mid-composition, but it also never retried once the composition ended, so `brb ` stayed as typed. If a typed separator was skipped only because of composition, the expansion now runs once right after the composition ends (never while composing, and not for paste, undo or drop). On Wayland, `--ozone-platform=x11` is a workaround if triggers still do not expand.
- **Insert snippet now expands variables** (B-197): snippets inserted from "Insert snippet…" (with or without a selection) used to skip `$date`, `$time`, `{{date}}`/`{{time}}` (with formats), `$filename` and `$clipboard`, so `## $date $|` produced `## `. They now go through the same placeholder pipeline as trigger expansion. Over a selection the selection is inserted last and verbatim, so selected text containing `$date`, `$1` or `{{date}}` is never expanded. If the clipboard cannot be read, `$clipboard` becomes empty.
- **`$1` no longer leaks into the note** (B-192): when a snippet expanded from a trigger, or inserted from the picker with no selection, contained `$1` (for example `[$1](url)`), the literal `$1` was typed. Now the first `$1`..`$9` becomes the cursor when the snippet has no `$|` (`$|` wins when both are present) and the rest are dropped. A `$N` followed by a letter, digit or `_` (`$10`, `$1x`, `$1é`), or by `.` or `,` and a digit (`$1.50`, `$1,000`), and any `$N` inside a code block or inline code, stays as typed; `\$5` writes a literal `$5` (the backslash is dropped). A bare `$5` in a price is still a tabstop, so escape it. Inserting over a selection puts the selection at the first `$1`, and now also drops `$2`..`$9` instead of leaving them in the note; the selection itself is inserted verbatim.
- **Insert snippet no longer overwrites the wrong text** (B-199): if the note changed above the target while the picker waited for `$clipboard` (sync, another plugin), the wrap path replaced the captured positions and could overwrite unrelated characters. Wrapping a selection now requires the captured range to still hold the selected text; otherwise nothing is written and a notice says "Snippet not inserted: the note changed". Inserting with no selection falls back to the live cursor when the captured line no longer has the same text. Closing the picker after the insert can no longer raise an unhandled error if Escape already closed it.

### Changed

- **Espanso import always shows a preview** (B-186): like the Text Snippets import and the community package install, the Espanso import now opens the preview before writing, even when nothing conflicts. The triggers left out because another group owns them and the skipped forms and scripts are visible there, and Cancel writes nothing.

### Security

- **JSON import runs the per-entry checks** (S-014, B-177): the JSON import wrote keys without the trigger and replacement rules that Add snippet and the other import paths enforce, so a hand-edited file could add a bare `-` (fires on every list bullet), a trigger with `$` or spaces, a trigger over 50 characters or a replacement over 10,000 characters. Each key's trigger (the part after the group) and replacement now follow the Add snippet rules, plus the 50-character trigger cap of package install; rejected keys are listed with the reason in the preview and never written. In Replace all, an existing entry that the file holds under a rejected key keeps its current value instead of being deleted. Keys with leading or trailing colons (`:smile:`) are imported as-is so "Fix triggers" can rename them; a colon in the middle (`a:b`) is rejected. Inherited names such as `constructor` or `toString` are no longer treated as existing keys in the diff. There is still no count or total-size cap (S-010).

## [1.6.0] - 2026-10-08

### Added

- **Import from the Text Snippets plugin** (B-174): Packages page → "Text Snippets import" reads the saved snippets of `text-snippets-obsidian` (from `<config folder>/plugins/text-snippets-obsidian/data.json`, read-only) and installs them into a `text-snippets` group through the same plan, an always-shown preview and `validatePackageForInstall` gate as the Espanso import. Supports its configurable marker symbols: `$end$` → `$|` (extra ones removed), `$pst$` → `$clipboard`, `$nl$` → line break, `$tb$` tab stops removed with a note (with no `$end$`, the first one becomes the cursor `$|`). A ` : ` inside a replacement is kept (the original truncates there), the later of two equal triggers wins, the plugin's default sample snippet is skipped, and records Snipsy cannot take (no ` : ` separator, spaces or unsupported characters in the trigger, empty or oversized replacement) are skipped and listed with the reason instead of failing the import. Deliberate deviations from the original: a second `$end$` is removed (it left it as text), every `$pst$` is replaced, triggers are trimmed and a leading or trailing `:` is stripped, text after a second ` : ` is kept, and a snippet with both `$end$` and `$tb$` puts the cursor at `$end$` (the original jumped to the first tab stop).
- **Add snippet from selection** (B-175): new command that opens the Add snippet window with the replacement prefilled from the editor selection (newlines kept exactly; the command is hidden when nothing is selected). Saving uses the same validation and write path as Add snippet in Settings, then shows a "Snippet added" notice. The note is not modified.
- **Symbol triggers** (B-171): triggers may now use `- < > = + ~ * ^ | &` besides letters, digits, `:` and `_`, so `->`, `<=`, `>=`, `+-`, `<->`, `--`, `<<`, `>>`, `~=`, `=>` work as snippets. Matching is unchanged and still word-bound (separators are the same, `--` does not fire inside `---`). `/`, `\`, `$`, whitespace and separators stay forbidden (store-key shape, S-006). A lone `-`, `+`, `*`, `>` or `|` is rejected too: it would rewrite Markdown lists, quotes and tables (`--`, `->`, `>=` are fine). One shared charset (`TRIGGER_CHARSET_RE` in `engine/triggers.ts`) now drives the community submission check, the install gate and their error messages.

### Changed

- **Triggers can no longer contain `$`** (B-171/B-167): `$` now opens inline math, so a trigger with `$` could never expand. Existing snippets with `$` in the trigger stay in your library but stop expanding; rename them in Settings. Nothing is migrated automatically.

### Security

- **Replacement length is now capped when you add or edit a snippet** (S-013, B-179): Add snippet, Edit snippet and "Add snippet from selection" accepted replacements of any size, while package install and Espanso import already stop at 10,000 characters. They now refuse a longer replacement with "Replacement is N characters; the limit is 10,000" and write nothing. Editing the trigger or group of a snippet that is already over the limit still works as long as its text is unchanged; changing the text to a size over the limit is refused. Importing a JSON library is unchanged.

### Fixed

- **One duplicate trigger no longer cancels a whole import** (B-184): the Espanso import used to stop with "trigger name collision" if a single trigger already existed in another group. Now both importers (Espanso and Text Snippets) leave out only that trigger; it is listed as skipped with the group that already uses it (for example `already used in group "work"`), and the rest goes through the usual preview. If every trigger is already taken, you get "Nothing to import" and nothing is written. Installing a community package still refuses on a clash, as before.
- **A failed save no longer leaves an import half-applied** (B-181): when saving the settings failed after an import or package install, the "failed" message appeared but the new snippets stayed active in memory and were written by the next unrelated save. The previous snippets are now restored if the save fails, and the failure is shown as a notice, for the JSON import, restoring default snippets, the Espanso import, the Text Snippets import and community package installs.
- **The cursor now stays after the separator you typed** (B-182): after an expansion without a `$|` marker the cursor landed right behind the expanded text, before the space or punctuation you had just typed, so the next word got glued on (`brb then` became `be right backthen `, `x brb, y` became `x be right back y,`). It now sits after the separator, as if only the trigger had been replaced. Snippets with `$|` still put the cursor at the marker. Present since 1.0.6.
- **Snippets no longer expand inside math** (B-167): the `isInMath` guard was hard-coded to `false`, so triggers fired inside `$…$` and `$$…$$`. It now detects inline math (Obsidian/Pandoc rules: `\$` escaped, prices like `$5 and $10` are not math), multi-line and single-line `$$` blocks, and ignores `$` inside code.
- **A snippet with a hyphen in its trigger (e.g. an installed `--`) could not be edited in Settings** (B-171): `isBadTrigger` rejected `-` although the catalog validator accepts it. Also, triggers containing `$` are no longer accepted when you add or edit a snippet, and existing ones stop expanding because a `$` now opens math. Rename them in Settings; there is no data migration.
- Settings, modal and snippet-picker styles no longer use CSS features the community scorecard flags (`:has()` selectors and CSS masks). Settings and the snippet picker look the same. The one visible difference is the package-details list: its bottom fade now ends in the list's own background, so the border and corners stay visible instead of the whole box fading into the modal.

## [1.5.0] - 2026-09-29

### Changed

- **Settings use Obsidian's native declarative pages on 1.13+** (B-151/ADR-0007): `getSettingDefinitions()` now returns a real tree instead of a deliberate `[]` stub — "Snippets" and "Packages" are navigable pages (mounting the existing list/catalog UI unchanged), and General/About render as native declarative groups from the same row definitions the pre-1.13 tab strip uses. **Global settings search now finds Snipsy** — searching "prefix", "hotstring", "snippet", "trigger", "export", or "import" surfaces a Snipsy result, which the previous `[]` stub made impossible. "Espanso" and "catalog" are not searchable yet: Obsidian does not index the contents of the Packages page. Obsidian below 1.13 is unaffected: `display()` keeps rendering the same pill-tab strip (Snippets / Packages / General / About) as before, and General/About are now driven by the identical row definitions as the 1.13+ path so both versions show the same content and wording — including the About tab's version footer, now the last row of "More from the author". Three action-row names changed so a row's name alone says what clicking it does, since a 1.13+ action row renders as accent link text with no button: "Insert snippet" → "Set hotkey for Insert snippet", "Open settings" → "Set hotkey for Open settings", "General feedback" → "Send general feedback"; both hotkey rows now share one description convention, saying what clicking them does ("Opens the Hotkeys tab filtered to this command."). The Snippets/Packages page entries now describe their contents in full sentences ("No snippets" / "1 snippet" / "N snippets in M groups", with a "(K muted)" suffix when relevant; "No packages installed" / "1 package installed" / "N packages installed"). The Prefix character row also dims as a whole on Obsidian 1.13+ — Obsidian's own framework marks a disabled row `is-disabled` but ships no dimming CSS for a `control`/`action` row carrying it.

### Fixed

- **Filled settings groups (General, About, Packages) drew a second divider between every row on Obsidian 1.13, not just a stray arc on the first row** (B-162): Obsidian's own `.setting-group .setting-items` CSS already draws a divider between rows inside a native `SettingGroup`; our own `border-top` rule drew a second one on every row. The native-`SettingGroup` branch now draws no border-top of its own on any row, relying entirely on Obsidian's native divider; the pre-1.11 fallback branch (which has no native divider to lean on) keeps its own, zeroed only on the first row.
- **B-034: a YAML/JSON parse error could echo a slice of untrusted pasted text — including control characters, and without a length cap — straight into a `Notice`.** Espanso import (YAML parse errors, install-time validation errors, trigger-collision lists, and skip-summary trigger names), community-package install validation errors and trigger-collision lists, and the Import snippets (JSON) flow now sanitize error/name text (`src/shared/notice-text.ts`) before it reaches a `Notice`: control characters are stripped, newlines collapse to spaces, messages and individual names are length-capped, and a list of names caps at 5 with "(and N more)".

### DX

- **`e2e/fixtures.ts`'s `resolveSettingsWindow`** now returns a popout window only once it actually contains Settings content (checking `.vertical-tab-content-container` / `.vertical-tab-content` / `.setting-page`, not just a bare `about:blank` URL), and prefers any window other than the main one over a URL-based guess (B-160). New `ui.openSnippetsPage` fixture helper navigates into the "Snippets" declarative page on Obsidian 1.13+ (a no-op below 1.13, where it's already the landing tab) — used by the e2e specs that drive the snippet list.

## [1.4.0] - 2026-09-29

### Added

- **GitHub Pages website** (B-156), deployed on release tags via `.github/workflows/pages.yml`: `site/index.html` (single-file site) plus `robots.txt`, `sitemap.xml` and `llms.txt`. `scripts/site-check.cjs` gates broken images, dead anchors, stray `.claude` paths, typographic dashes and third-party requests, and now also runs in CI (`npm run site:check`); `scripts/assemble-site.cjs` copies `site/` to `_site/` and fills in `{{version}}`/`{{minAppVersion}}` from `manifest.json` at deploy time.
- **README rewrite**, leading with what Snipsy does, install steps, and a link to the new website.
- **"Website" row on the About tab** (B-048), linking `https://dimagious.github.io/snipsidian/` (live demo, screenshots, docs). Nothing in the plugin pointed at the website before this; the "View demo" button the backlog item referenced no longer exists in `src/` (removed with an earlier About/General restyle), so the approved intent lands as this row instead.
- **"More from the author" row on the About tab**, promoting the author's other plugin, Dashy (`dashsidian`): a one-line description plus an "Open in Obsidian" action (`obsidian://show-plugin?id=dashsidian`) and a "Website" link, same row weight and style as every other About row — no accent banner.

### Changed

- **UI redesign** (surface by surface), bringing every Snipsy screen in line with Obsidian's own settings pages (Editor, Hotkeys, Community plugins) instead of a bespoke bordered-card look:
  - **Tokens**: dropped the two Obsidian-1.13-undefined CSS variables (`--interactive-accent-translucent`, `--interactive-accent-rgb`) that were silently falling back to hard-coded purple/green/red; every accent/success/danger tint now derives from real Obsidian tokens (`--background-modifier-active-hover`, `--tag-background`, `color-mix()` on `--text-success`/`--text-error`).
  - **Settings shell**: the tab strip is now a small pill nav (`--background-modifier-hover` on the active tab, no accent underline) instead of an underlined-tab pattern; content is centred in the same ~700px column Obsidian's own pages use; no redundant per-tab page heading (the active tab button and the tabpanel's `aria-labelledby` already say where you are).
  - **General and About tabs**: sections now render as filled "group" containers (`src/ui/utils/setting-group.ts`, using Obsidian's real `SettingGroup` API on 1.11+, feature-detected at runtime, with a matching-headings-and-order fallback on older installs — the two branches nest their DOM differently, so each carries its own fill styling rather than sharing one) instead of hand-rolled bordered `.snipsy-about-row` cards. General's section order is now Expansion, Commands, Backup, Defaults (Expansion first — it's the only real preference); the Prefix-character row dims as a whole while the prefix toggle is off, not just its own glyph.
  - **Snippets tab**: the whole list (toolbar + groups) sits in one filled container; Select and Expand-all are now clickable icons with tooltips instead of text buttons; the group mute control is a real `ToggleComponent` instead of a bare checkbox easily confused with selection mode's select-all checkbox, and a muted group shows an "Off" flair; row/group Edit/Delete/Rename icons use the same clickable-icon treatment; a multi-line replacement preview shows embedded newlines as a faint `↵` marker instead of flattening them; bulk-bar Delete uses `mod-warning`.
  - **Add snippet modal**: title is "Add snippet" (matches the button that opens it); the Replacement field is a full-width, monospace, stacked textarea instead of a cramped control-column box.
  - **Packages tab**: the catalog renders as a group with a Refresh clickable icon next to the heading and a docked search filter; the install-conflict preview's summary reads as a sentence ("N new snippets, M conflicts.") with the bulk "Keep all current"/"Overwrite all" actions moved next to the "Conflicts" heading they act on, and the table is replaced by one card per conflict (key in monospace with a faint group prefix, current vs. incoming side by side, the per-row choice on the right) instead of centred `<th>` headers over left-aligned cells; package details show the same author/version/count fields as the catalog row, as "author · version · count"; tags render with Obsidian's own tag colours, and the scrollable snippet list fades at the bottom to hint there is more; Share-a-package and Espanso import both render as groups (same `setting-group.ts` helper), and their textareas are full width in both themes.
  - **Insert snippet picker**: looks like the Command palette / Quick switcher — a small caption title, a large borderless search input, no visible "Search snippet" label (kept as `aria-label`); instructions collapse to one quiet centred line, dropping "Click any snippet to insert" as obvious.
  - **Confirm/rename modals**: `ConfirmModal` gains a `danger` option mapped to `mod-warning` (delete group/snippet, bulk delete, uninstall package all opt in — previously accent-styled like any other confirm); the rename-group modal's title drops its trailing colon and its primary button says "Rename" instead of "OK".
  - **Import/diff tags**: `NEW`/`UPDATE`/`REMOVE` read as "New"/"Update"/"Remove" (sentence case, not all-caps).
  - **Mobile/narrow**: the Snippets tab toolbar wraps and rows stack (trigger/replacement on separate lines) under a container query on the tab panel, so the same layout applies to a narrow desktop Settings window and a phone-width client — the replacement column no longer disappears entirely at narrow widths.
  - Behaviour is unchanged everywhere except the items called out under Added above and Fixed below — every control that existed still exists and does the same thing (search, selection mode + bulk move/delete, expand all, group mute/rename/delete, inline edit, add snippet, packages install/uninstall/reinstall/refresh/filter/details/submit, Espanso import + conflict preview, prefix toggle + char, hotkey buttons, export/import JSON, restore defaults, reveal, feedback/bug links).

### Fixed

- **B-157: the snippet picker's selected row was unreadable in light theme.** `.snippet-item.selected` used the (Obsidian-1.13-undefined) `--interactive-accent-translucent` variable, which fell back to a hard-coded `rgba(125,103,255,.22)`, with the trigger text painted `--text-on-accent` (white) on top — since a single search result is always selected, the very first thing a user typed could be invisible. Now uses `--background-modifier-hover` + `--text-normal`, exactly Obsidian's own `.suggestion-item.is-selected`. Pinned with a source-CSS regression test (`src/styles/picker-tokens.test.ts`) since jsdom doesn't apply the external stylesheet.
- **B-155: `UIStateManager.setActiveTab`'s save was a bare `void this.persist()`** with no rejection handling — a failed save on tab switch was an unhandled promise rejection with zero user-facing signal, unlike the debounced group-open save next to it which already caught and logged. Now `Promise.resolve(this.persist()).catch(...)` with the same `console.error("[snipsy] failed to save active tab", err)` shape; the tab still switches either way (the in-memory state update never depended on the save).
- **B-047: "Reveal data file" was shown on mobile, where it can only fail** ("File manager access is only available on desktop"), **and desktop failures showed internals jargon** ("Electron shell not available") **with no path the user could act on.** The row no longer renders at all on mobile (`Platform.isDesktop` guard). On desktop, a failure now shows a plain-language notice — "Could not open the file manager." — plus the computed data-file path and a Copy path button when a path was successfully computed; the original error still goes to the console with context either way.
- **B-153: sentence-case scanner warnings plus two em dashes in UI copy.** The About tab's "About Snipsy" heading is gone (the tab already says "About"). Reworded to pass `eslint-plugin-obsidianmd`'s `ui/sentence-case` rule and drop the em dashes: the Espanso import section's heading, intro, group-name and YAML-paste placeholders and result line, and the General tab's "Open settings" and "Restore default snippets" descriptions.

### DX

- **E2E harness opens Settings through the API** (B-158). On Obsidian 1.13.7, `Meta+,` no longer opened Settings from the test harness and Settings renders in a separate window, so 14 specs timed out before reaching plugin code. `e2e/fixtures.ts` gains `ui.openSettings` / `ui.resolveSettingsWindow`, and the canary, commands, delete-flow, edit-flow and settings specs drive the resolved Settings window. Full suite green again (42 passed).
- **CI moved off the deprecated Node 20 Actions runtime.** All workflows now use `actions/checkout@v7`, `actions/setup-node@v7` (Node 22), `actions/upload-artifact@v7`, `codecov/codecov-action@v7`, `actions/attest-build-provenance@v4` and `softprops/action-gh-release@v3`. Inputs are unchanged; the majors mainly switch the action runtime to Node 24. `release.yml` is only exercised on the next tag.
- **`src/ui/utils/setting-group.ts`** wraps Obsidian's `SettingGroup` (>= 1.11.0, feature-detected at runtime against the live `obsidian` module rather than a version check) with a hand-built fallback (a heading `Setting` row + a `.snipsy-group.snipsy-group-fallback`-classed container of plain `Setting` rows) for older installs — same headings, same order as the native branch, though not the same DOM nesting: native `SettingGroup` nests its heading *inside* the `.setting-group` wrapper (so Obsidian's own CSS fills only the rows body, not the heading), while the fallback keeps its heading as a standalone sibling row, filled via `main.css` instead — `minAppVersion` stays at 1.5.0. Both branches are covered directly (`setting-group.test.ts`, including the fallback branch via a mocked `obsidian` module with `SettingGroup` stripped).

## [1.3.2] - 2026-08-05

### Fixed

- **Scorecard-rule parity with `eslint-plugin-obsidianmd` 0.4.1** (the public scanner moved off 0.1.x and the Review score dropped to "Satisfactory" against 1.3.1). `obsidianmd/prefer-window-timers` flipped direction in 0.4.x — timers must now use `window.setTimeout`/`window.clearTimeout` instead of `activeWindow.*` (popout windows never actually needed the `activeWindow` prefix for timers specifically, only for DOM/document access) — flipped at all 7 call sites (`ui-state.ts`, `SnippetPickerModal.ts`, `SnippetsTab.ts`, `BasicTab.ts`). The per-group enable/disable toggle's `change` handler in `SnippetsTab.ts` was a bare `async` function passed straight to `addEventListener` (`@typescript-eslint/no-misused-promises`) — extracted to a named `setGroupEnabled` method, called via `void`, with the same try/catch-and-Notice error surfacing already used elsewhere in the file, so a failed save is reported instead of becoming an unhandled promise rejection.
- **`UIStateManager`'s debounced group-open save could produce an unhandled promise rejection.** `setGroupOpen`'s 250ms-coalesced save (`ui-state.ts`) called `void this.persist()` with no rejection handling, unlike the direct toggle path in `SnippetsTab.setGroupEnabled`, which already wraps its save in try/catch. A failed `saveSettings()` on that timer fired detached from any caller, so in a real vault a save failure here was a silent unhandled rejection, not just a Notice miss. Caught and logged (`console.error("[snipsy] failed to save group state", err)`) instead of left to escape. Found via a CI-only flake (2 unhandled rejections from a test's rejecting `saveSettings` mock still wired when the debounce timer later fired) — fixed at both the production call site and the two tests that left the timer pending past their body.

### DX

- **`getSettingDefinitions()` on the settings tab** (0.4.1's `obsidianmd/settings-tab/prefer-setting-definitions`, which flags `PluginSettingTab` subclasses missing the method — new in Obsidian 1.13). Implemented but deliberately returns `[]`: a non-empty return makes Obsidian 1.13+ stop calling `display()` entirely and render the tab declaratively instead, and this plugin's whole tab strip (Snippets / Packages / General / About) lives inside `display()` — only General's scalar fields would map to real `SettingDefinition`s, so shipping those alone would silently delete the other three tabs for anyone on Obsidian 1.13+. `minAppVersion` stays at 1.5.0; a full `type: 'page'`-based migration covering the whole tab strip is tracked as a follow-up, not attempted here.
- Bumped `eslint-plugin-obsidianmd` to `^0.4.1` and the `obsidian` typings package to `^1.13.1` (dev-only; `main.js` still externalizes `obsidian` at build time, no runtime effect). `obsidian@1.13.1` exact-pins peer versions of `@codemirror/state`/`@codemirror/view`, so those two devDeps are now pinned to the exact `6.5.0`/`6.38.6` obsidian requires (down from the caret ranges `^6.5.2`/`^6.38.2`) — this keeps `npm ci` resolvable without `--legacy-peer-deps`; `@codemirror/*` is still externalized at build time, so the pin has no bundle-size or runtime effect. `eslint.config.js` adds the new rules the scanner now runs (`prefer-window-timers`, `settings-tab/prefer-setting-definitions`, `@typescript-eslint/no-misused-promises`) and ignores dirs outside `tsconfig`'s `include` (`src/**/*.ts` only) that the type-aware rules can't parse (`.obsidian-unpacked/**` — local/untracked vault artifacts — plus the git-tracked `e2e-vault.pristine/**`, `e2e/**`, `playwright.config.ts`, none of which ship in `main.js`) so `npm run lint` is green again instead of drowning in ~40k errors from unpacked vault/build artifacts. `scripts/scorecard-check.cjs`'s local mirror of the scanner flips its timer-pattern direction to match and adds a presence check for `getSettingDefinitions(` on the settings tab.

## [1.3.1] - 2026-08-05

### Fixed

- **The Expansion section now matches the plugin's card style instead of floating as raw Obsidian `Setting` rows** (B-150). Commands/Backup/Defaults on the General tab render as bordered `.snipsy-about-row` cards; the Expansion section (prefix toggle + prefix-char dropdown) dropped `new Setting(container)` items into that same container, and Obsidian's own `.setting-item` chrome (its own padding/typography/borders) made the two rows look like alien blocks bolted onto the card list. Both rows now use the same card-row shell as everything else, with a real `ToggleComponent`/`DropdownComponent` mounted into the row's action slot instead of a button. Behavior unchanged — toggle still writes `expansion.requirePrefix`, dropdown still writes `prefixChar`, dropdown still disables with the toggle off. Mount tests updated to the new DOM, plus a new consistency-guard test asserting both rows carry `.snipsy-about-row` and no `.setting-item`.
- **"Export snippets" is no longer a silent no-op on mobile** (B-144). The blob-anchor `<a download>` trick `BasicTab.exportJson` used doesn't work in iOS WKWebView (and other mobile WebViews) — nothing happened, no error, no Notice. On `!Platform.isDesktop` the export now writes into the vault root instead (`snipsidian-snippets.json`, retrying once with a timestamped name on a collision), with a clean Notice either way; if the vault write fails twice, it falls back to the system clipboard. Desktop's download path is unchanged. 5 new mount tests (desktop unaffected, vault write + Notice, collision retry, clipboard fallback, both-fail honest failure Notice), all failing red against the pre-fix code.
- **Install/reinstall/import Notices no longer overclaim the count when the user kept some or all conflicts as-is.** `PackageBrowser.applyResolvedInstallation` and `EspansoSection`'s conflict path both reported the full pack size regardless of what the user actually chose in the conflict-preview modal — a "Reinstall, keep everything" run said "Installed N snippets" when zero snippets changed. Both now derive the count from the diff plus the resolved choices (`core/install-plan.countAppliedChanges`: every added entry, plus every conflict whose resolved value differs from what was already stored); an all-kept reinstall/re-import now shows an honest `No changes — "<name>" already matches your library` Notice instead. New tests on the pure counter plus mount-level assertions on both install paths (all-kept, all-overwritten, and mixed added+kept scenarios).
- `ConfirmModal`'s message now respects the `\n\n` paragraph breaks callers already write into it (e.g. the "…this cannot be undone." line in the Snippets-tab and Packages-tab delete/uninstall confirmations) — added `white-space: pre-wrap` on `.confirm-message`, which had no rule at all and was collapsing every deliberate line break into one run-on sentence.
- README's "How expansion works" section no longer overclaims `$1`/`$2` as Tab-navigable tabstops — they're picker-preview highlighting, and `$1` receives the selected text when wrapping a selection with a snippet; there is no Tab-navigation anywhere in the engine.
- "Set hotkey" now prefills the Hotkeys tab's search box with the command's display name (the established community pattern) instead of only scroll-hunting for an undocumented `data-id` attribute — on a miss, the user used to land on the full, unfiltered command list with no clue which row was meant. The scroll-into-view stays as a best-effort addition on top.

### Changed

- **Unified the grouped-install pipeline** (B-140). `EspansoSection` used to hand-copy `PackageBrowser.installPackage`'s validate → collision-filter → diff → preview → write sequence, and the two copies had already diverged — this is exactly the duplication shape that produced S-009 (a security gate added on one path only). Both now call one shared, pure planner (`core/install-plan.planGroupedInstall`). **User-visible semantics change:** Espanso's stricter same-key collision check is gone — re-importing a snippet you'd previously edited at the same grouped key now goes through the same conflict preview (keep current / overwrite) that community packages already use, instead of a hard "trigger name collision" refusal. The cross-group hard-refusal (the same bare trigger living in a *different* group with a *different* replacement) is unchanged on both paths. 6 new boundary tests on the planner pin the reconciled semantics (same-key-any-value never collides, cross-group-different-value always does, cross-group-same-value never does), plus a dedicated red→green regression test on the Espanso side proving the old stricter behavior is gone.

### DX

- **Wiring tests for the two most destructive, coverage-excluded UI surfaces** (B-142). `SnippetsTab.ts` bulk delete/move and `PackageBrowser.ts` install/uninstall/reinstall had well-tested pure logic underneath but zero net on the click→plan→write wiring itself — precedent for exactly this class of bug: B-118 and B-017 both shipped through gaps like this. New mount tests drive the real selection-mode UI (bulk delete/move, including a cancel-writes-nothing case) and the real package-row click flow (install/uninstall/reinstall, including the B-135 keydown-hijack guard). Both files stay coverage-excluded — they're large render trees with plenty of untested surface left — but the vitest.config.ts comments now point at this landing instead of a stale "follow-up" claim that didn't exist anywhere in the backlog.
- **Dead-code sweep** (B-143). Removed `loadDynamicCommunityPackages` (`services/community-packages.ts`) — a vault-backed loader that was unreachable in production (its only caller always passed a `plugin`, so the router's fallback branch never ran outside tests) and carried the repo's only `process.env.NODE_ENV === 'test'` sniff. `loadAllCommunityPackages`'s `plugin` parameter is now required and the dead branch is gone; `community-cache.ts` and `community-packages.ts` no longer need a coverage exclusion (both are 100% covered by their existing suites now that the untestable dead path is gone). Also deleted: `src/catalog/builtin-markdown.yaml` (zero references anywhere in the repo), `src/app/settings-tab.ts` (a one-line re-export with zero importers), and `src/importers/espanso.ts` (a duplicate one-line re-export of `src/packages/espanso.ts`, also with zero production importers) — each removed alongside its own now-pointless test file.
- `src/test/factories/editor.ts`'s `MockEditor.replaceSelection` now delegates to `replaceRange` instead of splicing multi-line replacement text into a single line verbatim — the old version could produce a "line" that itself contained `\n` characters, an editor state no real Obsidian document can be in. One unit test in `obsidian-editor.test.ts` that had been asserting that impossible geometry now pins the real, line-split result instead.

## [1.3.0] - 2026-08-05

The "writing-safety" batch: the only organic user signal this project has received (issues [#55](https://github.com/Dimagious/snipsidian/issues/55)/[#56](https://github.com/Dimagious/snipsidian/issues/56)) is "Snipsy fires when I didn't mean it to." This release attacks that from three angles — an opt-in prefix mode, per-group muting, and honest Espanso-import reporting — plus closes the change-source gap the 1.2.1 audit flagged on the expansion hot path.

### Added

- **Opt-in trigger-prefix mode** (B-137). A new "Expansion" section on the General tab: "Require a prefix before triggers" toggle (off by default) + a `:`/`;` dropdown. With it on, `todo` stays plain prose and only `:todo` (or `;todo`) expands — the prefix is consumed by the replacement, stored trigger keys stay bare, and packs/imports/picker are untouched (no migration). One global mode, deliberately no per-snippet opt-out. The Add-snippet modal's Trigger field no longer teaches the misleading `:hello` convention while silently storing a bare word; it now shows a live "Will expand when you type: …" hint (prefix-aware) whenever normalization changes what was typed. 12 new engine boundary tests in `match.test.ts` (prefix consumption geometry, double-prefix, wrong prefix char, the 64-char lookback edge, the Enter-separator path, the full mode-off regression suite unaffected) + 23 mount tests across `BasicTab.test.ts` (toggle/dropdown wiring, 7) and `Modals.extra.test.ts` (hint computation + rendering, 16).
- **Per-group enable/disable** (B-138). A toggle on each group's header in the Snippets tab mutes a group without the destructive uninstall/reinstall round-trip — disabled means the group's snippets neither expand nor appear in the snippet picker, though they stay visible (dimmed) and editable in the Snippets tab itself. Additive `disabledGroups: string[]` on settings; `getDict`/`getAllSnippetsFlat` skip disabled groups, with the trigger-collision winner correctly falling through to the next candidate group rather than just vanishing. Deleting a group cleans up its `disabledGroups` entry too. 18 new tests: 9 store-boundary (`snippets.test.ts`) + 9 mount (`SnippetsTab.test.ts`, including the toggle round-trip and the accordion-doesn't-also-collapse guard).
- **Espanso import now reports what it can't map, instead of silently corrupting it** (B-139). `espansoYamlToSnippets` returns `{ snippets, skipped }` — matches using forms, shell/script/choice variables, regex triggers, case propagation, image matches, or markdown/html-only content used to import as literal `{{broken}}` text with zero indication anything was wrong; they're now skipped with a specific reason, and the Espanso import section surfaces a summary ("N imported, M skipped: trigger1, trigger2, trigger3, … — use forms/scripts Snipsy doesn't support") both as a status line and, for conflicting imports, inside the confirm modal. Three free-win mappings apply before anything is judged unsupported: Espanso's `$|$` cursor placeholder → `$|`, `{{clipboard}}` → `$clipboard`, and a single plain `date`-type variable → `$date`/`$time`. A pack that resolves to nothing importable shows a clear "Nothing to import" message and writes nothing. 24 new tests in `espanso.test.ts` (every skip reason, both free-win mappings, mixed/all-skipped/zero-skip partitioning) + 5 new mount tests in `EspansoSection.test.ts`.

### Changed

- **The expansion hot path now gates on genuine typing, not "any document change"** (B-149, folds in B-141). `cm6-bridge.ts` used to react to every `workspace.on("editor-change")` event with no check of where the change came from — undo, redo, paste, drag-drop, and another plugin's programmatic edit all looked identical to "the user just typed a separator." It's now a registered CM6 `EditorView.updateListener` extension that only attempts expansion when a transaction's `userEvent` annotation indicates real typing (character input or Enter/newline insertion) and the view isn't mid-IME-composition. **Behavior changes as a result, by design:** pasting text that ends in `trigger ` no longer expands it; undo/redo never re-triggers an expansion; typing while composing IME input (CJK languages) never dispatches an edit mid-composition. The gate predicate is a pure, independently-tested function (`change-source-gate.ts`, 23 tests) extracted specifically so "fire or not" is verifiable without a real CM6 view. New e2e coverage in `expansion.spec.ts`: undo-after-an-Enter-triggered-expansion (mirrors the existing space-separator case), paste-ending-in-a-trigger does not expand, and a backspace that merges lines does not phantom-expand a trigger sitting at the end of the previous line.

## [1.2.1] - 2026-08-05

Patch batch from the post-1.2.0 improvement audit (four parallel review agents; synthesis in the repo brain), shipped via the new maker/checker workflow. Headline discovery: repairing the dead local e2e infrastructure immediately exposed B-148 — Enter-terminated triggers had silently stopped expanding on Obsidian 1.12.7.

### Fixed

- **Add-snippet modal no longer discards what you typed on a validation failure** (B-133). The Add handler called `onConfirm` and then unconditionally closed the modal — real validation (bad trigger characters, a duplicate trigger, a cross-group collision) runs downstream in `planAddSnippet`, so any failure there closed the modal anyway and threw away the trigger and a possibly multi-line replacement. `onConfirm` now reports success or failure back to the modal; it only closes on success and shows the reason inline otherwise, matching the inline-edit form's existing stay-open-on-failure behavior. 3 new mount tests in `SnippetsTab.test.ts` (invalid trigger, cross-group collision, valid input) — the first two fail red against the pre-fix code (verified via `git stash`).
- **Snippet picker no longer overflows phone-width screens; removed CSS for a class nothing ever applied** (B-134). `.snippet-picker-modal { min-width: 520px }` forced the picker wider than an iPhone viewport, breaking the plugin's headline mobile flow (`isDesktopOnly: false`). A separate viewport cap had been designed on a `.snipsy-picker` class, but no TypeScript ever added that class — dead CSS since it shipped. Folded the intent into the live rule instead (`min-width: min(520px, 100%)`, viewport-bounded `max-width`) and deleted the dead `.modal.snipsy-picker` block. The keyboard-navigation hints row ("↑/↓ to navigate…") is now hidden under `@media (pointer: coarse)` — meaningless on touch. Mount test pins that the modal element still carries the class the CSS targets.
- **Keyboard users can install/uninstall community packages again** (B-135). A package row's `keydown` handler called `preventDefault()` + opened the details modal on Enter/Space with no check of the event target. Keydown bubbles up from the row's inner Install/Uninstall buttons regardless of their click handlers' `stopPropagation()` (that only stops `click`), so tabbing onto Install and pressing Enter had the row cancel the browser's native button-activation default action before the button's own handler ever ran — install silently never fired and details opened instead. The keydown decision is now a small pure, exported `shouldOpenPackageDetailsOnKeydown` (guards on `event.target === row`) so the hijack case is unit-tested without mounting the network-backed component; `PackageBrowser.ts` has no other tests and stays coverage-excluded. 4 new tests in `PackageBrowser.keydown.test.ts`, failing red pre-fix (verified via `git stash`).
- **`$clipboard` expansion can no longer land on the wrong line** (B-136). `tryExpandAtSeparator` snapshots the trigger's line, then `await`s `expand(...)` — a real await when the replacement contains `$clipboard` (`readClipboard` hits `navigator.clipboard`). The old `applyEditPlan` re-read `editor.getCursor()` *after* that await and applied the edit to whatever line the cursor was on by then, so pressing Enter or clicking elsewhere during a slow clipboard read corrupted unrelated text. The target line is now captured before the await and threaded through explicitly; a cheap staleness guard also skips the edit if the trigger text at the captured range no longer matches what the plan expected (e.g. a fast backspace-and-retype during the same window). 2 new tests in `obsidian-editor.test.ts` with a deferred `readClipboard` promise, both failing red pre-fix (verified via `git stash`).
- **Expansion no longer silently no-ops when Enter is the separator** (B-148, regression exposed by B-146's e2e repair). On current Obsidian/CM6, pressing Enter right after a trigger reports the cursor at column 0 of the brand-new line, not at the end of the line the trigger lived on — `tryExpandAtSeparator`'s `if (cursor.ch === 0) return;` guard silently swallowed every Enter-terminated trigger (`e2e/expansion.spec.ts`'s pre-existing B-109 spec caught this the first time it actually ran). The function now recognizes cursor-at-column-0-of-a-later-line as "the line break is the separator" and checks the end of the *previous* line for the trigger. `makeExpandInput`/`makeContext` gained optional `line`/`ch` overrides (default to the live cursor, so every other call site is unaffected) so the fenced-code/frontmatter/inline-code context checks evaluate against the line the trigger actually lived on. 3 new unit tests in `obsidian-editor.test.ts` (expands on Enter, no-ops on a non-trigger previous line, still no-ops at column 0 of the first line), failing red pre-fix (verified via `git stash`); `e2e/expansion.spec.ts`'s B-109 spec now passes for the first time this can be confirmed.
- **Async `$clipboard` expansion no longer teleports the cursor away from wherever the user moved it** (B-147). `applyEditPlan`'s `setCursor` repositioned unconditionally after the text edit — including when the user had navigated to a different line during the clipboard `await` (B-136 already stopped the *text* from landing on the wrong line, but the cursor jump remained). It now reads the live cursor before the edit and skips the reposition — never the text edit itself — when the user is no longer on the captured line. This is also what makes the B-148 Enter-as-separator fix leave the cursor where Enter put it (a new, later line) instead of yanking it back onto the line above. Extended the B-136 regression test in `obsidian-editor.test.ts` with a cursor-position assertion, failing red pre-fix (verified via `git stash`).

### Tests

- **Undo-after-expansion verified NOT to be a trap — pinned as a green e2e contract** (B-132, unblocked by B-146's e2e repair). The theoretical risk: the expansion hot path decides purely from document state (cursor position + last-typed character) with no check of whether an `editor-change` came from real typing vs. undo/redo/paste, so undoing an expansion could look identical to a fresh trigger+separator keystroke and re-expand instantly. Verified empirically once e2e could actually run: CM6 groups the plugin's programmatic `replaceRange` into the *same* undo transaction as the triggering keystrokes (when they land within its history-grouping window), so a single Cmd+Z undoes the typed trigger and its expansion together, atomically — the "trigger present, not yet expanded" intermediate state the trap would need is never actually visited. `e2e/expansion.spec.ts`'s B-132 spec (rewritten around this finding — an anchor line + a wait past CM6's grouping window give undo a deterministic single step to land on) is green on repeated runs. No source change was needed; the change-source guard considered in the original plan is not required.

### DX

- **`electron` devDependency bumped `31.7.7` → `39.8.3` to match Obsidian's bundled runtime** (B-146). Local e2e was dead: the installed Electron binary had a stale/invalid code signature (SIGKILLed on launch — `com.apple.provenance` only in its `xattr`, most likely from a macOS update) and, independently, was three majors behind Obsidian 1.12.7's bundled Electron 39.8.3. A fresh `npm i -D electron@39.8.3` replaces the binary and closes the version gap. Dev-only dependency — no runtime/bundle impact. Restores the entire local e2e suite (previously 100% blocked); see the B-132/B-148 entries above, both only findable once this was fixed.

## [1.2.0] - 2026-08-05

The default-snippets release, driven by the first two user-filed issues in the repo ([#55](https://github.com/Dimagious/snipsidian/issues/55), [#56](https://github.com/Dimagious/snipsidian/issues/56)): deleting a default snippet now sticks (B-130), the shipped set is a single deletable "Defaults" group with a restore button (B-131). Also folds in the June security-hardening audit (S-008/S-009/S-011).

### Added

- **Default snippets now ship as a deletable "Defaults" group, with a restore button** (B-131, follow-up to [#56](https://github.com/Dimagious/snipsidian/issues/56)). New installs seed the built-in snippets under `defaults/<trigger>` instead of loose ungrouped keys, so the whole shipped set is visible as one group in the Snippets tab and removable with a single delete-group action — writers who don't want `now`/`today`/`bold` expanding on common words can drop them all at once (and, since B-130, that decision sticks). A new "Restore default snippets" row in the General tab brings deleted defaults back: additive-only (a trigger name that already exists in any group is skipped, nothing is overwritten), gated through `validatePackageForInstall` like every other write path into `settings.snippets`. Existing users are untouched — their current keys stay exactly where they are. 17 new tests: 9 store-boundary tests on the grouping/restore-plan logic, 5 mount tests on the General-tab flow (including the validation-gate wiring), plus updated seed tests.

### Fixed

- **Deleted or renamed default snippets no longer resurrect on restart** (B-130, [#55](https://github.com/Dimagious/snipsidian/issues/55), [#56](https://github.com/Dimagious/snipsidian/issues/56)). `loadSettings` re-merged `DEFAULT_SNIPPETS` into the stored snippet map on every launch, so deleting `now`/`today` (via the settings UI or by editing `data.json` directly) silently undid itself on the next open, and renaming a default (e.g. `note` → `notes`) brought a copy back under the original trigger. Defaults are now seeded exactly once — on first install, when `data.json` has no snippets map yet — and persisted immediately; after that the user's stored map is the single source of truth. Side fix in the same code path: `loadSettings` used to drop every non-`snippets` field from `data.json` on load (`ui.groupOpen`, `ui.activeTab`, `communityPackages.cache` reset on every restart); saved fields are now carried through. 5 new regression tests (delete-survives-reload, rename-does-not-duplicate, first-install seed + persist, saved-map-as-is, non-snippet fields preserved).

### Security

- **Engine hot-path no longer phantom-matches inherited prototype keys** (S-008). `findTrigger` decided "is this a known trigger?" with `dict[trigger] === undefined`, which resolves inherited `Object.prototype` members — so typing an everyday word like `constructor`, `toString`, `valueOf`, `hasOwnProperty`, `isPrototypeOf` or `__proto__` before a separator reported a phantom match. `expand` then read `dict[trigger]` (a function / the prototype object), called `.replace` on a non-string, and threw a `TypeError` on every such keystroke — caught and logged by the `cm6-bridge` boundary, so the visible symptom was console-error spam and a dead keystroke rather than a crash. No malicious input required; a Snipsy user (often a developer taking code notes) hits it by typing "constructor ". Fixed with `Object.prototype.hasOwnProperty.call(dict, trigger)` — the read-side counterpart to the write-side defence already in `ui/utils/group-utils.ts` (S-004). Regression tests in `engine/match.test.ts` (phantom-match rejected for six prototype names; a real own `toString` snippet still matches) and `engine/expand.test.ts` (resolves to null, no throw).
- **Espanso YAML import now enforces the install-time limits** (S-009). The community-package install path gates on `validatePackageForInstall` (count ≤ 500, replacement ≤ 10000 chars, total ≤ 2 MiB, trigger charset), but `EspansoSection` — which imports YAML *pasted from an untrusted source* — wrote straight to `settings.snippets` with no limit at all, nullifying the entire limit system on this write path (the most likely real bypass per the audit brief). Now the parsed bare-trigger map is run through `validatePackageForInstall` before the diff/write, rejecting oversized replacements, count-cap overruns, and `/`-bearing or otherwise malformed triggers with a Notice and no mutation. Regression tests in `EspansoSection.test.ts`.
- **GitHub Contents-API listing entries are shape-checked before use** (S-011). The directory-listing JSON was parsed and cast to `GitHubContentEntry[]` on trust; a malformed or spoofed `api.github.com` response (entry missing `name`, or a non-string `name`) made `f.name.endsWith(...)` throw a `TypeError` *outside* the surrounding `JSON.parse` try/catch, so one bad entry rejected the whole community-pack load instead of failing gracefully. The filter now validates `name`/`download_url` are strings before touching them (download URLs are still allowlist-checked in `fetchAndParsePack`, S-005). Regression test in `community-packages.test.ts`.

Audit also reviewed, no code change: JSON-backup import limits (S-010 — deliberately *not* count-capped, since a user's own backup can legitimately exceed 500 snippets; the S-008 read-guard neutralises the dangerous-key runtime risk and `isRecordOfString` already rejects non-string values); `$clipboard` auto-read on expansion (S-012 — privacy note: an imported snippet containing `$clipboard` silently pulls the clipboard into the note when expanded; the literal `$clipboard` text is visible in the install diff preview, so flagged for documentation rather than a behaviour-changing gate); ReDoS on the per-keystroke path (clean — `findTrigger` is a bounded character walk, placeholder substitutions are linear); `github-issue-url.ts` (clean — `URLSearchParams` encodes user content, host is a constant).

## [1.1.8] - 2026-05-22

UX hotfix for a latent group-accordion bug surfaced by a user the day 1.1.7 shipped. Single-PR mini-release rather than waiting for a batch, because the bug effectively hides the entire snippet library from anyone who doesn't pixel-hunt for the 14×14 chevron icon.

### Fixed

- **Group accordion now expands when the title or count is clicked, not only the tiny chevron** (B-124). Latent since the original group-header layout — CSS had `cursor: pointer` on the whole `.group-header` (visually promising "I'm clickable") but the click handler was scoped to the 14×14 chevron button only. Users (correctly) tried to click the group title or the count badge and nothing happened. Reported by a user against 1.1.7 with the symptom "Group exists with 17 snippets but doesn't open" — the entire library was effectively inaccessible from the UI for anyone who didn't pixel-hunt for the chevron. Fix moves the click handler to the entire header div; the chevron stays as the AT-accessible affordance + visual rotate indicator (keyboard activation on the button bubbles to the header listener). Action buttons inside the header already had `stopPropagation()` so they don't double-toggle. 4 new regression tests cover: title click, count click, chevron click (keyboard activation path), and the rename-button-does-not-collapse invariant.

## [1.1.7] - 2026-05-21

Quality pass. A11y umbrella (ARIA labels, focus rings, live regions) closed; `services/community-packages.ts` split into focused modules; install-plan-pattern extended from 1.1.6 to add/edit/delete snippet flows; community-packages fetch parallelised; `findTrigger` lookback capped against pathological lines; nine UX-polish bugs fixed across Espanso import, group rename, delete-group confirm, submit-popup-blocker, bulk-select flicker; the `src/ui/**` coverage exclusion lifted (coverage 88% → 95% lines on real-code). Two late additions: a B-118 mobile fix that stops a transient GitHub failure from pinning a blank Packages tab for 24h, and a scorecard regression-gate (`npm run scorecard:check`) wired into CI + `release:check`.

### Fixed

- **Scorecard regression closed: domain-assembly + bare `window.setTimeout`** (B-063 + drift cleanup). Between 1.1.5 and 1.1.6 the public scorecard at community.obsidian.md/plugins/snipsidian dropped from 94% to 91%. Two issues: (1) `FeedbackTab.ts` still had `["forum", "obsidian", "md"].join(".")` to "hide" the forum URL from compiled bundles — a useless workaround (scrapers evaluate `.join()` at runtime) that the scanner flagged as "Plugin assembles domain names at runtime from split/joined parts." Replaced with the string literal. (2) Six new sites in `BasicTab`, `SnippetPickerModal`, `SnippetsTab`, and `ui-state` reintroduced bare `window.setTimeout` / `window.clearTimeout` — the exact pattern the 1.0.6 scorecard cleanup had migrated to `activeWindow.*` for popout-window compatibility. Switched all six to `activeWindow.*`. The `Clipboard Access` "Other" disclosure stays — `navigator.clipboard.writeText` is the popup-blocked fallback in `PackageSubmissionSection` (B-044, 1.1.7) and `navigator.clipboard.readText` powers the `$clipboard` placeholder; both are intentional, disclosed user features.
- **New `npm run scorecard:check` gate** wired into `release:check` and the CI workflow. Locally-runnable mirror of the scorecard scanner — fails the build on the same patterns the public scanner flags: domain-assembly via `.join(".")`/`.join("/")` on inline string arrays, bare `document.*`/`window.*`/`setTimeout(`/`setInterval(` (excluding the legitimate `window.open` browser-tab pattern), `el.createEl("div"|"span", {...})` instead of `createDiv`/`createSpan`, `@ts-expect-error`/`@ts-ignore`, `!important` in source CSS, manifest description starting with the plugin name. Test files are skipped (they don't ship in the bundle). Future scorecard regressions of these shapes fail the release commit *before* the public score drops. The mismatch this PR found between local-lint config and what scorecard scanner actually checks was the root cause — closing that gap.

- **Community-packages cache no longer pins blank state for 24h after a transient failure** (B-118 — surfaced during 1.1.7 mobile testing). Pre-fix: a single failed GitHub fetch — 403 rate-limit, network error on iOS, any non-2xx — caused `loadCommunityPackagesWithCache` to persist `{ packages: [], lastUpdated: now }`, overwriting whatever valid cache had been there. The user got a blank Packages tab and the 24-hour TTL guaranteed they stayed blank until the next day. The Refresh button "worked" (state→ready) and fired a misleading "Community packages refreshed" Notice on an empty result. Fix is two-layered. `loadCommunityPackagesFromGitHub` now returns a discriminated `{ ok: true, packages } | { ok: false, reason }` so the cache layer can tell "live load really succeeded with empty catalog" from "live load failed and we have no data" — the former still persists (404 / empty directory is a real catalog state), the latter is now strictly read-only against the existing cache. On failure, callers see the previously-cached packages with `source: "fallback"` and an `error` reason. The Packages-tab Refresh Notice keys off `source`: "Refreshed N packages" / "Refreshed — no community packages available" on real live success, "GitHub rate-limited; showing N cached packages" / "Network unavailable; no cached packages to show" on fallback. 9 new boundary tests cover all five fail modes (`rate_limited` / `not_found` / `http` / `network` / `parse`) + the cache-preservation invariant.

- **A11y: assistive-technology coverage of the Settings UI** (B-003 umbrella tail — closes B-084 / B-085 / B-087 / B-088 / B-090). Package-submission validation result now carries a `✓` / `✗` text prefix and `role="status"` / `role="alert"` alongside the existing colour tint, so users on monochrome schemes or with strong colour blindness get the same at-a-glance signal as everyone else. Three previously-unlabelled hand-built inputs (`JSONModal` textarea, `GroupPickerModal` new-group input, `EspansoSection` YAML paste) get explicit `aria-label`s; screen readers stop announcing them as "edit, blank". Five modals (`JSONModal`, `PackagePreviewModal`, `GroupPickerModal`, `AddSnippetModal`, the raw-`new Modal` package-details) now `.focus()` their primary input / primary action on open instead of leaving focus on the modal title. The bulk-bar count, the package-filter result count, and the validation-error text in `TextPromptModal` are now wrapped in `aria-live="polite"`; the package-Refresh button toggles `aria-busy="true"` while a reload is in flight. Custom-styled buttons (`.snipsy-tab`, `.snippet-action`) gain explicit `:focus-visible` outlines so keyboard users can see which one currently holds focus.

### Changed

- **Espanso imports now go into a named group** (B-045). Pre-1.1.7 imported triggers landed bare in `settings.snippets` (e.g. `brb → "be right back"`), so after 2-3 imports users couldn't tell what came from where and bulk-uninstall of a previously-imported pack was impossible. Now the Espanso import section asks for a group name (default: "Espanso import" or "Espanso import 2/3/…" if the slug collides), and each trigger lands as `<groupSlug>/<trigger>` — same shape as community packages. **Existing user data is NOT migrated** — keys from prior Espanso imports stay where they were. Users who want a unified group can rename existing snippets in Settings → Snippets.

### UX polish

- **Delete-group confirmation now previews the first 5 trigger names** (B-053). The pre-1.1.7 confirm dialog showed only the count ("Delete group 'foo' with 30 snippet(s)?"); now it lists the first 5 trigger names of the group plus "(and N more)" — same pattern as the 1.1.6 Uninstall pack flow. One UX cadence to learn across destructive operations.
- **Popup-blocked submission no longer fires a misleading success Notice** (B-044). `window.open` doesn't throw when a popup blocker rejects the call — it returns `null`. The submit flow used to celebrate success regardless; now it detects the null, best-effort copies the submission URL to the clipboard, and surfaces an actionable Notice ("Popup blocked — link copied, paste it in your browser").
- **Espanso-import section renamed to honest framing** (B-056 + B-059 + B-060). "Install package from hub" / "Install package" implied Snipsy fetches from the Espanso hub — it doesn't, the user pastes YAML manually. Renamed to "Import from Espanso YAML" / "Import snippets" with help text matching. Conflict-resolution modal title also normalised from Title Case "Espanso Package" to sentence-case "Import from Espanso YAML" to match the rest of the UI.
- **Group rename now shows "Will be saved as: …" preview** (B-051). When the typed name slugifies lossy (e.g. "My Project 2024!" → `my-project-2024` → "My project 2024" — lost the `!`, lost the case), the rename modal now surfaces the reconstructed display name live as the user types. `aria-live="polite"` so AT users hear the preview too.
- **Bulk-selection count no longer flickers on every checkbox toggle** (B-052). `updateBulkBar` used to `empty()` the entire bar and rebuild every time selection changed — visible strobe on the count and event-listener churn on the action buttons. Now the count `<span>` and buttons are built once; count updates via `.setText` in place.
- **"Package format docs" link points at the live catalog** (B-058). The previous wiki URL redirected to the repo home (GitHub wikis are off by default). New link goes to the `community-packages/approved/` directory — real packs as templates.
- **Espanso YAML parsed once on import** (B-061). The collision-path + conflict-modal path + no-conflict path all share the already-parsed `incoming` map now. Drops a redundant `espansoYamlToSnippets()` call on every conflict-resolved import.

### Performance

- **Community-package fetch is parallel now** (B-024 / P-007). The Packages-tab cold-load used to fetch each `.yml` file sequentially — ~12× the latency of a single fetch with the current 12-pack catalog. Switched to `Promise.all` over the per-pack downloads; cold open of Packages drops from a couple of seconds to ~one fetch round trip. Each per-pack fetch still swallows its own errors, so one bad pack doesn't reject the whole batch.
- **`findTrigger` lookback capped at 64 chars** (B-019). Without the cap, pathological inputs — a 50,000-char base64 paste, a long URL on one line, "log everything" files where a single line spans thousands of characters — caused `findTrigger` to walk all of it on every separator keystroke. 64 is well above any legitimate trigger length (current community-pack triggers max out at ~12 chars). Three boundary tests pin the cap. The other perf items (B-067 isInFencedCode caching, B-068 getDict memoise, B-070 picker regex cache) were investigated and deferred — see [ADR-0006](.claude/brain/decisions/0006-perf-hot-path-deferred.md).

### Tests

- **E2E coverage filled in for four boundary cases** (B-108 / B-109 / B-110 / B-111). `expansion.spec.ts` gets three new tests pinning the keystroke → engine wiring at corners that have historically slipped through: trigger at column 0 of a non-first line (line>0/ch=0 corner of `shouldExpandHere`), newline-as-separator (Enter rather than space; different `lastTyped` value), and backspace-inside-a-partial-trigger (cursor-shift before separator). `persistence.spec.ts` gets two new tests pinning the edit + delete round-trips through `saveSettings` — the existing reload test only covered add. A regression in either path is silent data loss for users; worth the ~5s per test cost.
- **`src/ui/**` is in the coverage gate now** (B-114 — per [ADR-0005](.claude/brain/decisions/0005-test-philosophy.md), opening the gate makes uncovered surface visible as a gate failure). The Obsidian test stub gains a proper fluent `Setting` builder (`setName` / `setDesc` / `setHeading` / `addText` / `addTextArea` / `addToggle`) plus `TextComponent`, `TextAreaComponent`, and `ButtonComponent` wrappers around real `<input>` / `<textarea>` / `<button>` nodes, and the DOM polyfill picks up `HTMLElement.hide()` / `show()` — enough scaffolding to mount modals in jsdom without rewriting production code. On that scaffold: 24 new mount tests across `JSONModal` / `ConfirmModal` / `TextPromptModal` / `AddSnippetModal` / `GroupPickerModal` (43% → 93.71% on `Modals.ts`); 11 new tests for the B-045 group-name flow in `EspansoSection` (0% → 89.84%) covering `nextDefaultGroupLabel` auto-increment, slug-collision skip, and the cross-group collision Notice; smoke tests for `CommunityTab.ts` and `settings.ts` re-export (both 0% → 100%); two boundary tests on `group-utils` for the `bulkMoveKeys` skip path + class delegate (88% → 100%). Final aggregate: lines **95.15%**, branches **90.13%**, functions **91.09%**, statements **95.15%** (was 88.27% lines under the old wildcard). Nine files still carry file-level excludes — each one is now an explicit, named follow-up in the brain backlog instead of being hidden inside `src/ui/**`.

### DX

- **Expansion errors are now logged instead of silently swallowed** (B-020). A broken snippet — invalid `$date` format, future regex-trigger compile failure — used to disappear on the `editor-change` handler: no expansion, no log, nothing to debug from. Now wrapped in try/catch with `console.error("[snipsy] expansion error", { filename, error }, err)`. Catch does NOT re-throw — propagating into Obsidian's event chain risks killing other plugins' handlers, so we fail-open at the boundary.
- **`getDict` first-wins collision contract documented** (B-023). The "first key by alphabetical full-key sort wins" behaviour now has a proper JSDoc block on the function explaining the resolution order, the install-time gates that prevent users from unintentionally landing in this resolution, and the tests that pin the tiebreaker.
- **`e2e/record.spec.ts` guarded against unattended runs** (B-113). The recording spec calls `win.pause()` which hangs forever waiting for a human; now skipped unless `E2E_RECORD=1` is set (which `npm run e2e:record` wires). `--grep-invert` in the `e2e` script stays as belt-and-braces for direct `npx playwright test` invocations.

### Internal

- **`services/community-packages.ts` split into focused modules** (B-025 — architect's "single biggest refactor"). The 355-line junk drawer becomes three files: `community-api.ts` (GitHub I/O, allowlist defence, YAML→snippet conversion), `community-cache.ts` (24-hour TTL, settings-backed storage, stale-fallback on live-load failure), `community-packages.ts` (now a thin facade — `PackageItem` type, vault-backed `loadDynamicCommunityPackages`, the `loadAllCommunityPackages` router). Each module has its own responsibility and tests stay co-located with the function they cover. `PluginCacheHost` replaces the old `PluginWithApp` shape — narrower contract, clearer intent.
- **Removed unused `createPackageIssue`** + its three tests. The legacy direct-API submission flow had zero production callers since 1.1.0 — the active flow is `services/github-issue-url.ts` opening a prefilled issue in the browser. Dead code carrying its own tests as the only link is the cleanest case for deletion.
- **Snippets-tab add / edit logic lifted into pure `core/snippet-ops.ts`** (B-028 second half — closes the architectural debt the architect review flagged together with `core/install-plan.ts`, which shipped in 1.1.6). `planAddSnippet` and `planEditSnippet` build a `{ ok, data | reason }` plan from current settings + user input; `SnippetsTab.showAddSnippetModal` and `SnippetsTab.saveEdit` reduce to "build plan → apply or surface reason". 18 boundary tests per [ADR-0005](.claude/brain/decisions/0005-test-philosophy.md) — including the prototype-key (`__proto__`) defence lifted up from `safeRenameKey` into the plan layer. 100% coverage on the new file. Delete handlers deliberately left inline — they were three repetitions of `delete map[key] + save + cleanup` with no rule worth pinning at the boundary.

## [1.1.6] - 2026-05-21

Install path correctness. Closes the P0 footgun where the disabled "Already installed" button after a user edit silently overwrote local changes on the next install click; replaces the dead-end with explicit Reinstall and Uninstall affordances. Refactors the install-plan logic out of UI handlers so the fix has a function-boundary test that pins the contract.

### Fixed

- **Install button no longer silently overwrites locally-edited snippets** (B-017). Pre-1.1.6, after installing a community pack and editing 2+ rows, the `≥ 80 %-value-match` heuristic flipped the row's badge from "Installed" back to "Install" — clicking it opened the preview modal (which the user read as "fresh install") and Apply overwrote their edits with upstream values. "Installed" is now defined as **key-presence only**: any pack key in the snippet store keeps the badge stable regardless of value, so user edits don't move the state machine. The Reinstall affordance is the only path back to upstream, and it routes through `PackagePreviewModal` with "Keep current" defaulted on every conflict.
- **Reinstall / Uninstall affordances replace the disabled "Already installed" button** (B-042). The dead-end button had no resync path and no way to remove the pack. The row + Package Details modal now show two explicit actions: **Reinstall** (opens preview modal with current-vs-upstream diff, per-row Keep/Overwrite choices, Keep defaulted) and **Uninstall** (opens a confirmation modal listing the first 5 trigger names that will be removed, plus the full count). Both work for partially-installed and user-edited packs.
- **`PackagePreviewModal` bulk-action buttons stop duplicating the modal** (PR #40). "Keep all current" / "Overwrite all" used a `close(); open();` re-render trick that — in the real Obsidian Modal lifecycle — re-ran `onOpen` without first emptying `contentEl`, appending a duplicate summary + table + footer on every click. Bug pre-dates 1.1.6 but was hidden behind the disabled "Installed" state until Reinstall surfaced the modal. Selects now update in place via a stored handle.

### Internal

- **`services/utils.ts` demoted** (B-026). Its contents moved to semantic homes: `splitKey`/`joinKey`/`slugifyGroup`/`displayGroupTitle` → `src/store/keys.ts`; `normalizeTrigger`/`isBadTrigger` → `src/engine/triggers.ts`; `diffIncoming`/`DiffResult` → `src/store/diff.ts`. Closes the wrong-way `store → services` import arrow from the 2026-05-14 architect review.
- **`isBadTrigger` regex literals lifted out of the function body** (B-072 folded in with B-026). Runs on the editor-change hot path; same caching now, but at the module-level for clarity.
- **Install-plan logic extracted from `PackageBrowser` into pure `src/core/install-plan.ts`** (B-028 partial). `buildPackageDiff`, `isPackageInstalled`, `listPackageKeys`, `removePackageSnippets` are now pure functions with 22 boundary tests per [ADR-0005](.claude/brain/decisions/0005-test-philosophy.md). 100 % coverage. UI handler reduced to "build plan → confirm → write".
- **Bonus a11y**: replaced the lingering `new Setting(contentEl).setHeading().setName("Conflicts")` styled-div in `PackagePreviewModal` with a real `<h3>Conflicts</h3>`. Last B-091 site outside the 1.1.0 sweep.

## [1.1.5] - 2026-05-19

Polish pass on the Snippet Picker — the most-opened surface in the plugin, which had been shipping without CSS since 1.1.0.

### Fixed

- **Snippet picker now has actual CSS** (B-115). `SnippetPickerModal` (Cmd+P → Insert snippet) had been emitting a dozen layout classes (`.snippet-results`, `.snippet-item`, `.snippet-name`, `.snippet-folder`, `.snippet-preview-text`, `.snippet-preview`, `.snippet-preview-meta`, `.snippet-highlight-cursor`, `.snippet-highlight-tabstop`, etc.) without a single matching rule in `main.css` since the 1.1.0 redesign. The picker rendered as a vertical text dump — trigger / (group) / preview as three stacked lines per row, preview pane indistinguishable from regular text. New `.snippet-picker-modal` block covers the search input (focus ring), the results listbox (scrollable bordered card, max-height 280px), each row as a 3-col grid `[trigger][group-pill][mini-preview]` with hover + selected states, the preview card (bordered, monospace, `white-space: pre-wrap` so multi-line replacements like callouts and tables render with real line breaks), the `$|` cursor marker (accent-coloured pill), `$1`-`$9` tabstop markers (muted pill), and the hints row (kbd-style chips). Theme-aware via Obsidian CSS custom properties.
- **README MP4 link no longer promises inline playback.** GitHub serves raw `.mp4` URLs with `application/octet-stream` content-type, so browsers refuse to play the file inline — clicking the previous "Watch the 60-second walkthrough with voice-over" link just downloaded the file. Reworded to make the GIF the inline asset and frame the MP4 honestly: "lives at `docs/screens/demo.mp4` — GitHub serves it as a download, so save it locally or watch in your editor."

### Maintenance

- **DRY: `espanso.ts` now imports `normalizeTrigger` from `services/utils.ts`.** Until 1.1.4 both files had their own copy with similar-but-different semantics. After the 1.1.4 strip-trailing-colons fix in `services/utils.ts`, the two functions had silently diverged in capability. Removed the local copy; both call sites now use the shared export. Behaviour stays correct, and Espanso imports inherit the strip-trailing-colons rule for free.

## [1.1.4] - 2026-05-19

Ship-what-the-README-promises release. A first-time user who followed the Quick Start (`type todo and a space`) on 1.1.3 got nothing — `todo` wasn't in `DEFAULT_SNIPPETS`. Same with `done` / `note` / `bold` / `table` / etc. — all advertised in the README "Try these out of the box" table, none actually present. 1.1.4 closes that gap.

### Added

- **Default snippets the README has been promising all along.** `presets.ts` now ships `todo` → `- [ ] $|`, `done` → `- [x] $|`, `bold` / `italic` / `code` (inline-emphasis wrappers with cursor inside), `note` → `> [!note]\n> $|` (Obsidian callout with cursor on the body line), `table` → 3×3 scaffold. Existing user data wins the merge in `loadSettings`; only fresh installs get the new defaults.

### Changed

- **`today` / `now` now produce actual dates/times.** Was `{{date:YYYY-MM-DD}}` / `{{time:HH:mm}}` — Templater-syntax stubs that only worked if you also had Templater installed and configured. Now `$date` / `$time` — Snipsy's native variables, substituted at expansion time regardless of which other plugins you have. Existing user-defined values still win in the merge, so users who'd been relying on the old strings keep them; users on a clean install get the new behaviour.

### Fixed

- **Community-pack install path now normalises Espanso-style trigger keys** (B-117). The Basic Emojis pack ships triggers as `:smile:` / `:fire:` (Espanso convention). Snipsy's engine treats `:` as a separator, so a stored `:smile:` is reachable by no keystroke sequence — `:smile:<space>` produces an empty trigger candidate, `:smile<space>` produces `smile` which the dict didn't have. The Espanso importer (`src/packages/espanso.ts`) already stripped leading colons; the community-packages install path didn't. Fixed by strengthening `services/utils.ts:normalizeTrigger` to strip both leading AND trailing colons, and calling it inside `convertSnippetsToObject` for every key on install. Existing users with corrupt `:smile:` entries from prior installs need to **reinstall the pack** — there's no retroactive cleanup pass over their data.json.
- **README copy now matches engine behaviour.** "How expansion works" used to show `I need to :todo buy groceries` → `I need to - [ ] buy groceries`. In reality the leading `:` is a typed character that stays in the document; the actual result is `I need to :- [ ] buy groceries`. Replaced with a clear two-mode example documenting both `todo·` and `:todo·` invocations with the correct outputs. The "Try these out of the box" table also rewritten to list only the actual `DEFAULT_SNIPPETS` — no more advertising packs that have to be installed separately as if they were defaults.
- **README demo embed** switched from `<video>` tag to `[![demo.gif](...)](demo.mp4)`. GitHub strips relative-path `<video>` (the raw URL serves `application/octet-stream`, browsers refuse to play it inline). GIF auto-plays as fallback; click-through opens the narrated MP4.

## [1.1.3] - 2026-05-19

Patch release polishing the rest of the obvious CSS gaps that shipped in 1.1.2. Bundled with the seeding of the community catalog ([snipsidian-community#1](https://github.com/Dimagious/snipsidian-community/pull/1) — 10 starter packs, ~190 snippets), which made the modal CSS gap impossible to ignore.

### Fixed

- **Package Details modal renders correctly** (B-116). Clicking a row in **Settings → Packages** used to show meta lines collapsed against each other (`Author: snipsidian-communityVersion: 1.0.08 snippets`), tags concatenated into a single string, and multi-line snippet replacements (callouts, tables, journal templates) rendered as walls of single-line text. Root cause: every `.package-meta` / `.package-tags` / `.snippet-row` / `.snippet-replacement` rule in `main.css` was scoped under `.snipsidian-settings`, but the modal's `contentEl` carries `.snipsidian-modal` instead — none of the rules applied. Added a dedicated `.snipsidian-modal` rule block covering the badge, description, meta line with separator dots, tag pills, and the snippet-preview grid with `white-space: pre-wrap` so multi-line replacements finally render with real line breaks.

### Maintenance

- **Cleared remaining `!important` scorecard warnings.** 1.1.2 still surfaced 5 `declaration-no-important` hits — 3 were the literal word inside CSS comments (rephrased to "priority overrides"), 2 were real declarations in the `prefers-reduced-motion` block. Class-doubled the selectors (`.snipsidian-settings.snipsidian-settings *`) so specificity rises to (0,2,0) — matches every `.snipsidian-settings .x` rule that declares an animation / transition, and source-order resolves in the reduced-motion block's favour. `grep -c "!important" styles.css` → 0 (was 5).

## [1.1.2] - 2026-05-15

Maintenance release. No user-visible changes; cuts a new bundle so the Obsidian community plugin index ships the scorecard-clean assets to users.

### Maintenance

- **Test foundation.** ~100 new unit / integration / mount tests across `src/packages/**` (espanso importer boundary cases — B-079), engine + store + validator (boundary hardening per [ADR-0005](.claude/brain/decisions/0005-test-philosophy.md) — B-080), full keystroke → expansion integration flow (B-081), and UI mount tests for `SnippetPickerModal` / `ImportPreviewModal` / `SnippetsTab` (B-001 partial). Plus Playwright + Electron E2E against a real Obsidian instance — 33 specs covering expansion / picker / settings / persistence / variables / delete-flow / rename / commands / Add-snippet validation (B-100..B-107).
- **Scorecard cleanup.** Replaced 7 `!important` declarations in `styles.css` with class-doubled specificity (`.snipsidian-settings.snipsidian-settings ...`) for the section reset rule + `.is-hidden` utility. Only the `prefers-reduced-motion` block keeps `!important` — idiomatic per MDN. Also dropped one unnecessary `as string | undefined` assertion in `src/ui/utils/ui-state.ts`. Resolves the 15-warning Review batch on `community.obsidian.md/plugins/snipsidian` (scorecard re-scans on its own cadence after release).

## [1.1.1] - 2026-05-15

Patch release polishing the Snippet Picker — the most-opened surface in the plugin, which wasn't touched in the 1.1.0 redesign. Closes the [B-040](.claude/brain/backlog.md) UX cluster + [A-006](.claude/brain/reports/2026-05-14-accessibility-specialist.md) (a11y combobox pattern) + the picker half of [B-091](.claude/brain/backlog.md) (real heading elements).

### Added

- **"Wrap selection" mode**. Opening the picker while a Markdown editor has a non-empty selection now reads "Wrap selection" in the title (was always "Insert snippet"). The action wraps the selection with the snippet text.
- **Truncation badge** "Showing X of Y". Visible only when the user's query matched more snippets than fit under the 100-result cap. The exact-limit boundary stays silent so the hint doesn't surface as noise.
- **Home / End keyboard navigation** in the picker — jump to the first / last result.
- **WAI-ARIA combobox-with-listbox pattern** for screen-reader users. Search input gets `role="combobox"` + `aria-controls` + `aria-activedescendant` pointing at the active row; results container gets `role="listbox"`; each row gets `role="option"` + `aria-selected`.

### Changed

- "Folder" label in the picker rows and preview meta is now "Group" — matches the lexicon used by every other surface in the plugin (the data shape is unchanged).
- Modal title now uses Obsidian's native `titleEl` instead of a manual `<h2>` (the latter was invisible to the modal's a11y tree).
- "Preview" was rendered as an orphan `<label>` not tied to any input. Now a real `<h3>` so screen-reader users can navigate to it via "next heading".
- Dropped "directly" filler word from the click-to-insert hint.

### Fixed

- **Double-click race**. Two click handlers used to fire on a row click — one at the list level, one per-item. They raced on double-click and could fire `insert` twice. Now: one handler per row.

### Internal

- `SnippetPickerService.search()` contract changed from `SnippetItem[]` to `{ items, total }` to support the truncation hint. Three new boundary tests pin the contract per [ADR-0005](.claude/brain/decisions/0005-test-philosophy.md): `total > items` when the limit truncates, `total === items` at the exact-limit boundary (no false "Showing N of N" noise).
- Tests: 235 pass, coverage above thresholds.
- Bundle: 179.0kb → 180.5kb (+1.5kb).

## [1.1.0] - 2026-05-15

UI redesign release. Closes ~16 P0/P1 backlog items as side-effects of one coordinated implementation. See [ADR-0006](.claude/brain/decisions/0006-adopt-1.1.0-redesign.md).

### Added

- **Tab strip** with new information architecture (Snippets → Packages → General → About). Snippets is the landing tab. Full WAI-ARIA tabs pattern: arrow keys + Home/End move focus and activation, roving tabindex, screen-reader-visible labels. Pre-1.1.0 stored `activeTab` values (`basic` / `community` / `feedback`) migrate to the new IDs transparently on first launch.
- **Import preview**. Import JSON now opens a modal with a merge vs replace radio and a diff list (added / updated / removed). Replace mode highlights the removed rows in red. No more silent library wipes.
- **Search result-count badge** on the Snippets tab while filtering.
- **Sticky bulk operations bar** above the snippet list when items are selected.
- **Loading skeleton, empty, and error states** on the Packages tab.
- **Single-edit-mode** in the snippets list. In-progress edits now survive list re-renders. Opening edit on a second row auto-discards the first row's unsaved draft.
- **GitHub-issue submission flow** for both feedback (bug / feature / general) and community packages. Prefilled with plugin / Obsidian / platform versions.

### Changed

- **Packages tab**: table → list-of-rows layout. Install always opens the preview modal, even at zero conflicts.
- **General tab**: ghost-style utility buttons instead of 8 CTAs. Sections regrouped into Commands + Backup. Headings are real `<h3>` / `<h4>` for screen readers.
- **Feedback tab → About tab**: plain rows, no CTAs, version footer.
- **Action buttons** across snippet rows and group actions use native `setIcon()` with per-row `aria-label`s (e.g. "Edit snippet :hello"), replacing emoji glyphs.
- **`prefers-reduced-motion: reduce`** is now honoured globally — transitions and animations off for users who request it.
- **CSS** consolidated from six files into one, scoped to `.snipsidian-settings` so nothing leaks into the rest of Obsidian's UI.

### Removed

- **Google Forms** integration. Both feedback and package submission now go through GitHub issues. Simpler privacy story (no third-party form vendor). `services/feedback-form.{ts,test.ts}` and `services/package-submission-form.{ts,test.ts}` deleted (~1000 lines).
- **Help & Resources** section from General. Its content (Documentation / Espanso hub / Demo) lived in About too.

### Fixed

- Inline snippet edit no longer wipes itself on every keystroke (B-021).
- Search input keeps focus and cursor position while typing.

### Internal

- Tests: 232 pass, coverage 92.32% lines / 86.82% branches. New tests pin boundary contracts per [ADR-0005](.claude/brain/decisions/0005-test-philosophy.md): `getEditingDraft()` returns a live reference; `removed` list populates correctly for replace-mode warning; tab-ID migration honours each legacy value; URL-encoded title/body round-trips through GitHub issue URLs.

## [1.0.11] - 2026-05-14

### Fixed

- **Snippet picker** no longer silently ignores Enter / click when no Markdown view is active. Triggering the picker from the Command Palette while focused on Canvas, the file explorer, or the settings tab used to do nothing — no Notice, no error, just a quiet failure. Now shows `"Open a Markdown note to insert a snippet"` and keeps the picker open so the user can switch to a note and try again.

### Documentation

- README rewritten end-to-end for honest positioning. Removed stale "Version 1.0.0 - First stable release" banner, outdated stats from `1.0.5` (test count, coverage, bundle size), and dev-heavy filler. Added explicit "Why Snipsy" differentiation, a "When Snipsy is NOT the right tool" section that recommends Templater / Espanso / Snippets Manager for the jobs they own, and a Privacy section. 348 → 175 lines, all user-facing content density up.

## [1.0.10] - 2026-05-14

### Security

- Community packages fetched from the catalog are now re-validated at install time. Adds shape, size, and count caps for triggers and replacements — and explicitly rejects `/` and `\` in package labels / triggers — so attacker-controllable content from the upstream catalog can't land arbitrary keys in `settings.snippets`. New `validatePackageForInstall` in `services/package-validator.ts`; wired into `PackageBrowser.installPackage`. (Closes B-033, S-002, S-006.)
- The directory-listing → file-fetch step in `loadCommunityPackagesFromGitHub` now requires `download_url` to be `https://raw.githubusercontent.com/…`. A spoofed or future-changed GitHub API response can no longer redirect us to an attacker-controlled host. (Closes B-036, S-005.)
- Snippet collision checks in `ui/utils/group-utils.ts` now use `Object.prototype.hasOwnProperty.call(map, key)` instead of `key in map`. Eliminates a ghost-collision when renaming or moving snippets to names that match `Object.prototype` members (`toString`, `constructor`, `valueOf`, etc.) — a real edge case after importing JSON packs that contained those keys. (Closes B-035, S-004.)

### Tests

- 19 new boundary-case tests across `package-validator.test.ts` (install-validator contracts, including exact-limit values, RTL-override / control-character triggers, aggregate-size attack, error-message truncation), `community-packages.test.ts` (off-host and downgrade-protocol rejections), and `group-utils.test.ts` (prototype-chain ghost-collision regressions). First structural application of ADR-0005: tests verify the contract at boundaries, not just line coverage.

## [1.0.9] - 2026-05-14

### Added

- Settings now remember the active tab and which groups are collapsed across Obsidian restarts. Previously `setActiveTab` and `setGroupOpen` mutated `settings.ui` in memory but never called `saveSettings()`, so the user landed back on the default tab with every group re-expanded after a restart.

### Changed

- Empty or punctuation-only group names are now rejected with an inline error message instead of silently routing the snippet to "Ungrouped". Affects three places: the **Rename group** prompt, the **New group…** option in `GroupPickerModal`, and the **Group** field in the **Add snippet** modal. The rule is the same everywhere: a non-empty name must contain at least one letter or number; empty input stays valid only in the Add Snippet modal (which means "Ungrouped" intentionally).
- The **Add Snippet** modal now also shows an inline error when the Trigger or Replacement field is empty, instead of silently no-oping on click.
- Consolidated the duplicated `isRecordOfString` type guard into `src/shared/guards.ts` (was in both `store/schema.ts` and `services/utils.ts`).

### Removed

- Dead `src/core/expander.ts` (~180 lines) — duplicated `engine/expand.ts` + `engine/match.ts` + `shared/markdown.ts` and had a divergent `isSeparator` that would have been a foot-gun for any future auto-import.
- Deprecated `loadCommunityPackages()` and `loadCommunityPackagesFromVault()` stubs (~50 lines) — both returned `[]` and had no production callers. Active load paths (`loadCommunityPackagesWithCache`, `loadDynamicCommunityPackages`) untouched.
- Two no-op normalisation substitutions in the Espanso importer (`CURSOR_PLACEHOLDER` → `$|` and `\\n` → `\n`) — both regexes matched the literal string they replaced. `YAML.parse` already handles real string escapes.
- Unused `replaceAllSnippets` from `src/store/snippets.ts`.

## [1.0.8] - 2026-05-14

### Removed

- Dead `SubmitPackageModal` component (legacy in-vault submission flow). The active submission path goes through `services/package-submission-form.ts` (Google Form) via `PackageSubmissionSection` — `SubmitPackageModal` was no longer reachable.
- Now-orphaned `processPackageSubmission` helper in `services/community-packages.ts` and its 4 tests.

### Fixed

- Reverted timer functions back to `window.setTimeout` / `window.clearTimeout` (from `activeWindow.*`) per updated Obsidian community-plugin scorecard guidance. The scanner rule reversed between the `1.0.5` and `1.0.7` scans — timers should bind to the window the code was loaded in, not the currently-focused window. Affects `SnippetPickerModal` (search debounce) and `BasicTab` (hotkey-tab scroll). `activeDocument` stayed correct.

## [1.0.7] - 2026-05-14

### Fixed

- Multi-line snippet replacements now place the cursor on the correct line. Previously any callout/list snippet that used `$|` after a `\n` (e.g. `> [!note] $|\n> `) landed the caret past end-of-line of the first inserted line. `EditPlan` now carries a structured `(lineDelta, ch)` cursor position and the adapter applies the line delta when setting the caret.
- `$|` cursor marker is now located **after** variable substitution. Previously `$|` was resolved against the raw replacement, so any length change in `$date` / `$time` / `$filename` / `$clipboard` to the left of `$|` silently desynced the caret (e.g. `"$date $|"` placed the cursor at index 6 of the raw string rather than at the end of the expanded date).

## [1.0.6] - 2026-05-14

### Changed

- Adopt Obsidian community-scorecard API rules across UI and modals: `document.*` → `activeDocument.*`, `setTimeout` / `clearTimeout` → `activeWindow.setTimeout` / `activeWindow.clearTimeout`, and `createEl("span" / "div")` → `createSpan` / `createDiv`.
- Consolidate the stylesheet: drop `!important` overrides in favour of class-doubled specificity, expand 3-digit hex literals, normalise trailing-zero margins, and de-duplicate selectors that previously lived in multiple source files.
- Migrate YAML parsing from `js-yaml` to `yaml` (Eemeli Aro) across the espanso importer, community-package loader, submission modal/section, and submission form.
- Type Obsidian's internal `App.setting` and `App.version` via `declare module "obsidian"` and remove the corresponding `@ts-expect-error` shims. Type GitHub API responses in `community-packages.ts` instead of leaning on `any`.
- Update plugin description in `manifest.json` so it no longer starts with the plugin name.

### Security

- Bump `esbuild` to `^0.28.0` (dev-server SSRF advisory) and add npm `overrides` for vulnerable transitive deps (`picomatch`, `minimatch`, `brace-expansion`, `js-yaml`, `glob`, `flatted`, `fast-uri`, `postcss`, `rollup`). `npm audit` now reports 0 vulnerabilities.

### Build

- Release workflow now attests build provenance for `main.js` / `manifest.json` / `styles.css` via `actions/attest-build-provenance` and no longer attaches the legacy `snipsidian-*.zip` artifact to the GitHub Release.
- Enable `@typescript-eslint/no-unused-vars` (strict, with `^_` opt-out) in `eslint.config.js` so CI catches the same warning the scorecard scanner runs.

## [1.0.5] - 2026-03-04

### Fixed

- Fixed package conflict resolution so `Keep current` / `Overwrite` choices are actually applied.
- Fixed Espanso install conflict detection and conflict-resolution application.
- Switched package submission UI flow to Google Form submission opening (instead of unauthenticated GitHub Issue POST).
- Added collision checks to prevent duplicate trigger names across groups in add/edit flows.
- Made trigger dictionary resolution deterministic when grouped keys share the same trigger name.
- Hardened external link opening with `noopener,noreferrer`.
- Fixed false-positive conflicts for imports when incoming and current values are identical.
- Fixed group handling so ungrouped snippets no longer collide with a literal `"Ungrouped"` group.
- Fixed snippet add/edit forms to preserve replacement whitespace and line breaks.
- Fixed bulk move and group rename operations to persist changes to disk via settings save.
- Fixed package install collision checks to detect conflicting replacements across all groups.
- Removed stale-reference risk in group operations by applying moves to the current snippets map.
- Removed unused legacy `CommunityPackageModal` code path and related dead modal styles.

## [1.0.0] - 2025-01-15

### 🎉 Major Release - First Stable Version

This is the first stable release of Snipsy! After extensive development and testing, we're proud to present a mature, feature-complete text expansion plugin for Obsidian.

### Added

- **Google Form Package Submission**: Complete integration with Google Forms for community package submissions
  - Pre-filled form with package data, contact information, and system metadata
  - Automatic YAML validation and error reporting
  - Contact information collection (name, email) for package submitters
  - System metadata auto-filling (plugin version, Obsidian version, platform, OS, locale, theme)
- **Enhanced Package Validation**: Comprehensive validation for community packages
  - Required field validation (name, author, version, description, snippets)
  - Snippet structure validation (trigger, replace text)
  - Optional field warnings (category, tags, license)
  - Detailed error and warning messages
- **Comprehensive Test Coverage**: Significantly improved test suite
  - Added tests for `package-submission-form.ts` (91.51% coverage)
  - Added tests for `feedback-form.ts` (100% coverage)
  - Added tests for `obsidian-editor.ts` (74.3% coverage)
  - Total test count increased from 119 to 221 tests
  - Overall coverage improved from 78.81% to 87.92%
- **Modular Architecture**: Improved code organization and maintainability
  - Split `CommunityTab.ts` into focused modules: `PackageBrowser`, `PackageSubmissionSection`, `EspansoSection`
  - Better separation of concerns and code reusability
  - Maintained all existing functionality while improving structure
- **Improved UI Components**: Better user experience for package management
  - Cleaner package display with proper CSS classes
  - Better visual hierarchy and spacing
  - Improved button states and interactions
  - Enhanced modal layouts and styling

### Changed

- **Code Quality Improvements**: 
  - Fixed all TypeScript errors and improved type safety
  - Extracted inline styles to CSS classes for better maintainability
  - Improved module boundaries and architecture compliance
  - Enhanced error handling and validation
- **UI/UX Enhancements**:
  - Replaced inline styles with semantic CSS classes
  - Better responsive design and accessibility
  - Improved visual feedback for user actions
  - Cleaner code structure and separation of concerns

### Fixed

- **TypeScript Issues**: Resolved all compilation errors
  - Fixed interface exports and type definitions
  - Corrected property access patterns
  - Improved type safety across components
- **CSS Architecture**: Moved inline styles to proper CSS classes
  - Better maintainability and consistency
  - Improved performance and caching
  - Enhanced theme compatibility

---

## [0.8.0] - 2025-01-15

### Added

- **Google Form Package Submission**: Complete integration with Google Forms for community package submissions
  - Pre-filled form with package data, contact information, and system metadata
  - Automatic YAML validation and error reporting
  - Contact information collection (name, email) for package submitters
  - System metadata auto-filling (plugin version, Obsidian version, platform, OS, locale, theme)
- **Enhanced Package Validation**: Comprehensive validation for community packages
  - Required field validation (name, author, version, description, snippets)
  - Snippet structure validation (trigger, replace text)
  - Optional field warnings (category, tags, license)
  - Detailed error and warning messages
- **Comprehensive Test Coverage**: Significantly improved test suite
  - Added tests for `package-submission-form.ts` (91.51% coverage)
  - Added tests for `feedback-form.ts` (100% coverage)
  - Added tests for `obsidian-editor.ts` (74.3% coverage)
  - Total test count increased from 119 to 221 tests
  - Overall coverage improved from 78.81% to 87.92%
- **Modular Architecture**: Improved code organization and maintainability
  - Split `CommunityTab.ts` into focused modules: `PackageBrowser`, `PackageSubmissionSection`, `EspansoSection`
  - Better separation of concerns and code reusability
  - Maintained all existing functionality while improving structure
- **Improved UI Components**: Better user experience for package management
  - Cleaner package display with proper CSS classes
  - Better visual hierarchy and spacing
  - Improved button states and interactions
  - Enhanced modal layouts and styling

### Changed

- **Code Quality Improvements**: 
  - Fixed all TypeScript errors and improved type safety
  - Extracted inline styles to CSS classes for better maintainability
  - Improved module boundaries and architecture compliance
  - Enhanced error handling and validation
- **UI/UX Enhancements**:
  - Replaced inline styles with semantic CSS classes
  - Better responsive design and accessibility
  - Improved visual feedback for user actions
  - Cleaner code structure and separation of concerns

### Fixed

- **TypeScript Issues**: Resolved all compilation errors
  - Fixed interface exports and type definitions
  - Corrected property access patterns
  - Improved type safety across components
- **CSS Architecture**: Moved inline styles to proper CSS classes
  - Better maintainability and consistency
  - Improved performance and caching
  - Enhanced theme compatibility

### Technical

- **Test Coverage**: Maintained comprehensive test suite
  - 201 tests passing
  - 75.37% code coverage (target: 90%)
  - All critical paths tested
- **Module Architecture**: Verified proper module boundaries
  - Engine modules isolated from UI
  - Services properly abstracted
  - Clean separation of concerns

## [0.1.0] - 2025-08-31

### Added

- Initial plugin skeleton with `manifest.json`, `main.ts`, `package.json`.
- Interactive snippets manager UI: add, edit, delete snippets.
- Export/Import snippets as JSON.
- Reveal `data.json` in file manager (desktop only).
- Automatic expansion of triggers on space/enter/punctuation.
- Default snippets (Markdown/Obsidian and general productivity).
- Modular structure: core expander, settings UI, presets, types.

### Changed

- Comments translated to English and simplified.
- Deep-merge defaults with user snippets, added "Add missing defaults" action.

### Fixed

- Correct cursor placement after expansion using `EditorPosition`.

## [0.2.0] - 2025-09-01

### Added

- Espanso-compatible packages: install from built-in catalog or paste YAML.
- Built-in package catalog (curated for Obsidian):
  - **Obsidian Callouts (builtin)** — quick callout blocks (`> [!note]`, `> [!tip]`, …).
  - **Markdown basics (builtin)** — code fence, quote, todo (was present; moved to catalog).
  - **Markdown tables (builtin)** — 3×3 table scaffold.
  - **Unicode arrows (builtin)** — → ← ↑ ↓ and shortcuts.
  - **Math symbols (lite, builtin)** — ± × ÷ ≤ ≥ ≠ ≈ µ ° ∞.
  - **Kaomoji (lite, builtin)** — ¯\\\_(ツ)\_/¯, table flip, etc. _(optional; can be toggled/edited)_

### Changed

- Settings UI: help text with link to Espanso Hub; clearer labels/tooltips.
- Styles: subtle help block, group headers, nicer empty state.
- **Package preview modal:** improved layout and readability:
  - Added spacing between buttons.
  - Monospace font and padding for snippet text.
  - Hover highlight for conflict rows.
  - Footer separated with border and spacing.

### Notes

- Catalog items are small and safe-by-default. Big sets (e.g. full emoji packs) can be installed via **Paste YAML**.

## [0.3.0] - 2025-09-02

### Added
- Selection mode: checkboxes on rows and groups; per-group “Select all”; floating action bar.
- Bulk delete: remove all selected snippets with confirmation and a live counter.
- Move snippets:
  - Bulk move to a new or existing folder via the “Move to…” modal.
  - Per-row move using a dropdown (“Ungrouped” / existing groups / “New group…”).
- Group management: rename a folder; delete a folder (with an option to move its contents).
- Expand/Collapse all and persistent open/closed state of groups across sessions.

### Changed
- Catalog/YAML installs now go into nicely named folders (label → slug); the UI shows human-readable names.
- Modals are responsive: “Move to…” no longer overflows horizontally; the preview table scrolls inside.

### Fixed
- Selection is preserved when renaming or moving snippets.

## [0.4.0] - 2025-09-02

### Added
- **Modular architecture**: split into `app/`, `engine/`, `adapters/`, `store/`, `importers/`, `shared/`, `core/`. Clear boundaries; most logic moved into small pure modules.
- **Test suite (Vitest + jsdom)** with high coverage for engine, core expander, adapters, store, importers, and shared utils.
- **CI (GitHub Actions)**: typecheck (`tsc --noEmit`), unit tests with coverage, Codecov upload, release bundle build, artifacts.
- **Release workflow** on tags `v*`: build `main.js`, pack ZIP, auto-create GitHub Release and attach assets.
- **Badges & docs**: CI/Codecov/Release/stack badges in README; coverage section.
- **Funding links**: Sponsor/Buy Me a Coffee hooks added (README + repo).
- **Dev scripts**: 
  - `scripts/assert-versions.cjs` (checks `package.json` vs `manifest.json`),
  - `scripts/version-sync.cjs` (quick bump & sync),
  - `scripts/make-zip.cjs` (release ZIP).

### Changed
- **Thin entry**: `main.ts` now delegates to `app/plugin.ts`; esbuild keeps `obsidian`/CM6 externals.
- **Importers**: Espanso/catalog moved from `packages/` to `src/importers/…`.
- **Utilities**: refactor/organize helpers (`normalizeTrigger`, `isBadTrigger`, `splitKey/joinKey`, `slugifyGroup`, `displayGroupTitle`) and shared markdown/delimiters.
- **Type safety**: add `tsconfig.json`, `@types/js-yaml`; stricter CI typecheck.

### Fixed
- Hardened expansion/guards around inline & fenced code and YAML frontmatter (covered by tests).
- Prevent version drift on releases via version-consistency check.

## [0.4.1] - 2025-09-02

### Fixed
- Release bundle now built as **CommonJS** with an interop footer so Obsidian can construct the plugin class correctly.  
  No more “TypeError: h is not a constructor” on load.

### Changed
- Build scripts unified for CI and local vault builds (consistent flags).
- Docs: clarify plugin folder name (`snipsidian`) for manual installs.

## [0.4.2] - 2025-09-03

### Added
- Demo GIF in README to showcase one-click catalog install, callouts, and symbolic triggers.

### Changed
- Delimiters: -, /, \, | are no longer treated as separators (enables ->, <-, etc.); double and single quotes added to the separator set for better Markdown behavior.
- Runtime dictionary: engine now compiles the dict from grouped keys, so groups are UI-only and do not affect matching.
- Settings UX: edits no longer save & resort on every keystroke; changes are debounced and saved on blur—no flicker, no focus loss.

### Fixed
- Symbolic & structural triggers: -> → →, info → callout now expand reliably; token detection scans left to the nearest separator instead of relying on \w boundaries.
- Markdown awareness: sturdier checks for fenced code/inline code/frontmatter to avoid false positives.
- Tests updated to reflect the new delimiter contract.

## [0.5.0] - 2025-09-03

### Added
- **Emoji (lite, builtin)** — ~120 most popular emojis.
- **Task states (builtin)** — task states (`- [ ]`, `- [x]`, doing, waiting, canceled, etc.).
- Extended:
  - **Markdown basics** (bold, italic, headings, links).
  - **Obsidian Callouts** (summary, question, success, error, etc.).

### Changed
- Package catalog (`PACKAGE_CATALOG`) is now sorted alphabetically by `label` for convenience.

## [0.8.0] - 2025-09-11

### Added
- **🎯 Snippet Picker Command** - New "Insert Snippet…" command for quick snippet search and insertion
  - Real-time search by trigger or replacement text
  - Live preview of snippet content with placeholder highlighting
  - Keyboard navigation support for accessibility
  - Smart cursor placement and tabstop detection
- **⚙️ Commands Section** in Basic settings tab with hotkey configuration
  - "Set Hotkey" buttons for both main commands
  - Direct navigation to Obsidian's hotkey settings
  - Auto-scroll to specific commands for easy configuration
- **📦 Built-in Markdown Package** with comprehensive markdown snippets
- **🔧 Enhanced Editor Integration** with improved snippet insertion
  - Better handling of selected text wrapping
  - Improved cursor positioning after insertion
  - Robust error handling for edge cases

### Changed
- **🎨 Unified Green Styling** across all settings tabs
  - All sections now use consistent green theme (`var(--color-green)`)
  - Removed emoji icons from all sections for professional appearance
  - Clean, modern interface design throughout
- **📁 Collapsed Groups by Default** - Snippet groups start collapsed to reduce visual clutter
- **🏗️ Enhanced Architecture** with new core services
  - `SnippetPickerAPI` for snippet management
  - `getAllSnippetsFlat` function for efficient data access
  - Improved type definitions (`SnippetItem`, `SnippetSearchQuery`)

### Fixed
- **🐛 UI Initialization Error** - Resolved "Cannot access section before initialization" in BasicTab
- **🔧 TypeScript Errors** - Fixed CI compilation issues with proper type handling
- **📝 Code Quality** - Translated all Russian comments to English for consistency

### Technical Improvements
- **🧪 Test Coverage** - All 119 tests passing with 91.89% coverage
- **📦 Build Optimization** - Maintained efficient bundle size
- **🔒 Type Safety** - Enhanced TypeScript configuration and error handling

### Notes
- **Command Palette Integration** - Both commands are now available in Obsidian's Command Palette
- **Backward Compatibility** - All existing functionality preserved
- **Performance** - No impact on existing snippet expansion performance

## [0.7.0] - 2025-01-XX

### Added
- **Enhanced TypeScript configuration** with stricter type checking (`noImplicitAny`, `noUncheckedIndexedAccess`)
- **Comprehensive test coverage** for core expander with 13 new test cases covering edge cases
- **Modular UI architecture** with separated components for better maintainability

### Changed
- **Settings UI refactored** into modular components (BasicTab, PackagesTab, SnippetsTab)
- **Catalog module extracted** from packages into dedicated `src/catalog/` module
- **Improved type safety** throughout the codebase with reduced `any` usage
- **Enhanced test coverage** for `src/core/expander.ts` (92.68% coverage)

### Fixed
- **TypeScript compilation errors** resolved with proper nullish coalescing and type annotations
- **Import path consistency** after architectural refactoring

### Notes
- All user-facing functionality remains unchanged
- Focus on code quality, maintainability, and architectural improvements
- Build size optimized to 76.6kb

## [0.6.0] - 2025-09-05

### Changed
- **Settings UI redesigned** in a Copilot-like style with tabs (Basic / Packages / Snippets):
  - Larger header title for clarity.
  - Removed **Advanced** tab (was placeholder-only).
  - **Packages**:
    - Simplified *Install from catalog*: dropdown + single **Install** button.  
      Removed confusing overwrite toggle and folder rename option — packages now install into fixed folders by label.
    - Simplified *Install from YAML*: cleaner three-column layout (folder label / YAML textarea / install button).  
      Removed overwrite toggle for clarity.
  - **Snippets**:
    - Removed redundant "Snippets" heading at the top of the tab.
    - Group actions (**Rename**, **Delete group**) are now aligned to the right for consistency.
- Polished spacing, alignment and layout across sections for a cleaner look.

### Notes
- All snippet management logic, package install behavior, and export/import functionality remain unchanged.  
  This release focuses purely on improving usability and consistency of the settings panel.

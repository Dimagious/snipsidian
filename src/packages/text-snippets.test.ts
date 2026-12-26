import { describe, it, expect } from "vitest";
import { textSnippetsDataToSnippets, withSelectionNotes } from "./text-snippets";
import { RESERVED_TRIGGER_MESSAGE, TRIGGER_CHARSET_UNICODE_DESCRIPTION } from "../engine/triggers";
import { applyPlaceholders, countTabstops, prepareTabstops } from "../engine/placeholders";

/** Build a data.json text from a raw `snippets_file` plus overrides. */
function data(file: string, extra: Record<string, unknown> = {}): string {
    return JSON.stringify({ snippets_file: file, ...extra });
}

describe("textSnippetsDataToSnippets: basics", () => {
    it("imports simple pairs with default markers", () => {
        const r = textSnippetsDataToSnippets(data("brb : be right back\nomw : on my way"));
        expect(r.snippets).toEqual({ brb: "be right back", omw: "on my way" });
        expect(r.skipped).toEqual([]);
        expect(r.warnings).toEqual([]);
    });

    it("keeps ` : ` inside the replacement (joined back, not truncated)", () => {
        const r = textSnippetsDataToSnippets(data("time : Meeting : 10:00 : room 4"));
        expect(r.snippets).toEqual({ time: "Meeting : 10:00 : room 4" });
    });

    it("splits only on the exact ' : ' (a colon without spaces is not a separator)", () => {
        const r = textSnippetsDataToSnippets(data("a:b\nc :d\ne: f"));
        expect(r.snippets).toEqual({});
        expect(r.skipped.map((s) => s.reason)).toEqual([
            "no ' : ' separator",
            "no ' : ' separator",
            "no ' : ' separator",
        ]);
    });

    it("drops empty and whitespace-only lines silently", () => {
        const r = textSnippetsDataToSnippets(data("\n\na : b\n   \n\nc : d\n"));
        expect(r.snippets).toEqual({ a: "b", c: "d" });
        expect(r.skipped).toEqual([]);
    });

    it("handles CRLF line endings", () => {
        const r = textSnippetsDataToSnippets(data("a : one\r\nb : two\r\n"));
        expect(r.snippets).toEqual({ a: "one", b: "two" });
    });

    it("ignores unrelated fields", () => {
        const r = textSnippetsDataToSnippets(data("a : b", { mySetting: 1, other: { x: 1 } }));
        expect(r.snippets).toEqual({ a: "b" });
    });

    it("returns an empty result when neither snippets_file nor snippets exist", () => {
        const r = textSnippetsDataToSnippets("{}");
        expect(r).toEqual({ snippets: {}, skipped: [], warnings: [], notes: [] });
    });

    it("normalizes the trigger (trim + colon strip)", () => {
        const r = textSnippetsDataToSnippets(data("  :todo:  : - [ ] task"));
        expect(r.snippets).toEqual({ todo: "- [ ] task" });
    });
});

describe("textSnippetsDataToSnippets: records and newline marker", () => {
    it("joins a record continued after $nl$ + raw newline into a multi-line replacement", () => {
        const r = textSnippetsDataToSnippets(data("sig : Best,$nl$\nDima$nl$\nSnipsy\nnext : x"));
        expect(r.snippets).toEqual({ sig: "Best,\nDima\nSnipsy", next: "x" });
    });

    it("turns an inline $nl$ (no raw newline) into a newline", () => {
        const r = textSnippetsDataToSnippets(data("two : a$nl$b"));
        expect(r.snippets).toEqual({ two: "a\nb" });
    });

    it("a $nl$ followed by a raw newline yields ONE newline, not two", () => {
        const r = textSnippetsDataToSnippets(data("x : a$nl$\nb"));
        expect(r.snippets["x"]).toBe("a\nb");
    });

    it("an ordinary record boundary is never part of the replacement", () => {
        const r = textSnippetsDataToSnippets(data("a : one\nb : two"));
        expect(r.snippets["a"]).toBe("one");
    });

    it("a trailing $nl$ at end of file still produces a record", () => {
        const r = textSnippetsDataToSnippets(data("a : line$nl$"));
        expect(r.snippets).toEqual({ a: "line\n" });
    });

    it("honours a custom newline marker (and does not treat $nl$ as special)", () => {
        const r = textSnippetsDataToSnippets(
            data("a : x<br>\ny\nb : p$nl$q", { newlineSymbol: "<br>" }),
        );
        expect(r.snippets).toEqual({ a: "x\ny", b: "p$nl$q" });
    });

    it("escapes regex metacharacters in a custom marker", () => {
        const r = textSnippetsDataToSnippets(data("a : x[.*]y", { newlineSymbol: "[.*]" }));
        expect(r.snippets).toEqual({ a: "x\ny" });
    });
});

describe("textSnippetsDataToSnippets: markers", () => {
    it("maps the first $end$ to $|", () => {
        const r = textSnippetsDataToSnippets(data("link : [[$end$]]"));
        expect(r.snippets).toEqual({ link: "[[$|]]" });
        expect(r.warnings).toEqual([]);
    });

    it("removes a second $end$ and warns", () => {
        const r = textSnippetsDataToSnippets(data("two : a$end$b$end$c"));
        expect(r.snippets).toEqual({ two: "a$|bc" });
        expect(r.warnings).toEqual([
            { trigger: "two", message: "extra cursor markers removed, only the first is kept" },
        ]);
    });

    it("maps $pst$ to $clipboard", () => {
        const r = textSnippetsDataToSnippets(data("cp : [$pst$](url)"));
        expect(r.snippets).toEqual({ cp: "[$clipboard](url)" });
    });

    it("B-243: $tb$ markers become $1, $2, ... in order of appearance", () => {
        const r = textSnippetsDataToSnippets(data("form : Name: $tb$ Age: $tb$ City: $tb$"));
        expect(r.snippets).toEqual({ form: "Name: $1 Age: $2 City: $3" });
        expect(r.warnings).toEqual([]);
    });

    it("a single $tb$ and no end marker becomes $1 (the caret), no warning", () => {
        const r = textSnippetsDataToSnippets(data("one : a$tb$ b"));
        expect(r.snippets).toEqual({ one: "a$1 b" });
        expect(r.warnings).toEqual([]);
    });

    it("stops and an end marker: stops are fields, $end$ is the final stop", () => {
        const r = textSnippetsDataToSnippets(data("both : $tb$ A $tb$ B$end$"));
        expect(r.snippets).toEqual({ both: "$1 A $2 B$|" });
        expect(r.warnings).toEqual([]);
    });

    it("one stop and an end marker: the caret starts at the stop, Tab goes on to the end", () => {
        const r = textSnippetsDataToSnippets(data("both : $tb$ A$end$\nback : [$end$] $tb$"));
        expect(r.snippets).toEqual({ both: "$1 A$2", back: "[$2] $1" });
        expect(r.warnings).toEqual([]);
    });

    it("the tenth stop and later ones are fields too, written {{tab:N}}", () => {
        const record = `n : ${Array.from({ length: 11 }, (_, i) => `s${i} $tb$ `).join("")}`;
        const r = textSnippetsDataToSnippets(data(record));
        expect(r.snippets.n).toContain("s8 $9 s9 {{tab:10}} s10 {{tab:11}} ");
        expect(r.warnings).toEqual([]);
    });

    it("past ninety-nine stops the rest are removed with a warning", () => {
        const r = textSnippetsDataToSnippets(data(`n : ${"$tb$ ".repeat(101)}end`));
        expect(countTabstops(r.snippets.n ?? "")).toBe(99);
        expect(r.snippets.n).toMatch(/\{\{tab:99\}\} {3}end$/);
        expect(r.warnings).toEqual([{ trigger: "n", message: "more than 99 tab stops, the extra ones removed" }]);
    });

    it("a stop glued to text, before `.5` or after a backslash is written {{tab:N}}", () => {
        const r = textSnippetsDataToSnippets(data("g : a$tb$b $tb$ c $tb$.5 \\$tb$ d $tb$_"));
        expect(r.snippets).toEqual({ g: "a{{tab:1}}b $2 c {{tab:3}}.5 \\{{tab:4}} d {{tab:5}}_" });
        expect(r.warnings).toEqual([]);
    });

    it("only the stop that touches the text needs the long form", () => {
        const r = textSnippetsDataToSnippets(data("a : $tb$$tb$abc$end$"));
        expect(r.snippets).toEqual({ a: "$1{{tab:2}}abc$|" });
    });

    it("stops in fenced and inline code are fields", () => {
        const r = textSnippetsDataToSnippets(data([
            "f : ```js$nl$for ($tb$ of $tb$) {$nl$$end$$nl$}$nl$```",
            "i : use `git $tb$` then $tb$",
        ].join("\n")));
        expect(r.snippets).toEqual({
            f: "```js\nfor ({{tab:1}} of {{tab:2}}) {\n$|\n}\n```",
            i: "use `git {{tab:1}}` then $2",
        });
        expect(r.warnings).toEqual([]);
    });

    it("one stop in code and an end marker: both are fields, whatever their spelling", () => {
        const r = textSnippetsDataToSnippets(data("f : `$tb$` $end$"));
        expect(r.snippets).toEqual({ f: "`{{tab:1}}` $2" });
    });

    it("a lone stop that needs the long form is just the cursor", () => {
        const r = textSnippetsDataToSnippets(data("one : a$tb$b\nf : ```js$nl$console.log($tb$)$nl$```"));
        expect(r.snippets).toEqual({ one: "a$|b", f: "```js\nconsole.log($|)\n```" });
        expect(r.warnings).toEqual([]);
    });

    it("one stop next to a literal `$|`: Snipsy keeps the `$|` caret and drops the stop, so the import warns", () => {
        const r = textSnippetsDataToSnippets(data("one : $| a$tb$b"));
        expect(r.snippets).toEqual({ one: "$| a{{tab:1}}b" });
        expect(r.warnings).toEqual([
            { trigger: "one", message: "literal $| in the text: Snipsy puts the cursor there and drops the one tab stop" },
        ]);
        // What insert does with it: one stop and a `$|` is the caret, the stop is gone.
        expect(prepareTabstops(r.snippets.one ?? "")).toEqual({ text: "$| ab", fields: false });
    });

    it("a literal `{{tab:N}}` makes a second field, so a literal `$|` drops nothing and does not warn", () => {
        const r = textSnippetsDataToSnippets(data("b : x {{tab:5}} $| $tb$"));
        expect(r.snippets).toEqual({ b: "x {{tab:5}} $| $1" });
        expect(r.warnings.map((w) => w.message)).toEqual([
            '"{{tab:5}}" in the text becomes a Tab stop in Snipsy',
        ]);
        expect(prepareTabstops(r.snippets.b ?? "").fields).toBe(true);
    });

    it("a literal `$|` with two stops keeps both fields and does not warn", () => {
        const r = textSnippetsDataToSnippets(data("two : $| a$tb$b $tb$"));
        expect(r.snippets).toEqual({ two: "$| a{{tab:1}}b $2" });
        expect(r.warnings).toEqual([]);
    });

    it("custom stop markers glued to text are fields (x##y##z)", () => {
        const r = textSnippetsDataToSnippets(data("c : x##y##z", { stopSymbol: "##" }));
        expect(r.snippets).toEqual({ c: "x{{tab:1}}y{{tab:2}}z" });
        expect(r.warnings).toEqual([]);
    });

    it("no stop is lost: Snipsy inserts the same text with a field where each marker stood", async () => {
        const records = [
            "$tb$$tb$abc$end$",
            "$tb$$tb$abc",
            "$tb$$tb$.5 $tb$",
            "\\$tb$$tb$ x",
            "$tb$ ".repeat(12) + "$tb$z",
            "a$tb$b$tb$c$tb$d $tb$ $tb$",
            "```js$nl$console.log($tb$, $tb$)$nl$```",
            "```$tb$$nl$$end$$nl$```",
            "`$tb$` and $tb$",
            "use `git $tb$` then $tb$ and $tb$",
            "`$5` $tb$ $tb$ `$tb$` costs $5",
            "$tb$ $tb$ ```$nl$$tb$$nl$```$nl$$tb$",
        ];
        const ctx = { isInCode: false, isInMath: false, isInFrontmatter: false, now: new Date("2026-12-26T10:00:00") };
        for (const [i, record] of records.entries()) {
            const imported = textSnippetsDataToSnippets(data(`t${i} : ${record}`));
            // What Text Snippets leaves in the note once Tab has eaten every marker, and where its stops and its end marker were.
            const source = record.split("$nl$").join("\n");
            const stops: number[] = [];
            let end: number | undefined;
            const plain = source.split(/(\$tb\$|\$end\$)/).reduce((acc, piece) => {
                if (piece === "$tb$") stops.push(acc.length);
                if (piece === "$end$") end ??= acc.length;
                return piece === "$tb$" || piece === "$end$" ? acc : acc + piece;
            }, "");
            const got = await applyPlaceholders(imported.snippets[`t${i}`] ?? "", ctx);
            expect(got.text, record).toBe(plain);
            // One stop plus an end marker: the end is field 2. Otherwise it is the final caret.
            const lone = stops.length === 1 && end !== undefined;
            expect(got.fields, record).toEqual(lone ? [...stops, end] : stops);
            expect(got.finalDelta, record).toBe(lone ? undefined : end);
            expect(imported.warnings.filter((w) => !w.message.startsWith("literal $1 to $9 escaped")), record).toEqual([]);
        }
    });

    it("a literal {{tab:N}} in the text is kept and warned about", () => {
        const r = textSnippetsDataToSnippets(data("lit : see {{tab:1}} here"));
        expect(r.snippets).toEqual({ lit: "see {{tab:1}} here" });
        expect(r.warnings).toEqual([
            { trigger: "lit", message: '"{{tab:1}}" in the text becomes a Tab stop in Snipsy' },
        ]);
    });

    it("a literal {{tab:1}} and a stop marker share one number: the text is kept and the warning says why", () => {
        const r = textSnippetsDataToSnippets(data("a : x {{tab:1}} $tb$ y $tb$"));
        expect(r.snippets).toEqual({ a: "x {{tab:1}} $1 y $2" });
        expect(r.warnings).toEqual([
            { trigger: "a", message: '"{{tab:1}}" in the text becomes a Tab stop in Snipsy' },
        ]);
    });

    it("a literal $5 next to stop markers is escaped, not turned into a field", () => {
        const r = textSnippetsDataToSnippets(data("p : Price $5, name $tb$"));
        expect(r.snippets).toEqual({ p: "Price \\$5, name $1" });
        expect(r.warnings).toEqual([
            { trigger: "p", message: "literal $1 to $9 escaped (\\$N) so it stays text next to tab stops" },
        ]);
    });

    it("a literal $N is left alone when the record has no stop markers (and an escaped one stays)", () => {
        expect(textSnippetsDataToSnippets(data("p : Price $5")).snippets).toEqual({ p: "Price $5" });
        const r = textSnippetsDataToSnippets(data("q : cost \\$5 and $tb$ $tb$"));
        expect(r.snippets).toEqual({ q: "cost \\$5 and $1 $2" });
        expect(r.warnings).toEqual([]);
    });

    it("a stop-marker stand-in character inside the data is not a stop", () => {
        const r = textSnippetsDataToSnippets(data("s : a\uE004b\uE006 $tb$ $tb$"));
        expect(r.snippets).toEqual({ s: "ab $1 $2" });
    });

    it("adjacent stops are both fields", () => {
        const r = textSnippetsDataToSnippets(data("adj : [$tb$$tb$]"));
        expect(r.snippets).toEqual({ adj: "[$1$2]" });
    });

    it("a custom stop marker also becomes fields", () => {
        const r = textSnippetsDataToSnippets(data("c : x ## y ## z", { stopSymbol: "##" }));
        expect(r.snippets).toEqual({ c: "x $1 y $2 z" });
    });

    it("applies all markers together in one replacement, order-independent", () => {
        const r = textSnippetsDataToSnippets(
            data("all : $tb$ A$nl$\n$pst$$end$B$end$"),
        );
        expect(r.snippets).toEqual({ all: "$1 A\n$clipboard{{tab:2}}B" });
        expect(r.warnings.map((w) => w.message).sort()).toEqual([
            "extra cursor markers removed, only the first is kept",
        ]);
    });

    it("reads custom end/paste/stop markers from data.json", () => {
        const r = textSnippetsDataToSnippets(
            data("a : [[@@]] % ## ~~", {
                endSymbol: "@@",
                pasteSymbol: "%",
                stopSymbol: "##",
                newlineSymbol: "~~",
            }),
        );
        expect(r.snippets).toEqual({ a: "[[$2]] $clipboard $1 \n" });
        expect(r.warnings).toEqual([]);
    });

    it("falls back to defaults for empty or wrong-typed markers", () => {
        const r = textSnippetsDataToSnippets(
            data("a : x$end$y", { endSymbol: "", newlineSymbol: 5, pasteSymbol: null }),
        );
        expect(r.snippets).toEqual({ a: "x$|y" });
    });

    it("does not re-scan produced text: a custom stop marker equal to a placeholder piece stays safe", () => {
        const r = textSnippetsDataToSnippets(data("a : $pst$|", { stopSymbol: "|" }));
        // `|` is the stop marker (-> `$1`, a single field); the produced
        // `$clipboard` is not re-scanned.
        expect(r.snippets).toEqual({ a: "$clipboard$1" });
    });

    it("leaves Snipsy placeholder syntax already in the text untouched", () => {
        const r = textSnippetsDataToSnippets(data("d : today $date and $1 and $|"));
        expect(r.snippets).toEqual({ d: "today $date and $1 and $|" });
        expect(r.warnings).toEqual([]);
    });
});

describe("textSnippetsDataToSnippets: duplicates", () => {
    it("last wins and the earlier one is reported", () => {
        const r = textSnippetsDataToSnippets(data("a : first\nb : x\na : second"));
        expect(r.snippets).toEqual({ a: "second", b: "x" });
        expect(r.skipped).toEqual([{ trigger: "a", reason: "duplicate trigger, later one kept" }]);
    });

    it("treats `:a` and `a` as the same trigger after normalization", () => {
        const r = textSnippetsDataToSnippets(data(":a : one\na : two"));
        expect(r.snippets).toEqual({ a: "two" });
        expect(r.skipped).toHaveLength(1);
    });

    it("a dropped duplicate's warnings do not leak into the report", () => {
        const r = textSnippetsDataToSnippets(data("a : x$tb$\na : y"));
        expect(r.snippets).toEqual({ a: "y" });
        expect(r.warnings).toEqual([]);
    });
});

describe("textSnippetsDataToSnippets: skips", () => {
    it("reports a line without ' : ' with a preview label", () => {
        const r = textSnippetsDataToSnippets(data("just text here\nok : fine"));
        expect(r.snippets).toEqual({ ok: "fine" });
        expect(r.skipped).toEqual([{ trigger: "just text here", reason: "no ' : ' separator" }]);
    });

    it("truncates a long no-separator label", () => {
        const r = textSnippetsDataToSnippets(data("x".repeat(200)));
        expect(r.skipped[0]?.trigger.length).toBeLessThanOrEqual(41);
    });

    it("keeps triggers with spaces and separators, with one note on how they expand (B-257)", () => {
        const r = textSnippetsDataToSnippets(data("two words : x\na.b : 1\nс уважением, Д : 2\ngood : y"));
        expect(r.snippets).toEqual({ "two words": "x", "a.b": "1", "с уважением, Д": "2", good: "y" });
        expect(r.skipped).toEqual([]);
        expect(r.notes).toHaveLength(1);
        expect(r.notes[0]).toMatch(/^3 triggers have spaces or separators: select the text/);
        expect(textSnippetsDataToSnippets(data("a b : 1")).notes[0]).toMatch(/^1 trigger has /);
        expect(textSnippetsDataToSnippets(data("ab : 1")).notes).toEqual([]);
    });

    it("skips '/', '\\' and '$' triggers with the reason, without failing the rest", () => {
        const r = textSnippetsDataToSnippets(data("a/b : 2\n$x : 3\nto \\ do : 4\nok : 6"));
        expect(r.snippets).toEqual({ ok: "6" });
        expect(r.skipped.map((s) => s.trigger)).toEqual(["a/b", "$x", "to \\ do"]);
        for (const { reason } of r.skipped) expect(reason).toContain("trigger contains /, \\, $");
    });

    it("a phrase is still checked for invisible characters, backticks and length", () => {
        const r = textSnippetsDataToSnippets(data(`a\u200Bb c : 1\na \`b : 2\n${"ab ".repeat(17)}c : 3`));
        expect(r.snippets).toEqual({});
        expect(r.skipped.map((s) => s.reason)).toEqual([
            "trigger contains an invisible character (U+200B)",
            `trigger has the word "\`b", which can only contain ${TRIGGER_CHARSET_UNICODE_DESCRIPTION}`,
            "trigger is longer than 50 characters",
        ]);
    });

    it("names the reserved trigger and a phrase made of punctuation only", () => {
        const r = textSnippetsDataToSnippets(data("snipsy patterns : 1\n... : 2\n() : 3\n(c) : 4"));
        expect(r.snippets).toEqual({ "(c)": "4" });
        expect(r.skipped).toEqual([
            { trigger: "snipsy patterns", reason: `trigger ${RESERVED_TRIGGER_MESSAGE}` },
            { trigger: "...", reason: "trigger has only spaces and punctuation, no letter, number or symbol" },
            { trigger: "()", reason: "trigger has only spaces and punctuation, no letter, number or symbol" },
        ]);
    });

    it("the note on phrase triggers counts the ones that are really imported", () => {
        const note = (n: number): string => `${n} trigger${n === 1 ? " has" : "s have"} spaces or separators: select the text and run "Expand trigger at cursor", or press Tab with "Expand on Tab" on`;
        const found = textSnippetsDataToSnippets(data("a b : 1\nc d : 2\ne f : 3"));
        expect(found.notes).toEqual([note(3)]);
        expect(withSelectionNotes(found.notes, ["a b", "plain"])).toEqual([note(1)]);
        expect(withSelectionNotes(found.notes, ["plain"])).toEqual([]);
        // counted with another set: `a-b` needs a selection once `-` ends a word, `a b` always does
        expect(withSelectionNotes([], ["a-b", "plain"])).toEqual([]);
        expect(withSelectionNotes([], ["a-b", "plain"], "-")).toEqual([note(1)]);
        expect(withSelectionNotes([], ["e.g.", "a b"], "-")).toEqual([note(1)]);
        expect(withSelectionNotes(["own word separators", ...found.notes], ["a b", "c d"])).toEqual([note(2), "own word separators"]);
    });

    it("skips a lone structural symbol but accepts multi-char symbol triggers", () => {
        const r = textSnippetsDataToSnippets(data("- : a\n-> : arrow\n>= : ge"));
        expect(r.snippets).toEqual({ "->": "arrow", ">=": "ge" });
        expect(r.skipped).toHaveLength(1);
        expect(r.skipped[0]?.reason).toContain("Markdown");
    });

    it("skips a trigger longer than 50 characters", () => {
        const r = textSnippetsDataToSnippets(data(`${"a".repeat(51)} : x\n${"b".repeat(50)} : y`));
        expect(Object.keys(r.snippets)).toEqual(["b".repeat(50)]);
        expect(r.skipped[0]?.reason).toContain("50");
    });

    it("skips the upstream default sample record, but only on an exact match", () => {
        const sample = "snippets : It is an obsidian plugin, that replaces your selected text.";
        const r = textSnippetsDataToSnippets(data(`${sample}\nreal : x`));
        expect(r.snippets).toEqual({ real: "x" });
        expect(r.skipped).toEqual([
            { trigger: "snippets", reason: "sample snippet from the Text Snippets plugin" },
        ]);
        const edited = textSnippetsDataToSnippets(data("snippets : my own text"));
        expect(edited.snippets).toEqual({ snippets: "my own text" });
        const other = textSnippetsDataToSnippets(
            data("sn : It is an obsidian plugin, that replaces your selected text."),
        );
        expect(Object.keys(other.snippets)).toEqual(["sn"]);
    });

    it("labels an empty trigger by its replacement, not a leading ': '", () => {
        const r = textSnippetsDataToSnippets(data(" : hello"));
        expect(r.skipped[0]?.trigger.startsWith(":")).toBe(false);
        expect(r.skipped[0]?.trigger).toContain("hello");
    });

    it("skips an empty trigger and an empty replacement", () => {
        const r = textSnippetsDataToSnippets(data(" : x\nempty : \nonlytb : $tb$"));
        expect(r.snippets).toEqual({});
        expect(r.skipped.map((s) => s.reason)).toEqual([
            "empty trigger",
            "empty replacement",
            "only tab stops or cursor markers, nothing to insert",
        ]);
    });

    it("skips records that hold only stops or cursor markers, however they are written", () => {
        const r = textSnippetsDataToSnippets(data([
            `ten : ${"$tb$".repeat(10)}`,
            "lit : {{tab:1}}{{tab:2}}",
            "end : $end$",
            "mix : $tb$$end$$tb$",
            "keep : $tb$x",
        ].join("\n")));
        expect(r.snippets).toEqual({ keep: "$|x" });
        expect(r.skipped).toEqual(
            ["ten", "lit", "end", "mix"].map((trigger) => ({
                trigger,
                reason: "only tab stops or cursor markers, nothing to insert",
            })),
        );
    });

    it("skips a replacement over the install limit", () => {
        const r = textSnippetsDataToSnippets(data(`big : ${"x".repeat(10001)}\nok : y`));
        expect(r.snippets).toEqual({ ok: "y" });
        expect(r.skipped[0]?.reason).toContain("10000");
    });
});

describe("textSnippetsDataToSnippets: prototype keys (S-008)", () => {
    it("imports `constructor`, `toString` and `__proto__` triggers as plain data", () => {
        const r = textSnippetsDataToSnippets(
            data("constructor : c\ntoString : t\n__proto__ : p\nhasOwnProperty : h"),
        );
        expect(Object.getPrototypeOf(r.snippets)).toBe(Object.prototype);
        expect(Object.keys(r.snippets).sort()).toEqual(["__proto__", "constructor", "hasOwnProperty", "toString"]);
        expect(Object.prototype.hasOwnProperty.call(r.snippets, "__proto__")).toBe(true);
        expect(Object.entries(r.snippets).find(([k]) => k === "__proto__")?.[1]).toBe("p");
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });

    it("a repeated `__proto__` trigger is deduplicated, not treated as a prototype write", () => {
        const r = textSnippetsDataToSnippets(data("__proto__ : a\n__proto__ : b"));
        expect(Object.entries(r.snippets)).toEqual([["__proto__", "b"]]);
        expect(r.skipped).toHaveLength(1);
    });
});

describe("textSnippetsDataToSnippets: snippets cache fallback", () => {
    it("uses `snippets` only when snippets_file is absent", () => {
        const r = textSnippetsDataToSnippets(
            JSON.stringify({ snippets: ["a : one", "b : two$end$", "bad line"] }),
        );
        expect(r.snippets).toEqual({ a: "one", b: "two$|" });
        expect(r.skipped).toHaveLength(1);
    });

    it("prefers snippets_file over a stale `snippets` cache", () => {
        const r = textSnippetsDataToSnippets(
            JSON.stringify({ snippets_file: "new : fresh", snippets: ["old : stale"] }),
        );
        expect(r.snippets).toEqual({ new: "fresh" });
    });

    it("an empty snippets_file is the truth: nothing is imported from the cache", () => {
        const r = textSnippetsDataToSnippets(JSON.stringify({ snippets_file: "", snippets: ["old : stale"] }));
        expect(r.snippets).toEqual({});
    });
});

describe("textSnippetsDataToSnippets: malformed input", () => {
    it("throws a clear error on invalid JSON", () => {
        expect(() => textSnippetsDataToSnippets("{not json")).toThrow(/not valid JSON/);
    });

    it("keeps the parser's error as the cause of the invalid JSON error", () => {
        let thrown: unknown;
        try {
            textSnippetsDataToSnippets("{not json");
        } catch (err) {
            thrown = err;
        }
        expect((thrown as Error).cause).toBeInstanceOf(SyntaxError);
    });

    it("throws when the top level is not an object", () => {
        expect(() => textSnippetsDataToSnippets("[]")).toThrow(/JSON object/);
        expect(() => textSnippetsDataToSnippets("null")).toThrow(/JSON object/);
        expect(() => textSnippetsDataToSnippets('"x"')).toThrow(/JSON object/);
    });

    it("throws when snippets_file is not a string", () => {
        expect(() => textSnippetsDataToSnippets(JSON.stringify({ snippets_file: 5 }))).toThrow(/snippets_file/);
        expect(() => textSnippetsDataToSnippets(JSON.stringify({ snippets_file: ["a : b"] }))).toThrow(/snippets_file/);
    });

    it("throws when the snippets cache is not a list of strings", () => {
        expect(() => textSnippetsDataToSnippets(JSON.stringify({ snippets: "a : b" }))).toThrow(/'snippets'/);
        expect(() => textSnippetsDataToSnippets(JSON.stringify({ snippets: ["a : b", 3] }))).toThrow(/'snippets'/);
    });
});

describe("textSnippetsDataToSnippets: Unicode triggers", () => {
    const keep = (trigger: string): boolean => {
        const r = textSnippetsDataToSnippets(data(`${trigger} : x`));
        return Object.prototype.hasOwnProperty.call(r.snippets, trigger.normalize("NFC"));
    };

    it("keeps Cyrillic, Greek, CJK and accented triggers", () => {
        const r = textSnippetsDataToSnippets(
            data("прив : Привет!\nδ : delta\n日付 : today\ncafé : coffee\nok : fine"),
        );
        expect(r.snippets).toEqual({
            "прив": "Привет!",
            "δ": "delta",
            "日付": "today",
            "café": "coffee",
            ok: "fine",
        });
        expect(r.skipped).toEqual([]);
    });

    it("keeps digits of other scripts and mixes with the ASCII symbols", () => {
        expect(keep("٣x")).toBe(true); // Arabic-Indic digit
        expect(keep("прив=б")).toBe(true);
        expect(keep("привет_1")).toBe(true);
    });

    it("turns an NFD trigger into the NFC one the editor types", () => {
        const nfd = "cafe\u0301";
        const r = textSnippetsDataToSnippets(data(`${nfd} : coffee`));
        expect(Object.keys(r.snippets)).toEqual(["caf\u00e9"]);
    });

    it("collapses NFD and NFC duplicates into one trigger, later kept", () => {
        const r = textSnippetsDataToSnippets(data("cafe\u0301 : first\ncaf\u00e9 : second"));
        expect(r.snippets).toEqual({ "caf\u00e9": "second" });
        expect(r.skipped).toEqual([{ trigger: "caf\u00e9", reason: "duplicate trigger, later one kept" }]);
    });

    it("keeps @, #, %, emoji and other symbols exactly as written", () => {
        const triggers = [
            "@me", "#t", "50%", "\u{1F600}", "x\u{1F600}", "\u2764\uFE0F", "\u{1F1F7}\u{1F1F8}", "1\uFE0F\u20E3",
            "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}", "€", "→x", "№",
        ];
        const r = textSnippetsDataToSnippets(data(triggers.map((t, i) => `${t} : r${i}`).join("\n")));
        expect(r.skipped).toEqual([]);
        expect(r.snippets).toEqual(Object.fromEntries(triggers.map((t, i) => [t, `r${i}`])));
    });

    it.each([
        ["a keycap without U+FE0F", "1\u20E3", "trigger has a keycap without the variation selector U+FE0F, so it is not a whole emoji"],
        ["a combining mark after an emoji", "\u{1F600}\u0301", "trigger has a combining mark right after an emoji"],
    ])("names the problem for %s", (_name, trigger, reason) => {
        const r = textSnippetsDataToSnippets(data(`${trigger} : x\nok : y`));
        expect(r.snippets).toEqual({ ok: "y" });
        expect(r.skipped).toEqual([{ trigger, reason }]);
    });

    it.each(["#", "##", "######", "%%"])("skips the block marker %s and says what it would rewrite", (trigger) => {
        const r = textSnippetsDataToSnippets(data(`${trigger} : x\nok : y`));
        expect(r.snippets).toEqual({ ok: "y" });
        expect(r.skipped).toEqual([
            { trigger, reason: expect.stringContaining("Markdown headings and Obsidian comments") as string },
        ]);
    });

    it.each(["a/b", "price$", "my price$"])("still skips %s (/ and $)", (trigger) => {
        const r = textSnippetsDataToSnippets(data(`${trigger} : x`));
        expect(r.snippets).toEqual({});
        expect(r.skipped.map((s) => s.trigger)).toEqual([trigger]);
    });

    it.each([
        ["zero-width joiner", "a\u200Db"],
        ["zero-width space", "a\u200Bb"],
        ["right-to-left override", "a\u202Eb"],
        ["private-use marker U+E002", "a\uE002"],
        ["variation selector", "a\uFE0F"],
        ["Hangul filler U+115F", "a\u115F"],
        ["Hangul filler U+1160", "a\u1160"],
        ["Hangul filler U+3164", "a\u3164"],
        ["Hangul filler U+FFA0", "a\uFFA0"],
        ["Khmer invisible vowel U+17B4", "a\u17B4"],
        ["Khmer invisible vowel U+17B5", "a\u17B5"],
        ["Khitan filler U+16FE4", "a\u{16FE4}"],
        ["Brahmi number joiner U+1107F", "a\u{1107F}"],
        ["Duployan thick letter selector U+1BC9D", "a\u{1BC9D}"],
        ["Egyptian hieroglyph mirror U+13440", "a\u{13440}"],
        ["Mongolian selector U+180F (range end)", "a\u180F"],
        ["variation selector U+FE0F (range end)", "a\uFE0F"],
        ["supplementary selector U+E01EF (range end)", "a\u{E01EF}"],
        ["Mongolian free variation selector", "a\u180B"],
        ["supplementary variation selector", "a\u{E0100}"],
        ["combining grapheme joiner", "a\u034F"],
        ["lone combining mark", "\u0301"],
        ["mark-leading trigger", "\u0301a"],
        ["enclosing mark", "a\u20DD"],
        ["no-break space", "a\u00A0b"],
        ["slash", "a/b"],
        ["dollar", "a$b"],
        ["backslash", "a\\b"],
        ["control character", "a\u0007b"],
    ])("still skips a trigger with %s", (_name, trigger) => {
        const r = textSnippetsDataToSnippets(data(`${trigger} : x\nok : y`));
        expect(r.snippets).toEqual({ ok: "y" });
        expect(r.skipped).toHaveLength(1);
    });

    it("names the invisible character when a trigger holds a joiner or filler", () => {
        const zwnj = textSnippetsDataToSnippets(data("\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645 : x"));
        expect(zwnj.skipped[0]?.reason).toBe("trigger contains an invisible character (U+200C)");
        const zwj = textSnippetsDataToSnippets(data("a\u200Db : x"));
        expect(zwj.skipped[0]?.reason).toBe("trigger contains an invisible character (U+200D)");
        const filler = textSnippetsDataToSnippets(data("a\u3164 : x"));
        expect(filler.skipped[0]?.reason).toBe("trigger contains an invisible character (U+3164)");
        const supp = textSnippetsDataToSnippets(data("a\u{E0100} : x"));
        expect(supp.skipped[0]?.reason).toBe("trigger contains an invisible character (U+E0100)");
        const soft = textSnippetsDataToSnippets(data("при\u00ADвет : x"));
        expect(soft.skipped[0]?.reason).toBe("trigger contains an invisible character (U+00AD)");
        const zwsp = textSnippetsDataToSnippets(data("a\u200Bb : x"));
        expect(zwsp.skipped[0]?.reason).toBe("trigger contains an invisible character (U+200B)");
    });

    it("names what is allowed when a trigger has a character it cannot take", () => {
        const r = textSnippetsDataToSnippets(data("`x : smile"));
        expect(r.skipped[0]?.reason).toContain("letters of any language");
    });

    it("keeps an own-property key `__proto__`-like trigger safe with Unicode neighbours", () => {
        const r = textSnippetsDataToSnippets(data("__proto__ : a\nприв : b"));
        expect(Object.keys(r.snippets)).toEqual(["__proto__", "прив"]);
    });
});

describe("textSnippetsDataToSnippets: word delimiters (B-258)", () => {
    const DEFAULT = "$()[]{}<>,.!?;:'\"\\/";
    const separators = (extra: Record<string, unknown>): string | undefined =>
        textSnippetsDataToSnippets(data("a : b", extra)).separators;

    it("offers nothing when they are absent, not a string, or the defaults in any order", () => {
        expect(separators({})).toBeUndefined();
        expect(separators({ wordDelimiters: 5 })).toBeUndefined();
        expect(separators({ wordDelimiters: DEFAULT })).toBeUndefined();
        expect(separators({ wordDelimiters: ` ${Array.from(DEFAULT).reverse().join("")}` })).toBeUndefined();
    });

    it("hands over a changed set, usable characters only; an empty one too", () => {
        expect(separators({ wordDelimiters: " .,-a" })).toBe(".,-");
        expect(separators({ wordDelimiters: "" })).toBe("");
    });
});

describe("textSnippetsDataToSnippets: the extra defaults of Text Snippets are always dropped (B-258)", () => {
    const DEFAULT = "$()[]{}<>,.!?;:'\"\\/";
    const separators = (wordDelimiters: string): string | undefined =>
        textSnippetsDataToSnippets(data("a : b", { wordDelimiters })).separators;

    it("keeps `-` added to the defaults without `$ < > \\ /`, so `->`, `=>` and `<=` still type", () => {
        expect(separators(`${DEFAULT}-`)).toBe("()[]{},.!?;:'\"-");
        expect(separators(`${DEFAULT}-`)).not.toMatch(/[<>$\\/]/);
    });
    it("a set that is Snipsy's default after the extras are dropped is not offered", () => {
        expect(separators(".,!?;:()[]{}'\"")).toBeUndefined();
        expect(separators(`<>${DEFAULT}`)).toBeUndefined();
    });
    it("a removed default stays removed, and the extras go from a set without them too", () => {
        expect(separators("$<>.,")).toBe(".,");
        expect(separators("$<>\\/")).toBe("");
    });
});

describe("textSnippetsDataToSnippets: code ranges with many backtick runs", () => {
    it("a record with backtick runs of growing length still turns its `$tb$` markers into stops", () => {
        let line = "";
        for (let len = 1; line.length < 9_000; len++) line += `${"`".repeat(len)} `;
        const r = textSnippetsDataToSnippets(data(`t : ${line}$tb$ x $tb$`));
        expect(r.snippets["t"]).toMatch(/\$1 x \$2$/);
        expect(r.snippets["t"]?.startsWith("` ``")).toBe(true);
    });
});

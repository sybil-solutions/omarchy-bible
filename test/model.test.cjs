const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const context = { console, JSON, Math, String, parseInt, Date, Array, Object };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "Model.js"), "utf8"), context, { filename: "Model.js" });

function load(id) {
  return JSON.parse(fs.readFileSync(path.join(root, "data", `${id}.json`), "utf8"));
}

const kjv = load("kjv");
const kjva = load("kjva");
const apocrypha = load("apocrypha");
const options = { red: "#c95656", accent: "#e5c07b", redLetters: true };

function plain(value) { return JSON.parse(JSON.stringify(value)); }

function chapter(translation, book, number) {
  return context.chapterItems(translation, book, number, options);
}

test("the canon carries the deuterocanon and the pseudepigrapha", () => {
  assert.equal(context.CANON.length, 97);
  assert.ok(context.canonBook("tob"));
  assert.ok(context.canonBook("sir"));
  assert.ok(context.canonBook("1en"));
  assert.equal(context.bookList(kjv).length, 66);
  assert.equal(context.bookList(kjva).length, 80);
  assert.equal(context.bookList(apocrypha).length, 6);
  assert.equal(context.hasBook(kjva, "tob"), true);
  assert.equal(context.hasBook(kjv, "tob"), false);
  assert.equal(context.hasBook(apocrypha, "1en"), true);
});

test("reference parser accepts the shapes the jump field promises", () => {
  const cases = [
    ["jn 3:16", "jhn", 3, 16],
    ["Rom 8", "rom", 8, 0],
    ["1co13", "1co", 13, 0],
    ["revalation 21", "rev", 21, 0],
    ["ps 23", "psa", 23, 0],
    ["song of solomon 2", "sng", 2, 0],
    ["1 john 4:8", "1jn", 4, 8],
    ["3:16", "jhn", 3, 16],
    ["tobit 6:3", "tob", 6, 3],
    ["ecclesiasticus 2", "sir", 2, 0],
    ["enoch 2", "1en", 2, 0],
    ["jubilees 50:1", "jub", 50, 1],
  ];
  for (const [input, book, number, verse] of cases) {
    const parsed = context.parseReference(input, input === "3:16" ? "jhn" : "gen", kjva);
    assert.ok(parsed, input);
    assert.equal(parsed.book, book, input);
    assert.equal(parsed.chapter, number, input);
    assert.equal(parsed.verse, verse, input);
  }
  assert.equal(context.parseReference("nonsense", "gen", kjva), null);
});

test("John 3:16 is typeset with words of Christ in the chosen red", () => {
  const items = chapter(kjv, "jhn", 3);
  const verse = items.find((item) => item.type === "verse" && item.number === 16);
  assert.match(verse.html, /^<font color="#c95656">/);
  assert.match(verse.html, /For God so loved the world/);
});

test("span offsets survive curly quotes (byte offsets were converted)", () => {
  const genesis = chapter(kjv, "gen", 4);
  const verse = genesis.find((item) => item.type === "verse" && item.number === 9);
  assert.match(verse.html, /<i>is<\/i> Abel/);
  assert.match(verse.html, /<i>Am<\/i> I my brother’s keeper/);
});

test("turning red letters off removes the font wrapper", () => {
  const items = context.chapterItems(kjv, "jhn", 3, { ...options, redLetters: false });
  const verse = items.find((item) => item.type === "verse" && item.number === 16);
  assert.doesNotMatch(verse.html, /<font/);
});

test("chapter data keeps poetry marks and headings out of the verse body", () => {
  const psalm = chapter(kjv, "psa", 23);
  assert.equal(psalm.filter((item) => item.type === "verse").length, 6);
  assert.equal(psalm[0].html, "The <span style=\"font-variant:small-caps\">LORD</span> <i>is</i> my shepherd; I shall not want.");
});

test("deuterocanon is typeset from the KJV Apocrypha", () => {
  const tobit = chapter(kjva, "tob", 1);
  assert.ok(tobit[0].text.startsWith("The book of the words of Tobit"));
  assert.equal(context.referenceLabel(kjva, "tob", 1, 2), "Tobit 1:2");
  // The Rest of Esther keeps its KJV chapter numbers.
  assert.equal(context.chapterCount(kjva, "estg"), 7);
  assert.equal(context.firstChapter(kjva, "estg"), 10);
  assert.equal(context.referenceLabel(kjva, "estg", 12, 1), "The Rest of Esther 12:1");
  assert.ok(context.chapterVerses(kjva, "estg", 12).length > 0);
  // KJVA carries the whole Bible, so the psalm-picker special case still works.
  assert.equal(context.chapterLabel(kjva, "psa", 23), "Psalm 23");
});

test("the extra collection has Maccabees, Psalm 151, Enoch and Jubilees", () => {
  assert.equal(context.chapterCount(apocrypha, "1en"), 108);
  assert.equal(context.chapterCount(apocrypha, "jub"), 50);
  assert.equal(context.chapterCount(apocrypha, "3ma"), 7);
  assert.equal(context.chapterCount(apocrypha, "4ma"), 18);
  assert.equal(context.chapterCount(apocrypha, "ps151"), 1);
  const psalm = chapter(apocrypha, "ps151", 1);
  assert.equal(psalm.filter((item) => item.type === "verse").length, 7);
  assert.match(psalm[0].text, /small among my brethren/);
  assert.match(chapter(apocrypha, "1en", 1)[0].text, /^The words of the blessing of Enoch/);
});

test("library groups only the books the translation carries", () => {
  const groups = context.libraryGroups(kjva);
  assert.deepEqual(Array.from(groups, (group) => group.title), ["Old Testament", "Deuterocanon", "New Testament"]);
  assert.equal(groups[1].books.length, 14);
  const apocGroups = context.libraryGroups(apocrypha);
  assert.deepEqual(Array.from(apocGroups, (group) => group.title), ["Deuterocanon", "Pseudepigrapha"]);
  const missing = context.missingGroups(kjv);
  assert.ok(missing.find((group) => group.title === "Deuterocanon").books.length > 0);
});

test("sequential navigation walks into the apocrypha", () => {
  assert.deepEqual(plain(context.nextChapter(kjva, "mal", 4, 1)), { book: "1es", chapter: 1 });
  assert.deepEqual(plain(context.nextChapter(kjv, "mal", 4, 1)), { book: "mat", chapter: 1 });
  assert.equal(context.nextBook(kjva, "mal", 1), "1es");
  assert.equal(context.nextBook(kjv, "mal", 1), "mat");
  assert.equal(context.nextChapter(kjva, "gen", 1, -1), null);
});

test("search requires every token and supports quoted phrases", () => {
  const index = context.buildSearchIndex(kjv);
  const phrase = Array.from(context.search(index, '"still waters"', options, 10, kjv), (hit) => hit.reference);
  assert.deepEqual(phrase, ["Psalm 23:2"]);
  const every = context.search(index, "God so loved", options, 5, kjv);
  assert.ok(every.some((hit) => hit.reference === "John 3:16"));
  assert.equal(context.search(index, "God so loved -world", options, 50, kjv).some((hit) => hit.reference === "John 3:16"), false);
});

test("search reaches the deuterocanon in a translation that carries it", () => {
  const index = context.buildSearchIndex(kjva);
  const hits = context.search(index, "Tobit", options, 5, kjva);
  assert.ok(hits.length > 0);
  assert.ok(hits.every((hit) => hit.reference.startsWith("Tobit")));
});

test("activity grid ends today, stays private and counts chapters per day", () => {
  const now = new Date(2026, 9, 20); // Tuesday
  const yesterday = new Date(2026, 9, 19);
  const activity = {
    days: {
      [context.dateKey(now)]: { c: 3, k: ["jhn:3", "jhn:4", "jhn:5"] },
      [context.dateKey(yesterday)]: { c: 1, k: ["psa:23"] }
    },
    seen: ["jhn:3", "jhn:4", "jhn:5", "psa:23"],
    books: ["jhn", "psa"]
  };
  const view = context.activityView(activity, now);
  assert.equal(view.cells.length, 135); // 19 full weeks + Monday + Tuesday
  assert.equal(view.cells[view.cells.length - 1], 4);
  assert.equal(view.labels[view.labels.length - 1], "Tue Oct 20  3 chapters");
  assert.equal(view.streak, 2);
  assert.equal(view.week, 4);
  assert.equal(view.chapters, 4);
  assert.equal(view.books, 2);
  assert.equal(view.activeDays, 2);
  assert.equal(view.since, "since Oct 19");
  assert.equal(view.empty, false);
});

test("an empty activity file produces a blank grid, not a broken one", () => {
  const view = context.activityView({ days: {}, seen: [], books: [] }, new Date(2026, 9, 20));
  assert.ok(view.cells.length > 0);
  assert.equal(view.chapters, 0);
  assert.equal(view.streak, 0);
  assert.equal(view.empty, true);
  assert.ok(view.cells.every((level) => level === 0));
});

test("the passage of the day is stable within a day and inside the translation", () => {
  for (const translation of [kjv, kjva, apocrypha]) {
    const first = context.dailyReference(translation, new Date(2026, 11, 5, 0, 5));
    const last = context.dailyReference(translation, new Date(2026, 11, 5, 23, 55));
    assert.deepEqual(plain(first), plain(last));
    const picks = new Set();
    for (let day = 1; day <= 31; day++) {
      const pick = context.dailyReference(translation, new Date(2026, 11, day));
      assert.ok(context.hasBook(translation, pick.book), `${translation.id}: ${pick.book}`);
      assert.ok(pick.chapter >= context.firstChapter(translation, pick.book));
      assert.ok(pick.chapter < context.firstChapter(translation, pick.book) + context.chapterCount(translation, pick.book));
      const verses = context.chapterVerses(translation, pick.book, pick.chapter);
      assert.ok(verses.some((verse) => verse[0] === pick.verse), `verse ${pick.verse} is not in the chapter`);
      picks.add(`${pick.book}:${pick.chapter}:${pick.verse}`);
    }
    assert.ok(picks.size > 24, `a month should not repeat: ${picks.size} distinct picks`);
  }
});

test("the daily reading names the passage and gives its text", () => {
  const reading = context.dailyReading(kjva, new Date(2026, 11, 9));
  assert.equal(reading.date, "2026-12-09");
  assert.ok(reading.text.length > 0);
  assert.ok(reading.reference.length > 0);
  assert.equal(reading.translation, "KJVA");
});

test("a new local date gives a new passage", () => {
  const a = context.dailyReference(kjv, new Date(2026, 11, 5));
  const b = context.dailyReference(kjv, new Date(2026, 11, 6));
  assert.notEqual(`${a.book}:${a.chapter}:${a.verse}`, `${b.book}:${b.chapter}:${b.verse}`);
});

test("the Gnostic Gospels are their own translation at the end of the canon", () => {
  const gnos = load("gnostic");
  assert.equal(gnos.books.length, 11);
  assert.equal(context.bookList(gnos).length, 11);
  assert.equal(context.hasBook(gnos, "gth"), true);
  assert.equal(context.hasBook(kjva, "gth"), false);
  assert.equal(context.nextBook(gnos, "gemypt", -1), "dialsav");
  assert.deepEqual(Array.from(context.libraryGroups(gnos), (group) => group.title), ["Gnostic Gospels"]);
  assert.equal(context.libraryGroups(gnos)[0].books.length, 11);
  assert.equal(context.chapterCount(gnos, "gth"), 1);
  assert.equal(context.chapterVerses(gnos, "gth", 1).length, 114);
  assert.equal(context.chapterVerses(gnos, "gphil", 1).length, 102);
  assert.equal(context.chapterVerses(gnos, "apocjn", 1).length, 21);
  assert.match(context.plainText(context.verseData(gnos, "gth", 1, 1)), /^These are the hidden sayings.*And he said/);
  assert.match(context.plainText(context.verseData(gnos, "gmary", 1, 1)), /matter/);
});

test("a one-chapter book is cited by name and a number after it is a verse", () => {
  const gnos = load("gnostic");
  assert.equal(context.referenceLabel(gnos, "gth", 1, 34), "Gospel of Thomas 34");
  assert.equal(context.referenceLabel(gnos, "jub", 1, 1), "Jubilees 1:1");
  assert.equal(context.chapterLabel(gnos, "gth", 1), "Gospel of Thomas");
  assert.equal(context.chapterLabel(kjv, "jud", 1), "Jude");
  const parsed = context.parseReference("thomas 34", "gen", gnos);
  assert.deepEqual(plain(parsed), { book: "gth", chapter: 1, verse: 34, end: 34 });
  const jude = context.parseReference("jude 5", "gen", kjv);
  assert.deepEqual(plain(jude), { book: "jud", chapter: 1, verse: 5, end: 5 });
  const verseOnly = context.parseReference("12", "gth", gnos);
  assert.deepEqual(plain(verseOnly), { book: "gth", chapter: 1, verse: 12, end: 12 });
  assert.equal(context.canonReference("gth", 1, 34), "Gospel of Thomas 34");
});

test("numbered state files migrate to book ids", () => {
  const saved = {
    version: 1,
    last: { book: 42, chapter: 3, verse: 16 },
    highlights: { "42:3:16": 2, "0:1:1": 1 },
    bookmarks: { "18:23:1": 1 },
    notes: { "65:21:4": "new heaven" }
  };
  const migrated = context.migrateState(saved);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.last.book, "jhn");
  assert.deepEqual(plain(migrated.highlights), { "jhn:3:16": 2, "gen:1:1": 1 });
  assert.deepEqual(plain(migrated.bookmarks), { "psa:23:1": 1 });
  assert.deepEqual(plain(migrated.notes), { "rev:21:4": "new heaven" });
});

test("numbered reading history migrates too", () => {
  const activity = context.migrateActivity({
    version: 1,
    days: { "2026-12-09": { c: 2, k: ["42:3", "39:1"] } },
    seen: ["42:3", "39:1"],
    books: [42, 39]
  });
  assert.equal(activity.version, 2);
  assert.deepEqual(plain(activity.days["2026-12-09"].k), ["jhn:3", "mat:1"]);
  assert.deepEqual(plain(activity.seen), ["jhn:3", "mat:1"]);
  assert.deepEqual(plain(activity.books), ["jhn", "mat"]);
});

test("the daily file migrates a numeric book", () => {
  const daily = context.migrateDaily({ date: "2026-12-09", book: 42, chapter: 3, verse: 16 });
  assert.equal(daily.book, "jhn");
  assert.equal(daily.chapter, 3);
  assert.equal(daily.verse, 16);
  assert.deepEqual(plain(context.migrateDaily(null)), { date: "", book: "", chapter: 0, verse: 0 });
});

test("schema-2 state is not migrated twice", () => {
  const state = { version: 2, last: { book: "tob", chapter: 1 }, highlights: { "tob:1:1": 1 } };
  assert.equal(context.migrateState(state), state);
});

test("a chapter flows as the translators' blocks, a run for each verse in one", () => {
  const flow = context.chapterFlow(kjv, "gen", 1, options);
  assert.equal(flow.verses, 31);
  assert.equal(flow.first, 1);
  assert.ok(flow.blocks.every((block) => block.type === "p"));
  // Verse 2 has no paragraph mark, so it continues the paragraph verse 1 opened.
  assert.deepEqual(plain(flow.blocks[0].runs.map((run) => run.verse)), [1, 2]);
  assert.match(flow.blocks[0].runs[1].html, /<i>was<\/i>/);
  const numbers = flow.blocks.flatMap((block) => block.runs.filter((run) => run.lead).map((run) => run.verse));
  assert.deepEqual(plain(numbers), Array.from({ length: 31 }, (_, index) => index + 1));
});

test("poetry keeps its lines and levels in the flow", () => {
  const web = load("web");
  const flow = context.chapterFlow(web, "psa", 23, options);
  assert.deepEqual(plain(flow.blocks.slice(0, 4).map((block) => block.type + block.level)), ["q1", "q2", "q1", "q2"]);
  assert.equal(flow.blocks[0].runs[0].html, "The LORD is my shepherd;");
  assert.equal(flow.blocks[1].runs[0].lead, false, "a second line of a verse carries no number");
  assert.equal(flow.blocks[1].runs[0].last, true);
});

test("the flow never changes the text", () => {
  const flow = context.chapterFlow(apocrypha, "1en", 1, options);
  const text = flow.blocks.map((block) => block.runs.map((run) => run.html).join(" ")).join(" ");
  const source = context.chapterVerses(apocrypha, "1en", 1).map((verse) => context.esc(verse[2].trim())).join(" ");
  assert.equal(text, source);
});

function flowStyle(extra) {
  return Object.assign({
    line: 32, gap: 10, gutter: 46, indent: 22, numberSize: 14, labelSize: 13, digit: 8, dash: 7, pixel: "data:,",
    number: "#999999", soft: "#aaaaaa", strong: "#ffffff", accent: "#ffcc00",
    iconFont: "Icons", bookmarkGlyph: "B", noteGlyph: "N", chapterHead: ""
  }, extra || {});
}

test("every chapter of every bundled canon sets each verse on a row of its own", () => {
  for (const translation of [kjv, kjva, apocrypha]) {
    for (const book of context.bookList(translation)) {
      for (let number = book.first; number < book.first + book.chapters; number++) {
        const flow = context.chapterFlow(translation, book.id, number, options);
        const page = context.flowHtml(flow, flowStyle());
        const verses = context.chapterVerses(translation, book.id, number);
        const where = `${translation.id} ${book.id} ${number}`;
        assert.deepEqual(plain(page.verses), verses.map((verse) => verse[0]), where);
        assert.equal(page.blocks.filter((block) => block.lead).length, verses.length, where);
        assert.equal(page.html.split(context.MARK_BLOCK).length - 1, page.blocks.length, where);
        assert.equal((page.html.match(/<p /g) || []).length, page.blocks.length, where);
      }
    }
  }
});

test("a verse is a block with its number hung in the gutter", () => {
  const flow = context.chapterFlow(kjv, "jhn", 3, options);
  const page = context.flowHtml(flow, flowStyle({ highlights: { 16: "#333311" }, bookmarks: { 16: true }, notes: { 17: true } }));
  assert.equal(page.blocks.length, 36);
  assert.ok(page.blocks.every((block) => block.lead && !block.heading));
  assert.equal(page.blocks[0].margin, 0, "nothing above the first block");
  assert.ok(page.blocks.slice(1).every((block) => block.margin === 10), "the gap between two verses");
  assert.equal((page.html.match(/line-height:32px;-qt-line-height-type:fixed;/g) || []).length, 36);
  // The row starts at the gutter's left edge and the words 46px in: 46 - 9 (the
  // gap) - 16 (two figures) of padding, the number, and 9 more.
  assert.match(page.html, /margin-left:46px;text-indent:-46px;[^>]*">⁣<img [^>]*width="21"[^>]*\/><span style="font-size:14px;color:#ffcc00;">16<\/span><img [^>]*width="9"[^>]*\/><span style="background-color:#333311;">/);
  assert.match(page.html, /<img [^>]*width="29"[^>]*\/><span style="font-size:14px;color:#999999;">3<\/span>/);
  // A bookmark or a note is a small mark after the verse's last word.
  assert.match(page.html, /everlasting life\.(<\/font>)?<\/span><span style="font-family:'Icons';[^>]*>&nbsp;&nbsp;B<\/span><\/p>/);
  assert.match(page.html, /&nbsp;&nbsp;N<\/span><\/p>/);
  assert.ok(!page.html.includes("<br"), "rows are blocks, not line breaks");
});

test("poetry lines sit under their verse, indented by level with turnovers further in", () => {
  const flow = context.chapterFlow(load("web"), "psa", 23, options);
  const page = context.flowHtml(flow, flowStyle({ chapterHead: "Psalm 23" }));
  assert.match(page.html, /^<p style="margin:0;margin-left:46px;[^>]*">⁣<span [^>]*>PSALM 23<\/span><\/p>/);
  assert.deepEqual(plain(page.blocks[0]), { margin: 0, heading: true, verse: 0, lead: false });
  // "The LORD is my shepherd;" opens verse 1 at level 1: 33px of turnover.
  assert.match(page.html, /margin-left:79px;text-indent:-79px;[^>]*">⁣<img [^>]*\/><span [^>]*>1<\/span><img [^>]*width="9"[^>]*\/>The LORD is my shepherd;/);
  // "I shall lack nothing." is its second line, a level further in, with no number.
  assert.match(page.html, /margin-left:101px;text-indent:-33px;[^>]*">⁣I shall lack nothing\./);
  const second = page.blocks.findIndex((block) => block.verse === 1 && !block.lead);
  assert.equal(page.blocks[second].margin, 0, "the lines of a verse are set solid");
});

test("pages break between verses, and a heading goes over with its verse", () => {
  const verse = (number, lead = true) => ({ margin: 10, heading: false, verse: number, lead });
  const heading = { margin: 20, heading: true, verse: 0, lead: false };
  // Three two-line verses of 32px lines: 64 + 10 + 64 + 10 + 64.
  let result = context.paginate([verse(1), verse(2), verse(3)], [2, 2, 2], 32, 150);
  assert.deepEqual(plain(result.tops), [0, 74, 148]);
  assert.deepEqual(plain(result.pages), [{ top: 0, bottom: 138, first: 0, last: 1 }, { top: 148, bottom: 212, first: 2, last: 2 }]);
  assert.deepEqual(plain(result.spans), { 1: [0, 0], 2: [1, 1], 3: [2, 2] });
  // The space above the verse that opens a page stays behind.
  assert.equal(result.pages[1].top, result.tops[2]);

  // A heading that would end a page is carried to the next with its verse.
  result = context.paginate([verse(1), heading, verse(2)], [3, 1, 2], 32, 160);
  assert.deepEqual(plain(result.pages.map((page) => [page.first, page.last])), [[0, 0], [1, 2]]);

  // The lines of one verse stay together, poetry included.
  result = context.paginate([verse(1), verse(2), verse(2, false), verse(2, false)], [2, 1, 1, 1], 32, 140);
  assert.deepEqual(plain(result.pages.map((page) => [page.first, page.last])), [[0, 0], [1, 3]]);
  assert.deepEqual(plain(result.spans[2]), [1, 3]);

  // A book's title takes room on the first page only.
  result = context.paginate([verse(1), verse(2), verse(3)], [2, 2, 2], 32, 300, 100);
  assert.deepEqual(plain(result.pages.map((page) => [page.first, page.last])), [[0, 0], [1, 2]]);

  // Only a verse taller than a page is broken, and then between two lines.
  result = context.paginate([verse(1), verse(2)], [9, 1], 32, 128);
  assert.deepEqual(plain(result.pages.map((page) => [page.top, page.bottom])), [[0, 128], [128, 256], [256, 330]]);
  assert.equal(result.pages[2].last, 1, "the next verse follows on the page the long one ends on");

  // A single short verse is one page.
  result = context.paginate([verse(1)], [1], 32, 500);
  assert.deepEqual(plain(result.pages), [{ top: 0, bottom: 32, first: 0, last: 0 }]);
});

test("Psalm 119 pages without splitting a verse", () => {
  const flow = context.chapterFlow(kjv, "psa", 119, options);
  const page = context.flowHtml(flow, flowStyle({ chapterHead: "Psalm 119" }));
  assert.equal(page.verses.length, 176);
  const counts = page.blocks.map((block) => (block.heading ? 1 : 2));
  const result = context.paginate(page.blocks, counts, 32, 560, 420);
  assert.ok(result.pages.length > 10);
  for (const leaf of result.pages) {
    assert.ok(leaf.bottom - leaf.top <= 560);
    assert.ok(!page.blocks[leaf.last].heading, "no page ends on a heading");
    const next = page.blocks[leaf.last + 1];
    assert.ok(!next || next.lead || next.heading, "a page ends where a verse does");
  }
  assert.equal(result.pages[result.pages.length - 1].last, page.blocks.length - 1);
});

test("the library lists the whole canon and says which translation opens a book", () => {
  const rows = context.libraryRows(kjv, "");
  const groups = rows.filter((row) => row.type === "group");
  assert.deepEqual(plain(groups.map((row) => [row.title, row.count, row.total])), [
    ["Old Testament", 39, 39], ["Deuterocanon", 0, 18], ["New Testament", 27, 27],
    ["Pseudepigrapha", 0, 2], ["Gnostic Gospels", 0, 11],
  ]);
  assert.equal(rows.filter((row) => row.type === "book").length, 97);
  const tobit = rows.find((row) => row.id === "tob");
  assert.equal(tobit.available, false);
  assert.equal(tobit.via, "kjva");
  assert.equal(tobit.viaAbbrev, "KJVA");
  const enoch = rows.find((row) => row.id === "1en");
  assert.equal(enoch.viaAbbrev, "APOC");
  const thomas = rows.find((row) => row.id === "gth");
  assert.equal(thomas.available, false);
  assert.equal(thomas.viaAbbrev, "GNOS");
  assert.equal(rows.find((row) => row.id === "estg").first, 10);
  assert.equal(rows.find((row) => row.id === "jhn").available, true);
  const sections = rows.filter((row) => row.type === "section").map((row) => row.title);
  assert.deepEqual(plain(sections), ["Law", "History", "Wisdom", "Major prophets", "Minor prophets", "Gospels & Acts", "Letters", "Revelation"]);
  assert.equal(context.libraryRows(kjva, "").find((row) => row.id === "tob").available, true);
});

test("the library filter narrows as it is typed and forgives a typo", () => {
  const ids = (query) => plain(context.libraryRows(kjv, query).filter((row) => row.type === "book").map((row) => row.id));
  assert.deepEqual(ids("tob"), ["tob"]);
  assert.deepEqual(ids("cor"), ["1co", "2co"]);
  assert.deepEqual(ids("1co13"), ["1co"]);
  assert.deepEqual(ids("revalation 21"), ["rev"]);
  assert.deepEqual(ids("psalm 151"), ["ps151"]);
  const john = context.libraryRows(kjv, "jn 3:16").filter((row) => row.type === "book");
  assert.equal(john.slice().sort((a, b) => b.rank - a.rank)[0].id, "jhn");
  assert.deepEqual(ids("zzzzzz"), []);
  assert.ok(context.libraryRows(kjv, "mac").every((row) => row.type !== "section"), "no section labels while filtering");
});

test("a book says where it sits in the canon", () => {
  assert.equal(context.bookContext("gen").label, "Old Testament · Law");
  assert.equal(context.bookContext("tob").label, "Deuterocanon");
  assert.equal(context.bookContext("act").label, "New Testament · Gospels & Acts");
  assert.equal(context.bookContext("1en").label, "Pseudepigrapha");
  assert.equal(context.canonReference("psa", 23, 4), "Psalm 23:4");
  assert.equal(context.canonReference("tob", 6, 0), "Tobit 6");
  assert.equal(context.firstChapter(kjv, "estg"), 10, "known even where the book is not carried");
});

test("cycling translations skips the ones that do not print the book", () => {
  assert.equal(context.nextTranslationFor("kjv", "jhn", 1), "web");
  assert.equal(context.nextTranslationFor("kjva", "jhn", 1), "kjv", "APOC has no John");
  assert.equal(context.nextTranslationFor("kjv", "jhn", -1), "kjva");
  assert.equal(context.nextTranslationFor("kjv", "tob", 1), "kjva");
  assert.equal(context.nextTranslationFor("kjva", "tob", 1), "kjva", "only one translation carries Tobit");
  assert.equal(context.nextTranslationFor("kjva", "1en", 1), "apocrypha");
});

test("a book name that ends in a number is the book, not a chapter", () => {
  assert.deepEqual(plain(context.parseReference("psalm 151", "gen", kjva)), { book: "ps151", chapter: 1, verse: 0, end: 0 });
  assert.equal(context.parseReference("ps 150", "gen", kjv).book, "psa");
  assert.equal(context.parseReference("ps 150", "gen", kjv).chapter, 150);
});

test("another verse is a different passage, the same for every bar that rolls it", () => {
  const day = "2026-12-09";
  const today = context.dailyReference(kjv, new Date(2026, 11, 9));
  const next = context.anotherReference(kjv, day, 0, today);
  assert.ok(next);
  assert.equal(next.roll, 1);
  assert.notDeepEqual([next.book, next.chapter, next.verse], [today.book, today.chapter, today.verse]);
  assert.deepEqual(plain(context.rolledReference(kjv, day, next.roll)), plain({ book: next.book, chapter: next.chapter, verse: next.verse, end: next.end }));
  assert.deepEqual(plain(context.rolledReference(kjv, day, 0)), plain(today));
  const again = context.anotherReference(kjv, day, next.roll, next);
  assert.equal(again.roll, 2);
  const reading = context.readingAt(kjv, next, day);
  assert.equal(reading.date, day);
  assert.ok(reading.text.length > 20);
  assert.ok(reading.reference.startsWith(context.chapterLabel(kjv, next.book, next.chapter) + ":" + next.verse));
  assert.equal(context.readingAt(kjv, { book: "tob", chapter: 1, verse: 1 }, day), null, "a book this translation lacks has no reading");
  assert.deepEqual(plain(context.dailyReading(kjv, new Date(2026, 11, 9))), plain(context.readingAt(kjv, today, day)));
});

// ---- Other languages -----------------------------------------------------
const world = ["cuvs", "hiirv", "rv1909", "svd", "lsg", "bnirv", "blivre", "synod", "ayt", "urgv", "lut1912", "ubg"];

test("the twelve other-language translations are registered with their languages", () => {
  const codes = plain(context.languages()).map((language) => language.code);
  assert.deepEqual(codes, ["en", "zh", "hi", "es", "ar", "fr", "bn", "pt", "ru", "id", "ur", "de", "pl"]);
  for (const id of world) {
    const data = load(id);
    assert.ok(context.translationMeta(id), id);
    assert.equal(context.translationLanguage(id), data.language, id);
    assert.equal(context.bookList(data).length, 66, id);
  }
  assert.equal(context.translationLanguage("kjv"), "en");
  assert.equal(context.isRtl("svd"), true);
  assert.equal(context.isRtl("urgv"), true);
  assert.equal(context.isRtl("lsg"), false);
  assert.deepEqual(plain(context.translationsIn("en")).map((t) => t.id).slice(0, 2), ["kjv", "web"]);
});

test("book names, references and the jump field read in the translation's language", () => {
  const synod = load("synod"), cuvs = load("cuvs"), svd = load("svd"), lsg = load("lsg");
  assert.equal(context.bookName(synod, "jhn"), "Евангелие от Иоанна");
  assert.equal(context.referenceLabel(lsg, "jhn", 3, 16), "Jean 3:16");
  assert.deepEqual(plain(context.parseReference("Иоанна 3:16", "gen", synod)), { book: "jhn", chapter: 3, verse: 16, end: 16 });
  assert.deepEqual(plain(context.parseReference("约翰福音 3:16", "gen", cuvs)), { book: "jhn", chapter: 3, verse: 16, end: 16 });
  // Typed without vowel marks, and only the name inside "Gospel of John".
  assert.deepEqual(plain(context.parseReference("يوحنا 3:16", "gen", svd)), { book: "jhn", chapter: 3, verse: 16, end: 16 });
  assert.deepEqual(plain(context.parseReference("jean 3:16", "gen", lsg)), { book: "jhn", chapter: 3, verse: 16, end: 16 });
  // English names still work in every translation.
  assert.deepEqual(plain(context.parseReference("john 3:16", "gen", synod)), { book: "jhn", chapter: 3, verse: 16, end: 16 });
  const rows = plain(context.libraryRows(synod, "Матф")).filter((row) => row.type === "book");
  assert.equal(rows[0].id, "mat");
});

test("John 3:16 is whole in every translation and search folds Arabic vowel marks", () => {
  for (const id of world) {
    const data = load(id);
    const verse = context.verseData(data, "jhn", 3, 16);
    assert.ok(verse && context.plainText(verse).length > 25, id);
  }
  const svd = load("svd");
  const index = context.buildSearchIndex(svd);
  const hits = plain(context.search(index, "الله", options, 5, svd));
  assert.ok(hits.length > 0);
  const lsg = load("lsg");
  const red = context.chapterItems(lsg, "jhn", 3, options);
  assert.ok(JSON.stringify(red).includes("Car Dieu a tant aimé le monde"));
});

test("paragraph mode flows prose into indented paragraphs with optional verse numbers", () => {
  const bsb = load("bsb");
  const flow = context.chapterFlow(bsb, "jhn", 3, options);
  // Reader's mode: paragraphs on, verse numbers off, headings off, no chapter head.
  const reader = context.flowHtml(flow, flowStyle({
    paragraphs: true, verseNumbers: false, headings: false, chapterHead: "",
    selectedVerse: 16, selection: "#222222"
  }));
  assert.equal(reader.verses.length, 36);
  assert.ok(reader.blocks.length < 36, "prose verses merge into fewer paragraph blocks");
  assert.ok(reader.blocks.every((block) => block.breakable === true));
  assert.equal(reader.html.split(context.MARK_VERSE).length - 1, 36);
  assert.ok(!reader.html.includes("<sup>"), "no inline verse numbers when verseNumbers is false");
  assert.ok(!reader.html.includes("<img "), "no hung gutter spacers in paragraph mode");
  // First paragraph has no first-line indent; following prose paragraph is indented with 0 extra gap.
  assert.match(reader.html, /^<p style="margin:0;line-height:32px;/);
  assert.match(reader.html, /<p style="margin:0;text-indent:30px;line-height:32px;/);
  // Selected verse is washed inline rather than highlighting the whole paragraph.
  assert.match(reader.html, /<span style="background-color:#222222;">For God so loved the world/);

  // A highlighted verse keeps its highlight color while selected (with underline).
  const highlightedSelected = context.flowHtml(flow, flowStyle({
    paragraphs: true, verseNumbers: false,
    highlights: { 16: "#334411" }, selectedVerse: 16, selection: "#222222"
  }));
  assert.match(highlightedSelected.html, /<span style="background-color:#334411;text-decoration:underline;">For God so loved the world/);

  // Paragraphs with verse numbers enabled emit subtle superscripts.
  const numbered = context.flowHtml(flow, flowStyle({ paragraphs: true, verseNumbers: true }));
  assert.match(numbered.html, /<sup>16<\/sup>/);
  assert.ok(!numbered.html.includes("<img "), "inline numbers need no gutter spacers");
});

test("prose section breaks are preserved in WEB while BSB keeps indented paragraphs", () => {
  const web = load("web");
  const bsb = load("bsb");
  const ezr4 = context.chapterFlow(web, "ezr", 4, options);
  assert.equal(context.hasDistinctProseGaps(ezr4.blocks), true);
  const webPage = context.flowHtml(ezr4, flowStyle({ paragraphs: true, verseNumbers: false }));
  // Ezra 4:11's letter opens after a deliberate blank-line prose break (stanza = 19px, no indent).
  assert.match(webPage.html, /margin-top:19px;line-height:32px;-qt-line-height-type:fixed;">⁣⁢To King Artaxerxes/);

  const jhn3 = context.chapterFlow(bsb, "jhn", 3, options);
  assert.equal(context.hasDistinctProseGaps(jhn3.blocks), false);

  // WEB Job 32 has only one prose-to-prose break (verse 6, Elihu speaking),
  // using a standard paragraph mark (not BSB's flush-gap pattern), so it stays distinct.
  const job32 = context.chapterFlow(web, "job", 32, options);
  assert.equal(context.hasDistinctProseGaps(job32.blocks), true);
  const jobPage = context.flowHtml(job32, flowStyle({ paragraphs: true, verseNumbers: false }));
  assert.match(jobPage.html, /margin-top:19px;line-height:32px;-qt-line-height-type:fixed;">⁣⁢Elihu the son of Barachel/);
});

test("headings can be hidden while keeping canonical psalm titles across .bbl and USFM", () => {
  const bsb = load("bsb");
  const svd = load("svd");
  const lsg = load("lsg");
  const gen1 = context.chapterFlow(bsb, "gen", 1, options);
  const shown = context.flowHtml(gen1, flowStyle({ headings: true }));
  const hidden = context.flowHtml(gen1, flowStyle({ headings: false }));
  assert.ok(shown.blocks.some((b) => b.heading), "Genesis 1 in BSB has a section heading");
  assert.ok(!hidden.blocks.some((b) => b.heading), "section headings are hidden");

  const ps49 = context.chapterFlow(bsb, "psa", 49, options);
  const psHidden = context.flowHtml(ps49, flowStyle({ headings: false }));
  assert.ok(psHidden.blocks.some((b) => b.heading), ".bbl canonical psalm superscriptions remain visible");

  // Arabic Van Dyck (USFM \d -> kind 9) keeps its canonical psalm title.
  const svdPs3 = context.chapterFlow(svd, "psa", 3, options);
  const svdHidden = context.flowHtml(svdPs3, flowStyle({ headings: false }));
  assert.ok(svdHidden.blocks.some((b) => b.heading), "USFM canonical psalm superscriptions remain visible");

  // French Louis Segond (USFM \r -> kind 8 level 2) hides editorial cross-references.
  const lsgGen1 = context.chapterFlow(lsg, "gen", 1, options);
  const lsgHidden = context.flowHtml(lsgGen1, flowStyle({ headings: false }));
  assert.ok(!lsgHidden.blocks.some((b) => b.heading), "USFM cross-references are hidden with headings");
});

test("verse-by-verse mode can hide verse numbers without losing rows", () => {
  const flow = context.chapterFlow(kjv, "jhn", 3, options);
  const page = context.flowHtml(flow, flowStyle({ paragraphs: false, verseNumbers: false }));
  assert.equal(page.blocks.length, 36);
  assert.ok(!page.html.includes("<img "), "no gutter spacers when verse numbers are hidden");
  assert.ok(!page.html.includes("margin-left:46px"), "prose aligns flush with no gutter");
});

test("paginate breaks long paragraphs cleanly with widow/orphan guard and verse spans", () => {
  const p1 = { margin: 0, heading: false, verse: 1, verses: [1, 2], lead: true, breakable: true };
  const p2 = { margin: 2, heading: false, verse: 3, verses: [3, 4, 5, 6], lead: true, breakable: true };
  // Page holds 5 lines (160px at 32px/line). p1 takes 2 lines (64px), p2 takes 6 lines (192px).
  // 2 lines of p2 fit on page 1 (leaving 4 for page 2), so p2 breaks cleanly across pages.
  const result = context.paginate([p1, p2], [2, 6], 32, 160);
  assert.equal(result.pages.length, 2);
  assert.equal(result.pages[0].first, 0);
  assert.equal(result.pages[0].last, 1);
  assert.equal(result.pages[1].first, 1);
  assert.equal(result.pages[1].last, 1);
  assert.deepEqual(plain(result.spans[1]), [0, 0]);
  assert.deepEqual(plain(result.spans[2]), [0, 0]);
  assert.deepEqual(plain(result.spans[6]), [1, 1]);

  // If only 1 line of p2 would fit on page 1 (4 lines already used out of 5),
  // p2 moves wholly to page 2 instead of leaving a 1-line orphan.
  const noOrphan = context.paginate([p1, p2], [4, 4], 32, 160);
  assert.equal(noOrphan.pages.length, 2);
  assert.equal(noOrphan.pages[0].last, 0);
  assert.equal(noOrphan.pages[1].first, 1);

  // If 5 lines of a 6-line paragraph would fit on page 1 (after a 1-line p1 on a 6-line page),
  // avoid a 1-line widow by splitting 4/2 instead of pushing all 6 lines onto page 2.
  const widowSplit = context.paginate([p1, p2], [1, 6], 32, 194);
  assert.equal(widowSplit.pages.length, 2);
  assert.equal(widowSplit.pages[0].first, 0);
  assert.equal(widowSplit.pages[0].last, 1);
  // Page 1 holds p1 (1 line) + 4 lines of p2; page 2 holds the remaining 2 lines of p2.
  assert.equal(widowSplit.pages[1].bottom - widowSplit.pages[1].top, 64);

  // A short (<=2 line) intro paragraph split mid-verse stays with its continuation
  // rather than stranding a single line at the bottom of a page (e.g. BSB Rom 1:7).
  const lead = { margin: 0, heading: false, verse: 1, verses: [1, 2], lead: true, breakable: true };
  const v7a = { margin: 0, heading: false, verse: 7, verses: [7], lead: true, breakable: true };
  const v7b = { margin: 0, heading: false, verse: 7, verses: [7], lead: false, breakable: true };
  const keptTogether = context.paginate([lead, v7a, v7b], [4, 1, 2], 32, 160);
  assert.equal(keptTogether.pages.length, 2);
  assert.equal(keptTogether.pages[0].last, 0);
  assert.equal(keptTogether.pages[1].first, 1);
  assert.equal(keptTogether.pages[1].last, 2);
});

test("paragraph mode avoids extra space after em-dash joins and marks mid-verse splits", () => {
  const bsb = load("bsb");
  const flow = context.chapterFlow(bsb, "rom", 1, options);
  const page = context.flowHtml(flow, flowStyle({
    paragraphs: true, verseNumbers: false, headings: false, chapterHead: ""
  }));
  // Rom 1:1 ends with "God—" and Rom 1:2 starts with "the gospel": no asymmetric space.
  assert.ok(page.html.includes("God—" + context.MARK_VERSE + "the gospel"), "em-dash joins cleanly without space");
  assert.ok(!page.html.includes("God— " + context.MARK_VERSE), "no space after em-dash");
  // Rom 1:7 splits into two paragraphs; the continuation carries lead: false.
  const v7Blocks = page.blocks.filter((b) => b.verses && b.verses[0] === 7);
  assert.equal(v7Blocks.length, 2);
  assert.equal(v7Blocks[0].lead, true);
  assert.equal(v7Blocks[1].lead, false);
});

test("isReadersMode reflects the four-flag preset", () => {
  assert.equal(context.isReadersMode({ paragraphs: true, verseNumbers: false, headings: false, chapterHead: false }), true);
  assert.equal(context.isReadersMode({ paragraphs: true, verseNumbers: true, headings: false, chapterHead: false }), false);
  assert.equal(context.isReadersMode({ paragraphs: false, verseNumbers: true, headings: true, chapterHead: true }), false);
});

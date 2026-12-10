// Pure helpers for the Bible panel: canon table, reference parsing, typeset
// verse HTML, search and snippets. No QML objects here, so the panel can call
// these without binding loops.
//
// Translation JSON (data/<id>.json) is a flat list of chapters plus the books
// the translation actually carries:
//   books[i] = [id, name, abbr, chapters, firstChapter, source]
//   chapters[chapterIndex] = [[number, numberEnd, text, marks, spans], ...]
//   mark = [offset, kind, level, payload]
//   span = [start, end, style]
// A book id is stable across translations, so a highlight or a bookmark is
// written as "<id>:<chapter>:<verse>" and survives a translation switch. The
// chapter list is positional, so a book whose first chapter is not 1 (the
// KJV's Rest of Esther starts at chapter 10) records that in firstChapter.
// Offsets are QML string indices (the build scripts convert USFM offsets).

// ---- Canon -------------------------------------------------------------
// Every book any bundled tradition reads, in the order a full Bible prints
// them: the Protestant Old Testament, the deuterocanon, the New Testament,
// then the pseudepigrapha. `group` drives the library's sections.
var CANON = [
  { id: "gen", name: "Genesis", abbr: "Gen", chapters: 50, group: "Law", aliases: ["gen", "ge", "gn"] },
  { id: "exo", name: "Exodus", abbr: "Exod", chapters: 40, group: "Law", aliases: ["ex", "exo", "exod", "exd"] },
  { id: "lev", name: "Leviticus", abbr: "Lev", chapters: 27, group: "Law", aliases: ["lev", "le", "lv"] },
  { id: "num", name: "Numbers", abbr: "Num", chapters: 36, group: "Law", aliases: ["num", "nu", "nm", "nb"] },
  { id: "deu", name: "Deuteronomy", abbr: "Deut", chapters: 34, group: "Law", aliases: ["deut", "deu", "de", "dt"] },
  { id: "jos", name: "Joshua", abbr: "Josh", chapters: 24, group: "History", aliases: ["josh", "jos", "jsh"] },
  { id: "jdg", name: "Judges", abbr: "Judg", chapters: 21, group: "History", aliases: ["judg", "jdg", "jg", "jdgs"] },
  { id: "rut", name: "Ruth", abbr: "Ruth", chapters: 4, group: "History", aliases: ["ruth", "rth", "ru", "rut"] },
  { id: "1sa", name: "1 Samuel", abbr: "1 Sam", chapters: 31, group: "History", aliases: ["1sam", "1sa", "1sm", "1s", "1kgdms"] },
  { id: "2sa", name: "2 Samuel", abbr: "2 Sam", chapters: 24, group: "History", aliases: ["2sam", "2sa", "2sm", "2s"] },
  { id: "1ki", name: "1 Kings", abbr: "1 Kgs", chapters: 22, group: "History", aliases: ["1kgs", "1ki", "1kin", "1k", "1kg"] },
  { id: "2ki", name: "2 Kings", abbr: "2 Kgs", chapters: 25, group: "History", aliases: ["2kgs", "2ki", "2kin", "2k", "2kg"] },
  { id: "1ch", name: "1 Chronicles", abbr: "1 Chr", chapters: 29, group: "History", aliases: ["1chr", "1ch", "1chron", "1chro"] },
  { id: "2ch", name: "2 Chronicles", abbr: "2 Chr", chapters: 36, group: "History", aliases: ["2chr", "2ch", "2chron", "2chro"] },
  { id: "ezr", name: "Ezra", abbr: "Ezra", chapters: 10, group: "History", aliases: ["ezra", "ezr", "ez"] },
  { id: "neh", name: "Nehemiah", abbr: "Neh", chapters: 13, group: "History", aliases: ["neh", "ne"] },
  { id: "est", name: "Esther", abbr: "Esth", chapters: 10, group: "History", aliases: ["esth", "est", "es"] },
  { id: "job", name: "Job", abbr: "Job", chapters: 42, group: "Wisdom", aliases: ["job", "jb"] },
  { id: "psa", name: "Psalms", abbr: "Ps", chapters: 150, group: "Wisdom", aliases: ["ps", "psa", "psalm", "pss", "psm", "pslm"] },
  { id: "pro", name: "Proverbs", abbr: "Prov", chapters: 31, group: "Wisdom", aliases: ["prov", "pro", "prv", "pr"] },
  { id: "ecc", name: "Ecclesiastes", abbr: "Eccl", chapters: 12, group: "Wisdom", aliases: ["eccl", "ecc", "ec", "eccles", "qoh", "qoheleth"] },
  { id: "sng", name: "Song of Solomon", abbr: "Song", chapters: 8, group: "Wisdom", aliases: ["song", "sng", "sos", "so", "songofsongs", "canticles", "cant"] },
  { id: "isa", name: "Isaiah", abbr: "Isa", chapters: 66, group: "Major prophets", aliases: ["isa", "is"] },
  { id: "jer", name: "Jeremiah", abbr: "Jer", chapters: 52, group: "Major prophets", aliases: ["jer", "je", "jr"] },
  { id: "lam", name: "Lamentations", abbr: "Lam", chapters: 5, group: "Major prophets", aliases: ["lam", "la"] },
  { id: "ezk", name: "Ezekiel", abbr: "Ezek", chapters: 48, group: "Major prophets", aliases: ["ezek", "eze", "ezk"] },
  { id: "dan", name: "Daniel", abbr: "Dan", chapters: 12, group: "Major prophets", aliases: ["dan", "da", "dn"] },
  { id: "hos", name: "Hosea", abbr: "Hos", chapters: 14, group: "Minor prophets", aliases: ["hos", "ho"] },
  { id: "jol", name: "Joel", abbr: "Joel", chapters: 3, group: "Minor prophets", aliases: ["joel", "jl", "jol"] },
  { id: "amo", name: "Amos", abbr: "Amos", chapters: 9, group: "Minor prophets", aliases: ["amos", "am", "amo"] },
  { id: "oba", name: "Obadiah", abbr: "Obad", chapters: 1, group: "Minor prophets", aliases: ["obad", "ob", "oba"] },
  { id: "jon", name: "Jonah", abbr: "Jonah", chapters: 4, group: "Minor prophets", aliases: ["jonah", "jnh", "jon"] },
  { id: "mic", name: "Micah", abbr: "Mic", chapters: 7, group: "Minor prophets", aliases: ["mic", "mc"] },
  { id: "nam", name: "Nahum", abbr: "Nah", chapters: 3, group: "Minor prophets", aliases: ["nah", "na", "nam"] },
  { id: "hab", name: "Habakkuk", abbr: "Hab", chapters: 3, group: "Minor prophets", aliases: ["hab", "hb"] },
  { id: "zep", name: "Zephaniah", abbr: "Zeph", chapters: 3, group: "Minor prophets", aliases: ["zeph", "zep", "zp"] },
  { id: "hag", name: "Haggai", abbr: "Hag", chapters: 2, group: "Minor prophets", aliases: ["hag", "hg"] },
  { id: "zec", name: "Zechariah", abbr: "Zech", chapters: 14, group: "Minor prophets", aliases: ["zech", "zec", "zc"] },
  { id: "mal", name: "Malachi", abbr: "Mal", chapters: 4, group: "Minor prophets", aliases: ["mal", "ml"] },

  { id: "1es", name: "1 Esdras", abbr: "1 Es", chapters: 9, group: "Deuterocanon", aliases: ["1esdras", "1es", "esdras1", "thirdesdras", "3ezra"] },
  { id: "2es", name: "2 Esdras", abbr: "2 Es", chapters: 16, group: "Deuterocanon", aliases: ["2esdras", "2es", "esdras2", "fourthezra", "4ezra"] },
  { id: "tob", name: "Tobit", abbr: "Tob", chapters: 14, group: "Deuterocanon", aliases: ["tobit", "tob", "tobias"] },
  { id: "jdt", name: "Judith", abbr: "Jdt", chapters: 16, group: "Deuterocanon", aliases: ["judith", "jdt"] },
  { id: "estg", name: "The Rest of Esther", abbr: "Rest Esth", chapters: 7, first: 10, group: "Deuterocanon", aliases: ["restofesther", "greekesther", "additionstoesther", "esthergreek", "estg"] },
  { id: "wis", name: "Wisdom of Solomon", abbr: "Wis", chapters: 19, group: "Deuterocanon", aliases: ["wisdom", "wisdomofsolomon", "wis"] },
  { id: "sir", name: "Sirach", abbr: "Sir", chapters: 51, group: "Deuterocanon", aliases: ["sirach", "ecclesiasticus", "ecclus", "ben-sira", "ben-sirach"] },
  { id: "bar", name: "Baruch", abbr: "Bar", chapters: 6, group: "Deuterocanon", aliases: ["baruch", "bar"] },
  { id: "lje", name: "Letter of Jeremiah", abbr: "Lje", chapters: 1, group: "Deuterocanon", aliases: ["letterofjeremiah", "epistleofjeremiah", "jeremiahsletter", "lje"] },
  { id: "s3y", name: "Song of the Three", abbr: "S3Y", chapters: 1, group: "Deuterocanon", aliases: ["songofthree", "songofthethree", "songofthreechildren", "prayerofazariah", "azariah", "s3y"] },
  { id: "sus", name: "Susanna", abbr: "Sus", chapters: 1, group: "Deuterocanon", aliases: ["susanna", "sus"] },
  { id: "bel", name: "Bel and the Dragon", abbr: "Bel", chapters: 1, group: "Deuterocanon", aliases: ["belandthedragon", "bel", "dragon"] },
  { id: "man", name: "Prayer of Manasseh", abbr: "Man", chapters: 1, group: "Deuterocanon", aliases: ["prayerofmanasseh", "manasseh", "man"] },
  { id: "1ma", name: "1 Maccabees", abbr: "1 Ma", chapters: 16, group: "Deuterocanon", aliases: ["1maccabees", "1ma", "1macc", "maccabees1"] },
  { id: "2ma", name: "2 Maccabees", abbr: "2 Ma", chapters: 15, group: "Deuterocanon", aliases: ["2maccabees", "2ma", "2macc", "maccabees2"] },
  { id: "3ma", name: "3 Maccabees", abbr: "3 Ma", chapters: 7, group: "Deuterocanon", aliases: ["3maccabees", "3ma", "3macc", "maccabees3"] },
  { id: "4ma", name: "4 Maccabees", abbr: "4 Ma", chapters: 18, group: "Deuterocanon", aliases: ["4maccabees", "4ma", "4macc", "maccabees4"] },
  { id: "ps151", name: "Psalm 151", abbr: "Ps 151", chapters: 1, group: "Deuterocanon", aliases: ["psalm151", "ps151", "psa151"] },

  { id: "mat", name: "Matthew", abbr: "Matt", chapters: 28, group: "Gospels", aliases: ["matt", "mat", "mt"] },
  { id: "mrk", name: "Mark", abbr: "Mark", chapters: 16, group: "Gospels", aliases: ["mark", "mrk", "mk", "mr", "mar"] },
  { id: "luk", name: "Luke", abbr: "Luke", chapters: 24, group: "Gospels", aliases: ["luke", "luk", "lk", "lu"] },
  { id: "jhn", name: "John", abbr: "John", chapters: 21, group: "Gospels", aliases: ["john", "jhn", "jn", "joh", "jo"] },
  { id: "act", name: "Acts", abbr: "Acts", chapters: 28, group: "Gospels", aliases: ["acts", "act", "ac"] },
  { id: "rom", name: "Romans", abbr: "Rom", chapters: 16, group: "Letters", aliases: ["rom", "ro", "rm"] },
  { id: "1co", name: "1 Corinthians", abbr: "1 Cor", chapters: 16, group: "Letters", aliases: ["1cor", "1co", "1corinthians"] },
  { id: "2co", name: "2 Corinthians", abbr: "2 Cor", chapters: 13, group: "Letters", aliases: ["2cor", "2co", "2corinthians"] },
  { id: "gal", name: "Galatians", abbr: "Gal", chapters: 6, group: "Letters", aliases: ["gal", "ga"] },
  { id: "eph", name: "Ephesians", abbr: "Eph", chapters: 6, group: "Letters", aliases: ["eph", "ephes"] },
  { id: "php", name: "Philippians", abbr: "Phil", chapters: 4, group: "Letters", aliases: ["phil", "php", "pp", "philip"] },
  { id: "col", name: "Colossians", abbr: "Col", chapters: 4, group: "Letters", aliases: ["col", "co"] },
  { id: "1th", name: "1 Thessalonians", abbr: "1 Thess", chapters: 5, group: "Letters", aliases: ["1thess", "1th", "1thes", "1ts"] },
  { id: "2th", name: "2 Thessalonians", abbr: "2 Thess", chapters: 3, group: "Letters", aliases: ["2thess", "2th", "2thes", "2ts"] },
  { id: "1ti", name: "1 Timothy", abbr: "1 Tim", chapters: 6, group: "Letters", aliases: ["1tim", "1ti", "1tm"] },
  { id: "2ti", name: "2 Timothy", abbr: "2 Tim", chapters: 4, group: "Letters", aliases: ["2tim", "2ti", "2tm"] },
  { id: "tit", name: "Titus", abbr: "Titus", chapters: 3, group: "Letters", aliases: ["titus", "tit", "ti"] },
  { id: "phm", name: "Philemon", abbr: "Phlm", chapters: 1, group: "Letters", aliases: ["phlm", "phm", "philem", "pm"] },
  { id: "heb", name: "Hebrews", abbr: "Heb", chapters: 13, group: "Letters", aliases: ["heb", "he"] },
  { id: "jas", name: "James", abbr: "Jas", chapters: 5, group: "Letters", aliases: ["jas", "jm", "jam", "james"] },
  { id: "1pe", name: "1 Peter", abbr: "1 Pet", chapters: 5, group: "Letters", aliases: ["1pet", "1pe", "1pt", "1p"] },
  { id: "2pe", name: "2 Peter", abbr: "2 Pet", chapters: 3, group: "Letters", aliases: ["2pet", "2pe", "2pt", "2p"] },
  { id: "1jn", name: "1 John", abbr: "1 John", chapters: 5, group: "Letters", aliases: ["1john", "1jn", "1jhn", "1j", "1jo"] },
  { id: "2jn", name: "2 John", abbr: "2 John", chapters: 1, group: "Letters", aliases: ["2john", "2jn", "2jhn", "2j", "2jo"] },
  { id: "3jn", name: "3 John", abbr: "3 John", chapters: 1, group: "Letters", aliases: ["3john", "3jn", "3jhn", "3j", "3jo"] },
  { id: "jud", name: "Jude", abbr: "Jude", chapters: 1, group: "Letters", aliases: ["jude", "jud", "jd"] },
  { id: "rev", name: "Revelation", abbr: "Rev", chapters: 22, group: "Apocalypse", aliases: ["rev", "re", "rv", "revelations", "apocalypse", "apoc"] },

  { id: "1en", name: "1 Enoch", abbr: "1 En", chapters: 108, group: "Pseudepigrapha", aliases: ["1enoch", "1en", "enoch", "ethiopicenoch"] },
  { id: "jub", name: "Jubilees", abbr: "Jub", chapters: 50, group: "Pseudepigrapha", aliases: ["jubilees", "jub", "littlegenesis", "leptogenesis"] },

  { id: "gth", name: "Gospel of Thomas", abbr: "Thom", chapters: 1, group: "Gnostic Gospels", aliases: ["gospelofthomas", "thomas", "gth", "gthomas"] },
  { id: "gmary", name: "Gospel of Mary", abbr: "Mary", chapters: 1, group: "Gnostic Gospels", aliases: ["gospelofmary", "mary", "gmary", "marymagdalene"] },
  { id: "gtruth", name: "Gospel of Truth", abbr: "Truth", chapters: 1, group: "Gnostic Gospels", aliases: ["gospeloftruth", "truth", "gtruth"] },
  { id: "apocjn", name: "Apocryphon of John", abbr: "Ap. John", chapters: 1, group: "Gnostic Gospels", aliases: ["apocryphonofjohn", "apocryphon", "secretbookofjohn", "secretwritingofjohn", "apocjn", "apjohn"] },
  { id: "gphil", name: "Gospel of Philip", abbr: "G.Phil", chapters: 1, group: "Gnostic Gospels", aliases: ["gospelofphilip", "gphilip", "gphil", "philipp"] },
  { id: "gjudas", name: "Gospel of Judas", abbr: "Judas", chapters: 1, group: "Gnostic Gospels", aliases: ["gospelofjudas", "gjudas", "judasiscariot"] },
  { id: "hyparch", name: "Hypostasis of the Archons", abbr: "Hyp. Arch.", chapters: 1, group: "Gnostic Gospels", aliases: ["hypostasisofthearchons", "hypostasis", "hyparch", "realityoftherulers", "substanceofthearchons"] },
  { id: "origin", name: "On the Origin of the World", abbr: "Origin", chapters: 1, group: "Gnostic Gospels", aliases: ["ontheoriginoftheworld", "originoftheworld", "origin"] },
  { id: "thunder", name: "The Thunder, Perfect Mind", abbr: "Thunder", chapters: 1, group: "Gnostic Gospels", aliases: ["thunderperfectmind", "thunder", "perfectmind"] },
  { id: "dialsav", name: "Dialogue of the Savior", abbr: "Dialogue", chapters: 1, group: "Gnostic Gospels", aliases: ["dialogueofthesavior", "dialogue", "dialsav"] },
  { id: "gemypt", name: "Gospel of the Egyptians", abbr: "Egyptians", chapters: 1, group: "Gnostic Gospels", aliases: ["gospeloftheegyptians", "egyptians", "gemypt", "holybook", "sacredbook", "sacredbookofthegreatunseenspirit"] }
];

// Group order for a library. A translation only shows the groups it carries.
var GROUPS = [
  { id: "ot", title: "Old Testament", match: ["Law", "History", "Wisdom", "Major prophets", "Minor prophets"] },
  { id: "deutero", title: "Deuterocanon", match: ["Deuterocanon"] },
  { id: "nt", title: "New Testament", match: ["Gospels", "Letters", "Apocalypse"] },
  { id: "pseudo", title: "Pseudepigrapha", match: ["Pseudepigrapha"] },
  { id: "gnostic", title: "Gnostic Gospels", match: ["Gnostic Gospels"] }
];

// The first 66 ids, in the order schema-1 state files numbered books. Saved
// highlights and reading history are rewritten from this order.
var LEGACY_IDS = [];
(function() {
  for (var i = 0; i < CANON.length; i++) {
    if (CANON[i].group !== "Deuterocanon" && CANON[i].group !== "Pseudepigrapha" &&
        CANON[i].group !== "Gnostic Gospels")
      LEGACY_IDS.push(CANON[i].id);
  }
})();

var TRANSLATIONS = [
  { id: "kjv", abbrev: "KJV", name: "King James Version", short: "seven public-domain translations" },
  { id: "web", abbrev: "WEB", name: "World English Bible" },
  { id: "bsb", abbrev: "BSB", name: "Berean Standard Bible" },
  { id: "asv", abbrev: "ASV", name: "American Standard Version" },
  { id: "ylt", abbrev: "YLT", name: "Young's Literal Translation" },
  { id: "dby", abbrev: "DBY", name: "Darby Translation" },
  { id: "wbs", abbrev: "WBS", name: "Webster Bible" },
  // The most-read languages after English, each in a public-domain or openly
  // licensed edition (see LICENSES.md). `language` is a BCP 47 code; `rtl`
  // marks the scripts that read right to left.
  { id: "cuvs", abbrev: "CUV", name: "和合本（简体）", english: "Chinese Union Version (Simplified)", language: "zh" },
  { id: "hiirv", abbrev: "IRV-HI", name: "इंडियन रिवाइज्ड वर्जन", english: "Indian Revised Version (Hindi)", language: "hi" },
  { id: "rv1909", abbrev: "RV1909", name: "Reina-Valera 1909", english: "Reina-Valera 1909", language: "es" },
  { id: "svd", abbrev: "SVD", name: "ترجمة فان دايك", english: "Smith & Van Dyck", language: "ar", rtl: true },
  { id: "lsg", abbrev: "LSG", name: "Louis Segond 1910", english: "Louis Segond 1910", language: "fr" },
  { id: "bnirv", abbrev: "IRV-BN", name: "ইন্ডিয়ান রিভাইজড ভার্সন", english: "Indian Revised Version (Bengali)", language: "bn" },
  { id: "blivre", abbrev: "BLIVRE", name: "Bíblia Livre", english: "Bíblia Livre", language: "pt" },
  { id: "synod", abbrev: "SYNOD", name: "Синодальный перевод", english: "Russian Synodal", language: "ru" },
  { id: "ayt", abbrev: "AYT", name: "Alkitab Yang Terbuka", english: "Alkitab Yang Terbuka", language: "id" },
  { id: "urgv", abbrev: "UGV", name: "اردو جیو ورژن", english: "Urdu Geo Version", language: "ur", rtl: true },
  { id: "lut1912", abbrev: "LUT1912", name: "Lutherbibel 1912", english: "Luther Bible 1912", language: "de" },
  { id: "ubg", abbrev: "UBG", name: "Uwspółcześniona Biblia Gdańska", english: "Updated Gdańsk Bible", language: "pl" },
  { id: "kjva", abbrev: "KJVA", name: "King James Version + Apocrypha", extended: true },
  { id: "apocrypha", abbrev: "APOC", name: "Apocrypha & Pseudepigrapha", extended: true },
  { id: "gnostic", abbrev: "GNOS", name: "Gnostic Gospels", extended: true }
];

// Languages in the order the menu offers them: English, then by number of
// speakers. `name` is in English, `native` in the language itself.
var LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "zh", name: "Chinese", native: "中文" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "es", name: "Spanish", native: "Español" },
  { code: "ar", name: "Arabic", native: "العربية", rtl: true },
  { code: "fr", name: "French", native: "Français" },
  { code: "bn", name: "Bengali", native: "বাংলা" },
  { code: "pt", name: "Portuguese", native: "Português" },
  { code: "ru", name: "Russian", native: "Русский" },
  { code: "id", name: "Indonesian", native: "Bahasa Indonesia" },
  { code: "ur", name: "Urdu", native: "اردو", rtl: true },
  { code: "de", name: "German", native: "Deutsch" },
  { code: "pl", name: "Polish", native: "Polski" }
];

function translationLanguage(id) {
  var meta = translationMeta(id);
  return meta && meta.language ? meta.language : "en";
}

function languageMeta(code) {
  for (var i = 0; i < LANGUAGES.length; i++) if (LANGUAGES[i].code === code) return LANGUAGES[i];
  return null;
}

function isRtl(id) {
  var meta = translationMeta(id);
  return !!(meta && meta.rtl);
}

// The translations in one language, in menu order.
function translationsIn(code) {
  return TRANSLATIONS.filter(function(item) { return (item.language || "en") === code; });
}

// Every language with its translations: [{ code, name, native, rtl, translations }].
function languages() {
  return LANGUAGES.map(function(language) {
    return Object.assign({}, language, { translations: translationsIn(language.code) });
  }).filter(function(language) { return language.translations.length > 0; });
}

// ---- Canon lookup ------------------------------------------------------
var CANON_BY_ID = {};
var CANON_INDEX = {};
(function() {
  for (var i = 0; i < CANON.length; i++) {
    CANON_BY_ID[CANON[i].id] = CANON[i];
    CANON_INDEX[CANON[i].id] = i;
  }
})();

function canonBook(id) { return CANON_BY_ID[id] || null; }
function canonIndex(id) { return CANON_INDEX[id] === undefined ? -1 : CANON_INDEX[id]; }
function bookIds() { return CANON.map(function(book) { return book.id; }); }
function isLegacyNumber(value) { return typeof value === "number" && value >= 0 && value < 66; }

// Lower case, and Arabic-script vowel marks and tatweel dropped with the alef
// forms made one, so a name or a word typed plainly matches the pointed text.
function foldText(text) {
  return String(text).toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627");
}

// "jn 3:16", "1co13", "Rom 8", "tobit 6", "revalation 21" and "3:16" (current
// book) all land on the same shape. Returns null when there is no book.
function normalizeQueryBook(token) {
  return foldText(token).replace(/[.\s]/g, "").replace(/-/g, "");
}

function editDistance(a, b) {
  if (a === b) return 0;
  var prev = [], cur = [], i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    }
    for (j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

// Returns the canonical book id, or "" when the token names nothing.
function findBook(token, translation) {
  var normalized = normalizeQueryBook(token);
  if (!normalized) return "";
  var best = "", bestDistance = 99;
  for (var i = 0; i < CANON.length; i++) {
    var book = CANON[i];
    // A book the current translation cannot open should not win a near tie
    // against one that it can when both names are almost as close.
    var penalty = translation && !hasBook(translation, book.id) ? 0.6 : 0;
    var names = [book.name, book.abbr].concat(book.aliases || [], ownNames(translation, book.id));
    for (var n = 0; n < names.length; n++) {
      var candidate = normalizeQueryBook(names[n]);
      if (candidate === normalized) return book.id;
      var distance = editDistance(normalized, candidate) + penalty;
      // A translation's own titles can be long ("إنجيل يوحنا", "Евангелие от
      // Иоанна"); the start or the heart of one is enough.
      if (n >= names.length - 2 && translation && normalized.length >= 2) {
        if (candidate.indexOf(normalized) === 0) distance = Math.min(distance, 1 + penalty);
        else if (candidate.indexOf(normalized) > 0) distance = Math.min(distance, 1.5 + penalty);
      }
      if (distance < bestDistance) { bestDistance = distance; best = book.id; }
    }
  }
  return bestDistance <= 2 ? best : "";
}

// Only an exact name, abbreviation or alias; no typo forgiveness.
function exactBook(token, translation) {
  var normalized = normalizeQueryBook(token);
  if (!normalized) return "";
  for (var i = 0; i < CANON.length; i++) {
    var names = [CANON[i].name, CANON[i].abbr, CANON[i].id].concat(CANON[i].aliases || [], ownNames(translation, CANON[i].id));
    for (var n = 0; n < names.length; n++) if (normalizeQueryBook(names[n]) === normalized) return CANON[i].id;
  }
  return "";
}

// A translation's own name and short title for a book ("Иоанна", "约翰福音").
function ownNames(translation, id) {
  if (!translation) return [];
  var own = bookEntry(translation, id);
  return own ? [own.name, own.abbr] : [];
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

// ---- Per-translation book table ---------------------------------------
// A translation's JSON carries books it actually has, in its own order, with
// its own chapter counts. Everything else is derived once and cached.
var PREPARED = {};

function prepare(translation) {
  if (!translation) return null;
  if (PREPARED[translation.id] && PREPARED[translation.id].books === translation.books) return PREPARED[translation.id];
  var books = [], byId = {}, start = 0;
  var raw = translation.books || [];
  for (var i = 0; i < raw.length; i++) {
    var entry = raw[i];
    var id = entry[0];
    var meta = CANON_BY_ID[id] || { id: id, name: entry[1], abbr: entry[2], group: "Deuterocanon" };
    var book = {
      id: id,
      index: i,
      name: entry[1] || meta.name,
      abbr: entry[2] || meta.abbr,
      chapters: entry[3],
      first: entry[4] || 1,
      source: entry[5] || "",
      group: meta.group,
      start: start
    };
    books.push(book);
    byId[id] = book;
    start += book.chapters;
  }
  var prepared = { id: translation.id, books: translation.books, list: books, byId: byId, total: start };
  PREPARED[translation.id] = prepared;
  return prepared;
}

function bookEntry(translation, id) {
  var prepared = prepare(translation);
  return prepared ? prepared.byId[id] || null : null;
}

function hasBook(translation, id) { return bookEntry(translation, id) !== null; }

function bookList(translation) {
  var prepared = prepare(translation);
  return prepared ? prepared.list : [];
}

function chapterCount(translation, id) {
  var book = bookEntry(translation, id);
  if (book) return book.chapters;
  var meta = CANON_BY_ID[id];
  return meta ? meta.chapters : 0;
}

function firstChapter(translation, id) {
  var book = bookEntry(translation, id);
  if (book) return book.first;
  var meta = CANON_BY_ID[id];
  return meta && meta.first ? meta.first : 1;
}

// Translation whose book list contains `id`, preferring the current one, then
// a full Bible, then any translation that has it.
function translationFor(translationId, id) {
  if (hasBookLoaded(translationId, id)) return translationId;
  for (var i = 0; i < TRANSLATIONS.length; i++) {
    var candidate = TRANSLATIONS[i];
    if (hasBookLoaded(candidate.id, id)) return candidate.id;
  }
  return translationId;
}

// A translation file is only in memory once it has been read. This answers
// from the small static table below, so navigation can say "open this in KJVA"
// before KJVA has been loaded.
var BOOKS_IN = {
  kjva: ["1es", "2es", "tob", "jdt", "estg", "wis", "sir", "bar", "s3y", "sus", "bel", "man", "1ma", "2ma"],
  apocrypha: ["3ma", "4ma", "lje", "ps151", "1en", "jub"],
  gnostic: ["gth", "gmary", "gtruth", "apocjn", "gphil", "gjudas", "hyparch", "origin",
            "thunder", "dialsav", "gemypt"]
};
function hasBookLoaded(translationId, id) {
  var meta = CANON_BY_ID[id];
  if (!meta) return false;
  var core = meta.group !== "Deuterocanon" && meta.group !== "Pseudepigrapha" &&
    meta.group !== "Gnostic Gospels";
  if (translationId === "apocrypha") return (BOOKS_IN.apocrypha || []).indexOf(id) >= 0;
  if (translationId === "gnostic") return (BOOKS_IN.gnostic || []).indexOf(id) >= 0;
  if (translationId === "kjva") return core || (BOOKS_IN.kjva || []).indexOf(id) >= 0;
  return core;
}

function translationMeta(id) {
  for (var i = 0; i < TRANSLATIONS.length; i++) if (TRANSLATIONS[i].id === id) return TRANSLATIONS[i];
  return null;
}

function translationAbbrev(id) {
  var meta = translationMeta(id);
  return meta ? meta.abbrev : String(id || "").toUpperCase();
}

function translationName(id) {
  var meta = translationMeta(id);
  return meta ? meta.name : id;
}

// The library a picker draws: only groups the translation carries, and only
// its own titles for the books, with a section heading per group.
function libraryGroups(translation) {
  var books = bookList(translation);
  var out = [];
  for (var g = 0; g < GROUPS.length; g++) {
    var group = GROUPS[g];
    var rows = [];
    for (var i = 0; i < books.length; i++) {
      if (group.match.indexOf(books[i].group) < 0) continue;
      rows.push({ book: books[i], section: books[i].group });
    }
    if (rows.length) out.push({ id: group.id, title: group.title, books: rows });
  }
  return out;
}

// Books the current translation lacks, grouped the same way, for the "open in
// another tradition" affordance in the library.
function missingGroups(translation) {
  var out = [];
  for (var g = 0; g < GROUPS.length; g++) {
    var group = GROUPS[g];
    var rows = [];
    for (var i = 0; i < CANON.length; i++) {
      var book = CANON[i];
      if (group.match.indexOf(book.group) < 0) continue;
      if (hasBook(translation, book.id)) continue;
      rows.push({ id: book.id, name: book.name, abbr: book.abbr, chapters: book.chapters, group: book.group });
    }
    if (rows.length) out.push({ id: group.id, title: group.title, books: rows });
  }
  return out;
}

// ---- Labels and references --------------------------------------------
function bookName(translation, id) {
  var book = bookEntry(translation, id);
  if (book) return book.name;
  var meta = CANON_BY_ID[id];
  return meta ? meta.name : "";
}

function bookAbbr(translation, id) {
  var book = bookEntry(translation, id);
  if (book) return book.abbr;
  var meta = CANON_BY_ID[id];
  return meta ? meta.abbr : "";
}

function chapterLabel(translation, id, chapter) {
  var name = bookName(translation, id);
  // One psalm is a "Psalm" in English; another language keeps its own name
  // for the book.
  var english = !translation || translationLanguage(translation.id) === "en";
  if (id === "psa" && english) name = "Psalm";
  if (id === "ps151" && english) return "Psalm 151";
  // A book of one chapter is cited by its name alone: "Jude", "Thomas".
  if (chapterCount(translation, id) === 1 && chapter === firstChapter(translation, id)) return name;
  return name + " " + chapter;
}

function referenceLabel(translation, id, chapter, verse, end) {
  var label = chapterLabel(translation, id, chapter);
  var single = chapterCount(translation, id) === 1 && chapter === firstChapter(translation, id);
  if (verse !== undefined && verse !== null && verse > 0) {
    var range = end && end !== verse;
    var tail = (single ? " " : ":") + verse + (range ? "-" + end : "");
    // Read right to left, "2:4-5" would be reordered around its hyphen into
    // "5-2:4". The figures are isolated as one left-to-right run (U+202A …
    // U+202C, which print nothing) so the range reads as it does anywhere.
    if (range && translation && isRtl(translation.id)) {
      var cut = single ? label.length : label.lastIndexOf(" ");
      if (single) return label + " \u202a" + tail.slice(1) + "\u202c";
      return label.slice(0, cut + 1) + "\u202a" + label.slice(cut + 1) + tail + "\u202c";
    }
    label += tail;
  }
  return label;
}

function verseKey(id, chapter, verse) { return id + ":" + chapter + ":" + verse; }

function chapterPosition(translation, id, chapter) {
  var book = bookEntry(translation, id);
  if (!book) return -1;
  var position = chapter - book.first;
  if (position < 0 || position >= book.chapters) return -1;
  return book.start + position;
}

function chapterVerses(translation, id, chapter) {
  if (!translation) return [];
  var position = chapterPosition(translation, id, chapter);
  if (position < 0) return [];
  return translation.chapters[position] || [];
}

function verseData(translation, id, chapter, number) {
  var verses = chapterVerses(translation, id, chapter);
  for (var i = 0; i < verses.length; i++) if (verses[i][0] === number) return verses[i];
  return null;
}

// Flat chapter position, used for sequential navigation across books.
function flatChapters(translation) {
  var prepared = prepare(translation);
  return prepared ? prepared.total : 0;
}

function flatPosition(translation, id, chapter) { return chapterPosition(translation, id, chapter); }

function bookAtFlat(translation, flat) {
  var books = bookList(translation);
  for (var i = 0; i < books.length; i++) {
    if (flat < books[i].start + books[i].chapters) return books[i];
  }
  return books.length ? books[books.length - 1] : null;
}

function chapterAtFlat(translation, flat) {
  var book = bookAtFlat(translation, flat);
  if (!book) return null;
  return { book: book.id, chapter: book.first + (flat - book.start) };
}

function nextChapter(translation, id, chapter, delta) {
  var flat = chapterPosition(translation, id, chapter) + delta;
  if (flat < 0) return null;
  if (flat >= flatChapters(translation)) return null;
  return chapterAtFlat(translation, flat);
}

// The next book in the same library, for "read on" at the end of a book.
function nextBook(translation, id, delta) {
  var books = bookList(translation);
  for (var i = 0; i < books.length; i++) {
    if (books[i].id !== id) continue;
    var target = i + delta;
    if (target < 0 || target >= books.length) return null;
    return books[target].id;
  }
  return "";
}

// ---- Typesetting ------------------------------------------------------
function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function spaces(count) {
  var out = "";
  for (var i = 0; i < count; i++) out += "&nbsp;";
  return out;
}

// A span may be red letters (0), added/italic (1, 3, 4), divine name (2),
// bold (5) or small caps (6). Tags close in reverse order.
function styleOpen(active, opts) {
  var open = "";
  // <font> is the one color form Qt's rich-text engine always honors;
  // CSS color on a span is not reliable across Qt versions.
  if (active[0] && opts.redLetters) open += '<font color="' + opts.red + '">';
  if (active[5]) open += "<b>";
  // A script with no italic of its own is not slanted (opts.plain).
  if ((active[1] || active[3] || active[4]) && !opts.plain) open += "<i>";
  if (active[2] || active[6]) open += '<span style="font-variant:small-caps">';
  return open;
}
function styleClose(active, opts) {
  var close = "";
  if (active[2] || active[6]) close += "</span>";
  if ((active[1] || active[3] || active[4]) && !opts.plain) close += "</i>";
  if (active[5]) close += "</b>";
  if (active[0] && opts.redLetters) close += "</font>";
  return close;
}

function markBreak(kind, level) {
  // Paragraph (0), flush paragraph (1), poetry (2), right poetry (3),
  // centered (4), list (5), stanza blank (6). Headings are chapter items.
  if (kind === 2 || kind === 3 || kind === 5)
    return "<br/>" + spaces(Math.max(0, level) * 3);
  if (kind === 4)
    return "<br/>" + spaces(8);
  if (kind === 6)
    return "<br/><br/>";
  if (kind === 0 || kind === 1)
    return "<br/><br/>";
  return "";
}

function verseHtml(verse, opts) {
  var text = String(verse[2] || "");
  var marks = verse[3] || [];
  var spans = verse[4] || [];
  var events = {};
  function event(pos) {
    if (!events[pos]) events[pos] = { marks: [], add: [], del: [] };
    return events[pos];
  }
  for (var m = 0; m < marks.length; m++) {
    var mark = marks[m];
    if (mark[1] >= 7) continue; // heading, psalm title, speaker: chapter items
    if (mark[0] === 0) continue;
    event(mark[0]).marks.push(mark);
  }
  for (var s = 0; s < spans.length; s++) {
    var span = spans[s];
    event(span[0]).add.push(span);
    event(span[1]).del.push(span);
  }

  var positions = [];
  for (var key in events) positions.push(parseInt(key, 10));
  positions.sort(function(a, b) { return a - b; });

  var active = [0, 0, 0, 0, 0, 0, 0];
  var html = "";
  var at = 0;
  for (var p = 0; p < positions.length; p++) {
    var pos = positions[p];
    if (pos > text.length) pos = text.length;
    if (pos < at) continue;
    if (pos > at) {
      html += styleOpen(active, opts);
      html += esc(text.slice(at, pos));
      html += styleClose(active, opts);
    }
    var ev = events[positions[p]] || events[pos];
    if (ev) {
      for (var d = 0; d < ev.del.length; d++) active[ev.del[d][2]] = Math.max(0, active[ev.del[d][2]] - 1);
      for (var mk = 0; mk < ev.marks.length; mk++) html += markBreak(ev.marks[mk][1], ev.marks[mk][2]);
      for (var a = 0; a < ev.add.length; a++) active[ev.add[a][2]]++;
    }
    at = pos;
  }
  if (at < text.length) {
    html += styleOpen(active, opts);
    html += esc(text.slice(at));
    html += styleClose(active, opts);
  }
  return html || "&nbsp;";
}

function plainText(verse) {
  var text = String(verse[2] || "");
  var marks = verse[3] || [];
  var out = "", at = 0;
  var ordered = marks.slice().sort(function(a, b) { return a[0] - b[0]; });
  for (var i = 0; i < ordered.length; i++) {
    var m = ordered[i];
    if (m[0] < 0 || m[0] > text.length) continue;
    if (m[0] > at) out += text.slice(at, m[0]);
    if (m[0] > 0 || out.length > 0) out += " ";
    at = m[0];
  }
  out += text.slice(at);
  return out.replace(/\s+/g, " ").trim();
}

// Chapter rows for the reader. Headings and psalm titles become their own
// items so the renderer can set them apart; a verse keeps its own paragraph
// or poetry marks for line-by-line typesetting.
function chapterItems(translation, id, chapter, opts) {
  var verses = chapterVerses(translation, id, chapter);
  var items = [];
  var seen = {};
  for (var i = 0; i < verses.length; i++) {
    var verse = verses[i];
    var marks = verse[3] || [];
    for (var m = 0; m < marks.length; m++) {
      var mark = marks[m];
      if (mark[1] !== 7 && mark[1] !== 8 && mark[1] !== 9) continue;
      var payload = String(mark[3] || "").trim();
      if (!payload) continue;
      var key = mark[1] + "|" + payload;
      if (seen[key]) continue;
      seen[key] = true;
      items.push({
        type: "heading",
        text: payload,
        level: mark[1] === 7 ? (mark[2] || 1) : (mark[1] === 8 ? 3 : 2),
        canonical: isCanonicalHeading(mark)
      });
    }
    var poetry = 0;
    for (var p = 0; p < marks.length; p++) {
      if (marks[p][0] === 0 && marks[p][1] === 2 && marks[p][2] > poetry) poetry = marks[p][2];
    }
    items.push({
      type: "verse",
      index: i,
      number: verse[0],
      end: verse[1],
      html: verseHtml(verse, opts),
      text: plainText(verse),
      poetry: poetry
    });
  }
  return items;
}

// ---- Search -----------------------------------------------------------
function normalizeSearch(text) {
  var tokens = [], exclude = [];
  var re = /"([^"]+)"|(\S+)/g, match;
  while ((match = re.exec(text)) !== null) {
    var token = foldText((match[1] || match[2] || "").trim());
    if (!token) continue;
    if (token.charAt(0) === "-" && token.length > 1) exclude.push(token.slice(1));
    else tokens.push(token);
  }
  return { tokens: tokens, exclude: exclude };
}

function buildSearchIndex(translation) {
  var index = [];
  var books = bookList(translation);
  for (var b = 0; b < books.length; b++) {
    var book = books[b];
    for (var c = 0; c < book.chapters; c++) {
      var verses = translation.chapters[book.start + c] || [];
      for (var i = 0; i < verses.length; i++) {
        var text = plainText(verses[i]);
        index.push({
          book: book.id, chapter: book.first + c, index: i,
          number: verses[i][0], end: verses[i][1],
          text: text, low: foldText(text)
        });
      }
    }
  }
  return index;
}

function search(index, query, opts, limit, translation) {
  var parsed = normalizeSearch(query);
  var out = [];
  if (!parsed.tokens.length) return out;
  var cap = limit || 80;
  for (var i = 0; i < index.length && out.length < cap; i++) {
    var row = index[i], ok = true;
    for (var e = 0; e < parsed.exclude.length; e++) {
      if (row.low.indexOf(parsed.exclude[e]) >= 0) { ok = false; break; }
    }
    if (!ok) continue;
    for (var t = 0; t < parsed.tokens.length; t++) {
      if (row.low.indexOf(parsed.tokens[t]) < 0) { ok = false; break; }
    }
    if (!ok) continue;
    out.push({
      book: row.book, chapter: row.chapter, index: row.index, number: row.number, end: row.end,
      reference: referenceLabel(translation, row.book, row.chapter, row.number, row.end),
      snippet: snippet(row.text, parsed.tokens[0], opts),
      text: row.text
    });
  }
  return out;
}

function snippet(text, token, opts) {
  var low = text.toLowerCase();
  var at = low.indexOf(token);
  if (at < 0) at = 0;
  var start = Math.max(0, at - 52);
  var end = Math.min(text.length, at + token.length + 72);
  // Do not open or close the snippet in the middle of a word.
  if (start > 0) { var space = text.indexOf(" ", start); if (space > 0 && space < at) start = space + 1; }
  if (end < text.length) { var lastSpace = text.lastIndexOf(" ", end); if (lastSpace > at + token.length) end = lastSpace; }
  var lead = start > 0 ? "… " : "";
  var tail = end < text.length ? " …" : "";
  var body = text.slice(start, end);
  var hit = body.toLowerCase().indexOf(token);
  if (hit < 0) return esc(lead + body + tail);
  return esc(lead + body.slice(0, hit)) +
    '<font color="' + opts.accent + '"><b>' + esc(body.slice(hit, hit + token.length)) + "</b></font>" +
    esc(body.slice(hit + token.length) + tail);
}

// ---- Reference parsing ------------------------------------------------
function parseReference(input, currentBook, translation) {
  // Direction marks come along when a reference is pasted; they are not part of it.
  var text = String(input || "").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;

  var verseOnly = text.match(/^(\d+)(?::(\d+)(?:-(\d+))?)?$/);
  if (verseOnly && currentBook) {
    var vc = parseInt(verseOnly[1], 10);
    var vv = verseOnly[2] ? parseInt(verseOnly[2], 10) : 0;
    if (!verseOnly[2] && chapterCount(translation, currentBook) === 1)
      return { book: currentBook, chapter: firstChapter(translation, currentBook), verse: vc, end: vc };
    return {
      book: currentBook,
      chapter: clamp(vc, firstChapter(translation, currentBook), firstChapter(translation, currentBook) + chapterCount(translation, currentBook) - 1),
      verse: vv,
      end: verseOnly[3] ? parseInt(verseOnly[3], 10) : vv
    };
  }

  var named = exactBook(text, translation);
  if (named && /\d$/.test(text)) return { book: named, chapter: firstChapter(translation, named), verse: 0, end: 0 };

  // A book name in any script: everything up to the chapter number.
  var match = text.match(/^((?:[1-4]\s*)?[^\d\s:][^\d:]*?)\s*(\d+)?(?::\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
  if (!match) return null;
  var book = findBook(match[1], translation);
  if (!book) return null;
  var first = firstChapter(translation, book);
  var single = chapterCount(translation, book) === 1;
  // "Thomas 34" and "Jude 5" are a verse in a one-chapter book, not chapter 34.
  if (single && !match[3])
    return { book: book, chapter: first, verse: match[2] ? parseInt(match[2], 10) : 0, end: match[2] ? parseInt(match[2], 10) : 0 };
  var chapter = match[2] ? parseInt(match[2], 10) : first;
  chapter = clamp(chapter, first, first + chapterCount(translation, book) - 1);
  var verse = match[3] ? parseInt(match[3], 10) : 0;
  var end = match[4] ? parseInt(match[4], 10) : verse;
  return { book: book, chapter: chapter, verse: verse, end: end };
}

// ---- State migration ---------------------------------------------------
// Schema-1 files numbered books 0..65 and keyed highlights as "42:3:16".
// Rewrite them to ids so they survive the deuterocanon being inserted.
function legacyId(index) { return LEGACY_IDS[index] || ""; }

function migrateKey(key) {
  var parts = String(key).split(":");
  if (parts.length < 2) return key;
  var id = parts[0];
  if (isLegacyNumber(parseInt(id, 10)) && String(parseInt(id, 10)) === id) id = legacyId(parseInt(id, 10));
  return [id].concat(parts.slice(1)).join(":");
}

function migrateBookField(value) {
  if (typeof value === "number") return legacyId(value);
  return String(value);
}

function migrateState(saved) {
  if (!saved || typeof saved !== "object") return saved;
  if (saved.version >= 2) return saved;
  var next = Object.assign({}, saved);
  next.version = 2;
  next.last = Object.assign({ book: "gen", chapter: 1, verse: 0 }, saved.last || {});
  next.last.book = migrateBookField(next.last.book);
  var fields = ["highlights", "bookmarks", "notes"];
  for (var f = 0; f < fields.length; f++) {
    var source = saved[fields[f]] || {};
    var out = {};
    for (var key in source) out[migrateKey(key)] = source[key];
    next[fields[f]] = out;
  }
  return next;
}

// The daily file from before the canon grew stored a numeric book. Rewrite it
// so today's passage is not a dangling index.
function migrateDaily(saved) {
  var out = { date: "", book: "", chapter: 0, verse: 0 };
  if (!saved || typeof saved !== "object") return out;
  out.date = typeof saved.date === "string" ? saved.date : "";
  out.book = typeof saved.book === "number" ? legacyId(saved.book) : String(saved.book || "");
  out.chapter = parseInt(saved.chapter, 10) || 0;
  out.verse = parseInt(saved.verse, 10) || 0;
  return out;
}

function migrateActivity(saved) {
  if (!saved || typeof saved !== "object") return saved;
  if (saved.version >= 2) return saved;
  var next = Object.assign({}, saved, { version: 2 });
  var seen = [], books = [], days = {};
  var list = Array.isArray(saved.seen) ? saved.seen : [];
  for (var i = 0; i < list.length; i++) {
    var key = migrateKey(list[i]);
    if (seen.indexOf(key) < 0) seen.push(key);
  }
  var bookListSaved = Array.isArray(saved.books) ? saved.books : [];
  for (var b = 0; b < bookListSaved.length; b++) {
    var id = migrateBookField(bookListSaved[b]);
    if (books.indexOf(id) < 0) books.push(id);
  }
  var sourceDays = saved.days || {};
  for (var day in sourceDays) {
    var entry = Object.assign({}, sourceDays[day] || {});
    var keys = Array.isArray(entry.k) ? entry.k : [];
    entry.k = keys.map(migrateKey);
    days[day] = entry;
  }
  next.seen = seen;
  next.books = books;
  next.days = days;
  return next;
}

// ---- Private reading activity -------------------------------------------
// The activity file is local and contains only dates, chapter references
// and counts. No verse text, notes, book names or machine identifiers.
var SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dateKey(date) {
  function pad(value) { return value < 10 ? "0" + value : String(value); }
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, count) {
  var next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + count);
  return next;
}

function shortDate(date) {
  return SHORT_MONTHS[date.getMonth()] + " " + date.getDate();
}

// Twenty weeks of reading, a column a week and a row a weekday, ending today.
// `days` is { "YYYY-MM-DD": { c: chapters, k: [chapter refs] } }. Future days
// are not drawn. Streak counts today, or yesterday while today is still empty.
function activityView(activity, now) {
  activity = activity || {};
  var counts = activity.days || {};
  var seen = activity.seen || [];
  var books = activity.books || [];
  var today = dayStart(now || new Date());
  var monday = addDays(today, -((today.getDay() + 6) % 7));
  var start = addDays(monday, -133);
  var length = 134 + ((today.getDay() + 6) % 7);

  var raw = [], labels = [], top = 1, week = 0;
  for (var i = 0; i < length; i++) {
    var day = addDays(start, i);
    var value = (counts[dateKey(day)] || {}).c || 0;
    raw.push(value);
    if (value > top) top = value;
    if (i >= length - 7) week += value;
    labels.push(SHORT_DAYS[day.getDay()] + " " + shortDate(day) + "  " +
      (value > 0 ? value + (value === 1 ? " chapter" : " chapters") : "no reading"));
  }

  var cells = raw.map(function(value) { return value > 0 ? Math.ceil(value / top * 4) : 0; });
  var months = [], lastMonth = -1;
  for (var col = 0; col * 7 < length; col++) {
    var weekStart = addDays(start, col * 7);
    var month = weekStart.getMonth();
    if (month !== lastMonth) {
      months.push({ col: col, label: SHORT_MONTHS[month] });
      lastMonth = month;
    }
  }
  if (months.length > 1 && months[1].col < 3) months.shift();

  var streak = 0;
  var at = length - 1;
  if (!raw[at]) at--;
  while (at >= 0 && raw[at] > 0) { streak++; at--; }

  var activeDays = 0, earliest = "";
  for (var key in counts) {
    if ((counts[key] || {}).c > 0) {
      activeDays++;
      if (!earliest || key < earliest) earliest = key;
    }
  }
  var since = "";
  if (earliest) {
    var parts = earliest.split("-");
    since = "since " + SHORT_MONTHS[parseInt(parts[1], 10) - 1] + " " + parseInt(parts[2], 10);
  }

  return {
    type: "activity",
    chapters: seen.length,
    books: books.length,
    activeDays: activeDays,
    streak: streak,
    week: week,
    today: raw[length - 1] || 0,
    since: since,
    empty: seen.length === 0,
    cells: cells,
    labels: labels,
    months: months,
    days: raw
  };
}

// ---- Passage of the day -------------------------------------------------
// One passage a day, drawn from every chapter the current translation carries
// and seeded by the local calendar date. The same day always gives the same
// passage, midnight gives a new one, and nothing has to be fetched or stored
// beforehand: the pick is a pure function of the date, and the panel only
// remembers which date it last opened on.
function dailyHash(text, salt) {
  var value = String(text) + (salt === undefined ? "" : "#" + salt);
  var hash = 2166136261;
  for (var i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash >>> 0;
}

function randomReference(translation, seed) {
  var total = flatChapters(translation);
  if (!total) return null;
  var flat = dailyHash(String(seed), "chapter") % total;
  var pick = chapterAtFlat(translation, flat);
  if (!pick) return null;
  var verses = chapterVerses(translation, pick.book, pick.chapter);
  if (!verses.length) return null;
  var verse = verses[dailyHash(String(seed), "verse") % verses.length];
  return { book: pick.book, chapter: pick.chapter, verse: verse[0], end: verse[1] };
}

function dailyReference(translation, date) {
  return randomReference(translation, dateKey(date || new Date()));
}

// The verse itself, so the reader can show the passage of the day instead of
// silently jumping to it.
function dailyPassage(translation, date) {
  var pick = dailyReference(translation, date);
  if (!pick) return null;
  var verse = verseData(translation, pick.book, pick.chapter, pick.verse);
  return {
    date: dateKey(date || new Date()),
    book: pick.book,
    chapter: pick.chapter,
    verse: pick.verse,
    end: pick.end,
    text: verse ? plainText(verse) : "",
    reference: referenceLabel(translation, pick.book, pick.chapter, pick.verse, pick.end),
    translation: translationAbbrev(translation.id)
  };
}

// A short reading for the daily card: the verse, plus the two after it when
// the passage is very short, so the card never shows a fragment.
function dailyReading(translation, date) {
  return readingAt(translation, dailyReference(translation, date), dateKey(date || new Date()));
}

// Today's pick as a card: the verse plus the one after it, so the reader
// never shows half a sentence. Works for any pick, not only the date's own.
function readingAt(translation, pick, day) {
  if (!translation || !pick) return null;
  var verses = chapterVerses(translation, pick.book, pick.chapter);
  if (!verses.length) return null;
  var start = 0;
  for (var i = 0; i < verses.length; i++) if (verses[i][0] === pick.verse) { start = i; break; }
  var chosen = verses.slice(start, Math.min(verses.length, start + 2));
  var first = chosen[0][0];
  var end = chosen[chosen.length - 1][1];
  return {
    date: day || "",
    book: pick.book,
    chapter: pick.chapter,
    verse: first,
    end: end,
    text: chosen.map(function(verse) { return plainText(verse); }).join(" "),
    reference: referenceLabel(translation, pick.book, pick.chapter, first, end),
    translation: translationAbbrev(translation.id)
  };
}

// "Another verse": the next roll for the same day that lands somewhere else.
// The roll number is what gets saved, so every bar instance draws the same
// verse from it.
function rolledReference(translation, day, roll) {
  return randomReference(translation, roll > 0 ? day + "#" + roll : day);
}

function anotherReference(translation, day, roll, avoid) {
  for (var next = (roll || 0) + 1; next < (roll || 0) + 40; next++) {
    var pick = rolledReference(translation, day, next);
    if (!pick) return null;
    if (avoid && pick.book === avoid.book && pick.chapter === avoid.chapter && pick.verse === avoid.verse) continue;
    return { book: pick.book, chapter: pick.chapter, verse: pick.verse, end: pick.end, roll: next };
  }
  return null;
}

// ---- Where a book sits ---------------------------------------------------
var SECTION_LABELS = { "Gospels": "Gospels & Acts", "Apocalypse": "Revelation" };

function groupOf(id) {
  var meta = CANON_BY_ID[id];
  if (!meta) return null;
  for (var g = 0; g < GROUPS.length; g++) if (GROUPS[g].match.indexOf(meta.group) >= 0) return GROUPS[g];
  return null;
}

// "Old Testament · Law", "Deuterocanon", "New Testament · Letters".
function bookContext(id) {
  var meta = CANON_BY_ID[id];
  var group = groupOf(id);
  if (!meta || !group) return { groupId: "", group: "", section: "", label: "" };
  var section = group.match.length > 1 ? (SECTION_LABELS[meta.group] || meta.group) : "";
  return { groupId: group.id, group: group.title, section: section, label: section ? group.title + " · " + section : group.title };
}

// A reference by its canonical name, for places that outlive a translation
// (recent chapters, bookmarks).
function canonReference(id, chapter, verse) {
  var meta = CANON_BY_ID[id];
  if (!meta) return "";
  if (id === "ps151") return "Psalm 151" + (verse > 0 ? " " + verse : "");
  if (meta.chapters === 1) return meta.name + (verse > 0 ? " " + verse : "");
  var label = (id === "psa" ? "Psalm" : meta.name) + " " + chapter;
  return verse > 0 ? label + ":" + verse : label;
}

// The next translation, in menu order, that prints this book.
function nextTranslationFor(translationId, id, delta) {
  var at = 0;
  for (var i = 0; i < TRANSLATIONS.length; i++) if (TRANSLATIONS[i].id === translationId) at = i;
  var step = delta < 0 ? -1 : 1;
  for (var n = 1; n < TRANSLATIONS.length; n++) {
    var candidate = TRANSLATIONS[(at + step * n + TRANSLATIONS.length * 2) % TRANSLATIONS.length];
    if (hasBookLoaded(candidate.id, id)) return candidate.id;
  }
  return translationId;
}

function translationCarries(translationId, id) { return hasBookLoaded(translationId, id); }

// ---- Library -------------------------------------------------------------
// The book part of what was typed: "jn 3:16" and "1co13" filter on "jn" and
// "1co"; "psalm 151" stays whole because it names a book.
function filterToken(query, translation) {
  var text = String(query || "").toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (exactBook(text, translation)) return normalizeQueryBook(text);
  var match = text.match(/^((?:[1-4]\s*)?[^\d\s:][^\d:]*?)\s*(?:\d+(?::\s*\d*(?:\s*-\s*\d*)?)?)?$/);
  return normalizeQueryBook(match ? match[1] : text);
}

function bookMatches(meta, token, translation) {
  if (!token) return 2;
  var names = [meta.name, meta.abbr, meta.id].concat(meta.aliases || [], ownNames(translation, meta.id));
  var best = 0;
  for (var n = 0; n < names.length; n++) {
    var candidate = normalizeQueryBook(names[n]);
    if (candidate === token) return 3;
    if (candidate.indexOf(token) === 0) best = Math.max(best, 2);
    else if (token.length >= 3 && candidate.indexOf(token) > 0) best = Math.max(best, 1);
  }
  return best;
}

// Rows for the library list: the whole canon in printed order, a heading per
// testament, a label per section, and every book marked with whether this
// translation prints it or which one does. `query` narrows it as it is typed;
// a typo that matches nothing falls back to the closest book. `rank` is how
// well a book answers the query (3 exact, 2 starts with it, 1 contains it).
function libraryRows(translation, query) {
  var token = filterToken(query, translation);
  var currentId = translation ? translation.id : "";
  var fuzzy = "";
  if (token) {
    var any = false;
    for (var c = 0; c < CANON.length && !any; c++) any = bookMatches(CANON[c], token, translation) > 0;
    if (!any) fuzzy = findBook(token, translation);
  }
  var rows = [];
  for (var g = 0; g < GROUPS.length; g++) {
    var group = GROUPS[g];
    var groupRows = [], carried = 0, section = "";
    for (var i = 0; i < CANON.length; i++) {
      var meta = CANON[i];
      if (group.match.indexOf(meta.group) < 0) continue;
      var own = bookEntry(translation, meta.id);
      if (own) carried++;
      var rank = token ? (fuzzy ? (meta.id === fuzzy ? 1 : 0) : bookMatches(meta, token, translation)) : 2;
      if (rank === 0) continue;
      if (!token && group.match.length > 1 && meta.group !== section) {
        section = meta.group;
        groupRows.push({ type: "section", title: SECTION_LABELS[section] || section });
      }
      var via = own ? currentId : translationFor(currentId, meta.id);
      groupRows.push({
        type: "book",
        id: meta.id,
        name: own ? own.name : meta.name,
        chapters: own ? own.chapters : meta.chapters,
        first: own ? own.first : (meta.first || 1),
        available: !!own,
        rank: rank,
        via: via,
        viaAbbrev: translationAbbrev(via),
        group: group.title,
        section: group.match.length > 1 ? (SECTION_LABELS[meta.group] || meta.group) : ""
      });
    }
    if (!groupRows.length) continue;
    var books = 0;
    for (var r = 0; r < groupRows.length; r++) if (groupRows[r].type === "book") books++;
    rows.push({ type: "group", id: group.id, title: group.title, count: token ? books : carried, total: books });
    rows = rows.concat(groupRows);
  }
  return rows;
}

// ---- Page flow -----------------------------------------------------------
// A chapter as the reader sets it on pages: one verse to a row, poetry line by
// line under it, headings on their own.
//
//   block = { type: "heading", level, text }
//         | { type: "p" | "q" | "r" | "c", level, gap, runs }
//   run   = { verse, end, index, lead, last, html, length }
//
// "p" is prose, "q" a poetry or list line at `level`, "r" a right-set line
// (Selah) and "c" a centred one. `gap` is a stanza break before the block.
// A run is the part of one verse inside one block; `lead` marks the run that
// opens its verse and `last` the one that closes it. Text and verse numbers
// are never changed.
var MARK_BLOCK = "⁣";
var MARK_VERSE = "⁢";

function isReadersMode(prefs) {
  if (!prefs) return false;
  return prefs.paragraphs === true && prefs.verseNumbers === false &&
    prefs.headings === false && prefs.chapterHead === false;
}

// Canonical headings (USFM \d psalm titles encoded as kind 9, and .bbl psalm
// titles encoded as kind 8 with level 0) are part of Scripture itself, unlike
// editorial section headings (kind 7) and USFM \r cross-references (kind 8, level 2).
function isCanonicalHeading(mark) {
  return mark[1] === 9 || (mark[1] === 8 && mark[2] !== 2);
}

// Some translations (notably BSB) attach both a blank-line mark and a flush
// paragraph mark (kind 1) to every prose paragraph rather than only to section
// breaks. Treat prose `gap` as a real section break unless every prose-to-prose
// paragraph in the chapter is a gapped flush paragraph.
function hasDistinctProseGaps(blocks) {
  var proseAfterProse = 0, gapped = 0, flushGapped = 0, prev = null;
  for (var i = 0; i < blocks.length; i++) {
    var b = blocks[i];
    if (b.type === "p") {
      if (prev && prev.type === "p") {
        proseAfterProse++;
        if (b.gap) {
          gapped++;
          if (b.flush) flushGapped++;
        }
      }
      prev = b;
    } else if (b.type !== "heading") {
      prev = b;
    }
  }
  return gapped > 0 && !(gapped === proseAfterProse && flushGapped === proseAfterProse);
}

// Returns the separator between consecutive prose runs inside a paragraph.
// Suppresses the space next to an em/en-dash (e.g. BSB Rom 1:1–2 "God—the")
// unless a bookmark/note mark sits between the runs.
function runSeparator(prev, next, hasMarks, showNumbers) {
  if (!prev) return "";
  if (hasMarks) return " ";
  var tail = prev.html.replace(/<[^>]*>/g, "");
  if (/[—–]$/.test(tail)) return "";
  if (!showNumbers && next) {
    var head = next.html.replace(/<[^>]*>/g, "");
    if (/^[—–]/.test(head)) return "";
  }
  return " ";
}

function styledSlice(text, spans, from, to, opts) {
  if (to <= from) return "";
  var cuts = [from, to];
  for (var s = 0; s < spans.length; s++) {
    var a = clamp(spans[s][0], from, to), b = clamp(spans[s][1], from, to);
    if (b <= a) continue;
    if (cuts.indexOf(a) < 0) cuts.push(a);
    if (cuts.indexOf(b) < 0) cuts.push(b);
  }
  cuts.sort(function(x, y) { return x - y; });
  var html = "";
  for (var c = 0; c + 1 < cuts.length; c++) {
    var start = cuts[c], stop = cuts[c + 1];
    var active = [0, 0, 0, 0, 0, 0, 0];
    for (var n = 0; n < spans.length; n++) {
      if (spans[n][0] <= start && spans[n][1] >= stop && spans[n][2] >= 0 && spans[n][2] < 7) active[spans[n][2]]++;
    }
    html += styleOpen(active, opts) + esc(text.slice(start, stop)) + styleClose(active, opts);
  }
  return html;
}

function chapterFlow(translation, id, chapter, opts) {
  var verses = chapterVerses(translation, id, chapter);
  var blocks = [], cur = null, gap = false, seen = {};
  function open(type, level, flush) {
    cur = { type: type, level: level || 0, gap: gap, flush: flush === true, runs: [], length: 0 };
    gap = false;
    blocks.push(cur);
    return cur;
  }
  for (var i = 0; i < verses.length; i++) {
    var verse = verses[i];
    var text = String(verse[2] || "");
    var marks = verse[3] || [];
    var spans = verse[4] || [];
    var at = { 0: [] }, offsets = [0];
    for (var m = 0; m < marks.length; m++) {
      var offset = clamp(marks[m][0], 0, text.length);
      if (!at[offset]) { at[offset] = []; offsets.push(offset); }
      at[offset].push(marks[m]);
    }
    offsets.sort(function(x, y) { return x - y; });
    var lastRun = null, led = false;
    for (var o = 0; o < offsets.length; o++) {
      var from = offsets[o], to = o + 1 < offsets.length ? offsets[o + 1] : text.length;
      var here = at[from], kind = -1, level = 0;
      for (var h = 0; h < here.length; h++) {
        var mark = here[h];
        if (mark[1] === 6) gap = true;
        else if (mark[1] >= 7 && mark[1] <= 9) {
          var payload = String(mark[3] || "").trim();
          if (!payload) continue;
          var key = mark[1] + "|" + payload;
          if (seen[key]) continue;
          seen[key] = true;
          blocks.push({
            type: "heading",
            level: mark[1] === 7 ? (mark[2] || 1) : (mark[1] === 8 ? 3 : 2),
            canonical: isCanonicalHeading(mark),
            text: payload
          });
          cur = null;
          gap = false;
        } else if (mark[1] >= 0 && mark[1] <= 5) { kind = mark[1]; level = mark[2] || 0; }
      }
      while (from < to && /\s/.test(text.charAt(from))) from++;
      while (to > from && /\s/.test(text.charAt(to - 1))) to--;
      // A break that sits at the very end of a verse belongs to the next one.
      if (from >= to && (led || o + 1 < offsets.length)) {
        if (kind >= 0) cur = null;
        continue;
      }
      if (kind === 0 || kind === 1) open("p", 0, kind === 1);
      else if (kind === 2 || kind === 5) open("q", Math.max(1, level));
      else if (kind === 3) open("r", 0);
      else if (kind === 4) open("c", 0);
      else if (!cur) open("p", 0);
      else if (gap) open(cur.type, cur.level);
      var run = {
        verse: verse[0], end: verse[1], index: i,
        lead: !led, last: false,
        html: styledSlice(text, spans, from, to, opts),
        length: to - from
      };
      led = true;
      cur.runs.push(run);
      cur.length += run.length + 1;
      lastRun = run;
    }
    if (lastRun) lastRun.last = true;
  }
  return { blocks: blocks, verses: verses.length, first: verses.length ? verses[0][0] : 0 };
}

// The flow as one rich-text document, a verse to a row. Every verse starts a
// block of its own with its number hung in a gutter to the left of the text,
// so the words of every row begin on one edge; a poetry line is a block under
// it, indented by its level, with its turnover lines indented further. Every
// block is a <p> of `style.line` pixels a line, and all the space between
// blocks is top margin, so the panel can work out where each block sits from
// how many lines it took (see `paginate`). MARK_BLOCK opens every block so
// the panel can find them after layout.
//
// style = {
//   line, gap,                    pixels a line, and between two verses
//   gutter, indent,               the number column, and one poetry level
//   numberSize, labelSize,
//   digit, dash, pixel,           a figure's and a dash's width at numberSize,
//                                 and a transparent image to pad the gutter with
//   number, soft, strong, accent, "#rrggbb"
//   iconFont, bookmarkGlyph, noteGlyph,
//   highlights: { verse: "#rrggbb" }, bookmarks: { verse: true }, notes: { verse: true },
//   chapterHead                   the line that opens the chapter, if any
//   rtl                           a script read right to left: every block is
//                                 set that way, so the gutter and the hung
//                                 number are on the right
//   plain                         a script with no italic or capitals: nothing
//                                 is slanted or letterspaced
// }
// Returns { html, verses, blocks }: the verse numbers in order, and for each
// block printed { margin, heading, verse, lead }.
function flowHtml(flow, style) {
  var paragraphs = style.paragraphs === true;
  var showNumbers = style.verseNumbers !== false;
  var showHeadings = style.headings !== false;
  var line = style.line, gap = style.gap || 0;
  var gutter = (paragraphs || !showNumbers) ? 0 : (style.gutter || 0);
  var indent = style.indent || 0;
  var highlights = style.highlights || {}, bookmarks = style.bookmarks || {}, notes = style.notes || {};
  var selectedVerse = style.selectedVerse || 0, selection = style.selection || "";
  var out = [], printed = [], verseOrder = [];
  var fixed = "line-height:" + line + "px;-qt-line-height-type:fixed;";
  var numberGap = Math.max(4, Math.round(style.numberSize * 0.62));
  var hang = Math.round(indent * 1.5);
  var stanza = Math.round(line * 0.6);

  var rtl = style.rtl === true, plain = style.plain === true;
  // The side a block starts from: its indent is measured from there.
  var lead = rtl ? "margin-right:" : "margin-left:";

  function tracked(pixels) {
    return plain ? "" : "letter-spacing:" + pixels + "px;";
  }

  function para(margin, css, body, align) {
    var top = out.length ? margin : 0;
    out.push("<p" + (rtl ? ' dir="rtl"' : "") + (align ? ' align="' + align + '"' : "") + ' style="margin:0;' + (top > 0 ? "margin-top:" + top + "px;" : "") +
      css + fixed + '">' + MARK_BLOCK + body + "</p>");
    return top;
  }

  function spacer(width) {
    return width > 0 ? '<img src="' + style.pixel + '" width="' + Math.round(width) + '" height="1"/>' : "";
  }

  function numberLabel(run) {
    return run.verse + (run.end && run.end !== run.verse ? "–" + run.end : "");
  }

  // The number, set right against the text edge of the gutter, and the room
  // that brings the first word to `textAt`.
  function hung(run, textAt) {
    var label = numberLabel(run);
    var digits = label.replace(/\D/g, "").length;
    var width = digits * (style.digit || 0) + (label.length - digits) * (style.dash || 0);
    var pad = Math.max(0, gutter - numberGap - width);
    var marked = bookmarks[run.verse] || notes[run.verse];
    return spacer(pad) + '<span style="font-size:' + style.numberSize + 'px;color:' + (marked ? style.accent : style.number) + ';">' + label + "</span>" +
      spacer(Math.max(2, textAt - pad - width));
  }

  function inlineNumber(run) {
    var marked = bookmarks[run.verse] || notes[run.verse];
    var size = Math.max(9, Math.round(style.numberSize * 0.85));
    return '<span style="font-size:' + size + 'px;color:' + (marked ? style.accent : style.number) + ';"><sup>' + numberLabel(run) + "</sup></span>&nbsp;";
  }

  function body(run) {
    var fill = highlights[run.verse];
    var isSelected = paragraphs && selectedVerse && run.verse === selectedVerse;
    var spanStyle = "";
    if (fill) {
      spanStyle = "background-color:" + fill + ";" + (isSelected ? "text-decoration:underline;" : "");
    } else if (isSelected && selection) {
      spanStyle = "background-color:" + selection + ";";
    }
    var html = (spanStyle ? '<span style="' + spanStyle + '">' : "") + run.html + (spanStyle ? "</span>" : "");
    if (run.last) {
      var marks = (bookmarks[run.verse] ? style.bookmarkGlyph || "" : "") + (notes[run.verse] ? style.noteGlyph || "" : "");
      if (marks) html += '<span style="font-family:\'' + style.iconFont + '\';font-size:' + style.labelSize + 'px;color:' + style.accent + ';">&nbsp;&nbsp;' + marks + "</span>";
    }
    return html;
  }

  var blocks = flow.blocks.slice();
  var distinctProseGaps = paragraphs && hasDistinctProseGaps(blocks);
  if (style.chapterHead) blocks.unshift({ type: "heading", level: 0, text: style.chapterHead });

  var prev = null;
  for (var b = 0; b < blocks.length; b++) {
    var block = blocks[b];
    if (block.type === "heading") {
      if (!showHeadings && block.level !== 0 && !block.canonical) continue;
      var label = esc(block.text);
      var left = gutter > 0 ? lead + gutter + "px;" : "";
      var top = prev && prev.type === "heading" ? Math.round(gap * 0.4) : Math.round(line * 0.9);
      var text;
      if (block.level === 0)
        text = '<span style="font-size:' + style.labelSize + 'px;' + tracked(Math.max(1, Math.round(style.labelSize * 0.18))) + 'color:' + style.soft + ';">' + label.toUpperCase() + "</span>";
      else if (block.level === 3)
        text = (plain ? "" : "<i>") + '<span style="color:' + style.soft + ';">' + label + "</span>" + (plain ? "" : "</i>");
      else if (block.level === 2)
        text = '<span style="font-size:' + style.labelSize + 'px;' + tracked(Math.max(1, Math.round(style.labelSize * 0.1))) + 'color:' + style.soft + ';">' + label.toUpperCase() + "</span>";
      else
        text = '<span style="font-weight:600;color:' + style.strong + ';">' + label + "</span>";
      printed.push({ margin: para(top, left, text), heading: true, verse: 0, lead: false });
      prev = block;
      continue;
    }

    var prose = block.type === "p";
    if (paragraphs && prose) {
      var proseGap = distinctProseGaps && block.gap;
      var pMargin;
      if (prev && prev.type === "heading") pMargin = Math.round(gap * (prev.level === 0 ? 1.2 : 0.6));
      else if (proseGap) pMargin = stanza;
      else if (prev && prev.type !== "p") pMargin = Math.round(gap * 1.1);
      else pMargin = 0;
      var firstIndent = (prev && prev.type === "p" && !proseGap) ? Math.round(indent * 1.35) : 0;
      var pCss = firstIndent > 0 ? "text-indent:" + firstIndent + "px;" : "";
      var parts = [], pVerses = [];
      for (var pr = 0; pr < block.runs.length; pr++) {
        var pRun = block.runs[pr];
        if (pRun.lead) verseOrder.push(pRun.verse);
        pVerses.push(pRun.verse);
        var num = showNumbers && pRun.lead ? inlineNumber(pRun) : "";
        var prevRun = pr > 0 ? block.runs[pr - 1] : null;
        var prevMarked = !!(prevRun && prevRun.last && (bookmarks[prevRun.verse] || notes[prevRun.verse]));
        var sep = runSeparator(prevRun, pRun, prevMarked, showNumbers);
        parts.push(sep + MARK_VERSE + num + body(pRun));
      }
      printed.push({
        margin: para(pMargin, pCss, parts.join("")),
        heading: false,
        verse: pVerses.length ? pVerses[0] : 0,
        verses: pVerses,
        lead: block.runs.length === 0 || block.runs[0].lead,
        breakable: true
      });
      prev = block;
      continue;
    }

    for (var r = 0; r < block.runs.length; r++) {
      var run = block.runs[r];
      var margin;
      if (prev && prev.type === "heading") margin = Math.round(gap * (prev.level === 0 ? 1.2 : 0.6));
      else if (paragraphs) {
        if (r === 0 && block.gap) margin = stanza;
        else if (r === 0 && prev && prev.type === "p") margin = Math.round(gap * 1.1);
        else margin = 0;
      } else if (run.lead) margin = gap + (r === 0 && block.gap ? stanza : (r === 0 && prev && (prev.type === "p") !== prose ? Math.round(gap * 0.5) : 0));
      else margin = block.gap ? stanza : (prose ? Math.round(gap * 0.6) : 0);

      var css = "", align = "", open = "";
      if (block.type === "r" || block.type === "c") {
        // A line set right or centred has no edge to hang a number from.
        // "Right" is the far edge: the left one, read right to left.
        align = block.type === "r" ? (rtl ? "left" : "right") : "center";
        css = gutter > 0 ? lead + gutter + "px;" : "";
        if (showNumbers && run.lead) open = paragraphs ? inlineNumber(run) : '<span style="font-size:' + style.numberSize + 'px;color:' + style.number + ';">' + numberLabel(run) + "</span>&nbsp;";
      } else {
        var x = prose ? 0 : (Math.max(1, block.level) - 1) * indent;
        var turn = prose ? 0 : hang;
        if (paragraphs) {
          if (x + turn > 0) css = lead + (x + turn) + "px;" + (turn ? "text-indent:-" + turn + "px;" : "");
          if (showNumbers && run.lead) open = inlineNumber(run);
        } else if (showNumbers) {
          if (run.lead) {
            css = lead + (gutter + x + turn) + "px;text-indent:-" + (gutter + x + turn) + "px;";
            open = hung(run, gutter + x);
          } else {
            css = lead + (gutter + x + turn) + "px;" + (turn ? "text-indent:-" + turn + "px;" : "");
          }
        } else {
          if (x + turn > 0) css = lead + (x + turn) + "px;" + (turn ? "text-indent:-" + turn + "px;" : "");
        }
      }
      if (run.lead) verseOrder.push(run.verse);
      var prefix = paragraphs ? MARK_VERSE : "";
      var info = { margin: para(margin, css, prefix + open + body(run), align), heading: false, verse: run.verse, lead: run.lead };
      if (paragraphs) info.verses = [run.verse];
      printed.push(info);
      prev = block;
    }
  }
  return { html: out.join(""), verses: verseOrder, blocks: printed };
}

// Where every block sits, and where the pages break. `blocks` is what
// flowHtml printed and `counts[i]` the lines block i took once laid out;
// `line` is the line height, `capacity` the height of a page and
// `firstCapacity` of the first one, which may give room to a book's title.
//
// A page never ends inside a verse: a heading goes over with the verse under
// it and a verse with all its lines. Only a verse taller than a page is
// broken, between two of its lines. The space above the block that opens a
// page is left behind on the page before.
//
// Returns { tops, bottoms, pages: [{ top, bottom, first, last }], spans }
// with `first`/`last` the blocks a page shows and spans[verse] = [first, last].
function paginate(blocks, counts, line, capacity, firstCapacity) {
  var tops = [], bottoms = [], spans = {}, y = 0, i;
  for (i = 0; i < blocks.length; i++) {
    if (i > 0) y += blocks[i].margin || 0;
    tops.push(y);
    y += Math.max(1, counts[i] || 1) * line;
    bottoms.push(y);
    var vs = blocks[i].verses;
    if (vs && vs.length) {
      for (var v = 0; v < vs.length; v++) {
        var vn = vs[v];
        if (!vn) continue;
        if (!spans[vn]) spans[vn] = [i, i];
        else spans[vn][1] = i;
      }
    } else if (blocks[i].verse) {
      if (!spans[blocks[i].verse]) spans[blocks[i].verse] = [i, i];
      else spans[blocks[i].verse][1] = i;
    }
  }

  var units = [];
  for (i = 0; i < blocks.length; i++) {
    var afterHeading = i > 0 && blocks[i - 1].heading;
    if (i === 0 || (!afterHeading && (blocks[i].heading || blocks[i].lead))) units.push([i, i]);
    else units[units.length - 1][1] = i;
  }

  var pages = [], page = null;
  var room = Math.max(line, firstCapacity === undefined ? capacity : firstCapacity);
  function close() {
    pages.push(page);
    page = null;
    room = Math.max(line, capacity);
  }
  for (var u = 0; u < units.length; u++) {
    var first = units[u][0], last = units[u][1];
    var breakable = blocks[first].breakable === true && (first === last || (counts[first] || 1) > 2);
    if (page && bottoms[last] - page.top > room) {
      if (breakable) {
        var totalLines = Math.max(1, counts[first] || 1);
        var fitLines = Math.floor((room - (tops[first] - page.top)) / line);
        if (fitLines < 2 || (totalLines - fitLines < 2 && fitLines < 3)) close();
      } else {
        close();
      }
    }
    if (!page) page = { top: tops[first], bottom: tops[first], first: first, last: first };
    if (bottoms[last] - page.top <= room) {
      page.bottom = bottoms[last];
      page.last = last;
      continue;
    }
    for (var k = first; k <= last; k++) {
      var linesInBlock = Math.max(1, counts[k] || 1);
      for (var n = 0; n < linesInBlock; n++) {
        var lineTop = tops[k] + n * line;
        var willOverflow = lineTop + line - page.top > room && page.bottom > page.top;
        var nextWouldBeWidow = blocks[k].breakable === true && n === linesInBlock - 2 &&
          lineTop + 2 * line - page.top > room && (page.bottom - page.top) >= line * 2;
        if (willOverflow || nextWouldBeWidow) {
          close();
          page = { top: lineTop, bottom: lineTop, first: k, last: k };
        }
        page.bottom = lineTop + line;
        page.last = k;
      }
    }
  }
  if (page) pages.push(page);
  if (!pages.length) pages.push({ top: 0, bottom: 0, first: 0, last: 0 });
  return { tops: tops, bottoms: bottoms, pages: pages, spans: spans };
}

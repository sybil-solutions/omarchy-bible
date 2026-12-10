pragma ComponentBehavior: Bound

import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model
import "ArtCard.js" as Art

// A Bible reader in the Omarchy bar. The bar widget is the book mark; the
// panel is the book. This file owns where the reader is and everything that
// is remembered (translation, place, marks, activity, the verse of the day),
// and hands the drawing to one component a view: Pages sets the chapter on
// pages, Library finds a book, and the rest are named for what they show.
// The same panel is the card and the full-screen reader, at two sizes.
Panel {
  id: root
  moduleName: "sero.bible"
  ipcTarget: "sero.bible"
  property bool alwaysLoad: false
  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  Theme {
    id: theme
    bar: root.bar
    serif: literata.status === FontLoader.Ready ? literata.name : theme.ui
    followTheme: root.store.followTheme === true
    // The script follows the translation that is on the page, not the one
    // still loading.
    language: Model.translationLanguage(root.translation ? root.translation.id : root.translationId)
  }

  // Highlights, notes and reading history are private: they live in a
  // directory only you can open (0700), files 0600. Older versions wrote them
  // straight into ~/.local/state/omarchy; storageSetup moves them across once.
  readonly property string legacyStateDir: Quickshell.env("HOME") + "/.local/state/omarchy"
  readonly property string stateDir: legacyStateDir + "/sero.bible"
  // The state files are read only after storageSetup has made the directory
  // private and moved any old files in, so nothing reads or writes too early.
  property bool storageReady: false
  readonly property string statePath: stateDir + "/bible.json"
  readonly property string activityPath: stateDir + "/bible-activity.json"
  // Today's verse lives in its own watched file, so a second bar (one per
  // monitor) shows the same one instead of drawing its own.
  readonly property string dailyPath: stateDir + "/bible-daily.json"
  // Verse cards are written here before they go to the clipboard.
  readonly property string shareDir: (Quickshell.env("XDG_CACHE_HOME") || Quickshell.env("HOME") + "/.cache") + "/omarchy-bible"

  // The reader's own pictures for the artwork card, scaled down and kept
  // beside the notes, as private as they are.
  readonly property string artDir: stateDir + "/art"

  // ---- Where the reader is, and what is remembered ----------------------
  property var store: defaultState()
  // The share card: which one, its shape, and the reader's pictures with how
  // each is placed. Kept apart from `store` so that dragging a picture does
  // not stir the page, and saved with it in bible.json.
  property var art: defaultArt()
  property bool stateLoaded: false
  // Nothing is written until the reader has been opened once: a bar that only
  // shows the mark leaves the files exactly as it found them. Files from
  // before the wider canon are read as they are and rewritten on that first
  // open.
  property bool used: false
  property bool dailyStale: false
  property var activity: defaultActivity()
  property bool activityLoaded: false
  property var statsView: ({})
  property string translationId: "kjv"
  property var translation: null
  property string loadingId: ""
  property bool loading: false
  property string loadError: ""
  property string book: "jhn"
  property int chapter: 3
  property int selectedVerse: 0
  // read · daily · library · search · stats · share · keys
  property string mode: "read"
  property bool menuOpen: false
  // The Aa popover: text size, colours, and reading layout.
  property bool typeOpen: false
  property bool editingNote: false
  property string notice: ""
  // The reader opens as a card or across the whole screen, whichever the
  // reader last chose; `f`, the header button and Esc trade one for the other.
  property bool fullscreen: false
  // Today's verse as written to dailyPath, the reading drawn from it, and
  // whether this instance still has to show it (the first open of a new day).
  property var daily: ({ date: "", book: "", chapter: 0, verse: 0, roll: 0 })
  property var reading: null
  property bool dailyPending: false
  // A place waiting for a translation that carries it to finish loading.
  property var pending: null
  // Places left by a jump, so Backspace can return to them.
  property var trail: []
  property var cache: ({})
  property var cacheOrder: []
  property var flow: null
  // The pages themselves, for a preview or a test to ask where they are.
  readonly property alias pageView: pages
  readonly property alias shareCard: shareView
  property var searchIndex: null
  property string searchIndexId: ""

  function defaultState() {
    return {
      version: 2,
      translation: "kjv",
      last: { book: "jhn", chapter: 3, verse: 0 },
      highlights: {},
      bookmarks: {},
      notes: {},
      redLetters: false,
      paragraphs: false,
      verseNumbers: true,
      headings: true,
      chapterHead: true,
      fontSize: 18,
      followTheme: false,
      tracking: true,
      fullscreen: false,
      recent: []
    };
  }

  function defaultArt() {
    return { card: "dark", shape: "portrait", current: "", items: [], style: {} };
  }

  // The saved share card, with anything that is not a picture of ours left out.
  function readArt(saved) {
    var next = defaultArt();
    if (!saved || typeof saved !== "object") return next;
    next.card = saved.card === "art" ? "art" : "dark";
    next.shape = Art.SHAPES[saved.shape] ? saved.shape : "portrait";
    var items = Array.isArray(saved.items) ? saved.items : [], name = /^[a-z0-9]+(\.thumb)?\.(jpg|jpeg|png|webp)$/;
    for (var i = 0; i < items.length && next.items.length < 60; i++) {
      var item = items[i];
      if (!item || !/^[a-z0-9]+$/.test(String(item.id)) || !name.test(String(item.file))) continue;
      next.items.push({ id: String(item.id), file: String(item.file), thumb: name.test(String(item.thumb)) ? String(item.thumb) : "",
        name: String(item.name || "").slice(0, 120), look: Art.look(item.look) });
    }
    next.current = String(saved.current || "");
    // The type and colours of the card last made, for the next picture.
    if (saved.style && typeof saved.style === "object") next.style = Art.styleOf(saved.style);
    return next;
  }

  function defaultActivity() {
    return { version: 2, days: {}, seen: [], books: [] };
  }

  readonly property bool trackingSetting: root.store.tracking !== false
  readonly property bool trackingForcedOff: Quickshell.env("DO_NOT_TRACK") === "1"
  readonly property bool trackingEnabled: !trackingForcedOff && trackingSetting
  readonly property bool readersMode: Model.isReadersMode(root.store)

  readonly property var htmlOptions: ({
    red: theme.hex(theme.wordsOfChrist),
    accent: theme.hex(theme.searchHit),
    redLetters: root.store.redLetters === true,
    plain: theme.plain
  })

  // The marks of the chapter on the page, by verse number.
  function chapterMarks(all) {
    var out = {}, prefix = root.book + ":" + root.chapter + ":";
    for (var key in all) {
      if (key.indexOf(prefix) === 0) out[parseInt(key.slice(prefix.length), 10)] = all[key];
    }
    return out;
  }
  readonly property var verseHighlights: chapterMarks(root.store.highlights)
  readonly property var verseBookmarks: chapterMarks(root.store.bookmarks)
  readonly property var verseNotes: chapterMarks(root.store.notes)

  readonly property var bookmarkList: {
    var all = root.store.bookmarks || {}, out = [];
    for (var key in all) {
      var parts = key.split(":");
      if (parts.length === 3 && Model.canonBook(parts[0]))
        out.push({ book: parts[0], chapter: parseInt(parts[1], 10), verse: parseInt(parts[2], 10), at: Number(all[key]) || 0 });
    }
    out.sort(function(a, b) { return b.at - a.at; });
    return out;
  }

  readonly property var seenChapters: {
    var out = {}, list = root.activity.seen || [];
    for (var i = 0; i < list.length; i++) out[list[i]] = true;
    return out;
  }

  readonly property string chapterTitle: Model.chapterLabel(root.translation, root.book, root.chapter)
  readonly property string selectedReference: Model.referenceLabel(root.translation, root.book, root.chapter, root.selectedVerse)
  readonly property var previousPlace: root.translation ? Model.nextChapter(root.translation, root.book, root.chapter, -1) : null
  readonly property var nextPlace: root.translation ? Model.nextChapter(root.translation, root.book, root.chapter, 1) : null
  readonly property bool singleChapter: Model.chapterCount(root.translation, root.book) < 2

  // ---- State file ------------------------------------------------------
  FileView {
    id: stateFile
    path: root.storageReady ? root.statePath : ""
    printErrors: false
    onLoaded: {
      if (root.stateLoaded || !root.storageReady) return;
      try {
        root.applyState(JSON.parse(text()));
      } catch (e) {
        root.stateLoaded = true;
        root.started();
      }
    }
    onLoadFailed: { if (root.storageReady && !root.stateLoaded) { root.stateLoaded = true; root.started(); } }
  }

  Timer {
    id: saveTimer
    interval: 350
    onTriggered: root.saveState()
  }

  function applyState(raw) {
    var saved = Model.migrateState(raw);
    var next = defaultState();
    if (saved && typeof saved === "object") {
      next.translation = Model.translationMeta(saved.translation) ? saved.translation : next.translation;
      var last = saved.last || {};
      if (Model.canonBook(String(last.book))) {
        next.last = { book: String(last.book), chapter: parseInt(last.chapter, 10) || 1, verse: parseInt(last.verse, 10) || 0 };
      }
      next.highlights = saved.highlights || {};
      next.bookmarks = saved.bookmarks || {};
      next.notes = saved.notes || {};
      next.redLetters = saved.redLetters === true;
      next.paragraphs = saved.paragraphs === true;
      next.verseNumbers = saved.verseNumbers !== false;
      next.headings = saved.headings !== false;
      next.chapterHead = saved.chapterHead !== false;
      next.fontSize = Model.clamp(parseInt(saved.fontSize, 10) || root.standardFont, root.smallestFont, root.largestFont);
      next.followTheme = saved.followTheme === true;
      next.tracking = saved.tracking !== false;
      next.fullscreen = saved.fullscreen === true;
      var recent = Array.isArray(saved.recent) ? saved.recent : [];
      for (var i = 0; i < recent.length && next.recent.length < 6; i++) {
        var place = recent[i];
        if (place && Model.canonBook(String(place.book)))
          next.recent.push({ book: String(place.book), chapter: parseInt(place.chapter, 10) || 1, verse: parseInt(place.verse, 10) || 0 });
      }
    }
    // A book only a wider canon prints needs a translation that carries it.
    if (!Model.translationCarries(next.translation, next.last.book))
      next.translation = Model.translationFor(next.translation, next.last.book);
    root.store = next;
    root.art = readArt(saved ? saved.art : null);
    root.translationId = next.translation;
    root.book = next.last.book;
    root.chapter = next.last.chapter;
    root.selectedVerse = next.last.verse;
    root.stateLoaded = true;
    root.started();
  }

  function started() {
    if (root.opened || root.alwaysLoad) root.ensureTranslation();
    if (root.opened) {
      root.used = true;
      root.fullscreen = root.store.fullscreen === true;
      root.recordChapter();
      root.checkDaily();
    }
  }

  function saveState() {
    if (!root.stateLoaded || !root.used) return;
    var saved = {
      version: 2,
      translation: root.translationId,
      last: { book: root.book, chapter: root.chapter, verse: root.selectedVerse },
      highlights: root.store.highlights,
      bookmarks: root.store.bookmarks,
      notes: root.store.notes,
      redLetters: root.store.redLetters === true,
      paragraphs: root.store.paragraphs === true,
      verseNumbers: root.store.verseNumbers !== false,
      headings: root.store.headings !== false,
      chapterHead: root.store.chapterHead !== false,
      fontSize: root.store.fontSize,
      followTheme: root.store.followTheme === true,
      tracking: root.store.tracking !== false,
      fullscreen: root.store.fullscreen === true,
      recent: root.store.recent || [],
      art: root.art
    };
    stateFile.setText(JSON.stringify(saved, null, 2) + "\n");
  }

  function saveSoon() { saveTimer.restart(); }

  function update(changes) {
    root.store = Object.assign({}, root.store, changes);
    root.saveSoon();
  }

  // ---- Private reading activity ---------------------------------------
  FileView {
    id: activityFile
    path: root.storageReady ? root.activityPath : ""
    printErrors: false
    onLoaded: {
      if (root.activityLoaded || !root.storageReady) return;
      try {
        root.applyActivity(JSON.parse(text()));
      } catch (e) {
        root.activityLoaded = true;
      }
    }
    onLoadFailed: if (root.storageReady) root.activityLoaded = true
  }

  Timer {
    id: activitySaveTimer
    interval: 350
    onTriggered: root.saveActivity()
  }

  function applyActivity(raw) {
    var saved = Model.migrateActivity(raw);
    var next = defaultActivity();
    if (saved && typeof saved === "object") {
      next.days = saved.days && typeof saved.days === "object" ? saved.days : {};
      next.seen = Array.isArray(saved.seen) ? saved.seen : [];
      next.books = Array.isArray(saved.books) ? saved.books : [];
    }
    root.activity = next;
    root.activityLoaded = true;
    if (root.opened) root.recordChapter();
  }

  function saveActivity() {
    if (!root.activityLoaded || !root.used) return;
    activityFile.setText(JSON.stringify(root.activity, null, 2) + "\n");
  }

  // One entry per local day, and one unique chapter per day. Chapter keys are
  // references only ("jhn:3"), never text. This stays on this machine.
  function recordChapter() {
    if (!root.activityLoaded || !root.stateLoaded || !root.trackingEnabled) return;
    var key = root.book + ":" + root.chapter;
    var dayKey = Model.dateKey(new Date());
    var days = Object.assign({}, root.activity.days || {});
    var day = Object.assign({ c: 0, k: [] }, days[dayKey] || {});
    day.k = (day.k || []).slice();
    if (day.k.indexOf(key) < 0) day.k.push(key);
    day.c = Math.max(day.c || 0, day.k.length);
    days[dayKey] = day;

    var seen = (root.activity.seen || []).slice();
    if (seen.indexOf(key) < 0) seen.push(key);
    var books = (root.activity.books || []).slice();
    if (books.indexOf(root.book) < 0) books.push(root.book);

    root.activity = Object.assign({}, root.activity, { version: 2, days: days, seen: seen, books: books });
    activitySaveTimer.restart();
    if (root.mode === "stats") root.refreshStats();
  }

  function refreshStats() {
    root.statsView = Model.activityView(root.activity, new Date());
  }

  function toggleTracking() {
    root.update({ tracking: !root.trackingSetting });
  }

  // ---- Translation data ------------------------------------------------
  function dataPath(id) {
    return decodeURIComponent(String(Qt.resolvedUrl("data/" + id + ".json")).replace(/^file:\/\//, ""));
  }

  function ensureTranslation() {
    if ((!root.opened && !root.alwaysLoad) || root.loadingId === root.translationId && root.loading) return;
    if (root.translation && root.translation.id === root.translationId) {
      root.rebuild();
      return;
    }
    if (root.cache[root.translationId]) {
      root.adopt(root.cache[root.translationId]);
      return;
    }
    root.loading = true;
    root.loadError = "";
    root.loadingId = root.translationId;
    bibleFile.path = root.dataPath(root.translationId);
  }

  function adopt(data) {
    if (!data || !data.chapters) return;
    root.cache[data.id] = data;
    var order = root.cacheOrder.filter(function(id) { return id !== data.id; });
    order.push(data.id);
    while (order.length > 2) {
      var drop = order.shift();
      if (drop !== root.translationId && root.cache[drop]) delete root.cache[drop];
    }
    root.cacheOrder = order;
    // A slow read can finish after the reader moved to another translation.
    // Keep it cached, but do not replace the text on screen.
    if (data.id !== root.translationId) return;
    root.translation = data;
    root.loading = false;
    root.loadingId = "";
    root.loadError = "";

    var wanted = root.pending;
    root.pending = null;
    if (wanted && Model.hasBook(data, wanted.book)) {
      root.place(wanted.book, wanted.chapter, wanted.verse, "");
    } else if (!Model.hasBook(data, root.book)) {
      // This translation does not print the book that was open.
      var first = Model.bookList(data)[0];
      root.say(Model.translationAbbrev(data.id) + " has no " + Model.bookName(null, root.book));
      root.place(first.id, first.first, 0, "");
    } else {
      var start = Model.firstChapter(data, root.book);
      root.chapter = Model.clamp(root.chapter, start, start + Model.chapterCount(data, root.book) - 1);
      root.rebuild();
    }
    if (root.mode === "daily") root.refreshReading();
    root.ensureDaily();
  }

  FileView {
    id: bibleFile
    printErrors: false
    onLoaded: {
      var parsed = null;
      try { parsed = JSON.parse(text()); } catch (e) { root.loadError = "The " + Model.translationAbbrev(root.translationId) + " data is unreadable."; }
      if (parsed) root.adopt(parsed);
      else { root.loading = false; root.loadingId = ""; }
    }
    onLoadFailed: {
      root.loading = false;
      root.loadingId = "";
      root.loadError = "Could not load " + Model.translationAbbrev(root.translationId) + ".";
    }
  }

  function rebuild() {
    if (!root.translation) { root.flow = null; return; }
    if (root.selectedVerse > 0 && !Model.verseData(root.translation, root.book, root.chapter, root.selectedVerse))
      root.selectedVerse = 0;
    root.flow = Model.chapterFlow(root.translation, root.book, root.chapter, root.htmlOptions);
  }

  function searchIndexFor(data) {
    if (root.searchIndexId !== data.id) {
      root.searchIndex = Model.buildSearchIndex(data);
      root.searchIndexId = data.id;
    }
    return root.searchIndex;
  }

  // ---- Moving through the book ---------------------------------------
  // Sets the place in the open translation. Everything that moves the
  // reader ends here.
  function place(bookId, chapterNumber, verseNumber, landing) {
    var first = Model.firstChapter(root.translation, bookId);
    var count = Math.max(1, Model.chapterCount(root.translation, bookId));
    var target = Model.clamp(chapterNumber, first, first + count - 1);
    // A verse of the chapter already open: turn to its page.
    var stays = pages.ready && root.book === bookId && root.chapter === target;
    root.book = bookId;
    root.chapter = target;
    root.selectedVerse = verseNumber || 0;
    root.editingNote = false;
    pages.landing = landing || "";
    if (stays && root.selectedVerse > 0) pages.showVerse(root.selectedVerse);
    root.noteRecent();
    root.recordChapter();
    root.rebuild();
    root.saveSoon();
  }

  // A jump: from the library, a search, a bookmark or the verse of the day.
  // A book the open translation does not print opens in the one that does.
  function goTo(bookId, chapterNumber, verseNumber) {
    if (!Model.canonBook(bookId)) return;
    root.remember();
    root.setMode("read");
    var via = root.translation && Model.hasBook(root.translation, bookId)
      ? root.translationId : Model.translationFor(root.translationId, bookId);
    if (via !== root.translationId) {
      root.pending = { book: bookId, chapter: chapterNumber, verse: verseNumber || 0 };
      root.say(Model.bookName(null, bookId) + " opens in " + Model.translationAbbrev(via));
      root.switchTranslation(via);
      return;
    }
    if (!root.translation) {
      root.pending = { book: bookId, chapter: chapterNumber, verse: verseNumber || 0 };
      root.ensureTranslation();
      return;
    }
    root.place(bookId, chapterNumber, verseNumber || 0, "");
  }

  function remember() {
    var here = { book: root.book, chapter: root.chapter, verse: root.selectedVerse, translation: root.translationId };
    var trail = root.trail.slice();
    var top = trail.length ? trail[trail.length - 1] : null;
    if (top && top.book === here.book && top.chapter === here.chapter) return;
    trail.push(here);
    if (trail.length > 24) trail.shift();
    root.trail = trail;
  }

  readonly property string backLabel: root.trail.length
    ? Model.canonReference(root.trail[root.trail.length - 1].book, root.trail[root.trail.length - 1].chapter, root.trail[root.trail.length - 1].verse)
    : ""

  function goBack() {
    if (!root.trail.length) return;
    var trail = root.trail.slice();
    var there = trail.pop();
    root.trail = trail;
    root.setMode("read");
    if (there.translation !== root.translationId && Model.translationMeta(there.translation)) {
      root.pending = { book: there.book, chapter: there.chapter, verse: there.verse };
      root.switchTranslation(there.translation);
    } else if (Model.hasBook(root.translation, there.book)) {
      root.place(there.book, there.chapter, there.verse, "");
    }
  }

  // The last place in each book that was opened, newest first.
  function noteRecent() {
    var here = { book: root.book, chapter: root.chapter, verse: root.selectedVerse };
    var recent = (root.store.recent || []).filter(function(item) { return item.book !== here.book; });
    recent.unshift(here);
    root.store.recent = recent.slice(0, 6);
  }

  function stepChapter(delta, landing) {
    if (!root.translation) return false;
    var next = Model.nextChapter(root.translation, root.book, root.chapter, delta);
    if (!next) {
      root.say(delta > 0 ? "The last page of " + Model.translationAbbrev(root.translationId) : "The first page of " + Model.translationAbbrev(root.translationId));
      return false;
    }
    root.place(next.book, next.chapter, 0, landing || "");
    return true;
  }

  function stepBook(delta) {
    if (!root.translation) return;
    var next = Model.nextBook(root.translation, root.book, delta);
    if (!next) return;
    root.place(next, Model.firstChapter(root.translation, next), 0, "");
  }

  // A page, and past the last page the next chapter; backwards, the last
  // page of the chapter before.
  function turnPage(direction) {
    if (!pages.ready) return;
    if (pages.turn(direction)) return;
    root.stepChapter(direction, direction < 0 ? "last" : "");
  }

  function moveSelection(delta) {
    var numbers = pages.verseNumbers;
    if (!pages.ready || !numbers.length) return;
    var at = numbers.indexOf(root.selectedVerse);
    if (at < 0 || !pages.verseShowing(root.selectedVerse) && root.selectedVerse === 0) {
      var start = delta > 0 ? pages.firstVerseShowing() : pages.lastVerseShowing();
      if (start > 0) root.selectVerse(start);
      return;
    }
    var next = at + (delta > 0 ? 1 : -1);
    if (next < 0 || next >= numbers.length) {
      // Past either end of the chapter: on into the next one.
      var beyond = Model.nextChapter(root.translation, root.book, root.chapter, delta);
      if (!beyond) return;
      var verses = Model.chapterVerses(root.translation, beyond.book, beyond.chapter);
      if (!verses.length) return;
      root.place(beyond.book, beyond.chapter, delta > 0 ? verses[0][0] : verses[verses.length - 1][0], "");
      return;
    }
    root.selectVerse(numbers[next]);
  }

  function selectVerse(number) {
    root.selectedVerse = number;
    root.store.last = { book: root.book, chapter: root.chapter, verse: number };
    pages.showVerse(number);
    root.saveSoon();
  }

  function switchTranslation(id) {
    if (root.translationId === id) return;
    root.translationId = id;
    root.store.translation = id;
    root.saveSoon();
    root.ensureTranslation();
  }

  // `t` walks the translations in the language being read that print this
  // book, so the place is kept and the language is not left by accident; `L`
  // and the menu change the language.
  function cycleTranslation(delta) {
    var language = Model.translationLanguage(root.translationId);
    var next = root.translationId;
    for (var n = 0; n < Model.TRANSLATIONS.length; n++) {
      next = Model.nextTranslationFor(next, root.book, delta);
      if (next === root.translationId || Model.translationLanguage(next) === language) break;
    }
    if (Model.translationLanguage(next) !== language) next = root.translationId;
    if (next === root.translationId) {
      var meta = Model.languageMeta(language);
      root.say(Model.translationsIn(language).length < 2
        ? "One translation in " + (meta ? meta.name : language) + " · L for other languages"
        : "Only " + Model.translationAbbrev(root.translationId) + " carries " + Model.bookName(root.translation, root.book));
      return;
    }
    root.switchTranslation(next);
    root.say(Model.translationName(next));
  }

  function pickTranslation(id) {
    root.menuOpen = false;
    root.focusKeys();
    if (id === root.translationId) return;
    root.switchTranslation(id);
    root.say(Model.translationName(id));
  }

  function selectedKey() {
    return root.selectedVerse > 0 ? Model.verseKey(root.book, root.chapter, root.selectedVerse) : "";
  }

  function selectedVerseData() {
    return root.selectedVerse > 0 ? Model.verseData(root.translation, root.book, root.chapter, root.selectedVerse) : null;
  }

  // ---- Study: highlights, bookmarks, notes, copy -----------------------
  function setHighlight(color) {
    var key = root.selectedKey();
    if (!key) { root.say("Select a verse first: j or a click"); return; }
    var highlights = Object.assign({}, root.store.highlights);
    if (color === 0 || highlights[key] === color) delete highlights[key];
    else highlights[key] = color;
    root.update({ highlights: highlights });
  }

  function toggleBookmark() {
    var key = root.selectedKey();
    if (!key) { root.say("Select a verse first: j or a click"); return; }
    var bookmarks = Object.assign({}, root.store.bookmarks);
    if (bookmarks[key]) delete bookmarks[key];
    else bookmarks[key] = Date.now();
    root.update({ bookmarks: bookmarks });
    root.say(bookmarks[key] ? "Bookmarked " + root.selectedReference : "Bookmark removed");
  }

  function startNote() {
    if (!root.selectedVerse) { root.say("Select a verse first: j or a click"); return; }
    root.editingNote = true;
    Qt.callLater(function() {
      noteField.text = root.store.notes[root.selectedKey()] || "";
      noteField.forceActiveFocus();
      noteField.selectAll();
    });
  }

  function cancelNote() {
    root.editingNote = false;
    root.focusKeys();
  }

  function commitNote() {
    var key = root.selectedKey();
    if (!key) return;
    var notes = Object.assign({}, root.store.notes);
    if (noteField.text.trim() === "") delete notes[key];
    else notes[key] = noteField.text.trim();
    root.update({ notes: notes });
    root.editingNote = false;
    root.say(notes[key] ? "Note saved" : "Note removed");
    root.focusKeys();
  }

  function copyVerse() {
    var verse = root.selectedVerseData();
    if (!verse) { root.say("Select a verse first: j or a click"); return; }
    var reference = Model.referenceLabel(root.translation, root.book, root.chapter, root.selectedVerse, verse[1]);
    copyProc.command = ["wl-copy", Model.plainText(verse) + " (" + reference + ")"];
    copyProc.running = true;
    root.say("Copied " + reference);
  }

  function copyReference() {
    copyProc.command = ["wl-copy", root.selectedVerse > 0 ? root.selectedReference : root.chapterTitle];
    copyProc.running = true;
  }

  function toggleRedLetters() {
    root.update({ redLetters: root.store.redLetters !== true });
    root.rebuild();
    root.say(root.store.redLetters ? "Words of Christ in red" : "Words of Christ in black");
  }

  // ---- Text size, colours and reading layout ---------------------------
  // The size is in pixels of Literata, a step at a time: + and −, Ctrl with
  // them or with the wheel, a pinch, and the Aa in the header all end here.
  // The page is set again at the new size and stays on its verse (Pages).
  readonly property int smallestFont: 14
  readonly property int largestFont: 30
  readonly property int standardFont: 18
  readonly property int fontSize: root.store.fontSize || root.standardFont

  function setFont(size) {
    var next = Model.clamp(Math.round(size), root.smallestFont, root.largestFont);
    if (next === root.fontSize) {
      if (size > root.largestFont) root.say(next + " px · the largest");
      else if (size < root.smallestFont) root.say(next + " px · the smallest");
      return;
    }
    root.update({ fontSize: next });
    root.say(next + " px");
  }

  function adjustFont(delta) { root.setFont(root.fontSize + delta); }

  function resetFont() {
    if (root.fontSize === root.standardFont) root.say(root.standardFont + " px");
    else root.setFont(root.standardFont);
  }

  // The Bible's own colours, or the Omarchy theme's as they are.
  function setFollowTheme(follow) {
    if ((root.store.followTheme === true) === follow) return;
    root.update({ followTheme: follow });
    root.say(follow ? "The colours of the Omarchy theme" : "The Bible's own colours");
  }

  function toggleReadersMode() {
    if (root.readersMode) {
      root.update({ paragraphs: false, verseNumbers: true, headings: true, chapterHead: true });
      root.say("Standard layout");
    } else {
      root.update({ paragraphs: true, verseNumbers: false, headings: false, chapterHead: false });
      root.say("Reader's mode");
    }
  }

  function toggleDisplaySetting(key) {
    if (key === "redLetters") { root.toggleRedLetters(); return; }
    if (key === "paragraphs") {
      var nextP = root.store.paragraphs !== true;
      root.update({ paragraphs: nextP });
      root.say(nextP ? "Paragraphs" : "Verse by verse");
    } else if (key === "verseNumbers") {
      var nextV = root.store.verseNumbers === false;
      root.update({ verseNumbers: nextV });
      root.say(nextV ? "Verse numbers shown" : "Verse numbers hidden");
    } else if (key === "headings") {
      var nextH = root.store.headings === false;
      root.update({ headings: nextH });
      root.say(nextH ? "Section headings shown" : "Section headings hidden");
    } else if (key === "chapterHead") {
      var nextC = root.store.chapterHead === false;
      root.update({ chapterHead: nextC });
      root.say(nextC ? "Chapter heading shown" : "Chapter heading hidden");
    }
  }

  function toggleType() {
    var next = !root.typeOpen;
    root.menuOpen = false;
    if (next) typeMenu.show();
    root.typeOpen = next;
    root.focusKeys();
  }

  // ---- Fullscreen ------------------------------------------------------
  // The card and the full-screen reader are the same panel at two sizes, so
  // everything here (place, page, selection, marks) survives the move.
  function toggleFullscreen(force) {
    var next = force === undefined ? !root.fullscreen : force === true;
    if (next === root.fullscreen) return;
    root.fullscreen = next;
    root.update({ fullscreen: next });
    root.focusKeys();
  }

  // Out of the way at once, from any view. The bar mark brings the reader
  // back as it was left; `asCard` also drops full screen, so it comes back as
  // the card.
  function hide(asCard) {
    if (asCard === true && root.fullscreen) {
      root.fullscreen = false;
      root.update({ fullscreen: false });
    }
    root.close();
  }

  // ---- Share -----------------------------------------------------------
  // A verse as an image card or a line of text. Everything is local: the card
  // is drawn by the panel, saved under the cache dir and handed to the
  // clipboard, so sharing never touches the network.
  readonly property var shared: {
    var row = root.selectedVerseData();
    return {
      reference: Model.referenceLabel(root.translation, root.book, root.chapter, root.selectedVerse || 0, row ? row[1] : 0),
      body: row ? Model.plainText(row) : "",
      translation: Model.translationAbbrev(root.translationId)
    };
  }

  function openShare() {
    if (!root.selectedVerse) {
      var first = pages.firstVerseShowing();
      if (first > 0) root.selectVerse(first);
    }
    if (!root.selectedVerse) return;
    if (root.picturesDir === "" && !picturesProbe.running) picturesProbe.running = true;
    root.setMode("share");
  }

  function copyShareText() {
    var shared = root.shared;
    if (!shared.body) return;
    copyProc.command = ["wl-copy", shared.body + " (" + shared.reference + ", " + shared.translation + ")"];
    copyProc.running = true;
    root.say("Verse copied");
  }

  function copyShareImage() {
    var shared = root.shared;
    if (!shared.body || !shareView.takeable) return;
    var slug = shared.reference.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    var path = root.shareDir + "/" + (slug === "" ? "verse" : slug) + ".png";
    shareView.saveTo(path, function(saved) {
      if (!saved) {
        root.say("Could not draw the card");
        return;
      }
      imageCopy.command = ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", path];
      imageCopy.running = true;
    });
  }

  // The card as a PNG in the reader's Pictures folder, named for the verse
  // and the minute, so one never lands on another.
  property string picturesDir: ""
  function saveShareImage() {
    if (!root.shared.body || !shareView.takeable || picturesMake.running) return;
    var dir = root.picturesDir !== "" ? root.picturesDir : Quickshell.env("HOME") + "/Pictures";
    var name = "bible-" + root.book + "-" + root.chapter + "-" + root.selectedVerse + "-" + root.translationId.replace(/[^a-z0-9]+/g, "")
      + "-" + Qt.formatDateTime(new Date(), "yyyyMMdd-HHmmss") + ".png";
    picturesMake.target = dir + "/" + name;
    picturesMake.command = ["mkdir", "-p", "--", dir];
    picturesMake.running = true;
  }

  // ---- The reader's pictures ---------------------------------------------
  // A picture chosen for the artwork card is copied into artDir, scaled to
  // 2400 px on its long edge with a smaller copy beside it, and listed in
  // `art`. The original is never touched, and nothing leaves this machine.
  property var artQueue: []
  property var artAdding: null
  // Two ways to a picture. `p` asks Omarchy's own image picker, which draws
  // over this panel and offers the pictures the reader most likely means: the
  // newest in Pictures (and the folders in it) and Downloads. `o` asks the
  // desktop's file chooser, for a file anywhere. A preview or a test can name
  // other commands for either.
  property var pickerCommand: ["bash", "-c", artPicker.script, "bible-pictures", root.shareDir + "/pictures"]
  property var chooserCommand: ["omarchy-file-select", "--title", "Choose a picture", "--extensions", "png jpg jpeg webp"]
  // The file chooser is a window like any other, and this panel is drawn over
  // every window. So while the chooser is up the panel steps away, still open
  // (the place, the verse, the share view and the card are all as they were),
  // and comes back when the chooser goes, whatever came of it.
  property bool away: false
  readonly property bool choosing: artPicker.running || artChooser.running

  function setArt(changes) {
    root.art = Object.assign({}, root.art, changes);
    root.saveSoon();
  }

  function choosePicture() {
    if (root.choosing) return;
    artPicker.command = root.pickerCommand;
    artPicker.running = true;
  }

  function browsePictures() {
    if (root.choosing) return;
    root.away = true;
    artChooser.command = root.chooserCommand;
    artChooser.running = true;
  }

  function addPictures(text) {
    var lines = String(text || "").split("\n");
    for (var i = 0; i < lines.length; i++) if (lines[i].trim() !== "") root.addPicture(lines[i]);
  }

  function addPicture(path) {
    path = String(path || "").trim();
    var type = /\.(png|jpe?g|webp)$/i.exec(path);
    if (path.charAt(0) !== "/" || !type) { root.say("That is not a picture the card can use"); return; }
    root.artQueue = root.artQueue.concat([{ path: path, type: type[1].toLowerCase() }]);
    root.nextPicture();
  }

  function nextPicture() {
    if (root.artAdding || !root.artQueue.length || !root.storageReady) return;
    var next = root.artQueue[0];
    root.artQueue = root.artQueue.slice(1);
    var id = Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36);
    root.artAdding = { id: id, type: next.type, name: next.path.replace(/^.*\//, "").slice(0, 120) };
    artImport.command = ["sh", "-c", artImport.script, "sh", next.path, root.artDir, id, next.type];
    artImport.running = true;
  }

  function pictureAdded(code) {
    var adding = root.artAdding;
    root.artAdding = null;
    if (adding && (code === 0 || code === 10)) {
      var item = { id: adding.id, file: adding.id + "." + (code === 0 ? "jpg" : adding.type), thumb: code === 0 ? adding.id + ".thumb.jpg" : "",
        name: adding.name, look: Art.look(root.art.style) };
      root.setArt({ card: "art", current: item.id, items: [item].concat(root.art.items) });
    } else {
      root.say("That picture could not be read");
    }
    root.nextPicture();
  }

  function removePicture(id) {
    var kept = [], gone = null;
    for (var i = 0; i < root.art.items.length; i++) {
      if (root.art.items[i].id === id) gone = root.art.items[i];
      else kept.push(root.art.items[i]);
    }
    if (!gone) return;
    root.setArt({ items: kept, current: root.art.current === id ? (kept.length ? kept[0].id : "") : root.art.current });
    var files = [root.artDir + "/" + gone.file];
    if (gone.thumb) files.push(root.artDir + "/" + gone.thumb);
    artRemove.command = ["rm", "-f", "--"].concat(files);
    artRemove.running = true;
  }

  function setPictureLook(id, look) {
    var items = root.art.items.map(function(item) { return item.id === id ? Object.assign({}, item, { look: Art.look(look) }) : item; });
    // The style of the card last made is what the next picture begins with.
    root.setArt({ items: items, style: Art.styleOf(look) });
  }

  // ---- Verse of the day ------------------------------------------------
  // One verse a day. The first time the reader opens on a new local date it
  // is shown as a page of its own, over the reader's place and not instead of
  // it. The date and the verse are kept in dailyPath so every bar instance
  // agrees, "Another verse" included; later that day the header's star brings
  // it back. Splash.qml is how it looks.
  FileView {
    id: dailyFile
    path: root.storageReady ? root.dailyPath : ""
    watchChanges: true
    printErrors: false
    onLoaded: if (root.storageReady) root.applyDailyFile()
    onFileChanged: reload()
  }

  function applyDailyFile() {
    var raw = null;
    try { raw = JSON.parse(dailyFile.text()); } catch (e) { raw = null; }
    var next = Model.migrateDaily(raw);
    next.roll = raw && typeof raw === "object" ? (parseInt(raw.roll, 10) || 0) : 0;
    if (!Model.canonBook(next.book)) next = { date: "", book: "", chapter: 0, verse: 0, roll: 0 };
    root.daily = next;
    // A file that numbered its book is rewritten with the book's id.
    if (raw && typeof raw === "object" && typeof raw.book === "number" && next.book) {
      if (root.used) root.writeDaily(next);
      else root.dailyStale = true;
    }
    if (root.mode === "daily") root.refreshReading();
    if (root.opened) root.ensureDaily();
  }

  function writeDaily(next) {
    root.daily = next;
    root.dailyStale = false;
    dailyFile.setText(JSON.stringify({ date: next.date, book: next.book, chapter: next.chapter, verse: next.verse, roll: next.roll || 0 }, null, 2) + "\n");
  }

  function checkDaily() {
    if (!root.stateLoaded || root.daily.date === Model.dateKey(new Date())) return;
    root.dailyPending = true;
    root.ensureDaily();
  }

  function ensureDaily() {
    if (!root.dailyPending) return;
    if (!root.stateLoaded || !root.translation) {
      root.ensureTranslation();
      return;
    }
    var today = Model.dateKey(new Date());
    root.dailyPending = false;
    if (root.daily.date !== today) {
      var pick = Model.dailyReference(root.translation, new Date());
      if (!pick) return;
      root.writeDaily({ date: today, book: pick.book, chapter: pick.chapter, verse: pick.verse, roll: 0 });
    }
    root.showDaily();
  }

  // The saved verse in the open translation; where that translation does not
  // print the book, the verse the date gives it instead.
  function refreshReading() {
    if (!root.translation) { root.reading = null; return; }
    var today = Model.dateKey(new Date());
    var reading = root.daily.date === today ? Model.readingAt(root.translation, root.daily, today) : null;
    root.reading = reading || Model.dailyReading(root.translation, new Date());
  }

  function showDaily() {
    if (!root.translation) return;
    root.refreshReading();
    if (!root.reading) return;
    splash.reset(root.daily.date);
    root.setMode("daily");
  }

  function anotherDaily() {
    if (!root.translation) return;
    var today = Model.dateKey(new Date());
    var roll = root.daily.date === today ? (root.daily.roll || 0) : 0;
    var next = Model.anotherReference(root.translation, today, roll, root.reading || root.daily);
    if (!next) return;
    root.writeDaily({ date: today, book: next.book, chapter: next.chapter, verse: next.verse, roll: next.roll });
    root.refreshReading();
  }

  function readDaily() {
    var reading = root.reading;
    if (!reading) return;
    root.goTo(reading.book, reading.chapter, reading.verse);
  }

  // The day the verse belongs to, which is today whenever it is on show.
  readonly property string todayLabel: {
    var parts = String(root.daily.date || "").split("-");
    var day = parts.length === 3 ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) : new Date();
    if (isNaN(day.getTime())) day = new Date();
    return day.toLocaleDateString(Qt.locale(Commons.I18n.formatLocale), "dddd, d MMMM");
  }

  // ---- Modes -----------------------------------------------------------
  function focusKeys() {
    Qt.callLater(function() { catcher.forceActiveFocus(); });
  }

  function setMode(next) {
    root.menuOpen = false;
    root.typeOpen = false;
    root.editingNote = false;
    root.mode = next;
    if (next !== "library" && next !== "search") root.focusKeys();
  }

  function toggleMode(next) {
    if (root.mode === next) { root.setMode("read"); return; }
    if (next === "stats") root.refreshStats();
    root.setMode(next);
  }

  function openLibrary(jump) {
    root.setMode("library");
    libraryView.show(jump === true);
  }

  function openSearch() {
    root.setMode("search");
    Qt.callLater(searchView.show);
  }

  // The translations of the language being read, or with `languages` the
  // list of languages itself.
  function openMenu(languages) {
    translationMenu.show(languages === true);
    root.typeOpen = false;
    root.menuOpen = true;
    root.focusKeys();
  }

  function say(text) {
    root.notice = text;
    noticeTimer.restart();
  }

  function back() {
    if (root.editingNote) { root.cancelNote(); return; }
    if (root.menuOpen) { root.menuOpen = false; return; }
    if (root.typeOpen) { root.typeOpen = false; return; }
    if (root.mode === "library") { libraryView.back(); return; }
    if (root.mode !== "read") { root.setMode("read"); return; }
    if (root.fullscreen) { root.toggleFullscreen(false); return; }
    root.close();
  }

  function handleMove(dx, dy) {
    if (root.menuOpen) {
      if (dy) translationMenu.move(dy);
      else translationMenu.side(dx);
      return;
    }
    if (root.typeOpen) {
      // Up and down walk the reading toggles; sideways sizes the text.
      if (dy) typeMenu.move(dy);
      else if (dx) root.adjustFont(dx);
      return;
    }
    if (root.mode === "read") {
      if (dy) root.moveSelection(dy);
      if (dx) root.turnPage(dx);
    } else if (root.mode === "daily") {
      // Sideways changes the simulation; up and down walk the actions.
      if (dx) splash.choose(dx);
      else splash.move(dy);
    }
    else if (root.mode === "library") libraryView.move(dx, dy);
    else if (root.mode === "search") searchView.move(dy);
    else if (root.mode === "stats") activityView.scroll(dy);
    // The card editor walks its controls with these, and keeps what they
    // did before until one is walked to (ShareView.move).
    else if (root.mode === "share") shareView.move(dx, dy);
  }

  function handleReturn() {
    if (root.menuOpen) translationMenu.activate();
    else if (root.typeOpen) { if (!typeMenu.activate()) root.typeOpen = false; }
    else if (root.mode === "read") { if (root.selectedVerse > 0) root.copyVerse(); }
    else if (root.mode === "daily") splash.activate();
    else if (root.mode === "library") libraryView.activate();
    else if (root.mode === "search") searchView.open(searchView.cursor);
    else if (root.mode === "share") root.copyShareImage();
  }

  function handleSpace(modifiers) {
    if (root.menuOpen) translationMenu.activate();
    else if (root.typeOpen) { if (!typeMenu.activate()) root.typeOpen = false; }
    else if (root.mode === "read") root.turnPage(modifiers & Qt.ShiftModifier ? -1 : 1);
    else if (root.mode === "daily") splash.activate();
    else if (root.mode === "library") libraryView.activate();
    else if (root.mode === "share") shareView.activate();
  }

  function handleText(text, modifiers) {
    // Ctrl with a key is a chord of its own (handleKey), never the bare key:
    // Ctrl+0 resets the text size and must not clear a highlight.
    if (modifiers & (Qt.ControlModifier | Qt.AltModifier | Qt.MetaModifier)) return;
    var key = text.toLowerCase();
    if (root.menuOpen) {
      if (key === "t") translationMenu.move(text === "T" ? -1 : 1);
      else if (text === "L") translationMenu.side(-1);
      return;
    }
    if (root.typeOpen) {
      if (text === "+" || text === "=") root.adjustFont(1);
      else if (text === "-" || text === "_") root.adjustFont(-1);
      else if (text === "0") root.resetFont();
      else if (key === "o") root.setFollowTheme(root.store.followTheme !== true);
      else if (key === "m") root.toggleReadersMode();
      else if (key === "p") root.toggleDisplaySetting("paragraphs");
      else if (key === "v") root.toggleDisplaySetting("verseNumbers");
      else if (key === "r") root.toggleRedLetters();
      else if (key === "a" || text === ",") root.typeOpen = false;
      return;
    }
    if (root.mode === "library") { libraryView.typed(text); return; }
    if (root.mode === "daily") {
      if (key === "a") root.anotherDaily();
      else if (key === "c") root.readDaily();
      else if (key === "d") root.setMode("read");
      else if (text >= "1" && text <= "9") splash.pick(parseInt(text, 10) - 1);
      else if (key === "f") root.toggleFullscreen();
      return;
    }
    if (root.mode === "share") {
      if (key === "t") root.copyShareText();
      else if (key === "s") root.saveShareImage();
      else if (key === "a") shareView.toggleCard();
      else if (key === "p") root.choosePicture();
      else if (key === "o") root.browsePictures();
      else if (key === "z") shareView.cycleShape();
      else if (key === "w") shareView.cyclePlace(1);
      else if (key === "u") { if (text === "U") shareView.redo(); else shareView.undo(); }
      else if (text >= "1" && text <= "4") shareView.pickTab(parseInt(text, 10) - 1);
      else if (text === "0") shareView.restore();
      else if (text === "+" || text === "=") shareView.plus(1);
      else if (text === "-" || text === "_") shareView.plus(-1);
      else if (key === "i") root.setMode("read");
      else if (key === "f") root.toggleFullscreen();
      return;
    }
    if (root.mode === "stats" || root.mode === "keys") {
      if (key === "s" || key === "?") root.toggleMode(key === "s" ? "stats" : "keys");
      else if (key === "f") root.toggleFullscreen();
      return;
    }
    if (root.mode !== "read") return;
    if (key === "g") root.openLibrary(true);
    else if (key === "c") root.openLibrary(false);
    else if (key === "s") root.toggleMode("stats");
    else if (text === "/") root.openSearch();
    else if (text === "?") root.toggleMode("keys");
    else if (key === "d") root.showDaily();
    else if (text === "t") root.cycleTranslation(1);
    else if (text === "T") root.openMenu();
    else if (text === "L") root.openMenu(true);
    else if (key === "b") root.toggleBookmark();
    else if (key === "n") root.startNote();
    else if (key === "y") root.copyVerse();
    else if (key === "r") root.toggleRedLetters();
    else if (key === "m") root.toggleReadersMode();
    else if (key === "p") root.toggleDisplaySetting("paragraphs");
    else if (key === "v") root.toggleDisplaySetting("verseNumbers");
    else if (key === "f") root.toggleFullscreen();
    else if (key === "i") root.openShare();
    else if (key === "a" || text === ",") root.toggleType();
    else if (key === "o") root.setFollowTheme(root.store.followTheme !== true);
    else if (text === "+" || text === "=") root.adjustFont(1);
    else if (text === "-" || text === "_") root.adjustFont(-1);
    else if (text === "[") root.stepChapter(-1);
    else if (text === "]") root.stepChapter(1);
    else if (text === "{") root.stepBook(-1);
    else if (text === "}") root.stepBook(1);
    else if (text >= "1" && text <= "6") root.setHighlight(parseInt(text, 10));
    else if (text === "0") root.setHighlight(0);
    else if (text === "\b" || text === "\u007f") root.goBack();
  }

  // Keys the catcher has no name for.
  function handleKey(event) {
    // Undo and redo in the card editor.
    if (root.mode === "share" && (event.modifiers & Qt.ControlModifier) && !(event.modifiers & (Qt.AltModifier | Qt.MetaModifier))) {
      if (event.key === Qt.Key_Z) { if (event.modifiers & Qt.ShiftModifier) shareView.redo(); else shareView.undo(); event.accepted = true; }
      else if (event.key === Qt.Key_Y) { shareView.redo(); event.accepted = true; }
      return;
    }
    if (root.mode !== "read") return;
    // Ctrl with + (or the = it shares a key with), − and 0: the text a step
    // larger, a step smaller, and back to the size it came at.
    if ((event.modifiers & Qt.ControlModifier) && !(event.modifiers & (Qt.AltModifier | Qt.MetaModifier))) {
      if (event.key === Qt.Key_Plus || event.key === Qt.Key_Equal) { root.adjustFont(1); event.accepted = true; }
      else if (event.key === Qt.Key_Minus || event.key === Qt.Key_Underscore) { root.adjustFont(-1); event.accepted = true; }
      else if (event.key === Qt.Key_0 || event.key === Qt.Key_ParenRight) { root.resetFont(); event.accepted = true; }
      return;
    }
    if (root.menuOpen || root.typeOpen) return;
    if (event.key === Qt.Key_PageDown) { root.turnPage(1); event.accepted = true; }
    else if (event.key === Qt.Key_PageUp) { root.turnPage(-1); event.accepted = true; }
    else if (event.key === Qt.Key_Home) { pages.showPage(0); event.accepted = true; }
    else if (event.key === Qt.Key_End) { pages.showPage(pages.pageCount - 1); event.accepted = true; }
  }

  // ---- Bar lifecycle ---------------------------------------------------
  onOpenedChanged: {
    if (root.opened) {
      root.used = true;
      if (root.dailyStale && root.daily.book) root.writeDaily(root.daily);
      root.fullscreen = root.store.fullscreen === true;
      root.ensureTranslation();
      root.recordChapter();
      root.checkDaily();
      root.focusKeys();
    } else {
      // Closed while a chooser was up: it is let go, and the panel is not
      // left waiting on it.
      artPicker.running = false;
      artChooser.running = false;
      root.away = false;
      root.editingNote = false;
      root.menuOpen = false;
      root.typeOpen = false;
      root.mode = "read";
      root.notice = "";
      root.saveState();
      root.saveActivity();
    }
  }

  onBookChanged: saveSoon()
  onChapterChanged: saveSoon()
  onSelectedVerseChanged: saveSoon()

  Component.onCompleted: {
    storageSetup.running = true;
  }

  // Make the state and share directories private (0700) with umask 077, move
  // the files an older version left in ~/.local/state/omarchy, and tighten
  // every file to 0600. Any failure stops here: the old files stay where they
  // were, and nothing is read or written until a later start succeeds. A move
  // that fails because another bar's instance already made it is fine.
  Process {
    id: storageSetup
    command: ["sh", "-c",
      'umask 077; old="$1"; new="$2"; share="$3"; ' +
      'mkdir -p "$new" "$share" || exit 1; ' +
      'chmod 700 "$new" "$share" || exit 1; ' +
      'for f in bible.json bible-activity.json bible-daily.json; do ' +
      '  if [ -f "$old/$f" ] && [ ! -e "$new/$f" ]; then ' +
      '    mv "$old/$f" "$new/$f" || [ -e "$new/$f" ] || exit 1; ' +
      '  fi; ' +
      '  if [ -f "$new/$f" ]; then chmod 600 "$new/$f" || exit 1; fi; ' +
      'done; ' +
      'find "$share" -maxdepth 1 -type f -exec chmod 600 {} + || exit 1',
      "sh", root.legacyStateDir, root.stateDir, root.shareDir]
    onExited: function(code) {
      if (code === 0) root.storageReady = true;
      else root.say("Bible: could not make its storage private; notes are not loaded");
    }
  }

  Timer { id: noticeTimer; interval: 2200; onTriggered: root.notice = "" }

  Process { id: copyProc }

  Process {
    id: imageCopy
    onExited: function(code) { root.say(code === 0 ? "Verse card copied" : "wl-copy could not take the image") }
  }

  Process {
    id: picturesMake
    property string target: ""
    onExited: function(code) {
      if (code !== 0) { root.say("Could not open the Pictures folder"); return; }
      var target = picturesMake.target;
      shareView.saveTo(target, function(saved) {
        root.say(saved ? "Saved to " + target.replace(Quickshell.env("HOME"), "~") : "Could not save the card");
      });
    }
  }

  // Where the desktop keeps pictures; ~/Pictures when it does not say.
  Process {
    id: picturesProbe
    command: ["xdg-user-dir", "PICTURES"]
    stdout: StdioCollector {
      onStreamFinished: {
        var dir = String(text || "").trim();
        if (dir.charAt(0) === "/" && dir.replace(/\/+$/, "") !== Quickshell.env("HOME")) root.picturesDir = dir.replace(/\/+$/, "");
      }
    }
  }

  // Omarchy's image picker over the reader's newest pictures. The picker
  // takes folders and shows everything in them, films too, and it can only be
  // handed so many; so the newest two hundred pictures the card can use are
  // linked into a folder of their own first, and the pick is followed back to
  // the file itself. $1 is that folder. It prints the picture chosen, or
  // nothing when the picker was dismissed; any other exit is a picker that
  // could not be shown (none on this desktop, or no pictures to offer), and
  // the file chooser is asked instead.
  Process {
    id: artPicker
    readonly property string script:
      'command -v omarchy-menu-images >/dev/null 2>&1 || exit 4; ' +
      'stage="$1"; pictures=$(xdg-user-dir PICTURES 2>/dev/null); downloads=$(xdg-user-dir DOWNLOAD 2>/dev/null); ' +
      '[ -d "$pictures" ] && [ "$pictures" != "$HOME" ] || pictures="$HOME/Pictures"; ' +
      '[ -d "$downloads" ] && [ "$downloads" != "$HOME" ] || downloads="$HOME/Downloads"; ' +
      'umask 077; mkdir -p -- "$stage" || exit 4; find "$stage" -mindepth 1 -maxdepth 1 -type l -delete; ' +
      'declare -A seen; files=(); size=0; ' +
      'while IFS= read -r -d "" entry; do ' +
      '  file=${entry#*/}; name=${file##*/}; ' +
      '  [[ -z ${seen["$name"]:-} ]] || continue; ' +
      '  size=$(( size + 2 * (${#stage} + ${#name}) + 4 )); (( size > 80000 || ${#files[@]} >= 200 )) && break; ' +
      '  seen["$name"]=1; files+=("$file"); ' +
      'done < <({ [ -d "$pictures" ] && find -L "$pictures" -maxdepth 2 -type f \\( -iname "*.png" -o -iname "*.jpg" -o -iname "*.jpeg" -o -iname "*.webp" \\) -printf "%T@/%p\\0" 2>/dev/null; ' +
      '  [ -d "$downloads" ] && find -L "$downloads" -maxdepth 1 -type f \\( -iname "*.png" -o -iname "*.jpg" -o -iname "*.jpeg" -o -iname "*.webp" \\) -printf "%T@/%p\\0" 2>/dev/null; } | sort -z -t / -k 1,1 -r -n); ' +
      'count=${#files[@]}; (( count > 0 )) || exit 3; ln -s -t "$stage" -- "${files[@]}" || exit 4; newest="$stage/${files[0]##*/}"; ' +
      'picked=$(omarchy-menu-images --filterable --show-labels --lazy-thumbnails --selected "$newest" "$stage") || exit 4; ' +
      '[[ -n $picked ]] || exit 0; readlink -f -- "$picked"'
    stdout: StdioCollector { onStreamFinished: root.addPictures(text) }
    onExited: function(code) { if (code !== 0 && root.opened && root.mode === "share") Qt.callLater(root.browsePictures) }
  }

  // The desktop's file chooser. Exit 1 is one closed with nothing picked; 2 is
  // one that never ran.
  Process {
    id: artChooser
    stdout: StdioCollector { onStreamFinished: root.addPictures(text) }
    onExited: function(code) { if (code !== 0 && code !== 1 && root.opened) root.say("The file chooser could not be opened") }
    onRunningChanged: if (!running) root.away = false
  }

  // One picture into artDir: private (0700, files 0600), scaled down (2400 px
  // on its long edge, and a smaller copy, 1080 px on its short one, that the
  // card is read from and the strip shows), its metadata left behind. Every path is an argument, never part of the
  // script. Exit 0 is a scaled copy and its smaller one; 10 is the file as it
  // was, where there is no ImageMagick, and the card scales it as it draws;
  // 1 is a file ImageMagick could not read as a picture.
  Process {
    id: artImport
    readonly property string script:
      'umask 077; src="$1"; dir="$2"; id="$3"; type="$4"; ' +
      'mkdir -p "$dir" && chmod 700 "$dir" || exit 1; ' +
      'if command -v magick >/dev/null 2>&1; then ' +
      '  if magick "$src" -auto-orient -background "#14110e" -flatten -resize "2400x2400>" -strip -quality 90 "$dir/$id.jpg" && ' +
      '    magick "$dir/$id.jpg" -resize "1080x1080^>" -quality 86 "$dir/$id.thumb.jpg"; ' +
      '  then chmod 600 "$dir/$id.jpg" "$dir/$id.thumb.jpg"; exit 0; fi; ' +
      '  rm -f "$dir/$id.jpg" "$dir/$id.thumb.jpg"; exit 1; ' +
      'fi; ' +
      'cp -- "$src" "$dir/$id.$type" && chmod 600 "$dir/$id.$type" && exit 10; exit 1'
    onExited: function(code) { root.pictureAdded(code) }
  }

  Process { id: artRemove }

  FontLoader { id: literata; source: Qt.resolvedUrl("fonts/Literata.ttf") }
  FontLoader { id: literataItalic; source: Qt.resolvedUrl("fonts/Literata-Italic.ttf") }

  // The bar mark. Left click opens the reader; middle click copies the
  // reference the reader is on.
  BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    foreground: root.barForeground
    tooltipText: "Bible · " + (root.selectedVerse > 0 ? root.selectedReference : root.chapterTitle)
    // The dove, in the bar's own colour and at the height of its icons.
    iconComponent: Component {
      Item {
        Dove {
          anchors.centerIn: parent
          size: Style.bar.iconSize
          color: button.active && button.useActiveColor ? button.activeColor : button.foreground
        }
      }
    }
    onPressed: function(button) {
      if (button === Qt.LeftButton) root.toggle();
      else if (button === Qt.MiddleButton) root.copyReference();
    }
  }

  // ---- Small parts of the chrome -------------------------------------
  component ToolButton: PanelActionButton {
    property bool lit: false
    foreground: lit ? theme.accent : theme.soft
    hoverColor: theme.strong
    fontFamily: theme.ui
    hasCursor: lit
  }

  // The window's own controls, a size up from the tools so they are easy to hit.
  component WindowButton: PanelActionButton {
    anchors.verticalCenter: parent ? parent.verticalCenter : undefined
    size: Style.space(34)
    foreground: theme.soft
    hoverColor: theme.strong
    fontFamily: theme.ui
  }

  // The chapter before or after, by name.
  component ChapterLink: Item {
    id: link

    property var target: null
    property int direction: 1
    readonly property string label: target ? Model.chapterLabel(root.translation, target.book, target.chapter) : ""

    visible: target !== null
    width: linkRow.implicitWidth + Style.space(16)
    height: Style.space(26)

    Rectangle {
      anchors.fill: parent
      radius: Style.cornerRadius
      color: linkMouse.containsMouse ? theme.hover : "transparent"
    }

    Row {
      id: linkRow
      anchors.centerIn: parent
      spacing: Style.space(7)
      layoutDirection: link.direction < 0 ? Qt.LeftToRight : Qt.RightToLeft

      Text {
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: link.direction < 0 ? "‹" : "›"
        color: linkMouse.containsMouse ? theme.strong : theme.muted
        font.family: theme.serif
        font.pixelSize: Style.font.heading
      }

      Text {
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: link.label
        color: linkMouse.containsMouse ? theme.strong : theme.soft
        font.family: theme.label
        font.italic: !theme.plain
        font.pixelSize: Style.font.subtitle
      }
    }

    MouseArea {
      id: linkMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: root.stepChapter(link.direction)
    }
  }

  // A view that takes over the page: it appears, and goes without ceremony.
  component Stage: Item {
    property string name: ""
    readonly property bool current: root.mode === name
    anchors.fill: parent
    visible: opacity > 0
    opacity: current ? 1 : 0
    Behavior on opacity {
      enabled: parent.visible
      NumberAnimation { duration: Style.duration(150); easing.type: Easing.OutCubic }
    }
  }

  KeyboardPanel {
    id: panel
    anchorItem: button
    owner: root
    bar: root.bar
    open: root.opened && !root.away
    // Omarchy's picker draws over the panel and takes the keyboard; yielding
    // hands it back to the panel when the picker goes.
    yielding: artPicker.running
    focusTarget: catcher
    centerOnBar: true
    padding: 0
    margin: root.fullscreen ? 0 : Style.gapsOut
    gap: root.fullscreen ? 0 : Style.gapsOut
    contentWidth: root.fullscreen
      ? panel.availableCardWidth
      : panel.fittedContentWidth(Style.space(760))
    contentHeight: root.fullscreen
      ? panel.availableCardHeight
      : panel.fittedContentHeight(Style.space(640))
    // The line around the panel: the Omarchy theme's when its colours are
    // followed, and otherwise one mixed from the Bible's own paper and ink.
    borderSpec: {
      var spec = Border.surfaceSpec("popups", "border", Commons.Color.popups.border, Math.max(1, Style.space(2)));
      return theme.followTheme ? spec
        : { color: theme.edge, widths: spec.widths, gradient: { colors: [], angle: 0, enabled: false } };
    }

    Rectangle {
      anchors.fill: parent
      color: theme.paper
      radius: Style.cornerRadius
    }

    Item {
      id: keyRoot
      anchors.fill: parent
      Keys.onPressed: function(event) { root.handleKey(event) }

      PanelKeyCatcher {
        id: catcher
        anchors.fill: parent
        blocked: noteField.activeFocus || libraryView.editing || searchView.editing
        property bool returned: false
        onMoveRequested: function(dx, dy) { root.handleMove(dx, dy) }
        onCloseRequested: root.back()
        // `x`, or Delete: the picture in hand is let go.
        onDeleteRequested: if (root.mode === "share" && !root.menuOpen && !root.typeOpen) shareView.removeCurrent()
        // Return announces itself twice, as a return and as an activation.
        onReturnRequested: { returned = true; root.handleReturn(); }
        onActivateRequested: function(modifiers) {
          if (returned) { returned = false; return; }
          root.handleSpace(modifiers);
        }
        onTabRequested: function(direction) {
          if (root.mode === "daily") splash.move(direction);
          else if (root.mode === "library") libraryView.focusList();
          else if (root.mode === "share" && !root.menuOpen && !root.typeOpen) shareView.stepTab(direction);
          else if (root.mode === "read" && !root.menuOpen && !root.typeOpen) root.switchPanel(direction);
        }
        onTextKey: function(text, modifiers) { root.handleText(text, modifiers) }
      }

      // The verse of the day, across the whole panel and under its chrome.
      Splash {
        id: splash
        anchors.fill: parent
        theme: theme
        reading: root.reading
        dateLabel: root.todayLabel
        shown: root.mode === "daily"
        live: root.opened
        fullscreen: root.fullscreen
        topInset: header.height
        onEnterRequested: root.setMode("read")
        onReadRequested: root.readDaily()
        onAnotherRequested: root.anotherDaily()
      }

      // In full screen the chrome keeps to a column around the pages.
      Item {
        id: frame
        width: Math.min(parent.width, Style.space(1560))
        height: parent.height
        anchors.horizontalCenter: parent.horizontalCenter

        readonly property int margin: Style.space(root.fullscreen ? 28 : 20)

        // ---- Header: where you are, and the tools ----------------------
        Item {
          id: header
          height: Style.space(root.fullscreen ? 68 : 56)
          anchors { left: parent.left; right: parent.right; top: parent.top }

          Item {
            id: placeBlock
            anchors.left: parent.left
            anchors.leftMargin: frame.margin - Style.space(8)
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(Math.max(eyebrow.implicitWidth, titleRow.implicitWidth) + Style.space(16), tools.x - Style.space(24))
            height: Style.space(42)

            Rectangle {
              anchors.fill: parent
              radius: Style.cornerRadius
              color: placeMouse.containsMouse ? theme.wash : "transparent"
            }

            Caps {
              id: eyebrow
              x: Style.space(8)
              y: Style.space(4)
              width: parent.width - Style.space(16)
              text: {
                if (root.mode === "library") return "Library";
                if (root.mode === "search") return "Search";
                if (root.mode === "daily") return "Verse of the day";
                if (root.mode === "stats") return "Reading activity";
                if (root.mode === "share") return "Share a verse";
                if (root.mode === "keys") return "Keys";
                return Model.bookContext(root.book).label;
              }
              color: theme.muted
              font.family: theme.ui
            }

            Row {
              id: titleRow
              x: Style.space(8)
              y: Style.space(18)
              spacing: Style.space(7)

              Text {
                id: titleText
                textFormat: Text.PlainText
                text: root.chapterTitle
                color: theme.strong
                font.family: theme.label
                font.pixelSize: Style.font.heading + 1
                font.weight: Font.DemiBold
                font.features: ({ "lnum": 1 })
              }

              Text {
                anchors.verticalCenter: titleText.verticalCenter
                textFormat: Text.PlainText
                text: ""
                color: placeMouse.containsMouse ? theme.strong : theme.faint
                font.family: theme.ui
                font.pixelSize: Style.font.caption - 2
              }
            }

            MouseArea {
              id: placeMouse
              anchors.fill: parent
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: root.mode === "library" ? root.setMode("read") : root.openLibrary(false)
            }

            PanelToolTip {
              visible: placeMouse.containsMouse && root.mode === "read"
              text: "Library (c) · go to a reference (g)"
              fontFamily: theme.ui
            }
          }

          Row {
            id: tools
            anchors.right: parent.right
            anchors.rightMargin: frame.margin - Style.space(4)
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(2)

            Pill {
              id: translationPill
              anchors.verticalCenter: parent.verticalCenter
              theme: theme
              quiet: true
              // The language in its own name, then the translation, as the
              // website's pill has them: "English · KJV", "Polski · UBG". In
              // the card a long name gives way; the translation never does.
              lead: {
                var language = Model.languageMeta(Model.translationLanguage(root.translationId));
                return language ? language.native : "";
              }
              leadFamily: theme.script ? theme.label : ""
              leadWidth: root.fullscreen ? Style.space(220) : Style.space(104)
              text: Model.translationAbbrev(root.translationId)
              hint: ""
              current: root.menuOpen
              onClicked: root.menuOpen ? root.menuOpen = false : root.openMenu()
            }

            // Text size, colours and reading layout, as the website's type sheet.
            ToolButton {
              anchors.verticalCenter: parent.verticalCenter
              iconText: "Aa"
              fontFamily: theme.serif
              fontSize: Style.font.body
              size: Style.space(30) | 1
              tooltipText: root.typeOpen ? "" : "Text size, colours and reading (a)"
              lit: root.typeOpen
              onClicked: root.toggleType()
            }

            Item { width: Style.space(4); height: 1 }

            // The morning star, drawn rather than set: the icon font has a
            // sun, which says weather, and no day star.
            ToolButton {
              id: dailyButton
              anchors.verticalCenter: parent.verticalCenter
              property bool hot: false
              tooltipText: "Verse of the day (d)"
              lit: root.mode === "daily"
              onHovered: function(isHovered) { dailyButton.hot = isHovered }
              onClicked: root.mode === "daily" ? root.setMode("read") : root.showDaily()

              Daystar {
                x: Math.round((parent.width - width) / 2)
                y: Math.round((parent.height - height) / 2)
                size: Math.round(Style.font.icon * 1.15) | 1
                color: dailyButton.lit ? theme.accent : (dailyButton.hot ? theme.strong : theme.soft)
              }
            }

            ToolButton {
              anchors.verticalCenter: parent.verticalCenter
              iconText: ""
              tooltipText: "Search (/)"
              lit: root.mode === "search"
              onClicked: root.mode === "search" ? root.setMode("read") : root.openSearch()
            }

            ToolButton {
              anchors.verticalCenter: parent.verticalCenter
              iconText: ""
              tooltipText: "Library (c)"
              lit: root.mode === "library"
              onClicked: root.mode === "library" ? root.setMode("read") : root.openLibrary(false)
            }

            ToolButton {
              anchors.verticalCenter: parent.verticalCenter
              iconText: ""
              tooltipText: "Reading activity (s)"
              lit: root.mode === "stats"
              onClicked: root.toggleMode("stats")
            }

            ToolButton {
              anchors.verticalCenter: parent.verticalCenter
              iconText: ""
              tooltipText: "Keys (?)"
              lit: root.mode === "keys"
              onClicked: root.toggleMode("keys")
            }

            Item { width: Style.space(6); height: 1 }

            Rectangle {
              anchors.verticalCenter: parent.verticalCenter
              width: Math.max(1, Style.spacing.hairline)
              height: Style.space(18)
              color: theme.rule
            }

            Item { width: Style.space(4); height: 1 }

            // The window: out of the way, a size up or down, and closed.
            WindowButton {
              iconText: ""
              tooltipText: root.fullscreen ? "Minimize: hide now, come back full screen" : "Minimize: hide now, the bar mark brings it back"
              onClicked: root.hide(false)
            }

            WindowButton {
              iconText: root.fullscreen ? "" : ""
              tooltipText: root.fullscreen ? "Restore to the card (f)" : "Full screen (f)"
              onClicked: root.toggleFullscreen()
            }

            WindowButton {
              visible: root.fullscreen
              iconText: ""
              tooltipText: "Close, and come back as the card"
              onClicked: root.hide(true)
            }
          }

          Rectangle {
            anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
            anchors.leftMargin: frame.margin
            anchors.rightMargin: frame.margin
            height: Math.max(1, Style.spacing.hairline)
            color: theme.rule
            visible: root.mode !== "daily"
          }
        }

        // ---- The page, and what can take its place ------------------------
        Item {
          id: body
          anchors { left: parent.left; right: parent.right; top: header.bottom; bottom: footer.top }

          Stage {
            name: "read"

            Pages {
              id: pages
              anchors.fill: parent
              anchors.topMargin: Style.space(root.fullscreen ? 40 : 26)
              anchors.bottomMargin: Style.space(root.fullscreen ? 18 : 8)
              theme: theme
              wheelEnabled: !root.menuOpen && !root.typeOpen
              flow: root.flow
              chapterKey: root.book + ":" + root.chapter
              opener: root.chapter === Model.firstChapter(root.translation, root.book)
              bookTitle: Model.bookName(root.translation, root.book)
              eyebrow: Model.bookContext(root.book).label
              // English says "Chapter 3"; another language heads the chapter
              // with the book's own name and the number.
              chapterHead: root.store.chapterHead === false || root.singleChapter ? ""
                : (theme.language === "en" ? (root.book === "psa" ? "Psalm " : "Chapter ") + root.chapter
                  : Model.chapterLabel(root.translation, root.book, root.chapter))
              paragraphs: root.store.paragraphs === true
              showVerseNumbers: root.store.verseNumbers !== false
              headings: root.store.headings !== false
              fontSize: Math.round(root.fontSize * theme.scale)
              columns: root.fullscreen && width >= root.fontSize * 70 + Style.space(100) ? 2 : 1
              selectedVerse: root.selectedVerse
              highlights: root.verseHighlights
              bookmarks: root.verseBookmarks
              notes: root.verseNotes
              canGoBack: root.previousPlace !== null
              canGoForward: root.nextPlace !== null
              onVerseClicked: function(number) { root.selectVerse(root.selectedVerse === number ? 0 : number); root.focusKeys(); }
              onVerseDoubleClicked: function(number) { root.selectVerse(number); root.copyVerse(); }
              onTurnRequested: function(direction) { root.turnPage(direction) }
              onZoomRequested: function(steps) { root.adjustFont(steps) }
            }

            Text {
              visible: root.loading || (root.loadError === "" && !pages.ready)
              anchors.centerIn: parent
              textFormat: Text.PlainText
              text: "Opening " + Model.translationName(root.translationId) + "…"
              color: theme.muted
              font.family: theme.serif
              font.italic: true
              font.pixelSize: Style.font.heading
            }

            Text {
              visible: root.loadError !== ""
              anchors.centerIn: parent
              width: parent.width - frame.margin * 4
              horizontalAlignment: Text.AlignHCenter
              wrapMode: Text.WordWrap
              textFormat: Text.PlainText
              text: root.loadError
              color: theme.strong
              font.family: theme.ui
              font.pixelSize: Style.font.body
            }
          }

          Stage {
            name: "library"

            Library {
              id: libraryView
              anchors.fill: parent
              theme: theme
              translation: root.translation
              currentBook: root.book
              currentChapter: root.chapter
              recent: root.store.recent || []
              bookmarks: root.bookmarkList
              seen: root.seenChapters
              onOpened: function(book, chapter, verse) { root.goTo(book, chapter, verse) }
              onDismissed: root.setMode("read")
              onFocusGrid: root.focusKeys()
            }
          }

          Stage {
            name: "search"

            SearchView {
              id: searchView
              anchors.fill: parent
              theme: theme
              translation: root.translation
              bookId: root.book
              options: root.htmlOptions
              indexProvider: function() { return root.searchIndexFor(root.translation) }
              onOpened: function(book, chapter, verse) { root.goTo(book, chapter, verse) }
              onDismissed: root.setMode("read")
            }
          }

          Stage {
            name: "stats"

            ActivityView {
              id: activityView
              anchors.fill: parent
              theme: theme
              view: root.statsView
              trackingEnabled: root.trackingEnabled
              forcedOff: root.trackingForcedOff
              onTrackingToggled: root.toggleTracking()
            }
          }

          Stage {
            name: "share"

            ShareView {
              id: shareView
              anchors.fill: parent
              theme: theme
              shared: root.shared
              art: root.art
              artDir: root.artDir
              busy: root.artAdding !== null || root.artQueue.length > 0 || root.choosing
              fullscreen: root.fullscreen
              onImageRequested: root.copyShareImage()
              onTextRequested: root.copyShareText()
              onSaveRequested: root.saveShareImage()
              onChooseRequested: root.choosePicture()
              onBrowseRequested: root.browsePictures()
              onPictureDropped: function(path) { root.addPicture(path) }
              onPictureRemoved: function(id) { root.removePicture(id) }
              onPictureFailed: function(id) { root.removePicture(id); root.say("That picture could not be read") }
              onArtEdited: function(changes) { root.setArt(changes) }
              onLookEdited: function(id, look) { root.setPictureLook(id, look) }
            }
          }

          Stage {
            name: "keys"

            KeysView {
              anchors.fill: parent
              theme: theme
            }
          }

          // The translations or display controls, under the button that opens them.
          MouseArea {
            anchors.fill: parent
            visible: root.menuOpen || root.typeOpen
            onClicked: { root.menuOpen = false; root.typeOpen = false; root.focusKeys(); }
            // With a menu open the wheel is the menu's, wherever the pointer
            // is: it never turns a page or sizes the text behind it.
            onWheel: function(wheel) { wheel.accepted = true }
          }

          TranslationMenu {
            id: translationMenu
            visible: opacity > 0
            opacity: root.menuOpen ? 1 : 0
            scale: root.menuOpen ? 1 : 0.97
            transformOrigin: Item.TopRight
            anchors.right: parent.right
            anchors.rightMargin: frame.margin
            anchors.top: parent.top
            anchors.topMargin: Style.space(6)
            theme: theme
            maxHeight: parent.height - Style.space(18)
            currentId: root.translationId
            bookId: root.book
            bookName: Model.bookName(root.translation, root.book)
            onPicked: function(id) { root.pickTranslation(id) }

            Behavior on opacity { NumberAnimation { duration: Style.duration(root.menuOpen ? 140 : 90); easing.type: Easing.OutCubic } }
            Behavior on scale { NumberAnimation { duration: Style.duration(140); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut } }
          }

          // The size of the text, colours and reading layout, under the Aa.
          TypeMenu {
            id: typeMenu
            visible: opacity > 0
            opacity: root.typeOpen ? 1 : 0
            scale: root.typeOpen ? 1 : 0.97
            transformOrigin: Item.TopRight
            anchors.right: parent.right
            anchors.rightMargin: frame.margin
            anchors.top: parent.top
            anchors.topMargin: Style.space(6)
            maxHeight: Math.max(Style.space(180), parent.height - Style.space(18))
            theme: theme
            fontSize: root.fontSize
            smallest: root.smallestFont
            largest: root.largestFont
            standard: root.standardFont
            followTheme: theme.followTheme
            readersMode: root.readersMode
            paragraphs: root.store.paragraphs === true
            verseNumbers: root.store.verseNumbers !== false
            headings: root.store.headings !== false
            chapterHead: root.store.chapterHead !== false
            redLetters: root.store.redLetters === true
            onStepped: function(delta) { root.adjustFont(delta); root.focusKeys(); }
            onResetRequested: { root.resetFont(); root.focusKeys(); }
            onFollowPicked: function(follow) { root.setFollowTheme(follow); root.focusKeys(); }
            onToggleReadersMode: { root.toggleReadersMode(); root.focusKeys(); }
            onToggleSetting: function(key) { root.toggleDisplaySetting(key); root.focusKeys(); }

            Behavior on opacity { NumberAnimation { duration: Style.duration(root.typeOpen ? 140 : 90); easing.type: Easing.OutCubic } }
            Behavior on scale { NumberAnimation { duration: Style.duration(140); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut } }
          }
        }

        // ---- Footer: the chapters either side, and the verse in hand -------
        Item {
          id: footer
          height: Style.space(root.fullscreen ? 48 : 42)
          anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
          // The splash has a foot of its own.
          visible: root.mode !== "daily"

          Rectangle {
            anchors { left: parent.left; right: parent.right; top: parent.top }
            anchors.leftMargin: frame.margin
            anchors.rightMargin: frame.margin
            height: Math.max(1, Style.spacing.hairline)
            color: theme.rule
          }

          ChapterLink {
            id: previousLink
            visible: root.mode === "read" && target !== null && !root.editingNote
            anchors.left: parent.left
            anchors.leftMargin: frame.margin - Style.space(8)
            anchors.verticalCenter: parent.verticalCenter
            target: root.previousPlace
            direction: -1
          }

          ChapterLink {
            id: nextLink
            visible: root.mode === "read" && target !== null && !root.editingNote
            anchors.right: parent.right
            anchors.rightMargin: frame.margin - Style.space(8)
            anchors.verticalCenter: parent.verticalCenter
            target: root.nextPlace
            direction: 1
          }

          Item {
            id: middle
            anchors.left: previousLink.visible ? previousLink.right : parent.left
            anchors.right: nextLink.visible ? nextLink.left : parent.right
            anchors.leftMargin: previousLink.visible ? Style.space(8) : frame.margin
            anchors.rightMargin: nextLink.visible ? Style.space(8) : frame.margin
            anchors.top: parent.top
            anchors.bottom: parent.bottom

            readonly property bool verseTools: root.mode === "read" && root.selectedVerse > 0 && !root.editingNote && root.notice === ""

            // Something just happened.
            Text {
              visible: root.notice !== "" && !root.editingNote
              anchors.centerIn: parent
              width: Math.min(implicitWidth, parent.width)
              textFormat: Text.PlainText
              elide: Text.ElideRight
              text: root.notice
              color: theme.strong
              font.family: theme.ui
              font.pixelSize: Style.font.bodySmall
            }

            // The verse in hand: its reference, the highlighters, the marks.
            Row {
              visible: middle.verseTools
              anchors.centerIn: parent
              spacing: Style.space(12)

              Text {
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: root.singleChapter || middle.width < Style.space(430) ? "v. " + root.selectedVerse : root.selectedReference
                color: theme.strong
                font.family: theme.label
                font.italic: !theme.plain
                font.pixelSize: Style.font.subtitle
                font.features: ({ "lnum": 1 })
              }

              Row {
                anchors.verticalCenter: parent.verticalCenter
                spacing: Style.space(5)

                Repeater {
                  model: 6

                  Rectangle {
                    id: swatch

                    required property int index
                    readonly property bool on: root.verseHighlights[root.selectedVerse] === index + 1

                    width: Style.space(20)
                    height: Style.space(20)
                    radius: Style.space(4)
                    color: Util.alpha(theme.highlighter(index + 1), on || swatchMouse.containsMouse ? 1 : 0.72)
                    border.width: on ? Math.max(2, Style.space(2)) : 0
                    border.color: theme.strong

                    Text {
                      anchors.centerIn: parent
                      textFormat: Text.PlainText
                      text: swatch.index + 1
                      color: "#1b1b1b"
                      font.family: theme.ui
                      font.pixelSize: Style.font.caption
                      font.bold: swatch.on
                    }

                    MouseArea {
                      id: swatchMouse
                      anchors.fill: parent
                      hoverEnabled: true
                      cursorShape: Qt.PointingHandCursor
                      onClicked: root.setHighlight(swatch.index + 1)
                    }
                  }
                }
              }

              Row {
                anchors.verticalCenter: parent.verticalCenter
                spacing: Style.space(2)

                ToolButton {
                  iconText: ""
                  tooltipText: root.verseBookmarks[root.selectedVerse] ? "Remove bookmark (b)" : "Bookmark (b)"
                  lit: root.verseBookmarks[root.selectedVerse] !== undefined
                  onClicked: root.toggleBookmark()
                }

                ToolButton {
                  iconText: ""
                  tooltipText: root.verseNotes[root.selectedVerse] ? "Note: " + root.verseNotes[root.selectedVerse] : "Note (n)"
                  lit: root.verseNotes[root.selectedVerse] !== undefined
                  onClicked: root.startNote()
                }

                ToolButton {
                  iconText: ""
                  tooltipText: "Copy with its reference (y)"
                  onClicked: root.copyVerse()
                }

                ToolButton {
                  iconText: ""
                  tooltipText: "Share as a card (i)"
                  onClicked: root.openShare()
                }
              }
            }

            // Nothing in hand: the way back, and the keys worth knowing.
            Row {
              visible: !middle.verseTools && root.notice === "" && !root.editingNote
              anchors.centerIn: parent
              spacing: Style.space(12)

              Pill {
                visible: root.mode === "read" && root.backLabel !== ""
                anchors.verticalCenter: parent.verticalCenter
                theme: theme
                quiet: true
                icon: ""
                text: root.backLabel
                hint: "⌫"
                onClicked: root.goBack()
              }

              Text {
                anchors.verticalCenter: parent.verticalCenter
                width: Math.min(implicitWidth, middle.width - (root.backLabel !== "" && root.mode === "read" ? Style.space(170) : 0))
                textFormat: Text.PlainText
                elide: Text.ElideRight
                text: {
                  if (root.mode === "library") return "type to filter  ·  a reference and ↵ goes straight there";
                  if (root.mode === "search") return "Tab this book or all  ·  ↵ open  ·  Esc back";
                  if (root.mode === "stats") return "j k scroll  ·  Esc back";
                  if (root.mode === "share") return shareView.editing
                    ? "Tab sections  ·  ↑ ↓ controls  ·  ← → change  ·  Ctrl+Z undo  ·  ↵ copy the image  ·  s save  ·  Esc back"
                    : "↵ copy the image  ·  s save  ·  a artwork  ·  p picture  ·  o any file  ·  t text  ·  Esc back";
                  if (root.mode === "keys") return "Esc back";
                  return root.backLabel !== "" ? "Space next page  ·  ? keys"
                    : "Space next page  ·  j k verse  ·  c library  ·  / search  ·  ? keys";
                }
                color: theme.faint
                font.family: theme.ui
                font.pixelSize: Style.font.caption
              }
            }

            // A note on the verse in hand.
            Item {
              visible: root.editingNote
              anchors.fill: parent

              Text {
                id: noteLabel
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: root.selectedReference
                color: theme.strong
                font.family: theme.label
                font.italic: !theme.plain
                font.pixelSize: Style.font.subtitle
              }

              TextField {
                id: noteField
                anchors.left: noteLabel.right
                anchors.leftMargin: Style.space(12)
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                verticalPadding: Style.space(5)
                placeholderText: "A note on this verse. Enter saves, Esc leaves it."
                foreground: theme.strong
                accent: theme.accent
                font.family: theme.ui
                onAccepted: root.commitNote()
                Keys.onPressed: function(event) {
                  if (event.key === Qt.Key_Escape) { root.cancelNote(); event.accepted = true; }
                }
              }
            }
          }
        }
      }
    }
  }
}

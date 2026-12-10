// The page and the layers over it. The chapter is home; every other place is a
// sheet that rises over it and is closed by pulling it down, by the ×, or by
// the browser's back. Each is a hash route, so a static host needs no rewrites:
//
//   #/kjv/jhn/3            a chapter
//   #/kjv/jhn/3/16         a verse (16-18 for a range): what a share link is
//   #/kjv/jhn/3?sheet=…    a sheet over that chapter
//
// On a phone the chapter is one column to scroll. On a screen the size of a
// desk's it is set on pages (pages.js), with the plugin's header and footer.
import { M, $, $$, esc, icon, state, save, recordChapter, isStill, isPlain, needScript, langOf, pillHtml, toast, copyText, onAppearance, applyAppearance, SIZES } from "./core.js";
import { pager, paged, onMode } from "./pages.js";
import * as data from "./data.js";
import { SHEETS } from "./sheets.js";
import { mountSplash } from "./splash.js";

export const view = { tr: null, tid: "", book: "", chapter: 0, verse: 0, end: 0, key: "", route: null, slide: 0, landing: "", resume: 0 };

const page = $("#page"), header = $("#header"), reader = $("#reader"), bar = $("#bar"), layers = $("#layers");
const VERSE_SHEETS = { verse: 1, note: 1, compare: 1, share: 1 };
const SHORTCUTS = { today: 1, library: 1, search: 1 };

// ---- Routes ----------------------------------------------------------------
function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, "");
  const cut = raw.indexOf("?");
  const path = (cut < 0 ? raw : raw.slice(0, cut)).split("/").filter(Boolean).map((part) => { try { return decodeURIComponent(part); } catch (e) { return part; } });
  const params = {};
  new URLSearchParams(cut < 0 ? "" : raw.slice(cut + 1)).forEach((value, key) => { params[key] = value; });
  const sheet = params.sheet || "";
  delete params.sheet;
  // "#today", "#library", "#search": the installed app's shortcuts. Each opens
  // over wherever the reader was, which render() fills in.
  if (path.length === 1 && SHORTCUTS[path[0]]) return { tid: "", book: "", chapter: 0, verse: 0, end: 0, sheet: path[0], params: {} };
  const range = /^(\d+)(?:-(\d+))?$/.exec(path[3] || "");
  return {
    tid: (path[0] || "").toLowerCase(), book: (path[1] || "").toLowerCase(), chapter: parseInt(path[2], 10) || 0,
    verse: range ? +range[1] : 0, end: range ? +(range[2] || range[1]) : 0, sheet: sheet, params: params
  };
}

export function hashFor(place, sheet, params) {
  let hash = "#/" + place.tid + "/" + place.book + "/" + place.chapter;
  if (place.verse) hash += "/" + place.verse + (place.end && place.end !== place.verse ? "-" + place.end : "");
  if (!sheet) return hash;
  const query = new URLSearchParams();
  query.set("sheet", sheet);
  for (const key in params || {}) if (params[key] !== "" && params[key] !== null && params[key] !== undefined) query.set(key, params[key]);
  return hash + "?" + query.toString();
}

export function here() {
  return { tid: view.tid, book: view.book, chapter: view.chapter, verse: view.verse, end: view.end };
}

// A link to a verse that opens anywhere the site is served.
export function linkTo(place) {
  return location.origin + location.pathname + hashFor(place);
}

// history.state.n counts the sheets stacked over the page, so × can step back
// over all of them and leave the history as it was before the first opened.
function depth() { return (history.state && history.state.n) || 0; }
let pending = null;

export function openSheet(name, params, opts) {
  const hash = hashFor(here(), name, params || {});
  if (opts && opts.replace) history.replaceState({ n: depth() }, "", hash);
  else history.pushState({ n: depth() + 1 }, "", hash);
  return render();
}

// The same sheet with new parameters, without drawing it again (a search as
// it is typed, a selection as it grows).
export function silent(params) {
  view.route.params = params;
  history.replaceState({ n: depth() }, "", hashFor(here(), view.route.sheet, params));
  if (layer) layer.key = keyOf(view.route);
}

export function closeSheets() {
  const n = depth();
  if (n > 0) { closing = true; history.go(-n); return; }
  history.replaceState({ n: 0 }, "", hashFor(here()));
  render();
}
let closing = false;

export function backSheet(fallback, params) {
  if (depth() > 0) { history.back(); return; }
  history.replaceState({ n: 0 }, "", hashFor(here(), fallback || "", params || {}));
  render();
}

// The translation a book opens in: the one the reader chose if it prints the
// book, else the one being read, else the first that carries it.
export function translationForBook(book) {
  if (M.translationCarries(state.home, book)) return state.home;
  if (M.translationCarries(view.tid, book)) return view.tid;
  return M.translationFor(view.tid, book);
}

// Go to a place. Any sheets are closed first, so back returns to where the
// reader was and not to a sheet.
export function go(place, opts) {
  opts = opts || {};
  const target = {
    tid: place.tid || translationForBook(place.book), book: place.book,
    chapter: place.chapter || 0, verse: place.verse || 0, end: place.end || place.verse || 0
  };
  return new Promise((resolve) => {
    const run = () => {
      if (!target.chapter) target.chapter = M.firstChapter(data.loaded(target.tid), target.book);
      const hash = hashFor(target);
      if (opts.replace) history.replaceState({ n: 0 }, "", hash);
      else history.pushState({ n: 0 }, "", hash);
      view.slide = opts.slide || 0;
      view.landing = opts.landing || "";
      if (target.tid !== view.tid && view.tid && !opts.quiet) toast("Opened in " + M.translationAbbrev(target.tid));
      render().then(opts.then).then(resolve);
    };
    const n = depth();
    if (n > 0) { pending = run; history.go(-n); } else run();
  });
}

// The reader's own choice of translation, from the sheet.
export function setTranslation(tid, backToToday) {
  state.home = tid;
  let book = view.book, chapter = view.chapter, verse = view.verse, end = view.end;
  if (!M.translationCarries(tid, book)) {
    const first = M.CANON.find((entry) => M.translationCarries(tid, entry.id));
    book = first ? first.id : "gen"; chapter = 0; verse = 0; end = 0;
  }
  return go({ tid: tid, book: book, chapter: chapter, verse: verse, end: end }, { replace: true, quiet: true, then: backToToday ? () => openSheet("today") : undefined });
}

window.addEventListener("popstate", () => {
  const shut = closing;
  closing = false;
  if (pending) { const run = pending; pending = null; run(); return; }
  // A link that opened straight onto a sheet has that sheet at the bottom of
  // its history; × still means the page.
  if (shut && parseRoute().sheet) history.replaceState({ n: 0 }, "", hashFor(here()));
  render();
});

// ---- Drawing a route -------------------------------------------------------
let token = 0;
export async function render() {
  const route = parseRoute();
  const mine = ++token;
  if (!M.translationMeta(route.tid)) route.tid = M.translationMeta(state.translation) ? state.translation : "kjv";
  if (!M.canonBook(route.book)) {
    route.book = M.canonBook(state.last.book) ? state.last.book : "jhn";
    route.chapter = route.chapter || state.last.chapter || 0;
  }
  view.route = route;
  // A sheet that needs nothing from the chapter can rise while it loads.
  const key = route.tid + "/" + route.book + "/" + route.chapter;
  // Closing a sheet does not wait for the chapter under it; opening one does,
  // so it is drawn for the chapter it sits over.
  if (view.key && (key === view.key || !route.sheet)) syncLayer(route);
  if (key !== view.key) {
    const ok = await showPage(route, mine);
    if (mine !== token) return;
    if (!ok) { syncLayer(route); return; }
  } else if (route.verse !== view.verse || route.end !== view.end) {
    view.verse = route.verse; view.end = route.end;
    if (route.verse && !route.sheet) focusVerse(route.verse, route.end);
  }
  syncLayer(route);
  applySelection();
}

async function showPage(route, mine) {
  let tid = route.tid, book = route.book;
  // "#/kjv/tob/1": the KJV has no Tobit, so it opens where Tobit is printed.
  if (!M.translationCarries(tid, book)) tid = M.translationFor(tid, book);
  let tr;
  try {
    tr = await data.translation(tid);
    if (!M.hasBook(tr, book)) book = tr.books[0][0];
    await data.book(tr, book);
  } catch (error) {
    if (mine !== token) return false;
    showFailure();
    return false;
  }
  if (mine !== token) return false;
  const first = M.firstChapter(tr, book);
  const chapter = M.clamp(route.chapter || first, first, first + M.chapterCount(tr, book) - 1);
  const changed = chapter !== route.chapter || book !== route.book;
  const verse = changed ? 0 : route.verse, end = changed ? 0 : route.end;
  const direction = view.slide;
  Object.assign(view, { tr: tr, tid: tid, book: book, chapter: chapter, verse: verse, end: end, slide: 0 });
  // The key is what the address asked for, so the same address is not drawn twice.
  view.key = route.tid + "/" + route.book + "/" + route.chapter;
  const hash = hashFor(here(), route.sheet, route.params);
  if (hash !== location.hash) {
    history.replaceState({ n: depth() }, "", hash);
    view.key = tid + "/" + book + "/" + chapter;
  }
  Object.assign(route, { tid: tid, book: book, chapter: chapter, verse: verse, end: end });

  const fresh = !M.translationMeta(state.home) || (tid !== state.translation && tid !== state.home && !M.translationMeta(tid).extended && !pageShown);
  if (fresh) state.home = tid;
  // Opening again on the chapter last read, the pages turn to where it was left.
  view.resume = !pageShown && !verse && state.last.book === book && state.last.chapter === chapter ? state.last.verse || 0 : 0;
  pageShown = true;
  state.translation = tid;
  state.last = { book: book, chapter: chapter, verse: verse || view.resume };
  state.recent = [{ book: book, chapter: chapter, verse: verse, at: Date.now() }].concat(state.recent.filter((item) => item.book !== book)).slice(0, 6);
  save();

  const lang = langOf(tid), rtl = M.isRtl(tid);
  page.dir = rtl ? "rtl" : "ltr";
  page.lang = lang;
  document.body.dataset.lang = lang;
  if (isPlain(lang)) document.body.dataset.plain = ""; else delete document.body.dataset.plain;
  needScript(lang);
  document.title = M.chapterLabel(tr, book, chapter) + " · " + M.translationAbbrev(tid);

  drawHeader();
  drawChapter();
  drawBar();
  bar.classList.remove("away");
  if (verse) focusVerse(verse, end, true); else window.scrollTo(0, 0);
  if (direction && !isStill() && !paged()) slideIn(direction * (rtl ? -1 : 1));

  clearTimeout(dwell);
  dwell = setTimeout(() => { if (!document.hidden && view.book === book && view.chapter === chapter) recordChapter(book, chapter); }, 3000);
  return true;
}
let pageShown = false, dwell = 0;

function showFailure() {
  if (view.key) {
    // Stay where the reader is, and say so in the address too.
    history.replaceState({ n: 0 }, "", hashFor(here()));
    view.route = parseRoute();
    toast(navigator.onLine === false ? "Offline: that book has not been read on this device yet" : "That could not be loaded");
    return;
  }
  reader.innerHTML = '<div class="empty">' + (navigator.onLine === false
    ? "You are offline, and this chapter has not been read on this device yet."
    : "The text could not be loaded.") + '<br><button type="button" id="retry">Try again</button></div>';
  $("#retry").addEventListener("click", () => render());
}

function drawHeader() {
  const context = M.bookContext(view.book);
  if (paged()) {
    // The plugin's header: where the reader is on the left; the translation
    // and the places the phone keeps in its bar on the right.
    const tool = (name, sheet, label) => '<button type="button" class="tool" data-open="' + sheet + '" aria-label="' + label + '" title="' + label + '">' + icon(name, 20) + "</button>";
    header.innerHTML = '<div class="head"><button type="button" class="head-title" data-open="library" aria-label="Open the library">' +
      '<div class="eyebrow">' + esc(context.label) + '</div><div class="head-name"><span>' +
      esc(M.chapterLabel(view.tr, view.book, view.chapter)) + "</span>" + icon("down", 14) + "</div></button>" +
      '<div class="head-tools"><button type="button" class="pill-hit" data-open="translation" aria-label="Language and translation">' + pillHtml(view.tid) + "</button>" +
      tool("star", "today", "Verse of the day") + tool("book", "library", "Library") + tool("search", "search", "Search") + tool("keys", "keys", "Keys") +
      '<button type="button" class="aa" data-open="settings" aria-label="Settings" title="Settings"><span>A</span><span>A</span></button></div></div>';
    return;
  }
  header.innerHTML = '<div class="head"><button type="button" class="head-title" data-open="library" aria-label="Open the library">' +
    '<div class="eyebrow">' + esc(context.section || context.group) + '</div><div class="head-name"><span>' +
    esc(M.chapterLabel(view.tr, view.book, view.chapter)) + "</span>" + icon("down", 14) + "</div></button>" +
    '<div class="head-tools"><button type="button" class="pill-hit" data-open="translation" aria-label="Language and translation">' + pillHtml(view.tid) + "</button>" +
    '<button type="button" class="aa" data-open="settings" aria-label="Settings"><span>A</span><span>A</span></button></div></div>';
}

function neighbour(delta) { return M.nextChapter(view.tr, view.book, view.chapter, delta); }
function stepLabel(place, long) {
  if (!place) return "";
  if (long) return M.chapterLabel(view.tr, place.book, place.chapter);
  if (place.book === view.book) return String(place.chapter);
  const abbr = M.bookAbbr(view.tr, place.book);
  return M.chapterCount(view.tr, place.book) === 1 ? abbr : abbr + " " + place.chapter;
}

// The place read before this one, in another book: the footer's way back.
function lastPlace() {
  const item = state.recent.find((entry) => entry.book !== view.book && M.canonBook(entry.book));
  if (!item) return null;
  const tr = M.hasBook(view.tr, item.book) ? view.tr : null;
  return { book: item.book, chapter: item.chapter, verse: item.verse || 0,
    label: tr ? M.referenceLabel(tr, item.book, item.chapter, item.verse || 0) : M.canonReference(item.book, item.chapter, item.verse || 0) };
}

function drawBar() {
  const rtl = M.isRtl(view.tid), prev = neighbour(-1), next = neighbour(1);
  if (paged()) {
    // The plugin's footer: the chapters on either side by name, and between
    // them the way back and the two keys worth knowing first.
    const back = lastPlace();
    bar.innerHTML = '<div class="bar"><button type="button" class="step" data-step="-1" aria-label="Previous chapter"' + (prev ? "" : " disabled") + ">" +
      icon(rtl ? "right" : "left", 16) + "<span>" + esc(stepLabel(prev, true)) + "</span></button>" +
      '<div class="mid" dir="ltr">' + (back ? '<button type="button" class="was" data-was title="Back to where you were">' + icon("back", 14) + '<span dir="auto">' + esc(back.label) + "</span></button>" : "") +
      '<button type="button" class="hintkey" data-turn="1"><b>Space</b> next page</button><i>·</i><button type="button" class="hintkey" data-open="keys"><b>?</b> keys</button></div>' +
      '<button type="button" class="step end" data-step="1" aria-label="Next chapter"' + (next ? "" : " disabled") + "><span>" + esc(stepLabel(next, true)) + "</span>" +
      icon(rtl ? "left" : "right", 16) + "</button></div>";
    return;
  }
  const place = (name, sheet, label) => '<button type="button" class="place" data-open="' + sheet + '">' + icon(name, 21) + "<span>" + label + "</span></button>";
  bar.innerHTML = '<div class="bar"><button type="button" class="step" data-step="-1" aria-label="Previous chapter"' + (prev ? "" : " disabled") + ">" +
    icon(rtl ? "right" : "left", 18) + "<span>" + esc(stepLabel(prev)) + "</span></button>" +
    '<div class="places" dir="ltr">' + place("star", "today", "Today") + place("book", "library", "Library") + place("search", "search", "Search") + "</div>" +
    '<button type="button" class="step end" data-step="1" aria-label="Next chapter"' + (next ? "" : " disabled") + "><span>" + esc(stepLabel(next)) + "</span>" +
    icon(rtl ? "left" : "right", 18) + "</button></div>";
}

function verseRow(item, selected, showNumbers) {
  const key = M.verseKey(view.book, view.chapter, item.number);
  const colour = state.highlights[key];
  const marks = (state.bookmarks[key] ? icon("bookmark", 10, 2.4) : "") + (state.notes[key] ? "<b></b>" : "");
  // A paragraph or stanza mark at the very end of a verse is the gap before
  // the next one, which the rows already keep.
  const html = item.html.replace(/(?:<br\/>|&nbsp;)+$/, "") || "&nbsp;";
  const label = item.end && item.end !== item.number ? item.number + "–" + item.end : item.number;
  const body = (colour ? '<span class="hl hl' + colour + '">' + html + "</span>" : html) +
    (!showNumbers && marks ? '<span class="vm">' + marks + "</span>" : "");
  const numCol = showNumbers ? '<span class="n">' + label + (marks ? "<i>" + marks + "</i>" : "") + "</span>" : "";
  return '<div class="v' + (selected.indexOf(item.number) >= 0 ? " on" : "") + (item.poetry ? " q" + Math.min(3, item.poetry) : "") +
    '" role="button" tabindex="0" data-v="' + item.number + '">' + numCol + '<span class="t">' + body + "</span></div>";
}

function inlineVerse(run, selected, showNumbers) {
  const key = M.verseKey(view.book, view.chapter, run.verse);
  const colour = state.highlights[key];
  const marks = run.last ? ((state.bookmarks[key] ? icon("bookmark", 10, 2.4) : "") + (state.notes[key] ? "<b></b>" : "")) : "";
  const label = run.end && run.end !== run.verse ? run.verse + "–" + run.end : run.verse;
  const num = showNumbers && run.lead ? '<sup class="vn">' + label + "</sup>" : "";
  const body = colour ? '<span class="hl hl' + colour + '">' + run.html + "</span>" : run.html;
  const markHtml = marks ? '<span class="vm">' + marks + "</span>" : "";
  return '<span class="v inline' + (selected.indexOf(run.verse) >= 0 ? " on" : "") + '" role="button" tabindex="0" data-v="' + run.verse + '">' +
    num + body + markHtml + "</span>";
}

export function drawChapter() {
  const tr = view.tr, book = view.book, chapter = view.chapter, lang = langOf(view.tid);
  const opts = { redLetters: !!state.redLetters, red: "#b2221c", plain: isPlain(lang), rtl: M.isRtl(view.tid) };
  const paragraphs = state.paragraphs === true;
  const showNumbers = state.verseNumbers !== false;
  const showHeadings = state.headings !== false;
  const showChapterHead = state.chapterHead !== false;
  const items = M.chapterItems(tr, book, chapter, opts);
  view.items = items;
  const selected = selection();
  const entry = M.bookEntry(tr, book);
  const desk = paged(), single = M.chapterCount(tr, book) === 1;
  const firstCh = chapter === M.firstChapter(tr, book);
  let html = "";
  if (desk) {
    // The plugin's opener: a book's first chapter prints its title, and every
    // chapter of a longer book is headed with its number unless hidden.
    if (firstCh || showChapterHead) {
      html = '<div class="opener' + (firstCh ? " first" : "") + '">';
      if (firstCh) html += '<div class="eyebrow">' + esc(M.bookContext(book).label) + '</div><div class="name">' + esc(M.bookName(tr, book)) + '</div><div class="rule"></div>';
      if (showChapterHead && !single) html += '<div class="chead">' + esc(lang === "en" ? (book === "psa" ? "Psalm " : "Chapter ") + chapter : M.chapterLabel(tr, book, chapter)) + "</div>";
      html += (entry && entry.source && chapter === entry.first ? '<div class="source">' + esc(entry.source) + "</div>" : "") + "</div>";
    }
  } else if (showChapterHead) {
    html += '<div class="opener">';
    if (single) {
      html += '<div class="book">' + esc(M.bookContext(book).group) + '</div><div class="name">' + esc(M.bookName(tr, book)) + "</div>";
    } else {
      html += '<div class="book">' + esc(M.bookName(tr, book)) + '</div><div class="num">' + chapter + "</div>";
    }
    html += '<div class="rule"></div>' + (entry && entry.source && chapter === entry.first ? '<div class="source">' + esc(entry.source) + "</div>" : "") + "</div>";
  } else if (single || firstCh) {
    html += '<div class="opener"><div class="book">' + esc(M.bookContext(book).label || M.bookContext(book).group) +
      '</div><div class="name">' + esc(M.bookName(tr, book)) + '</div><div class="rule"></div>' +
      (entry && entry.source ? '<div class="source">' + esc(entry.source) + "</div>" : "") + "</div>";
  }
  let verses = 0;
  if (paragraphs) {
    const flow = M.chapterFlow(tr, book, chapter, opts);
    const distinctProseGaps = M.hasDistinctProseGaps(flow.blocks);
    let prev = null;
    for (const block of flow.blocks) {
      if (block.type === "heading") {
        if (!showHeadings && !block.canonical) continue;
        html += '<div class="heading l' + block.level + '">' + esc(block.text) + "</div>";
        prev = block;
        continue;
      }
      if (block.type === "p") {
        const proseGap = distinctProseGaps && block.gap;
        const cls = "prose-p" +
          (prev && prev.type === "p" && !proseGap ? " indent" : "") +
          (proseGap ? " stanza" : "") +
          (prev && prev.type !== "p" && prev.type !== "heading" ? " after-q" : "");
        let inner = "";
        for (let pr = 0; pr < block.runs.length; pr++) {
          const run = block.runs[pr];
          if (run.lead) verses++;
          const prevRun = pr > 0 ? block.runs[pr - 1] : null;
          const prevKey = prevRun ? M.verseKey(view.book, view.chapter, prevRun.verse) : "";
          const prevMarked = !!(prevRun && prevRun.last && (state.bookmarks[prevKey] || state.notes[prevKey]));
          inner += M.runSeparator(prevRun, run, prevMarked, showNumbers) + inlineVerse(run, selected, showNumbers);
        }
        const cont = block.runs.length && !block.runs[0].lead ? ' data-cont=""' : "";
        html += '<p class="' + cls + '"' + cont + ">" + inner + "</p>";
        prev = block;
        continue;
      }
      for (let r = 0; r < block.runs.length; r++) {
        const run = block.runs[r];
        if (run.lead) verses++;
        const cls = "q-line" +
          (block.type === "q" ? " q" + Math.min(3, Math.max(1, block.level || 1)) : "") +
          (block.type === "r" ? " right" : "") +
          (block.type === "c" ? " center" : "") +
          (r === 0 && block.gap ? " stanza" : "") +
          (r === 0 && prev && prev.type === "p" ? " after-p" : "");
        html += '<div class="' + cls + '"' + (run.lead ? "" : ' data-cont=""') + ">" + inlineVerse(run, selected, showNumbers) + "</div>";
        prev = block;
      }
    }
  } else {
    for (const item of items) {
      if (item.type === "heading") {
        if (!showHeadings && !item.canonical) continue;
        html += '<div class="heading l' + item.level + '">' + esc(item.text) + "</div>";
      } else { html += verseRow(item, selected, showNumbers); verses++; }
    }
  }
  if (!verses) html += '<div class="empty">This chapter has no text in ' + esc(M.translationAbbrev(view.tid)) + ".</div>";
  const prev = neighbour(-1), next = neighbour(1), rtl = M.isRtl(view.tid);
  const chCls = "chapter" + (paragraphs ? " paragraphs" : "") + (!showNumbers ? " no-nums" : "") + (!showChapterHead && !single && !firstCh ? " no-head" : "");
  if (desk) {
    html += '<div class="colophon" dir="ltr">' + esc(tr.name) + " · " + esc(tr.license || "") + "</div>";
    const landing = view.landing, resume = view.resume;
    view.landing = ""; view.resume = 0;
    pager.set(reader, html, { key: book + ":" + chapter, chapterClass: chCls, landing: landing, verse: view.verse || selection()[0] || resume || 0, rtl: rtl,
      held: () => selection()[0] || view.verse || 0, ends: () => [!!neighbour(-1), !!neighbour(1)], shown: keepPage });
    return;
  }
  pager.clear();
  html += '<div class="foot"><button type="button" data-step="-1"' + (prev ? "" : " hidden") + ">" + icon(rtl ? "right" : "left", 15) + " " + esc(stepLabel(prev, true)) + "</button><span></span>" +
    '<button type="button" data-step="1"' + (next ? "" : " hidden") + ">" + esc(stepLabel(next, true)) + " " + icon(rtl ? "left" : "right", 15) + "</button></div>";
  html += '<div class="colophon" dir="ltr">' + esc(tr.name) + " · " + esc(tr.license || "") + "</div>";
  reader.innerHTML = '<div class="' + chCls + '">' + html + "</div>";
}

// The verse the showing page opens with, kept so the chapter opens there again.
function keepPage() {
  const verse = pager.page > 0 ? pager.firstVerse() : 0;
  if (state.last.book !== view.book || state.last.chapter !== view.chapter || (state.last.verse || 0) === verse) return;
  state.last.verse = verse;
  save();
}

function focusVerse(verse, end, instant) {
  const row = $('.v[data-v="' + verse + '"]', reader);
  if (!row) { window.scrollTo(0, 0); return; }
  if (paged()) pager.showVerse(verse);
  else row.scrollIntoView({ block: "center", behavior: instant || isStill() ? "auto" : "smooth" });
  for (const node of $$(".v", reader)) {
    const n = +node.dataset.v;
    if (n >= verse && n <= (end || verse)) { node.classList.remove("flash"); void node.offsetWidth; node.classList.add("flash"); }
  }
}

function slideIn(sign) {
  const chapter = $(".chapter", reader);
  chapter.style.transform = "translateX(" + sign * 36 + "px)";
  chapter.style.opacity = "0";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    chapter.classList.add("slide");
    chapter.style.transform = "";
    chapter.style.opacity = "";
    setTimeout(() => chapter.classList.remove("slide"), 300);
  }));
}

export function step(delta, landing) {
  const place = neighbour(delta);
  if (!place) return false;
  go({ tid: view.tid, book: place.book, chapter: place.chapter }, { replace: true, slide: delta, landing: landing || "" });
  return true;
}

// A page, and past the last page the next chapter; backwards, the last page
// of the chapter before.
export function turnPage(direction) {
  if (!paged() || !pager.ready) return;
  if (pager.turn(direction)) return;
  if (!step(direction, direction < 0 ? "last" : "")) toast((direction > 0 ? "The last page of " : "The first page of ") + M.translationAbbrev(view.tid));
}

function stepBook(delta) {
  const next = M.nextBook(view.tr, view.book, delta);
  if (next) go({ tid: view.tid, book: next }, { replace: true, slide: delta });
}

// ---- Selecting verses ------------------------------------------------------
export function selection() {
  const route = view.route;
  if (!route || !VERSE_SHEETS[route.sheet] || !route.params.v) return [];
  return route.params.v.split(",").map((part) => parseInt(part, 10)).filter((n) => n > 0).sort((a, b) => a - b);
}

function applySelection() {
  const selected = selection();
  // On pages, the verse an address names stays marked, as the plugin's does.
  const from = paged() ? view.verse : 0, to = view.end || from;
  for (const node of $$(".v", reader)) {
    const n = +node.dataset.v;
    node.classList.toggle("on", selected.indexOf(n) >= 0);
    node.classList.toggle("at", from > 0 && n >= from && n <= to);
  }
  reader.classList.toggle("with-sheet", !!(view.route && view.route.sheet === "verse"));
}

// "John 3:16", "John 3:16-18", "John 3:16, 18".
export function selectionLabel(numbers) {
  if (!numbers.length) return "";
  const first = numbers[0], last = numbers[numbers.length - 1];
  if (last - first === numbers.length - 1) return M.referenceLabel(view.tr, view.book, view.chapter, first, last);
  return M.referenceLabel(view.tr, view.book, view.chapter, first) + ", " + numbers.slice(1).join(", ");
}

export function selectionText(numbers) {
  return view.items.filter((item) => item.type === "verse" && numbers.indexOf(item.number) >= 0).map((item) => item.text).join(" ");
}

let lastTap = { verse: 0, time: 0 };
function tapVerse(number) {
  const now = Date.now();
  const again = lastTap.verse === number && now - lastTap.time < 380;
  lastTap = { verse: number, time: now };
  let selected = selection();
  if (again) {
    // A double tap copies the verse with its reference.
    copyText(selectionText([number]) + "\n— " + selectionLabel([number]) + " (" + M.translationAbbrev(view.tid) + ")")
      .then((ok) => toast(ok ? "Copied " + selectionLabel([number]) : "Could not copy"));
    if (selected.indexOf(number) >= 0) return;
  }
  const at = selected.indexOf(number);
  if (at >= 0) selected.splice(at, 1); else selected.push(number);
  selected.sort((a, b) => a - b);
  select(selected);
}

function select(selected) {
  if (!selected.length) { closeSheets(); return; }
  if (view.route.sheet === "verse") {
    silent({ v: selected.join(",") });
    applySelection();
    if (layer && layer.update) layer.update(view.route);
  } else {
    openSheet("verse", { v: selected.join(",") });
  }
}

// ---- Layers ----------------------------------------------------------------
let layer = null, scrim = null, shade = null;
const scrolls = {};
function keyOf(route) { return route.sheet + "?" + JSON.stringify(route.params); }

function syncLayer(route) {
  const name = route.sheet === "today" || SHEETS[route.sheet] ? route.sheet : "";
  const key = name ? keyOf(route) : "";
  if (layer && layer.key === key) return;
  const from = layer;
  if (from) {
    const body = $(".sheet-body", from.el);
    if (body) scrolls[from.name] = body.scrollTop;
    if (from.cleanup) from.cleanup();
    if (!name && !from.gone) { from.el.classList.add("out"); setTimeout(() => from.el.remove(), 240); }
    else from.el.remove();
    layer = null;
  }
  const modal = !!name && name !== "verse" && name !== "today";
  if (modal && !scrim) {
    scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.addEventListener("click", closeSheets);
    layers.appendChild(scrim);
  } else if (!modal && scrim) {
    const old = scrim; scrim = null;
    old.classList.add("out"); setTimeout(() => old.remove(), 220);
  }
  if (name === "verse" && !shade) { shade = document.createElement("div"); shade.className = "shade"; layers.appendChild(shade); }
  else if (name !== "verse" && shade) { shade.remove(); shade = null; }
  document.documentElement.classList.toggle("locked", modal || name === "today");
  if (!name) { for (const k in scrolls) delete scrolls[k]; return; }

  const el = document.createElement("div");
  layer = { name: name, key: key, el: el };
  if (name === "today") {
    el.className = "splash";
    layers.appendChild(el);
    Object.assign(layer, mountSplash(el, route) || {});
    return;
  }
  const def = SHEETS[name];
  el.className = "sheet s-" + name + (def.fit ? " fit" : "");
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", modal ? "true" : "false");
  el.tabIndex = -1;
  if (from) el.style.animation = "none";
  el.innerHTML = '<button type="button" class="grab" aria-label="Close"></button><div class="sheet-body"></div>';
  layers.appendChild(el);
  const body = $(".sheet-body", el);
  Object.assign(layer, def.render(body, route) || {});
  if (from && scrolls[name]) body.scrollTop = scrolls[name];
  $(".grab", el).addEventListener("click", () => backSheet());
  pullDown(el, body, layer);
  if (!def.keepFocus) el.focus({ preventScroll: true });
}

// A sheet follows the finger down and closes past a third of a hand's travel.
function pullDown(el, body, owner) {
  let startX = 0, startY = 0, startTime = 0, dy = 0, eligible = false, dragging = false;
  el.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) { eligible = false; return; }
    const target = event.target;
    startX = event.touches[0].clientX; startY = event.touches[0].clientY; startTime = Date.now(); dy = 0; dragging = false;
    eligible = !!target.closest(".grab") || (body.scrollTop <= 0 && !target.closest("input, textarea, canvas, .chips, .recents, [data-nopull]"));
  }, { passive: true });
  el.addEventListener("touchmove", (event) => {
    if (!eligible) return;
    dy = event.touches[0].clientY - startY;
    const dx = event.touches[0].clientX - startX;
    if (!dragging) {
      if (dy > 8 && Math.abs(dy) > Math.abs(dx) * 1.2) { dragging = true; el.style.animation = "none"; el.style.transition = "none"; }
      else if (dy < -8 || Math.abs(dx) > 12) { eligible = false; return; }
      else return;
    }
    event.preventDefault();
    el.style.transform = "translateY(" + Math.max(0, dy) + "px)";
  }, { passive: false });
  const end = () => {
    if (!dragging) return;
    dragging = false; eligible = false;
    const fast = dy > 40 && Date.now() - startTime < 260;
    el.style.transition = "transform 0.2s ease-out";
    if (dy > 110 || fast) {
      el.style.transform = "translateY(100%)";
      owner.gone = true;
      setTimeout(() => backSheet(), 170);
    } else {
      el.style.transform = "";
    }
  };
  el.addEventListener("touchend", end);
  el.addEventListener("touchcancel", end);
}

export function redrawLayer() {
  if (!layer || layer.name === "today") return;
  const body = $(".sheet-body", layer.el), top = body.scrollTop;
  if (layer.cleanup) layer.cleanup();
  Object.assign(layer, { update: null, cleanup: null }, SHEETS[layer.name].render(body, view.route) || {});
  body.scrollTop = top;
}

// ---- Gestures and keys -----------------------------------------------------
document.addEventListener("click", (event) => {
  const opener = event.target.closest("[data-open]");
  if (opener && !opener.closest("#layers")) { openSheet(opener.dataset.open); return; }
  const stepper = event.target.closest("[data-step]");
  if (stepper) { step(+stepper.dataset.step); return; }
  const turner = event.target.closest("[data-turn]");
  if (turner) { turnPage(+turner.dataset.turn); return; }
  if (event.target.closest("[data-was]")) { const back = lastPlace(); if (back) go({ book: back.book, chapter: back.chapter, verse: back.verse }); }
});

reader.addEventListener("click", (event) => {
  const row = event.target.closest(".v");
  if (!row) { bar.classList.remove("away"); return; }
  if (String(window.getSelection && window.getSelection()).length) return;
  tapVerse(+row.dataset.v);
});
reader.addEventListener("keydown", (event) => {
  const row = event.target.closest && event.target.closest(".v");
  if (row && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); tapVerse(+row.dataset.v); }
});

// Swipe left or right for the next or previous chapter; the page follows the
// finger. Mirrored where the script runs right to left.
(function swipe() {
  let startX = 0, startY = 0, startTime = 0, dx = 0, mode = "", chapter = null;
  reader.addEventListener("touchstart", (event) => {
    mode = event.touches.length === 1 ? "?" : "";
    startX = event.touches[0].clientX; startY = event.touches[0].clientY; startTime = Date.now(); dx = 0;
    chapter = $(".chapter", reader);
  }, { passive: true });
  reader.addEventListener("touchmove", (event) => {
    if (!mode || !chapter) return;
    if (event.touches.length !== 1) { mode = ""; chapter.style.transform = ""; return; }
    dx = event.touches[0].clientX - startX;
    const dy = event.touches[0].clientY - startY;
    if (mode === "?") {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) mode = "h";
      else if (Math.abs(dy) > 10) mode = "";
      if (mode !== "h") return;
    }
    if (isStill() || paged()) return;
    const delta = (dx < 0 ? 1 : -1) * (M.isRtl(view.tid) ? -1 : 1);
    chapter.classList.remove("slide");
    chapter.style.transform = "translateX(" + (neighbour(delta) ? dx : dx * 0.2) + "px)";
  }, { passive: true });
  const end = () => {
    if (mode !== "h" || !chapter) { mode = ""; return; }
    mode = "";
    const delta = (dx < 0 ? 1 : -1) * (M.isRtl(view.tid) ? -1 : 1);
    const far = Math.abs(dx) > 72 || (Math.abs(dx) > 30 && Date.now() - startTime < 220);
    const node = chapter;
    if (paged()) { if (far) turnPage(delta); return; }
    if (far && neighbour(delta)) {
      if (isStill()) { step(delta); return; }
      node.classList.add("slide");
      node.style.transform = "translateX(" + (dx < 0 ? -1 : 1) * 60 + "%)";
      node.style.opacity = "0";
      setTimeout(() => step(delta), 150);
    } else {
      node.classList.add("slide");
      node.style.transform = "";
      setTimeout(() => node.classList.remove("slide"), 300);
    }
  };
  reader.addEventListener("touchend", end);
  reader.addEventListener("touchcancel", end);
})();

// The bar slides away going down and returns going up, or at the chapter's end.
(function hideBar() {
  let last = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY, moved = y - last;
    if (Math.abs(moved) < 6) return;
    last = y;
    const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 60;
    const open = view.route && view.route.sheet;
    bar.classList.toggle("away", moved > 0 && y > 120 && !atEnd && !open);
  }, { passive: true });
})();

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && view.route && view.route.sheet) { event.preventDefault(); backSheet(); return; }
  if (event.target.closest && event.target.closest("input, textarea, select")) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (view.route && view.route.sheet && view.route.sheet !== "verse") {
    if (event.key === "?" && view.route.sheet === "keys") backSheet();
    return;
  }
  const rtl = M.isRtl(view.tid) ? -1 : 1;
  if (!paged()) {
    if (event.key === "ArrowRight") step(rtl);
    else if (event.key === "ArrowLeft") step(-rtl);
    else if (event.key === "/") { event.preventDefault(); openSheet("search"); }
    else if (event.key === "m") toggleReadersMode();
    else if (event.key === "p") toggleParagraphs();
    else if (event.key === "v") toggleVerseNumbers();
    return;
  }
  if (event.defaultPrevented || !view.tr) return;
  // Space and Enter on a button are that button's.
  const key = event.key, onButton = event.target.closest && event.target.closest("button, a, [role=button]");
  if (onButton && (key === " " || key === "Enter")) return;
  const act = (selector) => { const node = layer && layer.name === "verse" && $(selector, layer.el); if (node) node.click(); return !!node; };
  let used = true;
  // An arrow turns the way it points: on, where the script runs that way.
  if (key === " ") turnPage(event.shiftKey ? -1 : 1);
  else if (key === "PageDown") turnPage(1);
  else if (key === "PageUp") turnPage(-1);
  else if (key === "ArrowRight" || key === "l") turnPage(rtl);
  else if (key === "ArrowLeft" || key === "h") turnPage(-rtl);
  else if (key === "Home") pager.showPage(0);
  else if (key === "End") pager.showPage(pager.count - 1);
  else if (key === "j" || key === "ArrowDown") moveSelection(1);
  else if (key === "k" || key === "ArrowUp") moveSelection(-1);
  else if (key === "[") step(-1);
  else if (key === "]") step(1);
  else if (key === "{") stepBook(-1);
  else if (key === "}") stepBook(1);
  else if (key === "/") openSheet("search");
  else if (key === "?") openSheet("keys");
  else if (key === "c" || key === "g") openSheet("library");
  else if (key === "d") openSheet("today");
  else if (key === "t" || key === "T") openSheet("translation");
  else if (key === "L") openSheet("languages");
  else if (key === "+" || key === "=") resize(1);
  else if (key === "-" || key === "_") resize(-1);
  else if (key === "m") toggleReadersMode();
  else if (key === "p") toggleParagraphs();
  else if (key === "v") toggleVerseNumbers();
  else if (key === "r") { state.redLetters = !state.redLetters; save(); refreshChapter(); toast(state.redLetters ? "Words of Christ in red" : "Words of Christ in black"); }
  else if (key >= "0" && key <= "6") used = act('[data-colour="' + key + '"]');
  else if (key === "b") used = act('[data-act="bookmark"]');
  else if (key === "n") used = act('[data-act="note"]');
  else if (key === "y" || key === "Enter") used = act('[data-act="copy"]');
  else if (key === "i") used = act('[data-act="share"]');
  else used = false;
  if (used) event.preventDefault();
});

function toggleReadersMode() {
  const on = !M.isReadersMode(state);
  Object.assign(state, on
    ? { paragraphs: true, verseNumbers: false, headings: false, chapterHead: false }
    : { paragraphs: false, verseNumbers: true, headings: true, chapterHead: true });
  save(); refreshChapter(); toast(on ? "Reader's mode" : "Standard layout");
}

function toggleParagraphs() {
  state.paragraphs = !state.paragraphs;
  save(); refreshChapter(); toast(state.paragraphs ? "Paragraphs" : "Verse by verse");
}

function toggleVerseNumbers() {
  state.verseNumbers = state.verseNumbers === false;
  save(); refreshChapter(); toast(state.verseNumbers ? "Verse numbers shown" : "Verse numbers hidden");
}

function resize(delta) {
  const at = SIZES.indexOf(Number(state.fontSize)), next = M.clamp((at < 0 ? 2 : at) + delta, 0, SIZES.length - 1);
  if (SIZES[next] === Number(state.fontSize)) return;
  state.fontSize = SIZES[next];
  save(); applyAppearance();
}

// j and k: the next verse and the one before, turning the page to follow.
function moveSelection(delta) {
  const numbers = pager.verses, selected = selection();
  if (!numbers.length) return;
  let next;
  if (!selected.length) next = delta > 0 ? pager.firstVerse() : pager.lastVerse();
  else next = numbers[numbers.indexOf(delta > 0 ? selected[selected.length - 1] : selected[0]) + delta];
  if (!next) return;
  select([next]);
  pager.showVerse(next);
}

// The wheel turns the page: one page a gesture, however long a trackpad
// keeps sending it.
(function wheel() {
  let sum = 0, lastEvent = 0, lastTurn = 0;
  window.addEventListener("wheel", (event) => {
    if (!paged() || event.ctrlKey || (event.target.closest && event.target.closest("#layers"))) return;
    if (view.route && view.route.sheet && view.route.sheet !== "verse") return;
    const now = Date.now(), fresh = now - lastEvent > 140;
    lastEvent = now;
    if (fresh) sum = 0;
    if (!fresh && now - lastTurn < 480) return;
    const across = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    sum += across ? event.deltaX * (M.isRtl(view.tid) ? -1 : 1) : event.deltaY;
    if (Math.abs(sum) < (event.deltaMode ? 1 : 30)) return;
    turnPage(sum > 0 ? 1 : -1);
    sum = 0; lastTurn = now;
  }, { passive: true });
})();

// The window resized, type of another size, or a font that has just arrived:
// the same chapter set again, on the same verse.
let setting = 0;
function relayout() {
  cancelAnimationFrame(setting);
  setting = requestAnimationFrame(() => pager.layout());
}
window.addEventListener("resize", relayout);
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", relayout);

// Between the phone's column and the desk's pages, staying on the verse.
onMode((desk) => {
  if (!view.tr) return 0;
  if (!desk) return pager.page > 0 ? pager.anchorVerse() : 0;
  const top = header.getBoundingClientRect().bottom;
  const row = window.scrollY > 40 && $$(".v", reader).find((node) => node.getBoundingClientRect().bottom > top + 8);
  return row ? +row.dataset.v : 0;
}, (desk, verse) => {
  if (!view.tr) return;
  pager.clear();
  drawHeader();
  const held = view.verse;
  if (!view.verse) view.verse = verse;
  drawChapter();
  view.verse = held;
  drawBar();
  applySelection();
  if (!desk) {
    const row = verse && $('.v[data-v="' + verse + '"]', reader);
    window.scrollTo(0, row ? row.getBoundingClientRect().top + window.scrollY - header.offsetHeight - 8 : 0);
  }
});

// Red letters, a new highlight or a layout switch: redraw in place while
// keeping the reader on the same visible verse segment.
export function refreshChapter() {
  if (!view.tr) return;
  if (paged()) { drawChapter(); applySelection(); return; }
  const y = window.scrollY;
  let anchor = 0, anchorOccur = 0, anchorTop = 0;
  if (y > 0) {
    const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
    const seen = {};
    for (const node of $$(".v[data-v]", reader)) {
      const v = +node.dataset.v;
      const occur = seen[v] || 0;
      seen[v] = occur + 1;
      const rect = node.getBoundingClientRect();
      if (rect.bottom > headerBottom + 4) {
        anchor = v;
        anchorOccur = occur;
        anchorTop = rect.top;
        break;
      }
    }
  }
  drawChapter();
  applySelection();
  if (anchor > 0) {
    const matches = $$('.v[data-v="' + anchor + '"]', reader);
    const target = matches[Math.min(anchorOccur, matches.length - 1)];
    if (target) {
      window.scrollTo(0, Math.max(0, window.scrollY + target.getBoundingClientRect().top - anchorTop));
      return;
    }
  }
  window.scrollTo(0, y);
}
// Colours and sizes are CSS variables; only pages have to be set again.
onAppearance(() => pager.layout());

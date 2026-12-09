// The sheets: library and chapter grid, search, language and translation, the
// verse sheet with note, compare and share, settings, and sources. Each takes
// the sheet's scrolling body and the route, and draws itself.
import { M, $, $$, esc, icon, state, settings, activity, save, saveSettings, applyAppearance, isPlain, needScript, needNames, langOf, toast, copyText, whenLabel, SIZES, Sims } from "./core.js";
import * as data from "./data.js";
import { view, go, openSheet, closeSheets, backSheet, silent, setTranslation, translationForBook, selection, selectionLabel, selectionText, refreshChapter, redrawLayer, linkTo, here } from "./app.js";
import { installKind, install } from "./pwa.js";

function title(text, sub, back) {
  return '<div class="sheet-title"><div>' +
    (back ? '<button type="button" class="back" data-back>' + icon("left", 18) + esc(back) + "</button>" : "") +
    "<h2>" + esc(text) + "</h2>" + (sub ? "<p>" + esc(sub) + "</p>" : "") + "</div>" +
    '<button type="button" class="x" data-close aria-label="Close">' + icon("close", 20) + "</button></div>";
}
function chip(label, on, attrs) {
  return '<button type="button" class="chip' + (on ? " on" : "") + '" aria-pressed="' + (on ? "true" : "false") + '" ' + (attrs || "") + ">" + esc(label) + "</button>";
}
function seg(name, items, current) {
  return '<div class="seg" role="group">' + items.map((item) => '<button type="button" data-set="' + name + '" data-value="' + item[0] +
    '" aria-pressed="' + (item[0] === current ? "true" : "false") + '">' + esc(item[1]) + "</button>").join("") + "</div>";
}
function toggle(name, on, label) {
  return '<button type="button" class="toggle" role="switch" data-toggle="' + name + '" aria-checked="' + (on ? "true" : "false") + '" aria-label="' + esc(label) + '"></button>';
}
function plural(count, word) { return count + " " + word + (count === 1 ? "" : "s"); }

const OMARCHY = "https://github.com/sybil-solutions/omarchy-bible";

// ================================================================ Library
function library(body) {
  const tr = view.tr, group = M.groupOf(view.book);
  const chips = M.GROUPS.map((g) => chip(g.id === "gnostic" ? "Gnostic" : g.title, group && g.id === group.id, 'data-group="' + g.id + '"')).join("");
  const recents = state.recent.map((item) => '<button type="button" class="recent" data-place="' + item.book + ":" + item.chapter + ":" + (item.verse || 0) + '"><b>' +
    esc(M.canonReference(item.book, item.chapter, 0)) + "</b><span>" + esc(whenLabel(item.at) || "Earlier") + "</span></button>").join("");
  const marks = Object.keys(state.bookmarks).sort((a, b) => state.bookmarks[b] - state.bookmarks[a]).slice(0, 24).map((key) => {
    const part = key.split(":");
    return '<button type="button" class="recent" data-place="' + esc(key) + '"><b>' + esc(M.canonReference(part[0], +part[1], +part[2])) +
      "</b><span>" + esc(whenLabel(state.bookmarks[key]) || "Saved") + "</span></button>";
  }).join("");
  body.innerHTML = title("Library", M.CANON.length + " books across the traditions. " + M.translationAbbrev(view.tid) + " prints " + tr.books.length +
      "; the others open in the translation that carries them.") +
    '<div class="pad" style="margin-top: 16px"><label class="field">' + icon("search", 18) +
    '<input type="search" id="lib-q" placeholder="Book or reference — “1 cor”, “jn 3:16”" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Book or reference"></label></div>' +
    '<div id="lib-top"><div class="chips">' + chips + "</div>" +
    (recents ? '<div class="eyebrow" style="margin: 22px 22px 8px">Continue reading</div><div class="recents">' + recents + "</div>" : "") +
    (marks ? '<div class="eyebrow" style="margin: 20px 22px 8px">Bookmarks</div><div class="recents">' + marks + "</div>" : "") +
    '</div><div class="pad" id="lib-list"></div>';
  const list = $("#lib-list", body), input = $("#lib-q", body);

  function draw(query) {
    const rows = M.libraryRows(tr, query);
    let html = "", open = false, wide = false;
    const close = () => { if (open) { html += "</div>"; open = false; } };
    const grid = () => { if (!open) { html += '<div class="books' + (wide || query ? " wide" : "") + '">'; open = true; } };
    rows.forEach((row, at) => {
      if (row.type === "group") {
        close();
        if (at) html += "</section>";
        wide = row.id === "deutero" || row.id === "gnostic";
        html += '<section class="group" id="g-' + row.id + '"><h3 class="sec"><span>' + esc(row.title) + '</span><span class="count">' + plural(row.total, "book") + "</span></h3>";
      } else if (row.type === "section") {
        close();
        html += '<div class="eyebrow">' + esc(row.title) + "</div>";
      } else {
        grid();
        const target = translationForBook(row.id), tagged = target !== state.home;
        html += '<button type="button" class="bk' + (tagged ? " via" : "") + '" data-book="' + row.id + '" data-n="' + row.chapters + '">' +
          (row.id === view.book ? '<span class="here"></span>' : "") + '<span class="nm">' + esc(row.name) + "</span>" +
          (tagged ? '<span class="tag">' + esc(M.translationAbbrev(target)) + "</span>" : "") +
          (wide || query ? '<span class="ct">' + row.chapters + "</span>" : "") + "</button>";
      }
    });
    close();
    if (rows.length) html += "</section>";
    if (html && !query) html += '<p class="quiet" style="margin-top: 28px">On a desktop? <a href="' + OMARCHY + '" target="_blank" rel="noopener">Bible for Omarchy</a> is the same reader in your Omarchy bar.</p>';
    list.innerHTML = html || '<p class="quiet">No book by that name.</p>';
    $("#lib-top", body).hidden = !!query;
  }
  draw("");

  input.addEventListener("input", () => draw(input.value.trim()));
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const ref = M.parseReference(input.value, view.book, tr);
    if (ref) go({ book: ref.book, chapter: ref.chapter, verse: ref.verse, end: ref.end });
  });
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    const groupChip = target.closest("[data-group]");
    if (groupChip) {
      const section = $("#g-" + groupChip.dataset.group, body);
      if (section) body.scrollTo({ top: section.offsetTop - 12, behavior: "smooth" });
      $$(".chip", body).forEach((node) => node.classList.toggle("on", node === groupChip));
      return;
    }
    const place = target.closest("[data-place]");
    if (place) {
      const part = place.dataset.place.split(":");
      return go({ book: part[0], chapter: +part[1], verse: +part[2] });
    }
    const book = target.closest("[data-book]");
    if (book) {
      if (+book.dataset.n === 1) go({ book: book.dataset.book });
      else openSheet("chapters", { book: book.dataset.book });
    }
  };
}

function chapters(body, route) {
  const tr = view.tr, id = M.canonBook(route.params.book) ? route.params.book : view.book;
  const first = M.firstChapter(tr, id), count = M.chapterCount(tr, id), context = M.bookContext(id);
  const recent = state.recent.find((item) => item.book === id);
  let cells = "";
  for (let n = first; n < first + count; n++) {
    const here = id === view.book && n === view.chapter;
    cells += '<button type="button" class="cell' + (here ? " here" : (activity.seen.indexOf(id + ":" + n) >= 0 ? " read" : "")) + '" data-chapter="' + n + '"' +
      (here ? ' aria-current="true"' : "") + ">" + n + "</button>";
  }
  const at = M.canonIndex(id), prev = M.CANON[at - 1], next = M.CANON[at + 1];
  body.innerHTML = title(M.bookName(tr, id), "", "Library") +
    '<div class="pad" style="padding-top: 6px"><div class="eyebrow">' + esc(context.label) + " · " + plural(count, "chapter") + "</div>" +
    (recent ? '<button type="button" class="card" style="height: 56px; margin-top: 18px; padding: 0 16px" data-chapter="' + recent.chapter + '" data-verse="' + (recent.verse || 0) + '">' +
      '<span><span class="eyebrow">Continue</span><span class="ref" style="font-size: 16px; margin-top: 2px">' + esc(M.referenceLabel(tr, id, recent.chapter, recent.verse || undefined)) + "</span></span>" + icon("arrow", 18) + "</button>" : "") +
    '<div class="grid">' + cells + "</div>" +
    '<div class="legend"><span><span class="d"></span>read</span><span><span class="s"></span>you are here</span></div>' +
    '<div class="pager">' + (prev ? '<button type="button" data-book="' + prev.id + '">' + icon("left", 15) + " " + esc(M.bookName(tr, prev.id)) + "</button>" : "<span></span>") +
    (next ? '<button type="button" data-book="' + next.id + '">' + esc(M.bookName(tr, next.id)) + " " + icon("right", 15) + "</button>" : "") + "</div></div>";
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    if (target.closest("[data-back]")) return backSheet("library");
    const cell = target.closest("[data-chapter]");
    if (cell) return go({ book: id, chapter: +cell.dataset.chapter, verse: +(cell.dataset.verse || 0) });
    const book = target.closest("[data-book]");
    if (book) openSheet("chapters", { book: book.dataset.book }, { replace: true });
  };
}

// ================================================================ Search
// What is typed is a reference when it carries a number or is exactly a
// book's name; anything else is words to look for.
function referenceIn(query, tr) {
  const text = query.trim();
  if (!text) return null;
  if (!/\d/.test(text) && !M.exactBook(text.toLowerCase().replace(/\./g, " "), tr)) return null;
  if (/^[\d\s:.-]+$/.test(text) && !/^\d+(:\d+(-\d+)?)?$/.test(text.replace(/\s+/g, ""))) return null;
  return M.parseReference(text, view.book, tr);
}

async function verseText(book, chapter, verse) {
  try {
    const tr = await data.translation(translationForBook(book));
    await data.book(tr, book);
    const row = M.verseData(tr, book, chapter, verse || M.chapterVerses(tr, book, chapter)[0][0]);
    return row ? M.plainText(row) : "";
  } catch (error) { return ""; }
}

function search(body, route) {
  const tr = view.tr, group = M.groupOf(view.book);
  let query = route.params.q || "", scope = route.params.in || "all", words = route.params.words === "1", limit = 60, run = 0, timer = 0;
  body.innerHTML = '<div class="search-top"><label class="field">' + icon("search", 18) +
    '<input type="search" id="s-q" placeholder="Words or a reference" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Search">' +
    '<button type="button" class="clear" data-clear aria-label="Clear">' + icon("close", 16) + "</button></label>" +
    '<button type="button" class="cancel" data-close>Cancel</button></div><div class="chips" id="s-chips" hidden></div><div class="pad" id="s-out" style="padding-top: 18px"></div>';
  const input = $("#s-q", body), out = $("#s-out", body), chips = $("#s-chips", body);
  input.value = query;

  function remember() {
    const text = query.trim();
    if (!text) return;
    state.searches = [text].concat(state.searches.filter((item) => item !== text)).slice(0, 6);
    save();
  }
  function card(place, text, primary) {
    return '<button type="button" class="card' + (primary ? " primary" : "") + '" style="margin-top: 8px" data-go="' + place.book + ":" + place.chapter + ":" + (place.verse || 0) + ":" + (place.end || 0) + '">' +
      '<span><span class="ref">' + esc(M.referenceLabel(tr, place.book, place.chapter, place.verse || undefined, place.end || undefined)) + '</span><span class="txt" data-text="' + place.book + '"></span></span>' + icon("arrow", 18) + "</button>";
  }
  function idle() {
    chips.hidden = true;
    const tip = (code, what) => '<div class="tip"><code>' + code + "</code><span>" + what + "</span></div>";
    out.innerHTML = (state.searches.length ? '<div class="eyebrow">Recent</div>' + state.searches.map((item) =>
        '<button type="button" class="past" data-past="' + esc(item) + '">' + icon("clock", 16) + "<span>" + esc(item) + "</span></button>").join("") : "") +
      '<div class="eyebrow" style="margin-top: ' + (state.searches.length ? 20 : 0) + 'px">How search reads what you type</div>' +
      tip("jn 3 · 1co13", "a reference, loosely spelled") + tip("light world", "every word must appear") +
      tip("“born again”", "an exact phrase") + tip("-flesh", "leave a word out");
  }
  function goTo(ref) {
    chips.hidden = true;
    const others = M.libraryRows(tr, query).filter((row) => row.type === "book" && row.id !== ref.book).slice(0, 2).map((row) => {
      const first = row.first, chapter = M.clamp(ref.chapter, first, first + row.chapters - 1);
      return { book: row.id, chapter: row.chapters === 1 ? first : chapter, verse: ref.verse, end: ref.end };
    });
    out.innerHTML = '<div class="eyebrow">Go to</div>' + card(ref, "", true) +
      (others.length ? '<div class="eyebrow" data-alt style="margin-top: 20px">Or did you mean</div>' + others.map((place) => card(place)).join("") : "") +
      '<button type="button" class="past" style="margin-top: 16px" data-words>' + icon("search", 16) + "<span>Search the text for “" + esc(query.trim()) + "”</span></button>";
    [ref].concat(others).forEach((place, at) => {
      const mine = run;
      verseText(place.book, place.chapter, place.verse).then((text) => {
        const node = $$("[data-text]", out)[at];
        if (mine !== run || !node) return;
        node.textContent = text;
        // "jn 3:16" also names Jonah, which has no 3:16: an alternative with no such verse is not offered.
        if (!text && at > 0) {
          node.closest(".card").hidden = true;
          const label = $("[data-alt]", out);
          if (label && !$$(".card:not(.primary):not([hidden])", out).length) label.hidden = true;
        }
      });
    });
  }
  async function find() {
    const mine = run;
    chips.hidden = false;
    chips.innerHTML = chip("All of " + M.translationAbbrev(view.tid), scope === "all", 'data-scope="all"') +
      (group ? chip(group.title, scope === "group", 'data-scope="group"') : "") + chip(M.bookName(tr, view.book), scope === "book", 'data-scope="book"');
    if (!tr.full) {
      out.innerHTML = '<div class="progress"><div class="eyebrow">Loading ' + esc(M.translationAbbrev(view.tid)) + ' for search · <span id="s-pct">0</span>%</div><div class="track"><div class="fill"></div></div>' +
        '<p class="quiet">The whole translation is fetched once, then kept on this device.</p></div>';
      try {
        await data.all(tr, (share) => {
          const fill = $(".fill", out), pct = $("#s-pct", out);
          if (fill) fill.style.width = Math.round(share * 100) + "%";
          if (pct) pct.textContent = Math.round(share * 100);
        });
      } catch (error) {
        if (mine === run) out.innerHTML = '<p class="quiet">' + (navigator.onLine === false ? "Search needs the whole translation, which has not been fetched on this device yet. It will work once you are online." : "The translation could not be loaded for search.") + "</p>";
        return;
      }
      if (mine !== run) return;
    }
    if (!tr.index) tr.index = M.buildSearchIndex(tr);
    let index = tr.index;
    if (scope === "book") index = index.filter((row) => row.book === view.book);
    else if (scope === "group" && group) index = index.filter((row) => group.match.indexOf(M.canonBook(row.book).group) >= 0);
    const CAP = 1000;
    const hits = M.search(index, query, { accent: "#eb4034" }, CAP, tr);
    const parsed = M.normalizeSearch(query);
    out.innerHTML = '<div style="display: flex; justify-content: space-between; gap: 10px"><div class="eyebrow">' + (hits.length >= CAP ? CAP + "+" : hits.length) + " " + (hits.length === 1 ? "verse" : "verses") +
      (parsed.tokens.length > 1 ? " · every word" : "") + '</div><div class="eyebrow">Canon order</div></div>' +
      (hits.length ? hits.slice(0, limit).map((hit) => '<button type="button" class="hit" data-go="' + hit.book + ":" + hit.chapter + ":" + hit.number + ":" + (hit.end || 0) + '"><span class="ref">' +
        esc(hit.reference) + '</span><span class="snip">' + hit.snippet + "</span></button>").join("") +
        (hits.length > limit ? '<button type="button" class="more" data-more>Show more</button>' : "")
        : '<p class="quiet">Nothing in ' + esc(scope === "book" ? M.bookName(tr, view.book) : (scope === "group" && group ? "the " + group.title : M.translationName(view.tid))) + " has " + (parsed.tokens.length > 1 ? "all of those words" : "that word") + ".</p>");
  }
  function draw() {
    run++;
    $("[data-clear]", body).style.visibility = query ? "visible" : "hidden";
    if (!query.trim()) return idle();
    const ref = words ? null : referenceIn(query, tr);
    if (ref) return goTo(ref);
    if (M.normalizeSearch(query).tokens.join("").length < 2) { chips.hidden = true; out.innerHTML = '<p class="quiet">Keep typing.</p>'; return; }
    find();
  }
  function changed() {
    silent({ q: query, in: scope === "all" ? "" : scope, words: words ? "1" : "" });
    draw();
  }
  input.addEventListener("input", () => {
    query = input.value; words = false; limit = 60;
    clearTimeout(timer);
    timer = setTimeout(changed, 220);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    clearTimeout(timer); changed();
    const first = $("[data-go]", out);
    if (first && $(".card.primary", out)) first.click(); else input.blur();
  });
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    if (target.closest("[data-clear]")) { query = ""; input.value = ""; words = false; changed(); input.focus(); return; }
    if (target.closest("[data-words]")) { words = true; changed(); return; }
    if (target.closest("[data-more]")) { limit += 120; draw(); return; }
    const scopeChip = target.closest("[data-scope]");
    if (scopeChip) { scope = scopeChip.dataset.scope; limit = 60; changed(); return; }
    const past = target.closest("[data-past]");
    if (past) { query = past.dataset.past; input.value = query; words = false; changed(); return; }
    const hit = target.closest("[data-go]");
    if (hit) {
      const part = hit.dataset.go.split(":");
      remember();
      go({ book: part[0], chapter: +part[1], verse: +part[2], end: +part[3] || +part[2] });
    }
  };
  draw();
  if (!query) setTimeout(() => input.focus({ preventScroll: true }), 60);
  return { cleanup: () => clearTimeout(timer) };
}

// ================================================================ Language and translation
function translation(body, route) {
  const lang = M.languageMeta(route.params.lang) ? route.params.lang : langOf(view.tid);
  const meta = M.languageMeta(lang), list = M.translationsIn(lang), from = route.params.from || "";
  needNames();
  const rows = list.map((item) => {
    const on = item.id === view.tid, missing = !M.translationCarries(item.id, view.book);
    return '<button type="button" class="row tr' + (missing ? " missing" : "") + '" data-tid="' + item.id + '"' + (on ? ' aria-current="true"' : "") + '><span><span class="nm"><b lang="' + lang + '">' + esc(item.name) +
      "</b><i>·</i><code>" + esc(item.abbrev) + '</code></span><span class="note" data-note="' + item.id + '">' + esc(item.english && item.english !== item.name ? item.english : " ") + "</span></span>" +
      (on ? icon("check", 18) : (missing ? '<span class="lack">no ' + esc(M.bookAbbr(null, view.book)) + "</span>" : "")) + "</button>";
  }).join("");
  body.innerHTML = '<div class="pad" style="padding-top: 32px"><h3 class="sec"><span>Language</span><span></span></h3>' +
    '<button type="button" class="langcard" data-languages><span class="nat"><b lang="' + lang + '">' + esc(meta.native) + "</b>" + (meta.native !== meta.name ? "<span>" + esc(meta.name) + "</span>" : "") + "</span>" +
    "<span>" + plural(M.languages().length, "language") + "</span>" + icon("right", 18) + "</button>" +
    '<h3 class="sec" style="margin-top: 22px"><span>Translation</span><span>' + list.length + " in " + esc(meta.name) + " · opens at " + esc(M.canonReference(view.book, view.chapter, 0)) + "</span></h3>" +
    '<div style="margin-top: 2px">' + rows + "</div></div>";
  data.catalog().then((catalog) => {
    for (const entry of catalog) {
      const node = $('[data-note="' + entry.id + '"]', body);
      if (!node) continue;
      const item = M.translationMeta(entry.id);
      const lead = item && item.english && item.english !== item.name ? item.english + " · " : "";
      node.textContent = lead + (entry.id === "gnostic" ? "Eleven texts · public domain" : plural(entry.books, "book") + " · " + entry.license);
    }
  }).catch(() => {});
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-languages]")) return openSheet("languages", { from: from });
    const row = target.closest("[data-tid]");
    if (row) setTranslation(row.dataset.tid, from === "today");
  };
}

function languages(body, route) {
  const current = langOf(view.tid), from = route.params.from || "";
  needNames();
  const all = M.languages();
  body.innerHTML = title("Language", plural(all.length, "language") + ". Choose one to see its translations.", "Language and translation") +
    '<div style="padding: 8px 12px 0 22px">' + all.map((language) => {
      const on = language.code === current;
      return '<button type="button" class="row lg' + (on ? " on" : "") + '" data-lang="' + language.code + '"' + (on ? ' aria-current="true"' : "") + '><span class="nat" lang="' + language.code + '" dir="' + (language.rtl ? "rtl" : "ltr") + '">' + esc(language.native) + "</span>" +
        '<span class="en">' + (language.native === language.name ? "" : esc(language.name)) + '</span><span class="ct">' + plural(language.translations.length, "translation") + "</span>" + icon(on ? "check" : "right", on ? 18 : 16) + "</button>";
    }).join("") + "</div>";
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    if (target.closest("[data-back]")) return backSheet("translation", { from: from });
    const row = target.closest("[data-lang]");
    if (row) openSheet("translation", { lang: row.dataset.lang, from: from }, { replace: true });
  };
}

// ================================================================ The verse sheet
const COLOURS = ["#e5c07b", "#98c379", "#61afef", "#c678dd", "#e06c75", "#d19a66"];
const COLOUR_NAMES = ["Yellow", "Green", "Blue", "Purple", "Red", "Orange"];
function keysOf(numbers) { return numbers.map((n) => M.verseKey(view.book, view.chapter, n)); }

function verse(body) {
  function draw() {
    const numbers = selection(), keys = keysOf(numbers);
    if (!numbers.length) return;
    const shared = keys.every((key) => state.highlights[key] === state.highlights[keys[0]]) ? state.highlights[keys[0]] || 0 : 0;
    const marked = !!state.bookmarks[keys[0]], note = state.notes[keys[0]] || "";
    const act = (name, label, on) => '<button type="button" class="act' + (on ? " on" : "") + '" data-act="' + name + '">' + icon(name, 22) + "<span>" + label + "</span></button>";
    body.innerHTML = '<div class="vs-head"><div><b>' + esc(selectionLabel(numbers)) + '</b><span class="eyebrow">' + esc(M.translationAbbrev(view.tid)) + "</span></div>" +
      '<button type="button" class="x" data-close aria-label="Close">' + icon("close", 20) + "</button></div>" +
      '<div class="dots">' + COLOURS.map((colour, at) => '<button type="button" class="dot' + (shared === at + 1 ? " on" : "") + '" data-colour="' + (at + 1) + '" aria-label="Highlight ' + COLOUR_NAMES[at] +
        '" aria-pressed="' + (shared === at + 1) + '"><span style="background: ' + colour + '"></span></button>').join("") +
      '<button type="button" class="dot" data-colour="0" aria-label="Clear highlight">' + icon("clear", 26, 1.3) + "</button></div>" +
      '<div class="acts">' + act("note", "Note", !!note) + act("compare", "Compare") + act("share", "Share") + act("copy", "Copy") + act("bookmark", marked ? "Saved" : "Bookmark", marked) + "</div>" +
      (note ? '<button type="button" class="notepeek" data-act="note">' + esc(note) + "</button>" : "") +
      '<div class="hint">Tap another verse to extend the selection</div>';
  }
  body.onclick = (event) => {
    const target = event.target, numbers = selection(), keys = keysOf(numbers), v = { v: numbers.join(",") };
    if (target.closest("[data-close]")) return closeSheets();
    const dot = target.closest("[data-colour]");
    if (dot) {
      const colour = +dot.dataset.colour;
      const all = keys.every((key) => state.highlights[key] === colour);
      keys.forEach((key) => { if (!colour || all) delete state.highlights[key]; else state.highlights[key] = colour; });
      save(); refreshChapter(); draw();
      return;
    }
    const act = target.closest("[data-act]");
    if (!act) return;
    const name = act.dataset.act;
    if (name === "note" || name === "compare" || name === "share") return openSheet(name, v);
    if (name === "copy") {
      return copyText(selectionText(numbers) + "\n— " + selectionLabel(numbers) + " (" + M.translationAbbrev(view.tid) + ")")
        .then((ok) => toast(ok ? "Copied " + selectionLabel(numbers) : "Could not copy"));
    }
    if (name === "bookmark") {
      if (state.bookmarks[keys[0]]) delete state.bookmarks[keys[0]]; else state.bookmarks[keys[0]] = Date.now();
      save(); refreshChapter(); draw();
      toast(state.bookmarks[keys[0]] ? "Bookmarked " + selectionLabel([numbers[0]]) : "Bookmark removed");
    }
  };
  draw();
  return { update: draw };
}

function note(body) {
  const numbers = selection(), key = keysOf(numbers)[0], had = state.notes[key] || "";
  if (!key) return;
  body.innerHTML = title("Note", "", "Verse") + '<div class="pad"><div class="eyebrow" style="margin-top: 8px">' + esc(selectionLabel([numbers[0]])) + " · one note a verse</div>" +
    '<p class="quote">' + esc(selectionText([numbers[0]])) + "</p>" +
    '<textarea class="note-area" id="note" placeholder="What this verse says to you" aria-label="Note"></textarea>' +
    '<div class="btns"><button type="button" class="btn solid" data-save>Save note</button>' + (had ? '<div><button type="button" class="btn" data-remove>Delete note</button></div>' : "") + "</div></div>";
  const area = $("#note", body);
  area.value = had;
  const done = (text) => {
    if (text) state.notes[key] = text; else delete state.notes[key];
    save(); refreshChapter();
    toast(text ? "Note saved" : "Note removed");
    backSheet("verse", { v: numbers.join(",") });
  };
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    if (target.closest("[data-back]")) return backSheet("verse", { v: numbers.join(",") });
    if (target.closest("[data-save]")) return done(area.value.trim());
    if (target.closest("[data-remove]")) return done("");
  };
  setTimeout(() => area.focus({ preventScroll: true }), 80);
}

function compare(body) {
  const numbers = selection(), book = view.book, chapter = view.chapter, lang = langOf(view.tid);
  const carrying = M.TRANSLATIONS.filter((item) => M.translationCarries(item.id, book));
  function chosen() {
    let ids;
    if (settings.compareMode === "all") ids = M.languages().map((language) => (language.translations.find((item) => M.translationCarries(item.id, book)) || {}).id).filter(Boolean);
    else if (settings.compareMode === "choose") ids = carrying.filter((item) => settings.compare.indexOf(item.id) >= 0).map((item) => item.id);
    else ids = M.translationsIn(lang).filter((item) => M.translationCarries(item.id, book)).map((item) => item.id);
    return [view.tid].concat(ids.filter((id) => id !== view.tid));
  }
  function draw() {
    const ids = chosen(), mode = settings.compareMode;
    body.innerHTML = title(selectionLabel(numbers), "", "Verse") +
      '<div class="chips">' + chip(M.languageMeta(lang).name, mode === "lang", 'data-mode="lang"') + chip("All languages", mode === "all", 'data-mode="all"') + chip("+ Choose", mode === "choose", 'data-mode="choose"') + "</div>" +
      (mode === "choose" ? '<div class="chips" style="flex-wrap: wrap; padding-top: 10px">' + carrying.filter((item) => item.id !== view.tid).map((item) => chip(item.abbrev, settings.compare.indexOf(item.id) >= 0, 'data-pick="' + item.id + '"')).join("") + "</div>" : "") +
      '<div class="pad" style="padding-top: 4px">' + ids.map((id) => {
        const l = langOf(id);
        needScript(l);
        return '<div class="cmp"><div><code>' + esc(M.translationAbbrev(id)) + '</code><span class="eyebrow">' + esc(M.languageMeta(l).name) + (id === view.tid ? " · reading" : "") + "</span></div>" +
          '<div class="t" data-lang="' + l + '" lang="' + l + '" dir="' + (M.isRtl(id) ? "rtl" : "ltr") + '" data-cmp="' + id + '">' + (id === view.tid ? esc(selectionText(numbers)) : "…") + "</div></div>";
      }).join("") + "</div>";
    ids.filter((id) => id !== view.tid).forEach((id) => {
      data.looseBook(id, book).then((list) => {
        const node = $('[data-cmp="' + id + '"]', body);
        if (!node) return;
        const verses = list && list[chapter - M.firstChapter(null, book)] || [];
        const text = verses.filter((row) => numbers.indexOf(row[0]) >= 0).map((row) => M.plainText(row)).join(" ");
        node.textContent = text || (list ? "Not in this translation at this verse." : "Could not be loaded.");
        node.classList.toggle("none", !text);
      });
    });
  }
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    if (target.closest("[data-back]")) return backSheet("verse", { v: numbers.join(",") });
    const mode = target.closest("[data-mode]"), pick = target.closest("[data-pick]");
    if (mode) settings.compareMode = mode.dataset.mode;
    else if (pick) {
      const at = settings.compare.indexOf(pick.dataset.pick);
      if (at >= 0) settings.compare.splice(at, 1); else settings.compare.push(pick.dataset.pick);
    } else return;
    saveSettings();
    const top = body.scrollTop;
    draw();
    body.scrollTop = top;
  };
  draw();
}

// ================================================================ Share
// The share card and its editor are a module of their own (editor.js, with
// share.js and art.js behind it), fetched when the sheet is first opened.
function share(body) {
  let live = null, gone = false;
  body.onclick = (event) => { if (event.target.closest("[data-close]")) closeSheets(); };
  body.innerHTML = '<div class="ed"><div class="ed-stage"><div class="artwait" role="status"></div></div></div>';
  import("./editor.js").then((editor) => { if (!gone) live = editor.share(body); }, () => {
    if (!gone) body.innerHTML = title("Share", "The card could not be loaded. Check the connection and open it again.");
  });
  return { cleanup: () => { gone = true; if (live) live.cleanup(); } };
}

// ================================================================ Settings
const FIELDS = [["fireflies", "Fireflies"], ["flock", "Flocking"], ["motes", "Motes"], ["still", "Still"]];
// The offer to install: the browser's own prompt where there is one, Apple's
// directions where there is not, and nothing when this is already the app.
function installRow(row, value) {
  const kind = installKind();
  if (!kind) return "";
  const share = '<span class="inl">' + icon("share", 14) + "</span>";
  return '<div class="eyebrow" id="install" style="margin: 14px 0 0">App</div>' + (
    kind === "prompt" ? row("Install app", "Opens on its own, and reads offline", value("Install"), true, 'data-install=""') :
    kind === "ios" ? row("Add to Home Screen", "Tap Share " + share + " in the browser, then “Add to Home Screen”. It opens on its own, and reads offline.", "", true) :
    row("Add to Dock", "In Safari’s menu bar, choose File → Add to Dock. It opens on its own, and reads offline.", "", true));
}

function settingsSheet(body) {
  const lang = M.languageMeta(langOf(view.tid));
  const row = (label, sub, right, last, attrs) => "<" + (attrs ? "button type=\"button\" " + attrs : "div") + ' class="srow' + (last ? " last" : "") + '"><span><b>' + label + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + right + "</" + (attrs ? "button" : "div") + ">";
  const value = (text) => '<span class="val">' + esc(text) + icon("right", 16) + "</span>";
  const size = Math.max(0, SIZES.indexOf(Number(state.fontSize)));
  const field = settings.field || Sims.SIMS[Sims.seedOf(M.dateKey(new Date())) % Sims.SIMS.length].key;
  const seen = M.activityView(activity, new Date());
  const reading = seen.empty ? "Private. Dates and chapters only." :
    plural(seen.chapters, "chapter") + " in " + plural(seen.books, "book") + (seen.streak > 1 ? " · " + seen.streak + " days running" : "") + ". Private: dates and chapters only.";
  body.innerHTML = title("Settings", "Kept on this device. No account.") + '<div class="pad set">' +
    '<div class="eyebrow">Language and translation</div>' +
    row("Language", "", value(lang.name), false, "data-sheet=\"languages\"") + row("Translation", "", value(M.translationName(view.tid)), true, "data-sheet=\"translation\"") +
    '<div class="eyebrow" style="margin: 14px 0 8px">Appearance</div>' + seg("theme", [["light", "Light"], ["dark", "Dark"], ["system", "System"]], settings.theme) +
    '<div class="eyebrow" style="margin: 20px 0 2px">Text size</div><div class="size"><span>A</span><input type="range" id="size" min="0" max="' + (SIZES.length - 1) + '" step="1" value="' + size + '" aria-label="Text size" style="--at: ' + size / (SIZES.length - 1) * 100 + '%"><span>A</span></div>' +
    '<div class="eyebrow">Verse of the day</div>' + row("Open on the verse of the day", "Once, the first time each day", toggle("daily", settings.daily, "Open on the verse of the day"), true) +
    '<div style="margin-top: 4px">' + seg("field", FIELDS, field) + "</div>" +
    '<div class="eyebrow" style="margin: 20px 0 2px">Motion</div>' + row("Reduce motion", "Follows the device. Still background, no page slide.", '<div style="width: 150px; flex: none">' + seg("motion", [["auto", "Auto"], ["on", "On"], ["off", "Off"]], settings.motion) + "</div>", true) +
    '<div class="eyebrow" style="margin: 10px 0 0">Reading</div>' +
    row("Reader's mode", "Paragraphs, no verse numbers or headings", toggle("readers", M.isReadersMode(state), "Reader's mode")) +
    row("Paragraphs", "Continuous prose with book indents", toggle("paragraphs", state.paragraphs === true, "Paragraphs")) +
    row("Verse numbers", "", toggle("verseNumbers", state.verseNumbers !== false, "Verse numbers")) +
    row("Section headings", "", toggle("headings", state.headings !== false, "Section headings")) +
    row("Chapter heading", "", toggle("chapterHead", state.chapterHead !== false, "Chapter heading")) +
    row("Words of Christ in red", "", toggle("redLetters", state.redLetters, "Words of Christ in red")) +
    row("Reading activity", reading, toggle("tracking", state.tracking, "Reading activity"), true) +
    installRow(row, value) +
    '<div class="eyebrow" style="margin: 14px 0 0">About</div>' + row("Sources and licences", "Every translation, its licence and its copyright", value(""), false, "data-sheet=\"licences\"") +
    '<a class="srow last" href="' + OMARCHY + '" target="_blank" rel="noopener"><span><b>Bible for Omarchy</b><small>The same reader in your Omarchy bar</small></span><span class="val">GitHub' + icon("arrow", 16) + "</span></a></div>";
  const range = $("#size", body);
  range.addEventListener("input", () => {
    state.fontSize = SIZES[+range.value];
    range.style.setProperty("--at", +range.value / (SIZES.length - 1) * 100 + "%");
    save(); applyAppearance();
  });
  body.onclick = (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    const sheet = target.closest("[data-sheet]");
    if (sheet) return openSheet(sheet.dataset.sheet);
    if (target.closest("[data-install]")) return install().then((ok) => { if (ok) toast("Installed"); });
    const set = target.closest("[data-set]"), flip = target.closest("[data-toggle]");
    if (set) {
      settings[set.dataset.set] = set.dataset.value;
      saveSettings(); applyAppearance(); redrawLayer();
    } else if (flip) {
      const name = flip.dataset.toggle;
      if (name === "daily") { settings.daily = !settings.daily; saveSettings(); }
      else if (name === "readers") {
        const on = !M.isReadersMode(state);
        Object.assign(state, on
          ? { paragraphs: true, verseNumbers: false, headings: false, chapterHead: false }
          : { paragraphs: false, verseNumbers: true, headings: true, chapterHead: true });
        save(); refreshChapter();
      } else {
        const defaults = { verseNumbers: true, headings: true, chapterHead: true, tracking: true };
        const current = name in defaults ? state[name] !== false : state[name] === true;
        state[name] = !current;
        save();
        if (name !== "tracking") refreshChapter();
      }
      redrawLayer();
    }
  };
}

function licences(body) {
  body.innerHTML = title("Sources and licences", "Where each text comes from, and the terms it is shared under.", "Settings") +
    '<div class="pad"><p class="prose" style="margin: 14px 0 0">The English translations are converted from the public-domain files bundled by bible-rs; the wider canon and the other languages come from the USFM editions at eBible.org. ' +
    'Footnotes and cross references are dropped; the words of the text are not changed. The full notices are in <a href="LICENSES.md" target="_blank" rel="noopener">LICENSES.md</a>.</p><div id="lic-list"><p class="quiet">Loading…</p></div>' +
    '<div class="lic"><b>Typefaces</b><p>Literata © 2022 The Literata Project Authors. Newsreader © 2020 The Newsreader Project Authors. Inter © 2016 The Inter Project Authors. JetBrains Mono © 2020 The JetBrains Mono Project Authors. ' +
    'All under the SIL Open Font License 1.1 and served from this site. Chinese, Devanagari, Bengali and Arabic-script text is set in Noto faces (SIL OFL 1.1) fetched from Google Fonts when a translation needs them.</p></div>' +
    '<div class="lic"><b>Bible for Omarchy</b><p class="prose">This site is the web edition of <a href="' + OMARCHY + '" target="_blank" rel="noopener">Bible for Omarchy</a>, the same reader in your Omarchy bar. Its source, and the tools that build these texts, are there.</p></div>' +
    '<p class="prose" style="margin-top: 16px">Nothing you read, mark or write leaves this device, and there is no account. Anonymous, cookieless visit counts are kept with Cloudflare Web Analytics.</p></div>';
  needNames();
  data.catalog().then((catalog) => {
    const order = M.TRANSLATIONS.map((item) => item.id);
    catalog.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    $("#lic-list", body).innerHTML = catalog.map((entry) => {
      const item = M.translationMeta(entry.id) || {};
      return '<div class="lic"><b><span lang="' + esc(entry.language) + '">' + esc(entry.name) + "</span><code>" + esc(entry.abbrev) + "</code></b>" +
        (item.english && item.english !== entry.name ? '<p style="margin-top: 2px">' + esc(item.english) + "</p>" : "") +
        '<span class="l">' + esc(entry.license) + "</span>" +
        (entry.copyright ? "<p>" + esc(entry.copyright) + "</p>" : "") +
        (entry.sources.length ? "<ul>" + entry.sources.map((source) => "<li><span>" + esc(source[0]) + "</span> · " + esc(source[1]) + "</li>").join("") + "</ul>" : "") + "</div>";
    }).join("");
  }).catch(() => { $("#lic-list", body).innerHTML = '<p class="quiet">The list could not be loaded. See LICENSES.md.</p>'; });
  body.onclick = (event) => {
    if (event.target.closest("[data-close]")) return closeSheets();
    if (event.target.closest("[data-back]")) return backSheet("settings");
  };
}

// ================================================================ Keys
// Every key the pages answer to, in the order a reader meets them (the
// plugin's own list, less what only a desktop panel has).
const KEYS = [
  ["Pages", [["Space → l PgDn", "Next page, then the next chapter"], ["⇧Space ← h PgUp", "Previous page"], ["Home  End", "First and last page"], ["[  ]", "Previous, next chapter"], ["{  }", "Previous, next book"]]],
  ["Finding", [["c  g", "Library of books"], ["/", "Search, or go to a reference"], ["d", "Verse of the day"], ["t", "Translation"], ["L", "Language"]]],
  ["A verse", [["j k ↓ ↑", "Next, previous verse"], ["1–6  0", "Highlight · clear it"], ["b", "Bookmark"], ["n", "Write a note"], ["y  ↵", "Copy with its reference"], ["i", "Share as a card"]]],
  ["The page", [["+  −", "Larger, smaller text"], ["m", "Reader's mode (clean prose)"], ["p  v", "Paragraphs · verse numbers"], ["r", "Words of Christ in red"], ["?", "These keys"], ["Esc", "Back, then close"]]]
];
function keysSheet(body) {
  body.innerHTML = title("Keys", "The wheel and the page's edges turn the page too. In a script read right to left, ← is the way on.") + '<div class="pad keys">' +
    KEYS.map((group) => '<div class="eyebrow">' + group[0] + "</div>" + group[1].map((row) => '<div class="tip"><code>' + esc(row[0]) + "</code><span>" + esc(row[1]) + "</span></div>").join("")).join("") + "</div>";
  body.onclick = (event) => { if (event.target.closest("[data-close]")) closeSheets(); };
}

export const SHEETS = {
  keys: { render: keysSheet },
  library: { render: library },
  chapters: { render: chapters },
  search: { render: search, keepFocus: true },
  translation: { render: translation, fit: true },
  languages: { render: languages },
  verse: { render: verse, fit: true, keepFocus: true },
  note: { render: note, keepFocus: true },
  compare: { render: compare },
  share: { render: share },
  settings: { render: settingsSheet },
  licences: { render: licences }
};

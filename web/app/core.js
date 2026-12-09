// What every part of the site shares: the plugin's Model and Emergence (loaded
// by lib/*.js), the saved state, icons, and a few small helpers.
export const M = window.Model;
export const Sims = window.Sims;
export const esc = M.esc;
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

// ---- Saved state -----------------------------------------------------------
// Everything lives in localStorage on this device, in the shapes the desktop
// plugin writes to its state files: highlights, bookmarks and notes are keyed
// "<book>:<chapter>:<verse>", activity is dates and chapter references only.
function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === "object" ? Object.assign(fallback, value) : fallback;
  } catch (error) { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; }
}

export const SIZES = [15, 16.5, 18, 20, 22.5];
export const state = read("bible.state", {
  version: 2, translation: "kjv", home: "", last: { book: "jhn", chapter: 3, verse: 0 },
  highlights: {}, bookmarks: {}, notes: {}, redLetters: false,
  paragraphs: false, verseNumbers: true, headings: true, chapterHead: true,
  fontSize: 18, tracking: true, recent: [], searches: []
});
if (!state.home) state.home = state.translation;
for (const key of ["highlights", "bookmarks", "notes"]) if (!state[key] || typeof state[key] !== "object") state[key] = {};
for (const key of ["recent", "searches"]) if (!Array.isArray(state[key])) state[key] = [];
export const settings = read("bible.settings", {
  theme: "system", daily: true, field: "", motion: "auto", lastSplash: "", compare: [], compareMode: "lang", shape: "portrait", paper: "vellum", art: "", artStyle: null, visits: 0, installHint: false
});
export const activity = read("bible.activity", { version: 2, days: {}, seen: [], books: [] });
export const daily = read("bible.daily", { date: "", book: "", chapter: 0, verse: 0, roll: 0 });
export const save = () => write("bible.state", state);
export const saveSettings = () => write("bible.settings", settings);
export const saveActivity = () => write("bible.activity", activity);
export const saveDaily = () => write("bible.daily", daily);

// One entry per local day and one unique chapter per day, as the plugin keeps it.
export function recordChapter(book, chapter) {
  if (!state.tracking) return;
  const key = book + ":" + chapter, day = M.dateKey(new Date());
  const entry = Object.assign({ c: 0, k: [] }, activity.days[day] || {});
  if (!Array.isArray(entry.k)) entry.k = [];
  if (entry.k.indexOf(key) < 0) entry.k.push(key);
  entry.c = Math.max(entry.c || 0, entry.k.length);
  activity.days[day] = entry;
  if (activity.seen.indexOf(key) < 0) activity.seen.push(key);
  if (activity.books.indexOf(book) < 0) activity.books.push(book);
  saveActivity();
}

// ---- Appearance ------------------------------------------------------------
const lightQuery = window.matchMedia("(prefers-color-scheme: light)");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
export function isStill() {
  return settings.motion === "on" || (settings.motion !== "off" && motionQuery.matches);
}
export function isLight() { return document.documentElement.dataset.theme === "light"; }
const appearanceListeners = [];
export function onAppearance(callback) { appearanceListeners.push(callback); }
export function applyAppearance() {
  const root = document.documentElement;
  const theme = settings.theme === "light" || settings.theme === "dark" ? settings.theme : (lightQuery.matches ? "light" : "dark");
  root.dataset.theme = theme;
  // The browser's bars: a chosen theme colours both; otherwise each follows the device.
  $$('meta[name="theme-color"]').forEach((meta) => {
    const light = settings.theme === "light" || (settings.theme !== "dark" && /light/.test(meta.media));
    meta.content = light ? "#f4efe4" : "#0f0e0c";
  });
  root.style.setProperty("--fs", (Number(state.fontSize) || 18) + "px");
  root.classList.toggle("still", isStill());
  appearanceListeners.forEach((callback) => callback());
}
lightQuery.addEventListener("change", applyAppearance);
motionQuery.addEventListener("change", applyAppearance);

// The colours a canvas needs, read from the same tokens the page uses.
export const PAPER = {
  ink: { bg: "#0f0e0c", ink: "#ece6da", soft: "#b9b0a1", faint: "#8a8275", accent: "#eb4034", edge: "#2a2723" },
  vellum: { bg: "#f4efe4", ink: "#211d17", soft: "#4e473c", faint: "#6f6759", accent: "#b2221c", edge: "#d9d0bd" }
};

// ---- Scripts ---------------------------------------------------------------
// Literata sets Latin and Cyrillic and is served from here. The other scripts
// are large, so each comes from Google Fonts the first time it is needed.
const PLAIN = { zh: 1, hi: 1, bn: 1, ar: 1, ur: 1 };
const WEB_FONTS = {
  zh: ["Noto+Serif+SC:wght@400;600"], hi: ["Noto+Serif+Devanagari:wght@400;600"], bn: ["Noto+Serif+Bengali:wght@400;600"],
  ar: ["Noto+Naskh+Arabic:wght@400;500;600"], ur: ["Noto+Nastaliq+Urdu:wght@400;600", "Noto+Naskh+Arabic:wght@400;500;600"]
};
export const SCRIPT_FONT = {
  zh: '"Noto Serif SC", "Noto Serif CJK SC", serif', hi: '"Noto Serif Devanagari", serif', bn: '"Noto Serif Bengali", serif',
  ar: '"Noto Naskh Arabic", serif', ur: '"Noto Nastaliq Urdu", "Noto Naskh Arabic", serif'
};
const asked = {};
function fontLink(key, query) {
  if (asked[key]) return;
  asked[key] = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.crossOrigin = "anonymous";
  link.href = "https://fonts.googleapis.com/css2?" + query + "&display=swap";
  document.head.appendChild(link);
}
export function isPlain(lang) { return !!PLAIN[lang]; }
export function needScript(lang) {
  if (WEB_FONTS[lang]) fontLink(lang, WEB_FONTS[lang].map((family) => "family=" + family).join("&"));
}
// The names of the languages and translations in their own scripts: a few
// dozen glyphs, asked for by `text=` so no whole CJK font is fetched for them.
export function needNames() {
  let text = "";
  M.LANGUAGES.forEach((language) => { if (PLAIN[language.code]) text += language.native; });
  M.TRANSLATIONS.forEach((item) => { if (PLAIN[item.language]) text += item.name; });
  const families = ["Noto+Serif+SC", "Noto+Serif+Devanagari", "Noto+Serif+Bengali", "Noto+Naskh+Arabic", "Noto+Nastaliq+Urdu"];
  fontLink("names", families.map((family) => "family=" + family).join("&") + "&text=" + encodeURIComponent(Array.from(new Set(text)).join("")));
}

// ---- Icons (the design's own set) ------------------------------------------
const STAR = "M12 3Q13.7 10.3 19.2 12Q13.7 13.7 12 21Q10.3 13.7 4.8 12Q10.3 10.3 12 3z";
const PATHS = {
  star: '<path d="' + STAR + '" fill="currentColor" stroke="none"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/>',
  book: '<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>', right: '<path d="M9.5 6l6 6-6 6"/>', down: '<path d="M6 9.5l6 6 6-6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bookmark: '<path d="M7 4.5h10v15l-5-3.6-5 3.6z"/>',
  note: '<path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5z"/><path d="M14 7l3 3"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  share: '<path d="M12 15V4"/><path d="M8 7.5l4-4 4 4"/><path d="M7.5 11h-2v9h13v-9h-2"/>',
  compare: '<rect x="4.5" y="5" width="6" height="14" rx="1.2"/><rect x="13.5" y="5" width="6" height="14" rx="1.2"/>',
  clear: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  image: '<rect x="4.5" y="5.5" width="15" height="13" rx="2"/><path d="M4.5 15.5l4-4 3.5 3.5 2.5-2.5 5 5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  keys: '<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M7 13.9h.01M17 13.9h.01M10 13.9h4"/>',
  back: '<path d="M5 5.5v5h5"/><path d="M5.6 10.5A7 7 0 1 1 5 13.5"/>',
  // The card editor's (sheets.js).
  undo: '<path d="M8.5 5.5l-4 4 4 4"/><path d="M4.5 9.5h9a5 5 0 0 1 0 10H9"/>',
  redo: '<path d="M15.5 5.5l4 4-4 4"/><path d="M19.5 9.5h-9a5 5 0 0 0 0 10H15"/>',
  minus: '<path d="M6.5 12h11"/>', plus: '<path d="M6.5 12h11M12 6.5v11"/>',
  left4: '<path d="M4.5 6.5h15M4.5 10.2h9M4.5 13.8h15M4.5 17.5h9"/>',
  center4: '<path d="M4.5 6.5h15M7.5 10.2h9M4.5 13.8h15M7.5 17.5h9"/>',
  right4: '<path d="M4.5 6.5h15M10.5 10.2h9M4.5 13.8h15M10.5 17.5h9"/>',
  justify4: '<path d="M4.5 6.5h15M4.5 10.2h15M4.5 13.8h15M4.5 17.5h9"/>'
};
export function icon(name, size = 22, stroke = 1.6) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + stroke +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PATHS[name] + "</svg>";
}
// The app's mark: a dove, the same one Local AI carries, on a 75.7 by 100 box.
// tools/build_pwa_assets.py reads the path from here to draw the icons, and
// Dove.qml carries a copy for the plugin.
export const DOVE = "M48.7 71.9L48.2 71.5L45.5 71.7L41.0 73.4L35.8 76.1L32.9 78.0L30.5 80.2L26.6 85.8L23.9 88.2L19.9 89.6L13.8 90.5L11.1 91.5L9.9 92.9L9.9 94.2L10.4 95.1L11.9 96.9L13.2 97.8L17.1 99.5L19.3 99.9L21.9 99.9L24.0 99.5L25.6 98.8L27.4 97.5L30.0 94.5L35.0 85.6L38.2 81.0L41.4 78.1L48.3 73.2L48.8 72.5ZM14.8 28.7L14.0 29.3L13.4 31.2L13.4 33.5L14.0 36.8L16.5 43.7L18.5 47.7L20.1 50.2L23.6 53.7L29.4 58.0L35.1 60.9L36.8 61.2L37.9 61.0L38.6 59.4L37.6 57.8L29.4 53.2L28.5 52.1L28.5 50.9L29.3 50.1L30.1 49.8L36.4 49.8L37.6 49.3L37.6 48.3L30.3 43.4L26.4 39.7L24.2 37.1L20.4 30.8L19.4 29.6L17.7 28.5L16.0 28.3ZM23.2 0.0L21.7 0.3L19.5 2.4L17.7 5.3L16.0 9.8L15.3 13.2L15.3 18.0L16.0 21.1L17.2 24.2L20.3 28.7L22.9 31.2L26.1 33.5L32.9 36.9L42.1 39.8L45.1 41.5L47.1 43.1L50.5 46.8L53.1 51.1L54.2 54.9L54.0 57.8L52.9 60.4L51.0 62.5L49.1 63.8L46.7 65.0L43.1 66.0L16.7 71.7L10.7 73.7L6.6 75.6L3.0 78.1L1.5 79.8L0.0 82.2L0.0 84.0L0.4 84.7L2.2 86.0L4.2 86.8L8.5 87.4L13.3 87.4L17.0 87.0L20.1 86.1L21.9 85.2L22.6 84.3L22.6 83.6L22.2 82.9L20.3 81.1L20.1 79.5L21.4 78.0L23.6 76.6L28.2 74.7L33.1 73.2L50.8 69.3L55.7 67.5L60.3 65.3L64.0 62.8L67.8 59.1L70.5 54.7L71.4 52.8L72.5 48.7L72.7 39.8L73.5 36.1L75.6 32.7L73.2 33.3L71.7 32.4L69.8 32.2L67.1 33.2L65.3 34.6L61.3 40.7L60.4 41.6L59.1 42.3L58.5 43.1L58.9 44.3L60.8 47.5L61.2 49.6L60.9 51.9L59.8 55.5L58.8 57.5L58.0 58.0L57.8 56.6L58.3 54.6L58.0 49.1L57.0 44.9L55.0 40.5L52.9 37.4L49.9 34.5L47.1 32.7L42.9 30.5L38.7 26.2L34.4 19.8L25.8 3.0L24.5 1.1Z";
// Where the dove sits on the sigil's 40-unit square: its height, and the point
// of it (between the middle of its box and its centre of mass) that goes in
// the middle. The build script reads these two lines as well.
export const DOVE_TALL = 25;
export const DOVE_MID = [36, 51];
// The dove inside a dotted ring, which turns.
export function sigil(size) {
  const k = DOVE_TALL / 100;
  return '<svg class="sigil" width="' + size + '" height="' + size + '" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
    '<circle class="turn" cx="20" cy="20" r="19" stroke="currentColor" stroke-opacity="0.3" stroke-width="0.7" stroke-dasharray="1.2 3.2"/>' +
    '<path transform="translate(' + (20 - DOVE_MID[0] * k) + " " + (20 - DOVE_MID[1] * k) + ") scale(" + k + ')" d="' + DOVE + '" fill="currentColor"/></svg>';
}

// ---- Small things ----------------------------------------------------------
let toastTimer = 0;
export function toast(text) {
  const node = $("#toast");
  node.textContent = text;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2200);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (error) { /* older or insecure context */ }
  try {
    const area = document.createElement("textarea");
    area.value = text; area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area); area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch (error) { return false; }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "Today", "Yesterday", "Sunday", "2 Dec": when a place was last read.
export function whenLabel(time) {
  if (!time) return "";
  const then = new Date(time), today = M.dayStart(new Date());
  const days = Math.round((today - M.dayStart(then)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return DAYS[then.getDay()];
  return then.getDate() + " " + MONTHS[then.getMonth()];
}
export function longDate(key) {
  const parts = String(key || "").split("-");
  let day = parts.length === 3 ? new Date(+parts[0], +parts[1] - 1, +parts[2]) : new Date();
  if (isNaN(day.getTime())) day = new Date();
  return DAYS[day.getDay()] + ", " + day.getDate() + " " + LONG_MONTHS[day.getMonth()];
}

export function langOf(tid) { return M.translationLanguage(tid); }
export function pillHtml(tid) {
  const lang = langOf(tid), meta = M.languageMeta(lang);
  return '<span class="pill"><span class="lang" lang="' + lang + '">' + esc(meta ? meta.native : "English") + '</span><span class="sep">·</span>' +
    '<span class="abbr">' + esc(M.translationAbbrev(tid)) + "</span>" + icon("down", 11) + "</span>";
}

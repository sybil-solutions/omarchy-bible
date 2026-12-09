# Omarchy Bible

![The Bible panel on John 1](preview.png)

A Bible reader in the Omarchy bar, ported from [bible-rs](https://github.com/michaelshimeles/bible-rs). Click the book mark for a typeset reader that turns pages instead of scrolling; the panel holds nine public-domain translations, the wider canon and a Gnostic reading edition — 97 books in all, from the Protestant canon through the deuterocanon and pseudepigrapha to the Gnostic Gospels at the end — a library, a verse of the day, live search, highlights, notes and bookmarks, opens full screen as a two-page spread, and turns the verse you are on into a shareable card. No network, no account.

## On the web

The same reader runs in a browser at **<https://bible.sybilsolutions.ai/>**, phone first: the verse-of-the-day splash, the library, search, the thirteen languages, highlights, notes and bookmarks (kept in the browser, no account). It installs as an app: Settings offers “Install app” in Chrome, Edge and on Android, “Add to Home Screen” on an iPhone or iPad, and File → Add to Dock from Safari on a Mac. Installed, it opens on its own, keeps every chapter you have read for offline use, and says when a new version is ready. Nothing you read, mark or write leaves the device; anonymous, cookieless visit counts are kept with Cloudflare Web Analytics.

Its source is [`web/`](web/); it loads this plugin's own `Model.js` and `Emergence.js`. `python3 tools/build_web.py` writes the deployable site to `web/dist/` (the translation files split per book), which is served from the root of its own domain by Cloudflare Pages. Two tools draw what is committed under `web/` and are run again only when their sources change: `tools/subset_fonts.py` (Literata in unicode-range slices; needs `fonttools` and `brotli`) and `tools/build_pwa_assets.py` (icons, shortcut icons and iOS startup images; needs `rsvg-convert`).

## Install

```bash
omarchy plugin add https://github.com/sybil-solutions/omarchy-bible.git
omarchy plugin enable sero.bible --section right
```

For development, drop the checkout into `~/.config/omarchy/plugins/sero.bible`, run `omarchy-shell shell rescanPlugins`, then enable it. Saving any file reloads the plugin.

### Hotkey

The panel toggles from the bar widget. Add a key in `~/.config/hypr/bindings.lua` if you want one:

```lua
o.bind("SUPER + CTRL + ALT + B", nil, "omarchy-shell shell toggle sero.bible")
```

The plugin registers the IPC target `sero.bible`, so `omarchy-shell shell toggle sero.bible` (and `summon` / `hide`) works.

## What it does

- **Pages** — a chapter is set as pages, not a scroll. Each verse starts on its own row with its number hung in the margin, a little air between verses, section headings, poetry indents with turnover lines, the KJV's translator italics, and the words of Christ in red when you press `r`. Scripture is set a step dimmer than the titles, numbers and controls around it, at a 1.6 line height. A page never breaks inside a verse. The folio under the text says where you are (`3 / 6`), and the last page turn carries on into the next chapter. Literata is bundled for Scripture; everything else follows the bar font.
- **Reader's mode** — `m`, or the **Aa** menu (`a`), sets prose as continuous indented paragraphs with no verse numbers, editorial headings or in-text chapter heading (canonical psalm titles stay), breaking long paragraphs cleanly across pages while keeping click-to-select, highlights, notes and bookmarks. Each option — paragraphs (`p`), verse numbers (`v`), section headings, chapter heading, text size and red letters — can also be toggled on its own, in both the panel and the web app.
- **Text size** — from 14 to 30 px, a pixel a step: `+` and `-`, `Ctrl` with `+`, `-` or the wheel, a pinch on the touchpad, or the **Aa** in the header (`a`). `Ctrl+0` goes back to 18. The page is set again at the new size and stays on the verse it was on, in the card and in the full-screen spread alike.
- **Colours** — the reader wears the website's palette: warm paper and ink with a red accent, dark on a dark Omarchy theme and light on a light one. **Aa → Omarchy theme** (`o`) takes every tone from the Omarchy theme instead. Either way the quiet inks are held to a contrast floor.
- **Library** — `c`, or a click on the title. Every book of the wider canon under Old Testament, Deuterocanon, New Testament, Pseudepigrapha and Gnostic Gospels, with a chapter grid beside it and a *Continue reading* list of the places you were last on top. Type to filter (`tob`, `1 cor`), or type a reference (`jn 3:16`) and press Enter. A book the open translation does not print says which one does, and opens in it.
- **Translations** — KJV, WEB, BSB, ASV, YLT, DBY and WBS, all public domain. KJVA carries the KJV with the 1611 Apocrypha; APOC adds 3 and 4 Maccabees, the Letter of Jeremiah, Psalm 151, 1 Enoch and Jubilees; GNOS adds the eleven Gnostic Gospels at the end of the library. `t` goes to the next one in the language being read, `T` or the header pill lists them. Switching keeps the book, chapter and verse.
- **Languages** — twelve more, one translation each: Chinese (和合本), Hindi, Spanish (Reina-Valera 1909), Arabic (Van Dyck), French (Louis Segond), Bengali, Portuguese (Bíblia Livre), Russian (Synodal), Indonesian, Urdu, German (Luther 1912) and Polish (Uwspółcześniona Biblia Gdańska). The header pill, or `L`, opens the list of languages beside the translations; choosing one opens it at the same book, chapter and verse. Each script is set in a serif of its own (Noto Serif CJK, Devanagari and Bengali, Noto Naskh Arabic, Noto Nastaliq Urdu, when installed) with the leading it needs, and Arabic and Urdu read right to left: numbers hang on the right and a spread opens from the right-hand page.
- **Verse of the day** — the first time the panel opens on a new local date it opens on a splash: the verse set large with its reference, the translation and the date, a slow simulation (fireflies, a flock, or motes of dust; `←` `→` or `1`–`3` change it) in the theme's colours behind, and **Enter** (`↵`), **Read in context** (`c`) and **Another verse** (`a`). The simulation only runs while the splash is on show, and is a single still frame when animations are turned off. It never moves your place: dismissing it leaves you where you stopped reading, and only *Read in context* goes to the passage (Backspace comes back). The same day always gives the same verse; *Another verse* draws a new one and that choice is kept for the day. The star in the header, or `d`, shows it again at any time.
- **Search** — `/` searches the whole translation as you type, or only the open book (Tab). Every word must appear; `"exact phrase"` and `-excluded` work. Results show a snippet and jump to the verse.
- **Jump** — `g` accepts references with fuzzy book names: `jn 3:16`, `Rom 8`, `1co13`, even `revalation 21`. Backspace returns to where you were.
- **Study** — six highlight colours, bookmarks, and a note per verse. Copy puts the verse and reference on the clipboard.
- **Activity** — a twenty-week reading grid with chapters, active days, streak and this week. Private: dates, chapter references and counts stay in a local file, with no network calls.
- **Share** — `i` opens a verse card: the passage typeset on a 1080×1440 card with its reference and translation. Enter (or **Copy image**) puts the PNG on the clipboard to paste anywhere, `s` (or **Save**) writes it to your Pictures folder, and `t` (or **Copy text**) copies the verse with its reference. Cards are drawn locally in `~/.cache/omarchy-bible/`, and nothing is uploaded.
- **Artwork** — `a` in the share view trades the dark card for one set over a picture of your own, a painting or a photograph: `p` (or **Your pictures**, or the **+**) opens Omarchy's image picker over the panel with the newest pictures in your Pictures folder, the folders inside it and Downloads; type to filter by name, `←` `→` to go through them, Enter to take one. `o` (or **Browse files…**) asks the desktop's file chooser for a file anywhere: the panel steps out of its way while the chooser is up and comes back as it was, on the same verse and card. On the card, where other windows are in sight, an image file can also be dropped on the view. By itself the verse is set in Cormorant Garamond italic, justified, in the quotation marks of its language, with the reference small beneath it and the dove in a corner; Arabic and Urdu run right to left, and Chinese, Hindi and Bengali keep their own faces. The picture is read under the words and given only the veil it needs there: a soft darkening or lightening under the lines, never a box. Your pictures are copied, scaled to 2400 px, into `~/.local/state/omarchy/sero.bible/art/` with their metadata left behind, shown as a strip to pick from, and removed with `x`; the originals are never touched.
- **The card editor** — everything about the artwork card can be changed, as on the website and with the same saved look. The card is on the left, as it will be saved; four sections are on the right (`Tab`, or `1`–`4`):
  - **Card** — dark card or artwork, the shape (`z`: portrait 1080×1440, square 1080×1080, story 1080×1920), and your pictures.
  - **Text** — the typeface (Cormorant italic or roman, Literata italic or roman, Newsreader, Inter, Pinyon Script); the size (Auto, a slider, `−` and `+`, the handle at the corner of the words, or `Ctrl` with the wheel or a pinch over them); the width of the lines (a slider, or the handle at their side); alignment; where the words sit (`w`: auto, top, middle, bottom, or drag them anywhere: they are drawn gently to the centre line and the thirds, with guides, and `Alt` holds them free); line and letter spacing; and the reference: the translation's initials, the quotation marks, its size. Letters that join (Arabic, Urdu, Hindi, Bengali) are not spaced apart, so their letter spacing is left out.
  - **Style** — the colour of the words (Auto, five inks, or any colour from a hue and lightness field; `k` walks auto, light, dark); the shadow's strength (Auto or your own) and softness; and what lies behind the words: a glow under the lines, a band across the card, a vignette, or the whole picture, as deep as you say (or Auto) and dark, light or the picture's own colour. If your choices leave the words hard to read, the card says so quietly and changes nothing.
  - **Picture** — zoom and where it is cropped (drag it; the wheel, or `+` `−`); brightness, contrast, saturation; a filter (warm, mono, sepia, faded); blur behind the words; and the dove, on or off.

  `↓` `↑` go through a section's controls, `←` `→` change the one in hand, Space chooses, `0` puts it back to automatic, and each section has **Reset to automatic**. `Ctrl+Z` and `Ctrl+Shift+Z` (or `u` and `U`) undo and redo. The look is kept with each picture; the style last used (face, colour, shadow, veil, alignment) is what the next picture you add begins with. The picture's tone, the blur and the shadows are worked by small shaders (`shaders/`), and the PNG is taken from the very items the preview shows, so what is saved is what you see.
- **Never in the way** — the top right of the header always has a minimize button that hides the panel at once; the bar mark brings it back as you left it. In full screen there are two more: back to the card, and close (which also comes back as the card). Esc steps back one thing at a time and then closes.
- **Remembered** — translation, place, highlights, bookmarks, notes, red-letter choice, text size, colours, recent books and card-or-full-screen live in `~/.local/state/omarchy/bible.json`; the day's verse in `bible-daily.json` beside it. Nothing is written until the panel has been opened.

## Scope

This is a companion panel, not a replacement for bible-rs. It keeps the reader, all ten bundled translations, search and the study marks. Parallel columns, compare view, licensed/online translation import, and JSON/Markdown export stay in the native app.

## Keys

`?` shows these in the panel.

| Key | Action |
| --- | --- |
| `Space`, `→`, `l`, `PgDn` | Next page; from the last page, the next chapter |
| `Shift+Space`, `←`, `h`, `PgUp` | Previous page; from the first page, the end of the previous chapter |
| `Home` / `End` | First / last page of the chapter |
| `[` / `]` | Previous / next chapter |
| `{` / `}` | Previous / next book |
| `j` / `k`, `↓` / `↑` | Next / previous verse (the page follows) |
| `1`–`6` | Highlight the selected verse |
| `0` | Clear its highlight |
| `b` | Bookmark / unbookmark |
| `n` | Write a note |
| `y`, `Enter` | Copy verse with reference |
| `i` | Share the selected verse as a card |
| `c` | Library: books and chapters |
| `g` | Go to a reference |
| `/` | Search |
| `d` | Verse of the day |
| `Backspace` | Back to where you were before a jump |
| `t` / `T` | Next translation / list of translations |
| `L` | Language |
| `m` | Toggle Reader's mode (clean prose) |
| `p` / `v` | Toggle paragraphs · verse numbers |
| `r` | Toggle red letters |
| `+` / `-`, `Ctrl` `+` / `Ctrl` `-` | Larger / smaller text |
| `Ctrl` `0` | Text back to 18 px |
| `a` | Text size, colours and reading layout (the Aa in the header) |
| `o` | The Bible's own colours / the Omarchy theme's |
| `s` | Reading activity |
| `f` | Full screen / back to the card |
| `?` | Keys |
| `Esc` | Back one step: a note, a menu, a view, full screen to the card, then close |

On the verse-of-the-day card, Enter reads the verse in context, `a` draws another and Esc dismisses it. In the share view, Enter copies the card image, `s` saves it to Pictures and `t` copies its text; `a` trades the dark card for the artwork one, `p` chooses one of your pictures and `o` any file, `x` (or Delete) removes the one in hand, `z` changes the shape, `w` where the words sit and `k` their ink. `Tab` and `Shift+Tab` (or `1`–`4`) go between the editor's sections, Card, Text, Style and Picture; `↓` `↑` (or `j`) go through the controls of one, `←` `→` (or `h` `l`) change the control in hand (a slider by a step, a choice to the next), Space chooses it and `0` puts it back to automatic. With no control in hand, `←` `→` go through the pictures you have added. `+` `-` size the words in the Text section and bring the picture nearer or back in the others. `Ctrl+Z` undoes and `Ctrl+Shift+Z` (or `Ctrl+Y`) redoes; `u` and `U` do the same. `k` and `↑` are one key to the panel, so `k` changes the ink only while no control is in hand.

On the artwork card the mouse drags the picture to place it and the words to move them, the two handles on the words' box size them and set their width, the wheel zooms the picture (over the words, or with `Ctrl`, it sizes them), and a pinch does the same.

With the mouse: the wheel and the page edges turn pages, `Ctrl` with the wheel (or a pinch on the touchpad) sizes the text, a click selects a verse (and brings up the highlighters, bookmark, note, copy and share), a double click copies it, and the links in the footer go to the previous and next chapter. Middle-clicking the bar mark copies the current reference.

## Privacy

Reading activity is local only. `~/.local/state/omarchy/bible-activity.json` holds:

- local dates (`YYYY-MM-DD`)
- chapter references (`book:chapter`, no names or text)
- per-day counts and all-time chapter/book counts

It never records verse text, notes, searches, translation choices, account IDs, machine identifiers or IP addresses, and the plugin makes no network requests. Turn tracking off in the activity view, or set `DO_NOT_TRACK=1` in the shell environment. Existing history is kept.

## Remove

```bash
omarchy plugin remove sero.bible
```

The plugin writes only `bible.json`, `bible-activity.json` and `bible-daily.json` in `~/.local/state/omarchy/sero.bible/`, the pictures you chose for artwork cards in `art/` beside them, and share cards in `~/.cache/omarchy-bible/` (and in your Pictures folder, when you save one); `pictures/` in there holds only links to the pictures the image picker last offered, and the picker keeps its previews of them in `~/.cache/omarchy/image-selector/`. Both directories are private to you (mode 0700, files 0600); a version before 2.0 kept the three files directly in `~/.local/state/omarchy/`, and the first start of 2.0 moves them. Remove those directories too if you want to forget highlights, notes, bookmarks and reading history.

## Dependencies

None at runtime. Everything the panel reads is committed: the ten translation JSON files, the fonts (Literata, Cormorant Garamond, Newsreader, Inter, Pinyon Script), the compiled shaders, and the QML. The artwork card scales the pictures you add with ImageMagick's `magick` where it is present (without it a picture is copied as it is and scaled as it is drawn), and asks for them with Omarchy's own `omarchy-menu-images` and `omarchy-file-select`. `python3` with `zstandard` plus `curl` are only needed to rebuild the text from bible-rs's `.bbl` sources.

## Data

`data/<id>.json` holds one translation: a `books` list (`[id, name, abbr, chapters, firstChapter, source]`) and a flat `chapters` array in that book order. The original seven 66-book translations come from bible-rs's pinned `.bbl` files via `tools/build_data.py`, which keeps the paragraph, poetry and character-span marks and rewrites byte offsets to QML string indices. The three extended translations come from `tools/build_extras.py` (KJVA and APOC) and `tools/build_gnostic.py` (GNOS):

- **KJVA** — the eBible.org King James Version + Apocrypha USFM, with the bundled KJV text for the 66 shared books.
- **APOC** — 3 and 4 Maccabees, the Letter of Jeremiah and Psalm 151 from Brenton's Septuagint, plus 1 Enoch and Jubilees in R. H. Charles's 1913 translation. `tools/usfm.py` converts the USFM.
- **GNOS** — the eleven Gnostic Gospels in public-domain translations by Mark M. Mattison and Samuel Zinner: Mary and Judas from the [gnostic-gospels reading edition](https://github.com/sybil-solutions/gnostic-gospels) wiki, the rest from Mattison's pages at luminescence-llc.net and from Other Gospels. `tools/build_gnostic.py` converts them; every translation and its public-domain dedication is listed in [LICENSES.md](LICENSES.md).

To refresh everything:

```bash
tools/fetch_sources.sh   # the seven bible-rs translations
tools/fetch_extras.sh    # KJVA, Brenton and Charles
tools/fetch_gnostic.sh   # the Gnostic Gospels
```

The generated files are committed so installing the plugin needs no Python, Rust or network. See [LICENSES.md](LICENSES.md) for every translation notice and the OFL of Literata, Cormorant Garamond, Newsreader, Inter and Pinyon Script.

## Canon

The panel knows 97 books. A translation carries only the books it actually prints, so the library is per-translation: 66 in the seven classic translations, 80 in KJVA, 6 in APOC, and 11 in GNOS. Book ids are stable across translations (`tob`, `sir`, `1en`), which is what highlights, notes, bookmarks and reading history are keyed on, so switching translations keeps your place and your marks. Books a translation does not carry stay visible in the library with the translation that can open them.

## Gnostic Gospels

The eleven texts sit in their own group at the end of the library, after the pseudepigrapha: Thomas, Mary, Truth, the Apocryphon of John, Philip, Judas, the Hypostasis of the Archons, On the Origin of the World, the Thunder Perfect Mind, the Dialogue of the Savior and the Gospel of the Egyptians. Each is one chapter. Thomas keeps its numbered sayings and the Apocryphon its numbered sections; Mary and Judas keep their manuscript page numbers as headings; the other texts read a paragraph (in Thunder, a stanza) to a verse under the translators' section titles.

All eleven translations are in the public domain: Mark M. Mattison's Thomas, Mary, Truth, Philip and Judas, and Samuel Zinner's translations, edited by Mattison, of the rest. [LICENSES.md](LICENSES.md) quotes each dedication and gives its source.

## Layout

```
manifest.json        plugin manifest (bar-widget)
ReaderPanel.qml      bar mark, panel, state files, keys: the one reader
Pages.qml            a chapter set as pages: rows, page breaks, spread, selection
Library.qml          books by canon section, filter, chapter grid, recents
Splash.qml           verse of the day: the words, the veil, the way in
Emergence.qml        the field behind it, one item a point
Emergence.js         its simulations: fireflies, flocking, motes
Daystar.qml          the glyph of the verse of the day
Dove.qml             the app's mark: the dove
SearchView.qml       search
ActivityView.qml     reading activity and the tracking switch
ShareView.qml        the share page: the card, what it is made of, and the ways to take it
ShareCard.qml        the dark card
ArtCard.qml          the artwork card: the verse over a picture of your own
ArtCard.js           how it is set and kept readable, and the look the editor changes (the website's web/app/share.js)
EditSlider.qml       a slider of the card editor, with its Auto and − +
HuePicker.qml        the field a colour of your own is picked from
shaders/             the picture's tone, the blur behind the words and the shadows (GLSL; each .qsb is its .frag through Qt's `qsb --qt6`)
KeysView.qml         the key table
TranslationMenu.qml  translation list
TypeMenu.qml         the Aa popover: text size, colours and reading layout
Theme.qml            the tones: the website's palette, or the bar's theme
Caps.qml, Pill.qml   small-caps label and header pill
Model.js             canon, reference parser, chapter flow and pagination, library rows, search, state migration
spacer.png           one transparent pixel that pads the verse-number column
data/*.json          ten translations, all public domain
fonts/               Literata, and Cormorant Garamond, Newsreader, Inter and Pinyon Script for the artwork card (all OFL)
test/                node --test test/
tools/               source fetch and .bbl / USFM / Markdown → JSON converters
```

## License

MIT for the plugin code. Scripture is public domain as stated in [LICENSES.md](LICENSES.md); Literata, Cormorant Garamond, Newsreader, Inter and Pinyon Script are OFL.

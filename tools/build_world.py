#!/usr/bin/env python3
"""Build the non-English translations from eBible.org USFM.

Each translation is the 66-book Bible in the language's own words: the book
names and short titles come from the USFM headers (\\toc2, \\toc3, \\h), so the
library, references and search read in that language. The verse text goes
through the same USFM reader as KJVA. The Vulgate is the one exception: it
prints its deuterocanon, with the additions to Esther and Daniel inside those
books, as the Clementine edition sets them.

Usage:
    tools/fetch_world.sh            # downloads into .sources/world, then runs this
    python3 tools/build_world.py .sources/world data
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from build_extras import CANON
from usfm import parse_book

# id, eBible id, abbreviation, name (in its language), language code, language
# (in English), language (in itself), direction, licence, copyright line.
WORLD = [
    ("cuvs", "cmn-cu89s", "CUV", "和合本（简体）", "zh", "Chinese", "中文", "ltr",
     "Public domain", "Chinese Union Version, simplified script (1919). Public domain."),
    ("hiirv", "hin2017", "IRV-HI", "इंडियन रिवाइज्ड वर्जन", "hi", "Hindi", "हिन्दी", "ltr",
     "CC BY-SA 4.0", "Indian Revised Version (Hindi) © 2017, 2018, 2019 Bridge Connectivity Solutions. CC BY-SA 4.0."),
    ("rv1909", "spaRV1909", "RV1909", "Reina-Valera 1909", "es", "Spanish", "Español", "ltr",
     "Public domain", "Santa Biblia, Reina-Valera (1909). Public domain."),
    ("svd", "arb-vd", "SVD", "ترجمة فان دايك", "ar", "Arabic", "العربية", "rtl",
     "Public domain", "Arabic Van Dyck (Smith & Van Dyck, 1865). Public domain."),
    ("lsg", "fraLSG", "LSG", "Louis Segond 1910", "fr", "French", "Français", "ltr",
     "Public domain", "La Bible, Louis Segond (1910). Public domain."),
    ("bnirv", "benirv", "IRV-BN", "ইন্ডিয়ান রিভাইজড ভার্সন", "bn", "Bengali", "বাংলা", "ltr",
     "CC BY-SA 4.0", "Indian Revised Version (Bengali) © 2018, 2019 Bridge Connectivity Solutions. CC BY-SA 4.0."),
    ("blivre", "porbr2018", "BLIVRE", "Bíblia Livre", "pt", "Portuguese", "Português", "ltr",
     "CC BY 3.0 BR", "Bíblia Livre © 2018 Diego Santos, Mario Sérgio e Marco Teles. CC BY 3.0 Brasil."),
    ("synod", "russyn", "SYNOD", "Синодальный перевод", "ru", "Russian", "Русский", "ltr",
     "Public domain", "Russian Synodal Translation (1876). Public domain."),
    ("ayt", "indayt", "AYT", "Alkitab Yang Terbuka", "id", "Indonesian", "Bahasa Indonesia", "ltr",
     "CC BY-NC-SA", "Alkitab Yang Terbuka © 2011–2024 YLSA-AYT. Non-commercial use, CC BY-NC-SA."),
    ("urgv", "urdgvu", "UGV", "اردو جیو ورژن", "ur", "Urdu", "اردو", "rtl",
     "CC BY-NC-ND 4.0", "Urdu Geo Version © 2019. CC BY-NC-ND 4.0: text shared unaltered, not for sale."),
    # Korean (1910, eBible "kor") is left out: its 1 Peter stops at 4:14.
    ("lut1912", "deu1912", "LUT1912", "Lutherbibel 1912", "de", "German", "Deutsch", "ltr",
     "Public domain", "Lutherbibel (1912). Public domain."),
    ("ubg", "polubg", "UBG", "Uwspółcześniona Biblia Gdańska", "pl", "Polish", "Polski", "ltr",
     "CC BY-ND 4.0", "Uwspółcześniona Biblia Gdańska © 2018 Fundacja Wrota Nadziei. CC BY-ND 4.0: text shared unaltered."),
    ("vulg", "latVUC", "VULG", "Vulgata Clementina", "la", "Latin", "Latina", "ltr",
     "Public domain", "Vulgata Clementina (1598). Public domain. Text from eBible.org latVUC."),
]

# What the Vulgate adds to the 66 books. eBible's latVUC keeps the additions to
# Esther and Daniel inside those books (Esther 16 chapters, Daniel 14, Baruch 6),
# so these seven books are the whole of its deuterocanon.
DEUTERO = [
    ("tob", "Tobit", "Tob", 14), ("jdt", "Judith", "Jdt", 16),
    ("wis", "Wisdom of Solomon", "Wis", 19), ("sir", "Ecclesiasticus", "Sir", 51),
    ("bar", "Baruch", "Bar", 6), ("1ma", "1 Maccabees", "1 Ma", 16),
    ("2ma", "2 Maccabees", "2 Ma", 15),
]

# eBible's simplified CUV leaves a space where a rare character in a name did
# not survive (以弗 for 以弗仑). The traditional edition has them; a gap is
# filled from it, converted to simplified, where the two verses line up.
FILLS = {"cuvs": "cmn-cu89t"}
GAP = re.compile(r"(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])")

MARKER = re.compile(r"^\\(h|toc1|toc2|toc3)\s+(.+?)\s*$", re.M)


def find_book(root: Path, code: str) -> Path:
    matches = sorted(p for p in root.glob("*.usfm") if re.match(rf"^\d+-{code}", p.name))
    if len(matches) != 1:
        raise SystemExit(f"{root.name}: want one USFM file for {code}, found {len(matches)}")
    return matches[0]


def titles(text: str, fallback: str) -> tuple[str, str]:
    found = {key: value.strip() for key, value in MARKER.findall(text)}
    name = found.get("toc2") or found.get("h") or found.get("toc1") or fallback
    abbr = found.get("toc3") or ""
    # Some editions fill toc3 with a code or with the full name; keep a short title only.
    if not abbr or len(abbr) > len(name) or abbr.upper() == abbr and abbr.isascii() and len(abbr) == 3:
        abbr = name
    return name, abbr


def fill_gaps(src: Path, tid: str, book_id: str, chapters) -> tuple[int, int]:
    """Fill dropped characters from the fill edition. Returns (filled, left)."""
    other = FILLS.get(tid)
    if not other:
        return 0, 0
    import opencc  # only needed for this one edition
    convert = opencc.OpenCC("t2s")
    text = find_book(src / other, book_id.upper()).read_text(encoding="utf-8-sig")
    theirs, _ = parse_book(text)
    filled = left = 0
    for number, chapter in enumerate(chapters):
        if number >= len(theirs):
            break
        by_verse = {verse[0]: verse[2] for verse in theirs[number]}
        for verse in chapter:
            gaps = [m.start() for m in GAP.finditer(verse[2]) if verse[2][m.end()] != "神"]
            if not gaps:
                continue
            source = convert.convert(by_verse.get(verse[0], ""))
            body = list(verse[2])
            for at in gaps:
                # The two editions agree character for character around the gap.
                if (len(source) == len(body) and source[at - 1] == body[at - 1]
                        and "\u3400" <= source[at] <= "\u9fff"):
                    body[at] = source[at]
                    filled += 1
                else:
                    left += 1
            verse[2] = "".join(body)
            left -= close_gaps(verse)
    return filled, left


def close_gaps(verse) -> int:
    """Drop the spaces still left between two Chinese characters: stray ones in
    the source (你 们) and ones before a nested marker (名叫 亚当). The space
    before 神 is the edition's honorific and stays. Returns how many went."""
    cut = [m.start() for m in GAP.finditer(verse[2]) if verse[2][m.end()] != "神"]
    for at in reversed(cut):
        verse[2] = verse[2][:at] + verse[2][at + 1:]
        for mark in verse[3]:
            if mark[0] > at:
                mark[0] -= 1
        for span in verse[4]:
            if span[0] > at:
                span[0] -= 1
            if span[1] > at:
                span[1] -= 1
    return len(cut)


def build(src: Path, row) -> dict:
    tid, ebible, abbrev, name, lang, lang_en, lang_own, direction, licence, copyright_line = row
    root = src / ebible
    books, chapters = [], []
    filled = left = 0
    canon = CANON[:39] + DEUTERO + CANON[39:] if tid == "vulg" else CANON
    for book in canon:
        book_id = book[0]
        text = find_book(root, book_id.upper()).read_text(encoding="utf-8-sig")
        own_name, own_abbr = titles(text, book[1])
        parsed, first = parse_book(text)
        if not any(parsed):
            raise SystemExit(f"{tid}: no verses parsed for {book_id}")
        done, missed = fill_gaps(src, tid, book_id, parsed)
        filled, left = filled + done, left + missed
        books.append([book_id, own_name, own_abbr, len(parsed), first, ""])
        chapters.extend(parsed)
    if filled or left:
        print(f"{tid}: filled {filled} dropped characters from {FILLS[tid]}, {left} left")
    return {
        "schema": 2,
        "id": tid,
        "abbrev": abbrev,
        "name": name,
        "language": lang,
        "languageName": lang_en,
        "languageNative": lang_own,
        "direction": direction,
        "license": licence,
        "copyright": copyright_line,
        "books": books,
        "chapters": chapters,
    }


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    src, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    canon_counts = {book[0]: book[3] for book in CANON}
    written = []
    for row in WORLD:
        data = build(src, row)
        out = out_dir / f"{data['id']}.json"
        out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        verses = sum(len(chapter) for chapter in data["chapters"])
        odd = [f"{b[0]}={b[3]}" for b in data["books"] if canon_counts.get(b[0], b[3]) != b[3]]
        print(f"{out.name:13} {out.stat().st_size / 1_000_000:5.2f} MB {verses:>6} verses  "
              f"{data['languageName']:<11}{'  chapters differ: ' + ', '.join(odd) if odd else ''}")
        written.append(data)

    index_path = out_dir / "index.json"
    index = {"schema": 2, "translations": []}
    if index_path.exists():
        try:
            index = json.loads(index_path.read_text(encoding="utf-8"))
        except ValueError:
            pass
    ids = {data["id"] for data in written}
    rows = [row for row in index.get("translations", []) if row.get("id") not in ids]
    rows += [{"id": d["id"], "abbrev": d["abbrev"], "name": d["name"], "language": d["language"],
              "books": len(d["books"])} for d in written]
    index_path.write_text(json.dumps({"schema": 2, "translations": rows}, ensure_ascii=False,
                                     separators=(",", ":")), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

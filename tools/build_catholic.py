#!/usr/bin/env python3
"""Build both Catholic editions from the eBible USFM archives in .sources/."""
import json
import re
from pathlib import Path
from zipfile import ZipFile

from build_extras import CANON_IDS
from build_world import titles
from usfm import parse_book

ROOT = Path(__file__).resolve().parents[1]
# Catholic reading order. The text and versification come from each edition.
BOOKS = ("gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh tob jdt est "
         "1ma 2ma job psa pro ecc sng wis sir isa jer lam bar ezk dan hos jol amo oba jon "
         "mic nam hab zep hag zec mal").split() + CANON_IDS[39:]
EDITIONS = [
    ("dra", "engDRA", "DRA", "Douay–Rheims 1899 American Edition",
     "Translated from the Latin Vulgate. English College, Douai. Public domain."),
    ("webc", "eng-web-c", "WEB-C", "World English Bible Catholic Edition",
     "Public domain. World English Bible is a trademark of eBible.org."),
]


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build(tid, source, abbrev, name, credit):
    books, chapters = [], []
    # ESG and DAG are the whole Greek books, including their additions.
    codes = {"est": "ESG", "dan": "DAG"} if tid == "webc" else {}
    with ZipFile(ROOT / ".sources" / f"{source}.zip") as archive:
        files = {}
        for member in archive.namelist():
            if member.endswith(".usfm"):
                text = archive.read(member).decode("utf-8-sig")
                code = text.splitlines()[0].split()[1]
                if code in files:
                    raise ValueError(f"{source}: duplicate book {code}")
                files[code] = text
        for book in BOOKS:
            text = files.pop(codes.get(book, book.upper()))
            title, short = titles(text, book)
            # A speaker before a verse belongs to its heading. Within a verse
            # the same label introduces the next line of dialogue.
            text = re.sub(r"(?m)^\\sp ([^\n]+)(?=\n(?:\\q\d* *\n)*\\v )", r"\\r \1", text)
            parsed, first = parse_book(text)
            chapter_numbers = [int(n) for n in re.findall(r"(?m)^\\c (\d+)", text)]
            if chapter_numbers != list(range(1, len(parsed) + 1)):
                raise ValueError(f"{source}/{book}: missing or reordered chapter")
            books.append([book, title, short, len(parsed), first, ""])
            chapters.extend(parsed)
        if files.keys() - {"FRT"}:
            raise ValueError(f"{source}: unhandled books {list(files)}")
    return dict(schema=2, id=tid, abbrev=abbrev, name=name, language="en",
                license="Public domain", copyright=f"{credit} https://ebible.org/{source}/",
                books=books, chapters=chapters)


if __name__ == "__main__":
    index_path = ROOT / "data/index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    ids = {row[0] for row in EDITIONS}
    rows = [row for row in index["translations"] if row["id"] not in ids]
    for edition in EDITIONS:
        data = build(*edition)
        write(ROOT / "data" / f"{data['id']}.json", data)
        rows.append({key: data[key] for key in ("id", "abbrev", "name", "language")} |
                    {"books": len(data["books"])})
    index["translations"] = rows
    write(index_path, index)

#!/usr/bin/env bash
# Refresh the two English Catholic editions from eBible.org.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .sources
for id in engDRA eng-web-c; do
  curl -fsSL "https://ebible.org/Scriptures/${id}_usfm.zip" -o ".sources/$id.zip"
done
python3 tools/build_catholic.py

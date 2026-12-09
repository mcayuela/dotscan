#!/usr/bin/env python3
"""Genera server/lexicon/{ca,es,en}.txt (paraules per ordre de freqüència) amb `wordfreq`.

    pip install wordfreq && python scripts/build_lexicon.py
"""
import re
from pathlib import Path

from wordfreq import top_n_list

N = 150_000
ALPHABET = {
    "ca": "abcdefghijklmnopqrstuvwxyzàèéíòóúïüç·",
    "es": "abcdefghijklmnopqrstuvwxyzáéíóúüñ",
    "en": "abcdefghijklmnopqrstuvwxyz",
}
out = Path(__file__).resolve().parent.parent / "server" / "lexicon"
for lang, alphabet in ALPHABET.items():
    ok = re.compile(f"^[{re.escape(alphabet)}]+$")
    words, seen = [], set()
    for w in top_n_list(lang, N * 2):
        w = w.lower()
        if ok.match(w) and w not in seen and not w.startswith("·") and not w.endswith("·"):
            seen.add(w)
            words.append(w)
        if len(words) >= N:
            break
    (out / f"{lang}.txt").write_text("\n".join(words) + "\n", encoding="utf-8")
    print(lang, len(words))

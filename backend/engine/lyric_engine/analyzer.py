"""Deterministic lyric diagnostics for Vietnamese (and other space-delimited) text.

Counts are whitespace tokens, which equals syllables for standard Vietnamese
orthography. Rhyme tails strip the initial consonant and tone mark of the final
syllable (vần), so "mình" / "tình" / "linh" share the tail "inh". This is an
orthographic heuristic, not a phonetic or literary judgement.
"""

from __future__ import annotations

import re
import unicodedata
from collections import defaultdict
from typing import Any

# Combining marks for the five Vietnamese tones (grave, acute, tilde, hook, dot below)
TONE_MARKS = {
    "̀": "huyền",
    "́": "sắc",
    "̃": "ngã",
    "̉": "hỏi",
    "̣": "nặng",
}
BANG_TONES = {"ngang", "huyền"}  # level tones; the rest are "trắc" (oblique)

# Longest first so "ngh" wins over "ng" and "n".
INITIALS = sorted(
    [
        "ngh",
        "ng",
        "nh",
        "ch",
        "gh",
        "gi",
        "kh",
        "ph",
        "th",
        "tr",
        "qu",
        "b",
        "c",
        "d",
        "đ",
        "g",
        "h",
        "k",
        "l",
        "m",
        "n",
        "p",
        "r",
        "s",
        "t",
        "v",
        "x",
        "f",
        "j",
        "w",
        "z",
    ],
    key=len,
    reverse=True,
)
VOWELS = set("aăâeêioôơuưy")

SECTION_RE = re.compile(
    r"^\s*(?:\[(?P<b>[^\]]+)\]|\((?P<p>[^)]+)\)|#+\s*(?P<h>.+)|(?P<w>(?:verse|hook|chorus|bridge|intro|outro|pre[- ]?chorus|"
    r"điệp khúc|dk|đk|phiên khúc|pk|rap|drop|interlude|tag)(?:\s*\d+)?)\s*:?)\s*$",
    re.IGNORECASE,
)
PUNCT_RE = re.compile(r"[^\ẁ-ͯ]+", re.UNICODE)


def clean_token(token: str) -> str:
    return PUNCT_RE.sub("", unicodedata.normalize("NFC", token)).lower()


def tokenize(line: str) -> list[str]:
    return [t for t in (clean_token(w) for w in line.split()) if t]


def tone_of(syllable: str) -> str:
    for ch in unicodedata.normalize("NFD", syllable):
        if ch in TONE_MARKS:
            return TONE_MARKS[ch]
    return "ngang"


def strip_tone(syllable: str) -> str:
    decomposed = unicodedata.normalize("NFD", syllable)
    return unicodedata.normalize("NFC", "".join(c for c in decomposed if c not in TONE_MARKS))


def rhyme_tail(syllable: str) -> str:
    """Return the rime (vần) of a syllable without tone, e.g. ``thương`` -> ``ương``."""
    s = strip_tone(clean_token(syllable))
    if not s:
        return ""
    for ini in INITIALS:
        if s.startswith(ini) and len(s) > len(ini):
            rest = s[len(ini) :]
            # "gi" + consonant (e.g. "gìn") keeps the i as the vowel; "qu" is treated as an initial.
            if ini == "gi" and rest[0] not in VOWELS:
                return s[1:]
            return rest
    return s


def parse_sections(text: str) -> list[dict]:
    sections: list[dict] = []
    current: dict[str, Any] = {"name": "Untitled", "lines": []}
    for raw in text.replace("\r\n", "\n").split("\n"):
        line = raw.strip()
        if not line:
            continue
        m = SECTION_RE.match(line)
        if m:
            if current["lines"] or sections:
                sections.append(current)
            name = next(g for g in m.groups() if g)
            current = {"name": name.strip().rstrip(":"), "lines": []}
            continue
        current["lines"].append(line)
    if current["lines"] or not sections:
        sections.append(current)
    return [s for s in sections if s["lines"]] or sections[:1]


def analyze_lyrics(text: str, deviation_threshold: float = 0.35) -> dict:
    if text is None:
        raise ValueError("text is required")
    if len(text) > 50_000:
        raise ValueError("lyrics must be under 50,000 characters")
    sections_raw = parse_sections(text)
    sections = []
    all_lines = []
    ending_counts: dict[str, list[int]] = defaultdict(list)
    tail_groups: dict[str, list[int]] = defaultdict(list)
    line_no = 0
    for sec in sections_raw:
        lines_out = []
        for line in sec["lines"]:
            tokens = tokenize(line)
            ending = tokens[-1] if tokens else ""
            tail = rhyme_tail(ending) if ending else ""
            tone = tone_of(ending) if ending else None
            entry = {
                "index": line_no,
                "text": line,
                "syllables": len(tokens),
                "ending": ending,
                "rhyme_tail": tail,
                "tone": tone,
                "tone_class": None if tone is None else ("bằng" if tone in BANG_TONES else "trắc"),
            }
            if ending:
                ending_counts[ending].append(line_no)
            if tail:
                tail_groups[tail].append(line_no)
            lines_out.append(entry)
            all_lines.append(entry)
            line_no += 1
        counts = [l["syllables"] for l in lines_out]
        mean = sum(counts) / len(counts) if counts else 0.0
        for l in lines_out:
            l["deviation"] = round((l["syllables"] - mean) / mean, 3) if mean else 0.0
            l["flag"] = abs(l["deviation"]) > deviation_threshold
        tails_in_section = [l["rhyme_tail"] for l in lines_out if l["rhyme_tail"]]
        rhymed = sum(
            1
            for i, t in enumerate(tails_in_section)
            if t in tails_in_section[:i] + tails_in_section[i + 1 :]
        )
        sections.append(
            {
                "name": sec["name"],
                "line_count": len(lines_out),
                "syllables_total": sum(counts),
                "syllables_mean": round(mean, 2),
                "syllables_min": min(counts) if counts else 0,
                "syllables_max": max(counts) if counts else 0,
                "rhyme_density": round(rhymed / len(tails_in_section), 3)
                if tails_in_section
                else 0.0,
                "lines": lines_out,
            }
        )

    syl = [l["syllables"] for l in all_lines]
    hints = []
    for l in all_lines:
        if l["flag"]:
            direction = "longer" if l["deviation"] > 0 else "shorter"
            hints.append(
                f"Line {l['index'] + 1} is {abs(l['deviation']) * 100:.0f}% {direction} than its section average ({l['syllables']} syllables)."
            )
    repeated = {w: idx for w, idx in ending_counts.items() if len(idx) >= 2}
    for w, idx in sorted(repeated.items(), key=lambda kv: -len(kv[1]))[:5]:
        if len(idx) >= 3:
            hints.append(
                f"The word '{w}' ends {len(idx)} lines; intentional hooks are fine, otherwise vary it."
            )
    tones = [l["tone_class"] for l in all_lines if l["tone_class"]]
    if tones and len(tones) >= 4:
        share = tones.count("bằng") / len(tones)
        if share > 0.85 or share < 0.15:
            hints.append(
                "Line endings are almost all the same tone class (bằng/trắc); mixing them adds melodic contrast."
            )

    return {
        "summary": {
            "sections": len(sections),
            "lines": len(all_lines),
            "syllables_total": sum(syl),
            "syllables_mean": round(sum(syl) / len(syl), 2) if syl else 0.0,
            "syllables_min": min(syl) if syl else 0,
            "syllables_max": max(syl) if syl else 0,
            "unique_endings": len(ending_counts),
        },
        "sections": sections,
        "repeated_endings": [
            {"word": w, "lines": [i + 1 for i in idx]}
            for w, idx in sorted(repeated.items(), key=lambda kv: -len(kv[1]))
        ],
        "rhyme_groups": [
            {"tail": t, "lines": [i + 1 for i in idx]}
            for t, idx in sorted(tail_groups.items(), key=lambda kv: (-len(kv[1]), kv[0]))
            if len(idx) >= 2
        ],
        "hints": hints,
        "method": "whitespace syllable count + orthographic rhyme tail (initial consonant and tone removed)",
    }

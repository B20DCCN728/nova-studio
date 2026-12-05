from engine.lyric_engine.analyzer import (
    analyze_lyrics,
    parse_sections,
    rhyme_tail,
    tokenize,
    tone_of,
)

SAMPLE = """[Verse 1]
Đêm nay phố vắng chẳng còn ai bên mình
Ngồi đếm từng giọt mưa rơi trên hiên tình
Em đi rồi

[Hook]
Không còn ai ở lại
Không còn ai ở lại
"""


def test_tokenize_strips_punctuation():
    assert tokenize("Em ơi, đừng đi!") == ["em", "ơi", "đừng", "đi"]


def test_rhyme_tail_vietnamese():
    assert rhyme_tail("thương") == "ương"
    assert rhyme_tail("nghiêng") == "iêng"
    assert rhyme_tail("Mình,") == rhyme_tail("tình") == "inh"
    assert rhyme_tail("giữa") == "ưa"
    assert rhyme_tail("gì") == "i"
    assert rhyme_tail("lại") == "ai"
    assert rhyme_tail("đường") == "ương"


def test_tone_detection():
    assert tone_of("ma") == "ngang"
    assert tone_of("mà") == "huyền"
    assert tone_of("má") == "sắc"
    assert tone_of("mả") == "hỏi"
    assert tone_of("mã") == "ngã"
    assert tone_of("mạ") == "nặng"


def test_sections_parsed():
    secs = parse_sections(SAMPLE)
    assert [s["name"] for s in secs] == ["Verse 1", "Hook"]
    assert parse_sections("Điệp khúc:\nmột hai")[0]["name"] == "Điệp khúc"


def test_analysis_summary_and_hints():
    r = analyze_lyrics(SAMPLE)
    assert r["summary"]["sections"] == 2
    assert r["summary"]["lines"] == 5
    v = r["sections"][0]
    assert [l["syllables"] for l in v["lines"]] == [9, 9, 3]
    assert v["lines"][2]["flag"] is True
    groups = {g["tail"]: g["lines"] for g in r["rhyme_groups"]}
    assert groups["inh"] == [1, 2]
    assert groups["ai"] == [4, 5]
    assert {"word": "lại", "lines": [4, 5]} in r["repeated_endings"]
    assert any("Line 3" in h for h in r["hints"])


def test_untagged_text():
    r = analyze_lyrics("một hai ba\nbốn năm sáu")
    assert r["sections"][0]["name"] == "Untitled"
    assert r["summary"]["syllables_total"] == 6

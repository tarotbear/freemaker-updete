#!/usr/bin/env python3
"""사용자 확정 카드 뜻(txt 2개)을 앱용 web/js/cards-data.js로 변환한다.

원문 키워드는 글자 하나 바꾸지 않고 그대로 옮긴다. 쉼표로만 나누되
괄호 안의 쉼표는 나누지 않는다.
실행: python3 tools/build_cards.py
"""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
MAJOR = ROOT / "data" / "tarot_major_reviewed_20261204.txt"
MINOR = ROOT / "data" / "tarot_minor_reviewed_20261204.txt"
OUT = ROOT / "web" / "js" / "cards-data.js"

MAJOR_EN = [
    "The Fool", "The Magician", "The High Priestess", "The Empress", "The Emperor",
    "The Hierophant", "The Lovers", "The Chariot", "Strength", "The Hermit",
    "Wheel of Fortune", "Justice", "The Hanged Man", "Death", "Temperance",
    "The Devil", "The Tower", "The Star", "The Moon", "The Sun", "Judgement", "The World",
]
ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII",
         "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"]
SUITS = {  # 한글 이름 -> (코드, 영문, 원소)
    "완즈": ("w", "Wands", "불"),
    "컵": ("c", "Cups", "물"),
    "소드": ("s", "Swords", "공기"),
    "펜타클": ("p", "Pentacles", "흙"),
}
RANKS = {"에이스": 1, "페이지": 11, "나이트": 12, "퀸": 13, "킹": 14}
RANK_EN = {1: "Ace", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven",
           8: "Eight", 9: "Nine", 10: "Ten", 11: "Page", 12: "Knight", 13: "Queen", 14: "King"}


def split_keywords(text):
    out, buf, depth = [], "", 0
    for ch in text:
        if ch in "(（":
            depth += 1
        elif ch in ")）":
            depth = max(0, depth - 1)
        if ch == "," and depth == 0:
            if buf.strip():
                out.append(buf.strip())
            buf = ""
        else:
            buf += ch
    if buf.strip():
        out.append(buf.strip())
    return out


def parse_blocks(path):
    """빈 줄로 나뉜 카드 블록을 (제목줄, {필드}) 로 돌려준다."""
    lines = path.read_text(encoding="utf-8").splitlines()
    blocks, cur = [], None
    head_re = re.compile(r"^(.+?) \(PDF (\d+)p\)$")
    for line in lines:
        line = line.rstrip()
        m = head_re.match(line)
        if m:
            cur = {"title": m.group(1), "page": int(m.group(2)), "fields": {}}
            blocks.append(cur)
            continue
        if cur is None or not line:
            continue
        key, _, val = line.partition(":")
        cur["fields"][key.strip()] = val.strip()
    return blocks


def card_from_block(b, base):
    f = b["fields"]
    card = dict(base)
    card["page"] = b["page"]
    card["up"] = split_keywords(f["정방향"])
    card["rev"] = split_keywords(f["역방향"])
    if "역방향(부정적 해석 시)" in f:
        card["revNeg"] = split_keywords(f["역방향(부정적 해석 시)"])
    if "검수 메모" in f:
        card["note"] = f["검수 메모"]
    unknown = set(f) - {"정방향", "역방향", "역방향(부정적 해석 시)", "검수 메모"}
    if unknown:
        raise SystemExit(f"알 수 없는 항목 {unknown} in {b['title']}")
    return card


def main():
    cards = []
    for b in parse_blocks(MAJOR):
        m = re.match(r"^(\d\d)\. (.+)$", b["title"])
        n = int(m.group(1))
        cards.append(card_from_block(b, {
            "id": f"m{n:02d}", "arcana": "major", "suit": "major", "num": n,
            "roman": ROMAN[n], "ko": m.group(2), "en": MAJOR_EN[n],
            "img": f"img/cards/m{n:02d}.webp",
        }))
    for b in parse_blocks(MINOR):
        suit_ko, rank_ko = b["title"].split(" ", 1)
        code, suit_en, element = SUITS[suit_ko]
        n = RANKS.get(rank_ko) or int(rank_ko)
        cards.append(card_from_block(b, {
            "id": f"{code}{n:02d}", "arcana": "minor", "suit": code, "suitKo": suit_ko,
            "element": element, "num": n, "ko": b["title"],
            "en": f"{RANK_EN[n]} of {suit_en}", "img": f"img/cards/{code}{n:02d}.webp",
        }))
    ids = [c["id"] for c in cards]
    assert len(cards) == 78 and len(set(ids)) == 78, (len(cards), len(set(ids)))
    OUT.write_text(
        "// 자동 생성 파일: tools/build_cards.py 로 만든다. 직접 고치지 말고 data/*.txt 를 고칠 것.\n"
        "// 출처: 사용자 확정 키워드 (타로교재1 메이저, 타로교안 마이너편)\n"
        "export const CARDS = Object.freeze(" + json.dumps(cards, ensure_ascii=False, indent=1) + ");\n",
        encoding="utf-8")
    print(f"{len(cards)}장 저장 → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

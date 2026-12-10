# -*- coding: utf-8 -*-
"""data.js를 만들고 index.html의 문제 수·예시 목록을 갱신한다.

    python3 tools/build.py
"""
import html
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

import content  # noqa: E402

CHO = list("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ")
HANGUL_START, HANGUL_END = 0xAC00, 0xD7A3


def choseong(text):
    """한글 음절을 초성으로 바꾼다. 한글이 아닌 글자는 그대로 둔다."""
    out = []
    for ch in text:
        code = ord(ch)
        if HANGUL_START <= code <= HANGUL_END:
            out.append(CHO[(code - HANGUL_START) // 588])
        else:
            out.append(ch)
    return "".join(out)


def check(theme):
    qs = theme["questions"]
    if len(qs) < 10:
        raise SystemExit("%s 주제의 문제가 10개 미만입니다." % theme["id"])
    answers = [q["a"] for q in qs]
    if len(answers) != len(set(answers)):
        dup = sorted(set(a for a in answers if answers.count(a) > 1))
        raise SystemExit("%s 주제에 중복 정답: %s" % (theme["id"], ", ".join(dup)))
    for q in qs:
        a = q["a"]
        if not a or " " in a:
            raise SystemExit("%s 주제의 정답이 비었거나 띄어쓰기가 있습니다: %r" % (theme["id"], a))
        if not re.fullmatch(r"[가-힣A-Za-z0-9·]+", a):
            raise SystemExit("%s 주제의 정답에 쓸 수 없는 글자: %r" % (theme["id"], a))
        if not q.get("h"):
            raise SystemExit("%s 주제의 '%s' 힌트가 없습니다." % (theme["id"], a))
        if len(a) < 2 or len(a) > 26:
            raise SystemExit("%s 주제의 정답 길이가 2~26자가 아닙니다: %s" % (theme["id"], a))


def build():
    themes = []
    seen = {}
    for th in content.THEMES:
        check(th)
        qs = []
        for q in th["questions"]:
            a = q["a"]
            if a in seen:
                print("WARNING: '%s'가 %s와 %s 주제에 모두 있습니다." % (a, seen[a], th["id"]))
            seen[a] = th["id"]
            qs.append({
                "a": a,
                "c": choseong(a),
                "n": len(a),
                "f": a[0],
                "h": q["h"],
            })
        themes.append({
            "id": th["id"],
            "label": th["label"],
            "emoji": th["emoji"],
            "accent": th["accent"],
            "accentSoft": th["accent_soft"],
            "desc": th["desc"],
            "questions": qs,
        })

    data = {
        "key": content.SITE_KEY,
        "storageKey": content.STORAGE_KEY,
        "site": content.SITE_NAME,
        "base": content.BASE_URL,
        "themes": themes,
    }
    (ROOT / "data.js").write_text(
        "window.CQ=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )

    blocks = []
    for th in content.THEMES:
        rows = "\n".join(
            '        <li><b>%s</b> <i>%s</i> — %s</li>'
            % (html.escape(q["a"]), html.escape(choseong(q["a"])), html.escape(q["h"]))
            for q in th["questions"]
        )
        blocks.append(
            '      <section class="q-group" id="q-%s">\n'
            '        <h3>%s %s <span>%d문제</span></h3>\n'
            '        <ul class="q-list">\n%s\n        </ul>\n'
            '      </section>'
            % (th["id"], th["emoji"], html.escape(th["label"]), len(th["questions"]), rows)
        )
    block = "\n".join(blocks)

    total = sum(len(t["questions"]) for t in content.THEMES)
    for name in ("index.html", "privacy/index.html", "terms/index.html"):
        path = ROOT / name
        if not path.exists():
            continue
        doc = path.read_text(encoding="utf-8")
        start, end = "<!--QUESTIONS_START-->", "<!--QUESTIONS_END-->"
        if start in doc and end in doc:
            head, rest = doc.split(start, 1)
            _, tail = rest.split(end, 1)
            doc = head + start + "\n" + block + "\n" + end + tail
        doc = doc.replace("{{TOTAL_QUESTIONS}}", str(total))
        doc = doc.replace("{{THEME_COUNT}}", str(len(content.THEMES)))
        doc = doc.replace("{{QUESTIONS_PER_THEME}}", str(min(len(t["questions"]) for t in content.THEMES)))
        path.write_text(doc, encoding="utf-8")

    print("themes:", ", ".join("%s=%d" % (t["id"], len(t["questions"])) for t in content.THEMES))
    print("total questions:", total)
    print("wrote data.js, index.html")


if __name__ == "__main__":
    build()

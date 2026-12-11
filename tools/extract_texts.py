#!/usr/bin/env python3
"""Collect every English sentence the app can send to TTS.

The site is a static GitHub Pages app, so the audio has to exist ahead of time.
This script reads the JS sources, pulls out the string literals that end up in
`sanitize -> speak()` calls, and prints the unique set plus stats.

Run: python3 tools/extract_texts.py --out /tmp/texts.json
"""
import argparse
import json
import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent
# data files are JSON-like (no regex literals); app.js is scanned only for the
# PART_STRATEGY templates, its other spoken lines are built below.
DATA_FILES = ['data.js', 'bank-data.js', 'part5-recent.js', 'universal-data.js', 'sets-extra.js']

ESCAPES = {'n': '\n', 't': '\t', 'r': '\r', 'b': '\b', 'f': '\f', 'v': '\v', '0': '\0'}


def decode_escapes(raw):
    out = []
    i = 0
    while i < len(raw):
        c = raw[i]
        if c != '\\':
            out.append(c)
            i += 1
            continue
        i += 1
        if i >= len(raw):
            break
        e = raw[i]
        if e == 'u':
            hexs = raw[i + 1:i + 5]
            if len(hexs) == 4 and re.fullmatch(r'[0-9a-fA-F]{4}', hexs):
                out.append(chr(int(hexs, 16)))
                i += 5
                continue
            out.append('u')
            i += 1
            continue
        if e == 'x':
            hexs = raw[i + 1:i + 3]
            if len(hexs) == 2 and re.fullmatch(r'[0-9a-fA-F]{2}', hexs):
                out.append(chr(int(hexs, 16)))
                i += 3
                continue
            out.append('x')
            i += 1
            continue
        if e == '\n':
            i += 1
            continue
        out.append(ESCAPES.get(e, e))
        i += 1
    return ''.join(out)


def string_literals(src):
    """Yield (quote, decoded_value) for every string literal, skipping comments."""
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if c in '"\'`':
            q = c
            i += 1
            buf = []
            while i < n:
                ch = src[i]
                if ch == '\\':
                    buf.append(ch)
                    if i + 1 < n:
                        buf.append(src[i + 1])
                    i += 2
                    continue
                if ch == q:
                    i += 1
                    break
                buf.append(ch)
                i += 1
            yield q, decode_escapes(''.join(buf))
            continue
        if c == '/' and i + 1 < n and src[i + 1] == '/':
            j = src.find('\n', i)
            i = n if j < 0 else j + 1
            continue
        if c == '/' and i + 1 < n and src[i + 1] == '*':
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        i += 1


def looks_speakable(s):
    """English sentences that a listening button or the exam flow can pronounce."""
    if len(s) < 6 or len(s) > 900:
        return False
    if not all(32 <= ord(ch) < 127 for ch in s):
        return False
    letters = sum(ch.isalpha() for ch in s)
    if letters < 5 or letters / len(s) < 0.55:
        return False
    if not re.search(r'[A-Za-z]{2,}', s):
        return False
    # identifiers / css / urls / css selectors
    if re.search(r'[<>{}\\]|::|\.js\b|\.css\b|https?://|--[a-z]', s):
        return False
    if s != s.strip():
        return False
    words = s.split()
    if len(words) < 2 and not s.endswith(('.', '!', '?')):
        return False
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='')
    args = ap.parse_args()

    texts = {}
    for name in DATA_FILES:
        src = (SRC / name).read_text(encoding='utf-8')
        for q, val in string_literals(src):
            if q == '`':
                continue
            if looks_speakable(val):
                texts.setdefault(val, set()).add(name)

    # 답변 템플릿(app.js PART_STRATEGY)은 앱에서 'your answer' 로 치환해 읽어 준다
    app = (SRC / 'app.js').read_text(encoding='utf-8')
    for block in re.finditer(r'template:\s*\[(.*?)\]', app, re.S):
        for _q, val in string_literals(block.group(1)):
            for form in (val, val.replace('___', 'your answer')):
                if looks_speakable(form):
                    texts.setdefault(form, set()).add('app.js:tpl')

    # exam flow builds these around the question text
    data = (SRC / 'data.js').read_text(encoding='utf-8')
    pairs = re.findall(r"n:\s*(\d+),\s*part:\s*(\d+),.*?\n\s*speak:\s*([\"'])(.*?)\3", data, re.S)
    extra = []
    for n, part, _q, speak in pairs:
        speak = decode_escapes(speak)
        extra.append(f'Question {n}. {speak}')
        extra.append(f'Question {n} again. {speak}')
    for n in range(1, 21):
        extra.append(f'Question {n}. Read the text aloud.')
        extra.append(f'Question {n}. Describe the picture.')
        extra.append(f'Question {n}. Listen to the question and answer it.')
    extra += ['Begin speaking now.', 'This is the TOEIC Speaking mock test.']
    for val in extra:
        if looks_speakable(val):
            texts.setdefault(val, set()).add('exam-flow')

    out = sorted(texts)
    chars = sum(len(t) for t in out)
    print(f'{len(out)} unique texts, {chars} chars, ~{chars/14/60:.0f} min audio')
    if args.out:
        Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding='utf-8')
        print('wrote', args.out)


if __name__ == '__main__':
    sys.exit(main())

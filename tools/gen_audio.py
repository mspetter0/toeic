#!/usr/bin/env python3
"""Generate the MP3 listening files + manifest for the TOEIC Speaking web app.

The app was built on the Web Speech API, which stays silent on iPhone Safari and
in in-app webviews unless a system voice happens to be installed. Every line the
app can pronounce is therefore pre-rendered here with edge-tts and played through
an <audio> element.

  python3 tools/gen_audio.py            # render missing files (safe to re-run)

Output:
  audio/<hash>.mp3        one file per unique line
  audio/manifest.js       window.AUDIO_MANIFEST = { "<hash>": <text length>, ... }
"""
import argparse
import asyncio
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / 'audio'
MANIFEST = AUDIO / 'manifest.js'
BUILD = ROOT / '.build'


def fnv1a(text):
    h = 0x811C9DC5
    for b in text.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return format(h, '08x')


def code_like(s):
    return ('addEventListener' in s or s.startswith(')') or ' !== ' in s
            or re.search(r'[(){}$$=\\;<>|]', s) is not None)


def load_texts():
    src = BUILD / 'texts.json'
    if not src.exists():
        sys.exit('missing .build/texts.json — run tools/extract_texts.py first')
    return [t for t in json.loads(src.read_text(encoding='utf-8')) if not code_like(t)]


async def synth(text, path, voice, rate, sem):
    import edge_tts
    async with sem:
        for attempt in range(4):
            try:
                comm = edge_tts.Communicate(text, voice, rate=rate)
                await comm.save(str(path))
                if path.exists() and path.stat().st_size > 800:
                    return True
            except Exception as e:  # network hiccup / throttling
                if attempt == 3:
                    print('FAIL', fnv1a(text), repr(e)[:120])
                    return False
                await asyncio.sleep(1.5 * (attempt + 1))
        return False


async def main_async(args):
    AUDIO.mkdir(exist_ok=True)
    texts = load_texts()
    todo = []
    for t in texts:
        p = AUDIO / (fnv1a(t) + '.mp3')
        if not p.exists() or p.stat().st_size < 800:
            todo.append((t, p))
    print(f'{len(texts)} texts · {len(todo)} to render')
    if args.limit:
        todo = todo[:args.limit]
    sem = asyncio.Semaphore(args.jobs)
    results = await asyncio.gather(*[synth(t, p, args.voice, args.rate, sem) for t, p in todo])
    ok = sum(1 for r in results if r)
    print(f'rendered {ok}/{len(todo)}')
    return 0 if ok == len(todo) else 1


def write_manifest():
    entries = {}
    for f in sorted(AUDIO.glob('*.mp3')):
        entries[f.stem] = f.stat().st_size
    MANIFEST.write_text('window.AUDIO_MANIFEST = ' + json.dumps(entries, separators=(',', ':')) + ';\n',
                        encoding='utf-8')
    total = sum(entries.values())
    print(f'manifest {len(entries)} files, {total/1e6:.1f} MB')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', default='en-US-AriaNeural')
    ap.add_argument('--rate', default='+0%')
    ap.add_argument('--jobs', type=int, default=6)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--manifest-only', action='store_true')
    args = ap.parse_args()
    if not args.manifest_only:
        code = asyncio.run(main_async(args))
        write_manifest()
        return code
    write_manifest()
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""universal-data.js 생성기 — tools/univ_source.py 의 데이터를 앱 스키마로 출력.

Run: python3 tools/build_universal.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from univ_source import GROUPS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'universal-data.js'

HEADER = """/* ============================================================
   TOEIC Speaking — 만능문장 · 2026 영상 원문판
   ------------------------------------------------------------
   · 출처 : 시계토끼제니쌤 유튜브 「2026 만능문장 187」 (https://youtu.be/A14nJjAGqbY)
            3:00~1:56:45 기본 모드 + 테스트 모드 자막 대조
   · 타임스탬프와 4회 반복 구문은 제거하고, 자동자막 오타·잘림
     (smartone→smartphone, caser→cashier, cloes→clothes, Pilades→Pilates,
      taxy→taxi, Fion→Fashion, register→registration, 싣고/줍고/낫게/절약 등)을 교정했습니다.
   · 영상 순서 그대로, 뜻(한국어) 1개 + 영어 문장 1개 쌍으로 정리했습니다.
   ============================================================ */

"""


def js_str(s):
    return json.dumps(s, ensure_ascii=False)


def build():
    lines = [HEADER]
    total = sum(len(items) for g in GROUPS for _t, items in g['themes'])
    parts = {g['part']: sum(len(items) for _t, items in g['themes']) for g in GROUPS}
    lines.append('window.UNIVERSAL_SENTENCES = {')
    lines.append("  version: %s," % js_str('만능문장 202 · 2026 영상 원문판'))
    note = ('시계토끼제니쌤 2026 만능문장 187 영상 원문 기준 · 기본 모드 원문 %d문장'
            '(Part 2 %d · Part 3 %d · Part 4 %d · Part 5 %d)'
            % (total, parts.get(2, 0), parts.get(3, 0), parts.get(4, 0), parts.get(5, 0)))
    lines.append('  note: %s,' % js_str(note))
    lines.append('  groups: [')
    for gi, g in enumerate(GROUPS):
        lines.append('    {')
        lines.append("      key: %s, part: %d, title: %s," % (js_str(g['key']), g['part'], js_str(g['title'])))
        lines.append('      subtitle: %s,' % js_str(g['subtitle']))
        lines.append('      themes: [')
        for ti, (title, items) in enumerate(g['themes']):
            lines.append('        {')
            lines.append('          title: %s, items: [' % js_str(title))
            for ii, (ko, en) in enumerate(items):
                lines.append('            { en: %s, ko: %s }%s' % (
                    js_str(en), js_str(ko), ',' if ii < len(items) - 1 else ''))
            lines.append('          ]')
            lines.append('        }%s' % (',' if ti < len(g['themes']) - 1 else ''))
        lines.append('      ]')
        lines.append('    }%s' % (',' if gi < len(GROUPS) - 1 else ''))
    lines.append('  ]')
    lines.append('};')
    lines.append('')
    lines.append('/* 앱에서 쓰기 쉬운 평탄 목록 (id · part · theme · en · ko) */')
    lines.append('window.UNIVERSAL_FLAT = (function () {')
    lines.append('  const out = [];')
    lines.append('  (window.UNIVERSAL_SENTENCES.groups || []).forEach((g) => {')
    lines.append('    (g.themes || []).forEach((t, ti) => {')
    lines.append('      (t.items || []).forEach((it, ii) => {')
    lines.append('        out.push({')
    lines.append("          id: g.key + '-' + ti + '-' + ii,")
    lines.append('          part: g.part,')
    lines.append('          theme: t.title,')
    lines.append('          no: out.length + 1,')
    lines.append('          en: it.en,')
    lines.append('          ko: it.ko')
    lines.append('        });')
    lines.append('      });')
    lines.append('    });')
    lines.append('  });')
    lines.append('  return out;')
    lines.append('})();')
    lines.append('')
    OUT.write_text('\n'.join(lines), encoding='utf-8')
    print('wrote %s — %d sentences %s' % (OUT, total, parts))


if __name__ == '__main__':
    build()

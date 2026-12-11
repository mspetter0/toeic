/* =====================================================================
   TOEIC Speaking — 간이 채점 엔진 (모든 브라우저 호환)
   ---------------------------------------------------------------------
   · 음성 인식(STT)으로 받아 적은 답변이 있으면 4지표로 채점
       ① 발화량·유창성  ② 모범답안 핵심어 매칭률
       ③ 문항 완성도    ④ Part 1 납독 일치율 / Part 2~5 핵심 패턴
   · 음성 인식이 없거나 막힌 브라우저에서는 마이크 음량(RMS)·발화 시간
     기반의 보정 점수로 대신한다 (오류 없이 항상 값이 나온다)
   · 순수 함수만 담는다 (DOM 접근 없음) → 결과 화면/기록에서 그대로 사용
   ===================================================================== */
(function (global) {
  'use strict';

  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

  /* ---- 정규화 · 토큰 ------------------------------------------------ */
  const STOP = new Set(('a an the and or but so because if when while of to in on at for with from by as ' +
    'is are was were be been being am do does did doing have has had having ' +
    'i you he she it we they me him her us them my your his its our their this that these those there here ' +
    'what which who whom how why not no yes very really also too just about into over under than then ' +
    'some any all more most much many few lot lots one two three four five six seven eight nine ten ' +
    'well like get got go going went make made can could will would should may might must shall ' +
    'um uh er ah hmm yeah okay ok oh').split(/\s+/));

  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[\u2019`]/g, "'")
      .replace(/[^a-z0-9' ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function toks(s) {
    const n = norm(s);
    return n ? n.split(' ') : [];
  }
  function stem(w) {
    if (w.length > 4) return w.replace(/(ies|ing|ed|es|s)$/, '');
    return w;
  }
  function contentWords(s) {
    return toks(s)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => ({ w, s: stem(w) }));
  }

  /* ---- 지표 계산 ---------------------------------------------------- */
  function lcsHit(a, b) {
    const n = a.length;
    const m = b.length;
    if (!n || !m) return 0;
    let prev = new Uint16Array(m + 1);
    let cur = new Uint16Array(m + 1);
    for (let i = 1; i <= n; i++) {
      const ai = a[i - 1];
      for (let j = 1; j <= m; j++) {
        cur[j] = ai === b[j - 1] ? prev[j - 1] + 1 : (prev[j] >= cur[j - 1] ? prev[j] : cur[j - 1]);
      }
      const t = prev;
      prev = cur;
      cur = t;
      cur.fill(0);
    }
    return prev[m];
  }

  /* 답변 텍스트가 목표 텍스트의 핵심어를 얼마나 담았는지 */
  function coverage(text, target) {
    const said = new Set(contentWords(text).map((x) => x.s));
    const uniq = new Map();
    contentWords(target).forEach((x) => { if (!uniq.has(x.s)) uniq.set(x.s, x.w); });
    const hits = [];
    const misses = [];
    uniq.forEach((w, s) => (said.has(s) ? hits : misses).push(w));
    return { ratio: uniq.size ? hits.length / uniq.size : 0, hits, misses, total: uniq.size };
  }

  function fluencyMetric(words, seconds, voicedRatio) {
    const secs = Math.max(1, seconds);
    const wpm = words / (secs / 60);
    const expected = Math.max(6, secs * 1.5);
    const amount = clamp01(words / expected);
    const pace = clamp01(1 - Math.abs(wpm - 135) / 135);
    const voice = voicedRatio == null ? 0.72 : clamp01(voicedRatio / 0.75);
    return Math.round(100 * (0.45 * amount + 0.25 * pace + 0.3 * voice));
  }

  function completionMetric(words, seconds, checks, q) {
    const minWords = Math.max(6, Math.max(1, seconds) * 1.05);
    const amt = clamp01(words / minWords);
    const okPart = checks && checks.length ? checks.filter((c) => c.ok).length / checks.length : 0.6;
    const qText = String(q.questionText || q.prompt || '');
    const multi = q.part >= 3 && /\band\b/i.test(qText) && (qText.match(/\?/g) || []).length <= 1;
    const part = multi ? Math.min(1, okPart + 0.1) : okPart;
    return Math.round(100 * clamp01(0.55 * amt + 0.45 * part));
  }

  /* ---- 파트별 핵심 패턴 체크 ---------------------------------------- */
  const RX = {
    opening: /\b(this (picture|photo|image)|in (this|the) (picture|photo|image)|the (picture|photo|image) (shows|is))\b/,
    position: /\b(on the (left|right)|in the (background|foreground|center|middle)|at the (top|bottom)|behind|in front of|next to|across from|near the)\b/,
    detail: /\b(wearing|shirt|jacket|coat|sweater|uniform|holding|carrying|table|chair|window|street|shelf|box|boxes|standing|sitting)\b/,
    guess: /\b(looks? like|seems?( to be| like)?|appear|probably|maybe|i guess|it looks)\b/,
    direct: /\b(i (like|love|prefer|usually|went|think|enjoy|live|work|spend|start|feel)|my |we |last |yes|no|the |there (is|are))\b/,
    reason: /\b(because|since|that'?s why|that is why|the reason|for that reason|so i)\b/,
    detailQ: /\b(for example|for instance|when i|last (week|year|month|weekend)|usually|often|every (day|week|year)|about \d+|\d+ (hours?|minutes?|days?|times))\b|\d/,
    time: /\b(\d{1,2}(:\d{2})?|\d+(st|nd|rd|th)|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|a\.?m\.?|p\.?m\.?)\b/,
    correction: /\b(delay|delayed|cancel|canceled|changed|change|moved|reschedul\w*|originally|instead|now)\b/,
    firstItem: /\b(first|the first|first one|second|the second)\b/,
    opinion: /\b(i agree|i disagree|i think|i believe|in my opinion|i prefer|i don'?t think|i do not think|my opinion)\b/,
    reasons2: /\b(first|second|two reasons|one reason|another reason)\b/,
    example: /\b(for example|for instance|such as|when i|last (year|month|week|weekend|summer)|at my (office|company|school|home)|in my (case|experience|office))\b/,
    conclusion: /\b(for these reasons|for this reason|that'?s why|in conclusion|therefore|so i (think|believe)|to sum up|all in all)\b/
  };

  function checksFor(part, text, q, model) {
    const raw = String(text || '');
    const t = raw.toLowerCase();
    const nWords = toks(t).length;
    const c = [];
    if (part === 2) {
      c.push({ key: 'opening', label: '사진 도입 표현', ok: RX.opening.test(t),
        hint: '"This picture was taken in ~" 으로 시작하면 안정적입니다.' });
      c.push({ key: 'position', label: '위치 표현', ok: RX.position.test(t),
        hint: 'On the left / In the background / Next to ~ 위치 표현을 넣어 보세요.' });
      c.push({ key: 'detail', label: '세부 묘사', ok: nWords >= 30 && RX.detail.test(t),
        hint: '옷 색·소지품·가구 같은 세부를 하나씩 넣으면 문장이 길어집니다.' });
      c.push({ key: 'guess', label: '추측 마무리', ok: RX.guess.test(t),
        hint: '마지막은 "It looks like ~" 로 추측하며 닫아 주세요.' });
    } else if (part === 3) {
      c.push({ key: 'direct', label: '첫 문장 바로 답하기', ok: RX.direct.test(t),
        hint: '질문이 끝나면 "I usually ~" 처럼 바로 답으로 시작하세요.' });
      c.push({ key: 'reason', label: '이유 표현', ok: RX.reason.test(t),
        hint: 'Because / so / That is why 로 이유를 붙이세요.' });
      c.push({ key: 'detail', label: '구체적 세부', ok: RX.detailQ.test(t) || nWords >= 28,
        hint: '숫자·요일·습관 표현 같은 구체적 세부를 하나 넣으세요.' });
    } else if (part === 4) {
      c.push({ key: 'item', label: '표 정보 언급', ok: RX.firstItem.test(t) || RX.time.test(t),
        hint: 'First ~ at ~ 처럼 표의 항목과 시간을 그대로 말하세요.' });
      c.push({ key: 'time', label: '시간·날짜 표현', ok: RX.time.test(t),
        hint: '표의 시간·날짜를 또박또박 말해야 합니다.' });
      if (/delay|cancel|chang|moved|reschedul|originally/i.test(model)) {
        c.push({ key: 'correction', label: '정정 표현', ok: RX.correction.test(t),
          hint: '취소선·메모 항목은 "It has been delayed / moved to ~" 로 정정해 답하세요.' });
      } else {
        c.push({ key: 'both', label: '요구 항목 모두 답하기', ok: nWords >= (q.answer >= 30 ? 32 : 20),
          hint: '질문이 요구한 항목을 빠짐없이 말하세요.' });
      }
    } else if (part === 5) {
      c.push({ key: 'opinion', label: '의견 먼저', ok: RX.opinion.test(t),
        hint: '"I agree / I think ~" 로 입장을 첫 문장에 말하세요.' });
      c.push({ key: 'reasons2', label: '이유 2개', ok: RX.reasons2.test(t) && /(because|since|so)/.test(t),
        hint: '"I have two reasons." → First / Second 구조로 이유 2개를 말하세요.' });
      c.push({ key: 'example', label: '예시', ok: RX.example.test(t),
        hint: '"For example, when I ~" 처럼 짧은 경험을 붙이세요.' });
      c.push({ key: 'conclusion', label: '결론', ok: RX.conclusion.test(t),
        hint: '"For these reasons, I think ~" 로 입장을 다시 정리하세요.' });
    }
    return c;
  }

  /* ---- 지표 가중치 -------------------------------------------------- */
  const WEIGHTS = {
    1: { fluency: 0.25, keyword: 0.15, completion: 0.15, pattern: 0.45 },
    2: { fluency: 0.25, keyword: 0.25, completion: 0.20, pattern: 0.30 },
    3: { fluency: 0.25, keyword: 0.25, completion: 0.25, pattern: 0.25 },
    4: { fluency: 0.20, keyword: 0.30, completion: 0.20, pattern: 0.30 },
    5: { fluency: 0.20, keyword: 0.15, completion: 0.20, pattern: 0.45 }
  };

  function modelText(q) {
    if (!q) return '';
    if (q.part === 1) return q.passage || q.model || '';
    if (q.model) return q.model;
    if (q.answers && q.answers.length) return q.answers[0].en || '';
    return '';
  }

  function keywordMetric(q, text) {
    const targets = q.part === 5 && q.answers && q.answers.length
      ? q.answers.map((a) => a.en || '').filter(Boolean)
      : [modelText(q)];
    let best = { ratio: 0, hits: [], misses: [], total: 0 };
    targets.forEach((t) => {
      const cov = coverage(text, t);
      if (cov.ratio >= best.ratio) best = cov;
    });
    const need = q.part === 1 ? 0.62 : 0.5;
    return { score: Math.round(100 * clamp01(best.ratio / need)), ratio: best.ratio, hits: best.hits, misses: best.misses, total: best.total };
  }

  /* ---- 음성 지표 (주 채점 근거) --------------------------------------
     발화 시간 · 발화 비율(무음 제외) · 음량(RMS) 세 가지로 점수를 낸다.
     전사문이 없어도, 짧아도 점수는 항상 같은 방식으로 산출된다.
     -------------------------------------------------------------------- */
  function voiceEstimate(seconds, limit, voice) {
    const secs = Math.max(1, Number(seconds) || 0);
    const lim = Math.max(5, Number(limit) || 30);
    const dur = clamp01(secs / lim);
    const hasVoice = voice && voice.frames > 6;
    const voicedRatio = hasVoice ? clamp01(voice.voicedRatio) : null;
    if (!hasVoice) {
      /* 마이크를 아예 못 쓴 경우: 실제 답변 시간만으로 추정 */
      const s = Math.round(12 + 40 * dur);
      return { score: s, amount: Math.round(dur * 100), voiced: null, level: null, dur: Math.round(dur * 100) };
    }
    const voicedSec = voice.voicedSec || secs * voicedRatio;
    /* 목표: 답변 시간의 62% 정도를 실제로 말하는 것 */
    const amount = clamp01(voicedSec / Math.max(3, 0.62 * lim));
    const level = clamp01((voice.avgLevel || 0) / 0.075);
    const pace = clamp01(voicedRatio / 0.75);
    const score = Math.round(100 * clamp01(0.42 * amount + 0.22 * level + 0.18 * pace + 0.18 * dur));
    return {
      score,
      amount: Math.round(amount * 100),
      voiced: Math.round(voicedRatio * 100),
      level: Math.round(level * 100),
      dur: Math.round(dur * 100),
      voicedSec: Math.round(voicedSec * 10) / 10
    };
  }

  /* ---- 한 문항 채점 -------------------------------------------------- */
  function gradeQuestion(q, data) {
    const d = data || {};
    const limit = Number(q.answer) || 30;
    const seconds = Math.max(2, Number(d.seconds) || limit);
    const text = String(d.text || '').replace(/\s+/g, ' ').trim();
    const said = toks(text);
    const wordCount = said.length;
    const voice = d.voice || null;
    const model = modelText(q);

    /* ① 음성 지표 = 주 근거 (항상 계산) */
    const v = voiceEstimate(seconds, limit, voice);

    let metrics = {
      fluency: v.amount,      // 발화량
      keyword: null,          // 핵심어 (전사문이 있을 때만)
      completion: v.dur,      // 답변 길이
      pattern: null,          // 낭독 일치 / 패턴 (전사문이 있을 때만)
      amount: v.amount,
      voiced: v.voiced,
      level: v.level
    };
    let checks = [];
    let score = v.score;
    let accuracy = 0;
    let kw = { score: 0, ratio: 0, hits: [], misses: [], total: 0 };
    let feedback = [];
    let method = voice && voice.frames > 6 ? 'voice' : 'time';

    feedback.push('발화 ' + Math.round(seconds) + '초 / ' + limit + '초 · ' +
      (v.voiced == null ? '음량 기록 없음' : '발화 비율 ' + v.voiced + '% · 음량 ' + v.level + '%'));
    if (v.voiced != null) {
      if (v.voiced < 45) feedback.push('말한 시간이 짧습니다. 준비한 이유·예시를 끝까지 이어 말해 보세요.');
      else if (v.level != null && v.level < 30) feedback.push('목소리가 작게 잡혔습니다. 마이크와의 거리를 좁히거나 조금 크게 말해 보세요.');
      else feedback.push('발화 시간과 음량은 안정적입니다.');
    } else {
      feedback.push('마이크를 쓸 수 없어 실제 답변 시간만으로 추정했습니다.');
    }

    /* ② 전사문은 보조 가중치 (최대 22%) — 없어도 점수가 흔들리지 않는다 */
    if (wordCount >= 6) {
      const wpm = wordCount / (seconds / 60);
      kw = keywordMetric(q, text);
      metrics.keyword = kw.score;
      checks = checksFor(q.part, text, q, model);
      if (q.part === 1) {
        const ref = toks(model);
        accuracy = ref.length ? lcsHit(said, ref) / ref.length : 0;
        metrics.pattern = Math.round(100 * clamp01(accuracy / 0.72));
      } else {
        metrics.pattern = Math.round(100 * (checks.filter((c) => c.ok).length / Math.max(1, checks.length)));
      }
      const textScore = q.part === 1
        ? Math.round(0.6 * (metrics.pattern || 0) + 0.4 * (metrics.keyword || 0))
        : Math.round(0.45 * (metrics.pattern || 0) + 0.35 * kw.score + 0.2 * completionMetric(wordCount, seconds, checks, q));
      score = Math.round(0.78 * v.score + 0.22 * textScore);
      method = 'stt';
      feedback.push('전사 ' + wordCount + '단어 · 분당 ' + Math.round(wpm) + '단어 (보조 반영 22%)');
      if (q.part === 1) {
        feedback.push('지문 일치율 ' + Math.round(accuracy * 100) + '%' +
          (accuracy < 0.6 ? ' — 숫자·고유명사에서 끊기지 않게 읽어 보세요.' : ' — 지문을 거의 그대로 읽었습니다.'));
      } else if (kw.total) {
        feedback.push('모범답안 핵심어 ' + kw.hits.length + '/' + kw.total +
          (kw.misses.length ? ' — ' + kw.misses.slice(0, 3).join(', ') + ' 표현이 빠졌습니다.' : ' — 핵심 표현을 잘 살렸습니다.'));
      }
      const fails = checks.filter((c) => !c.ok);
      if (fails.length) fails.slice(0, 2).forEach((c) => feedback.push('[' + c.label + '] ' + c.hint));
    }

    return {
      key: d.key || ((q.setId || 'x') + ':' + q.n),
      n: q.n,
      part: q.part,
      label: q.label || '',
      score: Math.max(0, Math.min(100, score)),
      method,
      metrics,
      checks,
      words: wordCount,
      wpm: Math.round(wordCount / (seconds / 60)),
      seconds: Math.round(seconds * 10) / 10,
      limit,
      voicedRatio: v.voiced == null ? null : v.voiced / 100,
      accuracy,
      keyword: kw,
      transcript: text,
      sttError: d.sttErr || '',
      feedback
    };
  }

  /* ---- 등급표 (ETS 토익스피킹 2022 개편 · 10점 단위) ------------------- */
  const BANDS = [
    { min: 195, grade: 'AH', en: 'Advanced High' },
    { min: 180, grade: 'AM', en: 'Advanced Mid' },
    { min: 160, grade: 'AL', en: 'Advanced Low' },
    { min: 140, grade: 'IH', en: 'Intermediate High' },
    { min: 130, grade: 'IM3', en: 'Intermediate Mid 3' },
    { min: 120, grade: 'IM2', en: 'Intermediate Mid 2' },
    { min: 110, grade: 'IM1', en: 'Intermediate Mid 1' },
    { min: 90, grade: 'IL', en: 'Intermediate Low' },
    { min: 60, grade: 'NH', en: 'Novice High' },
    { min: 30, grade: 'NM', en: 'Novice Mid' },
    { min: 0, grade: 'NL', en: 'Novice Low' }
  ];
  function gradeOf(score) {
    const s = Math.max(0, Math.min(200, Number(score) || 0));
    for (let i = 0; i < BANDS.length; i++) if (s >= BANDS[i].min) return BANDS[i].grade;
    return 'NL';
  }
  function descOf(grade) {
    const b = BANDS.find((x) => x.grade === grade);
    return b ? b.en : '';
  }
  function tierOf(grade) {
    if (/^(AH|AM|AL)$/.test(grade)) return 'high';
    if (/^IM/.test(grade)) return 'mid';
    if (grade === 'IH') return 'mid';
    return 'low';
  }

  /* ---- 세션 전체 채점 ------------------------------------------------ */
  function gradeSession(snap) {
    const items = (snap.items || []).map((q) => {
      const key = (q.setId || 'x') + ':' + q.n;
      const stt = (snap.stt && snap.stt[key]) || {};
      const voice = (snap.voice && snap.voice[key]) || null;
      const ans = (snap.answers && snap.answers[key]) || {};
      const finals = Array.isArray(stt.finals) ? stt.finals.join(' ') : '';
      const text = (finals + ' ' + (stt.interim || '')).replace(/\s+/g, ' ').trim();
      return gradeQuestion(q, { key, text, voice, seconds: ans.exact || ans.seconds, sttErr: stt.err });
    });

    const n = items.length || 1;
    const sum = items.reduce((a, it) => a + it.score, 0);
    const total = Math.round(Math.max(0, Math.min(200, (sum / n) * 2)));

    const partScores = {};
    const partCounts = {};
    items.forEach((it) => {
      (partScores[it.part] = partScores[it.part] || []).push(it.score);
      partCounts[it.part] = (partCounts[it.part] || 0) + 1;
    });
    const parts = {};
    Object.keys(partScores).forEach((p) => {
      const arr = partScores[p];
      parts[p] = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
    });

    const sttCount = items.filter((i) => i.method === 'stt').length;
    let method = 'time';
    if (items.some((i) => i.method === 'voice')) method = 'voice';
    if (sttCount === items.length && items.length) method = 'stt';
    else if (sttCount > 0) method = 'mixed';

    return {
      items,
      total,
      grade: gradeOf(total),
      parts,
      counts: partCounts,
      method,
      sttCount,
      avg: Math.round(sum / n)
    };
  }

  global.TOEIC_GRADE = {
    gradeOf,
    descOf,
    tierOf,
    gradeSession,
    gradeQuestion,
    BANDS,
    meta: {
      title: '간이 채점',
      note: '실제 ETS 채점과 다른 연습용 추정치입니다.'
    },
    text: { norm, toks, coverage, lcsHit, contentWords }
  };
})(window);

/* =====================================================================
   TOEIC Speaking Mock Test — app
   · 실전 모의고사 (타이머 · TTS · 녹음)
   · 파트별 문제은행 (문제·해석·모범답안·패턴을 한 번에, 암기 모드)
   · 문장 패턴 모음 (245개 · TTS)
   ===================================================================== */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const pad = (n) => String(n).padStart(2, '0');
  const mmss = (sec) => pad(Math.floor(Math.max(0, sec) / 60)) + ':' + pad(Math.ceil(Math.max(0, sec) % 60));
  const KEY_SETTINGS = 'toeicSpeak.settings.v1';
  const KEY_BANK = 'toeicSpeak.bank.v1';
  const KEY_CUSTOM = 'toeicSpeak.bank.custom.v1';
  const DBG = (name, extra) => { if (window.__TOEIC_DEBUG) (window.__dbg = window.__dbg || []).push(name + (extra ? ' ' + JSON.stringify(extra) : '')); };
  const dbgPhase = () => session ? session.phase : 'none';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = {
    settings: { sound: true, hideQuestions: true },
    tts: { ok: false, voice: null, ready: false },
    mic: { stream: null, status: 'idle', error: null },
    audioCtx: null,
    analyser: null,
    micSource: null,
    waveRaf: 0,
    level: 0,
    bankPart: 5,
    bankQuery: '',
    bankFilter: 'all',
    openFolders: {},
    openItems: {},
    patternTab: 'strategy',
    patternQuery: '',
    patternOpen: {}
  };

  let session = null;

  /* ---------------- settings ---------------- */
  try {
    const saved = JSON.parse(localStorage.getItem(KEY_SETTINGS) || '{}');
    Object.assign(state.settings, saved);
  } catch (e) { /* ignore */ }
  function saveSettings() {
    try { localStorage.setItem(KEY_SETTINGS, JSON.stringify(state.settings)); } catch (e) { /* ignore */ }
  }

  /* ---------------- screens ---------------- */
  function showScreen(id) {
    $$('.screen').forEach((el) => el.classList.toggle('is-active', el.id === id));
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ---------------- toast ---------------- */
  let toastTimer = null;
  function toast(msg, ms = 2600) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  /* =====================================================================
     AUDIO — 실제 MP3 우선 재생 (아이폰 Safari · 인앱 웹뷰에서도 소리 남)
       · 모든 문장은 tools/gen_audio.py 가 미리 만든 audio/<hash>.mp3 로 재생
       · 파일이 없는 문장만 Web Speech API 로 폴백
     ===================================================================== */
  const MANIFEST = window.AUDIO_MANIFEST || {};
  const MANIFEST_COUNT = Object.keys(MANIFEST).length;
  const TEXT_ENCODER = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  /* FNV-1a 32bit — tools/gen_audio.py 의 fnv1a() 와 같은 값이 나와야 한다 */
  function audioKey(text) {
    let h = 0x811c9dc5;
    if (TEXT_ENCODER) {
      const bytes = TEXT_ENCODER.encode(text);
      for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193) >>> 0; }
    } else {
      for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i) & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function audioSrcFor(text) {
    if (!text) return '';
    const key = audioKey(String(text));
    return Object.prototype.hasOwnProperty.call(MANIFEST, key) ? 'audio/' + key + '.mp3' : '';
  }
  const hasMp3 = (text) => !!audioSrcFor(text);

  const synth = window.speechSynthesis || null;

  function pickVoice() {
    if (!synth) return;
    const voices = synth.getVoices() || [];
    const en = voices.filter((v) => /^en/i.test(v.lang || ''));
    if (!en.length) return;
    const prefer = [/samantha/i, /aria/i, /jenny/i, /google us english/i, /zira/i, /karen/i, /moira/i, /alex/i, /natural/i];
    let chosen = null;
    for (const re of prefer) { chosen = en.find((v) => re.test(v.name || '')); if (chosen) break; }
    if (!chosen) chosen = en.find((v) => /en[-_]US/i.test(v.lang)) || en[0];
    state.tts.voice = chosen;
    state.tts.ok = true;
  }
  function initTTS() {
    if (!synth) { state.tts.ok = false; return; }
    pickVoice();
    synth.addEventListener?.('voiceschanged', pickVoice);
    setTimeout(pickVoice, 700);
    setTimeout(pickVoice, 1600);
  }
  const ttsOk = () => !!(synth && state.tts.ok);
  const audioCapable = () => MANIFEST_COUNT > 0 || !!(synth && state.tts.ok);
  function canSpeak(text) {
    if (!state.settings.sound) return false;
    return hasMp3(text) || !!(synth && state.tts.ok);
  }

  /* --- player state ---------------------------------------------------- */
  const AUDIO = {
    el: null, token: 0, steps: [], timer: 0, current: '',
    ended: null, error: null, done: null, unlocked: false, cache: {}
  };

  /* 아이폰 무음 모드에서도 미디어 재생으로 동작시키기 (Safari 16.4+) */
  function audioSessionPlayback() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
  }

  /* 무음 WAV — 첫 터치에서 <audio> 를 열어 두기 위한 잠금 해제용 */
  function silentWavURI() {
    const rate = 8000;
    const n = 400;
    const buf = new ArrayBuffer(44 + n);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    str(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    let bin = '';
    const u8 = new Uint8Array(buf);
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
  }

  function audioEl() {
    if (AUDIO.el) return AUDIO.el;
    let el = document.getElementById('ttsAudio');
    if (!el) {
      el = document.createElement('audio');
      el.id = 'ttsAudio';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.preload = 'auto';
      document.body.appendChild(el);
    }
    el.addEventListener('ended', () => { const f = AUDIO.ended; if (f) f(); });
    el.addEventListener('error', () => { const f = AUDIO.error; if (f) f(); });
    AUDIO.el = el;
    return el;
  }

  function unlockAudio() {
    if (AUDIO.unlocked) return;
    AUDIO.unlocked = true;
    audioSessionPlayback();
    const el = audioEl();
    if (AUDIO.current) return;
    try {
      el.src = silentWavURI();
      el.muted = true;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      setTimeout(() => {
        try { if (!AUDIO.current) { el.pause(); el.currentTime = 0; } } catch (e) { /* ignore */ }
        el.muted = false;
      }, 60);
    } catch (e) { /* ignore */ }
  }

  function prefetchAudio(text) {
    const src = audioSrcFor(text);
    if (!src || AUDIO.cache[src]) return;
    try {
      const a = new Audio();
      a.preload = 'auto';
      a.src = src;
      AUDIO.cache[src] = a;
      const keys = Object.keys(AUDIO.cache);
      if (keys.length > 24) delete AUDIO.cache[keys[0]];
    } catch (e) { /* ignore */ }
  }

  /* --- 정지 ------------------------------------------------------------ */
  function stopSpeech() {
    AUDIO.token++;
    AUDIO.steps = [];
    clearTimeout(AUDIO.timer);
    AUDIO.timer = 0;
    AUDIO.done = null;
    AUDIO.ended = null;
    AUDIO.error = null;
    AUDIO.current = '';
    if (AUDIO.el) {
      try { AUDIO.el.pause(); } catch (e) { /* ignore */ }
      try { AUDIO.el.currentTime = 0; } catch (e) { /* ignore */ }
    }
    try { synth && synth.cancel(); } catch (e) { /* ignore */ }
    clearMarkers();
    hideStopBar();
  }

  /* --- 재생 큐 --------------------------------------------------------- */
  function playSteps(steps, done) {
    stopSpeech();
    const my = ++AUDIO.token;
    AUDIO.steps = (steps || []).slice();
    AUDIO.done = done || null;
    stepNext(my);
  }

  function stepNext(my) {
    if (my !== AUDIO.token) return;
    const step = AUDIO.steps.shift();
    if (!step) return finishSteps(my);
    playOne(step, my, () => {
      if (my !== AUDIO.token) return;
      if (step.gap) AUDIO.timer = setTimeout(() => stepNext(my), step.gap);
      else stepNext(my);
    });
  }

  function finishSteps(my) {
    if (my !== AUDIO.token) return;
    const done = AUDIO.done;
    AUDIO.done = null;
    AUDIO.current = '';
    AUDIO.ended = null;
    AUDIO.error = null;
    clearMarkers();
    hideStopBar();
    if (done) setTimeout(done, 0);
  }

  function playOne(step, my, onDone) {
    if (my !== AUDIO.token) return;
    const text = String(step.text || '');
    if (!text) return onDone();
    AUDIO.current = text;
    markPlaying(text);
    showStopBar();
    audioSessionPlayback();

    const src = audioSrcFor(text);
    if (src) {
      const el = audioEl();
      AUDIO.ended = () => { if (my !== AUDIO.token) return; AUDIO.ended = null; AUDIO.error = null; onDone(); };
      AUDIO.error = () => { if (my !== AUDIO.token) return; AUDIO.ended = null; AUDIO.error = null; synthPlay(text, step.opts || {}, my, onDone); };
      try { el.pause(); } catch (e) { /* ignore */ }
      el.src = src;
      try { el.currentTime = 0; } catch (e) { /* ignore */ }
      let p = null;
      try { p = el.play(); } catch (e) { p = null; }
      if (p && typeof p.catch === 'function') {
        p.catch(() => { const f = AUDIO.error; if (f) f(); });
      }
      return;
    }
    synthPlay(text, step.opts || {}, my, onDone);
  }

  /* MP3 가 없는 문장(사용자가 직접 추가한 문제 등)만 쓰는 폴백 */
  function synthPlay(text, opts, my, onDone) {
    if (!synth || !state.tts.ok) return onDone();
    let finished = false;
    let guard = 0;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(guard);
      if (my !== AUDIO.token) return;
      onDone();
    };
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = opts.rate || 0.96;
    u.pitch = 1;
    if (state.tts.voice) u.voice = state.tts.voice;
    u.onend = done;
    u.onerror = done;
    guard = setTimeout(done, opts.timeoutMs || Math.max(2600, text.length * 95));
    try { synth.speak(u); } catch (e) { done(); }
  }

  /* --- 기존 호출부와 호환되는 speak API -------------------------------- */
  function speak(text, opts = {}) {
    if (!text) { opts.onend && setTimeout(opts.onend, 0); return; }
    if (!state.settings.sound || (!hasMp3(text) && !ttsOk())) { opts.onend && setTimeout(opts.onend, 0); return; }
    playSteps([{ text, gap: 0, opts }], opts.onend || null);
  }

  function speakSequence(lines, onend) {
    const arr = (lines || []).filter(Boolean).map(String);
    if (!arr.length) { onend && onend(); return; }
    if (!state.settings.sound) { onend && setTimeout(onend, 0); return; }
    if (!hasMp3(arr[0]) && !ttsOk()) { onend && setTimeout(onend, 0); return; }
    playSteps(arr.map((t, i) => ({ text: t, gap: i < arr.length - 1 ? 650 : 0 })), onend || null);
  }

  function sayTextFor(btn) {
    if (!btn) return '';
    if (btn.dataset.say) {
      const el = document.getElementById(btn.dataset.say);
      return el ? (el.textContent || '') : '';
    }
    if (btn.dataset.sayTpl) {
      const parts = btn.dataset.sayTpl.split('-');
      const tpl = (PART_STRATEGY[Number(parts[0])] || {}).template || [];
      const t = tpl[Number(parts[1])];
      return t ? t.replace(/___/g, 'your answer') : '';
    }
    return '';
  }

  function speakFromEl(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!state.settings.sound) enableSound(true);
    speak(el.textContent || '', { rate: 0.95 });
  }

  /* --- 재생 중 표시 · 정지 버튼 --------------------------------------- */
  function setBtnPlaying(btn, on) {
    if (!btn) return;
    if (on) {
      if (btn.dataset.label0 === undefined) {
        btn.dataset.label0 = btn.innerHTML;
        btn.dataset.aria0 = btn.getAttribute('aria-label') || '';
      }
      btn.classList.add('is-playing');
      btn.innerHTML = '⏹ 정지';
      btn.setAttribute('aria-label', '듣기 정지');
    } else {
      btn.classList.remove('is-playing');
      if (btn.dataset.label0 !== undefined) {
        btn.innerHTML = btn.dataset.label0;
        if (btn.dataset.aria0) btn.setAttribute('aria-label', btn.dataset.aria0);
        delete btn.dataset.label0;
        delete btn.dataset.aria0;
      }
    }
  }

  function clearMarkers() {
    const playing = document.querySelectorAll('.is-playing');
    for (let i = 0; i < playing.length; i++) setBtnPlaying(playing[i], false);
  }

  function markPlaying(text) {
    clearMarkers();
    if (!text) return;
    const btns = document.querySelectorAll('[data-say],[data-say-tpl]');
    btns.forEach((b) => { if (sayTextFor(b) === text) setBtnPlaying(b, true); });
    const rep = $('#btnReplay');
    const q = session ? current() : null;
    if (rep && q) {
      const spoke = q.speak || q.questionText || q.prompt || '';
      if (spoke && text.indexOf(spoke) >= 0) setBtnPlaying(rep, true);
    }
  }

  function showStopBar() { const b = $('#stopBar'); if (b) b.hidden = false; }
  function hideStopBar() { const b = $('#stopBar'); if (b) b.hidden = true; }

  function syncSoundBtns() {
    const on = !!state.settings.sound;
    document.querySelectorAll('[data-sound-toggle],#btnSound').forEach((b) => {
      b.classList.toggle('muted', !on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('title', on ? '음성 켜짐 · 눌러서 끄기' : '음성 꺼짐 · 눌러서 켜기');
    });
  }

  function enableSound(quiet) {
    state.settings.sound = true;
    saveSettings();
    syncSoundBtns();
    pickVoice();
    if (!quiet) toast('음성 안내를 켰습니다.');
  }

  function toggleSound() {
    if (state.settings.sound) {
      state.settings.sound = false;
      saveSettings();
      syncSoundBtns();
      stopSpeech();
      toast('음성 안내를 껐습니다.');
      return;
    }
    enableSound(true);
    toast('음성 안내를 켰습니다.');
    if (!audioCapable()) toast('이 브라우저에서는 음성을 재생할 수 없습니다.', 3600);
  }

  /* =====================================================================
     AUDIO: beep + waveform
     ===================================================================== */
  function audioCtx() {
    if (!state.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      state.audioCtx = new Ctx();
    }
    if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(() => {});
    return state.audioCtx;
  }

  function beep() {
    const ctx = audioCtx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1000, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.28, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    } catch (e) { /* ignore */ }
  }

  function tick() {
    const ctx = audioCtx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(720, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.1, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    } catch (e) { /* ignore */ }
  }

  function attachAnalyser() {
    if (state.analyser || !state.mic.stream) return;
    const ctx = audioCtx();
    if (!ctx) return;
    try {
      state.micSource = ctx.createMediaStreamSource(state.mic.stream);
      state.analyser = ctx.createAnalyser();
      state.analyser.fftSize = 1024;
      state.analyser.smoothingTimeConstant = 0.75;
      state.micSource.connect(state.analyser);
    } catch (e) { /* ignore */ }
  }

  function drawWave() {
    const canvas = $('#wave');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 48;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, w, h);

    const bars = Math.max(24, Math.min(64, Math.floor(w / 5)));
    const gap = 2;
    const bw = (w - gap * (bars - 1)) / bars;
    let data = null;
    if (state.analyser) {
      data = new Uint8Array(state.analyser.frequencyBinCount);
      state.analyser.getByteFrequencyData(data);
    }
    const live = session && session.phase === 'answer';
    const phaseColor = live ? '225,29,72' : '148,163,184';
    for (let i = 0; i < bars; i++) {
      let v = 0;
      if (data && live) {
        const idx = Math.floor((i / bars) * (data.length * 0.55));
        v = data[idx] / 255;
        v = Math.pow(v, 1.15);
      }
      state.level = state.level * 0.82 + v * 0.18;
      const base = live ? 0.08 : 0.05;
      const amp = Math.max(base, state.level * 0.95 + (live ? 0.05 : 0));
      const bh = Math.max(2, amp * (h - 4));
      const x = i * (bw + gap);
      const y = (h - bh) / 2;
      ctx2d.fillStyle = `rgba(${phaseColor},${live ? 0.85 : 0.5})`;
      const r = Math.min(bw / 2, 2);
      roundRect(ctx2d, x, y, bw, bh, r);
      ctx2d.fill();
    }
    state.waveRaf = requestAnimationFrame(drawWave);
  }
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function startWave() {
    attachAnalyser();
    cancelAnimationFrame(state.waveRaf);
    state.waveRaf = requestAnimationFrame(drawWave);
  }

  /* =====================================================================
     MIC + RECORDER
     ===================================================================== */
  function micSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  }

  async function ensureMic() {
    if (!micSupported()) {
      state.mic.status = 'unsupported';
      return false;
    }
    if (state.mic.stream) { state.mic.status = 'ok'; return true; }
    state.mic.status = 'asking';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      state.mic.stream = stream;
      state.mic.status = 'ok';
      attachAnalyser();
      return true;
    } catch (err) {
      state.mic.status = 'denied';
      state.mic.error = err && err.name;
      return false;
    }
  }

  function pickMime() {
    const cands = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    return cands.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || '';
  }

  function startRec(q) {
    if (!state.mic.stream || !window.MediaRecorder) return;
    try {
      const mime = pickMime();
      const rec = new MediaRecorder(state.mic.stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        try {
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          if (!blob.size) return;
          const key = recordingKey(q);
          if (session && session.recordings[key] && session.recordings[key].url) {
            URL.revokeObjectURL(session.recordings[key].url);
          }
          if (session) session.recordings[key] = { url: URL.createObjectURL(blob), size: blob.size };
        } catch (e) { /* ignore */ }
      };
      rec.start();
      session.rec = rec;
      setMicLive(true);
    } catch (e) {
      setMicLive(false);
    }
  }

  function stopRec() {
    const rec = session && session.rec;
    if (rec && rec.state !== 'inactive') {
      try { rec.stop(); } catch (e) { /* ignore */ }
    }
    if (session) session.rec = null;
    setMicLive(false);
  }

  function releaseMic() {
    try {
      if (state.mic.stream) state.mic.stream.getTracks().forEach((t) => t.stop());
    } catch (e) { /* ignore */ }
    state.mic.stream = null;
    state.analyser = null;
    state.micSource = null;
    state.mic.status = 'idle';
  }

  function recordingKey(q) {
    return (q.setId || 'x') + ':' + q.n;
  }

  function setMicLive(on) {
    const badge = $('#micBadge');
    if (!badge) return;
    badge.classList.toggle('live', !!on);
    badge.textContent = on ? 'REC' : (state.mic.status === 'ok' ? 'MIC' : 'MIC OFF');
  }

  /* =====================================================================
     PART STRATEGY
     ===================================================================== */
  const PART_STRATEGY = {
    1: {
      ko: '문장 읽기', en: 'Read a text aloud',
      badge: 'Q1–Q2 · 준비 45초 · 답변 45초', eval: '발음 · 억양 · 강세',
      points: [
        '첫 문장이 의문문이면 끝을 올리고, 안내문이면 호출하듯 또렷하게 시작해요.',
        '숫자·날짜·고유명사(June 12th, Gate 22, twenty-five percent)는 또박또박 읽어요.',
        '나열(A, B, and C)은 앞 항목을 살짝 올리고 마지막만 내려요.',
        '긴 문장은 의미 단위로 끊고, 전환어(In this issue / We also / Finally)에서 쉬어요.',
        '마지막 문장은 권유·인사 톤으로 부드럽게 마무리해요.'
      ],
      template: [
        '{지문} → 의미 단위로 끊어 읽기',
        '강세: 핵심 명사 · 숫자 · 혜택',
        '마무리: 안내 · 권유 톤'
      ]
    },
    2: {
      ko: '사진 묘사', en: 'Describe a picture',
      badge: 'Q3–Q4 · 준비 45초 · 답변 30초', eval: '내용 · 구성 · 유창성',
      points: [
        '6칸 구조: 장소 → 중심 인물 → 위치별 인물 → 세부(옷·소지품) → 배경 → 추측.',
        '위치 표현을 먼저 정해요: On the left / On the right / In the background / Behind the table.',
        '옷 색과 소지품을 하나씩 넣으면 문장이 길어져요.',
        '30초는 6~7문장. 마지막은 It looks like ~ 로 추측하며 닫아요.'
      ],
      template: [
        'This picture was taken in ___ .',
        'On the left, ___ is ___ .',
        'In the background, I can see ___ .',
        'It looks like ___ .'
      ]
    },
    3: {
      ko: '듣고 질문에 답하기', en: 'Respond to questions',
      badge: 'Q5–Q7 · 준비 3초 · 15/15/30초', eval: '내용 · 구성 · 유창성',
      points: [
        '질문이 끝나면 바로 첫 문장을 답으로 시작해요(생각할 시간이 없어요).',
        'Q5·Q6(15초): 언제 · 누구와 · 무엇을 · 느낌 네 조각이면 충분해요.',
        'Q7(30초, 보기 3개 중 1개): 보기 표현을 그대로 첫 문장에 넣고 First / Second로 이유 2개.',
        '구체적 경험 한 줄(Last week, I ~)이 답변을 살려요.'
      ],
      template: [
        'I usually ___ . / I prefer ___ .',
        'Because ___ .',
        'For example, ___ .',
        "That's why ___ ."
      ]
    },
    4: {
      ko: '제공된 정보로 답하기', en: 'Respond using information',
      badge: 'Q8–Q10 · 표 45초 · 15/15/30초', eval: '내용 · 구성 · 유창성',
      points: [
        '표를 45초 먼저 읽고 시간·이름·메모(취소선, delayed / canceled / rescheduled)를 표시해요.',
        'Q8은 첫 행에서 시간·이름을 그대로. Q9가 틀린 전제면 Actually, ~ 로 정정해요.',
        'Q10(30초)은 조건에 맞는 두 항목을 First ~ / Second ~ 대칭 구조로 말해요.',
        '질문은 화면에 나오지 않고 들려줘요(Q10은 두 번). 숫자를 메모해 두세요.'
      ],
      template: [
        'The first ___ is ___ at ___ .',
        'It was supposed to be ___ , but it has been delayed.',
        'First, ___ at ___ . Second, ___ at ___ .'
      ]
    },
    5: {
      ko: '의견 제시하기', en: 'Express an opinion',
      badge: 'Q11 · 준비 45초 · 답변 60초', eval: '발음·억양 · 문법·어휘 · 의견의 일관성과 근거',
      points: [
        '첫 문장에서 입장을 분명하게! 질문 문장을 그대로 가져와요.',
        '이유 2개는 "만능 이유"(시간 · 돈 · 스트레스 · 경험 · 관계 · 건강)에서 골라요.',
        '예시는 "Last year, I ~ . As a result, ~" 한 가지 틀로 만들어요.',
        '마지막은 For these reasons, I think ~ 로 입장을 한 번 더.'
      ],
      template: [
        'I agree that ___ . / I think ___ .',
        'I have two reasons.',
        'First, ___ . For example, ___ .',
        'Second, ___ .',
        'For these reasons, I think ___ .'
      ]
    }
  };

  const HL_WORDS = [
    'I have two reasons.', 'For these reasons,', 'For example,', 'First,', 'Second,', 'Third,',
    'Also,', 'However,', 'So,', 'Finally,', 'In addition,'
  ];

  function highlightEn(text) {
    let html = esc(text);
    HL_WORDS.forEach((w) => {
      const re = new RegExp('(^|[.?!]\\s+|\\s)(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'g');
      html = html.replace(re, (m, pre, hit) => pre + '<b class="hl">' + hit + '</b>');
    });
    return html;
  }

  /* =====================================================================
     BANK DATA
     ===================================================================== */
  let CUSTOM = {};
  try { CUSTOM = JSON.parse(localStorage.getItem(KEY_CUSTOM) || '{}') || {}; } catch (e) { CUSTOM = {}; }
  let BANK = { status: {}, seen: {} };
  try { BANK = Object.assign(BANK, JSON.parse(localStorage.getItem(KEY_BANK) || '{}') || {}); } catch (e) { /* ignore */ }
  function saveBank() {
    try { localStorage.setItem(KEY_BANK, JSON.stringify(BANK)); } catch (e) { /* ignore */ }
  }
  function saveCustom() {
    try { localStorage.setItem(KEY_CUSTOM, JSON.stringify(CUSTOM)); } catch (e) { /* ignore */ }
  }

  /* Part 5 예상복원문제 — part5-recent.js 가 유일한 원본 */
  function recentOpinions() { return window.RECENT_OPINIONS || []; }
  function recentById(id) { return recentOpinions().find((r) => r.id === id) || null; }

  function examItem(q, set) {
    const recent = q.part === 5 ? recentById(set.id + '-q' + q.n) : null;
    return {
      id: set.id + '-q' + q.n,
      part: q.part,
      badge: recent ? recent.badge : 'Q' + q.n,
      title: (recent ? recent.title : q.label.replace(/^의견 — /, '')),
      type: recent ? recent.type : '',
      question: (recent ? recent.question : (q.prompt || q.questionText || '')),
      questionKo: (recent ? recent.questionKo : (q.questionKo || '')),
      passage: q.passage || '',
      image: q.image || '',
      tableId: q.tableId || '',
      options: q.options || null,
      answers: recent ? recent.answers : [{ label: '모범답안', en: q.model, ko: '' }],
      keys: (recent && recent.keys && recent.keys.length) ? recent.keys : (q.keys || []),
      tip: (recent && recent.tip) ? recent.tip : (q.tip || ''),
      setLabel: set.label,
      date: q.date || '',
      dateNote: q.dateNote || ''
    };
  }

  function recentItem(r) {
    return {
      id: r.id,
      part: 5,
      badge: r.badge,
      title: r.title,
      type: r.type,
      question: r.question,
      questionKo: r.questionKo,
      answers: r.answers,
      keys: r.keys || [],
      tip: r.tip || '',
      date: r.date,
      dateNote: r.dateNote,
      recent: true
    };
  }

  function customItems(part) {
    const list = CUSTOM[part] || [];
    return list.map((c) => ({
      id: c.id,
      part: part,
      badge: '내 문제',
      title: c.title,
      type: c.type || '찬반',
      question: c.question,
      questionKo: c.questionKo || '',
      answers: (c.answers || []).filter((a) => a.en),
      keys: [],
      tip: '',
      custom: true,
      catKey: c.catKey || '',
      date: '',
      dateNote: ''
    }));
  }

  function bankModel(part) {
    if (part === 5) {
      const folders = [];
      const groups = [
        { key: 'recent', title: '최신 기출 예상복원 · 실전 Q11', match: (r) => r.group === 'set' },
        { key: 'bonus', title: '예상복원 보너스 주제', match: (r) => r.group !== 'set' }
      ];
      groups.forEach((g) => {
        const items = recentOpinions().filter(g.match).map(recentItem);
        if (items.length) folders.push({ key: g.key, title: g.title, note: items.length + '문제', items });
      });
      const mine = customItems(5);
      if (mine.length) folders.push({ key: 'mine', title: '내가 추가한 문제', note: mine.length + '문제', items: mine });
      return folders;
    }
    const folders = EXAM_SETS.map((set) => ({
      key: set.id,
      title: set.label + ' · ' + set.title,
      note: '',
      items: set.questions.filter((q) => q.part === part).map((q) => examItem(q, set))
    })).filter((f) => f.items.length);
    const mine = customItems(part);
    if (mine.length) folders.push({ key: 'mine', title: '내가 추가한 문제', note: mine.length + '문제', items: mine });
    return folders;
  }

  function bankCount(part) {
    return bankModel(part).reduce((n, f) => n + f.items.length, 0);
  }

  /* ---------------- bank rendering ---------------- */
  function partChipsHTML() {
    return [1, 2, 3, 4, 5].map((p) => {
      const s = PART_STRATEGY[p];
      return `<button class="part-chip ${p === state.bankPart ? 'is-on' : ''}" data-bank-part="${p}" role="tab" aria-selected="${p === state.bankPart}">
        <span class="pc-name">Part ${p} · ${s.ko}</span><b class="pc-count">${bankCount(p)}</b>
      </button>`;
    }).join('');
  }

  function strategyHTML(part) {
    const s = PART_STRATEGY[part];
    const extra = part === 5 ? `<span class="badge-soft">예상복원 ${bankCount(5)}문항 · 양쪽 답변+해석</span>` : '';
    return `
      <div class="bpc-head">
        <div class="bpc-title">
          <h3><span>Part ${part} ${s.ko}</span> <em>${s.en}</em></h3>
          <div class="bpc-meta">
            <span class="q-pill">${part === 5 ? 'Q11' : part === 1 ? 'Q1–Q2' : part === 2 ? 'Q3–Q4' : part === 3 ? 'Q5–Q7' : 'Q8–Q10'}</span>
            <span class="badge-prep">${s.badge.split('·').slice(1).join('·').trim()}</span>
            <span class="bpc-eval">${s.eval}</span>
            ${extra}
          </div>
        </div>
        <button class="btn primary sm" data-add-q="1">+ 문제 추가</button>
      </div>
      <div class="bpc-grid">
        <div class="bpc-col">
          <h4>공략 포인트</h4>
          <ul class="strategy-list">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </div>
        <div class="bpc-col">
          <h4>답변 템플릿</h4>
          <ol class="template-list">${s.template.map((t, i) => `<li><span class="tpl-text">${esc(t)}</span><button class="mini-say" data-say-tpl="${part}-${i}" aria-label="듣기">🔊</button></li>`).join('')}</ol>
        </div>
      </div>`;
  }

  function foldersFor() { return bankModel(state.bankPart); }

  function matches(item, q) {
    if (!q) return true;
    const hay = [item.title, item.question, item.questionKo, item.passage, item.tip,
      (item.answers || []).map((a) => a.label + ' ' + a.en + ' ' + a.ko).join(' '),
      (item.keys || []).join(' ')].join(' ').toLowerCase();
    return hay.includes(q.toLowerCase());
  }

  function statusOf(id) { return BANK.status[id] || ''; }
  function isSeen(id) { return !!BANK.seen[id] || !!BANK.status[id]; }

  function itemStatusChips(item) {
    const st = statusOf(item.id);
    return `<span class="mini-status">${st === 'known' ? '✅ 외움' : st === 'hard' ? '🤯 어려움' : ''}</span>`;
  }

  function answerBlock(item, a, idx) {
    const sayId = 'say-' + item.id.replace(/[^a-zA-Z0-9_-]/g, '') + '-' + idx;
    const labelClass = /동의|찬성/.test(a.label) ? 'agree' : /비동의|반대/.test(a.label) ? 'disagree' : 'neutral';
    return `
      <div class="ans-block">
        <div class="ans-head">
          <span class="ans-chip ${labelClass}">${item.part === 5 ? '답변 - ' : ''}${esc(a.label)}</span>
          <button class="mini-say" data-say="${sayId}" aria-label="${esc(a.label)} 답변 듣기">🔊 듣기</button>
        </div>
        <p class="ans-en" id="${sayId}">${highlightEn(a.en)}</p>
        ${a.ko ? `<p class="ans-ko">${item.part === 5 ? '<b class="ans-ko-tag">답변 해석</b>' : ''}${esc(a.ko)}</p>` : ''}
      </div>`;
  }

  function splitSentences(text) {
    const out = [];
    let buf = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      buf += ch;
      if (ch === '.' || ch === '!' || ch === '?') {
        const next = text[i + 1];
        if (next === undefined || next === ' ') {
          out.push(buf.trim());
          buf = '';
          if (next === ' ') i++;
        }
      }
    }
    if (buf.trim()) out.push(buf.trim());
    return out;
  }

  function keySentences(item) {
    const out = [];
    (item.answers || []).forEach((a) => {
      const sents = splitSentences(String(a.en || ''));
      const picked = sents.filter((s) => /^(First,|Second,|Third,|For example,|For these reasons,|Also,|However,|I have two reasons)/.test(s));
      picked.slice(0, 4).forEach((s) => out.push({ label: a.label, text: s }));
    });
    return out;
  }

  function itemDetailHTML(item) {
    const st = statusOf(item.id);
    const blocks = [];
    if (item.date) blocks.push(`<div class="src-date" title="${esc(item.dateNote || '')}">(${esc(item.date)})</div>`);
    if (item.part === 1) {
      blocks.push(`<div class="q-block"><div class="qb-label">READ ALOUD · 지문 <button class="mini-say" data-say="pass-${item.id}" aria-label="지문 듣기">🔊 지문 듣기</button></div><p class="qb-en" id="pass-${item.id}">${esc(item.passage)}</p></div>`);
    } else if (item.part === 2) {
      blocks.push(`<div class="q-photo"><img src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy"></div>`);
    } else if (item.part === 3) {
      blocks.push(`<div class="q-block"><div class="qb-label">QUESTION <button class="mini-say" data-say="q-${item.id}" aria-label="질문 듣기">🔊 질문 듣기</button></div><p class="qb-en" id="q-${item.id}">${esc(item.question)}</p>
        ${item.questionKo ? `<p class="qb-ko">${esc(item.questionKo)}</p>` : ''}
        ${item.options ? `<div class="q-options">${item.options.map((o) => `<span>${esc(o)}</span>`).join('')}</div>` : ''}</div>`);
    } else if (item.part === 4) {
      if (window.TABLES[item.tableId]) blocks.push(tableHTML(window.TABLES[item.tableId]));
      blocks.push(`<div class="q-block"><div class="qb-label">QUESTION <button class="mini-say" data-say="q-${item.id}" aria-label="질문 듣기">🔊 질문 듣기</button></div><p class="qb-en" id="q-${item.id}">${esc(item.question)}</p>
        ${item.questionKo ? `<p class="qb-ko">${esc(item.questionKo)}</p>` : ''}</div>`);
    } else {
      blocks.push(`<div class="q-block opinion"><div class="qb-label">문제 · QUESTION${item.part === 5 && item.type ? ' · ' + esc(item.type) : ''} <button class="mini-say" data-say="q-${item.id}" aria-label="문제 듣기">🔊 문제 듣기</button></div>
        <p class="qb-en" id="q-${item.id}">${esc(item.question)}</p>
        ${item.questionKo ? `${item.part === 5 ? '<div class="qb-label sub">문제 해석</div>' : ''}<p class="qb-ko">${esc(item.questionKo)}</p>` : ''}</div>`);
    }

    blocks.push(`<div class="ans-list">${(item.answers || []).map((a, i) => answerBlock(item, a, i)).join('')}</div>`);

    if (item.keys && item.keys.length) {
      blocks.push(`<div class="key-block"><h5>핵심 표현 · 포인트</h5><ul>${item.keys.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>`);
    }
    if (item.tip) blocks.push(`<div class="tip-block"><b>전략</b> · ${esc(item.tip)}</div>`);

    const ks = keySentences(item);
    if (ks.length) {
      blocks.push(`<div class="pattern-block"><h5>이 답변의 뼈대 문장</h5><ul>${ks.map((k) => `<li><span class="pk">${esc(k.label)}</span>${highlightEn(k.text)}</li>`).join('')}</ul></div>`);
    }

    blocks.push(`<div class="item-foot">
        <button class="state-btn hard ${st === 'hard' ? 'is-on' : ''}" data-state="hard" data-id="${item.id}">🤯 어려움</button>
        <button class="state-btn known ${st === 'known' ? 'is-on' : ''}" data-state="known" data-id="${item.id}">✅ 외움</button>
        ${item.custom ? `<button class="state-btn del" data-del="${item.id}">🗑 삭제</button>` : ''}
      </div>`);

    return blocks.join('');
  }

  function itemHTML(item, idx) {
    const open = !!state.openItems[item.id];
    const st = statusOf(item.id);
    return `
      <article class="bank-item ${open ? 'is-open' : ''} ${st ? 'st-' + st : ''}" data-item="${item.id}">
        <button class="bi-row" data-toggle="${item.id}" aria-expanded="${open}">
          <span class="bi-no">${pad(idx + 1)}</span>
          <span class="bi-main">
            <span class="bi-title">${esc(item.title)}${item.custom ? '<em class="mine">내가 추가</em>' : ''}</span>
            <span class="bi-sub">${item.date ? `<i class="bi-date">(${esc(item.date)})</i> ` : ''}${esc((item.question || item.passage || '').slice(0, 84))}${(item.question || item.passage || '').length > 84 ? '…' : ''}</span>
          </span>
          <span class="bi-right">
            ${item.type ? `<span class="type-chip">${esc(item.type)}</span>` : ''}
            ${st === 'known' ? '<span class="st-dot known">✅</span>' : st === 'hard' ? '<span class="st-dot hard">🤯</span>' : ''}
            <span class="chev">▸</span>
          </span>
        </button>
        <div class="bi-body" ${open ? '' : 'hidden'}>${open ? itemDetailHTML(item) : ''}</div>
      </article>`;
  }

  function renderBank() {
    $('#bankParts').innerHTML = partChipsHTML();
    $('#bankPartCard').innerHTML = strategyHTML(state.bankPart);
    $$('#bankFilters .state-chip').forEach((b) => b.classList.toggle('is-on', b.dataset.filter === state.bankFilter));
    if ($('#bankSearch').value !== state.bankQuery) $('#bankSearch').value = state.bankQuery;

    const q = state.bankQuery.trim();
    const folders = foldersFor();
    let html = '';
    let visible = 0;
    let known = 0;
    let hard = 0;
    let total = 0;

    folders.forEach((f) => {
      let items = f.items;
      total += items.length;
      items.forEach((it) => {
        if (statusOf(it.id) === 'known') known++;
        if (statusOf(it.id) === 'hard') hard++;
      });
      items = items.filter((it) => {
        if (!matches(it, q)) return false;
        const st = statusOf(it.id);
        if (state.bankFilter === 'hard') return st === 'hard';
        if (state.bankFilter === 'known') return st === 'known';
        if (state.bankFilter === 'new') return !isSeen(it.id);
        return true;
      });
      if (!items.length) return;
      visible += items.length;
      const fKnown = items.filter((it) => statusOf(it.id) === 'known').length;
      const openKey = state.bankPart + ':' + f.key;
      const isOpen = state.openFolders[openKey] === true;
      html += `
        <section class="folder ${isOpen ? 'is-open' : ''}" data-folder="${openKey}">
          <button class="folder-head" data-folder-toggle="${openKey}" aria-expanded="${isOpen}">
            <span class="folder-arrow">▸</span>
            <span class="folder-name">${esc(f.title)}</span>
            <span class="folder-meta">${items.length}문제 · 외움 ${fKnown}</span>
          </button>
          <div class="folder-body" ${isOpen ? '' : 'hidden'}>
            ${items.map((it, i) => itemHTML(it, i)).join('')}
          </div>
        </section>`;
    });

    $('#bankFolders').innerHTML = html;
    $('#bankEmpty').hidden = visible > 0;
    let coreKnown = known;
    let coreTotal = total;
    if (state.bankPart === 5) {
      $('#bankProgress').innerHTML = `<span>외운 문제 <b>${coreKnown}</b>/${coreTotal}</span>` +
        `<span class="bp-bonus">예상복원 <b>${bankCount(5)}</b>문항</span>` +
        `<span class="bp-hard">🤯 <b>${hard}</b></span>`;
    } else {
      $('#bankProgress').innerHTML = `<span>외운 문제 <b>${coreKnown}</b>/${coreTotal}</span>` +
        `<span class="bp-hard">🤯 <b>${hard}</b></span>`;
    }
    $('#bankPill').textContent = `Part ${state.bankPart} · ${bankCount(state.bankPart)}문항`;
  }

  function findBankItem(id) {
    for (const f of foldersFor()) {
      const hit = f.items.find((it) => it.id === id);
      if (hit) return { item: hit, folder: f };
    }
    return null;
  }

  /* ---------------- status toggles ---------------- */
  function setStatus(id, st) {
    if (!BANK.status) BANK.status = {};
    if (BANK.status[id] === st) delete BANK.status[id];
    else BANK.status[id] = st;
    BANK.seen[id] = true;
    saveBank();
    renderBank();
  }

  /* ---------------- add question ---------------- */
  function openAddQuestion() {
    const part = state.bankPart;
    const s = PART_STRATEGY[part];
    openOverlay(`
      <span class="ov-kicker">Part ${part} · ${s.ko}</span>
      <h3>문제 추가</h3>
      <p class="ov-sub">내가 만든 문제와 답안을 저장합니다. 이 브라우저(localStorage)에만 보관되고, 목록에 바로 나타납니다.</p>
      <div class="add-form">
        <label><span>주제 / 제목</span><input id="fTitle" type="text" placeholder="예: 가사분담"></label>
        <label><span>질문 (영어)</span><textarea id="fQ" rows="3" placeholder="Do you agree or disagree with the following statement? ..."></textarea></label>
        <label><span>질문 해석 (선택)</span><textarea id="fQKo" rows="2" placeholder="다음 의견에 동의하나요? ..."></textarea></label>
        <div class="add-answer">
          <label class="inline"><span>답변 1 라벨</span><input id="fL1" type="text" value="${part === 5 ? '동의' : '모범답안'}"></label>
          <label><span>답변 1 (영어)</span><textarea id="fA1" rows="4" placeholder="I agree that ... I have two reasons. First, ..."></textarea></label>
          <label><span>답변 1 해석</span><textarea id="fK1" rows="3" placeholder="...라는 데 동의합니다. 두 가지 이유가 있습니다."></textarea></label>
        </div>
        <div class="add-answer">
          <label class="inline"><span>답변 2 라벨</span><input id="fL2" type="text" value="${part === 5 ? '비동의' : ''}" placeholder="비동의 (선택)"></label>
          <label><span>답변 2 (영어)</span><textarea id="fA2" rows="4" placeholder="I disagree that ..."></textarea></label>
          <label><span>답변 2 해석</span><textarea id="fK2" rows="3"></textarea></label>
        </div>
      </div>
      <div class="ov-actions">
        <button class="btn ghost" id="addCancel">취소</button>
        <button class="btn primary" id="addSave">저장</button>
      </div>`);
    $('#addCancel').addEventListener('click', closeOverlay);
    $('#addSave').addEventListener('click', () => {
      const title = ($('#fTitle').value || '').trim();
      const question = ($('#fQ').value || '').trim();
      const a1 = ($('#fA1').value || '').trim();
      if (!title || !question || !a1) { toast('제목·질문·답변 1은 꼭 입력해 주세요.'); return; }
      const answers = [
        { label: ($('#fL1').value || '모범답안').trim(), en: a1, ko: ($('#fK1').value || '').trim() }
      ];
      const a2 = ($('#fA2').value || '').trim();
      if (a2) answers.push({ label: ($('#fL2').value || '답변 2').trim(), en: a2, ko: ($('#fK2').value || '').trim() });
      const item = {
        id: 'my-' + Date.now().toString(36),
        title, question,
        questionKo: ($('#fQKo').value || '').trim(),
        catKey: '',
        type: part === 5 ? '찬반' : '',
        answers,
        added: new Date().toISOString()
      };
      CUSTOM[part] = CUSTOM[part] || [];
      CUSTOM[part].push(item);
      saveCustom();
      if (part === 5) state.openFolders['5:mine'] = true;
      state.openItems[item.id] = true;
      closeOverlay();
      renderBank();
      toast('문제를 추가했습니다.');
    });
  }

  /* =====================================================================
     PATTERNS
     ===================================================================== */
  function renderPatterns() {
    $$('#patternTabs .seg-tab').forEach((b) => b.classList.toggle('is-on', b.dataset.ptab === state.patternTab));
    const body = $('#patternBody');
    if (state.patternTab === 'strategy') {
      const wrap = $('#patternSearchWrap');
      if (wrap) wrap.hidden = true;
      body.innerHTML = `
        <p class="bank-lead">파트별로 무엇을 먼저 보고, 어떤 문장 틀로 답할지 정리했습니다. <b>답변 템플릿</b>은 그대로 외워 두면 60초 구성이 됩니다.</p>
        <div class="strategy-cards">
          ${[1, 2, 3, 4, 5].map((p) => {
            const s = PART_STRATEGY[p];
            return `<article class="strategy-card">
              <div class="sc-head">
                <span class="sc-no">PART ${p}</span>
                <h3>${s.ko} <em>${s.en}</em></h3>
                <span class="sc-badge">${s.badge}</span>
              </div>
              <div class="sc-grid">
                <div><h4>공략 포인트</h4><ul class="strategy-list">${s.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
                <div><h4>답변 템플릿</h4><ol class="template-list">${s.template.map((t, i) => `<li><span class="tpl-text">${esc(t)}</span><button class="mini-say" data-say-tpl="${p}-${i}">🔊</button></li>`).join('')}</ol></div>
              </div>
            </article>`;
          }).join('')}
        </div>`;
      return;
    }

    const q = state.patternQuery.trim().toLowerCase();
    const wrap = $('#patternSearchWrap');
    if (wrap) {
      wrap.hidden = false;
      const inp = $('#patternSearch');
      if (inp && inp.value !== state.patternQuery) inp.value = state.patternQuery;
    }
    let html = '';
    let shown = 0;
    html += '<div class="pattern-groups">';
    (window.SENTENCE_PATTERNS || []).forEach((g) => {
      const items = g.items.filter((it) => !q || (it.en + ' ' + it.ko).toLowerCase().includes(q));
      if (!items.length) return;
      shown += items.length;
      const open = q ? true : state.patternOpen[g.no] !== false;
      html += `<section class="pattern-group ${open ? 'is-open' : ''}" data-pgroup="${g.no}">
        <button class="pg-head" data-pgroup-toggle="${g.no}" aria-expanded="${open}">
          <span class="pg-arrow">▸</span>
          <span class="pg-no">${g.no}</span>
          <span class="pg-title">${esc(g.pattern)}<em>${esc(g.patternKo)}</em></span>
          <span class="pg-count">${items.length}</span>
        </button>
        <div class="pg-body" ${open ? '' : 'hidden'}>
          ${items.map((it, i) => {
            const sid = 'pat-' + g.no + '-' + i;
            return `<div class="pt-row">
              <div class="pt-texts"><p class="pt-en" id="${sid}">${esc(it.en)}</p><p class="pt-ko">${esc(it.ko)}</p></div>
              <button class="mini-say" data-say="${sid}" aria-label="듣기">🔊</button>
            </div>`;
          }).join('')}
        </div>
      </section>`;
    });
    html += '</div>';
    if (!shown) html += '<p class="bank-empty">조건에 맞는 패턴이 없습니다. 검색어를 바꿔 보세요.</p>';
    body.innerHTML = html;
  }

  /* =====================================================================
     HOME RENDER
     ===================================================================== */
  function renderHome() {
    const grid = $('#setGrid');
    grid.innerHTML = EXAM_SETS.map((set, i) => `
      <article class="set-card">
        <div class="set-top">
          <span class="set-label">${set.label}</span>
          <span class="set-meta">11문항 · 약 20분</span>
        </div>
        <h3>${set.title}</h3>
        <p class="blurb">${set.blurb}</p>
        <div class="tags">${set.tags.map((t) => `<span>${t}</span>`).join('')}</div>
        <button class="btn primary" data-set="${i}">모의고사 시작</button>
      </article>`).join('');

    $('#partGrid').innerHTML = [1, 2, 3, 4, 5].map((p) => {
      const s = PART_STRATEGY[p];
      const count = bankCount(p);
      return `
      <button class="part-card" data-go="bank" data-part-go="${p}">
        <span class="part-no">PART ${p}</span>
        <strong>${s.ko}</strong>
        <em>${s.badge.replace(/^Q[0-9–]+\s*·\s*/, '')}</em>
        <span class="count">${count}문항${p === 5 ? ' · 예상복원' : ''}</span>
        <span class="part-bar"><i style="width:${Math.min(100, count / 14 * 100)}%"></i></span>
      </button>`;
    }).join('');
  }

  /* =====================================================================
     OVERLAY
     ===================================================================== */
  function openOverlay(html, opts = {}) {
    const ov = $('#overlay');
    const card = $('#overlayCard');
    card.className = 'overlay-card' + (opts.wide ? ' wide' : '');
    card.innerHTML = html;
    ov.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeOverlay() {
    $('#overlay').hidden = true;
    document.body.style.overflow = '';
  }

  function micLineHTML() {
    if (state.mic.status === 'ok') return '<div class="ov-mic ok"><span class="dot"></span> 마이크 준비됨 · 답변이 문항별로 녹음됩니다</div>';
    if (state.mic.status === 'denied') return '<div class="ov-mic err"><span class="dot"></span> 마이크 권한이 거부되었습니다 · 타이머 모드로 진행됩니다</div>';
    if (state.mic.status === 'unsupported') return '<div class="ov-mic err"><span class="dot"></span> 이 브라우저는 녹음을 지원하지 않습니다 · 타이머 모드로 진행됩니다</div>';
    return '<div class="ov-mic"><span class="dot"></span> 시작을 누르면 마이크 권한을 요청합니다</div>';
  }

  function setIntroHTML(set) {
    return `
      <span class="ov-kicker">${set.label} · 실전 모의고사</span>
      <h3>${set.title}</h3>
      <p class="ov-sub">${set.blurb}</p>
      <ul class="ov-list">
        <li><span class="k">문항</span><span class="v">Q1 – Q11 · 약 20분</span></li>
        <li><span class="k">구성</span><span class="v">낭독 2 · 사진 2 · 듣고 답하기 3 · 표 3 · 의견 1</span></li>
        <li><span class="k">진행</span><span class="v">준비 → 비프음 → 자동 답변 시작</span></li>
      </ul>
      <div class="ov-note">Part 3·4의 질문은 화면에 나오지 않고 음성으로만 재생됩니다. 소리를 켜고 이어폰을 착용하세요. 답변은 문항별로 녹음되어 결과에서 다시 들을 수 있습니다.</div>
      <label class="ov-toggle"><input type="checkbox" id="optHide" ${state.settings.hideQuestions ? 'checked' : ''}> Part 3·4 질문을 화면에 표시하지 않음 (실전 동일)</label>
      ${micLineHTML()}
      <div class="ov-actions">
        <button class="btn ghost" id="ovCancel">취소</button>
        <button class="btn primary" id="ovStart">시작하기</button>
      </div>`;
  }

  function openSetIntro(set) {
    openOverlay(setIntroHTML(set));
    $('#ovCancel').addEventListener('click', () => closeOverlay());
    $('#optHide').addEventListener('change', (e) => { state.settings.hideQuestions = e.target.checked; saveSettings(); });
    $('#ovStart').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '마이크 확인 중…';
      await ensureMic();
      closeOverlay();
      primerSpeech();
      const items = set.questions.map((q) => ({ ...q, setId: set.id, setLabel: set.label }));
      startSession({ mode: 'exam', set, items });
    });
  }

  function primerSpeech() {
    unlockAudio();
    speak('This is the TOEIC Speaking mock test.');
  }

  function confirmExit() {
    openOverlay(`
      <span class="ov-kicker">시험 중단</span>
      <h3>지금 나가시겠어요?</h3>
      <p class="ov-sub">진행 중인 시험과 녹음은 저장되지 않습니다.</p>
      <div class="ov-actions">
        <button class="btn ghost" id="exitNo">계속하기</button>
        <button class="btn primary" id="exitYes">나가기</button>
      </div>`);
    $('#exitNo').addEventListener('click', closeOverlay);
    $('#exitYes').addEventListener('click', () => {
      closeOverlay();
      endSession();
      showScreen('screen-home');
    });
  }

  /* =====================================================================
     SESSION
     ===================================================================== */
  function startSession({ mode, set, items }) {
    if (session) endSession();
    session = {
      mode, set, items,
      idx: 0,
      phase: 'idle',
      gen: 0,
      deadline: 0,
      total: 0,
      raf: 0,
      recordings: {},
      answers: {},
      tableRead: {},
      startedAt: performance.now(),
      rec: null,
      autoNext: null
    };
    showScreen('screen-exam');
    startWave();
    $('#btnSkip').disabled = false;
    enterQuestion();
  }

  function endSession() {
    if (!session) return;
    cancelAnimationFrame(session.raf);
    clearTimeout(session.autoNext);
    stopSpeech();
    stopRec();
    cancelAnimationFrame(state.waveRaf);
    state.waveRaf = 0;
    releaseMic();
    session = null;
    closeOverlay();
  }

  function current() {
    return session ? session.items[session.idx] : null;
  }

  function updateChrome(q) {
    if (!session) return;
    $('#qNow').textContent = q.n;
    const chip = $('#partChip');
    chip.textContent = `Part ${q.part} · ${PART_INFO[q.part].ko}`;
    const total = session.items.length;
    const pct = total > 1 ? (session.idx / (total - 1)) * 100 : 100;
    $('#examBar').style.width = Math.min(100, pct) + '%';
  }

  function timerScale() {
    const f = Number(window.__toeicTimerScale);
    return Number.isFinite(f) && f > 0 ? f : 1;
  }

  function startCountdown(phase, seconds, onDone) {
    const s = session;
    if (!s) return;
    s.gen++;
    const gen = s.gen;
    s.phase = phase;
    s.total = seconds;
    const real = Math.max(0.4, seconds * timerScale());
    s.deadline = performance.now() + real * 1000;
    s.onDone = onDone;
    setPanelPhase(phase, q_phaseLabel(phase), q_phaseSub(phase));
    setSkipFor(phase);
    cancelAnimationFrame(s.raf);
    const loop = () => {
      if (!session || session.gen !== gen) return;
      const leftMs = session.deadline - performance.now();
      const left = Math.max(0, leftMs / 1000);
      paintTimer(left, session.total, phase);
      if (leftMs <= 0) {
        session.raf = 0;
        if (onDone) onDone();
        return;
      }
      session.raf = requestAnimationFrame(loop);
    };
    session.raf = requestAnimationFrame(loop);
    paintTimer(real, s.total, phase);
  }

  function q_phaseLabel(phase) {
    return {
      prep: '준비 시간', answer: '답변 시간', table: '표 읽기', listen: '질문 듣기', starting: '답변 시작', between: '다음 문항'
    }[phase] || '준비 시간';
  }
  function q_phaseSub(phase) {
    return { prep: 'PREPARE', answer: 'SPEAK', table: 'READ', listen: 'LISTEN', starting: 'READY', between: 'NEXT' }[phase] || '';
  }

  function setPanelPhase(phase) {
    if (session) session.phase = phase;
    const panel = $('#examPanel');
    panel.dataset.phase = phase;
    $('#phaseLabel').textContent = q_phaseLabel(phase);
    $('#timeSub').textContent = q_phaseSub(phase);
  }

  function setSkipFor(phase) {
    const btn = $('#btnSkip');
    if (phase === 'prep') { btn.textContent = '준비 건너뛰기'; btn.disabled = false; }
    else if (phase === 'table') { btn.textContent = '표 다 읽었어요'; btn.disabled = false; }
    else if (phase === 'listen') { btn.textContent = '질문 건너뛰기'; btn.disabled = false; }
    else if (phase === 'answer') { btn.textContent = '답변 끝내기'; btn.disabled = false; }
    else if (phase === 'starting') { btn.textContent = '잠시만요…'; btn.disabled = true; }
    else { btn.textContent = '다음 문항'; btn.disabled = true; }
  }

  function paintTimer(leftSec, totalSec, phase) {
    const frac = totalSec > 0 ? Math.max(0, Math.min(1, leftSec / totalSec)) : 0;
    const C = 2 * Math.PI * 52;
    const ring = $('#ringFg');
    if (ring) {
      ring.style.strokeDasharray = C.toFixed(1);
      ring.style.strokeDashoffset = (C * (1 - frac)).toFixed(1);
    }
    const t = $('#timeLeft');
    if (t) t.textContent = mmss(leftSec);
    if (phase === 'answer' && state.settings.sound) {
      const whole = Math.ceil(leftSec);
      if (whole <= 3 && whole > 0 && session && session._lastTick !== whole) {
        session._lastTick = whole;
        tick();
      }
    }
  }

  /* ---------------- question stage ---------------- */
  function renderStage(q) {
    const stage = $('#examStage');
    const head = `
      <div class="q-head">
        <span class="q-num">QUESTION ${q.n}</span>
        <span class="q-type">Part ${q.part} · ${PART_INFO[q.part].ko}</span>
        ${q.date ? `<span class="date-chip on-exam" title="${esc(q.dateNote || '')}">(${esc(q.date)})</span>` : ''}
      </div>`;

    if (q.part === 1) {
      stage.innerHTML = `<div class="exam-stage-inner">${head}
        <h2 class="q-task">Read the text aloud.</h2>
        <div class="card-surface passage"><div class="passage-tag">Read aloud · ${q.label}</div><p>${q.passage}</p></div>
      </div>`;
    } else if (q.part === 2) {
      stage.innerHTML = `<div class="exam-stage-inner">${head}
        <h2 class="q-task">Describe the picture in as much detail as you can.</h2>
        <div class="card-surface photo-card"><img src="${q.image}" alt="${q.imageAlt || ''}" decoding="async"><span class="photo-cap">${q.label}</span></div>
      </div>`;
    } else if (q.part === 3) {
      stage.innerHTML = `<div class="exam-stage-inner">${head}
        <h2 class="q-task">Listen to the question and answer it.</h2>
        ${audioCardHTML(q)}
      </div>`;
    } else if (q.part === 4) {
      stage.innerHTML = `<div class="exam-stage-inner">${head}
        <h2 class="q-task">Answer the questions using the information in the table.</h2>
        ${audioCardHTML(q, { compact: true, hidden: true })}
        ${tableHTML(window.TABLES[q.tableId])}
      </div>`;
    } else {
      stage.innerHTML = `<div class="exam-stage-inner">${head}
        <h2 class="q-task">Give your opinion on the topic.</h2>
        <div class="card-surface opinion-card">
          <span class="opinion-kicker">EXPRESS AN OPINION · 60 SEC</span>
          <p class="opinion-q">${q.prompt}</p>
          ${(q.options && q.options.length) ? `<div class="opinion-options">${q.options.map((o) => `<span>${o}</span>`).join('')}</div>` : ''}
        </div>
      </div>`;
    }
    stage.scrollTop = 0;
  }

  function audioCardHTML(q, opts) {
    opts = opts || {};
    const revealVisible = !state.settings.hideQuestions || !audioCapable();
    return `
      <div class="card-surface audio-card${opts.compact ? ' compact' : ''}" id="audioCard"${opts.hidden ? ' hidden' : ''}>
        <div class="speaker-anim"><div class="core">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>
        </div></div>
        <div class="audio-copy">
          <h3 class="audio-title" id="audioTitle">질문을 듣는 중<span class="listen-dots"><i></i><i></i><i></i></span></h3>
          <p class="audio-sub" id="audioSub">이 질문은 화면에 표시되지 않습니다. 실제 시험처럼 음성으로만 재생됩니다.</p>
        </div>
        <div class="audio-actions">
          <button class="btn ghost sm" id="btnReplay" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72L19 12z"/></svg> 질문 다시 듣기
          </button>
        </div>
        <div class="question-reveal" id="qReveal" ${revealVisible ? '' : 'hidden'}>
          <div class="qr-label">QUESTION SCRIPT</div>
          <p>${q.questionText || q.speak || ''}</p>
        </div>
        ${(q.options && q.options.length) ? `<div class="question-reveal" ${revealVisible ? '' : 'hidden'} id="qOptions"><div class="qr-label">CHOICES</div><p>${q.options.join(' · ')}</p></div>` : ''}
      </div>`;
  }

  function tableHTML(t) {
    if (!t) return '';
    const head = `<tr>${t.head.map((h) => `<th>${h}</th>`).join('')}</tr>`;
    const rows = t.rows.map((r) => `<tr>${r.map((c) => `<td>${cellHTML(c)}</td>`).join('')}</tr>`).join('');
    return `
      <div class="card-surface table-card">
        <div class="table-head"><h3>${t.title}</h3><span>${t.subtitle}</span></div>
        <div style="overflow-x:auto"><table class="cbt-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
        ${t.footnote ? `<div class="table-foot">${t.footnote}</div>` : ''}
      </div>`;
  }
  function cellHTML(c) {
    if (c === null || c === undefined || c === '') return '—';
    if (typeof c === 'object') {
      if (c.tone) return `<span class="badge ${c.tone}">${c.text}</span>`;
      return c.strike ? `<span class="strike">${c.text}</span>` : c.text;
    }
    return String(c);
  }

  function setAudioState(kind, q) {
    const title = $('#audioTitle');
    const sub = $('#audioSub');
    const card = $('#audioCard');
    if (!title || !sub || !card) return;
    if (kind === 'listen') {
      card.classList.add('is-speaking');
      title.innerHTML = '질문을 듣는 중<span class="listen-dots"><i></i><i></i><i></i></span>';
      sub.textContent = '이 질문은 화면에 표시되지 않습니다. 실제 시험처럼 음성으로만 재생됩니다.';
    } else if (kind === 'prep') {
      card.classList.remove('is-speaking');
      title.textContent = '답변을 준비하세요';
      sub.textContent = q.part === 4 ? '표를 보면서 답변을 정리하세요. 질문은 다시 들을 수 있습니다.' : '질문을 떠올리며 답변을 정리하세요.';
    } else if (kind === 'answer') {
      card.classList.remove('is-speaking');
      title.textContent = '답변 중';
      sub.textContent = '실전처럼 또렷하고 자연스럽게 말해 보세요.';
    }
    const reveal = $('#qReveal');
    if (reveal && kind !== 'listen') {
      if (!state.settings.hideQuestions || !audioCapable()) reveal.hidden = false;
    }
  }

  function replayQuestion(q) {
    if (!state.settings.sound) enableSound(true);
    const line = q.part >= 3 && q.speak ? `Question ${q.n}. ${q.speak}` : (q.speak || q.questionText || q.prompt);
    stopSpeech();
    speakSequence([line], null);
    const card = $('#audioCard');
    if (card) {
      card.classList.add('is-speaking');
      setTimeout(() => card.classList.remove('is-speaking'), 2500);
    }
  }

  /* ---------------- flow ---------------- */
  function enterQuestion() {
    DBG('enterQuestion', { idx: session && session.idx });
    const s = session;
    if (!s) return;
    const q = current();
    if (!q) return finishExam();

    updateChrome(q);
    renderStage(q);
    s.phase = 'idle';
    s._lastTick = 0;
    s.answerStart = 0;
    setMicLive(false);

    if (q.part === 4 && !s.tableRead[q.tableId]) {
      s.tableRead[q.tableId] = true;
      return runTable(q);
    }
    if (q.speak && q.part >= 3) prefetchAudio(`Question ${q.n}. ${q.speak}`);
    if (q.part === 1 && q.passage) prefetchAudio(q.passage);
    if (q.part === 5 && q.prompt) prefetchAudio(q.prompt);
    if (q.part === 3 || q.part === 4) return runListen(q);
    return runPrep(q);
  }

  function runTable(q) {
    DBG('runTable', { n: q.n });
    setPanelPhase('table');
    $('#panelHint').textContent = '표를 먼저 읽습니다. 표의 시간·이름·메모(취소선, 변경)를 확인하세요.';
    startCountdown('table', 45, () => runListen(q));
  }

  function runListen(q) {
    const s = session;
    if (!s) return;
    DBG('runListen', { n: q.n, phase: s.phase });
    s.gen++;
    const gen = s.gen;
    const card = $('#audioCard');
    if (card) card.hidden = false;
    setPanelPhase('listen');
    setSkipFor('listen');
    $('#panelHint').textContent = '질문을 듣고 핵심 단어를 메모하세요.';
    setAudioState('listen', q);

    let started = false;
    const advance = () => {
      if (started) return;
      started = true;
      if (!session || session.gen !== gen) return;
      runPrep(q);
    };

    const lines = q.repeat && q.repeat > 1
      ? [`Question ${q.n}. ${q.speak}`, `Question ${q.n} again. ${q.speak}`]
      : [`Question ${q.n}. ${q.speak}`];
    if (canSpeak(lines[0])) {
      speakSequence(lines, advance);
      setTimeout(advance, q.repeat && q.repeat > 1 ? 24000 : 13000);
      /* 소리가 막혀 시작되지 않으면(아이폰 무음 모드·자동재생 차단) 문제를 화면에 보여 준다 */
      setTimeout(() => {
        if (!session || session.gen !== gen) return;
        const stalled = AUDIO.el && (AUDIO.el.paused || AUDIO.el.currentTime === 0);
        if (!stalled) return;
        const reveal = $('#qReveal');
        if (reveal) reveal.hidden = false;
        const hint = $('#panelHint');
        if (hint) hint.textContent = '소리가 재생되지 않아 질문을 화면에 표시했습니다. 무음 모드를 풀고 “질문 다시 듣기”를 눌러 주세요.';
      }, 1600);
    } else {
      const reveal = $('#qReveal');
      if (reveal) reveal.hidden = false;
      setAudioState('prep', q);
      setTimeout(advance, 500);
    }
  }

  function runPrep(q) {
    const s = session;
    if (!s) return;
    DBG('runPrep', { n: q.n, phase: s.phase });
    s.gen++;
    const gen = s.gen;
    setPanelPhase('prep');
    $('#panelHint').textContent = hintFor(q);
    if (q.part === 3 || q.part === 4) setAudioState('prep', q);

    if (q.part === 1 || q.part === 2) {
      const line = q.part === 1 ? `Question ${q.n}. Read the text aloud.` : `Question ${q.n}. Describe the picture.`;
      speak(line);
    }
    if (q.part === 5) {
      speak(q.prompt);
    }
    startCountdown('prep', q.prep, () => {
      if (!session) return;
      beginAnswer();
    });
  }

  function hintFor(q) {
    return {
      1: '소리 내어 한 번 읽어 보고, 숫자·고유명사에 표시하세요.',
      2: '장소 → 인물 → 사물 → 배경 → 추측 순서로 6칸 메모.',
      3: '첫 문장을 바로 답으로. 이유 2개를 준비하세요.',
      4: '질문의 두 가지를 모두 답하세요. 표의 메모(변경·취소)를 확인.',
      5: '의견 → 이유 2개 + 예시 → 결론 순서로 60초.'
    }[q.part];
  }

  function beginAnswer() {
    DBG('beginAnswer', { phase: dbgPhase() });
    const s = session;
    const q = current();
    if (!s || !q) return;
    if (s.phase === 'answer') return;
    setPanelPhase('starting');
    setSkipFor('starting');
    $('#panelHint').textContent = '곧 답변이 시작됩니다.';
    setAudioState('answer', q);

    const gen = s.gen;
    let fired = false;
    const go = () => {
      if (fired) return;
      fired = true;
      if (!session || session.gen !== gen) return;
      beep();
      s.answerStart = performance.now();
      startRec(q);
      $('#panelHint').textContent = q.answer >= 30 ? '답변이 녹음되고 있습니다. 시간 안에 이유와 예시까지 말해 보세요.' : '답변이 녹음되고 있습니다. 짧고 또렷하게 핵심부터 말하세요.';
      startCountdown('answer', q.answer, () => finishAnswer(true));
    };
    if (canSpeak('Begin speaking now.')) {
      speak('Begin speaking now.', { onend: go, timeoutMs: 1700 });
      setTimeout(go, 1600);
    } else {
      setTimeout(go, 120);
    }
  }

  function finishAnswer(natural) {
    const s = session;
    if (!s) return;
    const q = current();
    s.gen++;
    cancelAnimationFrame(s.raf);
    const dur = s.answerStart ? Math.min(q.answer, (performance.now() - s.answerStart) / 1000) : q.answer;
    if (q) s.answers[recordingKey(q)] = { seconds: Math.round(dur) };
    stopRec();
    stopSpeech();
    setPanelPhase('between');
    $('#phaseLabel').textContent = '답변 완료';
    $('#timeSub').textContent = 'DONE';

    const isLast = s.idx >= s.items.length - 1;
    showBetweenOverlay(q, isLast);
  }

  function showBetweenOverlay(q, isLast) {
    const s = session;
    clearTimeout(s.autoNext);
    const nextQ = isLast ? null : s.items[s.idx + 1];
    openOverlay(`
      <span class="ov-kicker">Q${q.n} 완료 · ${s.answers[recordingKey(q)] ? s.answers[recordingKey(q)].seconds + '초 답변' : ''}</span>
      <h3>${isLast ? '마지막 문항까지 완료했습니다' : '다음 문항으로 넘어갑니다'}</h3>
      <p class="ov-sub">${isLast ? '결과 화면에서 내 녹음과 모범답안을 비교해 보세요.' : `잠시 후 <b>Q${nextQ.n} · Part ${nextQ.part}</b>가 자동으로 시작됩니다.`}</p>
      <div class="ov-actions">
        <button class="btn ghost" id="btnScript">질문 스크립트 보기</button>
        <button class="btn primary" id="btnNext">${isLast ? '결과 보기' : '바로 다음 문항'}</button>
      </div>
      <div class="script-box" id="scriptBox" hidden><b>${q.label}</b><br>${(q.questionText || q.prompt || '지문을 소리 내어 읽는 문항입니다.')}</div>`);

    $('#btnScript').addEventListener('click', () => {
      const box = $('#scriptBox');
      box.hidden = !box.hidden;
      $('#btnScript').textContent = box.hidden ? '질문 스크립트 보기' : '스크립트 숨기기';
    });
    const next = () => {
      if (!session) return;
      clearTimeout(session.autoNext);
      closeOverlay();
      if (isLast) return finishExam();
      session.idx++;
      enterQuestion();
    };
    $('#btnNext').addEventListener('click', next);
    s.autoNext = setTimeout(next, isLast ? 6000 : 2400);
  }

  function finishExam() {
    const s = session;
    if (!s) return;
    const snapshot = {
      mode: s.mode,
      set: s.set,
      items: s.items,
      recordings: s.recordings,
      answers: Object.assign({}, s.answers),
      elapsed: Math.round((performance.now() - s.startedAt) / 1000)
    };
    clearTimeout(s.autoNext);
    stopSpeech();
    stopRec();
    cancelAnimationFrame(state.waveRaf);
    state.waveRaf = 0;
    releaseMic();
    session = null;
    closeOverlay();
    renderResults(snapshot);
    showScreen('screen-results');
  }

  /* =====================================================================
     RESULTS
     ===================================================================== */
  function renderResults(snap) {
    const multi = snap.mode === 'exam';
    $('#resultTitle').textContent = multi ? '모의고사 결과' : '연습 결과';
    $('#resultPill').textContent = multi ? snap.set.label : (snap.items[0] ? 'Q' + snap.items[0].n : '');

    const recorded = snap.items.filter((q) => snap.recordings[recordingKey(q)]).length;
    const totalSec = Object.values(snap.answers).reduce((a, b) => a + (b.seconds || 0), 0);

    $('#resultHero').innerHTML = `
      <div class="result-summary">
        <div>
          <h3>${multi ? snap.set.label + ' · ' + snap.set.title : snap.items[0].label}</h3>
          <p>내 목소리로 남긴 답변과 모범답안을 문항별로 비교해 보세요. 반복해서 들으면 표현이 자연스럽게 익습니다.</p>
        </div>
        <div class="result-stats">
          <div><b>${snap.items.length}</b><span>문항</span></div>
          <div><b>${recorded}</b><span>녹음</span></div>
          <div><b>${mmss(snap.elapsed)}</b><span>소요 시간</span></div>
          <div><b>${mmss(totalSec)}</b><span>실제 발화</span></div>
        </div>
      </div>`;

    const groups = {};
    snap.items.forEach((q) => { (groups[q.part] = groups[q.part] || []).push(q); });

    const body = Object.keys(groups).sort().map((part) => {
      const qs = groups[part];
      return `
        <section class="part-group">
          <div class="part-group-head">
            <strong>Part ${part} · ${PART_INFO[part].ko}</strong>
            <span>${qs.length}문항 · ${PART_INFO[part].instruction}</span>
          </div>
          ${qs.map((q) => resultCard(q, snap)).join('')}
        </section>`;
    }).join('');

    $('#resultList').innerHTML = body + `
      <div class="result-actions">
        <button class="btn primary" id="retryBtn">같은 세트 다시 풀기</button>
        <button class="btn ghost" id="bankBtn">문제은행에서 복습</button>
        <button class="btn ghost" id="homeBtn">홈으로</button>
      </div>`;

    $('#retryBtn').addEventListener('click', () => {
      startSession({ mode: 'exam', set: snap.set, items: snap.items });
    });
    $('#bankBtn').addEventListener('click', () => { openBank(5); });
    $('#homeBtn').addEventListener('click', () => showScreen('screen-home'));

    $$('.r-play-model').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (btn.classList.contains('is-playing')) { stopSpeech(); return; }
        const id = btn.dataset.modelFor;
        const q = snap.items.find((x) => recordingKey(x) === id);
        if (!q) return;
        const text = q.part === 1 ? q.passage : modelAnswerText(q);
        if (!state.settings.sound) enableSound(true);
        stopSpeech();
        speak(text, { rate: 0.98 });
        setBtnPlaying(btn, true);
      });
    });
  }

  function recentForQ(q) {
    return (q && q.part === 5 && q.setId) ? recentById(q.setId + '-q' + q.n) : null;
  }

  function modelAnswerText(q) {
    if (q.part !== 5) return q.model;
    const r = recentForQ(q);
    return r ? r.answers[0].en : q.model;
  }

  function modelAnswerKo(q) {
    if (q.part !== 5) return '';
    const r = recentForQ(q);
    return r ? r.answers[0].ko : '';
  }

  function resultCard(q, snap) {
    const key = recordingKey(q);
    const rec = snap.recordings[key];
    const ans = snap.answers[key];
    const questionLine = q.questionText || q.prompt || (q.part === 1 ? 'Read the text aloud.' : '');
    return `
      <article class="r-card" data-part="${q.part}">
        <div class="r-head">
          <span class="r-num">Q${q.n}</span>
          <span class="r-label">${q.label}</span>
          ${q.date ? `<span class="date-chip" title="${esc(q.dateNote || '')}">${esc(q.date)}</span>` : ''}
          <span class="r-set">${q.setLabel || ''}</span>
        </div>
        ${q.image ? `<div class="r-media"><img src="${q.image}" alt="" loading="lazy"><div class="r-question" style="flex:1"><b>QUESTION</b>${questionLine}</div></div>` : `<div class="r-question"><b>QUESTION</b>${questionLine}</div>`}
        <div class="r-rec">
          ${rec ? `<audio controls preload="metadata" src="${rec.url}"></audio><span class="muted-msg">내 답변${ans ? ' · ' + ans.seconds + '초' : ''}</span>` : `<span class="muted-msg">녹음 없음 — 마이크 권한이 없어 타이머로 진행된 문항입니다.</span>`}
        </div>
        ${q.part === 4 && q.tableId ? `<details><summary style="font-size:12.5px;color:#64748b;cursor:pointer">표 다시 보기</summary>${tableHTML(window.TABLES[q.tableId])}</details>` : ''}
        <div class="r-block">
          <h4>${q.part === 1 ? '낭독 지문' : '모범 답안'}</h4>
          <div class="r-model">${q.part === 1 ? q.passage : modelAnswerText(q)}</div>
          ${q.part === 5 && modelAnswerKo(q) ? `<p class="qb-ko">${esc(modelAnswerKo(q))}</p>` : ''}
        </div>
        <div class="r-block">
          <h4>핵심 표현 · 포인트</h4>
          <ul class="r-keys">${((recentForQ(q) || {}).keys || q.keys || []).map((k) => `<li>${k}</li>`).join('')}</ul>
        </div>
        <div class="r-tip"><b>전략</b> · ${(recentForQ(q) || {}).tip || q.tip || ''}</div>
        <div><button class="btn ghost sm r-play-model" data-model-for="${key}">🔊 모범답안 듣기</button></div>
      </article>`;
  }

  /* =====================================================================
     NAVIGATION HELPERS
     ===================================================================== */
  function openBank(part) {
    if (part) state.bankPart = Number(part);
    state.bankQuery = '';
    state.bankFilter = 'all';
    renderBank();
    showScreen('screen-bank');
  }
  function openPatterns(tab) {
    if (tab) state.patternTab = tab;
    renderPatterns();
    showScreen('screen-patterns');
  }

  /* =====================================================================
     EVENTS
     ===================================================================== */
  function boot() {
    initTTS();
    renderHome();
    renderBank();

    $('#heroStart').addEventListener('click', () => {
      const el = $('#sets');
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const first = document.querySelector('[data-set="0"]');
      if (first) setTimeout(() => first.focus({ preventScroll: true }), 500);
    });

    document.addEventListener('click', (e) => {
      const scrollBtn = e.target.closest('[data-scroll]');
      if (scrollBtn) {
        const target = document.querySelector(scrollBtn.dataset.scroll);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      const goBtn = e.target.closest('[data-go]');
      if (goBtn) {
        if (goBtn.dataset.go === 'bank') openBank(goBtn.dataset.partGo || 5);
        else if (goBtn.dataset.go === 'patterns') openPatterns();
      }

      const setBtn = e.target.closest('[data-set]');
      if (setBtn) {
        const set = EXAM_SETS[Number(setBtn.dataset.set)];
        if (set) openSetIntro(set);
      }

      const partBtn = e.target.closest('[data-part]');
      if (partBtn && !partBtn.closest('[data-bank-part]') && !partBtn.closest('.r-card')) {
        openBank(Number(partBtn.dataset.part));
      }

      const homeBtn = e.target.closest('[data-home]');
      if (homeBtn) {
        if (session) endSession();
        showScreen('screen-home');
      }

      const chip = e.target.closest('[data-bank-part]');
      if (chip) { state.bankPart = Number(chip.dataset.bankPart); state.openItems = {}; renderBank(); }

      const filter = e.target.closest('[data-filter]');
      if (filter) { state.bankFilter = filter.dataset.filter; renderBank(); }

      const addBtn = e.target.closest('[data-add-q]');
      if (addBtn) openAddQuestion();

      const fToggle = e.target.closest('[data-folder-toggle]');
      if (fToggle) {
        const k = fToggle.dataset.folderToggle;
        state.openFolders[k] = !state.openFolders[k];
        renderBank();
      }

      const iToggle = e.target.closest('[data-toggle]');
      if (iToggle) {
        const id = iToggle.dataset.toggle;
        state.openItems[id] = !state.openItems[id];
        if (state.openItems[id] && !BANK.seen[id]) { BANK.seen[id] = true; saveBank(); }
        renderBank();
      }

      const sayBtn = e.target.closest('[data-say]');
      if (sayBtn) {
        e.stopPropagation();
        if (sayBtn.classList.contains('is-playing')) stopSpeech();
        else speakFromEl(sayBtn.dataset.say);
      }

      const tplBtn = e.target.closest('[data-say-tpl]');
      if (tplBtn) {
        e.stopPropagation();
        if (tplBtn.classList.contains('is-playing')) { stopSpeech(); return; }
        const key = tplBtn.dataset.sayTpl.split('-');
        const p = Number(key[0]);
        const i = Number(key[1]);
        const text = PART_STRATEGY[p].template[i].replace(/___/g, 'your answer');
        if (!state.settings.sound) enableSound(true);
        speak(text, { rate: 0.95 });
      }

      const stateBtn = e.target.closest('[data-state]');
      if (stateBtn) { e.stopPropagation(); setStatus(stateBtn.dataset.id, stateBtn.dataset.state); }

      const delBtn = e.target.closest('[data-del]');
      if (delBtn) {
        const id = delBtn.dataset.del;
        Object.keys(CUSTOM).forEach((p) => {
          CUSTOM[p] = (CUSTOM[p] || []).filter((c) => c.id !== id);
        });
        delete BANK.status[id];
        saveCustom(); saveBank();
        renderBank();
        toast('내가 추가한 문제를 삭제했습니다.');
      }

      const ptab = e.target.closest('[data-ptab]');
      if (ptab) { state.patternTab = ptab.dataset.ptab; renderPatterns(); }

      const pg = e.target.closest('[data-pgroup-toggle]');
      if (pg) {
        const no = pg.dataset.pgroupToggle;
        state.patternOpen[no] = state.patternOpen[no] === false;
        renderPatterns();
      }
    });

    $('#bankSearch').addEventListener('input', (e) => {
      state.bankQuery = e.target.value;
      clearTimeout(state._searchT);
      state._searchT = setTimeout(() => { renderBank(); }, 200);
    });

    $('#bankRandom').addEventListener('click', () => {
      const all = [];
      foldersFor().forEach((f) => f.items.forEach((it) => all.push({ it, f })));
      const pool = all.filter((x) => matches(x.it, state.bankQuery.trim()));
      if (!pool.length) { toast('문제가 없습니다.'); return; }
      const pick = pool[Math.floor(Math.random() * pool.length)];
      state.openFolders[state.bankPart + ':' + pick.f.key] = true;
      state.openItems[pick.it.id] = true;
      if (!BANK.seen[pick.it.id]) { BANK.seen[pick.it.id] = true; saveBank(); }
      renderBank();
      const el = document.querySelector(`[data-item="${pick.it.id}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('🎲 ' + pick.it.title);
    });

    $('#bankExpandAll').addEventListener('click', () => {
      const folders = foldersFor();
      const anyClosed = folders.some((f) => state.openFolders[state.bankPart + ':' + f.key] !== true);
      folders.forEach((f) => { state.openFolders[state.bankPart + ':' + f.key] = anyClosed; });
      if (anyClosed) folders.forEach((f) => f.items.forEach((it) => { state.openItems[it.id] = true; }));
      renderBank();
      $('#bankExpandAll').textContent = anyClosed ? '모두 접기' : '모두 펼치기';
    });

    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'patternSearch') {
        state.patternQuery = e.target.value;
        const val = state.patternQuery;
        clearTimeout(state._psearchT);
        state._psearchT = setTimeout(() => { renderPatterns(); }, 200);
      }
    });

    document.querySelector('.site-nav').addEventListener('click', (e) => {
      const b = e.target.closest('[data-scroll]');
      if (!b) return;
      e.preventDefault();
      const t = document.querySelector(b.dataset.scroll);
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#btnExit').addEventListener('click', () => { if (session) confirmExit(); });

    $('#btnSound').addEventListener('click', toggleSound);
    document.addEventListener('click', (e) => {
      const sb = e.target.closest('[data-sound-toggle]');
      if (sb) { e.preventDefault(); toggleSound(); }
    });
    const stopAll = $('#stopAll');
    if (stopAll) stopAll.addEventListener('click', (e) => { e.preventDefault(); stopSpeech(); });
    document.addEventListener('touchstart', unlockAudio, { passive: true, once: true });
    document.addEventListener('mousedown', unlockAudio, { once: true });
    syncSoundBtns();
    audioSessionPlayback();

    $('#btnSkip').addEventListener('click', () => {
      if (!session) return;
      const ph = session.phase;
      DBG('skipClick', { ph });
      if (ph === 'prep') { cancelAnimationFrame(session.raf); session.gen++; beginAnswer(); }
      else if (ph === 'table') { cancelAnimationFrame(session.raf); session.gen++; runListen(current()); }
      else if (ph === 'listen') { stopSpeech(); session.gen++; runPrep(current()); }
      else if (ph === 'answer') { finishAnswer(false); }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && session && $('#overlay').hidden) confirmExit();
    });

    window.addEventListener('beforeunload', (e) => {
      if (session) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__toeic = {
    get session() { return session; },
    setTimerScale(v) { window.__toeicTimerScale = v; },
    renderBank, openBank, openPatterns,
    get bankModel() { return bankModel; },
    /* 듣기 점검용 (검증 스크립트에서 사용) */
    audio: {
      count: () => MANIFEST_COUNT,
      src: (t) => audioSrcFor(t),
      has: (t) => hasMp3(t),
      play: (t) => speak(t),
      stop: () => stopSpeech(),
      current: () => AUDIO.current,
      missing() {
        const miss = [];
        document.querySelectorAll('[data-say],[data-say-tpl]').forEach((b) => {
          const t = sayTextFor(b);
          if (t && !hasMp3(t)) miss.push(t.slice(0, 90));
        });
        return miss;
      }
    }
  };
})();

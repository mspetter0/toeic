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
  const KEY_SCORES = 'toeicSpeak.scores.v1';
  const DBG = (name, extra) => { if (window.__TOEIC_DEBUG) (window.__dbg = window.__dbg || []).push(name + (extra ? ' ' + JSON.stringify(extra) : '')); };
  const dbgPhase = () => session ? session.phase : 'none';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = {
    settings: { sound: true, hideQuestions: true, grade: true, sttExam: false, lastSet: '' },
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
    const w = canvas.clientWidth || 0;
    const h = canvas.clientHeight || 0;
    if (!w || !h || w < 8) {
      /* 화면 전환 중 캔버스가 잠시 0px 이 되면 그리지 않고 넘어간다 */
      state.waveRaf = session ? requestAnimationFrame(drawWave) : 0;
      return;
    }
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
    /* 답변 중 마이크 음량(RMS)을 함께 기록 → 음성 인식이 없는 브라우저의 추정 채점 근거 */
    if (live && state.analyser) {
      try {
        const td = new Uint8Array(state.analyser.fftSize);
        state.analyser.getByteTimeDomainData(td);
        let sq = 0;
        let cnt = 0;
        for (let i = 0; i < td.length; i += 4) {
          const x = (td[i] - 128) / 128;
          sq += x * x;
          cnt++;
        }
        if (cnt) voiceSample(Math.sqrt(sq / cnt));
      } catch (e) { /* ignore */ }
    }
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
      const r = Math.max(0, Math.min(bw / 2, 2));
      roundRect(ctx2d, x, y, bw, bh, r);
      ctx2d.fill();
    }
    state.waveRaf = session ? requestAnimationFrame(drawWave) : 0;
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

  async function ensureMic(deviceId) {
    if (!micSupported()) {
      state.mic.status = 'unsupported';
      return false;
    }
    if (state.mic.stream && state.mic.stream.__deviceId === (deviceId || '')) { state.mic.status = 'ok'; return true; }
    if (state.mic.stream) releaseMic();
    state.mic.status = 'asking';
    try {
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      if (deviceId) audio.deviceId = { exact: deviceId };
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      stream.__deviceId = deviceId || '';
      state.mic.stream = stream;
      state.mic.status = 'ok';
      attachAnalyser();
      saveMicPref({ deviceId: deviceId || '' });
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
     간이 채점 — 음성 인식(STT) 받아쓰기 + 마이크 음량(RMS) 기록
       · 채점 계산 자체는 grade.js (window.TOEIC_GRADE) 의 순수 함수
       · STT 가 없거나 막혀도 조용히 음량·시간 기반으로 넘어간다 (오류 금지)
     ===================================================================== */
  const GR = window.TOEIC_GRADE || null;
  const SRClass = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const STT = { avail: !!SRClass, supported: !!SRClass, rec: null, key: null, err: '', used: 0 };

  function sttBag() {
    if (!session) return {};
    if (!session.stt) session.stt = {};
    return session.stt;
  }
  function sttData(key) {
    const bag = sttBag();
    if (!bag[key]) bag[key] = { finals: [], interim: '', err: '', blocked: false, restarts: 0, started: false };
    return bag[key];
  }

  function liveCaption(text) {
    const el = $('#liveCaption');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = '🎤 ' + text.slice(-110);
  }

  /* --- 음성 인식 엔진 (무음 끊김 대응 · 재시작 누적 병합) -------------
     · 문항/테스트마다 새 인식기를 만들고, onend 마다 즉시 다시 켠다
     · maxAlternatives 중 가장 긴 후보를 채택한다
     · 녹음(MediaRecorder)과 동시에 쓰지 않는다 (오디오 세션 충돌 방지)
     ------------------------------------------------------------------ */
  function makeRecognizer(opts) {
    opts = opts || {};
    if (!SRClass) return null;
    const st = { finals: [], interim: '', restarts: 0, blocked: false, err: '', running: false, stopped: false, cur: null };
    const emit = () => {
      if (opts.onText) opts.onText((st.finals.join(' ') + ' ' + st.interim).replace(/\s+/g, ' ').trim());
    };
    const notify = () => { if (opts.onState) opts.onState(st); };

    const build = () => {
      let rec;
      try { rec = new SRClass(); } catch (e) { st.blocked = true; st.err = 'unsupported'; return null; }
      try {
        rec.lang = 'en-US';
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 3;
      } catch (e) { /* ignore */ }

      rec.onresult = (ev) => {
        let interim = '';
        try {
          for (let i = ev.resultIndex || 0; i < ev.results.length; i++) {
            const res = ev.results[i];
            if (!res) continue;
            let best = '';
            for (let k = 0; k < res.length; k++) {
              const t = (res[k] && res[k].transcript ? res[k].transcript : '').trim();
              if (t.length > best.length) best = t;
            }
            if (res.isFinal) {
              if (best && st.finals[st.finals.length - 1] !== best) st.finals.push(best);
            } else if (best) {
              interim += best + ' ';
            }
          }
        } catch (e) { /* ignore */ }
        st.interim = interim.trim();
        emit();
      };
      rec.onerror = (ev) => {
        const code = (ev && ev.error) || 'unknown';
        st.err = code;
        STT.err = code;
        if (/not-allowed|service-not-allowed|audio-capture|network/.test(code)) st.blocked = true;
        notify();
      };
      rec.onend = () => {
        st.running = false;
        if (st.stopped || st.blocked) { notify(); return; }
        /* 무음으로 브라우저가 끊으면 곧바로 다시 켜서 뒷부분을 이어 받는다 */
        if (st.restarts < 40) {
          st.restarts++;
          setTimeout(() => {
            if (st.stopped || st.blocked || !st.cur) return;
            try { st.cur.start(); st.running = true; STT.used++; } catch (e) { /* ignore */ }
          }, 120);
        }
        notify();
      };
      return rec;
    };

    return {
      start() {
        st.cur = build();
        if (!st.cur) return false;
        try { st.cur.start(); st.running = true; STT.used++; notify(); return true; } catch (e) {
          st.err = 'start-failed';
          st.blocked = true;
          notify();
          return false;
        }
      },
      stop() {
        st.stopped = true;
        try { if (st.cur) st.cur.stop(); } catch (e) { /* ignore */ }
        st.running = false;
      },
      clear() {
        st.finals = [];
        st.interim = '';
        st.restarts = 0;
        emit();
      },
      text() { return (st.finals.join(' ') + ' ' + st.interim).replace(/\s+/g, ' ').trim(); },
      words() { return this.text() ? this.text().split(/\s+/).length : 0; },
      state: st
    };
  }

  /* 시험 문항용 — 사용자가 '답변 전사'를 켰을 때만 사용 */
  function examSttStart(q) {
    if (!SRClass || !state.settings.sttExam || !session) return;
    const key = recordingKey(q);
    const d = sttData(key);
    d.finals = [];
    d.interim = '';
    d.err = '';
    session.recog = makeRecognizer({
      onText(t) { d.interim = t; /* 시험 중에는 화면에 노출하지 않는다 */ },
      onState(st) { d.err = st.err; d.blocked = st.blocked; d.restarts = st.restarts; }
    });
    if (session.recog) session.recog.start();
  }

  function examSttStop() {
    if (!session || !session.recog) return;
    const rec = session.recog;
    session.recog = null;
    const key = session.answerKey;
    rec.stop();
    if (key) {
      const d = sttData(key);
      const t = rec.text();
      if (t) d.finals = [t];
      d.err = rec.state.err || d.err;
    }
  }

  /* 이전 버전 호환용 no-op (다른 곳에서 호출되지 않는다) */
  function sttStart() {}
  function sttStop() { examSttStop(); }

  /* --- 마이크 음량 (RMS) 샘플링 ------------------------------------- */
  function voiceStart(key) {
    if (!session) return;
    if (!session.voice) session.voice = {};
    session.voiceCur = { key, frames: 0, voiced: 0, sum: 0, peak: 0, first: 0, last: 0 };
    session.voice[key] = session.voiceCur;
  }

  function voiceSample(rms) {
    const v = session && session.voiceCur;
    if (!v) return;
    const now = performance.now();
    if (!v.first) v.first = now;
    v.last = now;
    v.frames++;
    v.sum += rms;
    if (rms > v.peak) v.peak = rms;
    if (rms > 0.015) v.voiced++;
  }

  function voiceFinish() {
    const s = session;
    if (!s || !s.voiceCur) return null;
    const v = s.voiceCur;
    s.voiceCur = null;
    const span = v.last && v.first ? (v.last - v.first) / 1000 : 0;
    const voicedRatio = v.frames ? v.voiced / v.frames : 0;
    return {
      frames: v.frames,
      voiced: v.voiced,
      voicedRatio: Math.round(voicedRatio * 1000) / 1000,
      voicedSec: Math.round(span * voicedRatio * 10) / 10,
      span: Math.round(span * 10) / 10,
      avgLevel: v.frames ? Math.round((v.sum / v.frames) * 1000) / 1000 : 0,
      peak: Math.round(v.peak * 1000) / 1000
    };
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
        <button class="state-btn practice" data-practice="${item.id}">🎙️ 이 문항으로 말해 보기 · 채점</button>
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
    const parts = [state.bankPart].concat([5, 4, 3, 2, 1]).filter((v, i, a) => a.indexOf(v) === i);
    for (const p of parts) {
      for (const f of bankModel(p)) {
        const hit = f.items.find((it) => it.id === id);
        if (hit) return { item: hit, folder: f };
      }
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
     만능문장 202 · 2026 영상 원문판 — 스피킹 모드 · 테스트 모드
     ===================================================================== */
  /* 2026 영상 원문판(202문장)부터 문장 id 가 바뀌어, 이전 버전의 외움/다시 연습 표시가
     다른 문장에 붙지 않도록 저장 키를 올렸습니다. */
  const KEY_UNIV = 'toeicSpeak.univ.v2';
  const U = { tab: 'speak', part: 0, idx: 0, stage: 'ask', heard: '', match: null, onlyWrong: false };
  const USTT = { rec: null, text: '', active: false, timer: 0 };
  let UMARKS = (function () {
    try { return JSON.parse(localStorage.getItem(KEY_UNIV) || '{}') || {}; } catch (e) { return {}; }
  })();
  function saveUMarks() {
    try { localStorage.setItem(KEY_UNIV, JSON.stringify(UMARKS)); } catch (e) { /* ignore */ }
  }
  function univAll() { return window.UNIVERSAL_FLAT || []; }
  function univById(id) { return univAll().find((x) => x.id === id) || null; }
  function univWrongCount() {
    return Object.keys(UMARKS).filter(function (k) { return (UMARKS[k] || {}).status === 'wrong'; }).length;
  }
  function univKnownCount() {
    return Object.keys(UMARKS).filter(function (k) { return (UMARKS[k] || {}).status === 'known'; }).length;
  }
  function univFiltered() {
    let list = univAll();
    if (U.part) list = list.filter(function (i) { return i.part === U.part; });
    if (U.onlyWrong) list = list.filter(function (i) { return (UMARKS[i.id] || {}).status === 'wrong'; });
    return list;
  }

  /* 한국어 뜻은 브라우저 음성 합성(ko-KR)으로, 영어 문장은 미리 만든 MP3 로 재생 */
  function speakKorean(text, onend) {
    let done = false;
    let guard = 0;
    const fin = function () { if (done) return; done = true; clearTimeout(guard); if (onend) onend(); };
    if (!text || !synth || !state.settings.sound) return fin();
    try {
      stopSpeech();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = 1;
      const ko = (synth.getVoices() || []).find(function (v) { return /^ko/i.test(v.lang || ''); });
      if (ko) u.voice = ko;
      u.onend = fin;
      u.onerror = fin;
      guard = setTimeout(fin, Math.max(1800, text.length * 190));
      synth.speak(u);
    } catch (e) { fin(); }
  }

  function univPlay(item, times) {
    if (!item) return;
    if (!state.settings.sound) enableSound(true);
    const n = Math.max(1, times || 1);
    const steps = [];
    for (let i = 0; i < n; i++) steps.push({ text: item.en, gap: i < n - 1 ? 480 : 0 });
    speakKorean(item.ko, function () { playSteps(steps, null); });
  }

  function univEnOnly(item) {
    if (!item) return;
    if (!state.settings.sound) enableSound(true);
    playSteps([{ text: item.en, gap: 0 }], null);
  }

  function markUniv(id, status) {
    if (!id) return;
    if (status === 'clear') delete UMARKS[id];
    else UMARKS[id] = { status: status, at: new Date().toISOString() };
    saveUMarks();
    const np = $('#univProgress');
    if (np) np.innerHTML = univProgressHTML();
  }

  function univProgressHTML() {
    return '<span>외움 <b>' + univKnownCount() + '</b>/' + univAll().length + '</span>' +
      '<span class="up-wrong">🤔 다시 연습 <b>' + univWrongCount() + '</b></span>';
  }

  function renderUniversal() {
    const all = univAll();
    const pill = $('#univPill');
    if (pill) pill.textContent = all.length + '문장 · 2026';
    $$('#univTabs .seg-tab').forEach(function (b) { b.classList.toggle('is-on', b.dataset.utab === U.tab); });
    const parts = [0, 2, 3, 4, 5].map(function (p) {
      const n = p ? all.filter(function (i) { return i.part === p; }).length : all.length;
      return '<button class="part-chip ' + (U.part === p ? 'is-on' : '') + '" data-upart="' + p + '">' +
        (p ? 'Part ' + p : '전체') + '<b class="pc-count">' + n + '</b></button>';
    }).join('');
    $('#univParts').innerHTML = parts +
      '<button class="part-chip wrong ' + (U.onlyWrong ? 'is-on' : '') + '" data-uwrong="' + (U.onlyWrong ? 0 : 1) + '">' +
      '🤔 다시 연습<b class="pc-count">' + univWrongCount() + '</b></button>';
    $('#univProgress').innerHTML = univProgressHTML();
    const note = $('#univNote');
    if (note) note.textContent = (window.UNIVERSAL_SENTENCES || {}).note || '';
    if (U.tab === 'speak') renderUnivSpeak(); else renderUnivTest();
  }

  /* --- 스피킹(반복) 모드 --------------------------------------------- */
  function renderUnivSpeak() {
    const body = $('#univBody');
    const groups = (window.UNIVERSAL_SENTENCES || {}).groups || [];
    let html = '';
    let total = 0;
    groups.forEach(function (g) {
      if (U.part && g.part !== U.part) return;
      const themes = g.themes.map(function (t, ti) {
        const items = t.items.map(function (it, ii) {
          const id = g.key + '-' + ti + '-' + ii;
          if (U.onlyWrong && (UMARKS[id] || {}).status !== 'wrong') return '';
          total++;
          const mark = (UMARKS[id] || {}).status;
          return '<div class="uq-item ' + (mark ? 'is-' + mark : '') + '" data-uid="' + id + '">' +
            '<div class="uq-texts"><p class="uq-ko">' + esc(it.ko) + '</p><p class="uq-en">' + esc(it.en) + '</p></div>' +
            '<div class="uq-actions">' +
            '<button class="mini-say" data-usay="' + id + '" aria-label="뜻과 문장 듣기">🔊</button>' +
            '<button class="mini-say" data-urep="' + id + '" aria-label="영어 4회 반복">🔁 4회</button>' +
            '<button class="uq-mark" data-umark="' + id + '" aria-label="외움 표시">' + (mark === 'known' ? '✓' : '○') + '</button>' +
            '</div></div>';
        }).join('');
        if (!items.trim()) return '';
        return '<div class="uq-theme"><h4>' + esc(t.title) + '</h4><div class="uq-items">' + items + '</div></div>';
      }).join('');
      if (!themes.trim()) return;
      html += '<section class="uq-group"><div class="uq-head"><span class="uq-part">PART ' + g.part + '</span>' +
        '<b>' + esc(g.title.replace(/^Part \d+ · /, '')) + '</b><em>' + esc(g.subtitle) + '</em></div>' +
        '<div class="uq-themes">' + themes + '</div></section>';
    });
    if (!total) {
      body.innerHTML = '<p class="bank-empty">문장이 없습니다. 필터를 바꾸거나 테스트 모드에서 틀린 문장을 만들어 보세요.</p>';
      return;
    }
    body.innerHTML = html;
  }

  /* --- 테스트 모드 --------------------------------------------------- */
  function renderUnivTest() {
    const body = $('#univBody');
    const list = univFiltered();
    if (!list.length) {
      body.innerHTML = '<div class="quiz-card empty"><b>연습할 문장이 없습니다</b><p>‘틀린 문장만’ 필터를 끄면 전체 문장으로 돌아갑니다.</p>' +
        '<button class="btn ghost sm" data-uwrong="0">전체 문장 보기</button></div>';
      return;
    }
    if (U.idx >= list.length) U.idx = 0;
    if (U.idx < 0) U.idx = list.length - 1;
    const it = list[U.idx];
    const mark = (UMARKS[it.id] || {}).status || '';
    const partName = (PART_INFO[it.part] || {}).ko || '';
    const isAsk = U.stage === 'ask';
    body.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-meta">
          <span class="quiz-no">Q ${U.idx + 1} / ${list.length}</span>
          <span class="quiz-part">Part ${it.part} · ${partName}</span>
          <span class="quiz-theme">${esc(it.theme)}</span>
          ${mark === 'wrong' ? '<span class="quiz-badge wrong">다시 연습</span>' : mark === 'known' ? '<span class="quiz-badge known">외움</span>' : ''}
        </div>
        <p class="quiz-ko">${esc(it.ko)}</p>
        <div class="quiz-askline">이 뜻을 영어로 말해 보세요.</div>
        ${isAsk ? `
          ${U.heard ? '<p class="quiz-heard">🎤 ' + esc(U.heard) + '</p>' : ''}
          <div class="quiz-actions">
            <button class="btn primary" data-uquiz="stt">🎤 말하고 확인</button>
            <button class="btn ghost" data-uquiz="reveal">정답 보기</button>
          </div>
          <p class="quiz-hint">${SRClass && STT.avail ? '마이크에 대고 영어로 말하면 받아 적어 일치율을 확인합니다.' : '이 브라우저는 음성 인식을 쓸 수 없습니다. 말해 본 뒤 정답을 보고 직접 체크하세요.'}</p>
        ` : `
          <div class="quiz-answer">
            <div class="qa-label">정답 문장</div>
            <p class="qa-en">${esc(it.en)}</p>
            ${U.heard ? '<p class="quiz-heard">🎤 내가 말한 것: ' + esc(U.heard) + '</p>' : ''}
            ${U.match != null ? '<p class="quiz-match ' + (U.match >= 60 ? 'ok' : 'no') + '">일치율 ' + U.match + '% · ' + (U.match >= 60 ? '잘 말했어요!' : '조금 더 또렷하게 다시 말해 보세요.') + '</p>' : ''}
          </div>
          <div class="quiz-actions">
            <button class="btn ghost sm" data-uquiz="again">🔊 듣기</button>
            <button class="btn ghost sm" data-uquiz="again4">🔁 4회 반복</button>
            <button class="btn sm ok" data-uquiz="ok">✓ 맞았어요</button>
            <button class="btn sm no" data-uquiz="no">✗ 다시 연습</button>
          </div>
        `}
        <div class="quiz-nav">
          <button class="btn ghost sm" data-uquiz="prev" ${U.idx === 0 ? 'disabled' : ''}>← 이전</button>
          <button class="btn ghost sm" data-uquiz="next">다음 →</button>
        </div>
      </div>`;
  }

  function univQuizStep(dir) {
    const list = univFiltered();
    if (!list.length) return;
    U.idx = Math.max(0, Math.min(list.length - 1, U.idx + dir));
    U.stage = 'ask';
    U.heard = '';
    U.match = null;
    renderUnivTest();
  }

  function univSttStop() {
    clearTimeout(USTT.timer);
    const rec = USTT.rec;
    USTT.rec = null;
    USTT.active = false;
    if (rec) { try { rec.stop(); } catch (e) { /* ignore */ } }
  }

  function univSttCheck(it) {
    if (!SRClass) { toast('이 브라우저는 음성 인식을 지원하지 않습니다. 정답을 보고 체크해 주세요.'); return; }
    if (!STT.avail) { toast('음성 인식이 차단되었습니다. 정답을 보고 체크해 주세요.'); return; }
    univSttStop();
    U.heard = '';
    U.match = null;
    U.stage = 'ask';
    const card = document.querySelector('.quiz-card');
    let heardEl = document.querySelector('.quiz-heard');
    if (!heardEl && card) {
      heardEl = document.createElement('p');
      heardEl.className = 'quiz-heard';
      card.appendChild(heardEl);
    }
    if (heardEl) heardEl.textContent = '🎤 듣는 중… 영어로 말해 보세요.';
    let rec;
    try { rec = new SRClass(); } catch (e) { toast('음성 인식을 시작하지 못했습니다.'); return; }
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    USTT.text = '';
    const finish = function () {
      if (!USTT.active) return;
      USTT.active = false;
      clearTimeout(USTT.timer);
      USTT.rec = null;
      const heard = USTT.text.trim();
      U.heard = heard;
      if (!heard) {
        toast('말소리를 인식하지 못했습니다. 다시 시도하거나 정답을 확인해 보세요.');
        renderUnivTest();
        return;
      }
      const toks = (GR ? GR.text.toks(heard) : []);
      const ref = (GR ? GR.text.toks(it.en) : []);
      const hit = GR ? GR.text.lcsHit(toks, ref) : 0;
      U.match = Math.round(100 * hit / Math.max(1, ref.length));
      U.stage = 'answer';
      renderUnivTest();
    };
    rec.onresult = function (ev) {
      let interim = '';
      try {
        for (let i = ev.resultIndex || 0; i < ev.results.length; i++) {
          const r = ev.results[i];
          const t = (r && r[0] && r[0].transcript) || '';
          if (r && r.isFinal) USTT.text += ' ' + t;
          else interim += t;
        }
      } catch (e) { /* ignore */ }
      const live = (USTT.text + ' ' + interim).replace(/\s+/g, ' ').trim();
      if (heardEl) heardEl.textContent = '🎤 ' + live;
    };
    rec.onerror = function (ev) {
      const code = (ev && ev.error) || '';
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'network') {
        STT.avail = false;
        STT.err = code;
      }
    };
    rec.onend = finish;
    try {
      rec.start();
      USTT.rec = rec;
      USTT.active = true;
      USTT.timer = setTimeout(function () { univSttStop(); finish(); }, 7000);
    } catch (e) {
      toast('음성 인식을 시작하지 못했습니다.');
    }
  }
  /* =====================================================================
     HOME RENDER
     ===================================================================== */
  function pickRandomSet() {
    const sets = EXAM_SETS;
    if (!sets.length) return null;
    const last = state.settings.lastSet;
    const pool = sets.filter((x) => x.id !== last);
    const arr = pool.length ? pool : sets;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  const TREND = [
    {
      key: 'setG',
      date: '12/05 · 12/06 주말 회차',
      title: '12월 1주차 경향',
      points: [
        '12/5(토)·12/6(일) 회차 — 커뮤니티에 응시 글은 여러 건이나 문항 복원은 거의 없음',
        '확인된 소재: 생활용품(치약) 문항, Part 5 동의/비동의형',
        '주변 학습 자료에서 반복되는 유형: Part 3 추천·조언 / 장단점, Part 5 even if 조건형',
        'SET G는 위 소재·유형만 반영해 새로 쓴 경향 재구성 세트입니다'
      ]
    },
    {
      key: 'setH',
      date: '12/11 공개 모의고사 4회',
      title: '26년 12월 최신 경향',
      points: [
        'Part 1 — 박물관·도서관 같은 공공기관 프로그램/폐막 안내',
        'Part 2 — 서점·공원 산책 사진',
        'Part 3 — 음식 배달 전화 인터뷰',
        'Part 4 — 시설 일정표(첫 프로그램·두 번 열리는 프로그램·오후 두 항목)',
        'Part 5 — "서비스가 가격보다 중요한가" 같은 가치 비교'
      ]
    }
  ];

  function renderHome() {
    const grid = $('#setGrid');
    if (grid) {
      grid.innerHTML = `
        <article class="set-card random" data-random-set="1">
          <div class="set-top"><span class="set-label">🎲 랜덤</span><span class="set-meta">8세트 중 무작위</span></div>
          <h3>랜덤 세트로 실전처럼</h3>
          <p class="blurb">직전에 본 세트는 피해서 다른 세트로 시작합니다. 시작하면 마이크 테스트를 거쳐 실제 시험 화면으로 들어갑니다.</p>
          <div class="tags"><span>#무작위</span><span>#8세트</span><span>#실전 20분</span></div>
          <button class="btn primary" data-random-set="1">랜덤으로 시작</button>
        </article>` +
        EXAM_SETS.map((set, i) => `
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
    }

    const trend = $('#trendGrid');
    if (trend) {
      trend.innerHTML = TREND.map((t) => `
        <article class="trend-card">
          <div class="trend-head"><span class="trend-date">${t.date}</span><b>${t.title}</b></div>
          <ul>${t.points.map((p) => `<li>${p}</li>`).join('')}</ul>
          <button class="btn ghost sm" data-trend-set="${t.key}">이 경향으로 연습 →</button>
        </article>`).join('');
    }

    $('#partGrid').innerHTML = [1, 2, 3, 4, 5].map((p) => {
      const s = PART_STRATEGY[p];
      const count = bankCount(p);
      return `
      <button class="part-card" data-go="bank" data-part-go="${p}">
        <span class="part-no">PART ${p}</span>
        <strong>${s.ko}</strong>
        <em>${s.badge.replace(/^Q[0-9–]+\s*·\s*/, '')}</em>
        <span class="count">${count}문항${p === 5 ? ' · 예상복원' : ''}</span>
        <span class="part-bar"><i style="width:${Math.min(100, count / 25 * 100)}%"></i></span>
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

  function gradeLineHTML() {
    if (!state.settings.grade) return '<div class="ov-grade off"><span class="dot"></span> 자동 채점 꺼짐 · 발화 시간으로 추정합니다 (결과에서 직접 조정)</div>';
    if (!SRClass) return '<div class="ov-grade off"><span class="dot"></span> 이 브라우저는 음성 인식이 없습니다 · 발화 시간·음량으로 추정 채점합니다</div>';
    if (!STT.avail) return '<div class="ov-grade off"><span class="dot"></span> 음성 인식이 차단되었습니다 · 발화 시간·음량으로 추정 채점합니다</div>';
    return '<div class="ov-grade ok"><span class="dot"></span> 음성 인식으로 내가 한 말까지 채점합니다 (Chrome·Edge 권장)</div>';
  }

  function setIntroHTML(set) {
    const idx = EXAM_SETS.indexOf(set);
    const opts = EXAM_SETS.map((x, i) => `<option value="${i}"${i === idx ? ' selected' : ''}>${x.label} · ${x.title}</option>`).join('');
    return `
      <span class="ov-kicker">실전 모의고사 · 실제 시험 화면</span>
      <h3>${esc(set.label)} · ${esc(set.title)}</h3>
      <p class="ov-sub">${esc(set.blurb)}</p>
      <ul class="ov-list">
        <li><span class="k">문항</span><span class="v">Q1 – Q11 · 약 20분</span></li>
        <li><span class="k">구성</span><span class="v">낭독 2 · 사진 2 · 듣고 답하기 3 · 표 3 · 의견 1</span></li>
        <li><span class="k">진행</span><span class="v">마이크 테스트 → 지시문 → 준비 → 답변</span></li>
      </ul>
      <label class="ov-select"><span>세트</span>
        <select id="ovSet">${opts}</select>
      </label>
      <div class="ov-note">Part 3·4의 질문은 화면에 나오지 않고 음성으로만 재생됩니다. 소리를 켜고 <b>이어폰</b>을 착용하세요.<br>
      답변은 문항별로 녹음되고, <b>예상 점수는 Q11까지 끝난 뒤 결과 화면에서 한 번에</b> 나옵니다.</div>
      <label class="ov-toggle"><input type="checkbox" id="optStt" ${state.settings.sttExam ? 'checked' : ''}> 답변을 음성 인식으로 전사하기 (선택 · 기본은 녹음만)</label>
      ${micLineHTML()}
      <div class="ov-actions">
        <button class="btn ghost" id="ovCancel">취소</button>
        <button class="btn primary" id="ovStart">마이크 테스트로 시작</button>
      </div>`;
  }

  function openSetIntro(set) {
    if (!set) set = pickRandomSet();
    openOverlay(setIntroHTML(set));
    $('#ovCancel').addEventListener('click', () => closeOverlay());
    const optStt = $('#optStt');
    if (optStt) optStt.addEventListener('change', (e) => { state.settings.sttExam = e.target.checked; saveSettings(); });
    $('#ovStart').addEventListener('click', () => {
      const sel = $('#ovSet');
      const chosen = sel ? EXAM_SETS[Number(sel.value)] : set;
      if (!chosen) return;
      closeOverlay();
      unlockAudio();
      const items = chosen.questions.map((q) => ({ ...q, setId: chosen.id, setLabel: chosen.label }));
      openMicTest(chosen, () => startSession({ mode: 'exam', set: chosen, items }));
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
  /* =====================================================================
     PART DIRECTIONS (실제 시험 화면의 Directions 카드)
     ===================================================================== */
  const DIRECTIONS = {
    1: 'In this part of the test, you will read a short text aloud. You will have 45 seconds to prepare, and 45 seconds to read the text.',
    2: 'In this part of the test, you will describe a picture in as much detail as you can. You will have 45 seconds to prepare, and 30 seconds to speak.',
    3: 'In this part of the test, you will answer three questions. You will have 3 seconds to prepare and 15 seconds to answer the first two questions, and 30 seconds to answer the last question.',
    4: 'In this part of the test, you will answer three questions based on the information provided. You will have 45 seconds to read the information before the questions begin.',
    5: 'In this part of the test, you will give your opinion on a topic. You will have 45 seconds to prepare, and 60 seconds to speak.'
  };
  const DIRECTIONS_TITLE = {
    1: 'Question 1-2: Read a text aloud',
    2: 'Question 3-4: Describe a picture',
    3: 'Question 5-7: Respond to questions',
    4: 'Question 8-10: Respond to questions using information provided',
    5: 'Question 11: Express an opinion'
  };
  const DIRECTIONS_KO = {
    1: '지문을 소리 내어 읽습니다. 준비 45초 · 읽기 45초.',
    2: '사진을 최대한 자세히 묘사합니다. 준비 45초 · 답변 30초.',
    3: '질문을 듣고 답합니다. 준비 3초 · 답변 15초 / 15초 / 30초.',
    4: '표를 먼저 45초간 읽고, 질문 세 개에 답합니다.',
    5: '주제에 대한 의견을 말합니다. 준비 45초 · 답변 60초.'
  };

  const DEFAULT_SITUATION = 'Imagine that a marketing company is doing a survey in your area. You have agreed to answer some questions by telephone.';

  /* =====================================================================
     EXAM CLIENT — 타이머 · 화면 전환
     ===================================================================== */
  function exRoot() { return $('#screen-exam'); }

  function fmtClock(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    return '00 : ' + pad(Math.floor(s / 60)) + ' : ' + pad(s % 60);
  }

  function showTimer(label, seconds) {
    const box = $('#exTimer');
    if (!box) return;
    box.hidden = false;
    const lab = $('#exTimerLabel');
    if (lab) lab.textContent = label;
    const t = $('#timeLeft');
    if (t) t.textContent = fmtClock(seconds);
  }

  function hideTimer() {
    const box = $('#exTimer');
    if (box) box.hidden = true;
  }

  function setRecBadge(on, text) {
    const b = $('#micBadge');
    if (!b) return;
    b.hidden = !on;
    if (on && text) b.textContent = text;
  }

  function setHint(text) {
    const h = $('#panelHint');
    if (h) h.textContent = text || '';
  }

  function setSkip(label, enabled) {
    const btn = $('#btnSkip');
    if (!btn) return;
    if (!label) { btn.hidden = true; btn.disabled = true; return; }
    btn.hidden = false;
    btn.textContent = label;
    btn.disabled = !enabled;
  }

  /* =====================================================================
     MIC TEST SCREEN
     ===================================================================== */
  const MT = { stream: null, analyser: null, raf: 0, recog: null, words: 0, voicedMs: 0, frames: 0, lastT: 0, onDone: null, set: null };

  function loadMicPref() {
    try { return JSON.parse(localStorage.getItem('toeicSpeak.mic.v1') || '{}'); } catch (e) { return {}; }
  }
  function saveMicPref(patch) {
    const cur = loadMicPref();
    try { localStorage.setItem('toeicSpeak.mic.v1', JSON.stringify(Object.assign(cur, patch))); } catch (e) { /* ignore */ }
  }

  async function listMics() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      return all.filter((d) => d.kind === 'audioinput');
    } catch (e) { return []; }
  }

  async function fillMicSelect() {
    const sel = $('#micSelect');
    if (!sel) return;
    const pref = loadMicPref();
    const mics = await listMics();
    sel.innerHTML = '<option value="">기본 마이크</option>' + mics.map((m, i) => {
      const name = m.label || ('마이크 ' + (i + 1));
      return '<option value="' + esc(m.deviceId) + '">' + esc(name) + '</option>';
    }).join('');
    if (pref.deviceId) sel.value = pref.deviceId;
    if (!mics.length) {
      const st = $('#micStatus');
      if (st) st.textContent = '마이크 목록을 읽지 못했습니다. 브라우저 주소창의 마이크 권한을 확인하세요.';
    }
  }

  function stopMicTestMeter() {
    cancelAnimationFrame(MT.raf);
    MT.raf = 0;
  }

  function meterLoop() {
    const an = MT.analyser;
    const bar = $('#micLevel');
    const cap = $('#micMeterCap');
    if (!an || !bar) return;
    const buf = new Uint8Array(an.fftSize);
    const loop = () => {
      if (!MT.analyser) return;
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / buf.length);
      const pct = Math.min(100, Math.round(rms * 320));
      bar.style.width = Math.max(2, pct) + '%';
      bar.classList.toggle('hot', pct > 62);
      if (cap) cap.textContent = '입력 레벨 ' + pct + '%';
      if (pct > 8) MT.voicedMs += 60;
      if (++MT.frames % 6 === 0) micTestReadyCheck();
      MT.raf = requestAnimationFrame(loop);
    };
    stopMicTestMeter();
    MT.raf = requestAnimationFrame(loop);
  }

  async function openMicTest(set, onDone) {
    MT.set = set;
    MT.onDone = onDone;
    MT.words = 0;
    MT.voicedMs = 0;
    MT.frames = 0;
    showScreen('screen-mictest');
    document.body.classList.add('in-mic');
    const list = $('#micTranscript');
    if (list) list.innerHTML = '<span class="mt-empty">아직 인식된 단어가 없습니다. 문장을 읽어 보세요.</span>';
    const cnt = $('#micCount');
    if (cnt) cnt.textContent = '0단어';
    const done = $('#mtDone');
    if (done) done.disabled = true;
    const foot = $('#mtFootNote');
    if (foot) foot.innerHTML = '문장을 읽으면 <b>마이크 테스트 완료하기</b>가 켜집니다.';
    await startMicTest();
  }

  async function startMicTest() {
    const status = $('#micStatus');
    const pref = loadMicPref();
    if (!micSupported()) {
      if (status) status.textContent = '이 브라우저는 녹음을 지원하지 않습니다. 그냥 건너고 시험을 시작할 수 있습니다.';
      return;
    }
    releaseMic();
    const ok = await ensureMic(pref.deviceId || undefined);
    if (!ok) {
      if (status) status.textContent = '마이크를 열 수 없습니다. 브라우저 주소창의 권한을 확인하거나 다른 장치를 골라 주세요.';
      return;
    }
    MT.stream = state.mic.stream;
    state.analyser = null;
    attachAnalyser();
    MT.analyser = state.analyser;
    meterLoop();
    await fillMicSelect();
    if (status) status.textContent = '듣고 있습니다. 문장을 읽어 보세요.';
    startMicTestStt();
  }

  function startMicTestStt() {
    if (MT.recog) { MT.recog.stop(); MT.recog = null; }
    if (!SRClass) {
      const st = $('#micStatus');
      if (st) st.textContent = '이 브라우저에는 음성 인식이 없습니다. 레벨 미터로 마이크만 확인하고 넘어가세요.';
      return;
    }
    MT.recog = makeRecognizer({
      onText(t) {
        const words = t ? t.split(/\s+/).filter(Boolean) : [];
        MT.words = words.length;
        const list = $('#micTranscript');
        if (list) {
          list.innerHTML = words.length
            ? words.map((w) => '<span class="mt-word">' + esc(w) + '</span>').join('')
            : '<span class="mt-empty">아직 인식된 단어가 없습니다. 문장을 읽어 보세요.</span>';
        }
        const cnt = $('#micCount');
        if (cnt) cnt.textContent = words.length + '단어';
        micTestReadyCheck();
      },
      onState(st) {
        const s = $('#micStatus');
        if (!s) return;
        if (st.blocked) s.textContent = '음성 인식이 차단되었습니다. 레벨 미터로 마이크만 확인하고 넘어가도 됩니다.';
        else if (st.running) s.textContent = '듣고 있습니다. 문장을 읽어 보세요.';
      }
    });
    MT.recog.start();
  }

  function micTestReadyCheck() {
    const ok = MT.words >= 5 || MT.voicedMs >= 2000;
    const done = $('#mtDone');
    if (done) done.disabled = !ok;
    const foot = $('#mtFootNote');
    if (foot) {
      foot.innerHTML = ok
        ? '마이크가 정상입니다. <b>마이크 테스트 완료하기</b>를 누르면 바로 Q1이 시작됩니다.'
        : '문장을 읽으면 <b>마이크 테스트 완료하기</b>가 켜집니다. (5단어 이상 또는 2초 이상 발화)';
    }
  }

  function stopMicTest() {
    stopMicTestMeter();
    if (MT.recog) { MT.recog.stop(); MT.recog = null; }
    MT.analyser = null;
  }

  function micTestFinish() {
    document.body.classList.remove('in-mic');
    stopMicTest();
    const onDone = MT.onDone;
    MT.onDone = null;
    if (typeof onDone === 'function') onDone();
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
      stt: {},
      voice: {},
      tableRead: {},
      dirShown: {},
      recog: null,
      rec: null,
      autoNext: null,
      startedAt: performance.now()
    };
    if (set && set.id) { state.settings.lastSet = set.id; saveSettings(); }
    showScreen('screen-exam');
    const root = exRoot();
    if (root) root.classList.add('is-live');
    document.body.classList.add('in-exam');
    startWave();
    enterQuestion();
  }

  function endSession() {
    if (!session) return;
    cancelAnimationFrame(session.raf);
    clearTimeout(session.autoNext);
    if (session.dirTimer) clearTimeout(session.dirTimer);
    stopSpeech();
    examSttStop();
    stopRec();
    cancelAnimationFrame(state.waveRaf);
    state.waveRaf = 0;
    releaseMic();
    session = null;
    closeOverlay();
    const root = exRoot();
    if (root) root.classList.remove('is-live');
    document.body.classList.remove('in-exam');
  }

  function current() {
    return session ? session.items[session.idx] : null;
  }

  function updateChrome(q) {
    if (!session) return;
    const bar = $('#exQ');
    if (bar) bar.textContent = 'Question ' + q.n + ' of ' + session.items.length;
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
    showTimer(phase === 'answer' ? 'RESPONSE TIME' : 'PREPARATION TIME', real);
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
    s.raf = requestAnimationFrame(loop);
    paintTimer(real, s.total, phase);
  }

  function setPanelPhase(phase) {
    if (session) session.phase = phase;
  }

  function setSkipFor(phase) {
    if (phase === 'prep') setSkip('준비 건너뛰기', true);
    else if (phase === 'table') setSkip('표 다 읽었어요', true);
    else if (phase === 'listen') setSkip('질문 건너뛰기', true);
    else if (phase === 'answer') setSkip('답변 끝내기', true);
    else if (phase === 'directions') setSkip('바로 시작', true);
    else if (phase === 'starting') setSkip('잠시만요…', false);
    else setSkip('', false);
  }

  function paintTimer(leftSec, totalSec, phase) {
    const t = $('#timeLeft');
    if (t) t.textContent = fmtClock(leftSec);
    if (phase === 'answer' && state.settings.sound) {
      const whole = Math.ceil(leftSec);
      if (whole <= 3 && whole > 0 && session && session._lastTick !== whole) {
        session._lastTick = whole;
        tick();
      }
    }
  }

  /* ---------------- directions ---------------- */
  function showDirections(part, onDone) {
    const s = session;
    if (!s) return;
    s.gen++;
    const gen = s.gen;
    s.phase = 'directions';
    hideTimer();
    setRecBadge(false);
    const qbar = $('#exQ');
    if (qbar) qbar.textContent = '';   /* 실제 시험의 Directions 화면에는 문항 카운터가 없다 */
    setSkipFor('directions');
    setHint('');
    const stage = $('#examStage');
    if (!stage) return;
    stage.className = 'ex-body is-directions';
    stage.innerHTML = `
      <div class="ex-direct">
        <h1 class="ex-dir-title">${esc(DIRECTIONS_TITLE[part] || '')}</h1>
        <p class="ex-dir-label">Directions:</p>
        <p class="ex-dir-body">${esc(DIRECTIONS[part] || '')}</p>
        <p class="ex-dir-ko">${esc(DIRECTIONS_KO[part] || '')}</p>
      </div>`;
    s.dirDone = onDone;
    s.dirTimer = setTimeout(() => {
      if (!session || session.gen !== gen) return;
      const fn = s.dirDone;
      s.dirDone = null;
      if (fn) fn();
    }, 6000 * Math.max(0.3, timerScale()));
  }

  /* ---------------- question stage (staged reveal) ---------------- */
  function renderStage(q) {
    const stage = $('#examStage');
    if (!stage) return;
    stage.className = 'ex-body';
    let html = '';
    if (q.part === 1) {
      html = `<p class="ex-taskline">Read the text aloud.</p>
        <div class="ex-passage" id="exMedia" hidden>${esc(q.passage)}</div>`;
    } else if (q.part === 2) {
      html = `<p class="ex-taskline" id="exTaskline">Describe the picture in as much detail as you can.</p>
        <div class="ex-photo" id="exMedia" hidden><img src="${q.image}" alt="${esc(q.imageAlt || '')}" decoding="async"></div>`;
    } else if (q.part === 3) {
      html = `<div class="ex-situation" id="exMedia" hidden>${esc(q.situation || DEFAULT_SITUATION)}</div>
        <div class="ex-listen" id="exListen"><span class="ex-listen-ico">🔊</span><p>질문을 듣고 답하세요</p>
        <div class="ex-reveal" id="qReveal" hidden><b>QUESTION</b><span>${esc(q.questionText || q.speak || '')}</span></div></div>`;
    } else if (q.part === 4) {
      html = `<p class="ex-taskline">Answer the questions using the information in the table.</p>
        <div class="ex-tablewrap" id="exMedia" hidden>${tableHTML(window.TABLES[q.tableId])}</div>
        <div class="ex-reveal" id="qReveal" hidden><b>QUESTION</b><span>${esc(q.questionText || q.speak || '')}</span></div>`;
    } else {
      html = `<p class="ex-taskline">Express your opinion on the topic.</p>
        <div class="ex-prompt" id="exMedia" hidden>${esc(q.prompt)}</div>`;
    }
    stage.innerHTML = html;
    stage.scrollTop = 0;
    /* 실제 시험처럼 지시문(글씨)이 먼저 뜨고, 사진·표·지문이 이어서 나타난다 */
    const d2 = Number(window.__toeicRevealDelay);
    const delay = Number.isFinite(d2) && d2 >= 0 ? d2 : (q.part === 2 ? 1500 : q.part === 1 ? 700 : 500);
    const media = $('#exMedia');
    setTimeout(() => {
      if (!session || current() !== q || !media) return;
      media.hidden = false;
      media.classList.add('is-in');
    }, delay);
  }

  function tableHTML(t) {
    if (!t) return '';
    const head = `<tr>${t.head.map((h) => `<th>${h}</th>`).join('')}</tr>`;
    const rows = t.rows.map((r) => `<tr>${r.map((c) => `<td>${cellHTML(c)}</td>`).join('')}</tr>`).join('');
    return `
      <div class="ex-table">
        <div class="ex-table-head"><h3>${t.title}</h3><p>${t.subtitle}</p></div>
        <div class="ex-table-scroll"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>
        ${t.footnote ? `<div class="ex-table-foot">${t.footnote}</div>` : ''}
      </div>`;
  }
  function cellHTML(c) {
    if (c === null || c === undefined || c === '') return '—';
    if (typeof c === 'object') {
      if (c.tone) return `<span class="cell-${c.tone}">${c.text}</span>`;
      return c.strike ? `<span class="cell-strike">${c.text}</span>` : c.text;
    }
    return String(c);
  }

  /* ---------------- flow ---------------- */
  function enterQuestion() {
    DBG('enterQuestion', { idx: session && session.idx });
    const s = session;
    if (!s) return;
    const q = current();
    if (!q) return finishExam();

    updateChrome(q);
    s.phase = 'idle';
    s._lastTick = 0;
    s.answerStart = 0;
    setRecBadge(false);
    setHint('');
    hideTimer();
    setSkip('', false);

    if (!s.dirShown[q.part]) {
      s.dirShown[q.part] = true;
      return showDirections(q.part, () => {
        if (!session) return;
        updateChrome(q);
        renderStage(q);
        runPart(q);
      });
    }
    renderStage(q);
    runPart(q);
  }

  function runPart(q) {
    const s = session;
    if (!s) return;
    if (q.speak && q.part >= 3) prefetchAudio(`Question ${q.n}. ${q.speak}`);
    if (q.part === 1 && q.passage) prefetchAudio(q.passage);
    if (q.part === 5 && q.prompt) prefetchAudio(q.prompt);
    if (q.part === 4 && !s.tableRead[q.tableId] && s.mode !== 'practice') {
      s.tableRead[q.tableId] = true;
      return runTable(q);
    }
    if (q.part === 3 || q.part === 4) return runListen(q);
    return runPrep(q);
  }

  function runTable(q) {
    setPanelPhase('table');
    setHint('');
    startCountdown('table', 45, () => runListen(q));
  }

  function runListen(q) {
    const s = session;
    if (!s) return;
    s.gen++;
    const gen = s.gen;
    setPanelPhase('listen');
    setSkipFor('listen');
    setHint('');
    const li = $('#exListen');
    if (li) li.classList.add('is-speaking');
    const reveal = $('#qReveal');
    if (reveal) reveal.hidden = true;

    let started = false;
    const advance = () => {
      if (started) return;
      started = true;
      if (!session || session.gen !== gen) return;
      if (li) li.classList.remove('is-speaking');
      runPrep(q);
    };

    const lines = (s.mode === 'practice' && q.speak)
      ? [q.speak]
      : (q.repeat && q.repeat > 1
        ? [`Question ${q.n}. ${q.speak}`, `Question ${q.n} again. ${q.speak}`]
        : [`Question ${q.n}. ${q.speak}`]);
    if (canSpeak(lines[0])) {
      speakSequence(lines, advance);
      setTimeout(advance, q.repeat && q.repeat > 1 ? 26000 : 14000);
      /* 소리가 막히면(무음 모드·자동재생 차단) 질문을 화면에 보여 준다 */
      setTimeout(() => {
        if (!session || session.gen !== gen) return;
        const stalled = AUDIO.el && (AUDIO.el.paused || AUDIO.el.currentTime === 0);
        if (!stalled) return;
        if (reveal) reveal.hidden = false;
        setHint('소리가 재생되지 않아 질문을 화면에 표시했습니다. 무음 모드를 풀고 다시 시도해 보세요.');
      }, 1800);
    } else {
      if (reveal) reveal.hidden = false;
      setTimeout(advance, 600);
    }
  }

  function runPrep(q) {
    const s = session;
    if (!s) return;
    s.gen++;
    const gen = s.gen;
    setPanelPhase('prep');
    setHint('');

    if (q.part === 1) speak(`Question ${q.n}. Read the text aloud.`);
    if (q.part === 2) speak(`Question ${q.n}. Describe the picture.`);
    if (q.part === 5) speak(q.prompt);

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
    }[q.part] || '';
  }

  function beginAnswer() {
    DBG('beginAnswer', { phase: dbgPhase() });
    const s = session;
    const q = current();
    if (!s || !q) return;
    if (s.phase === 'answer') return;
    setPanelPhase('starting');
    setSkipFor('starting');
    setHint('');

    const gen = s.gen;
    let fired = false;
    const go = () => {
      if (fired) return;
      fired = true;
      if (!session || session.gen !== gen) return;
      beep();
      s.answerStart = performance.now();
      s.answerKey = recordingKey(q);
      let listening = false;
      if (state.settings.sttExam && SRClass) {
        /* 전사 모드: 인식기만 사용 (녹음과 동시에 쓰지 않는다) */
        examSttStart(q);
        listening = !!(session && session.recog && session.recog.state.running);
      }
      if (!listening) {
        /* 인식기를 못 켜면 조용히 녹음으로 넘어간다 */
        startRec(q);
        setRecBadge(true, '● REC');
      } else {
        setRecBadge(true, '● LISTENING');
      }
      voiceStart(s.answerKey);
      setHint('');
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
    clearTimeout(s.dirTimer);
    const dur = s.answerStart ? Math.min(q.answer, (performance.now() - s.answerStart) / 1000) : 0.6;
    const key = q ? recordingKey(q) : '';
    if (q) s.answers[key] = { seconds: Math.round(dur), exact: Math.round(dur * 10) / 10 };
    const vsum = voiceFinish();
    if (key && vsum) s.voice[key] = vsum;
    examSttStop();
    stopRec();
    stopSpeech();
    setRecBadge(false);
    setPanelPhase('between');
    hideTimer();
    setSkip('', false);
    setHint('');

    const isLast = s.idx >= s.items.length - 1;
    if (isLast) return finishExam();
    s.autoNext = setTimeout(() => {
      if (!session) return;
      session.idx++;
      enterQuestion();
    }, 900 * Math.max(0.4, timerScale()));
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
      stt: s.stt || {},
      voice: s.voice || {},
      elapsed: Math.round((performance.now() - s.startedAt) / 1000),
      micMethod: state.settings.sttExam && SRClass ? 'stt' : 'voice'
    };
    clearTimeout(s.autoNext);
    if (s.dirTimer) clearTimeout(s.dirTimer);
    stopSpeech();
    examSttStop();
    stopRec();
    cancelAnimationFrame(state.waveRaf);
    state.waveRaf = 0;
    releaseMic();
    session = null;
    closeOverlay();
    const root = exRoot();
    if (root) root.classList.remove('is-live');
    document.body.classList.remove('in-exam');
    renderResults(snapshot);
    showScreen('screen-results');
  }

  /* =====================================================================
     RESULTS — 점수 · 채점 상세 · 점수 기록
     ===================================================================== */
  let RESULT = null;

  const GRADE_LIST = ['AH', 'AM', 'AL', 'IH', 'IM3', 'IM2', 'IM1', 'IL', 'NH', 'NM', 'NL'];

  function fmtDate(iso) {
    const d = new Date(iso);
    if (!isFinite(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtShort(iso) {
    const d = new Date(iso);
    if (!isFinite(d.getTime())) return '';
    return pad(d.getMonth() + 1) + '/' + pad(d.getDate());
  }
  function gradeChip(g) {
    return '<em class="gchip" data-g="' + esc(g) + '">' + esc(g) + '</em>';
  }
  function gradeOptions(manual, current) {
    if (!GR) return '';
    return '<option value="auto"' + (manual ? '' : ' selected') + '>자동</option>' +
      GRADE_LIST.map((g) => '<option value="' + g + '"' + (manual && g === current ? ' selected' : '') + '>' + g + '</option>').join('');
  }

  function partBarsHTML(parts, counts) {
    const keys = Object.keys(parts || {}).sort(function (a, b) { return Number(a) - Number(b); });
    if (!keys.length) return '<p class="sp-parts-empty">파트별 점수가 없습니다.</p>';
    return keys.map(function (p) {
      const v = parts[p];
      const n = (counts && counts[p]) || 0;
      return '<div class="sp-bar" title="Part ' + p + ' ' + v + '점 · ' + n + '문항">' +
        '<span class="spb-label">Part ' + p + '<em>' + n + '문항</em></span>' +
        '<b>' + v + '</b>' +
        '<span class="spb-track"><i style="width:' + v + '%"></i></span></div>';
    }).join('');
  }

  function methodNote(g) {
    if (g.method === 'stt') return '음성 지표 + 전사 보조(22%) · 내가 한 말을 받아 적어 참고했습니다';
    if (g.method === 'mixed') return '문항별로 음성 지표와 전사 보조를 섞어 채점';
    if (g.method === 'voice') return '마이크로 직접 말한 음성(발화 시간·발화 비율·음량) 기준 채점';
    return '마이크 없이 진행 · 실제 답변 시간으로만 추정';
  }

  function scorePanelHTML(g) {
    const tier = GR ? GR.tierOf(g.grade) : 'mid';
    return `
      <section class="score-panel" data-tier="${tier}">
        <div class="sp-main">
          <div class="sp-score">
            <span class="sp-kicker">예상 점수</span>
            <div class="sp-num"><b id="spTotal">${g.total}</b><span>/ 200</span></div>
          </div>
          <div class="sp-grade">
            <span class="grade-chip" id="spGrade">${esc(g.grade)}</span>
            <em id="spGradeDesc">${GR ? esc(GR.descOf(g.grade)) : ''}</em>
          </div>
          <div class="sp-method"><span class="dot"></span>${esc(methodNote(g))}</div>
        </div>
        <div class="sp-parts" id="spParts">${partBarsHTML(g.parts, g.counts)}</div>
        <div class="sp-controls">
          <div class="spc-row">
            <label class="spc-field"><span>총점</span><input type="number" id="spInput" min="0" max="200" step="1" inputmode="numeric" value="${g.total}"></label>
            <input type="range" id="spRange" min="0" max="200" step="1" value="${g.total}" aria-label="총점 조정">
            <label class="spc-field sel"><span>등급</span><select id="spGradeSel">${gradeOptions(false, g.grade)}</select></label>
          </div>
          <div class="spc-row second">
            <input type="text" id="spMemo" maxlength="60" placeholder="한 줄 메모 (예: Part 3 이유 2개 연습)" autocomplete="off">
            <button class="btn primary sm" id="spSave">기록 저장</button>
          </div>
          <p class="sp-note" id="spSavedNote">불러오는 중…</p>
        </div>
        <p class="sp-warn">${GR ? esc(GR.meta.note) : ''} 점수는 아래에서 <b>직접 고칠 수 있고</b>, 고친 값이 그대로 기록에 저장됩니다.</p>
      </section>`;
  }

  function metricBarsHTML(g) {
    const m = g.metrics || {};
    const rows = [
      ['발화량', m.amount != null ? m.amount : m.fluency],
      ['발화 비율', m.voiced],
      ['음량', m.level],
      [g.part === 1 ? '낭독 일치' : '핵심 표현', (m.pattern != null ? m.pattern : m.keyword)]
    ];
    return rows.map(function (r) {
      const v = r[1];
      if (v == null) return '<div class="rgm na"><span>' + r[0] + '</span><i><b></b></i><b>–</b></div>';
      return '<div class="rgm"><span>' + r[0] + '</span><i><b style="width:' + v + '%"></b></i><b>' + v + '</b></div>';
    }).join('');
  }

  function methodChip(g) {
    if (g.method === 'stt') return '<span class="rg-method stt">음성 지표 + 전사</span>';
    if (g.method === 'manual') return '<span class="rg-method manual">직접 조정</span>';
    if (g.method === 'voice') return '<span class="rg-method level">음성 지표</span>';
    return '<span class="rg-method time">시간 추정</span>';
  }

  function renderResults(snap) {
    const multi = snap.mode === 'exam';
    $('#resultTitle').textContent = multi ? '모의고사 결과' : '연습 결과';
    $('#resultPill').textContent = multi ? snap.set.label : (snap.items[0] ? 'Q' + snap.items[0].n : '');

    const graded = GR ? GR.gradeSession(snap) : null;
    RESULT = {
      snap: snap,
      graded: graded,
      recordId: '',
      at: new Date().toISOString(),
      total: graded ? graded.total : 0,
      grade: graded ? graded.grade : '',
      memo: '',
      manualGrade: false
    };

    const recorded = snap.items.filter((q) => snap.recordings[recordingKey(q)]).length;
    const totalSec = Object.values(snap.answers).reduce((a, b) => a + (b.seconds || 0), 0);

    $('#resultHero').innerHTML = (graded ? scorePanelHTML(graded) : '') + `
      <p class="result-mic-note">🎙️ ${snap.micMethod === 'stt'
        ? '답변은 문항마다 음성 인식으로 전사해 보조 반영(22%)했고, 점수의 주 근거는 실제 발화 시간·발화 비율·음량입니다.'
        : '점수는 마이크로 직접 말한 <b>음성 지표(발화 시간·발화 비율·음량)</b>로 채점했습니다. 음성 인식은 기본으로 꺼져 있습니다. 스피커 대신 이어폰을 쓰면 더 정확해집니다.'}</p>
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

    const gmap = {};
    if (graded) graded.items.forEach((it) => { gmap[it.key] = it; });

    const groups = {};
    snap.items.forEach((q) => { (groups[q.part] = groups[q.part] || []).push(q); });

    const body = Object.keys(groups).sort().map((part) => {
      const qs = groups[part];
      const gp = graded && graded.parts[part] != null ? `<span class="pg-score">평균 ${graded.parts[part]}점</span>` : '';
      return `
        <section class="part-group">
          <div class="part-group-head">
            <strong>Part ${part} · ${PART_INFO[part].ko}</strong>
            <span>${qs.length}문항 · ${PART_INFO[part].instruction}</span>
            ${gp}
          </div>
          ${qs.map((q) => resultCard(q, snap, gmap[recordingKey(q)])).join('')}
        </section>`;
    }).join('');

    $('#resultList').innerHTML = body + `
      <div class="result-actions">
        <button class="btn primary" id="retryBtn">${multi ? '같은 세트 다시 풀기' : '이 문항 다시 하기'}</button>
        <button class="btn ghost" id="myScoresBtn">내 점수 기록</button>
        <button class="btn ghost" id="bankBtn">문제은행에서 복습</button>
        <button class="btn ghost" id="homeBtn">홈으로</button>
      </div>`;

    $('#retryBtn').addEventListener('click', async () => {
      /* 다시 풀 때도 마이크를 다시 잡아 녹음이 살아 있게 한다 */
      const pref = loadMicPref();
      await ensureMic(pref.deviceId || undefined);
      const items = snap.items.map((x) => ({ ...x, setId: (snap.set || {}).id || x.setId, setLabel: (snap.set || {}).label || x.setLabel }));
      startSession({ mode: multi ? 'exam' : 'practice', set: snap.set, items });
    });
    $('#myScoresBtn').addEventListener('click', () => openScores());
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

    bindScorePanel();
    if (graded) syncRecord(false);
  }

  /* ---------------- 점수 조정 · 자동 저장 ---------------- */
  function bindScorePanel() {
    const input = $('#spInput');
    const range = $('#spRange');
    const sel = $('#spGradeSel');
    const memo = $('#spMemo');
    const save = $('#spSave');
    if (!input || !range) return;
    const debounce = () => {
      clearTimeout(RESULT._saveT);
      RESULT._saveT = setTimeout(() => syncRecord(false), 320);
    };
    input.addEventListener('input', () => {
      const v = Math.max(0, Math.min(200, Math.round(Number(input.value) || 0)));
      range.value = String(v);
      setResultTotal(v);
      debounce();
    });
    range.addEventListener('input', () => {
      const v = Number(range.value);
      input.value = String(v);
      setResultTotal(v);
      debounce();
    });
    if (sel) sel.addEventListener('change', () => {
      if (sel.value === 'auto') {
        RESULT.manualGrade = false;
        setResultTotal(RESULT.total);
      } else {
        RESULT.manualGrade = true;
        RESULT.grade = sel.value;
        paintGrade();
      }
      debounce();
    });
    if (memo) memo.addEventListener('input', () => { RESULT.memo = memo.value.slice(0, 60); debounce(); });
    if (save) save.addEventListener('click', () => { syncRecord(true); toast('점수 기록에 저장했습니다.'); });
  }

  function paintGrade() {
    const chip = $('#spGrade');
    if (chip) chip.textContent = RESULT.grade;
    const desc = $('#spGradeDesc');
    if (desc && GR) desc.textContent = GR.descOf(RESULT.grade);
    const panel = document.querySelector('.score-panel');
    if (panel && GR) panel.dataset.tier = GR.tierOf(RESULT.grade);
  }

  function setResultTotal(v) {
    if (!RESULT) return;
    RESULT.total = Math.max(0, Math.min(200, Math.round(v)));
    if (!RESULT.manualGrade && GR) RESULT.grade = GR.gradeOf(RESULT.total);
    const t = $('#spTotal');
    if (t) t.textContent = RESULT.total;
    const sel = $('#spGradeSel');
    if (sel) sel.value = RESULT.manualGrade ? RESULT.grade : 'auto';
    paintGrade();
  }

  function recalcParts() {
    if (!RESULT || !RESULT.graded) return {};
    const bag = {};
    RESULT.graded.items.forEach((it) => { (bag[it.part] = bag[it.part] || []).push(it.score); });
    const parts = {};
    Object.keys(bag).forEach((p) => { parts[p] = Math.round(bag[p].reduce((a, b) => a + b, 0) / bag[p].length); });
    RESULT.graded.parts = parts;
    return parts;
  }

  function updateQuestionScore(key, v) {
    if (!RESULT || !RESULT.graded) return;
    const it = RESULT.graded.items.find((x) => x.key === key);
    if (!it) return;
    it.score = Math.max(0, Math.min(100, Math.round(v)));
    it.method = 'manual';
    it.manual = true;
    const card = document.querySelector('.r-grade[data-gkey="' + key + '"]');
    if (card) {
      card.classList.add('is-adjusted');
      const sc = card.querySelector('[data-score-for="' + key + '"]');
      if (sc) sc.textContent = it.score;
      const chip = card.querySelector('.rg-method');
      if (chip) { chip.className = 'rg-method manual'; chip.textContent = '직접 조정'; }
    }
    const parts = recalcParts();
    const holder = $('#spParts');
    if (holder) holder.innerHTML = partBarsHTML(parts, RESULT.graded.counts);
    const total = Math.round(RESULT.graded.items.reduce((a, b) => a + b.score, 0) / Math.max(1, RESULT.graded.items.length) * 2);
    setResultTotal(total);
    const inp = $('#spInput');
    if (inp) inp.value = String(total);
    const rng = $('#spRange');
    if (rng) rng.value = String(total);
    clearTimeout(RESULT._saveT);
    RESULT._saveT = setTimeout(() => syncRecord(false), 320);
  }

  /* ---------------- 점수 기록 저장소 ---------------- */
  let SCORES = (function () {
    try {
      const arr = JSON.parse(localStorage.getItem(KEY_SCORES) || '[]');
      const list = Array.isArray(arr) ? arr.filter((r) => r && r.id && typeof r.total === 'number') : [];
      list.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
      return list;
    } catch (e) { return []; }
  })();

  function persistScores() {
    try { localStorage.setItem(KEY_SCORES, JSON.stringify(SCORES.slice(0, 60))); } catch (e) { /* ignore */ }
  }

  function buildRecord() {
    if (!RESULT) return null;
    const snap = RESULT.snap;
    const first = snap.items[0] || {};
    const setName = snap.mode === 'exam'
      ? (snap.set.label + ' · ' + (snap.set.title || ''))
      : ('단독 연습 · ' + (first.label || 'Q' + first.n));
    return {
      id: RESULT.recordId || ('sc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      at: RESULT.at || new Date().toISOString(),
      mode: snap.mode,
      setName: setName,
      setLabel: snap.mode === 'exam' ? snap.set.label : '연습',
      total: RESULT.total,
      grade: RESULT.grade,
      parts: Object.assign({}, RESULT.graded ? RESULT.graded.parts : {}),
      counts: Object.assign({}, RESULT.graded ? RESULT.graded.counts : {}),
      method: RESULT.graded ? RESULT.graded.method : 'time',
      memo: RESULT.memo || '',
      n: snap.items.length
    };
  }

  function syncRecord(explicit) {
    if (!RESULT) return;
    const rec = buildRecord();
    if (!rec) return;
    const idx = SCORES.findIndex((x) => x.id === rec.id);
    if (idx >= 0) SCORES[idx] = rec;
    else SCORES.unshift(rec);
    persistScores();
    RESULT.recordId = rec.id;
    const note = $('#spSavedNote');
    if (note) note.textContent = '✓ 내 점수 기록에 저장됨 · ' + fmtDate(rec.at) + (explicit ? '' : ' · 수정하면 다시 저장됩니다');
    renderHomeScores();
    if ($('#screen-scores').classList.contains('is-active')) renderScores();
  }

  /* ---------------- 홈 · 기록 화면 ---------------- */
  function renderHomeScores() {
    const el = $('#homeScores');
    if (!el) return;
    if (!SCORES.length) {
      el.innerHTML = '<div class="hs-empty">아직 기록이 없습니다. 모의고사를 마치면 <b>예상 점수(200점 만점)와 등급</b>이 자동으로 저장되고, 여기에서 최근 점수·최고 점수를 바로 볼 수 있습니다.</div>';
      return;
    }
    const totals = SCORES.map((r) => r.total);
    const best = Math.max.apply(null, totals);
    const recent = SCORES[0];
    const rows = SCORES.slice(0, 3).map((r) => `
      <div class="hs-row">
        <span class="hs-date">${fmtShort(r.at)}</span>
        <span class="hs-set">${esc(r.mode === 'exam' ? (r.setLabel || '') : '연습')}</span>
        <b class="hs-total">${r.total}</b>
        ${gradeChip(r.grade)}
      </div>`).join('');
    el.innerHTML = `
      <div class="hs-sum">
        <div><span>최근</span><b>${recent.total}</b>${gradeChip(recent.grade)}</div>
        <div><span>최고</span><b>${best}</b>${gradeChip(GR ? GR.gradeOf(best) : recent.grade)}</div>
        <div><span>기록</span><b>${SCORES.length}<i>회</i></b></div>
      </div>
      <div class="hs-list">${rows}</div>`;
  }

  function renderScores() {
    const wrap = $('#scoresWrap');
    if (!wrap) return;
    const pill = $('#scoresPill');
    if (pill) pill.textContent = SCORES.length + '회';
    if (!SCORES.length) {
      wrap.innerHTML = `
        <div class="scores-empty">
          <span class="se-ico">📊</span>
          <h3>아직 점수 기록이 없습니다</h3>
          <p>모의고사를 마치면 예상 점수(200점 만점)와 등급이 자동으로 저장됩니다. 문제은행의 「이 문항으로 말해 보기」도 채점됩니다.</p>
          <button class="btn primary" id="seStart">모의고사 보러 가기</button>
        </div>`;
      const b = $('#seStart');
      if (b) b.addEventListener('click', () => showScreen('screen-home'));
      return;
    }
    const totals = SCORES.map((r) => r.total);
    const best = Math.max.apply(null, totals);
    const avg = Math.round(totals.reduce((a, b) => a + b, 0) / totals.length);
    const recent = SCORES[0];
    const trend = SCORES.slice(0, 10).slice().reverse();
    const rows = SCORES.map((r) => `
      <article class="score-row">
        <div class="sr-top">
          <span class="sr-date">${fmtDate(r.at)}</span>
          <span class="sr-mode">${r.mode === 'exam' ? '모의고사' : '연습'}</span>
          ${r.method === 'stt' ? '<span class="sr-method">음성 인식</span>' : ''}
          <button class="sr-del" data-del-score="${esc(r.id)}" aria-label="기록 삭제">✕</button>
        </div>
        <div class="sr-main">
          <div class="sr-score"><b>${r.total}</b><span>/200</span>${gradeChip(r.grade)}</div>
          <div class="sr-parts">${[1, 2, 3, 4, 5].filter((p) => r.parts && r.parts[p] != null).map((p) => '<span class="srp" title="Part ' + p + ' ' + r.parts[p] + '점"><b>P' + p + '</b><i><u style="width:' + r.parts[p] + '%"></u></i><em>' + r.parts[p] + '</em></span>').join('')}</div>
        </div>
        <p class="sr-set">${esc(r.setName)}</p>
        ${r.memo ? `<p class="sr-memo">📝 ${esc(r.memo)}</p>` : ''}
      </article>`).join('');
    wrap.innerHTML = `
      <div class="scores-summary">
        <div class="ss-card"><span>최근 점수</span><b>${recent.total}</b>${gradeChip(recent.grade)}</div>
        <div class="ss-card"><span>최고 점수</span><b>${best}</b>${gradeChip(GR ? GR.gradeOf(best) : recent.grade)}</div>
        <div class="ss-card"><span>평균</span><b>${avg}</b>${gradeChip(GR ? GR.gradeOf(avg) : recent.grade)}</div>
        <div class="ss-card"><span>응시</span><b>${SCORES.length}</b><em>회</em></div>
      </div>
      <div class="scores-trend">
        <div class="st-head"><b>최근 ${trend.length}회 추이</b><span>200점 만점</span></div>
        <div class="st-bars">${trend.map((r) => '<div class="stb" title="' + esc(fmtDate(r.at)) + ' · ' + r.total + '점 ' + esc(r.grade) + '"><i data-g="' + esc(r.grade) + '" style="height:' + Math.max(4, r.total / 2) + '%"></i><span>' + fmtShort(r.at) + '</span></div>').join('')}</div>
      </div>
      <div class="scores-list">
        <div class="sl-head"><b>전체 기록</b><button class="state-btn del" id="scoresClear">전체 삭제</button></div>
        ${rows}
      </div>`;
    const clear = $('#scoresClear');
    if (clear) clear.addEventListener('click', () => {
      openOverlay(`
        <span class="ov-kicker">기록 삭제</span>
        <h3>점수 기록을 모두 지울까요?</h3>
        <p class="ov-sub">${SCORES.length}회의 기록이 이 브라우저에서 삭제됩니다. 되돌릴 수 없습니다.</p>
        <div class="ov-actions">
          <button class="btn ghost" id="clearNo">취소</button>
          <button class="btn primary" id="clearYes">모두 삭제</button>
        </div>`);
      $('#clearNo').addEventListener('click', closeOverlay);
      $('#clearYes').addEventListener('click', () => {
        SCORES = [];
        persistScores();
        closeOverlay();
        renderScores();
        renderHomeScores();
        toast('점수 기록을 모두 삭제했습니다.');
      });
    });
  }

  function openScores() {
    renderScores();
    showScreen('screen-scores');
  }

  function openUniv() {
    renderUniversal();
    showScreen('screen-universal');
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

  function resultCard(q, snap, g) {
    const key = recordingKey(q);
    const rec = snap.recordings[key];
    const ans = snap.answers[key];
    const questionLine = q.questionText || q.prompt || (q.part === 1 ? 'Read the text aloud.' : '');
    const score = g ? g.score : null;
    const sc = g ? g.score : 0;
    const said = g && g.transcript
      ? `<div class="r-said">
           <h4>내가 한 말 <span class="said-tag">음성 인식</span></h4>
           <p class="said-text">${esc(g.transcript)}</p>
           <div class="said-chips">
             ${(g.keyword.hits || []).slice(0, 6).map((w) => '<span class="said-hit">✓ ' + esc(w) + '</span>').join('')}
             ${(g.keyword.misses || []).slice(0, 4).map((w) => '<span class="said-miss">✗ ' + esc(w) + '</span>').join('')}
           </div>
         </div>`
      : '<div class="r-said empty">음성 인식 텍스트가 없습니다 — 이 문항의 점수는 음량·발화 시간 기반 추정입니다. 아래에서 직접 고칠 수 있습니다.</div>';

    return `
      <article class="r-card" data-part="${q.part}" data-key="${esc(key)}">
        <div class="r-head">
          <span class="r-num">Q${q.n}</span>
          <span class="r-label">${q.label}</span>
          ${q.date ? `<span class="date-chip" title="${esc(q.dateNote || '')}">${esc(q.date)}</span>` : ''}
          <span class="r-set">${q.setLabel || ''}</span>
        </div>
        ${g ? `<div class="r-grade" data-gkey="${esc(key)}">
          <div class="rg-top">
            <span class="rg-score"><b data-score-for="${esc(key)}">${sc}</b><i>/100</i></span>
            ${methodChip(g)}
            <label class="rg-adj">직접 조정 <input type="number" data-adj="${esc(key)}" min="0" max="100" step="1" inputmode="numeric" value="${sc}"></label>
          </div>
          <div class="rg-metrics">${metricBarsHTML(g)}</div>
          ${g.checks && g.checks.length ? `<div class="rg-checks">${g.checks.map((c) => '<span class="chk ' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '✓' : '✗') + ' ' + esc(c.label) + '</span>').join('')}</div>` : ''}
          <ul class="r-fb">${(g.feedback || []).map((f) => '<li>' + esc(f) + '</li>').join('')}</ul>
        </div>` : ''}
        ${q.image ? `<div class="r-media"><img src="${q.image}" alt="" loading="lazy"><div class="r-question" style="flex:1"><b>QUESTION</b>${questionLine}</div></div>` : `<div class="r-question"><b>QUESTION</b>${questionLine}</div>`}
        <div class="r-rec">
          ${rec ? `<audio controls preload="metadata" src="${rec.url}"></audio><span class="muted-msg">내 답변${ans ? ' · ' + ans.seconds + '초' : ''}</span>` : `<span class="muted-msg">녹음 없음 — 마이크 권한이 없어 타이머로 진행된 문항입니다.</span>`}
        </div>
        ${said}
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

  /* ---------------- 단독 연습 (문제은행 한 문항으로 말하고 채점) ---------------- */
  const PRACTICE_TIME = { 1: [45, 45], 2: [45, 30], 3: [3, 15], 4: [3, 15], 5: [45, 60] };

  function toPracticeItem(item) {
    const part = Number(item.part) || 5;
    const base = PRACTICE_TIME[part] || [45, 30];
    let n = part === 5 ? 12 : part === 4 ? 9 : part === 3 ? 6 : part === 2 ? 3 : 1;
    const m = String(item.id || '').match(/-q(\d+)$/);
    if (m) n = Number(m[1]);
    if (item.badge && /^Q\d+$/.test(item.badge)) n = Number(item.badge.slice(1));
    const answers = item.answers || [];
    const model = answers[0] ? answers[0].en : (item.passage || '');
    const answerSec = (part === 3 || part === 4) ? ((n >= 10 || n === 7) ? 30 : 15) : base[1];
    return {
      n,
      part,
      label: item.title,
      prep: base[0],
      answer: answerSec,
      passage: item.passage || '',
      image: item.image || '',
      imageAlt: item.title || '',
      speak: part >= 3 ? (item.question || '') : '',
      questionText: item.question || '',
      questionKo: item.questionKo || '',
      prompt: part === 5 ? item.question : '',
      options: item.options || null,
      tableId: item.tableId || '',
      kind: part === 5 ? 'opinion' : part === 2 ? 'photo' : part === 1 ? 'passage' : 'audio',
      model,
      keys: item.keys || [],
      tip: item.tip || '',
      setId: 'prac',
      setLabel: '단독 연습',
      date: item.date || '',
      dateNote: item.dateNote || ''
    };
  }

  async function startPractice(id) {
    const hit = findBankItem(id);
    if (!hit) { toast('문항을 찾지 못했습니다.'); return; }
    const q = toPracticeItem(hit.item);
    if (session) endSession();
    await ensureMic();
    startSession({ mode: 'practice', set: { id: 'prac', label: '단독 연습', title: q.label }, items: [q] });
  }

  /* =====================================================================
     EVENTS
     ===================================================================== */
  function boot() {
    initTTS();
    renderHome();
    renderBank();
    renderHomeScores();

    $('#heroStart').addEventListener('click', () => openSetIntro(pickRandomSet()));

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
        else if (goBtn.dataset.go === 'scores') openScores();
        else if (goBtn.dataset.go === 'univ') openUniv();
      }

      const setBtn = e.target.closest('[data-set]');
      if (setBtn) {
        const set = EXAM_SETS[Number(setBtn.dataset.set)];
        if (set) openSetIntro(set);
      }

      if (e.target.closest('[data-random-set]')) { openSetIntro(pickRandomSet()); return; }

      const trendBtn = e.target.closest('[data-trend-set]');
      if (trendBtn) {
        const set = EXAM_SETS.find((x) => x.id === trendBtn.dataset.trendSet);
        if (set) openSetIntro(set);
        return;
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

      const pracBtn = e.target.closest('[data-practice]');
      if (pracBtn) {
        e.preventDefault();
        e.stopPropagation();
        startPractice(pracBtn.dataset.practice);
        return;
      }

      const delScore = e.target.closest('[data-del-score]');
      if (delScore) {
        e.preventDefault();
        const id = delScore.dataset.delScore;
        const rec = SCORES.find((x) => x.id === id);
        if (!rec) return;
        openOverlay(`
          <span class="ov-kicker">기록 삭제</span>
          <h3>이 기록을 지울까요?</h3>
          <p class="ov-sub">${esc(fmtDate(rec.at))} · ${rec.total}점 ${esc(rec.grade)} · ${esc(rec.setName)}</p>
          <div class="ov-actions">
            <button class="btn ghost" id="recNo">취소</button>
            <button class="btn primary" id="recYes">삭제</button>
          </div>`);
        $('#recNo').addEventListener('click', closeOverlay);
        $('#recYes').addEventListener('click', () => {
          SCORES = SCORES.filter((x) => x.id !== id);
          persistScores();
          closeOverlay();
          renderScores();
          renderHomeScores();
          toast('기록을 삭제했습니다.');
        });
        return;
      }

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

      /* ---- 만능문장 202 ---- */
      const utab = e.target.closest('[data-utab]');
      if (utab) { U.tab = utab.dataset.utab; U.idx = 0; U.stage = 'ask'; U.heard = ''; U.match = null; renderUniversal(); return; }

      const upart = e.target.closest('[data-upart]');
      if (upart) { U.part = Number(upart.dataset.upart) || 0; U.idx = 0; U.stage = 'ask'; renderUniversal(); return; }

      const uwrong = e.target.closest('[data-uwrong]');
      if (uwrong) { U.onlyWrong = uwrong.dataset.uwrong === '1'; U.idx = 0; U.stage = 'ask'; renderUniversal(); return; }

      const usay = e.target.closest('[data-usay]');
      if (usay) { e.stopPropagation(); univPlay(univById(usay.dataset.usay), 1); return; }

      const urep = e.target.closest('[data-urep]');
      if (urep) { e.stopPropagation(); univPlay(univById(urep.dataset.urep), 4); return; }

      const umark = e.target.closest('[data-umark]');
      if (umark) {
        e.stopPropagation();
        const id = umark.dataset.umark;
        const cur = (UMARKS[id] || {}).status;
        markUniv(id, cur === 'known' ? 'clear' : 'known');
        renderUnivSpeak();
        return;
      }

      const uq = e.target.closest('[data-uquiz]');
      if (uq) {
        const act = uq.dataset.uquiz;
        const list = univFiltered();
        const it = list[U.idx];
        if (!it) return;
        if (act === 'reveal') { U.stage = 'answer'; renderUnivTest(); return; }
        if (act === 'stt') { univSttCheck(it); return; }
        if (act === 'again') { univEnOnly(it); return; }
        if (act === 'again4') { univPlay(it, 4); return; }
        if (act === 'ok') { markUniv(it.id, 'known'); U.stage = 'ask'; U.heard = ''; U.match = null; univQuizStep(1); return; }
        if (act === 'no') { markUniv(it.id, 'wrong'); U.stage = 'ask'; U.heard = ''; U.match = null; univQuizStep(1); return; }
        if (act === 'prev') { univSttStop(); univQuizStep(-1); return; }
        if (act === 'next') { univSttStop(); univQuizStep(1); return; }
      }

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

    document.addEventListener('change', (e) => {
      const adj = e.target && e.target.closest ? e.target.closest('[data-adj]') : null;
      if (!adj) return;
      updateQuestionScore(adj.dataset.adj, Number(adj.value) || 0);
    });

    $('#btnExit').addEventListener('click', () => { if (session) confirmExit(); });

    const exVol = $('#exVol');
    if (exVol) exVol.addEventListener('click', (e) => { e.preventDefault(); toggleSound(); });

    /* ---- 마이크 테스트 화면 ---- */
    const micSel = $('#micSelect');
    if (micSel) micSel.addEventListener('change', async () => {
      saveMicPref({ deviceId: micSel.value || '' });
      releaseMic();
      await startMicTest();
    });
    const micClear = $('#micClear');
    if (micClear) micClear.addEventListener('click', () => {
      MT.words = 0;
      MT.voicedMs = 0;
      if (MT.recog) MT.recog.clear();
      const list = $('#micTranscript');
      if (list) list.innerHTML = '<span class="mt-empty">아직 인식된 단어가 없습니다. 문장을 읽어 보세요.</span>';
      const cnt = $('#micCount');
      if (cnt) cnt.textContent = '0단어';
      micTestReadyCheck();
    });
    const micRetry = $('#micRetry');
    if (micRetry) micRetry.addEventListener('click', async () => { await startMicTest(); });
    const mtDone = $('#mtDone');
    if (mtDone) mtDone.addEventListener('click', () => { if (!mtDone.disabled) micTestFinish(); });
    const mtSkip = $('#mtSkip');
    if (mtSkip) mtSkip.addEventListener('click', () => micTestFinish());
    const mtExit = $('#mtExit');
    if (mtExit) mtExit.addEventListener('click', () => { document.body.classList.remove('in-mic'); stopMicTest(); releaseMic(); showScreen('screen-home'); });

    $('#btnSound') && $('#btnSound').addEventListener('click', toggleSound);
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
      if (ph === 'directions') {
        clearTimeout(session.dirTimer);
        const fn = session.dirDone;
        session.dirDone = null;
        session.gen++;
        if (fn) fn();
      } else if (ph === 'prep') { cancelAnimationFrame(session.raf); session.gen++; beginAnswer(); }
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
    sets: () => EXAM_SETS.map((x) => ({ id: x.id, label: x.label, title: x.title, questions: x.questions.length })),
    pickRandomSet: () => (pickRandomSet() || {}).id,
    noteSet: (id) => { state.settings.lastSet = id; saveSettings(); },
    openSet: (id) => { const set = EXAM_SETS.find((x) => x.id === id); if (set) openSetIntro(set); return !!set; },
    micTest: {
      open: (id) => { const set = EXAM_SETS.find((x) => x.id === id) || pickRandomSet(); openMicTest(set, () => {}); },
      state: () => ({ words: MT.words, voicedMs: MT.voicedMs, done: !($('#mtDone') || {}).disabled, status: ($('#micStatus') || {}).textContent || '', device: ($('#micSelect') || {}).value || '' }),
      finish: () => micTestFinish(),
      transcript: () => ($('#micTranscript') || {}).innerText || ''
    },
    phase: () => (session ? session.phase : 'none'),
    setStt: (on) => { state.settings.sttExam = !!on; saveSettings(); },
    setTimerScale(v) { window.__toeicTimerScale = v; },
    setRevealDelay(v) { window.__toeicRevealDelay = v; },
    renderBank, openBank, openPatterns, openScores, openUniv,
    get bankModel() { return bankModel; },
    univ: {
      open: openUniv,
      count: () => univAll().length,
      marks: () => Object.assign({}, UMARKS),
      wrong: () => univWrongCount(),
      setTab: (t) => { U.tab = t; renderUniversal(); },
      setPart: (p) => { U.part = Number(p) || 0; renderUniversal(); }
    },
    /* 채점 점검용 */
    grade: {
      stt: () => ({ supported: STT.supported, avail: STT.avail, err: STT.err, used: STT.used }),
      result: () => (RESULT && RESULT.graded ? {
        total: RESULT.total,
        grade: RESULT.grade,
        method: RESULT.graded.method,
        parts: RESULT.graded.parts,
        items: RESULT.graded.items.map((i) => ({ n: i.n, part: i.part, score: i.score, method: i.method, words: i.words, transcript: i.transcript }))
      } : null),
      records: () => SCORES.slice(),
      clear: () => { SCORES = []; persistScores(); renderScores(); renderHomeScores(); },
      practice: (id) => startPractice(id)
    },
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

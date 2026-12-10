/* 무한 콤보 초성 퀴즈 — 게임 엔진 (앱팩 스낵 시리즈) */
(function () {
  'use strict';

  var S = window.CQ;
  if (!S || !S.themes || !S.themes.length) return;

  var KEY = S.storageKey || 'ap_choseong_quiz_v1';
  var THEMES = S.themes;
  var TMAP = {};
  THEMES.forEach(function (t) { TMAP[t.id] = t; });

  var ROUND_SIZE = 10;
  var BASE = 100, STEP = 20, COMBO_CAP = 5;

  var state = {
    theme: THEMES[0].id,
    mode: 'solo',
    sec: 20,
    best: { score: 0, combo: 0, date: '' },
    seen: {},
    running: false
  };

  var round = null;
  var timer = { end: 0, raf: null, dur: 0, running: false, answered: false };

  /* ── 저장 ─────────────────────────────── */
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) return;
    try {
      var p = JSON.parse(raw);
      if (!p || p.v !== 1) return;
      if (TMAP[p.theme]) state.theme = p.theme;
      if (p.mode === 'group' || p.mode === 'solo') state.mode = p.mode;
      if ([15, 20, 30].indexOf(+p.sec) >= 0) state.sec = +p.sec;
      if (p.best && typeof p.best === 'object') {
        state.best = {
          score: +p.best.score || 0,
          combo: +p.best.combo || 0,
          date: p.best.date || ''
        };
      }
      if (p.seen && typeof p.seen === 'object') {
        Object.keys(p.seen).forEach(function (k) {
          if (TMAP[k] && p.seen[k] && typeof p.seen[k] === 'object') state.seen[k] = p.seen[k];
        });
      }
    } catch (e) {}
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 1,
        theme: state.theme,
        mode: state.mode,
        sec: state.sec,
        best: state.best,
        seen: state.seen
      }));
    } catch (e) {}
  }

  /* ── DOM ─────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  var setup = $('setup'), play = $('play'), result = $('result');
  var themesBox = $('themes'), modesBox = $('modes'), timesBox = $('times');
  var playTheme = $('playTheme'), qCount = $('qCount'), timerEl = $('timer'), timefill = $('timefill');
  var comboBadge = $('comboBadge'), scoreBadge = $('scoreBadge');
  var jamoEl = $('jamo'), jamoMeta = $('jamoMeta');
  var hintMeaning = $('hintMeaning'), hintFirst = $('hintFirst'), hintText = $('hintText');
  var answerForm = $('answerForm'), answerInput = $('answerInput');
  var groupAnswers = $('groupAnswers');
  var feedback = $('feedback'), fbTitle = $('fbTitle'), fbAnswer = $('fbAnswer'), fbMeta = $('fbMeta'), nextBtn = $('nextBtn');
  var bestBadge = $('bestBadge');

  function theme() { return TMAP[state.theme]; }

  function applyAccent() {
    var t = theme();
    var root = document.documentElement;
    root.style.setProperty('--accent', t.accent);
    root.style.setProperty('--accent-soft', t.accentSoft);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t.accent);
  }

  /* ── 랜덤 ─────────────────────────────── */
  function rnd(n) {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1); window.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = rnd(i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ── 문제 고르기 (중복 없이) ───────────── */
  function pickQuestions(themeId, count) {
    var qs = TMAP[themeId].questions;
    var seen = state.seen[themeId] || (state.seen[themeId] = {});
    var unused = [];
    for (var i = 0; i < qs.length; i++) {
      if (!seen[qs[i].a]) unused.push(i);
    }
    if (unused.length < count) {
      /* 한 바퀴 다 썼으면 기록을 비우고 다시 섞는다 */
      state.seen[themeId] = {};
      seen = state.seen[themeId];
      unused = qs.map(function (_, k) { return k; });
    }
    var picked = shuffle(unused).slice(0, Math.min(count, unused.length));
    picked.forEach(function (idx) { seen[qs[idx].a] = 1; });
    return picked.map(function (i2) { return qs[i2]; });
  }

  /* ── 설정 화면 ─────────────────────────── */
  function renderThemes() {
    themesBox.innerHTML = '';
    THEMES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'theme-card';
      b.dataset.theme = t.id;
      b.setAttribute('aria-pressed', t.id === state.theme ? 'true' : 'false');
      var e = document.createElement('span'); e.className = 'emoji'; e.textContent = t.emoji;
      var l = document.createElement('span'); l.className = 't-label'; l.textContent = t.label;
      var d = document.createElement('span'); d.className = 't-desc'; d.textContent = t.desc;
      b.appendChild(e); b.appendChild(l); b.appendChild(d);
      themesBox.appendChild(b);
    });
  }
  function paintModes() {
    Array.prototype.forEach.call(modesBox.children, function (b) {
      b.setAttribute('aria-pressed', b.dataset.mode === state.mode ? 'true' : 'false');
    });
  }
  function paintTimes() {
    Array.prototype.forEach.call(timesBox.children, function (b) {
      b.setAttribute('aria-pressed', +b.dataset.sec === state.sec ? 'true' : 'false');
    });
  }
  function renderRecord() {
    var box = $('recordBox'), line = $('recordLine');
    if (!state.best.score && !state.best.combo) { box.hidden = true; return; }
    box.hidden = false;
    line.innerHTML = '';
    var p1 = document.createElement('span'); p1.className = 'record-pill';
    p1.innerHTML = '최고 점수 <b>' + state.best.score + '</b>';
    var p2 = document.createElement('span'); p2.className = 'record-pill';
    p2.innerHTML = '최고 콤보 <b>' + state.best.combo + '</b>';
    line.appendChild(p1); line.appendChild(p2);
    if (state.best.date) {
      var p3 = document.createElement('span'); p3.className = 'record-pill';
      p3.textContent = state.best.date;
      line.appendChild(p3);
    }
  }

  function renderSetup() {
    applyAccent();
    renderThemes(); paintModes(); paintTimes(); renderRecord();
    setup.hidden = false; play.hidden = true; result.hidden = true;
    document.body.classList.remove('is-playing');
  }

  /* ── 라운드 ───────────────────────────── */
  function startRound(themeId, mode, sec) {
    state.theme = TMAP[themeId] ? themeId : THEMES[0].id;
    state.mode = mode === 'group' ? 'group' : 'solo';
    state.sec = [15, 20, 30].indexOf(+sec) >= 0 ? +sec : 20;
    applyAccent();
    save();

    var items = pickQuestions(state.theme, ROUND_SIZE);
    if (!items.length) { toast('문제를 불러오지 못했어요'); return; }

    round = {
      theme: state.theme,
      mode: state.mode,
      sec: state.sec,
      items: items,
      i: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      correct: 0,
      misses: [],
      results: [],
      finished: false
    };
    state.running = true;
    save();

    setup.hidden = true; result.hidden = true; play.hidden = false;
    document.body.classList.add('is-playing');
    playTheme.textContent = theme().label;
    answerForm.hidden = state.mode !== 'solo';
    groupAnswers.hidden = state.mode !== 'group';
    bestBadge.textContent = state.best.score ? '최고 ' + state.best.score + '점' : '';
    showQuestion();
  }

  function currentQ() { return round.items[round.i]; }

  function showQuestion() {
    var q = currentQ();
    if (!q) { finishRound(); return; }

    feedback.hidden = true;
    feedback.classList.remove('good', 'bad');
    answerInput.value = '';
    answerInput.disabled = false;
    answerForm.hidden = state.mode !== 'solo';
    groupAnswers.hidden = state.mode !== 'group';
    hintText.hidden = true;
    hintText.textContent = '';
    hintMeaning.setAttribute('aria-pressed', 'false');
    hintMeaning.disabled = false;
    hintFirst.setAttribute('aria-pressed', 'false');
    hintFirst.disabled = false;
    $('okBtn').disabled = false;
    $('passBtn').disabled = false;

    qCount.textContent = (round.i + 1) + ' / ' + round.items.length;
    jamoEl.textContent = q.c;
    jamoEl.classList.toggle('long', q.c.length > 7);
    jamoMeta.textContent = q.n + '글자';
    paintScore();
    startTimer();

    if (state.mode === 'solo') setTimeout(function () { try { answerInput.focus(); } catch (e) {} }, 30);
  }

  function paintScore() {
    scoreBadge.textContent = round.score + '점';
    comboBadge.textContent = '🔥 콤보 ' + round.combo;
    comboBadge.classList.toggle('on', round.combo >= 2);
  }

  /* ── 타이머 ───────────────────────────── */
  function paintClock(leftMs) {
    var secLeft = Math.max(0, Math.ceil(leftMs / 1000));
    timerEl.textContent = secLeft;
    var ratio = Math.max(0, Math.min(1, leftMs / timer.dur));
    timefill.style.width = (ratio * 100).toFixed(2) + '%';
    var warn = leftMs <= 5000;
    timerEl.classList.toggle('warn', warn);
    timefill.classList.toggle('warn', warn);
  }

  function tick() {
    if (!timer.running) return;
    var left = timer.end - performance.now();
    if (left <= 0) { paintClock(0); resolveAnswer(null, 'timeout'); return; }
    paintClock(left);
    timer.raf = requestAnimationFrame(tick);
  }

  function startTimer() {
    stopTimer();
    timer.dur = round.sec * 1000;
    timer.end = performance.now() + timer.dur;
    timer.running = true;
    timer.answered = false;
    paintClock(timer.dur);
    timer.raf = requestAnimationFrame(tick);
  }

  function stopTimer() {
    timer.running = false;
    if (timer.raf) { cancelAnimationFrame(timer.raf); timer.raf = null; }
  }

  /* ── 정답 처리 ─────────────────────────── */
  function normalize(s) {
    return String(s || '').replace(/\s+/g, '').replace(/[.,!?~'"“”‘’·\-_/]/g, '').toLowerCase();
  }

  function submitAnswer() {
    if (!round || feedback.hidden === false) return;
    if (state.mode !== 'solo') return;
    var value = normalize(answerInput.value);
    if (!value) { toast('정답을 입력해 주세요'); return; }
    var q = currentQ();
    resolveAnswer(value === normalize(q.a), 'input');
  }

  function resolveAnswer(isCorrect, how) {
    if (!round || timer.answered) return;
    timer.answered = true;
    stopTimer();

    var q = currentQ();
    var gained = 0;

    if (isCorrect) {
      round.combo += 1;
      if (round.combo > round.maxCombo) round.maxCombo = round.combo;
      gained = BASE + Math.min(round.combo - 1, COMBO_CAP) * STEP;
      round.score += gained;
      round.correct += 1;
      comboBadge.classList.add('pop');
      setTimeout(function () { comboBadge.classList.remove('pop'); }, 320);
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
    } else {
      round.misses.push(q.a);
      if (round.misses.length > 6) round.misses = round.misses.slice(-6);
      round.combo = 0;
      if (navigator.vibrate) { try { navigator.vibrate(24); } catch (e) {} }
    }

    round.results.push({ a: q.a, ok: !!isCorrect, points: gained });
    paintScore();

    answerInput.disabled = true;
    hintMeaning.disabled = true;
    hintFirst.disabled = true;
    $('okBtn').disabled = true;
    $('passBtn').disabled = true;

    feedback.hidden = false;
    feedback.classList.remove('good', 'bad');
    feedback.classList.add(isCorrect ? 'good' : 'bad');
    if (isCorrect) {
      fbTitle.textContent = round.combo >= 3 ? '정답! ' + round.combo + '콤보 🔥' : '정답!';
    } else {
      fbTitle.textContent = how === 'timeout' ? '시간 초과' : '아쉬워요';
    }
    fbAnswer.textContent = q.a;
    var meta = [];
    if (isCorrect) meta.push('+' + gained + '점');
    else meta.push('콤보가 0으로 돌아갔어요');
    meta.push('힌트: ' + q.h);
    fbMeta.textContent = meta.join(' · ');
    nextBtn.textContent = (round.i + 1 >= round.items.length) ? '결과 보기' : '다음 문제';
    nextBtn.focus({ preventScroll: true });
  }

  function nextQuestion() {
    if (!round) return;
    round.i += 1;
    if (round.i >= round.items.length) { finishRound(); return; }
    showQuestion();
  }

  /* ── 결과 ─────────────────────────────── */
  var lastResult = null;

  var helpModal = $('helpModal');
  if (helpModal) {
    var helpOpen = $('helpBtn'), helpClose = $('helpClose');
    if (helpOpen) helpOpen.addEventListener('click', function () {
      if (helpModal.showModal) helpModal.showModal(); else helpModal.setAttribute('open', '');
    });
    if (helpClose) helpClose.addEventListener('click', function () {
      if (helpModal.close) helpModal.close(); else helpModal.removeAttribute('open');
    });
    helpModal.addEventListener('click', function (e) {
      if (e.target === helpModal && helpModal.close) helpModal.close();
    });
  }

  function finishRound() {
    if (!round) { renderSetup(); return; }
    stopTimer();
    state.running = false;

    var now = new Date();
    var date = now.getFullYear() + '.' + (now.getMonth() + 1) + '.' + now.getDate();
    /* 라운드를 끝까지 하지 않고 그만두면 푼 문제 수를 기준으로 집계한다. */
    var answered = round.results.length;
    var total = answered || round.items.length;
    var accuracy = Math.round((round.correct / Math.max(1, total)) * 100);

    lastResult = {
      theme: round.theme,
      themeLabel: TMAP[round.theme].label,
      mode: round.mode,
      sec: round.sec,
      score: round.score,
      correct: round.correct,
      total: total,
      maxCombo: round.maxCombo,
      misses: round.misses.slice(0, 6),
      date: date,
      accuracy: isNaN(accuracy) ? 0 : accuracy
    };

    var isBest = false;
    if (round.score > state.best.score) { state.best.score = round.score; isBest = true; }
    if (round.maxCombo > state.best.combo) { state.best.combo = round.maxCombo; isBest = true; }
    if (isBest) state.best.date = date;
    save();

    round = null;
    renderResult();
  }

  function renderResult() {
    var r = lastResult;
    if (!r) { renderSetup(); return; }
    setup.hidden = true; play.hidden = true; result.hidden = false;

    $('resultTheme').textContent = r.themeLabel + ' · ' + r.sec + '초 · ' + (r.mode === 'group' ? '모임 모드' : '혼자 모드');
    $('resScore').textContent = r.score;
    $('resCombo').textContent = '최고 콤보 ' + r.maxCombo + ' · 최고 기록 ' + state.best.score + '점';

    var grid = $('resultGrid');
    grid.innerHTML = '';
    function cell(label, value) {
      var d = document.createElement('div'); d.className = 'cell';
      var s = document.createElement('span'); s.textContent = label;
      var b = document.createElement('b'); b.textContent = value;
      d.appendChild(s); d.appendChild(b); grid.appendChild(d);
    }
    cell('정답', r.correct + ' / ' + r.total);
    cell('정답률', r.accuracy + '%');
    cell('최고 콤보', r.maxCombo);
    cell('기록', state.best.score + '점');

    var box = $('nextThemes');
    box.innerHTML = '';
    THEMES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = t.emoji + ' ' + t.label + (t.id === r.theme ? ' (다시)' : ' 이어하기');
      b.addEventListener('click', function () { startRound(t.id, r.mode, r.sec); });
      box.appendChild(b);
    });
    result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* ── 공유 ─────────────────────────────── */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div'); toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  function summary(r) {
    var lines = [];
    lines.push('🔤 초성 퀴즈 · ' + r.themeLabel + ' — ' + r.score + '점');
    lines.push('정답 ' + r.correct + '/' + r.total + ' · 최고 콤보 ' + r.maxCombo);
    lines.push('앱팩 무한 콤보 초성 퀴즈 ' + location.origin + '/');
    return lines.join('\n');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function wrapLines(g, text, maxW, maxLines) {
    var lines = [], line = '';
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (g.measureText(test).width > maxW && line) {
        lines.push(line); line = text[i];
        if (lines.length === maxLines) break;
      } else { line = test; }
    }
    if (lines.length < maxLines && line) lines.push(line);
    return lines;
  }

  function makeCard(r) {
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    var body = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Gothic A1",sans-serif';
    var accent = theme().accent;
    var accentSoft = theme().accentSoft;

    var bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(1, accentSoft);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = accent; g.fillRect(0, 0, W, 24);

    g.textAlign = 'left';
    g.fillStyle = '#7C6A52';
    g.font = '800 30px ' + body;
    g.fillText('앱팩 스낵 · 무한 콤보 초성 퀴즈', 80, 116);

    g.fillStyle = accent;
    g.font = '800 34px ' + body;
    g.fillText(r.themeLabel, 80, 190);

    /* 점수 */
    g.fillStyle = '#211A10';
    g.font = '800 250px ' + body;
    var scoreText = String(r.score);
    g.fillText(scoreText, 74, 540);
    var scoreW = g.measureText(scoreText).width;
    g.fillStyle = '#7C6A52';
    g.font = '800 46px ' + body;
    g.fillText('점', 74 + scoreW + 16, 540);

    g.fillStyle = accent;
    g.font = '800 40px ' + body;
    g.fillText('최고 콤보 ' + r.maxCombo, 84, 620);

    g.strokeStyle = '#EDE0CC'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(80, 680); g.lineTo(W - 80, 680); g.stroke();

    var y = 760;
    function stat(label, value) {
      g.fillStyle = '#7C6A52';
      g.font = '800 28px ' + body;
      g.fillText(label, 84, y);
      g.fillStyle = '#211A10';
      g.font = '800 44px ' + body;
      g.fillText(value, 300, y + 2);
      y += 78;
    }
    stat('정답', r.correct + ' / ' + r.total);
    stat('정답률', r.accuracy + '%');
    stat('최고 기록', state.best.score + '점');

    if (r.misses.length) {
      y += 6;
      g.fillStyle = '#7C6A52';
      g.font = '800 26px ' + body;
      g.fillText('놓친 문제', 84, y);
      y += 42;
      g.fillStyle = '#6B5A45';
      g.font = '600 28px ' + body;
      wrapLines(g, r.misses.join(' · '), W - 168, 2).forEach(function (ln) { g.fillText(ln, 84, y); y += 38; });
    }

    g.fillStyle = '#211A10';
    g.fillRect(0, H - 150, W, 150);
    g.fillStyle = '#FFFFFF';
    g.font = '800 30px ' + body;
    g.fillText('snack-choseong-quiz.pages.dev', 80, H - 82);
    g.textAlign = 'right';
    g.fillStyle = accent;
    g.font = '700 28px ' + body;
    g.fillText(r.date, W - 80, H - 82);
    g.textAlign = 'left';

    return cv;
  }

  function canvasBlob(cv) {
    return new Promise(function (resolve) {
      if (cv.toBlob) cv.toBlob(function (b) { resolve(b); }, 'image/png');
      else {
        var url = cv.toDataURL('image/png');
        var bin = atob(url.split(',')[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      }
    });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  function safeName(s) { return String(s).replace(/[\\/:*?"<>|\s]+/g, '-'); }

  function canShareFiles(file) {
    if (!navigator.canShare || !navigator.share) return false;
    try { if (!navigator.canShare({ files: [file] })) return false; } catch (e) { return false; }
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function shareCard() {
    var r = lastResult;
    if (!r) { toast('먼저 라운드를 끝내 주세요'); return; }
    Promise.resolve(canvasBlob(makeCard(r))).then(function (blob) {
      if (!blob) { toast('카드 이미지를 만들지 못했어요'); return; }
      var file = new File([blob], 'choseong-quiz-' + safeName(r.themeLabel) + '.png', { type: 'image/png' });
      var text = summary(r);
      if (canShareFiles(file)) {
        return navigator.share({ files: [file], title: '무한 콤보 초성 퀴즈 결과', text: text }).then(function () {
          toast('공유 창을 열었어요');
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          downloadBlob(blob, file.name);
          return copyText(text).then(function (ok) {
            toast(ok ? '이미지를 저장하고 결과 문구를 복사했어요' : '이미지를 다운로드 폴더에 저장했어요');
          });
        });
      }
      downloadBlob(blob, file.name);
      return copyText(text).then(function (ok) {
        toast(ok ? '이미지를 저장하고 결과 문구를 복사했어요' : '이미지를 다운로드 폴더에 저장했어요');
      });
    }).catch(function () { toast('카드 만들기에 실패했어요'); });
  }

  /* ── 이벤트 ───────────────────────────── */
  themesBox.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-theme]');
    if (!b) return;
    state.theme = b.dataset.theme;
    applyAccent(); renderThemes(); save();
  });
  modesBox.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-mode]');
    if (!b) return;
    state.mode = b.dataset.mode; paintModes(); save();
  });
  timesBox.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-sec]');
    if (!b) return;
    state.sec = +b.dataset.sec; paintTimes(); save();
  });
  $('startBtn').addEventListener('click', function () { startRound(state.theme, state.mode, state.sec); });

  answerForm.addEventListener('submit', function (e) { e.preventDefault(); submitAnswer(); });
  answerInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.isComposing) e.preventDefault();
  });

  hintMeaning.addEventListener('click', function () {
    if (!round) return;
    var on = hintText.hidden;
    hintText.hidden = !on;
    hintText.textContent = on ? '뜻: ' + currentQ().h : '';
    hintMeaning.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  hintFirst.addEventListener('click', function () {
    if (!round) return;
    var q = currentQ();
    var on = hintFirst.getAttribute('aria-pressed') !== 'true';
    hintFirst.setAttribute('aria-pressed', on ? 'true' : 'false');
    jamoMeta.textContent = on ? (q.n + '글자 · 첫 글자 ' + q.f) : (q.n + '글자');
  });

  $('okBtn').addEventListener('click', function () { resolveAnswer(true, 'manual'); });
  $('passBtn').addEventListener('click', function () { resolveAnswer(false, 'manual'); });
  nextBtn.addEventListener('click', nextQuestion);

  $('quitBtn').addEventListener('click', function () {
    if (round && round.results.length) { finishRound(); return; }
    stopTimer(); round = null; state.running = false; renderSetup(); toast('라운드를 그만뒀어요');
  });

  $('shareCard').addEventListener('click', shareCard);
  $('copyResult').addEventListener('click', function () {
    if (!lastResult) { toast('먼저 라운드를 끝내 주세요'); return; }
    copyText(summary(lastResult)).then(function (ok) { toast(ok ? '결과 문구를 복사했어요' : '복사에 실패했어요'); });
  });
  $('againBtn').addEventListener('click', function () {
    if (!lastResult) { renderSetup(); return; }
    startRound(lastResult.theme, lastResult.mode, lastResult.sec);
  });

  document.addEventListener('keydown', function (e) {
    if (play.hidden) return;
    if (e.key !== 'Enter' || e.isComposing) return;
    if (!feedback.hidden) { e.preventDefault(); nextQuestion(); }
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && timer.running) tick();
  });

  /* ── 시작 ─────────────────────────────── */
  load();
  applyAccent();
  renderThemes(); paintModes(); paintTimes();
  renderSetup();
})();

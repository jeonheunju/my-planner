/* =========================================================
   파스텔 플래너 — app
   광고 없는 타임블록 · 집중 플래너 (localStorage 저장)
   ========================================================= */
(function () {
  'use strict';

  /* ---------- 상수 ---------- */
  var KEY = 'pastelPlanner.v1';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var COLORS = ['pink', 'mint', 'butter', 'lavender', 'peach'];
  var STICKERS = ['rabbit', 'star', 'heart', 'coffee', 'book', 'flame', 'sparkle', 'flower'];
  var NOTE_COLORS = ['n-pink', 'n-mint', 'n-butter', 'n-lavender', 'n-peach', 'n-white'];
  var THEMES = [
    { id: 'strawberry', name: '딸기우유', dots: ['#FFD6E0', '#FFF0B8', '#FFFFFF'] },
    { id: 'mintchoco', name: '민트초코', dots: ['#D4F4E7', '#C9B8A8', '#FFFFFF'] },
    { id: 'buttercream', name: '버터크림', dots: ['#FFF0B8', '#FFE4D6', '#FFFFFF'] }
  ];
  var STICKER_STYLES = [
    { id: 'pastel', name: '파스텔' },
    { id: 'soft', name: '말랑말랑' },
    { id: 'mono', name: '모노' }
  ];
  var TL = { start: 7, end: 24, hourH: 64, pad: 14 };
  var RING_C = 2 * Math.PI * 112;

  /* ---------- 작은 도우미 ---------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) {
    var p = String(s).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function todayStr() { return ymd(new Date()); }
  function addDays(dateStr, n) {
    var d = parseYmd(dateStr);
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function dayDiff(a, b) {
    return Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
  }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function minutesOf(hhmm) {
    if (!hhmm || typeof hhmm !== 'string') return NaN;
    var p = hhmm.split(':');
    if (p.length < 2) return NaN;
    var h = Number(p[0]), m = Number(p[1]);
    if (!isFinite(h) || !isFinite(m)) return NaN;
    return Math.max(0, Math.min(24 * 60, h * 60 + m));
  }
  function hhmm(mins) {
    mins = Math.max(0, Math.min(24 * 60, Math.round(mins)));
    return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60);
  }
  function durText(mins) {
    if (!isFinite(mins) || mins <= 0) return '0분';
    var h = Math.floor(mins / 60), m = Math.round(mins % 60);
    if (h <= 0) return m + '분';
    return m ? h + '시간 ' + m + '분' : h + '시간';
  }
  function fmtDate(dateStr) {
    var d = parseYmd(dateStr);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')';
  }
  function icon(id, cls) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', cls || 'sticker');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + id);
    use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  /* ---------- 상태 ---------- */
  function blankState() {
    return {
      version: 1,
      theme: 'buttercream',
      sticker: 'pastel',
      seeded: true,
      events: [],
      top3: {},
      scratch: {},
      dumps: [],
      notes: [],
      focus: { preset: 25, total: 1500, remaining: 1500, running: false, endsAt: 0, log: {} }
    };
  }

  function mkEvent(date, title, start, end, color, sticker) {
    return { id: uid(), date: date, title: title, start: start, end: end, color: color, sticker: sticker, done: false };
  }

  function sampleState() {
    var t = todayStr();
    var s = blankState();
    s.seeded = false;
    s.events = [
      mkEvent(t, '아침 스트레칭 · 물 한 잔', '08:00', '08:30', 'mint', 'flower'),
      mkEvent(t, '오전 집중 블록 · 책상 정리', '10:00', '11:30', 'pink', 'book'),
      mkEvent(t, '영어 단어 10개 복습', '14:00', '15:00', 'butter', 'star'),
      mkEvent(t, '저녁 산책 20분', '19:30', '19:50', 'lavender', 'heart')
    ];
    s.top3[t] = [
      { id: uid(), text: '영어 단어 10개 복습', done: false },
      { id: uid(), text: '책상 위 정리하기', done: false },
      { id: uid(), text: '저녁 산책 20분', done: false }
    ];
    s.scratch[t] = [
      { id: uid(), text: '주말 장보기 목록 적어 두기', createdAt: Date.now() },
      { id: uid(), text: '읽고 싶은 책 한 권 메모', createdAt: Date.now() }
    ];
    s.dumps = [{ id: uid(), text: '우유랑 바나나 사기', createdAt: Date.now() }];
    s.notes = [
      { id: uid(), text: '이번 주 장보기 메모\n우유 · 바나나 · 계란 · 두부', color: 'n-pink', pinned: true, sticker: 'star', updatedAt: Date.now() },
      { id: uid(), text: '집중이 안 될 때\n타이머 10분만 켜 보기', color: 'n-mint', pinned: false, sticker: 'book', updatedAt: Date.now() - 1000 },
      { id: uid(), text: '읽고 싶은 책 메모\n아주 작은 습관의 힘 · 3장부터', color: 'n-lavender', pinned: false, sticker: 'coffee', updatedAt: Date.now() - 2000 }
    ];
    return s;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return sampleState();
      var parsed = JSON.parse(raw);
      var base = blankState();
      if (!parsed || typeof parsed !== 'object') return sampleState();
      var st = Object.assign(base, parsed);
      st.events = Array.isArray(parsed.events) ? parsed.events : [];
      st.notes = Array.isArray(parsed.notes) ? parsed.notes : [];
      st.dumps = Array.isArray(parsed.dumps) ? parsed.dumps : [];
      st.top3 = parsed.top3 && typeof parsed.top3 === 'object' ? parsed.top3 : {};
      st.scratch = parsed.scratch && typeof parsed.scratch === 'object' ? parsed.scratch : {};
      st.focus = Object.assign(base.focus, parsed.focus || {});
      st.focus.log = (parsed.focus && parsed.focus.log) || {};
      if (THEMES.every(function (t) { return t.id !== st.theme; })) st.theme = 'buttercream';
      if (STICKER_STYLES.every(function (t) { return t.id !== st.sticker; })) st.sticker = 'pastel';
      return st;
    } catch (e) {
      return sampleState();
    }
  }

  var state = load();
  var selectedDate = todayStr();
  var tlDate = todayStr();
  var viewYM = (function () {
    var d = parseYmd(selectedDate);
    return { y: d.getFullYear(), m: d.getMonth() };
  })();
  var noteQuery = '';
  var pendingConfirm = null;
  var audioCtx = null;

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      toast('저장 공간이 부족해요. 오래된 메모를 정리해 주세요.');
      return false;
    }
  }

  /* ---------- 데이터 조회 ---------- */
  function eventsFor(dateStr) {
    return state.events.filter(function (e) { return e.date === dateStr; })
      .sort(function (a, b) { return (minutesOf(a.start) || 0) - (minutesOf(b.start) || 0); });
  }
  function hasStickerEarly(evs) {
    for (var i = 0; i < evs.length; i++) if (evs[i].sticker) return evs[i].sticker;
    return null;
  }

  /* ---------- 토스트 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 1900);
  }

  /* ---------- 테마 ---------- */
  function applyLook() {
    document.body.setAttribute('data-theme', state.theme);
    document.body.setAttribute('data-sticker', state.sticker);
  }

  /* ---------- 헤더 ---------- */
  function renderHeader() {
    var d = new Date();
    $('#headerSub').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ') · 오늘도 하나씩';
  }

  /* ---------- 달력 ---------- */
  function renderCalendar() {
    var grid = $('#calGrid');
    var y = viewYM.y, m = viewYM.m;
    $('#calTitle').textContent = y + '년 ' + (m + 1) + '월';
    var first = new Date(y, m, 1);
    var startDow = first.getDay();
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7;
    var today = todayStr();

    grid.innerHTML = '';
    for (var i = 0; i < totalCells; i++) {
      var dayNum = i - startDow + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        var ph = el('div', 'cal-day is-empty');
        grid.appendChild(ph);
        continue;
      }
      var dateStr = y + '-' + pad(m + 1) + '-' + pad(dayNum);
      var dow = new Date(y, m, dayNum).getDay();
      var btn = el('button', 'cal-day');
      btn.type = 'button';
      btn.dataset.date = dateStr;
      if (dateStr === today) btn.classList.add('is-today');
      if (dateStr === selectedDate) btn.classList.add('is-selected');
      btn.setAttribute('aria-label', (m + 1) + '월 ' + dayNum + '일 ' + DOW[dow] + '요일');

      var num = el('span', 'cal-num', dayNum);
      if (dow === 0) num.classList.add('is-sun');
      if (dow === 6) num.classList.add('is-sat');
      btn.appendChild(num);

      var evs = eventsFor(dateStr);
      var sticky = hasStickerEarly(evs);
      if (sticky) {
        var st = icon('s-' + sticky, 'sticker cal-sticker');
        btn.appendChild(st);
      }
      var bars = el('span', 'cal-bars');
      evs.slice(0, 3).forEach(function (e) {
        var b = el('i', 'cal-bar c-' + (COLORS.indexOf(e.color) >= 0 ? e.color : 'pink'));
        if (e.done) b.classList.add('is-done');
        bars.appendChild(b);
      });
      btn.appendChild(bars);
      grid.appendChild(btn);
    }

    var sel = parseYmd(selectedDate);
    var label = (sel.getMonth() + 1) + '월 ' + sel.getDate() + '일 일정 추가';
    $('#calAddLabel').textContent = selectedDate === today ? '오늘 일정 추가' : label;
  }

  function moveMonth(delta) {
    var d = new Date(viewYM.y, viewYM.m + delta, 1);
    viewYM = { y: d.getFullYear(), m: d.getMonth() };
    renderCalendar();
  }

  /* ---------- 핵심 3가지 & 자유 메모장 ---------- */
  function top3Of(dateStr) {
    if (!Array.isArray(state.top3[dateStr])) state.top3[dateStr] = [];
    return state.top3[dateStr];
  }
  function scratchOf(dateStr) {
    if (!Array.isArray(state.scratch[dateStr])) state.scratch[dateStr] = [];
    return state.scratch[dateStr];
  }

  function renderDayPanels() {
    var isToday = selectedDate === todayStr();
    $('#top3Title').textContent = isToday ? '오늘의 핵심 3가지' : fmtDate(selectedDate) + ' 핵심';
    var list = top3Of(selectedDate);
    var done = list.filter(function (x) { return x.done; }).length;
    $('#top3Count').textContent = done + '/' + list.length;
    var ul = $('#top3List');
    ul.innerHTML = '';
    if (!list.length) {
      var empty = el('li', 'empty-line');
      empty.innerHTML = '오늘 꼭 끝낼 <b>1~3가지</b>만 적어 보세요.';
      ul.appendChild(empty);
    }
    list.forEach(function (item) {
      var li = el('li', 'top3-item' + (item.done ? ' is-done' : ''));
      var chk = el('button', 'top3-check');
      chk.type = 'button';
      chk.dataset.id = item.id;
      chk.dataset.act = 'toggle-top3';
      chk.setAttribute('aria-label', item.done ? '완료 취소' : '완료');
      chk.appendChild(icon('i-check', ''));

      var txt = el('button', 'top3-text', item.text);
      txt.type = 'button';
      txt.dataset.id = item.id;
      txt.dataset.act = 'edit-top3';

      var del = el('button', 'top3-del');
      del.type = 'button';
      del.dataset.id = item.id;
      del.dataset.act = 'del-top3';
      del.setAttribute('aria-label', '삭제');
      del.appendChild(icon('i-x', ''));

      li.appendChild(chk);
      li.appendChild(txt);
      li.appendChild(del);
      ul.appendChild(li);
    });

    var form = $('#top3Form');
    var input = $('#top3Input');
    var full = list.length >= 3;
    form.style.display = full ? 'none' : '';
    if (full) input.value = '';
    input.placeholder = full ? '3개를 모두 채웠어요' : '오늘 꼭 끝낼 한 가지';

    // 자유 메모장
    $('#scratchHint').textContent = isToday ? '생각나는 대로 쓱' : (parseYmd(selectedDate).getMonth() + 1) + '월 ' + parseYmd(selectedDate).getDate() + '일 메모';
    var items = scratchOf(selectedDate);
    var sl = $('#scratchList');
    sl.innerHTML = '';
    if (!items.length) {
      sl.appendChild(el('li', 'empty-line', '잡생각, 아이디어, 할 일 후보를 편하게 적어 두세요.'));
    }
    items.slice().reverse().forEach(function (item) {
      var li = el('li', 'scratch-item');
      li.appendChild(el('div', 'scratch-text', item.text));
      var acts = el('div', 'scratch-acts');

      var b1 = el('button', 'chip-mini');
      b1.type = 'button'; b1.dataset.id = item.id; b1.dataset.act = 'scratch-to-top3';
      b1.appendChild(icon('i-check', ''));
      b1.appendChild(document.createTextNode('할 일로'));
      var b2 = el('button', 'chip-mini');
      b2.type = 'button'; b2.dataset.id = item.id; b2.dataset.act = 'scratch-to-event';
      b2.appendChild(icon('i-arrow', ''));
      b2.appendChild(document.createTextNode('일정으로'));
      var b3 = el('button', 'chip-mini del');
      b3.type = 'button'; b3.dataset.id = item.id; b3.dataset.act = 'del-scratch';
      b3.setAttribute('aria-label', '삭제');
      b3.appendChild(icon('i-x', ''));

      acts.appendChild(b1);
      acts.appendChild(b2);
      acts.appendChild(b3);
      li.appendChild(acts);
      sl.appendChild(li);
    });
  }

  /* ---------- 타임라인 ---------- */
  function renderTimeline() {
    var d = parseYmd(tlDate);
    $('#tlDateLabel').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')';
    var diff = dayDiff(todayStr(), tlDate);
    $('#tlDateSub').textContent = diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === -1 ? '어제' : diff > 0 ? diff + '일 뒤' : (-diff) + '일 전';

    var evs = eventsFor(tlDate);
    var sum = $('#tlSummary');
    sum.innerHTML = '';
    if (evs.length) {
      var doneN = evs.filter(function (e) { return e.done; }).length;
      var totalMin = evs.reduce(function (s, e) {
        return s + Math.max(0, (minutesOf(e.end) || 0) - (minutesOf(e.start) || 0));
      }, 0);
      sum.appendChild(el('span', 'sum-chip', evs.length + '개 블록'));
      sum.appendChild(el('span', 'sum-chip', doneN + '개 완료'));
      sum.appendChild(el('span', 'sum-chip', durText(totalMin) + ' 계획'));
    } else {
      sum.appendChild(el('span', 'sum-chip', '아직 블록이 없어요'));
    }

    var grid = $('#tlGrid');
    grid.innerHTML = '';
    var bodyH = (TL.end - TL.start) * TL.hourH;
    grid.style.height = (bodyH + TL.pad * 2) + 'px';

    for (var h = TL.start; h <= TL.end; h++) {
      var row = el('div', 'tl-hour');
      row.style.top = (TL.pad + (h - TL.start) * TL.hourH) + 'px';
      row.appendChild(el('span', 'tl-time', pad(h) + ':00'));
      grid.appendChild(row);
      if (h < TL.end) {
        var half = el('div', 'tl-hour is-half');
        half.style.top = (TL.pad + (h - TL.start) * TL.hourH + TL.hourH / 2) + 'px';
        grid.appendChild(half);
      }
    }

    var blocks = el('div', 'tl-blocks');
    blocks.style.top = TL.pad + 'px';
    blocks.style.height = bodyH + 'px';
    grid.appendChild(blocks);

    if (!evs.length) {
      var hint = el('div', 'tl-empty');
      hint.appendChild(icon('s-sparkle', 'sticker'));
      hint.appendChild(document.createTextNode('이 날은 아직 비어 있어요.'));
      hint.style.position = 'absolute';
      hint.style.inset = '22px 0 auto 0';
      blocks.appendChild(hint);
    }

    var items = evs.map(function (e) {
      var s = minutesOf(e.start);
      var t = minutesOf(e.end);
      if (!isFinite(s)) s = 9 * 60;
      if (!isFinite(t) || t <= s) t = s + 60;
      s = Math.max(TL.start * 60, Math.min(s, TL.end * 60));
      t = Math.max(TL.start * 60, Math.min(t, TL.end * 60));
      if (t <= s) t = Math.min(s + 20, TL.end * 60);
      return { ev: e, s: s, t: t };
    }).filter(function (x) { return x.t > x.s; })
      .sort(function (a, b) { return a.s - b.s || b.t - a.t; });

    // 겹치는 블록 나란히 배치
    var groups = [], cur = [], curEnd = -1;
    items.forEach(function (it) {
      if (cur.length && it.s >= curEnd) { groups.push(cur); cur = []; curEnd = -1; }
      cur.push(it);
      curEnd = Math.max(curEnd, it.t);
    });
    if (cur.length) groups.push(cur);
    groups.forEach(function (g) {
      var lanes = [];
      g.forEach(function (it) {
        var idx = -1;
        for (var i = 0; i < lanes.length; i++) if (lanes[i] <= it.s) { idx = i; break; }
        if (idx === -1) { idx = lanes.length; lanes.push(it.t); } else { lanes[idx] = it.t; }
        it.lane = idx;
      });
      g.forEach(function (it) { it.lanes = lanes.length; });
    });

    items.forEach(function (it) {
      var ev = it.ev;
      var top = (it.s - TL.start * 60) / 60 * TL.hourH;
      var height = Math.max((it.t - it.s) / 60 * TL.hourH, 26);
      var b = el('button', 'tl-block c-' + (COLORS.indexOf(ev.color) >= 0 ? ev.color : 'pink') + (ev.done ? ' is-done' : ''));
      b.type = 'button';
      b.dataset.id = ev.id;
      b.dataset.act = 'edit-event';
      b.style.top = top + 'px';
      b.style.height = height + 'px';
      b.style.left = (it.lane / it.lanes * 100) + '%';
      b.style.width = 'calc(' + (100 / it.lanes) + '% - 3px)';

      var head = el('div', 'tl-block-top');
      if (ev.sticker) head.appendChild(icon('s-' + ev.sticker, 'sticker'));
      head.appendChild(el('span', 'tl-title', ev.title));

      var chk = el('button', 'tl-done-btn');
      chk.type = 'button';
      chk.dataset.id = ev.id;
      chk.dataset.act = 'toggle-event';
      chk.setAttribute('aria-label', ev.done ? '완료 취소' : '완료 표시');
      chk.appendChild(icon('i-check', ''));
      head.appendChild(chk);
      b.appendChild(head);

      if (height > 42) {
        b.appendChild(el('span', 'tl-time-txt', ev.start + '~' + ev.end));
      }
      blocks.appendChild(b);
    });

    // 지금 선
    var old = $('.tl-now');
    if (old) old.remove();
    if (tlDate === todayStr()) {
      var now = new Date();
      var mins = now.getHours() * 60 + now.getMinutes();
      if (mins >= TL.start * 60 && mins <= TL.end * 60) {
        var line = el('div', 'tl-now');
        line.style.top = (TL.pad + (mins - TL.start * 60) / 60 * TL.hourH) + 'px';
        line.appendChild(el('span', '', '지금'));
        grid.appendChild(line);
      }
    }
  }

  function scrollTimelineToNow() {
    var wrap = $('#tlWrap');
    var views = $('#views');
    if (!wrap || !views) return;
    if (!$('#view-timeline').classList.contains('is-active')) return;
    var r = wrap.getBoundingClientRect();
    var vr = views.getBoundingClientRect();
    var base = views.scrollTop + (r.top - vr.top);
    var hour = TL.start + 1;
    if (tlDate === todayStr()) {
      var now = new Date();
      hour = now.getHours() + now.getMinutes() / 60;
    }
    var offset = Math.max(0, (hour - TL.start) * TL.hourH - views.clientHeight * 0.38);
    views.scrollTop = Math.max(0, Math.min(base + offset, views.scrollHeight - views.clientHeight));
  }

  /* ---------- 집중 타이머 ---------- */
  var timer = { total: 1500, remaining: 1500, running: false, endsAt: 0, id: null };

  function timerFromState() {
    var f = state.focus || {};
    timer.total = f.total && f.total > 0 ? f.total : (f.preset || 25) * 60;
    timer.remaining = typeof f.remaining === 'number' ? f.remaining : timer.total;
    timer.running = !!f.running;
    timer.endsAt = f.endsAt || 0;
    if (timer.running) {
      var left = Math.round((timer.endsAt - Date.now()) / 1000);
      if (left <= 0) { timer.running = false; timer.remaining = 0; }
      else timer.remaining = Math.min(left, timer.total);
    }
  }

  function persistTimer() {
    state.focus = state.focus || {};
    state.focus.total = timer.total;
    state.focus.remaining = timer.remaining;
    state.focus.running = timer.running;
    state.focus.endsAt = timer.endsAt;
    state.focus.preset = Math.round(timer.total / 60);
    save();
  }

  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + ':' + pad(m) + ':' + pad(s);
    return pad(m) + ':' + pad(s);
  }

  function renderTimer() {
    var t = fmtClock(timer.remaining);
    $('#timerTime').textContent = t;
    var ratio = timer.total > 0 ? Math.min(1, Math.max(0, timer.remaining / timer.total)) : 0;
    $('#ringFg').style.strokeDasharray = RING_C.toFixed(2);
    $('#ringFg').style.strokeDashoffset = (RING_C * (1 - ratio)).toFixed(2);

    var label = '준비됐어요';
    if (timer.running) label = '집중 중…';
    else if (timer.remaining === 0) label = '완료!';
    else if (timer.remaining < timer.total) label = '일시정지했어요';
    $('#timerLabel').textContent = label;
    $('#timerStart').textContent = timer.running ? '일시정지' : (timer.remaining === 0 ? '다시 시작' : (timer.remaining < timer.total ? '이어서' : '시작'));
    $('#ringSticker').hidden = !timer.running;

    $$('#presetRow .chip').forEach(function (c) {
      var min = Number(c.dataset.min);
      c.classList.toggle('is-on', !!min && min * 60 === timer.total);
    });
  }

  function renderFocusStat() {
    var rec = (state.focus && state.focus.log && state.focus.log[todayStr()]) || null;
    var n = rec ? (rec.n || 0) : 0;
    var mins = rec ? Math.round(rec.min || 0) : 0;
    $('#focusStat').textContent = n ? '오늘 ' + n + '번 집중 · ' + durText(mins) : '오늘은 아직 집중 기록이 없어요';
  }

  function startTicker() {
    stopTicker();
    timer.id = setInterval(tick, 300);
    tick();
  }
  function stopTicker() {
    if (timer.id) { clearInterval(timer.id); timer.id = null; }
  }
  function tick() {
    if (!timer.running) { stopTicker(); return; }
    var left = Math.round((timer.endsAt - Date.now()) / 1000);
    if (left <= 0) {
      timer.remaining = 0;
      finishSession();
      return;
    }
    timer.remaining = Math.min(left, timer.total);
    renderTimer();
  }

  function startTimer() {
    if (timer.running) { pauseTimer(); return; }
    if (timer.remaining <= 0) timer.remaining = timer.total;
    ensureAudio();
    timer.running = true;
    timer.endsAt = Date.now() + timer.remaining * 1000;
    persistTimer();
    startTicker();
    renderTimer();
  }
  function pauseTimer() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
    timer.running = false;
    stopTicker();
    persistTimer();
    renderTimer();
  }
  function resetTimer(silent) {
    timer.running = false;
    timer.remaining = timer.total;
    timer.endsAt = 0;
    stopTicker();
    persistTimer();
    renderTimer();
    if (!silent) toast('타이머를 리셋했어요');
  }
  function finishSession() {
    timer.running = false;
    timer.endsAt = 0;
    stopTicker();
    var t = todayStr();
    var log = state.focus.log = state.focus.log || {};
    var rec = log[t] || { n: 0, min: 0 };
    rec.n = (rec.n || 0) + 1;
    rec.min = (rec.min || 0) + timer.total / 60;
    log[t] = rec;
    persistTimer();
    renderTimer();
    renderFocusStat();
    if (navigator.vibrate) { try { navigator.vibrate([60, 50, 60]); } catch (e) {} }
    playChime();
    celebrate();
  }

  /* ---------- 소리 ---------- */
  function ensureAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function playChime() {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var now = ctx.currentTime + 0.02;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        var t0 = now + i * 0.16;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + 1.2);
      });
    } catch (e) {}
  }

  function celebrate() {
    var box = $('#celebrate');
    var conf = $('#confetti');
    conf.innerHTML = '';
    var cols = ['#FFD6E0', '#FFF0B8', '#D4F4E7', '#E9DFFF', '#FFE4D6', '#FFB3C7'];
    for (var i = 0; i < 26; i++) {
      var p = el('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = cols[i % cols.length];
      p.style.animationDuration = (1.4 + Math.random() * 1.1) + 's';
      p.style.animationDelay = (Math.random() * 0.5) + 's';
      conf.appendChild(p);
    }
    var mins = Math.round(timer.total / 60);
    $('#celebrateTitle').textContent = '집중 완료!';
    $('#celebrateText').textContent = mins + '분 동안 해냈어요. 정말 잘했어요!';
    box.hidden = false;
  }

  /* ---------- 딴생각 주차장 ---------- */
  function renderDumps() {
    var ul = $('#dumpList');
    ul.innerHTML = '';
    if (!state.dumps.length) {
      ul.appendChild(el('li', 'empty-line', '집중 중 떠오른 생각은 여기 잠깐 맡겨 두세요.'));
      return;
    }
    state.dumps.slice().reverse().forEach(function (d) {
      var li = el('li', 'dump-item');
      li.appendChild(el('div', 'dump-text', d.text));
      var b1 = el('button', 'chip-mini');
      b1.type = 'button'; b1.dataset.id = d.id; b1.dataset.act = 'dump-to-top3';
      b1.textContent = '할 일';
      var b2 = el('button', 'chip-mini');
      b2.type = 'button'; b2.dataset.id = d.id; b2.dataset.act = 'dump-to-event';
      b2.textContent = '일정';
      var b3 = el('button', 'chip-mini');
      b3.type = 'button'; b3.dataset.id = d.id; b3.dataset.act = 'dump-to-note';
      b3.textContent = '메모';
      var b4 = el('button', 'chip-mini del');
      b4.type = 'button'; b4.dataset.id = d.id; b4.dataset.act = 'del-dump';
      b4.setAttribute('aria-label', '삭제');
      b4.appendChild(icon('i-x', ''));
      li.appendChild(b1); li.appendChild(b2); li.appendChild(b3); li.appendChild(b4);
      ul.appendChild(li);
    });
  }

  function addDump(text) {
    text = (text || '').trim();
    if (!text) return false;
    state.dumps.push({ id: uid(), text: text, createdAt: Date.now() });
    save();
    renderDumps();
    return true;
  }

  /* ---------- 메모 ---------- */
  function renderNotes() {
    var grid = $('#notesGrid');
    grid.innerHTML = '';
    var q = noteQuery.trim().toLowerCase();
    var list = state.notes.slice().sort(function (a, b) {
      return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    if (q) {
      list = list.filter(function (n) { return String(n.text || '').toLowerCase().indexOf(q) >= 0; });
    }
    if (!list.length) {
      var empty = el('div', 'notes-empty');
      empty.appendChild(icon('s-book', 'sticker'));
      empty.appendChild(document.createTextNode(q ? '검색 결과가 없어요.' : '아직 메모가 없어요. 오른쪽 위 + 메모로 시작해 보세요.'));
      grid.appendChild(empty);
      return;
    }
    list.forEach(function (n) {
      var card = el('button', 'note-card ' + (NOTE_COLORS.indexOf(n.color) >= 0 ? n.color : 'n-pink'));
      card.type = 'button';
      card.dataset.id = n.id;
      card.dataset.act = 'open-note';
      card.appendChild(el('span', 'note-body', n.text));
      var d = new Date(n.updatedAt || Date.now());
      card.appendChild(el('span', 'note-meta', (d.getMonth() + 1) + '/' + d.getDate()));
      if (n.sticker) {
        var stk = el('span', 'note-sticker');
        stk.appendChild(icon('s-' + n.sticker, 'sticker'));
        card.appendChild(stk);
      }
      if (n.pinned) {
        var pin = el('span', 'note-pin');
        pin.appendChild(icon('i-pin', ''));
        card.appendChild(pin);
      }
      grid.appendChild(card);
    });
  }

  /* ---------- 꾸미기 ---------- */
  function renderDecor() {
    var tr = $('#themeRow');
    tr.innerHTML = '';
    THEMES.forEach(function (t) {
      var b = el('button', 'theme-card' + (state.theme === t.id ? ' is-on' : ''));
      b.type = 'button';
      b.dataset.theme = t.id;
      var dots = el('div', 'swatch-dots');
      t.dots.forEach(function (c) {
        var i = el('i');
        i.style.background = c;
        dots.appendChild(i);
      });
      b.appendChild(dots);
      b.appendChild(el('span', '', t.name));
      tr.appendChild(b);
    });

    var sr = $('#stickerRow');
    sr.innerHTML = '';
    STICKER_STYLES.forEach(function (s) {
      var b = el('button', 'style-card' + (state.sticker === s.id ? ' is-on' : ''));
      b.type = 'button';
      b.dataset.style = s.id;
      var dots = el('div', 'dots');
      dots.appendChild(icon('s-rabbit', 'sticker'));
      dots.appendChild(icon('s-heart', 'sticker'));
      b.appendChild(dots);
      b.appendChild(el('span', '', s.name));
      sr.appendChild(b);
    });

    var prev = $('#stickerPreview');
    prev.innerHTML = '';
    STICKERS.forEach(function (s) { prev.appendChild(icon('s-' + s, 'sticker')); });
  }

  /* ---------- 탭 ---------- */
  function switchTab(name) {
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + name); });
    $$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.dataset.tab === name); });
    var views = $('#views');
    views.scrollTop = 0;
    if (name === 'timeline') {
      requestAnimationFrame(function () { setTimeout(scrollTimelineToNow, 30); });
    }
    if (name === 'focus') renderTimer();
  }

  /* ---------- 시트 ---------- */
  var sheetLayer = null, sheetBody = null;
  function openSheet(html) {
    sheetBody.innerHTML = html;
    sheetLayer.hidden = false;
    document.body.classList.add('no-scroll');
    requestAnimationFrame(function () { sheetLayer.classList.add('is-open'); });
  }
  function closeSheet() {
    if (!sheetLayer) return;
    sheetLayer.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
    pendingConfirm = null;
    setTimeout(function () {
      if (!sheetLayer.classList.contains('is-open')) {
        sheetLayer.hidden = true;
        sheetBody.innerHTML = '';
      }
    }, 260);
  }

  function confirmSheet(title, message, yesLabel, onYes, danger) {
    pendingConfirm = onYes;
    openSheet(
      '<div class="sheet-title">' + title + '</div>' +
      '<p class="confirm-text">' + message + '</p>' +
      '<div class="sheet-actions">' +
      '<button type="button" class="btn-ghost" data-act="close-sheet">취소</button>' +
      '<button type="button" class="btn-primary' + (danger ? ' danger-btn' : '') + '" data-act="confirm-yes">' + yesLabel + '</button>' +
      '</div>'
    );
  }

  /* ---------- 날짜 시트 ---------- */
  function openDaySheet(dateStr) {
    var isToday = dateStr === todayStr();
    openSheet(
      '<div class="sheet-title">' +
      '<span id="daySheetTitle">' + fmtDate(dateStr) + '</span>' +
      (isToday ? '<span class="head-badge">오늘</span>' : '') +
      '</div>' +
      '<div class="sheet-section">' +
      '<div class="sheet-section-head"><h3>일정 · 타임블록</h3><button type="button" class="add-link" data-act="add-event" data-date="' + dateStr + '">+ 추가</button></div>' +
      '<div class="sheet-list" id="dayEvents"></div>' +
      '</div>' +
      '<div class="sheet-section">' +
      '<div class="sheet-section-head"><h3>핵심 3가지</h3><button type="button" class="add-link" data-act="add-top3" data-date="' + dateStr + '">+ 추가</button></div>' +
      '<div class="sheet-list" id="dayTop3"></div>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button type="button" class="btn-ghost" data-act="go-timeline" data-date="' + dateStr + '">타임라인 보기</button>' +
      '<button type="button" class="btn-primary" data-act="add-event" data-date="' + dateStr + '">일정 추가</button>' +
      '</div>'
    );

    var box = $('#dayEvents');
    var evs = eventsFor(dateStr);
    if (!evs.length) {
      box.appendChild(el('p', 'empty-line', '아직 일정이 없어요. 가볍게 하나 넣어 볼까요?'));
    }
    evs.forEach(function (ev) {
      var row = el('div', 'sheet-row' + (ev.done ? ' is-done' : ''));
      var chk = el('button', 'tl-done-btn');
      chk.type = 'button'; chk.dataset.id = ev.id; chk.dataset.act = 'toggle-event';
      chk.setAttribute('aria-label', ev.done ? '완료 취소' : '완료 표시');
      chk.appendChild(icon('i-check', ''));
      var main = el('button', 'row-main');
      main.type = 'button'; main.dataset.id = ev.id; main.dataset.act = 'edit-event';
      var title = el('span', 'row-title');
      if (ev.sticker) title.appendChild(icon('s-' + ev.sticker, 'sticker'));
      title.appendChild(document.createTextNode(' ' + ev.title));
      main.appendChild(title);
      main.appendChild(el('span', 'row-sub', ev.start + '~' + ev.end + ' · ' + durText((minutesOf(ev.end) || 0) - (minutesOf(ev.start) || 0))));
      var x = el('button', 'row-x');
      x.type = 'button'; x.dataset.id = ev.id; x.dataset.act = 'del-event';
      x.setAttribute('aria-label', '삭제');
      x.appendChild(icon('i-x', ''));
      row.appendChild(chk); row.appendChild(main); row.appendChild(x);
      box.appendChild(row);
    });

    var tb = $('#dayTop3');
    var list = top3Of(dateStr);
    if (!list.length) tb.appendChild(el('p', 'empty-line', '핵심 3가지를 정해 두면 시작이 쉬워져요.'));
    list.forEach(function (item) {
      var row = el('div', 'sheet-row' + (item.done ? ' is-done' : ''));
      var chk = el('button', 'tl-done-btn');
      chk.type = 'button'; chk.dataset.id = item.id; chk.dataset.act = 'toggle-top3';
      chk.setAttribute('aria-label', item.done ? '완료 취소' : '완료');
      chk.appendChild(icon('i-check', ''));
      var main = el('button', 'row-main');
      main.type = 'button'; main.dataset.id = item.id; main.dataset.act = 'edit-top3';
      main.appendChild(el('span', 'row-title', item.text));
      var x = el('button', 'row-x');
      x.type = 'button'; x.dataset.id = item.id; x.dataset.act = 'del-top3';
      x.setAttribute('aria-label', '삭제');
      x.appendChild(icon('i-x', ''));
      row.appendChild(chk); row.appendChild(main); row.appendChild(x);
      tb.appendChild(row);
    });
  }

  /* ---------- 일정 폼 ---------- */
  var formColor = 'pink', formSticker = 'star';

  function openEventSheet(dateStr, ev, prefillTitle, dumpId) {
    var isEdit = !!ev;
    var e = ev || {
      date: dateStr || selectedDate,
      title: prefillTitle || '',
      start: '09:00',
      end: '10:00',
      color: 'pink',
      sticker: 'star',
      done: false
    };
    formColor = e.color || 'pink';
    formSticker = e.sticker || 'star';

    openSheet(
      '<div class="sheet-title">' + (isEdit ? '일정 수정' : '새 일정') + '</div>' +
      '<form class="form" id="eventForm" data-id="' + (isEdit ? e.id : '') + '" data-dump="' + (dumpId || '') + '">' +
      '<label class="field"><span>제목</span><input type="text" name="title" maxlength="60" placeholder="예: 주말 장보기" autocomplete="off" required></label>' +
      '<label class="field"><span>날짜</span><input type="date" name="date" value="' + escapeHtml(e.date) + '"></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>시작</span><input type="time" name="start" value="' + escapeHtml(e.start) + '"></label>' +
      '<label class="field"><span>종료</span><input type="time" name="end" value="' + escapeHtml(e.end) + '"></label>' +
      '</div>' +
      '<div class="field"><span>색상</span><div class="swatch-row" id="colorRow">' +
      COLORS.map(function (c) {
        return '<button type="button" class="swatch c-' + c + (c === formColor ? ' is-on' : '') + '" data-color="' + c + '" aria-label="' + c + ' 색"></button>';
      }).join('') +
      '</div></div>' +
      '<div class="field"><span>스티커</span><div class="sticker-row" id="stickerRow2">' +
      STICKERS.map(function (s) {
        return '<button type="button" class="sticker-pick' + (s === formSticker ? ' is-on' : '') + '" data-sticker="' + s + '" aria-label="' + s + ' 스티커"><svg class="sticker"><use href="#s-' + s + '"></use></svg></button>';
      }).join('') +
      '</div></div>' +
      '<div class="field"><span>완료</span><div class="sticker-row"><button type="button" class="chip' + (e.done ? ' is-on' : '') + '" id="doneChip">' + (e.done ? '완료했어요' : '아직 안 했어요') + '</button></div></div>' +
      '<div class="sheet-actions">' +
      (isEdit ? '<button type="button" class="btn-danger-ghost" data-act="delete-event" data-id="' + e.id + '">삭제</button>' : '') +
      '<button type="submit" class="btn-primary">저장</button>' +
      '</div>' +
      '</form>'
    );

    var form = $('#eventForm');
    form.elements.title.value = e.title || '';
    form.dataset.done = e.done ? '1' : '';
    setTimeout(function () { if (!isEdit && !e.title) form.elements.title.focus(); }, 300);

    $('#colorRow').addEventListener('click', function (ev2) {
      var b = ev2.target.closest('[data-color]');
      if (!b) return;
      formColor = b.dataset.color;
      $$('#colorRow .swatch').forEach(function (s) { s.classList.toggle('is-on', s === b); });
    });
    $('#stickerRow2').addEventListener('click', function (ev2) {
      var b = ev2.target.closest('[data-sticker]');
      if (!b) return;
      formSticker = b.dataset.sticker;
      $$('#stickerRow2 .sticker-pick').forEach(function (s) { s.classList.toggle('is-on', s === b); });
    });
    $('#doneChip').addEventListener('click', function () {
      var chip = $('#doneChip');
      var on = form.dataset.done !== '1';
      form.dataset.done = on ? '1' : '';
      chip.classList.toggle('is-on', on);
      chip.textContent = on ? '완료했어요' : '아직 안 했어요';
    });
  }

  function saveEventForm(form) {
    var titleEl = form.elements.title;
    var title = titleEl.value.trim();
    if (!title) {
      toast('제목을 적어주세요');
      titleEl.focus();
      return;
    }
    var date = form.elements.date.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = selectedDate;
    var start = form.elements.start.value || '09:00';
    var end = form.elements.end.value || '';
    var s = minutesOf(start);
    var t = minutesOf(end);
    if (!isFinite(s)) s = 9 * 60;
    if (!isFinite(t) || t <= s) t = Math.min(s + 30, 24 * 60);
    start = hhmm(s);
    end = hhmm(t);

    var id = form.dataset.id;
    var done = form.dataset.done === '1';
    if (id) {
      var ev = state.events.find(function (x) { return x.id === id; });
      if (ev) {
        ev.title = title; ev.date = date; ev.start = start; ev.end = end;
        ev.color = formColor; ev.sticker = formSticker; ev.done = done;
      }
    } else {
      state.events.push({
        id: uid(), date: date, title: title, start: start, end: end,
        color: formColor, sticker: formSticker, done: done
      });
    }

    var dumpId = form.dataset.dump;
    if (dumpId) {
      state.dumps = state.dumps.filter(function (d) { return d.id !== dumpId; });
    }

    selectedDate = date;
    tlDate = date;
    var d = parseYmd(date);
    viewYM = { y: d.getFullYear(), m: d.getMonth() };
    save();
    renderCalendar();
    renderDayPanels();
    renderTimeline();
    renderDumps();
    closeSheet();
    toast('일정을 저장했어요');
  }

  function deleteEvent(id) {
    var ev = state.events.find(function (x) { return x.id === id; });
    if (!ev) return;
    confirmSheet('일정 삭제', '"' + escapeHtml(ev.title) + '" 일정을 지울까요?', '지우기', function () {
      state.events = state.events.filter(function (x) { return x.id !== id; });
      save();
      renderCalendar();
      renderDayPanels();
      renderTimeline();
      closeSheet();
      toast('일정을 지웠어요');
    }, true);
  }

  function toggleEvent(id) {
    var ev = state.events.find(function (x) { return x.id === id; });
    if (!ev) return;
    ev.done = !ev.done;
    save();
    renderCalendar();
    renderDayPanels();
    renderTimeline();
    if (!$('#sheetLayer').hidden) openDaySheet(ev.date);
  }

  /* ---------- TOP3 동작 ---------- */
  function addTop3(dateStr, text) {
    text = (text || '').trim();
    if (!text) return false;
    var list = top3Of(dateStr);
    if (list.length >= 3) {
      toast('핵심은 3개까지예요. 하나 지우고 넣어요');
      return false;
    }
    list.push({ id: uid(), text: text, done: false });
    save();
    return true;
  }
  function toggleTop3(id) {
    var found = null;
    Object.keys(state.top3).forEach(function (k) {
      (state.top3[k] || []).forEach(function (t) { if (t.id === id) found = { date: k, item: t }; });
    });
    if (!found) return;
    found.item.done = !found.item.done;
    save();
    renderDayPanels();
    if (!$('#sheetLayer').hidden) openDaySheet(found.date);
  }
  function deleteTop3(id) {
    var changedDate = null;
    Object.keys(state.top3).forEach(function (k) {
      var before = state.top3[k] || [];
      var after = before.filter(function (t) { return t.id !== id; });
      if (after.length !== before.length) { state.top3[k] = after; changedDate = k; }
    });
    if (!changedDate) return;
    save();
    renderDayPanels();
    if (!$('#sheetLayer').hidden) openDaySheet(changedDate);
  }
  function openTop3Edit(id) {
    var found = null;
    Object.keys(state.top3).forEach(function (k) {
      (state.top3[k] || []).forEach(function (t) { if (t.id === id) found = t; });
    });
    if (!found) return;
    openSheet(
      '<div class="sheet-title">핵심 할 일 수정</div>' +
      '<form class="form" id="top3EditForm" data-id="' + id + '">' +
      '<label class="field"><span>할 일</span><input type="text" name="text" maxlength="60" value=""></label>' +
      '<div class="sheet-actions"><button type="submit" class="btn-primary">저장</button></div>' +
      '</form>'
    );
    var f = $('#top3EditForm');
    f.elements.text.value = found.text;
    setTimeout(function () { f.elements.text.focus(); }, 250);
  }
  function openTop3Add(dateStr) {
    openSheet(
      '<div class="sheet-title">' + fmtDate(dateStr) + ' 핵심 할 일</div>' +
      '<form class="form" id="top3AddForm" data-date="' + dateStr + '">' +
      '<label class="field"><span>오늘 꼭 끝낼 한 가지</span><input type="text" name="text" maxlength="60" placeholder="예: 영어 단어 10개 복습" autocomplete="off" required></label>' +
      '<div class="sheet-actions"><button type="submit" class="btn-primary">추가</button></div>' +
      '</form>'
    );
    setTimeout(function () { var i = $('#top3AddForm [name=text]'); if (i) i.focus(); }, 250);
  }

  /* ---------- 메모 동작 ---------- */
  var noteColor = 'n-pink', notePinned = false, noteSticker = '';
  function openNoteSheet(id, prefill) {
    var note = id ? state.notes.find(function (n) { return n.id === id; }) : null;
    noteColor = note ? note.color : 'n-pink';
    notePinned = note ? !!note.pinned : false;
    noteSticker = note && note.sticker ? note.sticker : '';
    openSheet(
      '<div class="sheet-title">' + (note ? '메모 수정' : '새 메모') + '</div>' +
      '<form class="form" id="noteForm" data-id="' + (note ? note.id : '') + '">' +
      '<label class="field"><span>내용</span><textarea name="text" maxlength="1200" placeholder="자유롭게 적어 두세요"></textarea></label>' +
      '<div class="field"><span>색</span><div class="swatch-row" id="noteColorRow">' +
      NOTE_COLORS.map(function (c) {
        return '<button type="button" class="swatch ' + c + (c === noteColor ? ' is-on' : '') + '" data-color="' + c + '" aria-label="메모 색"></button>';
      }).join('') +
      '</div></div>' +
      '<div class="field"><span>스티커</span><div class="sticker-row" id="noteStickerRow">' +
      '<button type="button" class="sticker-pick' + (noteSticker === '' ? ' is-on' : '') + '" data-sticker="" aria-label="스티커 없음"><span class="no-sticker">없음</span></button>' +
      STICKERS.map(function (st) {
        return '<button type="button" class="sticker-pick' + (st === noteSticker ? ' is-on' : '') + '" data-sticker="' + st + '" aria-label="' + st + ' 스티커"><svg class="sticker"><use href="#s-' + st + '"></use></svg></button>';
      }).join('') +
      '</div></div>' +
      '<div class="field"><span>고정</span><div class="sticker-row"><button type="button" class="chip' + (notePinned ? ' is-on' : '') + '" id="pinChip">위에 고정</button></div></div>' +
      '<div class="sheet-actions">' +
      (note ? '<button type="button" class="btn-danger-ghost" data-act="delete-note" data-id="' + note.id + '">삭제</button>' : '') +
      '<button type="submit" class="btn-primary">저장</button></div>' +
      '</form>'
    );
    var f = $('#noteForm');
    f.elements.text.value = note ? note.text : (prefill || '');
    setTimeout(function () { f.elements.text.focus(); }, 260);

    $('#noteColorRow').addEventListener('click', function (e) {
      var b = e.target.closest('[data-color]');
      if (!b) return;
      noteColor = b.dataset.color;
      $$('#noteColorRow .swatch').forEach(function (s) { s.classList.toggle('is-on', s === b); });
    });
    $('#pinChip').addEventListener('click', function () {
      notePinned = !notePinned;
      this.classList.toggle('is-on', notePinned);
    });
    $('#noteStickerRow').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sticker]');
      if (!b) return;
      noteSticker = b.dataset.sticker || '';
      $$('#noteStickerRow .sticker-pick').forEach(function (s2) { s2.classList.toggle('is-on', s2 === b); });
    });
  }

  function saveNoteForm(form) {
    var text = form.elements.text.value.trim();
    if (!text) { toast('내용을 적어주세요'); form.elements.text.focus(); return; }
    var id = form.dataset.id;
    if (id) {
      var n = state.notes.find(function (x) { return x.id === id; });
      if (n) { n.text = text; n.color = noteColor; n.pinned = notePinned; n.sticker = noteSticker; n.updatedAt = Date.now(); }
    } else {
      state.notes.push({ id: uid(), text: text, color: noteColor, pinned: notePinned, sticker: noteSticker, updatedAt: Date.now() });
    }
    save();
    renderNotes();
    closeSheet();
    toast('메모를 저장했어요');
  }

  function deleteNote(id) {
    confirmSheet('메모 삭제', '이 메모를 지울까요?', '지우기', function () {
      state.notes = state.notes.filter(function (n) { return n.id !== id; });
      save();
      renderNotes();
      closeSheet();
      toast('메모를 지웠어요');
    }, true);
  }

  /* ---------- 자유 메모장 ---------- */
  function addScratch(dateStr, text) {
    text = (text || '').trim();
    if (!text) return false;
    scratchOf(dateStr).push({ id: uid(), text: text, createdAt: Date.now() });
    save();
    renderDayPanels();
    return true;
  }
  function deleteScratch(dateStr, id) {
    state.scratch[dateStr] = scratchOf(dateStr).filter(function (s) { return s.id !== id; });
    save();
    renderDayPanels();
  }

  /* ---------- 데이터 백업 ---------- */
  function exportData() {
    var json = JSON.stringify(state, null, 2);
    openSheet(
      '<div class="sheet-title">데이터 내보내기</div>' +
      '<p class="sheet-sub">이 글자를 복사해 두거나 파일로 저장하세요.</p>' +
      '<div class="field"><textarea id="exportArea" readonly></textarea></div>' +
      '<div class="sheet-actions">' +
      '<button type="button" class="btn-ghost" data-act="download-json">파일 저장</button>' +
      '<button type="button" class="btn-primary" data-act="copy-json">복사</button>' +
      '</div>'
    );
    var area = $('#exportArea');
    area.value = json;
    area.style.minHeight = '190px';
  }

  function downloadJson() {
    var json = JSON.stringify(state, null, 2);
    try {
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'pastel-planner-' + todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 500);
      toast('백업 파일을 만들었어요');
    } catch (e) {
      toast('이 브라우저에서는 복사를 이용해 주세요');
    }
  }

  function copyJson() {
    var area = $('#exportArea');
    if (!area) return;
    area.select();
    area.setSelectionRange(0, 999999);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(area.value).then(function () { toast('복사했어요'); }, function () { fallbackCopy(area); });
      } else {
        fallbackCopy(area);
      }
    } catch (e) { fallbackCopy(area); }
  }
  function fallbackCopy(area) {
    try {
      document.execCommand('copy');
      toast('복사했어요');
    } catch (e) { toast('길게 눌러 복사해 주세요'); }
  }

  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        if (!data || typeof data !== 'object' || !Array.isArray(data.events)) throw new Error('bad');
        state = Object.assign(blankState(), data);
        state.focus = Object.assign(blankState().focus, data.focus || {});
        state.focus.log = (data.focus && data.focus.log) || {};
        save();
        timerFromState();
        renderAll();
        if (timer.running) startTicker(); else stopTicker();
        closeSheet();
        toast('불러왔어요');
      } catch (e) {
        toast('파일을 읽을 수 없어요');
      }
    };
    reader.readAsText(file);
  }

  /* ---------- 유틸 ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 전체 렌더 ---------- */
  function renderAll() {
    applyLook();
    renderHeader();
    renderCalendar();
    renderDayPanels();
    renderTimeline();
    renderTimer();
    renderFocusStat();
    renderDumps();
    renderNotes();
    renderDecor();
  }

  /* ---------- 시트 이벤트 ---------- */
  function onSheetClick(e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.dataset.act;
    var id = t.dataset.id;
    var date = t.dataset.date;

    switch (act) {
      case 'close-sheet':
        closeSheet();
        break;
      case 'confirm-yes':
        var fn = pendingConfirm;
        pendingConfirm = null;
        if (typeof fn === 'function') fn();
        break;
      case 'add-event':
        openEventSheet(date || selectedDate);
        break;
      case 'edit-event':
        (function () {
          var ev = state.events.find(function (x) { return x.id === id; });
          if (ev) openEventSheet(ev.date, ev);
        })();
        break;
      case 'toggle-event':
        toggleEvent(id);
        break;
      case 'delete-event':
        deleteEvent(id);
        break;
      case 'add-top3':
        openTop3Add(date || selectedDate);
        break;
      case 'edit-top3':
        openTop3Edit(id);
        break;
      case 'toggle-top3':
        toggleTop3(id);
        break;
      case 'del-top3':
        deleteTop3(id);
        break;
      case 'go-timeline':
        tlDate = date || selectedDate;
        selectedDate = tlDate;
        syncMonthToDate();
        renderCalendar();
        renderDayPanels();
        closeSheet();
        switchTab('timeline');
        renderTimeline();
        requestAnimationFrame(scrollTimelineToNow);
        break;
      case 'open-note':
        openNoteSheet(id);
        break;
      case 'delete-note':
        deleteNote(id);
        break;
      case 'copy-json':
        copyJson();
        break;
      case 'download-json':
        downloadJson();
        break;
      default:
        break;
    }
  }

  function onSheetSubmit(e) {
    var form = e.target;
    if (form.id === 'eventForm') { e.preventDefault(); saveEventForm(form); }
    else if (form.id === 'top3EditForm') {
      e.preventDefault();
      var txt = form.elements.text.value.trim();
      if (!txt) { toast('할 일을 적어주세요'); return; }
      Object.keys(state.top3).forEach(function (k) {
        (state.top3[k] || []).forEach(function (t) { if (t.id === form.dataset.id) t.text = txt; });
      });
      save();
      renderDayPanels();
      closeSheet();
      toast('수정했어요');
    }
    else if (form.id === 'top3AddForm') {
      e.preventDefault();
      var v = form.elements.text.value;
      if (addTop3(form.dataset.date, v)) {
        renderDayPanels();
        closeSheet();
        toast('핵심 할 일에 넣었어요');
      }
    }
    else if (form.id === 'noteForm') { e.preventDefault(); saveNoteForm(form); }
    else if (form.id === 'customTimerForm') {
      e.preventDefault();
      var min = Number(form.elements.minutes.value);
      if (!isFinite(min) || min < 1 || min > 180) { toast('1~180분 사이로 정해 주세요'); return; }
      timer.total = Math.round(min) * 60;
      timer.remaining = timer.total;
      timer.running = false;
      timer.endsAt = 0;
      stopTicker();
      persistTimer();
      renderTimer();
      closeSheet();
      toast(min + '분으로 맞췄어요');
    }
  }

  /* ---------- 초기화 ---------- */
  function init() {
    sheetLayer = $('#sheetLayer');
    sheetBody = $('#sheetBody');

    // 탭
    $('#tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('.tab');
      if (b) switchTab(b.dataset.tab);
    });

    // 헤더 오늘
    $('#btnToday').addEventListener('click', function () {
      selectedDate = todayStr();
      tlDate = todayStr();
      var d = new Date();
      viewYM = { y: d.getFullYear(), m: d.getMonth() };
      renderCalendar();
      renderDayPanels();
      renderTimeline();
      switchTab('calendar');
      $('#views').scrollTop = 0;
    });

    // 달력
    $('#calPrev').addEventListener('click', function () { moveMonth(-1); });
    $('#calNext').addEventListener('click', function () { moveMonth(1); });
    $('#calTitle').addEventListener('click', function () {
      var d = new Date();
      viewYM = { y: d.getFullYear(), m: d.getMonth() };
      renderCalendar();
    });
    $('#calGrid').addEventListener('click', function (e) {
      var b = e.target.closest('.cal-day');
      if (!b || b.classList.contains('is-empty') || !b.dataset.date) return;
      selectedDate = b.dataset.date;
      tlDate = selectedDate;
      renderCalendar();
      renderDayPanels();
      renderTimeline();
      openDaySheet(selectedDate);
    });
    $('#calAddBtn').addEventListener('click', function () {
      openEventSheet(selectedDate);
    });

    // 핵심 3가지
    $('#top3Form').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#top3Input');
      if (addTop3(selectedDate, input.value)) {
        input.value = '';
        renderDayPanels();
      }
    });
    $('#top3List').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'toggle-top3') toggleTop3(b.dataset.id);
      else if (b.dataset.act === 'edit-top3') openTop3Edit(b.dataset.id);
      else if (b.dataset.act === 'del-top3') deleteTop3(b.dataset.id);
    });

    // 자유 메모장
    $('#scratchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#scratchInput');
      if (addScratch(selectedDate, input.value)) input.value = '';
    });
    $('#scratchList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var item = scratchOf(selectedDate).find(function (s) { return s.id === b.dataset.id; });
      if (!item) return;
      if (b.dataset.act === 'scratch-to-top3') {
        if (addTop3(selectedDate, item.text)) {
          deleteScratch(selectedDate, item.id);
          toast('핵심 할 일로 옮겼어요');
        }
      } else if (b.dataset.act === 'scratch-to-event') {
        openEventSheet(selectedDate, null, item.text);
      } else if (b.dataset.act === 'del-scratch') {
        deleteScratch(selectedDate, item.id);
      }
    });

    // 타임라인
    $('#tlPrev').addEventListener('click', function () {
      tlDate = addDays(tlDate, -1);
      selectedDate = tlDate;
      syncMonthToDate();
      renderTimeline();
      renderCalendar();
      renderDayPanels();
    });
    $('#tlNext').addEventListener('click', function () {
      tlDate = addDays(tlDate, 1);
      selectedDate = tlDate;
      syncMonthToDate();
      renderTimeline();
      renderCalendar();
      renderDayPanels();
    });
    $('#tlDateBtn').addEventListener('click', function () {
      openDaySheet(tlDate);
    });
    $('#tlAdd').addEventListener('click', function () { openEventSheet(tlDate); });
    $('#tlGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'toggle-event') toggleEvent(b.dataset.id);
      else if (b.dataset.act === 'edit-event') {
        var ev = state.events.find(function (x) { return x.id === b.dataset.id; });
        if (ev) openEventSheet(ev.date, ev);
      }
    });

    // 집중
    $('#presetRow').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      if (b.id === 'customBtn') {
        openSheet(
          '<div class="sheet-title">집중 시간 직접 설정</div>' +
          '<form class="form" id="customTimerForm">' +
          '<label class="field"><span>몇 분 집중할까요? (1~180)</span><input type="number" name="minutes" min="1" max="180" step="1" value="' + Math.round(timer.total / 60) + '" required></label>' +
          '<div class="sheet-actions"><button type="submit" class="btn-primary">정하기</button></div>' +
          '</form>'
        );
        return;
      }
      var min = Number(b.dataset.min);
      if (!min) return;
      if (timer.running) { timer.running = false; stopTicker(); }
      timer.total = min * 60;
      timer.remaining = timer.total;
      timer.endsAt = 0;
      persistTimer();
      renderTimer();
      toast(min + '분 집중으로 맞췄어요');
    });
    $('#timerStart').addEventListener('click', startTimer);
    $('#timerReset').addEventListener('click', function () { resetTimer(false); });
    $('#celebrateClose').addEventListener('click', function () {
      $('#celebrate').hidden = true;
      $('#confetti').innerHTML = '';
    });

    // 딴생각
    $('#dumpForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#dumpInput');
      if (addDump(input.value)) {
        input.value = '';
        toast('주차했어요. 지금은 하지 않아도 돼요');
      }
    });
    $('#dumpList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var d = state.dumps.find(function (x) { return x.id === b.dataset.id; });
      if (!d) return;
      if (b.dataset.act === 'dump-to-top3') {
        if (addTop3(todayStr(), d.text)) {
          state.dumps = state.dumps.filter(function (x) { return x.id !== d.id; });
          save(); renderDumps(); renderDayPanels();
          toast('오늘 핵심 할 일로 옮겼어요');
        }
      } else if (b.dataset.act === 'dump-to-event') {
        openEventSheet(todayStr(), null, d.text, d.id);
      } else if (b.dataset.act === 'dump-to-note') {
        state.notes.push({ id: uid(), text: d.text, color: 'n-butter', pinned: false, updatedAt: Date.now() });
        state.dumps = state.dumps.filter(function (x) { return x.id !== d.id; });
        save(); renderDumps(); renderNotes();
        toast('메모로 옮겼어요');
      } else if (b.dataset.act === 'del-dump') {
        state.dumps = state.dumps.filter(function (x) { return x.id !== d.id; });
        save(); renderDumps();
      }
    });

    // 메모
    $('#noteAdd').addEventListener('click', function () { openNoteSheet(null); });
    $('#noteSearch').addEventListener('input', function (e) {
      noteQuery = e.target.value;
      renderNotes();
    });
    $('#notesGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act="open-note"]');
      if (b) openNoteSheet(b.dataset.id);
    });

    // 꾸미기
    $('#themeRow').addEventListener('click', function (e) {
      var b = e.target.closest('[data-theme]');
      if (!b) return;
      state.theme = b.dataset.theme;
      save();
      applyLook();
      renderDecor();
      toast(b.textContent + ' 테마로 바꿨어요');
    });
    $('#stickerRow').addEventListener('click', function (e) {
      var b = e.target.closest('[data-style]');
      if (!b) return;
      state.sticker = b.dataset.style;
      save();
      applyLook();
      renderDecor();
    });
    $('#exportBtn').addEventListener('click', exportData);
    $('#importBtn').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) importFile(f);
      e.target.value = '';
    });
    $('#sampleBtn').addEventListener('click', function () {
      confirmSheet('예시 다시 넣기', '지금 내용은 모두 지워지고 오늘 기준 <b>예시 일정·메모</b>로 채워져요. 계속할까요?', '예시로 채우기', function () {
        state = sampleState();
        selectedDate = todayStr();
        tlDate = todayStr();
        var d = new Date();
        viewYM = { y: d.getFullYear(), m: d.getMonth() };
        timerFromState();
        save();
        renderAll();
        closeSheet();
        toast('예시로 다시 채웠어요');
      });
    });
    $('#clearBtn').addEventListener('click', function () {
      confirmSheet('전체 비우기', '일정·메모·할 일·딴생각이 <b>모두 지워져요</b>. 되돌릴 수 없어요.', '모두 지우기', function () {
        state = blankState();
        state.seeded = true;
        selectedDate = todayStr();
        tlDate = todayStr();
        var d = new Date();
        viewYM = { y: d.getFullYear(), m: d.getMonth() };
        timer.total = 1500; timer.remaining = 1500; timer.running = false; timer.endsAt = 0;
        stopTicker();
        save();
        renderAll();
        closeSheet();
        toast('깨끗하게 비웠어요');
      }, true);
    });

    // 시트
    sheetLayer.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { closeSheet(); return; }
      onSheetClick(e);
    });
    sheetBody.addEventListener('submit', onSheetSubmit);
    $('#celebrate').addEventListener('click', function (e) {
      if (e.target.id === 'celebrate') {
        $('#celebrate').hidden = true;
        $('#confetti').innerHTML = '';
      }
    });

    // 지금 선 주기 갱신
    setInterval(function () {
      if (tlDate === todayStr() && $('#view-timeline').classList.contains('is-active')) renderTimeline();
    }, 60000);

    // 상태 복원
    applyLook();
    timerFromState();
    renderAll();
    if (timer.running) startTicker();

    // 서비스 워커
    if ('serviceWorker' in navigator && navigator.serviceWorker && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  function syncMonthToDate() {
    var d = parseYmd(selectedDate);
    viewYM = { y: d.getFullYear(), m: d.getMonth() };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

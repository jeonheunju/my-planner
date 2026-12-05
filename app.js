/* =========================================================
   파스텔 플래너 — app v2
   월간 달력(연속 일정 바) · 타임블록 · 집중 타이머 · 메모장
   모든 데이터는 localStorage 에만 저장됩니다.
   ========================================================= */
(function () {
  'use strict';

  /* ---------- 상수 ---------- */
  var KEY = 'pastelPlanner.v2';
  var LEGACY_KEY = 'pastelPlanner.v1';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var COLORS = ['pink', 'orange', 'yellow', 'green', 'blue', 'purple'];
  var STICKERS = ['rabbit', 'star', 'heart', 'coffee', 'book', 'flame', 'sparkle', 'flower'];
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
  function dayDiff(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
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
  function fmtShort(dateStr) {
    var d = parseYmd(dateStr);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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
      version: 2,
      theme: 'buttercream',
      sticker: 'pastel',
      events: [],
      top3: {},
      notes: [],
      dumps: [],
      focus: { preset: 25, total: 1500, remaining: 1500, running: false, endsAt: 0, log: {} }
    };
  }

  function mkEvent(startDate, endDate, title, color, startTime, endTime, done) {
    return {
      id: uid(),
      title: title,
      startDate: startDate,
      endDate: endDate || startDate,
      startTime: startTime || '',
      endTime: endTime || '',
      color: COLORS.indexOf(color) >= 0 ? color : 'pink',
      done: !!done
    };
  }

  /* 중립 예시 데이터 (개인 정보 없음) */
  function sampleState() {
    var t = todayStr();
    var s = blankState();
    s.events = [
      mkEvent(t, addDays(t, 2), '주간 계획', 'purple'),
      mkEvent(t, t, '집중 루틴', 'blue', '10:00', '11:00'),
      mkEvent(t, t, '운동', 'pink', '19:00', '19:40'),
      mkEvent(addDays(t, 1), addDays(t, 1), '장보기', 'green'),
      mkEvent(addDays(t, 3), addDays(t, 3), '독서', 'yellow', '21:00', '22:00'),
      mkEvent(addDays(t, 5), addDays(t, 7), '주말 정리', 'orange'),
      mkEvent(addDays(t, 9), addDays(t, 9), '회의', 'blue', '14:00', '15:00')
    ];
    s.top3[t] = [
      { id: uid(), text: '집중 루틴 한 번', done: false },
      { id: uid(), text: '운동 30분', done: false }
    ];
    s.notes = [
      {
        id: uid(),
        text: '- [ ] 장보기 목록 정리\n- [x] 물 한 잔\n\n오늘은 집중 루틴부터 시작하기',
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    ];
    s.dumps = [{ id: uid(), text: '주말에 읽을 책 정해 두기', createdAt: Date.now() }];
    return s;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var st = blankState();
    if (raw.theme && THEMES.some(function (t) { return t.id === raw.theme; })) st.theme = raw.theme;
    if (raw.sticker && STICKER_STYLES.some(function (t) { return t.id === raw.sticker; })) st.sticker = raw.sticker;
    st.top3 = raw.top3 && typeof raw.top3 === 'object' ? raw.top3 : {};
    st.dumps = Array.isArray(raw.dumps) ? raw.dumps.filter(function (d) { return d && d.text; }) : [];
    st.focus = Object.assign(st.focus, raw.focus || {});
    st.focus.log = (raw.focus && raw.focus.log) || {};

    var evs = Array.isArray(raw.events) ? raw.events : [];
    st.events = evs.filter(function (e) { return e && (e.title || e.text); }).map(function (e) {
      var sd = e.startDate || e.date || todayStr();
      var ed = e.endDate || sd;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sd)) sd = todayStr();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ed)) ed = sd;
      if (dayDiff(sd, ed) < 0) ed = sd;
      var stime = typeof e.startTime === 'string' ? e.startTime : (typeof e.start === 'string' ? e.start : '');
      var etime = typeof e.endTime === 'string' ? e.endTime : (typeof e.end === 'string' ? e.end : '');
      return {
        id: e.id || uid(),
        title: String(e.title || e.text || '일정').slice(0, 40),
        startDate: sd,
        endDate: ed,
        startTime: /^\d{1,2}:\d{2}$/.test(stime) ? hhmm(minutesOf(stime)) : '',
        endTime: /^\d{1,2}:\d{2}$/.test(etime) ? hhmm(minutesOf(etime)) : '',
        color: COLORS.indexOf(e.color) >= 0 ? e.color : 'pink',
        done: !!e.done
      };
    });

    var notes = Array.isArray(raw.notes) ? raw.notes : [];
    st.notes = notes.filter(function (n) { return n && typeof n.text === 'string'; }).map(function (n) {
      return {
        id: n.id || uid(),
        text: n.text,
        createdAt: n.createdAt || n.updatedAt || Date.now(),
        updatedAt: n.updatedAt || Date.now()
      };
    });

    // v1의 날짜별 자유 메모장(scratch)은 메모 한 장으로 옮겨 준다
    if (raw.scratch && typeof raw.scratch === 'object') {
      var lines = [];
      Object.keys(raw.scratch).forEach(function (k) {
        (Array.isArray(raw.scratch[k]) ? raw.scratch[k] : []).forEach(function (it) {
          if (it && it.text) lines.push(String(it.text));
        });
      });
      if (lines.length) {
        var oldest = st.notes.length
          ? Math.min.apply(null, st.notes.map(function (n) { return n.updatedAt || 0; })) - 1000
          : Date.now();
        st.notes.push({ id: uid(), text: lines.join('\n'), createdAt: oldest, updatedAt: oldest });
      }
    }
    return st;
  }

  function readState() {
    var out = null, legacy = false;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) out = normalizeState(JSON.parse(raw));
    } catch (e) { out = null; }
    if (!out) {
      try {
        var old = localStorage.getItem(LEGACY_KEY);
        if (old) {
          out = normalizeState(JSON.parse(old));
          if (out) legacy = true;
        }
      } catch (e) { out = null; }
    }
    return { state: out || sampleState(), legacy: legacy };
  }

  var boot = readState();
  var state = boot.state;
  var selectedDate = todayStr();
  var tlDate = todayStr();
  var viewYM = (function () {
    var d = parseYmd(selectedDate);
    return { y: d.getFullYear(), m: d.getMonth() };
  })();
  var pendingConfirm = null;
  var audioCtx = null;
  var currentTab = 'calendar';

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
  function findEvent(id) {
    return state.events.find(function (e) { return e.id === id; });
  }
  function eventsOn(dateStr) {
    return state.events.filter(function (e) { return e.startDate <= dateStr && e.endDate >= dateStr; })
      .sort(function (a, b) {
        var at = a.startTime || '', bt = b.startTime || '';
        if (at && !bt) return -1;
        if (!at && bt) return 1;
        if (at !== bt) return at < bt ? -1 : 1;
        return a.title < b.title ? -1 : 1;
      });
  }
  function eventsInRange(a, b) {
    return state.events.filter(function (e) { return e.startDate <= b && e.endDate >= a; });
  }
  function evWhen(e) {
    var span = e.startDate === e.endDate ? fmtShort(e.startDate) : fmtShort(e.startDate) + ' ~ ' + fmtShort(e.endDate);
    var time = e.startTime ? (e.startTime + (e.endTime ? '~' + e.endTime : '')) : '종일';
    return span + ' · ' + time;
  }

  /* ---------- 토스트 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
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

  function renderHeader() {
    var d = new Date();
    $('#headerSub').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ') · 오늘도 하나씩';
  }

  /* =========================================================
     월간 달력
     ========================================================= */
  function monthWeeks(y, m) {
    var first = new Date(y, m, 1);
    var startDow = first.getDay();
    var dim = new Date(y, m + 1, 0).getDate();
    var total = Math.ceil((startDow + dim) / 7) * 7;
    var start = new Date(y, m, 1 - startDow);
    var weeks = [];
    for (var w = 0; w < total / 7; w++) {
      var days = [];
      for (var d = 0; d < 7; d++) {
        var dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        days.push({ date: ymd(dt), num: dt.getDate(), inMonth: dt.getMonth() === m, dow: dt.getDay() });
      }
      weeks.push(days);
    }
    return weeks;
  }

  function renderCalendar() {
    var box = $('#calWeeks');
    if (!box) return;
    var y = viewYM.y, m = viewYM.m;
    $('#calTitle').textContent = y + '년 ' + (m + 1) + '월';
    var today = todayStr();
    var monthStart = y + '-' + pad(m + 1) + '-01';
    var monthEnd = y + '-' + pad(m + 1) + '-' + pad(new Date(y, m + 1, 0).getDate());

    box.innerHTML = '';
    monthWeeks(y, m).forEach(function (days) {
      var row = el('div', 'cal-week');

      var cells = el('div', 'cal-cells');
      days.forEach(function (d) {
        var c = el('button', 'cal-cell');
        c.type = 'button';
        c.dataset.date = d.date;
        c.dataset.act = 'open-day';
        if (!d.inMonth) c.classList.add('is-out');
        if (d.dow === 0) c.classList.add('is-sun');
        if (d.dow === 6) c.classList.add('is-sat');
        if (d.date === today) c.classList.add('is-today');
        if (d.date === selectedDate) c.classList.add('is-sel');
        c.appendChild(el('span', 'cal-dn', String(d.num)));
        c.setAttribute('aria-label', (parseYmd(d.date).getMonth() + 1) + '월 ' + d.num + '일 ' + DOW[d.dow] + '요일');
        cells.appendChild(c);
      });
      row.appendChild(cells);

      var weekStart = days[0].date, weekEnd = days[6].date;
      var list = eventsInRange(weekStart, weekEnd).slice().sort(function (a, b) {
        if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
        var al = dayDiff(a.startDate, a.endDate), bl = dayDiff(b.startDate, b.endDate);
        if (al !== bl) return bl - al;
        return a.title < b.title ? -1 : 1;
      });

      var laneEnd = [];
      var bars = el('div', 'cal-bars');
      list.forEach(function (ev) {
        var s = ev.startDate > weekStart ? ev.startDate : weekStart;
        var e = ev.endDate < weekEnd ? ev.endDate : weekEnd;
        var sCol = 0, eCol = 6;
        for (var i = 0; i < 7; i++) { if (days[i].date === s) sCol = i; }
        for (var j = 0; j < 7; j++) { if (days[j].date === e) eCol = j; }
        var lane = 0;
        while (lane < laneEnd.length && laneEnd[lane] >= sCol) lane++;
        laneEnd[lane] = eCol;

        var b = el('button', 'ev-bar c-' + ev.color);
        b.type = 'button';
        b.dataset.id = ev.id;
        b.dataset.act = 'edit-ev';
        b.style.setProperty('--s', sCol);
        b.style.setProperty('--e', eCol + 1);
        b.style.setProperty('--lane', lane);
        if (ev.startDate < s) b.classList.add('cont-l');
        if (ev.endDate > e) b.classList.add('cont-r');
        if (ev.done) b.classList.add('is-done');
        if (e < monthStart || s > monthEnd) b.classList.add('is-ghost');
        b.appendChild(el('span', 'ev-bar-t', ev.title));
        b.setAttribute('aria-label', ev.title + ' ' + evWhen(ev));
        bars.appendChild(b);
      });

      var lanes = Math.max(laneEnd.length, 1);
      row.style.setProperty('--lanes', lanes);
      row.style.minHeight = (22 + lanes * 24 + 6) + 'px';
      row.appendChild(bars);
      box.appendChild(row);
    });
  }

  function syncMonthToDate() {
    var d = parseYmd(selectedDate);
    viewYM = { y: d.getFullYear(), m: d.getMonth() };
  }

  /* 보고 있는 달 기준 빠른 추가 날짜 */
  function addDateForView() {
    var d = selectedDate ? parseYmd(selectedDate) : null;
    if (d && d.getFullYear() === viewYM.y && d.getMonth() === viewYM.m) return selectedDate;
    return viewYM.y + '-' + pad(viewYM.m + 1) + '-01';
  }

  function moveMonth(delta) {
    var d = new Date(viewYM.y, viewYM.m + delta, 1);
    viewYM = { y: d.getFullYear(), m: d.getMonth() };
    renderCalendar();
  }

  /* =========================================================
     시트
     ========================================================= */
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

  /* =========================================================
     날짜 시트
     ========================================================= */
  function openDaySheet(dateStr) {
    selectedDate = dateStr;
    renderCalendar();
    var isToday = dateStr === todayStr();
    openSheet(
      '<div class="sheet-title"><span>' + fmtDate(dateStr) + '</span>' +
      (isToday ? '<span class="head-badge">오늘</span>' : '') + '</div>' +

      '<div class="sheet-section">' +
      '<div class="sheet-section-head"><h3>일정</h3>' +
      '<button type="button" class="add-link" data-act="add-event" data-date="' + dateStr + '">+ 추가</button></div>' +
      '<div class="sheet-list" id="dayEvents"></div>' +
      '</div>' +

      '<div class="sheet-section">' +
      '<div class="sheet-section-head"><h3>핵심 3가지</h3>' +
      '<button type="button" class="add-link" data-act="add-top3" data-date="' + dateStr + '">+ 추가</button></div>' +
      '<div class="sheet-list" id="dayTop3"></div>' +
      '</div>' +

      '<div class="sheet-actions">' +
      '<button type="button" class="btn-ghost" data-act="go-timeline" data-date="' + dateStr + '">타임블록 보기</button>' +
      '<button type="button" class="btn-primary" data-act="add-event" data-date="' + dateStr + '">일정 추가</button>' +
      '</div>'
    );

    var box = $('#dayEvents');
    var evs = eventsOn(dateStr);
    if (!evs.length) {
      box.appendChild(el('p', 'empty-line', '아직 일정이 없어요. 가볍게 하나 넣어 볼까요?'));
    }
    evs.forEach(function (ev) {
      var row = el('div', 'sheet-row' + (ev.done ? ' is-done' : ''));
      var chk = el('button', 'tl-done-btn c-' + ev.color);
      chk.type = 'button';
      chk.dataset.id = ev.id;
      chk.dataset.act = 'toggle-event';
      chk.setAttribute('aria-label', ev.done ? '완료 취소' : '완료 표시');
      chk.appendChild(icon('i-check', ''));
      var main = el('button', 'row-main');
      main.type = 'button';
      main.dataset.id = ev.id;
      main.dataset.act = 'edit-ev';
      main.appendChild(el('span', 'row-title', ev.title));
      main.appendChild(el('span', 'row-sub', evWhen(ev)));
      var x = el('button', 'row-x');
      x.type = 'button';
      x.dataset.id = ev.id;
      x.dataset.act = 'delete-event';
      x.setAttribute('aria-label', '삭제');
      x.appendChild(icon('i-x', ''));
      row.appendChild(chk);
      row.appendChild(main);
      row.appendChild(x);
      box.appendChild(row);
    });

    var tb = $('#dayTop3');
    var list = top3Of(dateStr);
    if (!list.length) tb.appendChild(el('p', 'empty-line', '핵심 3가지를 정해 두면 시작이 쉬워져요.'));
    list.forEach(function (item) {
      var row = el('div', 'sheet-row' + (item.done ? ' is-done' : ''));
      var chk = el('button', 'tl-done-btn');
      chk.type = 'button';
      chk.dataset.id = item.id;
      chk.dataset.act = 'toggle-top3';
      chk.setAttribute('aria-label', item.done ? '완료 취소' : '완료');
      chk.appendChild(icon('i-check', ''));
      var main = el('button', 'row-main');
      main.type = 'button';
      main.dataset.id = item.id;
      main.dataset.act = 'edit-top3';
      main.appendChild(el('span', 'row-title', item.text));
      var x = el('button', 'row-x');
      x.type = 'button';
      x.dataset.id = item.id;
      x.dataset.act = 'del-top3';
      x.setAttribute('aria-label', '삭제');
      x.appendChild(icon('i-x', ''));
      row.appendChild(chk);
      row.appendChild(main);
      row.appendChild(x);
      tb.appendChild(row);
    });
  }

  /* =========================================================
     일정 폼
     ========================================================= */
  var formColor = 'pink';

  function openEventSheet(dateStr, ev) {
    var isEdit = !!ev;
    var base = dateStr || selectedDate || todayStr();
    var e = ev || {
      id: '', title: '', startDate: base, endDate: base,
      startTime: '', endTime: '', color: 'pink'
    };
    formColor = e.color || 'pink';

    openSheet(
      '<div class="sheet-title">' + (isEdit ? '일정 수정' : '새 일정') + '</div>' +
      '<form class="form" id="eventForm" data-id="' + (isEdit ? e.id : '') + '">' +
      '<label class="field"><span>제목</span>' +
      '<input type="text" name="title" maxlength="40" placeholder="예: 주간 계획" autocomplete="off" required></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>시작일</span><input type="date" name="startDate" value="' + escapeHtml(e.startDate) + '"></label>' +
      '<label class="field"><span>종료일</span><input type="date" name="endDate" value="' + escapeHtml(e.endDate) + '"></label>' +
      '</div>' +
      '<div class="field"><span>시간 (선택)</span>' +
      '<div class="field-row">' +
      '<label class="field"><input type="time" name="startTime" value="' + escapeHtml(e.startTime || '') + '"></label>' +
      '<label class="field"><input type="time" name="endTime" value="' + escapeHtml(e.endTime || '') + '"></label>' +
      '</div>' +
      '<p class="hint">비워두면 하루 종일 일정이에요. 여러 날 일정은 종료일을 늘려 주세요.</p>' +
      '</div>' +
      '<div class="field"><span>색상</span><div class="swatch-row" id="colorRow">' +
      COLORS.map(function (c) {
        return '<button type="button" class="swatch c-' + c + (c === formColor ? ' is-on' : '') + '" data-color="' + c + '" aria-label="' + c + ' 색"></button>';
      }).join('') +
      '</div></div>' +
      '<div class="sheet-actions">' +
      (isEdit ? '<button type="button" class="btn-danger-ghost" data-act="delete-event" data-id="' + e.id + '">삭제</button>' : '') +
      '<button type="submit" class="btn-primary">저장</button>' +
      '</div>' +
      '</form>'
    );

    var form = $('#eventForm');
    form.elements.title.value = e.title || '';
    setTimeout(function () {
      if (!isEdit && !e.title) form.elements.title.focus();
    }, 300);

    $('#colorRow').addEventListener('click', function (ev2) {
      var b = ev2.target.closest('[data-color]');
      if (!b) return;
      formColor = b.dataset.color;
      $$('#colorRow .swatch').forEach(function (s) { s.classList.toggle('is-on', s === b); });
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
    var sd = form.elements.startDate.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sd)) sd = selectedDate;
    var ed = form.elements.endDate.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ed)) ed = sd;
    if (ed < sd) ed = sd;

    var st = form.elements.startTime.value || '';
    var et = form.elements.endTime.value || '';
    if (!st) {
      et = '';
    } else {
      var s = minutesOf(st);
      if (!isFinite(s)) s = 9 * 60;
      var t = minutesOf(et);
      if (!isFinite(t) || t <= s) t = Math.min(s + 60, 24 * 60);
      st = hhmm(s);
      et = hhmm(t);
    }

    var id = form.dataset.id;
    if (id) {
      var ev = findEvent(id);
      if (ev) {
        ev.title = title;
        ev.startDate = sd;
        ev.endDate = ed;
        ev.startTime = st;
        ev.endTime = et;
        ev.color = formColor;
      }
    } else {
      state.events.push(mkEvent(sd, ed, title, formColor, st, et, false));
    }

    selectedDate = sd;
    var d = parseYmd(sd);
    viewYM = { y: d.getFullYear(), m: d.getMonth() };
    save();
    renderCalendar();
    renderTimeline();
    closeSheet();
    toast(id ? '일정을 고쳤어요' : '일정을 저장했어요');
  }

  function deleteEvent(id) {
    var ev = findEvent(id);
    if (!ev) return;
    confirmSheet('일정 삭제', '"' + escapeHtml(ev.title) + '" 일정을 지울까요?', '지우기', function () {
      state.events = state.events.filter(function (x) { return x.id !== id; });
      save();
      renderCalendar();
      renderTimeline();
      closeSheet();
      toast('일정을 지웠어요');
    }, true);
  }

  function toggleEvent(id) {
    var ev = findEvent(id);
    if (!ev) return;
    ev.done = !ev.done;
    save();
    renderCalendar();
    renderTimeline();
    if (!$('#sheetLayer').hidden) openDaySheet(selectedDate);
  }

  /* =========================================================
     핵심 3가지
     ========================================================= */
  function top3Of(dateStr) {
    if (!Array.isArray(state.top3[dateStr])) state.top3[dateStr] = [];
    return state.top3[dateStr];
  }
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
    var found = null, date = null;
    Object.keys(state.top3).forEach(function (k) {
      (state.top3[k] || []).forEach(function (t) { if (t.id === id) { found = t; date = k; } });
    });
    if (!found) return;
    found.done = !found.done;
    save();
    if (!$('#sheetLayer').hidden && date === selectedDate) openDaySheet(date);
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
    if (!$('#sheetLayer').hidden) openDaySheet(changedDate);
  }
  function openTop3Add(dateStr) {
    openSheet(
      '<div class="sheet-title">' + fmtDate(dateStr) + ' 핵심 할 일</div>' +
      '<form class="form" id="top3AddForm" data-date="' + dateStr + '">' +
      '<label class="field"><span>꼭 끝낼 한 가지</span><input type="text" name="text" maxlength="60" placeholder="예: 운동 30분" autocomplete="off" required></label>' +
      '<div class="sheet-actions"><button type="submit" class="btn-primary">추가</button></div>' +
      '</form>'
    );
    setTimeout(function () { var i = $('#top3AddForm [name=text]'); if (i) i.focus(); }, 250);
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

  /* =========================================================
     타임블록
     ========================================================= */
  function renderTimeline() {
    var d = parseYmd(tlDate);
    $('#tlDateLabel').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')';
    var diff = dayDiff(todayStr(), tlDate);
    $('#tlDateSub').textContent = diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === -1 ? '어제' : diff > 0 ? diff + '일 뒤' : (-diff) + '일 전';

    var evs = eventsOn(tlDate);
    var sum = $('#tlSummary');
    sum.innerHTML = '';
    if (evs.length) {
      var doneN = evs.filter(function (e) { return e.done; }).length;
      var totalMin = evs.reduce(function (s, e) {
        return s + Math.max(0, (minutesOf(e.endTime) || 0) - (minutesOf(e.startTime) || 0));
      }, 0);
      sum.appendChild(el('span', 'sum-chip', evs.length + '개 일정'));
      sum.appendChild(el('span', 'sum-chip', doneN + '개 완료'));
      if (totalMin) sum.appendChild(el('span', 'sum-chip', durText(totalMin) + ' 계획'));
    } else {
      sum.appendChild(el('span', 'sum-chip', '아직 일정이 없어요'));
    }

    // 종일 일정 줄
    var allDay = evs.filter(function (e) { return !e.startTime; });
    var adBox = $('#tlAllday');
    adBox.innerHTML = '';
    adBox.hidden = !allDay.length;
    allDay.forEach(function (ev) {
      var b = el('button', 'tl-adot c-' + ev.color + (ev.done ? ' is-done' : ''));
      b.type = 'button';
      b.dataset.id = ev.id;
      b.dataset.act = 'edit-ev';
      b.textContent = ev.title;
      adBox.appendChild(b);
    });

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

    var timed = evs.filter(function (e) { return !!e.startTime; });
    if (!timed.length) {
      var hint = el('div', 'tl-empty');
      hint.appendChild(icon('s-sparkle', 'sticker'));
      hint.appendChild(document.createTextNode('이 날은 시간 일정이 없어요.'));
      hint.style.position = 'absolute';
      hint.style.inset = '22px 0 auto 0';
      blocks.appendChild(hint);
    }

    var items = timed.map(function (e) {
      var s = minutesOf(e.startTime);
      var t = minutesOf(e.endTime);
      if (!isFinite(s)) s = 9 * 60;
      if (!isFinite(t) || t <= s) t = s + 60;
      s = Math.max(TL.start * 60, Math.min(s, TL.end * 60));
      t = Math.max(TL.start * 60, Math.min(t, TL.end * 60));
      if (t <= s) t = Math.min(s + 20, TL.end * 60);
      return { ev: e, s: s, t: t };
    }).filter(function (x) { return x.t > x.s; })
      .sort(function (a, b) { return a.s - b.s || b.t - a.t; });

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
      var b = el('button', 'tl-block c-' + ev.color + (ev.done ? ' is-done' : ''));
      b.type = 'button';
      b.dataset.id = ev.id;
      b.dataset.act = 'edit-ev';
      b.style.top = top + 'px';
      b.style.height = height + 'px';
      b.style.left = (it.lane / it.lanes * 100) + '%';
      b.style.width = 'calc(' + (100 / it.lanes) + '% - 3px)';

      var head = el('div', 'tl-block-top');
      head.appendChild(el('span', 'tl-title', ev.title));
      var chk = el('button', 'tl-done-btn');
      chk.type = 'button';
      chk.dataset.id = ev.id;
      chk.dataset.act = 'toggle-event';
      chk.setAttribute('aria-label', ev.done ? '완료 취소' : '완료 표시');
      chk.appendChild(icon('i-check', ''));
      head.appendChild(chk);
      b.appendChild(head);

      if (height > 42) b.appendChild(el('span', 'tl-time-txt', ev.startTime + '~' + ev.endTime));
      blocks.appendChild(b);
    });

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

  /* =========================================================
     집중 타이머
     ========================================================= */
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

  /* =========================================================
     딴생각 주차장
     ========================================================= */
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

  /* =========================================================
     메모장 (아이폰 메모 스타일)
     ========================================================= */
  var memoPaper = null, memoPane = null, memoListPane = null;
  var memoMode = 'editor';
  var currentNoteId = null;
  var memoSaveTimer = null;
  var lastLine = null, lastOff = 0;
  var CHECK_RE = /^\s*[-*]\s*\[( |x|X)\]\s?([\s\S]*)$/;

  function newNote(text) {
    return { id: uid(), text: text || '', createdAt: Date.now(), updatedAt: Date.now() };
  }
  function notesSorted() {
    return state.notes.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  }
  function findNote(id) {
    return state.notes.find(function (n) { return n.id === id; });
  }
  function ensureCurrentNote() {
    if (!state.notes.length) state.notes.push(newNote(''));
    var n = findNote(currentNoteId);
    if (!n) n = notesSorted()[0];
    currentNoteId = n.id;
    return n;
  }
  function parseMemo(text) {
    var raw = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    return raw.map(function (line) {
      var m = line.match(CHECK_RE);
      if (m) return { check: true, done: m[1].toLowerCase() === 'x', text: m[2] };
      return { check: false, done: false, text: line };
    });
  }
  function lineText(line) {
    return line ? line.textContent.replace(/\u200b/g, '') : '';
  }
  function setLineText(line, text) {
    Array.prototype.slice.call(line.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && n.classList && n.classList.contains('memo-dot')) return;
      line.removeChild(n);
    });
    if (text) line.appendChild(document.createTextNode(text));
    else line.appendChild(document.createElement('br'));
  }
  function buildLine(l) {
    var line = el('div', 'memo-line');
    line.dataset.check = l.check ? '1' : '0';
    line.dataset.done = l.done ? '1' : '0';
    if (l.check) {
      line.classList.add('is-check');
      if (l.done) line.classList.add('is-checked');
      var dot = el('span', 'memo-dot');
      dot.contentEditable = 'false';
      dot.setAttribute('role', 'checkbox');
      dot.setAttribute('aria-checked', l.done ? 'true' : 'false');
      line.appendChild(dot);
    }
    setLineText(line, l.text || '');
    return line;
  }
  function memoLines() { return $$('.memo-line', memoPaper); }
  function memoEntries() {
    var out = [];
    if (!memoPaper) return out;
    Array.prototype.slice.call(memoPaper.childNodes).forEach(function (node) {
      if (node.nodeType === 1 && node.classList && node.classList.contains('memo-line')) {
        out.push({ check: node.dataset.check === '1', done: node.dataset.done === '1', text: lineText(node) });
      } else if (node.nodeType === 1 && node.tagName === 'BR') {
        out.push({ check: false, done: false, text: '' });
      } else if (node.nodeType === 1) {
        out.push({ check: false, done: false, text: node.textContent || '' });
      } else if (node.nodeType === 3) {
        out.push({ check: false, done: false, text: node.nodeValue || '' });
      }
    });
    return out;
  }
  function normalizePaper() {
    if (!memoPaper) return;
    Array.prototype.slice.call(memoPaper.childNodes).forEach(function (node) {
      if (node.nodeType === 1 && node.classList && node.classList.contains('memo-line')) return;
      if (node.nodeType === 3) {
        if (!node.nodeValue) { memoPaper.removeChild(node); return; }
        memoPaper.replaceChild(buildLine({ check: false, text: node.nodeValue }), node);
        return;
      }
      if (node.nodeType === 1) {
        memoPaper.replaceChild(buildLine({ check: false, text: node.textContent || '' }), node);
      }
    });
    if (!memoPaper.querySelector('.memo-line')) memoPaper.appendChild(buildLine({ check: false, text: '' }));
  }
  function updateMemoBlank() {
    if (!memoPaper) return;
    var ents = memoEntries();
    var blank = ents.length <= 1 && !(ents[0] && ents[0].text.trim());
    memoPaper.classList.toggle('is-blank', blank);
  }
  function updateMemoMeta(n) {
    var d = new Date((n && n.updatedAt) || Date.now());
    var count = memoLines().filter(function (l) { return !!lineText(l).trim(); }).length;
    $('#memoMeta').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 · ' + count + '줄 · 자동 저장';
  }
  function renderMemo() {
    var n = ensureCurrentNote();
    memoPaper.innerHTML = '';
    var lines = parseMemo(n.text);
    if (!lines.length) lines = [{ check: false, done: false, text: '' }];
    lines.forEach(function (l) { memoPaper.appendChild(buildLine(l)); });
    updateMemoBlank();
    updateMemoMeta(n);
    lastLine = null;
    lastOff = 0;
  }

  function lineAtCaret() {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var node = sel.anchorNode;
    if (!node) return null;
    var elm = node.nodeType === 1 ? node : node.parentElement;
    if (!elm || !elm.closest) return null;
    var line = elm.closest('.memo-line');
    if (line && memoPaper && memoPaper.contains(line)) return line;
    // 한글 조합 중 브라우저가 만든 다른 블록이면 줄로 바꿔 준다
    if (memoPaper && memoPaper.contains(elm)) {
      var block = elm;
      while (block && block.parentNode !== memoPaper) block = block.parentNode;
      if (block && block !== memoPaper && block.nodeType === 1) {
        var nl = buildLine({ check: false, text: block.textContent || '' });
        memoPaper.replaceChild(nl, block);
        return nl;
      }
    }
    return null;
  }
  function caretOffset(line) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return 0;
    var r = sel.getRangeAt(0);
    if (!line.contains(r.startContainer)) return lineText(line).length;
    var pre = document.createRange();
    pre.selectNodeContents(line);
    try { pre.setEnd(r.startContainer, r.startOffset); } catch (e) { return 0; }
    return pre.toString().length;
  }
  function setCaret(line, offset) {
    if (!line) return;
    try { memoPaper.focus({ preventScroll: true }); } catch (e) { memoPaper.focus(); }
    var range = document.createRange();
    var walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, null);
    var acc = 0, node, placed = false;
    while ((node = walker.nextNode())) {
      var len = node.nodeValue.length;
      if (acc + len >= offset) { range.setStart(node, Math.max(0, offset - acc)); placed = true; break; }
      acc += len;
    }
    if (placed) range.collapse(true);
    else { range.selectNodeContents(line); range.collapse(false); }
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    lastLine = line;
    lastOff = offset;
  }
  function rememberCaret() {
    var line = lineAtCaret();
    if (!line) return;
    lastLine = line;
    lastOff = caretOffset(line);
  }
  function setCheck(line, check, done) {
    var dot = line.querySelector('.memo-dot');
    if (check) {
      line.dataset.check = '1';
      line.dataset.done = done ? '1' : '0';
      line.classList.add('is-check');
      line.classList.toggle('is-checked', !!done);
      if (!dot) {
        dot = el('span', 'memo-dot');
        dot.contentEditable = 'false';
        dot.setAttribute('role', 'checkbox');
        line.insertBefore(dot, line.firstChild);
      }
      dot.setAttribute('aria-checked', done ? 'true' : 'false');
    } else {
      if (dot) dot.remove();
      line.dataset.check = '0';
      line.dataset.done = '0';
      line.classList.remove('is-check', 'is-checked');
    }
  }
  function splitLine() {
    var line = lineAtCaret();
    if (!line) {
      line = memoLines().pop();
      if (!line) {
        line = buildLine({ check: false, text: '' });
        memoPaper.appendChild(line);
      }
      setCaret(line, lineText(line).length);
      line = lineAtCaret() || line;
    }
    var text = lineText(line);
    var off = caretOffset(line);
    var isCheck = line.dataset.check === '1';
    if (isCheck && !text) {
      setCheck(line, false, false);
      setCaret(line, 0);
      updateMemoBlank();
      return;
    }
    var before = text.slice(0, off), after = text.slice(off);
    setLineText(line, before);
    var nl = buildLine({ check: isCheck, done: false, text: after });
    line.parentNode.insertBefore(nl, line.nextSibling);
    setCaret(nl, 0);
    updateMemoBlank();
  }
  function mergeLineBack(line) {
    var prev = line.previousElementSibling;
    if (!prev || !prev.classList || !prev.classList.contains('memo-line')) return false;
    var prevText = lineText(prev);
    setLineText(prev, prevText + lineText(line));
    line.remove();
    setCaret(prev, prevText.length);
    updateMemoBlank();
    return true;
  }
  function toggleCheckAtCaret() {
    var line = lineAtCaret();
    var off;
    if (line) {
      off = caretOffset(line);
    } else if (lastLine && memoPaper.contains(lastLine)) {
      line = lastLine;
      off = lastOff;
    } else {
      line = memoLines().pop();
      off = line ? lineText(line).length : 0;
    }
    if (!line) {
      line = buildLine({ check: false, text: '' });
      memoPaper.appendChild(line);
      off = 0;
    }
    var on = line.dataset.check !== '1';
    setCheck(line, on, false);
    setCaret(line, Math.min(off, lineText(line).length));
    updateMemoBlank();
    saveMemoSoon();
  }
  function toggleDot(line) {
    var done = line.dataset.done !== '1';
    line.dataset.done = done ? '1' : '0';
    line.classList.toggle('is-checked', done);
    var dot = line.querySelector('.memo-dot');
    if (dot) dot.setAttribute('aria-checked', done ? 'true' : 'false');
    saveMemoSoon();
    updateMemoBlank();
  }
  function serializeMemo() {
    return memoEntries().map(function (l) {
      if (l.check) return '- [' + (l.done ? 'x' : ' ') + '] ' + l.text;
      return l.text;
    }).join('\n');
  }
  function saveMemoNow() {
    if (memoMode !== 'editor' || !memoPaper) return;
    var n = findNote(currentNoteId);
    if (!n) return;
    var text = serializeMemo();
    if (n.text === text) { updateMemoMeta(n); return; }
    n.text = text;
    n.updatedAt = Date.now();
    save();
    updateMemoMeta(n);
  }
  function saveMemoSoon() {
    clearTimeout(memoSaveTimer);
    memoSaveTimer = setTimeout(saveMemoNow, 320);
  }
  function flushMemo() {
    clearTimeout(memoSaveTimer);
    if (memoMode === 'editor') saveMemoNow();
  }

  function onMemoInput() {
    updateMemoBlank();
    saveMemoSoon();
  }
  function onMemoKeydown(e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      splitLine();
      saveMemoSoon();
      return;
    }
    if (e.key === 'Backspace') {
      var line = lineAtCaret();
      if (!line || caretOffset(line) !== 0) return;
      var prev = line.previousElementSibling;
      if (prev && prev.classList.contains('memo-line')) {
        e.preventDefault();
        mergeLineBack(line);
        saveMemoSoon();
      } else if (line.dataset.check === '1') {
        e.preventDefault();
        setCheck(line, false, false);
        setCaret(line, 0);
        saveMemoSoon();
      }
    }
  }
  function onMemoBeforeInput(e) {
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      if (e.defaultPrevented) return;
      e.preventDefault();
      splitLine();
      saveMemoSoon();
    }
  }
  function onMemoPaste(e) {
    var dt = e.clipboardData || window.clipboardData;
    var text = dt ? dt.getData('text/plain') : '';
    if (!text) return;
    e.preventDefault();
    var parts = String(text).replace(/\r\n?/g, '\n').split('\n');
    var line = lineAtCaret();
    if (!line) {
      line = memoLines().pop();
      if (!line) { line = buildLine({ check: false, text: '' }); memoPaper.appendChild(line); }
      setCaret(line, lineText(line).length);
      line = lineAtCaret() || line;
    }
    var cur = lineText(line);
    var off = caretOffset(line);
    var isCheck = line.dataset.check === '1';
    if (parts.length === 1) {
      setLineText(line, cur.slice(0, off) + parts[0] + cur.slice(off));
      setCaret(line, off + parts[0].length);
    } else {
      var tail = cur.slice(off);
      setLineText(line, cur.slice(0, off) + parts[0]);
      var anchor = line;
      for (var i = 1; i < parts.length; i++) {
        var txt = i === parts.length - 1 ? parts[i] + tail : parts[i];
        var nl = buildLine({ check: isCheck, done: false, text: txt });
        anchor.parentNode.insertBefore(nl, anchor.nextSibling);
        anchor = nl;
      }
      setCaret(anchor, lineText(anchor).length - tail.length);
    }
    updateMemoBlank();
    saveMemoSoon();
  }
  function onMemoClick(e) {
    var dot = e.target.closest ? e.target.closest('.memo-dot') : null;
    if (dot) {
      e.preventDefault();
      var line = dot.closest('.memo-line');
      if (line) toggleDot(line);
      return;
    }
    if (e.target === memoPaper) {
      var lines = memoLines();
      if (!lines.length) {
        var l = buildLine({ check: false, text: '' });
        memoPaper.appendChild(l);
        lines = [l];
      }
      var last = lines[lines.length - 1];
      setCaret(last, lineText(last).length);
    }
  }

  function memoPreview(n) {
    var lines = parseMemo(n.text);
    var count = 0, title = '';
    lines.forEach(function (l) {
      if (l.text.trim()) {
        count++;
        if (!title) title = l.text.trim();
      }
    });
    if (!title) title = '새 메모';
    if (title.length > 34) title = title.slice(0, 34) + '…';
    return { title: title, count: count };
  }
  function renderMemoList() {
    var ul = $('#memoList');
    ul.innerHTML = '';
    var list = notesSorted();
    $('#memoCount').textContent = list.length ? String(list.length) : '';
    list.forEach(function (n) {
      var p = memoPreview(n);
      var li = el('li', 'ml-row');
      li.dataset.id = n.id;
      var main = el('button', 'ml-main');
      main.type = 'button';
      main.dataset.act = 'open-memo';
      main.dataset.id = n.id;
      main.appendChild(el('span', 'ml-title', p.title));
      var d = new Date(n.updatedAt || Date.now());
      main.appendChild(el('span', 'ml-sub', (d.getMonth() + 1) + '월 ' + d.getDate() + '일 · ' + p.count + '줄'));
      var del = el('button', 'ml-del');
      del.type = 'button';
      del.dataset.act = 'del-note';
      del.dataset.id = n.id;
      del.setAttribute('aria-label', '메모 삭제');
      del.appendChild(icon('i-trash', ''));
      del.appendChild(el('span', '', '삭제'));
      li.appendChild(main);
      li.appendChild(del);
      ul.appendChild(li);
    });
  }
  function showMemoEditor(noteId) {
    memoMode = 'editor';
    if (noteId) currentNoteId = noteId;
    if (memoPane) memoPane.hidden = false;
    if (memoListPane) memoListPane.hidden = true;
    renderMemo();
  }
  function showMemoList() {
    flushMemo();
    normalizePaper();
    saveMemoNow();
    memoMode = 'list';
    if (memoPane) memoPane.hidden = true;
    if (memoListPane) memoListPane.hidden = false;
    renderMemoList();
  }
  function newMemo() {
    flushMemo();
    var n = newNote('');
    state.notes.push(n);
    save();
    memoMode = 'list';
    showMemoEditor(n.id);
    setTimeout(function () { try { memoPaper.focus({ preventScroll: true }); } catch (e) {} }, 80);
  }
  function deleteNoteById(id) {
    var n = findNote(id);
    if (!n) return;
    confirmSheet('메모 삭제', '이 메모를 지울까요? 되돌릴 수 없어요.', '지우기', function () {
      state.notes = state.notes.filter(function (x) { return x.id !== id; });
      if (!state.notes.length) state.notes.push(newNote(''));
      if (currentNoteId === id) currentNoteId = null;
      save();
      closeSheet();
      if (memoMode === 'list') renderMemoList();
      else showMemoEditor();
      toast('메모를 지웠어요');
    }, true);
  }
  function clearDoneLines() {
    var done = memoLines().filter(function (l) { return l.dataset.check === '1' && l.dataset.done === '1'; });
    if (!done.length) { toast('완료로 체크한 줄이 없어요'); return; }
    confirmSheet('완료 항목 지우기', '동그라미를 체크한 <b>' + done.length + '줄</b>을 지울까요?', '지우기', function () {
      done.forEach(function (l) { l.remove(); });
      if (!memoPaper.querySelector('.memo-line')) memoPaper.appendChild(buildLine({ check: false, text: '' }));
      saveMemoNow();
      updateMemoBlank();
      closeSheet();
      toast('완료 항목 ' + done.length + '줄을 지웠어요');
    }, true);
  }
  function clearMemo() {
    var has = memoLines().some(function (l) { return !!lineText(l).trim(); });
    if (!has) { toast('이미 비어 있어요'); return; }
    confirmSheet('메모 비우기', '이 메모의 <b>모든 내용</b>을 지울까요? 되돌릴 수 없어요.', '비우기', function () {
      memoPaper.innerHTML = '';
      memoPaper.appendChild(buildLine({ check: false, text: '' }));
      saveMemoNow();
      updateMemoBlank();
      closeSheet();
      toast('메모를 비웠어요');
    }, true);
  }

  /* =========================================================
     꾸미기
     ========================================================= */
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

  /* =========================================================
     탭
     ========================================================= */
  function switchTab(name) {
    if (currentTab === 'notes' && name !== 'notes') flushMemo();
    currentTab = name;
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + name); });
    $$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.dataset.tab === name); });
    var views = $('#views');
    views.scrollTop = 0;
    views.classList.toggle('is-locked', name === 'calendar' || name === 'notes');
    if (name === 'timeline') {
      requestAnimationFrame(function () { setTimeout(scrollTimelineToNow, 30); });
    }
    if (name === 'focus') renderTimer();
    if (name === 'notes') {
      currentNoteId = null;
      showMemoEditor();
    }
  }

  /* =========================================================
     데이터 백업
     ========================================================= */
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
        var st = normalizeState(data);
        if (!st) throw new Error('bad');
        state = st;
        if (!state.notes.length) state.notes.push(newNote(''));
        currentNoteId = null;
        timerFromState();
        save();
        renderAll();
        if (memoMode === 'editor') showMemoEditor();
        closeSheet();
        toast('불러왔어요');
      } catch (e) {
        toast('파일을 읽을 수 없어요');
      }
    };
    reader.readAsText(file);
  }

  /* =========================================================
     전체 렌더
     ========================================================= */
  function renderAll() {
    applyLook();
    renderHeader();
    renderCalendar();
    renderTimeline();
    renderTimer();
    renderFocusStat();
    renderDumps();
    renderDecor();
  }

  /* =========================================================
     시트 이벤트
     ========================================================= */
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
      case 'edit-ev':
        (function () {
          var ev = findEvent(id);
          if (ev) openEventSheet(ev.startDate, ev);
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
        closeSheet();
        renderTimeline();
        switchTab('timeline');
        requestAnimationFrame(scrollTimelineToNow);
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
    if (form.id === 'eventForm') {
      e.preventDefault();
      saveEventForm(form);
    } else if (form.id === 'top3EditForm') {
      e.preventDefault();
      var txt = form.elements.text.value.trim();
      if (!txt) { toast('할 일을 적어주세요'); return; }
      Object.keys(state.top3).forEach(function (k) {
        (state.top3[k] || []).forEach(function (t) { if (t.id === form.dataset.id) t.text = txt; });
      });
      save();
      if (!$('#sheetLayer').hidden) openDaySheet(selectedDate);
      toast('수정했어요');
    } else if (form.id === 'top3AddForm') {
      e.preventDefault();
      if (addTop3(form.dataset.date, form.elements.text.value)) {
        openDaySheet(form.dataset.date);
        toast('핵심 할 일에 넣었어요');
      }
    } else if (form.id === 'customTimerForm') {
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

  /* =========================================================
     초기화
     ========================================================= */
  function init() {
    sheetLayer = $('#sheetLayer');
    sheetBody = $('#sheetBody');
    memoPaper = $('#memoPaper');
    memoPane = $('#memoPane');
    memoListPane = $('#memoListPane');

    if (boot.legacy) save();
    $('#views').classList.add('is-locked');

    /* 탭 */
    $('#tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('.tab');
      if (b) switchTab(b.dataset.tab);
    });

    /* 헤더 오늘 */
    $('#btnToday').addEventListener('click', function () {
      selectedDate = todayStr();
      tlDate = todayStr();
      var d = new Date();
      viewYM = { y: d.getFullYear(), m: d.getMonth() };
      renderCalendar();
      renderTimeline();
      switchTab('calendar');
      $('#views').scrollTop = 0;
    });

    /* 달력 */
    $('#calPrev').addEventListener('click', function () { moveMonth(-1); });
    $('#calNext').addEventListener('click', function () { moveMonth(1); });
    $('#calTitle').addEventListener('click', function () {
      var d = new Date();
      viewYM = { y: d.getFullYear(), m: d.getMonth() };
      selectedDate = todayStr();
      renderCalendar();
    });
    $('#calAddBtn').addEventListener('click', function () {
      openEventSheet(addDateForView());
    });
    $('#calWeeks').addEventListener('click', function (e) {
      var bar = e.target.closest('.ev-bar');
      if (bar) {
        var ev = findEvent(bar.dataset.id);
        if (ev) openEventSheet(ev.startDate, ev);
        return;
      }
      var cell = e.target.closest('.cal-cell');
      if (cell && cell.dataset.date) openDaySheet(cell.dataset.date);
    });

    /* 타임블록 */
    $('#tlPrev').addEventListener('click', function () {
      tlDate = addDays(tlDate, -1);
      selectedDate = tlDate;
      syncMonthToDate();
      renderTimeline();
      renderCalendar();
    });
    $('#tlNext').addEventListener('click', function () {
      tlDate = addDays(tlDate, 1);
      selectedDate = tlDate;
      syncMonthToDate();
      renderTimeline();
      renderCalendar();
    });
    $('#tlDateBtn').addEventListener('click', function () { openDaySheet(tlDate); });
    $('#tlAdd').addEventListener('click', function () { openEventSheet(tlDate); });
    $('#tlGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'toggle-event') toggleEvent(b.dataset.id);
      else if (b.dataset.act === 'edit-ev') {
        var ev = findEvent(b.dataset.id);
        if (ev) openEventSheet(ev.startDate, ev);
      }
    });
    $('#tlAllday').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var ev = findEvent(b.dataset.id);
      if (ev) openEventSheet(ev.startDate, ev);
    });

    /* 집중 */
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

    /* 딴생각 */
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
          save(); renderDumps();
          toast('오늘 핵심 할 일로 옮겼어요');
        }
      } else if (b.dataset.act === 'dump-to-event') {
        openEventSheet(todayStr());
        var input = $('#eventForm [name=title]');
        if (input) { input.value = d.text; }
      } else if (b.dataset.act === 'dump-to-note') {
        flushMemo();
        var n = notesSorted()[0];
        if (!n) { n = newNote(''); state.notes.push(n); }
        n.text = (n.text ? n.text + '\n' : '') + d.text;
        n.updatedAt = Date.now();
        state.dumps = state.dumps.filter(function (x) { return x.id !== d.id; });
        save(); renderDumps();
        toast('메모로 옮겼어요. 메모 탭에서 확인해요');
      } else if (b.dataset.act === 'del-dump') {
        state.dumps = state.dumps.filter(function (x) { return x.id !== d.id; });
        save(); renderDumps();
      }
    });

    /* 메모 */
    memoPaper.addEventListener('input', onMemoInput);
    memoPaper.addEventListener('keydown', onMemoKeydown);
    memoPaper.addEventListener('beforeinput', onMemoBeforeInput);
    memoPaper.addEventListener('paste', onMemoPaste);
    memoPaper.addEventListener('click', onMemoClick);
    memoPaper.addEventListener('focus', function () {
      if (!memoLines().length) {
        memoPaper.appendChild(buildLine({ check: false, text: '' }));
        setCaret(memoPaper.querySelector('.memo-line'), 0);
      }
    });
    memoPaper.addEventListener('blur', function () {
      saveMemoSoon();
      normalizePaper();
    });
    document.addEventListener('selectionchange', function () {
      if (document.activeElement === memoPaper) rememberCaret();
    });
    ['mousedown', 'pointerdown'].forEach(function (evt) {
      $('#memoToolbar').addEventListener(evt, function (e) {
        if (e.target.closest('.memo-tool')) e.preventDefault();
      });
    });
    $('#memoCheckBtn').addEventListener('click', function () {
      toggleCheckAtCaret();
      try { memoPaper.focus({ preventScroll: true }); } catch (e) {}
    });
    $('#memoClearDone').addEventListener('click', clearDoneLines);
    $('#memoClearAll').addEventListener('click', clearMemo);
    $('#memoDelBtn').addEventListener('click', function () {
      if (currentNoteId) deleteNoteById(currentNoteId);
    });
    $('#memoNewBtn').addEventListener('click', newMemo);
    $('#memoNewTop').addEventListener('click', newMemo);
    $('#memoListBtn').addEventListener('click', showMemoList);

    $('#memoList').addEventListener('click', function (e) {
      if (swipeAt && Date.now() - swipeAt < 350) return;
      var row = e.target.closest('.ml-row');
      var b = e.target.closest('[data-act]');
      if (!b) {
        if (row && row.classList.contains('is-open')) row.classList.remove('is-open');
        return;
      }
      if (b.dataset.act === 'open-memo') {
        if (row && row.classList.contains('is-open')) { row.classList.remove('is-open'); return; }
        showMemoEditor(b.dataset.id);
      } else if (b.dataset.act === 'del-note') {
        deleteNoteById(b.dataset.id);
      }
    });

    var swipe = null;
    var swipeAt = 0;
    $('#memoList').addEventListener('touchstart', function (e) {
      var row = e.target.closest('.ml-row');
      if (!row) return;
      swipe = { row: row, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false };
    }, { passive: true });
    $('#memoList').addEventListener('touchmove', function (e) {
      if (!swipe) return;
      var dx = e.touches[0].clientX - swipe.x;
      var dy = e.touches[0].clientY - swipe.y;
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
        swipe.moved = true;
        swipe.row.classList.toggle('is-open', dx < 0);
        $$('.ml-row', $('#memoList')).forEach(function (r) {
          if (r !== swipe.row) r.classList.remove('is-open');
        });
      }
    }, { passive: true });
    $('#memoList').addEventListener('touchend', function () {
      if (swipe && swipe.moved) swipeAt = Date.now();
      swipe = null;
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushMemo();
    });
    window.addEventListener('pagehide', flushMemo);

    /* 꾸미기 */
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
        currentNoteId = null;
        timerFromState();
        save();
        renderAll();
        closeSheet();
        if (memoMode === 'editor') showMemoEditor();
        toast('예시로 다시 채웠어요');
      });
    });
    $('#clearBtn').addEventListener('click', function () {
      confirmSheet('전체 비우기', '일정·메모·할 일·딴생각이 <b>모두 지워져요</b>. 되돌릴 수 없어요.', '모두 지우기', function () {
        state = blankState();
        state.notes.push(newNote(''));
        selectedDate = todayStr();
        tlDate = todayStr();
        var d = new Date();
        viewYM = { y: d.getFullYear(), m: d.getMonth() };
        currentNoteId = null;
        timer.total = 1500; timer.remaining = 1500; timer.running = false; timer.endsAt = 0;
        stopTicker();
        save();
        renderAll();
        closeSheet();
        if (memoMode === 'editor') showMemoEditor();
        toast('깨끗하게 비웠어요');
      }, true);
    });

    /* 시트 */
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

    setInterval(function () {
      if (tlDate === todayStr() && $('#view-timeline').classList.contains('is-active')) renderTimeline();
    }, 60000);

    /* 상태 복원 */
    applyLook();
    timerFromState();
    renderAll();
    renderMemo();
    if (timer.running) startTicker();

    /* 서비스 워커 */
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      var hadController = !!navigator.serviceWorker.controller;
      var refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!hadController || refreshing) return;
        refreshing = true;
        location.reload();
      });
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) {
          if (reg && reg.update) reg.update().catch(function () {});
        }).catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

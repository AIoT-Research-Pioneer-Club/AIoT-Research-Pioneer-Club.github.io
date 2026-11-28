/* Bảng xếp hạng Speed Track – đọc trực tiếp từ Google Sheet
   "SpeedTrack_FA2026 – Bảng tính điểm theo phiếu chấm".
   Sheet phải được chia sẻ "Bất kỳ ai có đường liên kết – Người xem". */
(function () {
  'use strict';

  var CONFIG = {
    sheetId: '1QSYpSFsAMQqZS4FFfDGkQR5wck9kk22nS5GmFizm6NA',
    scoreSheet: 'Nhập điểm',
    scoreRange: 'B7:AH20',   // 14 đội; thêm đội thì mở rộng vùng này
    paramSheet: 'Tham số',
    paramRange: 'B5:B9',
    refreshMs: 15000
  };

  // Vị trí cột trong vùng B:AH (B = 0)
  var COL = {
    code: 0, name: 1, ca: 2, A: 7,
    kq1: 11, kq2: 15, replace: 16, kqDb: 20,
    t1: 21, n1: 22, t2: 23, n2: 24,
    T: 25, B: 26, N: 27, C: 28, score: 29, restarts: 30, rank: 31, status: 32
  };

  var demo = /[?&]demo=1/.test(location.search);
  var params = { perCriterion: 5, penalty: 2, maxLap: 180, baseline: 360, maxB: 80 };
  var lastScores = {};
  var timer = null;

  var $ = function (id) { return document.getElementById(id); };

  function gvizUrl(sheet, range) {
    return 'https://docs.google.com/spreadsheets/d/' + CONFIG.sheetId +
      '/gviz/tq?tqx=out:csv&headers=0&sheet=' + encodeURIComponent(sheet) +
      '&range=' + encodeURIComponent(range) + '&t=' + Date.now();
  }

  // CSV parser có xử lý dấu ngoặc kép
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else { q = false; }
        } else { cell += c; }
      } else if (c === '"') { q = true; }
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') { cell += c; }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function num(v) {
    if (v === undefined || v === null) return null;
    var s = String(v).trim().replace(',', '.');
    if (s === '') return null;
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }

  function fetchCSV(sheet, range) {
    return fetch(gvizUrl(sheet, range), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (t) {
      if (/^\s*<(!doctype|html)/i.test(t)) throw new Error('not-public');
      return parseCSV(t);
    });
  }

  function toTeams(rows) {
    return rows.filter(function (r) { return r[COL.code] && r[COL.code].trim(); }).map(function (r) {
      var rep = (r[COL.replace] || '').trim();
      var lap1Status = rep === 'Vòng 1' ? r[COL.kqDb] : r[COL.kq1];
      var lap2Status = rep === 'Vòng 2' ? r[COL.kqDb] : r[COL.kq2];
      return {
        code: r[COL.code].trim(),
        name: (r[COL.name] || '').trim(),
        ca: (r[COL.ca] || '').trim(),
        A: num(r[COL.A]),
        t1: num(r[COL.t1]), n1: num(r[COL.n1]), dnf1: (lap1Status || '').trim() === 'Không hoàn thành',
        t2: num(r[COL.t2]), n2: num(r[COL.n2]), dnf2: (lap2Status || '').trim() === 'Không hoàn thành',
        replaced: rep,
        T: num(r[COL.T]), B: num(r[COL.B]), N: num(r[COL.N]), C: num(r[COL.C]),
        score: num(r[COL.score]), restarts: num(r[COL.restarts]),
        rank: num(r[COL.rank]), status: (r[COL.status] || '').trim()
      };
    });
  }

  function fmt(n, d) {
    if (n === null || n === undefined) return '–';
    return n.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function lapCell(t, dnf) {
    var td = el('td');
    if (t === null) { td.textContent = '–'; return td; }
    if (dnf) {
      td.appendChild(el('span', 'dnf', 'DNF'));
      td.appendChild(el('span', 'sub', fmt(t, 2) + ' s'));
    } else {
      td.textContent = fmt(t, 2);
    }
    return td;
  }

  function renderPodium(ranked) {
    var box = $('podium');
    box.textContent = '';
    for (var i = 0; i < 3; i++) {
      var t = ranked[i];
      var card = el('div', 'podium-card p' + (i + 1));
      card.appendChild(el('div', 'podium-rank', '#' + (i + 1)));
      if (t) {
        card.appendChild(el('p', 'podium-team', t.name));
        card.appendChild(el('p', 'podium-meta', t.code + ' · ' + t.ca + ' · T = ' + fmt(t.T, 2) + ' s'));
        var s = el('p', 'podium-score', fmt(t.score, 2));
        s.appendChild(el('small', null, ' điểm'));
        card.appendChild(s);
      } else {
        card.appendChild(el('p', 'podium-team podium-empty', 'Chờ kết quả'));
      }
      box.appendChild(card);
    }
  }

  function renderTable(teams) {
    var ranked = teams.filter(function (t) { return t.rank !== null && t.score !== null; })
      .sort(function (a, b) { return a.rank - b.rank; });
    var others = teams.filter(function (t) { return !(t.rank !== null && t.score !== null); })
      .sort(function (a, b) { return a.code.localeCompare(b.code); });

    var body = $('board-body');
    body.textContent = '';

    ranked.concat(others).forEach(function (t) {
      var isRanked = t.rank !== null && t.score !== null;
      var tr = el('tr', isRanked ? 'rank-' + t.rank : 'unranked');

      tr.appendChild(el('td', 'rank-cell', isRanked ? String(t.rank) : '–'));

      var team = el('td', 'team');
      team.appendChild(el('span', 'team-name', t.name));
      team.appendChild(el('span', 'team-meta', t.code + ' · ' + t.ca + (t.replaced ? ' · dùng vòng dự bị thay ' + t.replaced.toLowerCase() : '')));
      tr.appendChild(team);

      if (!isRanked && t.status === 'Chưa thi') {
        tr.appendChild(el('td', null, '–'));
        var wait = el('td');
        wait.colSpan = 9;
        wait.appendChild(el('span', 'pill', 'Chưa thi'));
        tr.appendChild(wait);
        body.appendChild(tr);
        return;
      }

      tr.appendChild(el('td', null, t.A === null ? '–' : fmt(t.A, 0)));
      tr.appendChild(lapCell(t.t1, t.dnf1));
      tr.appendChild(el('td', null, t.t1 === null ? '–' : fmt(t.n1, 0)));
      tr.appendChild(lapCell(t.t2, t.dnf2));
      tr.appendChild(el('td', null, t.t2 === null ? '–' : fmt(t.n2, 0)));
      tr.appendChild(el('td', null, fmt(t.T, 2)));
      tr.appendChild(el('td', null, fmt(t.B, 2)));
      tr.appendChild(el('td', 'penalty', t.C ? '−' + fmt(t.C, 0) : '0'));
      var sc = el('td', 'score-cell col-score');
      if (isRanked) { sc.textContent = fmt(t.score, 2); }
      else { sc.appendChild(el('span', 'pill wait', t.status || 'Đang thi')); }
      tr.appendChild(sc);

      if (isRanked && lastScores[t.code] !== undefined && lastScores[t.code] !== t.score) {
        tr.classList.add('flash');
        setTimeout(function () { tr.classList.remove('flash'); }, 2500);
      }
      body.appendChild(tr);
    });

    lastScores = {};
    ranked.forEach(function (t) { lastScores[t.code] = t.score; });

    renderPodium(ranked);
    $('count-done').textContent = ranked.length;
    $('count-total').textContent = teams.length;
  }

  function renderParams() {
    var nodes = document.querySelectorAll('[data-param]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-param');
      if (params[k] !== undefined) nodes[i].textContent = fmt(params[k], 0);
    }
  }

  function setLive(ok, msg) {
    var live = $('live');
    live.classList.toggle('is-error', !ok);
    $('live-label').textContent = ok ? (demo ? 'DEMO' : 'LIVE') : 'MẤT KẾT NỐI';
    var n = $('notice');
    if (msg) { n.textContent = msg; n.hidden = false; } else { n.hidden = true; }
  }

  function stamp() {
    $('updated-at').textContent = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function load() {
    if (demo) {
      renderTable(DEMO);
      renderParams();
      stamp();
      setLive(true, 'Đang xem dữ liệu mẫu (?demo=1). Bỏ ?demo=1 trên đường dẫn để xem kết quả thật.');
      return;
    }
    Promise.all([
      fetchCSV(CONFIG.scoreSheet, CONFIG.scoreRange),
      fetchCSV(CONFIG.paramSheet, CONFIG.paramRange).catch(function () { return null; })
    ]).then(function (res) {
      var p = res[1];
      if (p && p.length >= 5) {
        params.perCriterion = num(p[0][0]) || params.perCriterion;
        params.penalty = num(p[1][0]) || params.penalty;
        params.maxLap = num(p[2][0]) || params.maxLap;
        params.baseline = num(p[3][0]) || params.baseline;
        params.maxB = num(p[4][0]) || params.maxB;
      }
      renderParams();
      renderTable(toTeams(res[0]));
      stamp();
      setLive(true, null);
    }).catch(function (err) {
      setLive(false, err && err.message === 'not-public'
        ? 'Chưa đọc được bảng điểm: sheet chưa được chia sẻ công khai ở chế độ xem.'
        : 'Không tải được bảng điểm. Trang sẽ tự thử lại sau ' + CONFIG.refreshMs / 1000 + ' giây.');
    });
  }

  function schedule() {
    clearInterval(timer);
    timer = setInterval(function () { if (!document.hidden) load(); }, CONFIG.refreshMs);
  }

  // Dữ liệu mẫu cho ?demo=1 (không phải kết quả thật)
  var DEMO = [
    { code: 'JR01', name: 'Đội mẫu 1', ca: 'Ca 1', A: 20, t1: 50, n1: 0, t2: 48.5, n2: 0, T: 98.5, B: 58.11, N: 0, C: 0, score: 78.11, rank: 1, status: 'Có điểm' },
    { code: 'JR02', name: 'Đội mẫu 2', ca: 'Ca 1', A: 20, t1: 45.2, n1: 2, t2: 50.8, n2: 1, replaced: 'Vòng 2', T: 96, B: 58.67, N: 3, C: 6, score: 72.67, rank: 2, status: 'Có điểm' },
    { code: 'JR03', name: 'Đội mẫu 3', ca: 'Ca 1', A: 15, t1: 82.4, n1: 1, t2: 180, n2: 0, dnf2: true, T: 262.4, B: 21.69, N: 1, C: 2, score: 34.69, rank: 3, status: 'Có điểm' },
    { code: 'JR04', name: 'Đội mẫu 4', ca: 'Ca 2', A: 20, t1: 61.3, n1: 0, t2: null, n2: 0, T: null, B: null, N: 0, C: 0, score: null, rank: null, status: 'Chưa đủ 2 vòng' },
    { code: 'JR05', name: 'Đội mẫu 5', ca: 'Ca 2', A: 0, t1: null, t2: null, score: null, rank: null, status: 'Chưa thi' }
  ];

  $('refresh').addEventListener('click', load);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  load();
  schedule();
})();

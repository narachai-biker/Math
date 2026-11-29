/* สารสนเทศผลสัมฤทธิ์ทางการเรียน: ใช้ทั้งหน้าแรก (compact) และหน้าเต็ม */
var LEVEL_OPTIONS = [{ value: 'all', label: 'ทุกระดับ' }, { value: 'ม.ต้น', label: 'ม.ต้น' }, { value: 'ม.ปลาย', label: 'ม.ปลาย' }];

function fmtPct(v) {
  return v === null || v === undefined ? null : Number(v).toFixed(2) + '%';
}

function termLabel(f) {
  return f && f.term && f.year ? 'ภาคเรียน ' + f.term + '/' + f.year : '';
}

function statTile(label, value, sub, delta) {
  return h('div', { class: 'tile' },
    h('div', { class: 'label' }, label),
    value === null ? h('div', { class: 'value na' }, 'ยังไม่มีข้อมูล') : h('div', { class: 'value' }, value),
    sub ? h('div', { class: 'small muted' }, sub) : null,
    delta || null);
}

function deltaEl(cur, prev, compareLabel) {
  if (cur === null || prev === null || prev === undefined) return null;
  var d = Math.round((cur - prev) * 100) / 100;
  var up = d >= 0;
  return h('div', { class: 'delta ' + (up ? 'up' : 'down') },
    (up ? '▲ ' : '▼ ') + Math.abs(d).toFixed(2) + ' จุด เทียบกับ ' + compareLabel);
}

function gradeTable(counts, compareCounts, labels) {
  var head = h('tr', null, h('th', null, 'เกรด'), h('th', { class: 'num' }, labels[0]),
    compareCounts ? h('th', { class: 'num' }, labels[1]) : null);
  var rows = GRADE_KEYS.map(function (k, i) {
    return h('tr', null, h('td', null, GRADE_LABELS[i]), h('td', { class: 'num' }, counts[k] || 0),
      compareCounts ? h('td', { class: 'num' }, compareCounts[k] || 0) : null);
  });
  return h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, head), h('tbody', null, rows)));
}

function roomTable(rooms) {
  var head = h('tr', null, h('th', null, 'ห้อง'), GRADE_LABELS.map(function (l) { return h('th', { class: 'num' }, l); }),
    h('th', { class: 'num' }, 'ได้ 2 ขึ้นไป'));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, head), h('tbody', null,
    rooms.map(function (r) {
      return h('tr', null, h('td', null, r.label), GRADE_KEYS.map(function (k) { return h('td', { class: 'num' }, r.counts[k] || 0); }),
        h('td', { class: 'num' }, fmtPct(r.pct2) || '–'));
    }))));
}

/** การ์ดกราฟพร้อมปุ่มสลับเป็นตาราง */
function chartCard(title, subtitle, legendEl, drawChart, tableEl, tall) {
  var showTable = !chartsAvailable();
  var body = h('div');
  var toggle = h('button', { class: 'link-btn', type: 'button' });
  var render = function () {
    clear(body);
    toggle.textContent = showTable ? 'ดูเป็นกราฟ' : 'ดูเป็นตาราง';
    toggle.classList.toggle('hidden', !chartsAvailable());
    if (showTable) { body.appendChild(tableEl()); return; }
    var canvas = h('canvas', { role: 'img', 'aria-label': title });
    body.appendChild(h('div', { class: 'chart-box' + (tall ? ' tall' : ''), style: tall && tall > 1 ? { height: tall + 'px' } : null }, canvas));
    setTimeout(function () { drawChart(canvas); }, 0);
  };
  toggle.addEventListener('click', function () { showTable = !showTable; render(); });
  render();
  return h('div', { class: 'card' },
    h('div', { class: 'chart-card-head' }, h('div', null, h('h3', null, title), subtitle ? h('div', { class: 'small muted' }, subtitle) : null), toggle),
    legendEl, body);
}

function achievementPanel(root, ctx, opts) {
  opts = opts || {};
  var state = { filter: Object.assign({ level: 'all', grade: 'all', subjectType: 'all' }, opts.filter || {}), compare: null };
  var wrap = h('div');
  root.appendChild(wrap);

  function load() {
    clear(wrap).appendChild(loading());
    var payload = { filter: state.filter };
    if (state.compare) payload.compare = Object.assign({}, state.filter, state.compare);
    return callApi('achievement.get', payload).then(draw).catch(function (e) { clear(wrap).appendChild(errorBox(e)); });
  }

  function setFilter(k, v) {
    state.filter[k] = v;
    if (k === 'level') state.filter.grade = 'all';
    load();
  }

  function filtersRow(data) {
    var o = data.options;
    var f = data.filter;
    var grades = o.grades.filter(function (g) {
      if (f.level === 'ม.ต้น') return ['ม.1', 'ม.2', 'ม.3'].indexOf(g) >= 0;
      if (f.level === 'ม.ปลาย') return ['ม.4', 'ม.5', 'ม.6'].indexOf(g) >= 0;
      return true;
    });
    var row = h('div', { class: 'filters' },
      selectEl(o.years.map(function (y) { return { value: y, label: 'ปีการศึกษา ' + y }; }), f.year, function (v) { setFilter('year', Number(v)); }, { 'aria-label': 'ปีการศึกษา' }),
      selectEl([1, 2].map(function (t) { return { value: t, label: 'ภาคเรียน ' + t }; }), f.term, function (v) { setFilter('term', Number(v)); }, { 'aria-label': 'ภาคเรียน' }),
      selectEl(LEVEL_OPTIONS, f.level || 'all', function (v) { setFilter('level', v); }, { 'aria-label': 'ระดับ' }));
    if (!opts.compact) {
      row.appendChild(selectEl([{ value: 'all', label: 'ทุกชั้น' }].concat(grades), f.grade || 'all', function (v) { setFilter('grade', v); }, { 'aria-label': 'ชั้น' }));
      row.appendChild(selectEl([{ value: 'all', label: 'ทุกประเภทวิชา' }].concat(o.subjectTypes), f.subjectType || 'all', function (v) { setFilter('subjectType', v); }, { 'aria-label': 'ประเภทวิชา' }));
      if (!state.compare) {
        row.appendChild(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () {
          var prevYear = o.years.filter(function (y) { return y < f.year; })[0];
          state.compare = f.term === 2 ? { year: f.year, term: 1 } : { year: prevYear || f.year, term: prevYear ? 2 : 1 };
          load();
        } }, '⇄ เปรียบเทียบ'));
      }
    }
    return row;
  }

  function compareRow(data) {
    var o = data.options;
    var c = data.compareFilter || state.compare;
    return h('div', { class: 'compare-row' },
      h('span', { class: 'small' }, 'เทียบกับ'),
      selectEl(o.years.map(function (y) { return { value: y, label: 'ปีการศึกษา ' + y }; }), c.year, function (v) { state.compare.year = Number(v); load(); }, { 'aria-label': 'ปีที่เปรียบเทียบ' }),
      selectEl([1, 2].map(function (t) { return { value: t, label: 'ภาคเรียน ' + t }; }), c.term, function (v) { state.compare.term = Number(v); load(); }, { 'aria-label': 'ภาคเรียนที่เปรียบเทียบ' }),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { state.compare = null; load(); } }, 'ยกเลิกการเปรียบเทียบ'));
  }

  function draw(data) {
    clear(wrap);
    if (!data.options.years.length) {
      wrap.appendChild(h('div', { class: 'card' }, emptyState('ยังไม่มีข้อมูลผลสัมฤทธิ์ ผู้ดูแลนำเข้าได้จากเมนู "🧮 เว็บกลุ่มสาระ" ใน Google Sheet')));
      return;
    }
    state.filter = Object.assign(state.filter, data.filter);
    var s = data.summary;
    var cmp = data.compare || null;
    var cmpLabel = cmp ? termLabel(data.compareFilter) : '';
    var curLabel = termLabel(data.filter);

    var head = h('div', { class: 'section-head' },
      h('h2', null, opts.compact ? 'ผลสัมฤทธิ์ทางการเรียน' : 'ภาพรวม ' + curLabel),
      data.issues ? h('button', { class: 'warn-chip', type: 'button', onclick: function () { ctx.go('admin'); } },
        '⚠ พบข้อมูลไม่ตรง ' + data.issues + ' รายการ') : null);
    wrap.appendChild(head);
    wrap.appendChild(filtersRow(data));
    if (cmp) wrap.appendChild(h('div', { style: { marginTop: '8px' } }, compareRow(data)));

    wrap.appendChild(h('div', { class: 'tiles', style: { marginTop: '14px' } },
      statTile('นักเรียนที่มีผลการเรียน', s.students ? s.graded.toLocaleString('th-TH') + ' คน' : null,
        s.students ? 'จากทั้งหมด ' + s.students.toLocaleString('th-TH') + ' คน' : null),
      statTile('ได้เกรด 2 ขึ้นไป', fmtPct(s.pct2), s.graded ? s.pass2 + ' คน' : null, cmp ? deltaEl(s.pct2, cmp.pct2, cmpLabel) : null),
      statTile('ได้เกรด 3 ขึ้นไป', fmtPct(s.pct3), s.graded ? s.pass3 + ' คน' : null, cmp ? deltaEl(s.pct3, cmp.pct3, cmpLabel) : null),
      statTile('เกรด 0 / ร / มส', s.students ? s.counts.g0 + ' / ' + s.counts.gR + ' / ' + s.counts.gMS : null, s.students ? 'คน' : null)));

    if (!s.students) return;

    var labels = [curLabel, cmpLabel];
    var grid = h('div', { class: 'grid grid-2', style: { marginTop: '14px' } });
    grid.appendChild(chartCard('การกระจายของเกรด', cmp ? null : 'จำนวนนักเรียนแต่ละเกรด',
      cmp ? seriesLegend([{ label: curLabel, color: MAIN_COLOR }, { label: cmpLabel, color: COMPARE_COLOR }]) : groupLegend(),
      function (c) { gradeDistributionChart(c, s.counts, cmp ? cmp.counts : null, labels); },
      function () { return gradeTable(s.counts, cmp ? cmp.counts : null, labels); }));
    if (!opts.compact && data.trend.length) {
      grid.appendChild(chartCard('แนวโน้มร้อยละได้ 2 ขึ้นไป', 'ทุกภาคเรียนที่มีข้อมูล (ตามระดับ/ชั้น/วิชาที่เลือก)', null,
        function (c) { trendChart(c, data.trend); },
        function () {
          return h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
            h('thead', null, h('tr', null, h('th', null, 'ภาคเรียน'), h('th', { class: 'num' }, 'ได้ 2 ขึ้นไป'))),
            h('tbody', null, data.trend.map(function (t) { return h('tr', null, h('td', null, t.label), h('td', { class: 'num' }, fmtPct(t.pct2) || '–')); }))));
        }));
    }
    wrap.appendChild(grid);

    if (opts.compact) {
      wrap.appendChild(h('p', null, h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('achievement'); } },
        'ดูรายละเอียด แนวโน้ม และรายห้อง →')));
      return;
    }
    var roomsSection = h('div', { class: 'section' });
    if (data.rooms) {
      roomsSection.appendChild(chartCard('🔒 รายห้อง', 'สัดส่วนกลุ่มเกรดของแต่ละห้อง (เฉพาะบัญชี @smschool.ac.th)', groupLegend(),
        function (c) { roomStackedChart(c, data.rooms); },
        function () { return roomTable(data.rooms); }, Math.max(220, data.rooms.length * 28 + 60)));
    } else {
      roomsSection.appendChild(h('div', { class: 'notice' }, '🔒 รายละเอียดรายห้องสำหรับผู้ที่เข้าสู่ระบบด้วยบัญชี @smschool.ac.th'));
    }
    wrap.appendChild(roomsSection);
  }

  return load();
}

registerPage('achievement', {
  render: function (root, ctx) {
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'สารสนเทศผลสัมฤทธิ์ทางการเรียน')));
    root.appendChild(h('p', { class: 'muted small' }, 'ร้อยละคำนวณจากนักเรียนที่มีผลการเรียน (ไม่นับ ร และ มส)'));
    return achievementPanel(root, ctx, { compact: false });
  },
});

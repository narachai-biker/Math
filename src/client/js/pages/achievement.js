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
  var state = { filter: Object.assign({ level: 'all', grade: 'all', subject: 'all' }, opts.filter || {}), compare: null };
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
      row.appendChild(selectEl([{ value: 'all', label: 'ทุกวิชา' }].concat(o.subjects.map(function (s) { return { value: s.code, label: s.code + ' ' + s.name }; })),
        f.subject || 'all', function (v) { setFilter('subject', v); }, { 'aria-label': 'วิชา' }));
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
      wrap.appendChild(h('div', { class: 'card' }, emptyState('ยังไม่มีข้อมูลผลสัมฤทธิ์',
        ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openGradeForm(); } }, '+ กรอกผลสัมฤทธิ์') : null)));
      return;
    }
    state.filter = Object.assign(state.filter, data.filter);
    var s = data.summary;
    var cmp = data.compare || null;
    var cmpLabel = cmp ? termLabel(data.compareFilter) : '';
    var curLabel = termLabel(data.filter);

    var head = h('div', { class: 'section-head' },
      h('h2', null, opts.compact ? 'ผลสัมฤทธิ์ทางการเรียน' : 'ภาพรวม ' + curLabel),
      null);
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

/* ===== กรอกผลสัมฤทธิ์ (หลายห้องในฟอร์มเดียว) ===== */
var GRADE_INPUT_LABELS = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'ร', 'มส'];

function roomBlock(values, onRemove) {
  var room = h('input', { class: 'input', type: 'number', min: 1, inputmode: 'numeric', placeholder: 'เช่น 10', value: values.room || '', 'aria-label': 'เลขห้อง' });
  var total = h('span', { class: 'room-total' });
  var inputs = GRADE_KEYS.map(function (k, i) {
    return h('input', { class: 'input grade-input', type: 'number', min: 0, step: 1, inputmode: 'numeric',
      value: values[k] === undefined || values[k] === 0 && !values.id ? '' : values[k], 'aria-label': 'เกรด ' + GRADE_INPUT_LABELS[i] });
  });
  var update = function () {
    var sum = inputs.reduce(function (s, el) { return s + (Number(el.value) || 0); }, 0);
    total.textContent = 'รวม ' + sum + ' คน';
  };
  inputs.forEach(function (el) { el.addEventListener('input', update); });
  update();
  var el = h('div', { class: 'room-block' },
    h('div', { class: 'room-head' }, h('label', null, 'ห้อง'), room, total,
      onRemove ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'ลบห้องนี้', onclick: onRemove }, '✕') : null),
    h('div', { class: 'grade-grid' }, inputs.map(function (inp, i) {
      return h('label', { class: 'grade-cell' }, h('span', null, GRADE_INPUT_LABELS[i]), inp);
    })));
  return {
    el: el,
    room: room,
    value: function () {
      var v = { room: room.value.trim() };
      GRADE_KEYS.forEach(function (k, i) { v[k] = inputs[i].value.trim(); });
      return v;
    },
  };
}

/** existing = แถวเดิม (แก้ไขทีละห้อง) หรือไม่ส่ง = กรอกใหม่หลายห้อง */
function openGradeForm(existing) {
  var ex = existing || null;
  var year = h('input', { class: 'input', type: 'number', min: 2500, max: 2700, required: true, value: ex ? ex.year : APP.settings.currentYear });
  var term = selectEl([{ value: 1, label: 'ภาคเรียน 1' }, { value: 2, label: 'ภาคเรียน 2' }], ex ? ex.term : 1);
  var listId = 'subject-codes';
  var code = h('input', { class: 'input', required: true, list: listId, placeholder: 'เช่น ค23101', value: ex ? ex.subjectCode : '' });
  var name = h('input', { class: 'input', required: true, placeholder: 'เช่น คณิตศาสตร์พื้นฐาน 5', value: ex ? ex.subjectName : '' });
  var datalist = h('datalist', { id: listId });
  var subjects = [];
  callApi('grades.subjects', {}).then(function (list) {
    subjects = list;
    list.forEach(function (s) { datalist.appendChild(h('option', { value: s.code }, s.name)); });
  }).catch(function () {});
  code.addEventListener('change', function () {
    var hit = subjects.filter(function (s) { return s.code.toUpperCase() === code.value.trim().toUpperCase(); })[0];
    if (hit && !name.value.trim()) name.value = hit.name;
  });
  var grade = selectEl([{ value: '', label: 'เลือกชั้น' }].concat(['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6']), ex ? ex.grade : '', null, { required: true });
  var blocks = [];
  var roomsBox = h('div', { class: 'rooms' });
  var addRoom = function (values) {
    var b;
    b = roomBlock(values || {}, ex ? null : function () {
      if (blocks.length === 1) return;
      blocks.splice(blocks.indexOf(b), 1);
      b.el.remove();
    });
    blocks.push(b);
    roomsBox.appendChild(b.el);
    return b;
  };
  addRoom(ex || {});
  var addBtn = ex ? null : h('button', { type: 'button', class: 'btn btn-ghost', onclick: function () {
    var last = blocks[blocks.length - 1];
    var next = Number(last && last.room.value) ? Number(last.room.value) + 1 : '';
    addRoom({ room: next }).room.focus();
  } }, '+ เพิ่มห้อง');
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, ex ? 'บันทึกการแก้ไข' : 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var head = { year: year.value, term: term.value, subjectCode: code.value.trim(), subjectName: name.value.trim(), grade: grade.value };
    var job = ex
      ? callApi('grades.update', Object.assign({ id: ex.id }, head, blocks[0].value()))
      : callApi('grades.save', Object.assign(head, { rooms: blocks.map(function (b) { return b.value(); }) }));
    busy(submit, 'กำลังบันทึก…', job.then(function (r) {
      m.close();
      toast(ex ? 'บันทึกการแก้ไขแล้ว' : 'บันทึกแล้ว ' + r.added + ' ห้อง', 'ok');
      if (APP.page === 'achievement' || APP.page === 'home') refresh();
    }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    h('div', { class: 'row-2' }, field('ปีการศึกษา', year), field('ภาคเรียน', term)),
    h('div', { class: 'row-2' }, field('รหัสวิชา', h('div', null, code, datalist)), field('ระดับชั้น', grade)),
    field('ชื่อวิชา', name),
    h('div', { class: 'field' }, h('label', null, ex ? 'จำนวนนักเรียนแต่ละเกรด' : 'จำนวนนักเรียนแต่ละเกรด (กรอกได้หลายห้อง ช่องว่าง = 0)'), roomsBox),
    addBtn ? h('div', { style: { marginBottom: '12px' } }, addBtn) : null,
    h('div', { class: 'card-actions' }, submit));
  m = openModal(ex ? 'แก้ไขผลสัมฤทธิ์ ' + ex.grade + '/' + ex.room : 'กรอกผลสัมฤทธิ์', form);
}

/** ตารางสถานะการกรอก (เห็นเฉพาะครู) */
function gradeEntryStatus(root, ctx) {
  var p = {};
  var box = h('div', { class: 'section card' });
  root.appendChild(box);
  function load() {
    clear(box).appendChild(h('h3', null, 'สถานะการกรอกข้อมูล'));
    box.appendChild(loading());
    return callApi('grades.list', p).then(function (data) {
      clear(box);
      box.appendChild(h('div', { class: 'chart-card-head' },
        h('div', null, h('h3', null, '📋 สถานะการกรอกข้อมูล'), h('div', { class: 'small muted' }, '🔒 เห็นเฉพาะครูในกลุ่มสาระ')),
        h('button', { class: 'btn btn-accent btn-sm', onclick: function () { openGradeForm(); } }, '+ กรอกผลสัมฤทธิ์')));
      var years = data.years.length ? data.years : [APP.settings.currentYear];
      box.appendChild(h('div', { class: 'filters', style: { margin: '10px 0' } },
        selectEl(years.map(function (y) { return { value: y, label: 'ปีการศึกษา ' + y }; }), data.year || years[0],
          function (v) { p.year = Number(v); load(); }, { 'aria-label': 'ปีการศึกษาของสถานะ' }),
        selectEl([1, 2].map(function (t) { return { value: t, label: 'ภาคเรียน ' + t }; }), data.term || 1,
          function (v) { p.term = Number(v); p.year = p.year || data.year; load(); }, { 'aria-label': 'ภาคเรียนของสถานะ' }),
        h('span', { class: 'small muted' }, 'กรอกแล้ว ' + data.items.length + ' ห้อง')));
      if (!data.items.length) { box.appendChild(h('p', { class: 'muted' }, 'ยังไม่มีการกรอกข้อมูลในภาคเรียนนี้')); return; }
      box.appendChild(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', null, h('tr', null, h('th', null, 'วิชา'), h('th', null, 'ชั้น/ห้อง'), h('th', { class: 'num' }, 'นักเรียน'),
          h('th', null, 'ผู้กรอก'), h('th', null, 'วันที่'), h('th', null, ''))),
        h('tbody', null, data.items.map(function (r) {
          return h('tr', null,
            h('td', null, r.subjectCode + ' ' + r.subjectName),
            h('td', null, r.grade + '/' + r.room),
            h('td', { class: 'num' }, r.total),
            h('td', null, r.enteredByName),
            h('td', null, formatThaiDate(r.updatedAt || r.createdAt) + (r.updatedAt ? ' (แก้ไข)' : '')),
            h('td', null, r.canEdit ? [
              h('button', { class: 'icon-btn', title: 'แก้ไข', 'aria-label': 'แก้ไข ' + r.grade + '/' + r.room, onclick: function () { openGradeForm(r); } }, '✎'),
              h('button', { class: 'icon-btn', title: 'ลบ', 'aria-label': 'ลบ ' + r.grade + '/' + r.room, onclick: function () {
                confirmDialog('ลบข้อมูล ' + r.subjectCode + ' ' + r.grade + '/' + r.room + '?', 'ลบ').then(function (ok) {
                  if (!ok) return;
                  callApi('grades.delete', { id: r.id }).then(function () { toast('ลบแล้ว', 'ok'); refresh(); })
                    .catch(function (e) { toast(e.message, 'error'); });
                });
              } }, '🗑')] : null));
        })))));
    }).catch(function (e) { clear(box).appendChild(errorBox(e)); });
  }
  return load();
}

registerPage('achievement', {
  render: function (root, ctx) {
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'สารสนเทศผลสัมฤทธิ์ทางการเรียน'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openGradeForm(); } }, '+ กรอกผลสัมฤทธิ์') : null));
    root.appendChild(h('p', { class: 'muted small' }, 'ร้อยละคำนวณจากนักเรียนที่มีผลการเรียน (ไม่นับ ร และ มส)'));
    var panel = achievementPanel(root, ctx, { compact: false });
    var status = ctx.user.isTeacher ? gradeEntryStatus(root, ctx) : null;
    return Promise.all([panel, status]);
  },
});

/* ปฏิทินกิจกรรม (กรอกผ่านหน้าเว็บ) */
var EVENT_TYPES = ['สอบ', 'แข่งขัน', 'ส่งงาน', 'กิจกรรม', 'ประชุม', 'วันหยุด', 'อื่นๆ'];
var EVENT_COLORS = { 'สอบ': '#C2410C', 'แข่งขัน': '#B45309', 'ส่งงาน': '#7C3AED', 'กิจกรรม': '#0B7A6E', 'ประชุม': '#2563EB', 'วันหยุด': '#6B7280', 'อื่นๆ': '#475569' };
var THAI_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
var WEEKDAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

function isoOf(y, m, d) {
  return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

function eventChip(e, onClick) {
  return h('button', { type: 'button', class: 'event-chip', style: { borderLeftColor: EVENT_COLORS[e.type] || '#475569' },
    title: e.type + ': ' + e.title, onclick: function (ev) { ev.stopPropagation(); onClick(e); } },
    h('span', { class: 'event-type', style: { color: EVENT_COLORS[e.type] || '#475569' } }, e.type), ' ', e.title);
}

function eventDateText(e) {
  return formatThaiDate(e.startDate) + (e.endDate !== e.startDate ? ' – ' + formatThaiDate(e.endDate) : '') + (e.time ? ' · ' + e.time : '');
}

function openEventDetail(e) {
  var m;
  m = openModal(e.title, h('div', null,
    h('div', { class: 'tags', style: { justifyContent: 'flex-start' } }, h('span', { class: 'tag', style: { background: EVENT_COLORS[e.type], color: '#fff' } }, e.type),
      e.visibility === 'เฉพาะครู' ? h('span', { class: 'tag' }, '🔒 เฉพาะครู') : null),
    h('p', null, '📅 ' + eventDateText(e)),
    e.place ? h('p', null, '📍 ' + e.place) : null,
    e.detail ? h('p', { class: 'news-body' }, e.detail) : null,
    e.canEdit ? h('div', { class: 'card-actions' },
      h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { m.close(); openEventForm(e); } }, '✎ แก้ไข'),
      h('button', { class: 'btn btn-danger btn-sm', onclick: function () {
        confirmDialog('ลบกิจกรรม "' + e.title + '"?', 'ลบ').then(function (ok) {
          if (ok) callApi('events.delete', { id: e.id }).then(function () { m.close(); toast('ลบแล้ว', 'ok'); refresh(); }).catch(function (er) { toast(er.message, 'error'); });
        });
      } }, '🗑 ลบ')) : null));
}

function openEventForm(existing, presetDate) {
  var e = existing || {};
  var title = h('input', { class: 'input', required: true, value: e.title || '', placeholder: 'เช่น สอบกลางภาค ม.1' });
  var type = selectEl(EVENT_TYPES, e.type || 'กิจกรรม');
  var start = h('input', { class: 'input', type: 'date', required: true, value: e.startDate || presetDate || todayIso() });
  var end = h('input', { class: 'input', type: 'date', value: e.endDate || e.startDate || presetDate || todayIso() });
  start.addEventListener('change', function () { if (!end.value || end.value < start.value) end.value = start.value; });
  var time = h('input', { class: 'input', value: e.time || '', placeholder: 'เช่น 08:30–12:00 (ไม่บังคับ)' });
  var place = h('input', { class: 'input', value: e.place || '', placeholder: 'ไม่บังคับ' });
  var detail = h('textarea', { class: 'input', rows: 3 });
  detail.value = e.detail || '';
  var vis = e.visibility || 'สาธารณะ';
  var visBox = h('div');
  var drawVis = function () {
    clear(visBox).appendChild(segmented([{ value: 'สาธารณะ', label: '🌐 สาธารณะ' }, { value: 'เฉพาะครู', label: '🔒 เฉพาะครู' }], vis,
      function (v) { vis = v; drawVis(); }));
  };
  drawVis();
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (ev) {
    ev.preventDefault();
    busy(submit, 'กำลังบันทึก…', callApi('events.save', { id: e.id, title: title.value.trim(), type: type.value, startDate: start.value,
      endDate: end.value || start.value, time: time.value, place: place.value, detail: detail.value, visibility: vis })
      .then(function () { m.close(); toast('บันทึกแล้ว', 'ok'); if (APP.page === 'calendar' || APP.page === 'home') refresh(); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่อกิจกรรม', title), field('ประเภท', type),
    h('div', { class: 'row-2' }, field('วันเริ่ม', start), field('วันสิ้นสุด', end)),
    field('เวลา', time), field('สถานที่', place), field('รายละเอียด', detail), field('ใครเห็นได้', visBox),
    h('div', { class: 'card-actions' }, submit));
  m = openModal(e.id ? 'แก้ไขกิจกรรม' : 'เพิ่มกิจกรรมในปฏิทิน', form);
}

registerPage('calendar', {
  render: function (root, ctx) {
    var now = new Date();
    // เก็บเดือนที่ดูอยู่ใน APP.params เพื่อให้ refresh() หลังบันทึกกลับมาที่เดือนเดิม
    var st = APP.params;
    if (st.y === undefined) { st.y = now.getFullYear(); st.m = now.getMonth(); }
    st.type = st.type || 'all';
    st.view = st.view || 'month';
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'ปฏิทินกิจกรรม'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openEventForm(); } }, '+ เพิ่มกิจกรรม') : null));
    var controls = h('div', { class: 'filters cal-controls', style: { margin: '14px 0' } });
    var body = h('div');
    root.appendChild(controls);
    root.appendChild(body);

    function load() {
      var first = new Date(st.y, st.m, 1);
      var lastDay = new Date(st.y, st.m + 1, 0).getDate();
      var from = isoOf(st.y, st.m, 1);
      var to = isoOf(st.y, st.m, lastDay);
      clear(controls);
      controls.appendChild(h('div', { class: 'cal-nav' },
        h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'เดือนก่อน', onclick: function () { st.m--; if (st.m < 0) { st.m = 11; st.y--; } load(); } }, '‹'),
        h('b', { class: 'cal-title' }, THAI_MONTHS_FULL[st.m] + ' ' + (st.y + 543)),
        h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'เดือนถัดไป', onclick: function () { st.m++; if (st.m > 11) { st.m = 0; st.y++; } load(); } }, '›'),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { st.y = now.getFullYear(); st.m = now.getMonth(); load(); } }, 'วันนี้')));
      controls.appendChild(selectEl([{ value: 'all', label: 'ทุกประเภท' }].concat(EVENT_TYPES), st.type, function (v) { st.type = v; load(); }, { 'aria-label': 'ประเภท' }));
      controls.appendChild(segmented([{ value: 'month', label: 'รายเดือน' }, { value: 'list', label: 'รายการ' }], st.view, function (v) { st.view = v; load(); }));
      clear(body).appendChild(loading());
      return callApi('events.list', { from: from, to: to, type: st.type }).then(function (events) {
        clear(body);
        if (st.view === 'list') {
          if (!events.length) { body.appendChild(emptyState('ไม่มีกิจกรรมในเดือนนี้')); return; }
          body.appendChild(h('div', { class: 'grid' }, events.map(function (e) {
            return h('article', { class: 'card event-row', onclick: function () { openEventDetail(e); }, tabindex: '0' },
              h('div', { class: 'event-date' }, eventDateText(e)),
              h('div', null, h('span', { class: 'tag', style: { background: EVENT_COLORS[e.type], color: '#fff' } }, e.type), ' ', h('b', null, e.title)),
              e.place ? h('div', { class: 'small muted' }, '📍 ' + e.place) : null);
          })));
          return;
        }
        var grid = h('div', { class: 'cal-grid', role: 'grid' });
        WEEKDAYS.forEach(function (w) { grid.appendChild(h('div', { class: 'cal-head' }, w)); });
        var lead = (first.getDay() + 6) % 7; // เริ่มวันจันทร์
        for (var i = 0; i < lead; i++) grid.appendChild(h('div', { class: 'cal-cell empty' }));
        var today = todayIso();
        for (var d = 1; d <= lastDay; d++) {
          var iso = isoOf(st.y, st.m, d);
          var todays = events.filter(function (e) { return e.startDate <= iso && e.endDate >= iso; });
          (function (iso, todays) {
            grid.appendChild(h('div', { class: 'cal-cell' + (iso === today ? ' today' : ''), role: 'gridcell',
              onclick: ctx.user.isTeacher ? function () { openEventForm(null, iso); } : null },
              h('div', { class: 'cal-day' }, String(d)),
              todays.map(function (e) { return eventChip(e, openEventDetail); })));
          })(iso, todays);
        }
        body.appendChild(h('div', { class: 'card cal-card' }, grid));
        body.appendChild(h('div', { class: 'legend', style: { marginTop: '10px' } }, EVENT_TYPES.map(function (t) {
          return h('span', { class: 'legend-item' }, h('i', { style: { background: EVENT_COLORS[t] } }), t);
        })));
        if (ctx.user.isTeacher) body.appendChild(h('p', { class: 'small muted' }, 'แตะที่วันในปฏิทินเพื่อเพิ่มกิจกรรมวันนั้น'));
      }).catch(function (e) { clear(body).appendChild(errorBox(e)); });
    }
    return load();
  },
});

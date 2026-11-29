/* การประชุมกลุ่มสาระ (เฉพาะครู) */
var MEETING_STATUS_COLORS = { 'รอประชุม': '#2563EB', 'รอรายงาน': '#B45309', 'ครบ': '#0B7A6E' };

function attachLink(label, url) {
  return url ? h('a', { class: 'btn btn-ghost btn-sm', href: url, target: '_blank', rel: 'noopener' }, label) : null;
}

function openMeetingForm(existing) {
  var m = existing || {};
  var date = h('input', { class: 'input', type: 'date', required: true, value: m.date || todayIso() });
  var no = h('input', { class: 'input', type: 'number', min: 1, value: m.no || '', placeholder: 'เว้นว่าง = ระบบเติมเลขถัดไป' });
  var time = h('input', { class: 'input', value: m.time || '', placeholder: 'เช่น 15:30 น.' });
  var place = h('input', { class: 'input', value: m.place || '', placeholder: 'เช่น ห้องกลุ่มสาระ' });
  var agenda = fileOrLinkField('application/pdf,image/*,.doc,.docx', true);
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var md;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', agenda.value().then(function (src) {
      return callApi('meetings.save', { id: m.id, date: date.value, no: no.value, time: time.value, place: place.value, agenda: src || undefined });
    }).then(function () { md.close(); toast('บันทึกแล้ว', 'ok'); refresh(); }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    h('div', { class: 'row-2' }, field('วันที่ประชุม', date), field('ครั้งที่', no)),
    h('div', { class: 'row-2' }, field('เวลา', time), field('สถานที่', place)),
    field(m.agendaUrl ? 'วาระการประชุม (แนบใหม่เพื่อแทนที่)' : 'วาระการประชุม', agenda.el),
    h('div', { class: 'card-actions' }, submit));
  md = openModal(m.id ? 'แก้ไขการประชุม' : 'สร้างการประชุม', form);
}

function openMinutesForm(m) {
  var kind = 'pdf';
  var kindBox = h('div');
  var drawKind = function () {
    clear(kindBox).appendChild(segmented([{ value: 'pdf', label: 'PDF' }, { value: 'doc', label: 'Word' }], kind, function (v) { kind = v; drawKind(); }));
  };
  drawKind();
  var src = fileOrLinkField('application/pdf,.doc,.docx', false);
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var md;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', src.value().then(function (s) {
      return callApi('meetings.minutes', Object.assign({ id: m.id, kind: kind }, s));
    }).then(function () { md.close(); toast('แนบรายงานแล้ว', 'ok'); refresh(); }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    h('p', { class: 'small muted' }, 'ระบบตั้งชื่อไฟล์ให้: รายงานการประชุมหมวดครั้งที่' + m.no + '-' + m.beYear + '(…)'),
    field('ชนิดไฟล์', kindBox), field('ไฟล์รายงานการประชุม', src.el), h('div', { class: 'card-actions' }, submit));
  md = openModal('แนบรายงานการประชุม ครั้งที่ ' + m.no + '/' + m.beYear, form);
}

function meetingCard(m) {
  var extra = h('input', { type: 'file', class: 'hidden', onchange: function (e) {
    var f = e.target.files[0];
    if (!f) return;
    fileToUpload(f).then(function (u) { return callApi('meetings.file', { id: m.id, upload: u }); })
      .then(function () { toast('เพิ่มเอกสารประกอบแล้ว', 'ok'); refresh(); }).catch(function (er) { toast(er.message, 'error'); });
  } });
  return h('article', { class: 'card meeting-card' },
    h('span', { class: 'badge', style: { background: MEETING_STATUS_COLORS[m.status], color: '#fff' } }, m.status),
    h('div', { class: 'meeting-no' }, 'ครั้งที่ ' + m.no + '/' + m.beYear),
    h('div', { class: 'small muted' }, formatThaiDate(m.date) + (m.time ? ' · ' + m.time : '') + (m.place ? ' · ' + m.place : '')),
    h('div', { class: 'meeting-files' },
      attachLink('📄 วาระ', m.agendaUrl), attachLink('📝 รายงาน (PDF)', m.minutesPdfUrl), attachLink('📝 รายงาน (Word)', m.minutesDocUrl),
      attachLink('📁 เอกสารประกอบ', m.folderUrl)),
    (m.canEdit || m.canMinutes) ? h('div', { class: 'card-actions', style: { flexWrap: 'wrap' } },
      m.canMinutes ? h('button', { class: 'btn btn-sm', onclick: function () { openMinutesForm(m); } }, '📝 แนบรายงาน') : null,
      h('label', { class: 'btn btn-ghost btn-sm' }, '+ เอกสารประกอบ', extra),
      m.canEdit ? h('button', { class: 'icon-btn', title: 'แก้ไข', 'aria-label': 'แก้ไขการประชุมครั้งที่ ' + m.no, onclick: function () { openMeetingForm(m); } }, '✎') : null,
      m.canEdit ? h('button', { class: 'icon-btn', title: 'ลบ', 'aria-label': 'ลบการประชุมครั้งที่ ' + m.no, onclick: function () {
        confirmDialog('ลบการประชุมครั้งที่ ' + m.no + '/' + m.beYear + '? (ไฟล์ใน Drive ไม่ถูกลบ)', 'ลบ').then(function (ok) {
          if (ok) callApi('meetings.delete', { id: m.id }).then(function () { toast('ลบแล้ว', 'ok'); refresh(); }).catch(function (er) { toast(er.message, 'error'); });
        });
      } }, '🗑') : null) : null);
}

registerPage('meetings', {
  render: function (root, ctx) {
    var p = APP.params;
    var head = h('div', { class: 'page-title' }, h('h1', null, 'การประชุมกลุ่มสาระ'));
    root.appendChild(head);
    var bar = h('div', { class: 'filters', style: { margin: '14px 0' } });
    var list = h('div', { class: 'grid grid-2' }, loading());
    root.appendChild(bar);
    root.appendChild(list);
    return callApi('meetings.list', { year: p.year }).then(function (d) {
      if (d.canCreate) head.appendChild(h('button', { class: 'btn btn-accent', onclick: function () { openMeetingForm(); } }, '+ สร้างการประชุม'));
      if (d.years.length) bar.appendChild(selectEl(d.years.map(function (y) { return { value: y, label: 'ปี พ.ศ. ' + y }; }), d.year,
        function (v) { p.year = Number(v); refresh(); }, { 'aria-label': 'ปี พ.ศ.' }));
      bar.appendChild(h('span', { class: 'small muted' }, 'หัวหน้ากลุ่มสาระสร้างการประชุม/แนบวาระ · เลขาแนบรายงาน'));
      clear(list);
      if (!d.items.length) list.appendChild(emptyState('ยังไม่มีการประชุม'));
      d.items.forEach(function (m) { list.appendChild(meetingCard(m)); });
    });
  },
});

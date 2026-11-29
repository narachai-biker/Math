/* อบรมและเกียรติบัตร (การ์ดใช้ร่วมกับหน้าแรก) */
function dateRange(t) {
  if (!t.startDate) return 'ไม่ระบุวันที่';
  return formatThaiDate(t.startDate) + (t.endDate && t.endDate !== t.startDate ? ' – ' + formatThaiDate(t.endDate) : '');
}

function trainingCard(t, ctx) {
  return h('article', { class: 'card' },
    h('span', { class: 'badge teal' }, 'ลำดับ ' + t.seq),
    h('div', { class: 'title', style: { fontWeight: 500, paddingRight: '72px' } }, '🎓 ', t.title),
    h('div', { class: 'meta small muted' }, dateRange(t), t.hours ? ' · ' + t.hours + ' ชั่วโมง' : '',
      t.organizer ? ' · ' + t.organizer : ''),
    h('div', { class: 'people', style: { marginTop: '8px' } }, t.participants.map(function (p) {
      var inner = [h('span', { class: 'avatar' }, initials(p.name)), p.name];
      return h('span', { class: 'person' }, p.url
        ? h('a', { href: '#', title: 'เปิดเกียรติบัตร', onclick: function (e) { e.preventDefault(); openFile('cert', t.id, p.key); } }, inner, ' 📎')
        : inner);
    })),
    t.folderUrl ? h('a', { class: 'folder-link small', href: t.folderUrl, target: '_blank', rel: 'noopener' }, '📁 เปิดโฟลเดอร์เกียรติบัตร') : null);
}

/** เลือกแนบเกียรติบัตรเป็นไฟล์ หรือวางลิงก์ที่ผู้จัดส่งมา */
function certSourceField() {
  var mode = 'upload';
  var picker = filePicker('application/pdf,image/*', 'แตะเพื่อถ่ายรูปหรือเลือกไฟล์เกียรติบัตร');
  var link = h('input', { class: 'input', type: 'url', placeholder: 'https://… (ลิงก์เกียรติบัตรจากผู้จัด)', 'aria-label': 'ลิงก์เกียรติบัตร' });
  var box = h('div');
  var draw = function () {
    clear(box).appendChild(segmented([{ value: 'upload', label: '📎 อัปโหลดไฟล์' }, { value: 'link', label: '🔗 วางลิงก์' }], mode,
      function (v) { mode = v; draw(); }));
    box.appendChild(h('div', { style: { marginTop: '8px' } }, mode === 'upload' ? picker.el : link));
  };
  draw();
  return {
    el: box,
    /** คืน Promise ของ {upload} หรือ {url}; reject ถ้ายังไม่ได้แนบ */
    value: function () {
      if (mode === 'link') {
        var u = link.value.trim();
        if (!/^https:\/\//i.test(u)) return Promise.reject(new Error('กรุณาวางลิงก์ที่ขึ้นต้นด้วย https://'));
        return Promise.resolve({ url: u });
      }
      if (!picker.file()) return Promise.reject(new Error('กรุณาแนบเกียรติบัตรหรือวางลิงก์'));
      return fileToUpload(picker.file()).then(function (up) { return { upload: up }; });
    },
  };
}

function joinedBy(t, email) {
  return t.participants.some(function (p) { return p.email === email; });
}

/** ฟอร์มบันทึกการอบรม (เรียกจากปุ่มลอยได้ทุกหน้า) */
function openTrainingForm() {
  var title = h('input', { class: 'input', required: true, placeholder: 'เช่น อบรมเชิงปฏิบัติการด้านคณิตศาสตร์' });
  var organizer = h('input', { class: 'input', placeholder: 'เช่น สพม.สุพรรณบุรี, สสวท.' });
  var place = h('input', { class: 'input', placeholder: 'สถานที่ หรือ "ออนไลน์"' });
  var start = h('input', { class: 'input', type: 'date', required: true, value: todayIso() });
  var end = h('input', { class: 'input', type: 'date', value: todayIso() });
  start.addEventListener('change', function () { if (!end.value || end.value < start.value) end.value = start.value; });
  var hours = h('input', { class: 'input', type: 'number', min: 0, step: 0.5, inputmode: 'decimal', placeholder: 'เช่น 6' });
  var vis = 'สาธารณะ';
  var visSeg = h('div');
  var drawVis = function () {
    clear(visSeg).appendChild(segmented([{ value: 'สาธารณะ', label: '🌐 สาธารณะ' }, { value: 'เฉพาะครู', label: '🔒 เฉพาะครู' }], vis,
      function (v) { vis = v; drawVis(); }));
  };
  drawVis();
  var cert = certSourceField();
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var job = cert.value().then(function (src) {
      return callApi('trainings.create', Object.assign({ title: title.value.trim(), organizer: organizer.value.trim(), place: place.value.trim(),
        startDate: start.value, endDate: end.value || start.value, hours: Number(hours.value) || 0, visibility: vis }, src));
    });
    busy(submit, 'กำลังอัปโหลด…', job.then(function () {
      m.close();
      toast('บันทึกแล้ว', 'ok');
      if (APP.page === 'trainings' || APP.page === 'my' || APP.page === 'home') refresh();
    }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่อเรื่อง', title), field('หน่วยงานผู้จัด', organizer), field('สถานที่', place),
    h('div', { class: 'row-2' }, field('วันเริ่ม', start), field('วันสิ้นสุด', end)),
    field('จำนวนชั่วโมง', hours), field('เกียรติบัตร', cert.el), field('ใครเห็นเกียรติบัตรได้', visSeg),
    h('div', { class: 'notice small', style: { marginBottom: '12px' } }, 'ถ้าเพื่อนครูไปอบรมเรื่องเดียวกันและบันทึกไว้แล้ว ให้กด "ฉันเข้าร่วมด้วย" ที่รายการนั้นแทน ไม่ต้องสร้างใหม่'),
    h('div', { class: 'card-actions' }, submit));
  m = openModal('บันทึกการอบรม / เกียรติบัตร', form);
}

function openTrainingEdit(t) {
  var title = h('input', { class: 'input', required: true, value: t.title });
  var organizer = h('input', { class: 'input', value: t.organizer || '' });
  var place = h('input', { class: 'input', value: t.place || '' });
  var start = h('input', { class: 'input', type: 'date', required: true, value: t.startDate || '' });
  var end = h('input', { class: 'input', type: 'date', value: t.endDate || t.startDate || '' });
  var hours = h('input', { class: 'input', type: 'number', min: 0, step: 0.5, value: t.hours === '' ? '' : t.hours });
  var submit = h('button', { class: 'btn', type: 'submit' }, 'บันทึกการแก้ไข');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', callApi('trainings.update', { id: t.id, title: title.value, organizer: organizer.value, place: place.value,
      startDate: start.value, endDate: end.value || start.value, hours: hours.value })
      .then(function () { m.close(); toast('บันทึกแล้ว', 'ok'); refresh(); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่อเรื่อง', title), field('หน่วยงานผู้จัด', organizer), field('สถานที่', place),
    h('div', { class: 'row-2' }, field('วันเริ่ม', start), field('วันสิ้นสุด', end)), field('จำนวนชั่วโมง', hours),
    h('div', { class: 'card-actions' }, submit));
  m = openModal('แก้ไขรายละเอียดการอบรม', form);
}

function trainingActions(t, ctx) {
  var mine = joinedBy(t, ctx.user.email);
  var act = function (fn) { return function () { fn().then(function () { toast('บันทึกแล้ว', 'ok'); refresh(); }).catch(function (e) { toast(e.message, 'error'); }); }; };
  return h('div', { class: 'card-actions', style: { marginTop: '10px', flexWrap: 'wrap' } },
    t.canEdit ? h('button', { class: 'icon-btn', title: 'แก้ไขรายละเอียด', 'aria-label': 'แก้ไข ' + t.title, onclick: function () { openTrainingEdit(t); } }, '✎') : null,
    t.canEdit ? h('button', { class: 'icon-btn', title: 'ลบรายการนี้', 'aria-label': 'ลบ ' + t.title, onclick: function () {
      confirmDialog('ลบการอบรม "' + t.title + '" และเกียรติบัตรที่แนบผ่านเว็บทั้งหมด?', 'ลบ').then(function (ok) {
        if (ok) act(function () { return callApi('trainings.delete', { id: t.id }); })();
      });
    } }, '🗑') : null,
    mine ? h('button', { class: 'btn btn-ghost btn-sm', onclick: function () {
      confirmDialog('ถอนชื่อของคุณออกจาก "' + t.title + '"? (ไฟล์เกียรติบัตรของคุณจะถูกย้ายลงถังขยะ)', 'ถอนชื่อ').then(function (ok) {
        if (ok) act(function () { return callApi('trainings.leave', { trainingId: t.id }); })();
      });
    } }, 'ถอนชื่อ') : null,
    h('button', { class: 'btn btn-sm ' + (mine ? 'btn-ghost' : ''), onclick: function () { openJoinForm(t); } },
      mine ? 'เปลี่ยนเกียรติบัตรของฉัน' : '✋ ฉันเข้าร่วมด้วย'));
}

function openJoinForm(t) {
  var vis = 'สาธารณะ';
  var visSeg = h('div');
  var drawVis = function () {
    clear(visSeg).appendChild(segmented([{ value: 'สาธารณะ', label: '🌐 สาธารณะ' }, { value: 'เฉพาะครู', label: '🔒 เฉพาะครู' }], vis,
      function (v) { vis = v; drawVis(); }));
  };
  drawVis();
  var cert = certSourceField();
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', cert.value().then(function (src) {
      return callApi('trainings.join', Object.assign({ trainingId: t.id, visibility: vis }, src));
    }).then(function () { m.close(); toast('บันทึกแล้ว', 'ok'); refresh(); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } },
    h('p', null, h('b', null, t.title), h('br'), h('span', { class: 'small muted' }, dateRange(t))),
    field('เกียรติบัตรของฉัน', cert.el), field('ใครเห็นเกียรติบัตรได้', visSeg),
    h('div', { class: 'card-actions' }, submit));
  m = openModal('ฉันเข้าร่วมด้วย', form);
}

registerPage('trainings', {
  render: function (root, ctx) {
    var p = Object.assign({ yearType: 'academic', year: '', q: '' }, ctx.params);
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'การอบรมและเกียรติบัตร'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: openTrainingForm }, '+ บันทึกการอบรม') : null));
    var controls = h('div', { class: 'filters', style: { margin: '14px 0' } });
    var summaryBox = h('div');
    var list = h('div', { class: 'grid grid-2' });
    root.appendChild(controls);
    root.appendChild(summaryBox);
    root.appendChild(h('div', { class: 'section' }, h('h2', null, 'รายการอบรม'), list));

    function load() {
      clear(list).appendChild(loading());
      return callApi('trainings.list', p).then(function (data) {
        clear(controls);
        controls.appendChild(segmented([{ value: 'academic', label: 'ปีการศึกษา' }, { value: 'fiscal', label: 'ปีงบประมาณ' }], p.yearType,
          function (v) { p.yearType = v; p.year = ''; load(); }));
        controls.appendChild(selectEl([{ value: '', label: 'ทุกปี' }].concat(data.years.map(function (y) { return { value: y, label: String(y) }; })),
          p.year, function (v) { p.year = v; load(); }, { 'aria-label': 'ปี' }));
        var q = h('input', { class: 'input', type: 'search', value: p.q, placeholder: 'ค้นหาชื่อการอบรม/ผู้จัด', style: { flex: '2 1 220px', width: 'auto' } });
        q.addEventListener('change', function () { p.q = q.value; load(); });
        controls.appendChild(q);

        clear(summaryBox);
        if (data.summary) {
          var yearLabel = (data.yearType === 'fiscal' ? 'ปีงบประมาณ ' : 'ปีการศึกษา ') + (data.summaryYear || '–');
          summaryBox.appendChild(h('div', { class: 'card' },
            h('div', { class: 'chart-card-head' }, h('h3', null, 'สรุปชั่วโมงอบรม ' + yearLabel), h('span', { class: 'small muted' }, '🔒 เห็นเฉพาะครู')),
            data.summary.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
              h('thead', null, h('tr', null, h('th', null, 'ครู'), h('th', { class: 'num' }, 'จำนวนครั้ง'), h('th', { class: 'num' }, 'ชั่วโมงรวม'))),
              h('tbody', null, data.summary.map(function (s) {
                return h('tr', null, h('td', null, s.name), h('td', { class: 'num' }, s.count), h('td', { class: 'num' }, s.hours));
              })))) : h('p', { class: 'muted' }, 'ยังไม่มีข้อมูลในปีนี้')));
        }

        clear(list);
        if (!data.items.length) { list.appendChild(emptyState('ยังไม่มีการบันทึกการอบรม')); return; }
        data.items.forEach(function (t) {
          var card = trainingCard(t, ctx);
          if (ctx.user.isTeacher) card.appendChild(trainingActions(t, ctx));
          list.appendChild(card);
        });
      }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
    }
    return load();
  },
});

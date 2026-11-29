/* คลังเอกสาร (การ์ดเอกสารและการเปิดไฟล์ใช้ร่วมกับหน้าอื่น) */
function openFile(kind, id, who) {
  var win = window.open('', '_blank');
  return callApi('file.open', { kind: kind, id: id, key: who || undefined }).then(function (r) {
    if (!/^https?:\/\//i.test(r.url)) throw new Error('ลิงก์ไม่ถูกต้อง');
    if (win) win.location.href = r.url; else window.open(r.url, '_blank');
  }).catch(function (e) {
    if (win) win.close();
    toast(e.message, 'error');
  });
}

function docCard(d, ctx, onChanged) {
  var meta = [d.subject, d.grade, d.year ? 'ปี ' + d.year : ''].filter(String).join(' · ');
  return h('article', { class: 'card item-card', tabindex: '0', role: 'link',
    onclick: function () { openFile('doc', d.id); },
    onkeydown: function (e) { if (e.key === 'Enter') openFile('doc', d.id); } },
    h('span', { class: 'badge' }, d.category),
    h('div', { class: 'title' }, '📄 ', d.title),
    meta ? h('div', { class: 'meta' }, meta) : null,
    h('div', { class: 'meta' }, d.ownerName, d.createdAt ? ' · ' + formatThaiDate(d.createdAt) : '',
      d.visibility === 'เฉพาะครู' ? h('span', { class: 'lock' }, ' · 🔒 เฉพาะครู') : null));
}

var GRADE_LEVELS = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];

function docCardWithActions(d, ctx) {
  var card = docCard(d, ctx);
  if (d.canEdit) {
    card.appendChild(h('div', { class: 'card-actions', onclick: function (e) { e.stopPropagation(); } },
      h('button', { class: 'icon-btn', title: 'แก้ไข', 'aria-label': 'แก้ไข ' + d.title, onclick: function () { openDocForm(d); } }, '✎'),
      h('button', { class: 'icon-btn', title: 'ลบ', 'aria-label': 'ลบ ' + d.title, onclick: function () {
        confirmDialog('ลบ "' + d.title + '" ออกจากคลังเอกสาร? (ไฟล์ใน Drive ไม่ถูกลบ)', 'ลบ').then(function (ok) {
          if (!ok) return;
          callApi('docs.delete', { id: d.id }).then(function () { toast('ลบแล้ว', 'ok'); refresh(); })
            .catch(function (e) { toast(e.message, 'error'); });
        });
      } }, '🗑')));
  }
  return card;
}

/** ฟอร์มเพิ่ม/แก้เอกสาร (เรียกจากปุ่มลอยได้ทุกหน้า) */
function openDocForm(existing) {
  var d = existing || {};
  var title = h('input', { class: 'input', value: d.title || '', required: true, placeholder: 'เช่น แผนการจัดการเรียนรู้ ค21101 หน่วยที่ 1' });
  var category = selectEl(APP.categories, d.category || APP.categories[0]);
  var subject = h('input', { class: 'input', value: d.subject || '', placeholder: 'เช่น คณิตศาสตร์พื้นฐาน / ค21101' });
  var grade = selectEl([{ value: '', label: 'ไม่ระบุ' }].concat(GRADE_LEVELS), d.grade || '');
  var term = selectEl([{ value: '', label: 'ไม่ระบุ' }, { value: 1, label: '1' }, { value: 2, label: '2' }], d.term || '');
  var year = h('input', { class: 'input', type: 'number', min: 2500, max: 2700, value: d.year || APP.settings.currentYear });
  var vis = d.visibility || 'เฉพาะครู';
  var visSeg = h('div');
  var drawVis = function () {
    clear(visSeg).appendChild(segmented([{ value: 'เฉพาะครู', label: '🔒 เฉพาะครู' }, { value: 'สาธารณะ', label: '🌐 สาธารณะ' }], vis,
      function (v) { vis = v; drawVis(); }));
  };
  drawVis();
  var mode = d.id ? 'keep' : 'upload';
  var picker = filePicker('application/pdf,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx', 'แตะเพื่อเลือกไฟล์');
  var link = h('input', { class: 'input', type: 'url', placeholder: 'https://drive.google.com/...', value: d.id ? d.url : '' });
  var sourceBox = h('div');
  var modes = [{ value: 'upload', label: 'อัปโหลดไฟล์' }, { value: 'link', label: 'วางลิงก์ Drive' }];
  if (d.id) modes.unshift({ value: 'keep', label: 'ใช้ไฟล์เดิม' });
  var drawSource = function () {
    clear(sourceBox).appendChild(segmented(modes, mode, function (v) { mode = v; drawSource(); }));
    if (mode === 'upload') sourceBox.appendChild(h('div', { style: { marginTop: '8px' } }, picker.el));
    if (mode === 'link') sourceBox.appendChild(h('div', { style: { marginTop: '8px' } }, link));
  };
  drawSource();
  var submit = h('button', { class: 'btn', type: 'submit' }, d.id ? 'บันทึกการแก้ไข' : 'เพิ่มเอกสาร');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var payload = { id: d.id, title: title.value.trim(), category: category.value, subject: subject.value.trim(),
      grade: grade.value, term: term.value, year: year.value, visibility: vis };
    var job;
    if (mode === 'upload') {
      if (!picker.file()) { toast('กรุณาเลือกไฟล์', 'error'); return; }
      job = fileToUpload(picker.file()).then(function (u) { payload.upload = u; return callApi('docs.save', payload); });
    } else {
      if (mode === 'link') {
        if (!link.value.trim()) { toast('กรุณาใส่ลิงก์', 'error'); return; }
        payload.url = link.value.trim();
      }
      job = callApi('docs.save', payload);
    }
    busy(submit, 'กำลังบันทึก…', job.then(function () {
      m.close();
      toast('บันทึกแล้ว', 'ok');
      if (APP.page === 'docs' || APP.page === 'my' || APP.page === 'home') refresh();
    }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่อเอกสาร', title), field('หมวด', category), field('วิชา', subject),
    h('div', { class: 'row-2' }, field('ระดับชั้น', grade), field('ภาคเรียน', term)),
    field('ปีการศึกษา', year), field('ใครเห็นได้', visSeg), field('ไฟล์', sourceBox),
    h('div', { class: 'card-actions' }, submit));
  m = openModal(d.id ? 'แก้ไขเอกสาร' : 'เพิ่มเอกสาร', form);
}

registerPage('docs', {
  render: function (root, ctx) {
    var p = Object.assign({ q: '', category: 'all', subject: 'all', grade: 'all', year: 'all', owner: 'all', sort: 'new' }, ctx.params);
    delete p.focusSearch;
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'คลังเอกสารวิชาการ'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openDocForm(); } }, '+ เพิ่มเอกสาร') : null));
    var q = h('input', { class: 'input', type: 'search', value: p.q, placeholder: 'ค้นหาชื่อเอกสาร วิชา ชั้น ปี หรือชื่อครู…', 'aria-label': 'ค้นหาเอกสาร' });
    var catBar = h('div', { style: { margin: '12px 0' } });
    var filterRow = h('div', { class: 'filters' });
    var info = h('div', { class: 'small muted', style: { margin: '10px 0' } });
    var list = h('div', { class: 'grid grid-4' });
    var trainingHint = h('div');
    root.appendChild(h('div', { style: { marginTop: '14px' } }, q));
    root.appendChild(catBar);
    root.appendChild(filterRow);
    root.appendChild(info);
    root.appendChild(trainingHint);
    root.appendChild(list);

    function load() {
      clear(list).appendChild(loading());
      var req = Object.assign({}, p);
      return callApi('docs.list', req).then(function (data) {
        var f = data.facets;
        clear(catBar).appendChild(chips([{ value: 'all', label: 'ทั้งหมด' }].concat(ctx.categories.map(function (c) { return { value: c, label: c }; })),
          p.category, function (v) { p.category = v; load(); }));
        clear(filterRow);
        filterRow.appendChild(selectEl([{ value: 'all', label: 'ทุกวิชา' }].concat(f.subjects), p.subject, function (v) { p.subject = v; load(); }, { 'aria-label': 'วิชา' }));
        filterRow.appendChild(selectEl([{ value: 'all', label: 'ทุกชั้น' }].concat(f.grades), p.grade, function (v) { p.grade = v; load(); }, { 'aria-label': 'ชั้น' }));
        filterRow.appendChild(selectEl([{ value: 'all', label: 'ทุกปี' }].concat(f.years), p.year, function (v) { p.year = v; load(); }, { 'aria-label': 'ปีการศึกษา' }));
        filterRow.appendChild(selectEl([{ value: 'all', label: 'ครูทุกคน' }].concat(f.owners.map(function (o) { return { value: o.email, label: o.name }; })),
          p.owner, function (v) { p.owner = v; load(); }, { 'aria-label': 'เจ้าของ' }));
        filterRow.appendChild(segmented([{ value: 'new', label: 'ใหม่สุด' }, { value: 'popular', label: 'เปิดบ่อยสุด' }], p.sort,
          function (v) { p.sort = v; load(); }));
        info.textContent = 'พบ ' + data.items.length + ' จาก ' + data.total + ' รายการ' + (ctx.user.isTeacher ? '' : ' (แสดงเฉพาะเอกสารสาธารณะ)');
        clear(list);
        if (!data.items.length) list.appendChild(emptyState('ไม่พบเอกสารที่ตรงกับการค้นหา'));
        data.items.forEach(function (d) { list.appendChild(docCardWithActions(d, ctx)); });
      }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
    }

    function trainingMatches() {
      clear(trainingHint);
      if (!p.q) return;
      callApi('search.hints', { q: p.q }).then(function (hn) {
        var parts = [['news', 'ข่าว', hn.news], ['works', 'ผลงาน', hn.works], ['awards', 'รางวัล', hn.awards], ['trainings', 'อบรม', hn.trainings]]
          .filter(function (x) { return x[2]; });
        if (!parts.length) return;
        trainingHint.appendChild(h('div', { class: 'notice', style: { marginBottom: '10px' } }, 'พบในส่วนอื่นด้วย: ', parts.map(function (x, i) {
          return [i ? ' · ' : '', h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go(x[0], { q: p.q }); } }, x[1] + ' ' + x[2])];
        })));
      }).catch(function () {});
    }

    q.addEventListener('input', debounce(function () { p.q = q.value; load(); trainingMatches(); }, 350));
    if (ctx.params.focusSearch) setTimeout(function () { q.focus(); }, 50);
    trainingMatches();
    return load();
  },
});

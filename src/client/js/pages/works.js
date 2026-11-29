/* ผลงานและนวัตกรรมครู */
var WORK_TYPES = ['สื่อการสอน', 'นวัตกรรม', 'วิจัยในชั้นเรียน', 'โครงงาน', 'อื่นๆ'];

function workCard(w, ctx) {
  return h('article', { class: 'card item-card', tabindex: '0', role: 'link',
    onclick: function () { if (/^https?:\/\//.test(w.url)) window.open(w.url, '_blank', 'noopener'); },
    onkeydown: function (e) { if (e.key === 'Enter' && /^https?:\/\//.test(w.url)) window.open(w.url, '_blank', 'noopener'); } },
    h('span', { class: 'badge' }, w.type),
    h('div', { class: 'title' }, '💡 ', w.title),
    w.description ? h('div', { class: 'small', style: { color: 'var(--ink)' } }, w.description) : null,
    h('div', { class: 'meta' }, w.ownerName + (w.year ? ' · ปี ' + w.year : ''), w.visibility === 'เฉพาะครู' ? h('span', { class: 'lock' }, ' · 🔒') : null),
    ownerActions(w, function () { openWorkForm(w); }, 'works.delete', w.title));
}

function openWorkForm(existing) {
  var w = existing || {};
  var title = h('input', { class: 'input', required: true, value: w.title || '', placeholder: 'ชื่อผลงาน' });
  var type = selectEl(WORK_TYPES, w.type || 'สื่อการสอน');
  var desc = h('textarea', { class: 'input', rows: 3, placeholder: 'อธิบายสั้น ๆ ใช้กับชั้นไหน เรื่องอะไร' });
  desc.value = w.description || '';
  var year = h('input', { class: 'input', type: 'number', min: 2500, max: 2700, value: w.year || APP.settings.currentYear });
  var src = fileOrLinkField('application/pdf,image/*,.doc,.docx,.ppt,.pptx', !!w.id);
  var vis = visibilityField(w.visibility);
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', src.value().then(function (s) {
      return callApi('works.save', Object.assign({ id: w.id, title: title.value.trim(), type: type.value, description: desc.value,
        year: year.value, visibility: vis.value() }, s || {}));
    }).then(function () { m.close(); toast('บันทึกแล้ว', 'ok'); if (APP.page === 'works' || APP.page === 'staff') refresh(); else go('works'); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่อผลงาน', title), field('ประเภท', type), field('คำอธิบาย', desc), field('ปีการศึกษา', year),
    field(w.id ? 'ไฟล์หรือลิงก์ (ไม่เปลี่ยนก็ได้)' : 'ไฟล์หรือลิงก์ผลงาน', src.el), field('ใครเห็นได้', vis.el),
    h('div', { class: 'card-actions' }, submit));
  m = openModal(w.id ? 'แก้ไขผลงาน' : 'บันทึกผลงาน/นวัตกรรม', form);
}

registerPage('works', {
  render: function (root, ctx) {
    var p = { type: 'all', year: 'all', q: ctx.params.q || '' };
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'ผลงานและนวัตกรรมครู'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openWorkForm(); } }, '+ บันทึกผลงาน') : null));
    var bar = h('div', { style: { margin: '14px 0' } });
    var list = h('div', { class: 'grid grid-4' });
    root.appendChild(bar);
    root.appendChild(list);
    if (p.q) root.insertBefore(h('div', { class: 'notice', style: { margin: '10px 0' } }, 'ผลการค้นหา "' + p.q + '" · ',
      h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('works'); } }, 'ล้างการค้นหา ✕')), list);
    function load() {
      clear(list).appendChild(loading());
      return callApi('works.list', p).then(function (items) {
        clear(bar).appendChild(chips([{ value: 'all', label: 'ทั้งหมด' }].concat(WORK_TYPES.map(function (t) { return { value: t, label: t }; })),
          p.type, function (v) { p.type = v; load(); }));
        clear(list);
        if (!items.length) list.appendChild(emptyState('ยังไม่มีผลงานในหมวดนี้'));
        items.forEach(function (w) { list.appendChild(workCard(w, ctx)); });
      }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
    }
    return load();
  },
});

/* ข่าวและประกาศ */
var NEWS_CATEGORIES = ['กิจกรรม', 'โครงการ', 'แข่งขัน', 'ทุน', 'ประกาศ'];

function newsUrl(id) {
  var base = APP.settings.webAppUrl || '';
  return base ? base + (base.indexOf('?') >= 0 ? '&' : '?') + 'page=news&id=' + encodeURIComponent(id) : '';
}

function newsCard(n, ctx) {
  return h('article', { class: 'card item-card news-card', tabindex: '0', role: 'link',
    onclick: function () { ctx.go('news', { id: n.id }); },
    onkeydown: function (e) { if (e.key === 'Enter') ctx.go('news', { id: n.id }); } },
    n.coverUrl ? h('img', { class: 'news-cover', src: n.coverUrl.replace(/&sz=w\d+$/, '&sz=w600'), alt: '', loading: 'lazy',
      onerror: function (e) { e.target.remove(); } }) : h('div', { class: 'news-cover placeholder' }, '📰'),
    h('span', { class: 'badge' }, n.category),
    h('div', { class: 'title' }, n.isPinned ? '📌 ' : '', n.title),
    h('div', { class: 'meta' }, formatThaiDate(n.createdAt) + ' · ' + n.authorName,
      n.visibility === 'เฉพาะครู' ? h('span', { class: 'lock' }, ' · 🔒 เฉพาะครู') : null));
}

function openNewsForm(existing) {
  var n = existing || {};
  var title = h('input', { class: 'input', required: true, value: n.title || '', placeholder: 'หัวข้อข่าว' });
  var category = selectEl(NEWS_CATEGORIES, n.category || 'กิจกรรม');
  var body = h('textarea', { class: 'input', rows: 8, placeholder: 'รายละเอียดข่าว' });
  body.value = n.body || '';
  var vis = n.visibility || 'สาธารณะ';
  var visBox = h('div');
  var drawVis = function () {
    clear(visBox).appendChild(segmented([{ value: 'สาธารณะ', label: '🌐 สาธารณะ' }, { value: 'เฉพาะครู', label: '🔒 เฉพาะครู' }], vis,
      function (v) { vis = v; drawVis(); }));
  };
  drawVis();
  var cover = filePicker('image/*', n.coverUrl ? 'แตะเพื่อเปลี่ยนภาพปก' : 'แตะเพื่อเลือกหรือถ่ายภาพปก', 'รูปภาพ ไม่เกิน 20 MB (ไม่บังคับ)');
  var pinBox = null;
  var pinned = null;
  var pinUntil = null;
  if (APP.user.isAdmin) {
    pinned = h('input', { type: 'checkbox' });
    pinned.checked = !!n.pinned;
    pinUntil = h('input', { class: 'input', type: 'date', value: n.pinnedUntil || '' });
    pinBox = h('div', { class: 'field' }, h('label', null, 'ปักหมุดข่าวด่วน (แอดมิน)'),
      h('label', { class: 'check' }, pinned, 'ปักหมุดไว้บนสุดและแสดงในสไลด์หน้าแรก'),
      h('div', { class: 'hint' }, 'ปักหมุดถึงวันที่ (เว้นว่าง = ไม่มีวันหมด)'), pinUntil);
  }
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, n.id ? 'บันทึกการแก้ไข' : 'โพสต์ข่าว');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var payload = { id: n.id, title: title.value.trim(), category: category.value, body: body.value, visibility: vis };
    if (pinned) { payload.pinned = pinned.checked; payload.pinnedUntil = pinUntil.value; }
    var job = cover.file()
      ? resizeImage(cover.file(), 1600, 0.85).then(function (u) { payload.cover = u; return callApi('news.save', payload); })
      : callApi('news.save', payload);
    busy(submit, 'กำลังบันทึก…', job.then(function (saved) {
      m.close();
      toast('บันทึกแล้ว', 'ok');
      go('news', { id: saved.id });
    }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('หัวข้อ', title), field('หมวด', category), field('เนื้อหา', body), field('ภาพปก', cover.el),
    field('ใครเห็นได้', visBox), pinBox, h('div', { class: 'card-actions' }, submit));
  m = openModal(n.id ? 'แก้ไขข่าว' : 'เขียนข่าว/ประกาศ', form);
}

function renderNewsDetail(root, ctx, id) {
  root.appendChild(h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('news'); } }, '← ข่าวทั้งหมด'));
  return callApi('news.get', { id: id }).then(function (n) {
    var share = newsUrl(n.id);
    root.appendChild(h('article', { class: 'card news-detail', style: { marginTop: '12px' } },
      n.coverUrl ? h('img', { class: 'news-detail-cover', src: n.coverUrl, alt: '', onerror: function (e) { e.target.remove(); } }) : null,
      h('div', { class: 'tags', style: { justifyContent: 'flex-start' } }, h('span', { class: 'tag' }, n.category),
        n.isPinned ? h('span', { class: 'tag' }, '📌 ปักหมุด') : null, n.visibility === 'เฉพาะครู' ? h('span', { class: 'tag' }, '🔒 เฉพาะครู') : null),
      h('h1', { class: 'staff-title' }, n.title),
      h('div', { class: 'small muted' }, formatThaiDate(n.createdAt) + ' · ' + n.authorName + (n.updatedAt ? ' · แก้ไข ' + formatThaiDate(n.updatedAt) : '')),
      h('div', { class: 'news-body' }, n.body),
      h('div', { class: 'card-actions', style: { marginTop: '16px', flexWrap: 'wrap' } },
        share ? h('button', { class: 'btn btn-ghost btn-sm', onclick: function () {
          (navigator.clipboard ? navigator.clipboard.writeText(share) : Promise.reject()).then(function () { toast('คัดลอกลิงก์ข่าวแล้ว', 'ok'); })
            .catch(function () { window.prompt('คัดลอกลิงก์ข่าว', share); });
        } }, '🔗 คัดลอกลิงก์') : null,
        n.canEdit ? h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { openNewsForm(n); } }, '✎ แก้ไข') : null,
        n.canEdit ? h('button', { class: 'btn btn-danger btn-sm', onclick: function () {
          confirmDialog('ลบข่าว "' + n.title + '"?', 'ลบ').then(function (ok) {
            if (ok) callApi('news.delete', { id: n.id }).then(function () { toast('ลบแล้ว', 'ok'); ctx.go('news'); }).catch(function (e) { toast(e.message, 'error'); });
          });
        } }, '🗑 ลบ') : null)));
  });
}

registerPage('news', {
  render: function (root, ctx) {
    if (ctx.params.id) return renderNewsDetail(root, ctx, ctx.params.id);
    var p = { category: ctx.params.category || 'all', q: ctx.params.q || '' };
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'ข่าวสารและประกาศ'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openNewsForm(); } }, '+ เขียนข่าว') : null));
    var bar = h('div', { style: { margin: '14px 0' } });
    var list = h('div', { class: 'grid grid-news' });
    root.appendChild(bar);
    root.appendChild(list);
    if (p.q) root.insertBefore(h('div', { class: 'notice', style: { margin: '10px 0' } }, 'ผลการค้นหา "' + p.q + '" · ',
      h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('news'); } }, 'ล้างการค้นหา ✕')), list);
    function load() {
      clear(bar).appendChild(chips([{ value: 'all', label: 'ทั้งหมด' }].concat(NEWS_CATEGORIES.map(function (c) { return { value: c, label: c }; })),
        p.category, function (v) { p.category = v; load(); }));
      clear(list).appendChild(loading());
      return callApi('news.list', { category: p.category, q: p.q }).then(function (d) {
        clear(list);
        if (!d.items.length) list.appendChild(emptyState('ยังไม่มีข่าวในหมวดนี้'));
        d.items.forEach(function (n) { list.appendChild(newsCard(n, ctx)); });
      }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
    }
    return load();
  },
});

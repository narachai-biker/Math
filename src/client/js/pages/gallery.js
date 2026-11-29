/* แกลเลอรีภาพและวิดีโอ */
var MAX_BATCH_PHOTOS = 20;

function albumCard(a, ctx) {
  return h('article', { class: 'card item-card album-card', tabindex: '0', role: 'link',
    onclick: function () { ctx.go('gallery', { id: a.id }); },
    onkeydown: function (e) { if (e.key === 'Enter') ctx.go('gallery', { id: a.id }); } },
    a.cover ? h('img', { class: 'album-cover', src: a.cover, alt: '', loading: 'lazy', onerror: function (e) { e.target.replaceWith(h('div', { class: 'album-cover placeholder' }, '🖼️')); } })
      : h('div', { class: 'album-cover placeholder' }, '🖼️'),
    h('div', { class: 'title' }, a.title),
    h('div', { class: 'meta' }, formatThaiDate(a.date) + ' · ' + a.photoCount + ' รูป' + (a.videos ? ' · มีวิดีโอ' : ''),
      a.visibility === 'เฉพาะครู' ? h('span', { class: 'lock' }, ' · 🔒') : null),
    ownerActions(a, function () { openAlbumForm(a); }, 'albums.delete', a.title));
}

function openLightbox(photos, start) {
  var idx = start;
  var img = h('img', { class: 'lb-img', alt: '' });
  var count = h('div', { class: 'lb-count' });
  var show = function (i) {
    idx = (i + photos.length) % photos.length;
    img.src = photos[idx].large;
    count.textContent = (idx + 1) + ' / ' + photos.length;
  };
  var close = function () { box.remove(); document.removeEventListener('keydown', onKey); };
  var onKey = function (e) {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(idx + 1);
    if (e.key === 'ArrowLeft') show(idx - 1);
  };
  var startX = null;
  var box = h('div', { class: 'lightbox', role: 'dialog', 'aria-label': 'ดูรูป',
    onclick: function (e) { if (e.target === box) close(); },
    onpointerdown: function (e) { startX = e.clientX; },
    onpointerup: function (e) { if (startX !== null && Math.abs(e.clientX - startX) > 40) show(idx + (e.clientX < startX ? 1 : -1)); startX = null; } },
    img, count,
    h('button', { class: 'lb-btn lb-close', 'aria-label': 'ปิด', onclick: close }, '✕'),
    photos.length > 1 ? h('button', { class: 'lb-btn lb-prev', 'aria-label': 'รูปก่อนหน้า', onclick: function () { show(idx - 1); } }, '‹') : null,
    photos.length > 1 ? h('button', { class: 'lb-btn lb-next', 'aria-label': 'รูปถัดไป', onclick: function () { show(idx + 1); } }, '›') : null);
  document.body.appendChild(box);
  document.addEventListener('keydown', onKey);
  show(idx);
}

/** อัปโหลดรูปทีละรูป (ย่อก่อนส่ง) พร้อมแจ้งความคืบหน้า */
function uploadPhotos(albumId, files, onProgress) {
  var list = Array.prototype.slice.call(files, 0, MAX_BATCH_PHOTOS);
  var done = 0;
  return list.reduce(function (chain, f) {
    return chain.then(function () {
      return resizeImage(f, 1600, 0.85).then(function (u) { return callApi('albums.photo', { albumId: albumId, photo: u }); })
        .then(function () { done++; onProgress(done, list.length); });
    });
  }, Promise.resolve()).then(function () { return done; });
}

function openAlbumForm(existing) {
  var a = existing || {};
  var title = h('input', { class: 'input', required: true, value: a.title || '', placeholder: 'เช่น ค่ายคณิตศาสตร์ 2569' });
  var date = h('input', { class: 'input', type: 'date', required: true, value: a.date || todayIso() });
  var desc = h('textarea', { class: 'input', rows: 3 });
  desc.value = a.description || '';
  var mode = a.id ? 'keep' : 'upload';
  var folder = h('input', { class: 'input', type: 'url', placeholder: 'https://drive.google.com/drive/folders/…' });
  var files = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden' });
  var filesLabel = h('span', null, 'แตะเพื่อเลือกรูป (สูงสุด ' + MAX_BATCH_PHOTOS + ' รูปต่อครั้ง)');
  files.addEventListener('change', function () {
    var n = files.files.length;
    filesLabel.textContent = n ? 'เลือกแล้ว ' + Math.min(n, MAX_BATCH_PHOTOS) + ' รูป' + (n > MAX_BATCH_PHOTOS ? ' (ใช้ ' + MAX_BATCH_PHOTOS + ' รูปแรก)' : '') : 'แตะเพื่อเลือกรูป';
  });
  var source = h('div');
  var modes = [{ value: 'upload', label: '📷 อัปโหลดรูป' }, { value: 'folder', label: '📁 ลิงก์โฟลเดอร์ Drive' }];
  if (a.id) modes.unshift({ value: 'keep', label: 'ไม่เปลี่ยน' });
  var drawSource = function () {
    clear(source).appendChild(segmented(modes, mode, function (v) { mode = v; drawSource(); }));
    if (mode === 'upload') source.appendChild(h('label', { class: 'file-drop', style: { marginTop: '8px' } }, files, h('div', { style: { fontSize: '26px' } }, '📷'), filesLabel,
      h('div', { class: 'hint small' }, 'ระบบย่อรูปให้อัตโนมัติก่อนอัปโหลด')));
    if (mode === 'folder') source.appendChild(h('div', { style: { marginTop: '8px' } }, folder,
      h('div', { class: 'hint small' }, 'โฟลเดอร์ต้องแชร์ "ทุกคนที่มีลิงก์" คนทั่วไปจึงจะเห็นรูป')));
  };
  drawSource();
  var videos = h('textarea', { class: 'input', rows: 2, placeholder: 'ลิงก์ YouTube หรือ Drive (บรรทัดละ 1 ลิงก์)' });
  videos.value = a.videos || '';
  var vis = visibilityField(a.visibility);
  var progress = h('div', { class: 'small muted' });
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, a.id ? 'บันทึก' : 'สร้างอัลบั้ม');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var payload = { id: a.id, title: title.value.trim(), date: date.value, description: desc.value, videos: videos.value, visibility: vis.value() };
    if (mode === 'folder') {
      if (!folder.value.trim()) { toast('กรุณาวางลิงก์โฟลเดอร์', 'error'); return; }
      payload.folderUrl = folder.value.trim();
    }
    var job = callApi('albums.save', payload).then(function (saved) {
      if (mode !== 'upload' || !files.files.length) return saved;
      return uploadPhotos(saved.id, files.files, function (d, t) { progress.textContent = 'อัปโหลด ' + d + '/' + t + ' รูป…'; }).then(function () { return saved; });
    });
    busy(submit, 'กำลังบันทึก…', job.then(function (saved) {
      m.close();
      toast('บันทึกแล้ว', 'ok');
      go('gallery', { id: saved.id });
    }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่ออัลบั้ม', title), field('วันที่จัดกิจกรรม', date), field('คำอธิบาย', desc), field('รูปภาพ', source),
    field('วิดีโอ', videos), field('ใครเห็นได้', vis.el), progress, h('div', { class: 'card-actions' }, submit));
  m = openModal(a.id ? 'แก้ไขอัลบั้ม' : 'สร้างอัลบั้มภาพ', form);
}

function renderAlbum(root, ctx, id) {
  root.appendChild(h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('gallery'); } }, '← อัลบั้มทั้งหมด'));
  return callApi('albums.get', { id: id }).then(function (d) {
    var a = d.album;
    root.appendChild(h('div', { class: 'page-title', style: { marginTop: '10px' } }, h('h1', null, a.title),
      a.canEdit ? h('div', { class: 'card-actions' },
        h('label', { class: 'btn btn-accent btn-sm' }, '+ เพิ่มรูป', h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden',
          onchange: function (e) {
            var status = toast('กำลังอัปโหลด…');
            uploadPhotos(a.id, e.target.files, function (n, t) { if (status) status.textContent = 'อัปโหลด ' + n + '/' + t; })
              .then(function (n) { toast('เพิ่ม ' + n + ' รูปแล้ว', 'ok'); refresh(); }).catch(function (er) { toast(er.message, 'error'); });
          } })),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { openAlbumForm(a); } }, '✎ แก้ไข')) : null));
    root.appendChild(h('div', { class: 'small muted' }, formatThaiDate(a.date) + ' · ' + d.photos.length + ' รูป'));
    if (a.description) root.appendChild(h('p', { class: 'news-body' }, a.description));
    if (d.videos.length) root.appendChild(h('div', { class: 'grid grid-2 section' }, d.videos.map(function (v) {
      return h('div', { class: 'video-box' }, h('iframe', { src: v.embed, title: 'วิดีโอ', allow: 'accelerometer; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, loading: 'lazy' }));
    })));
    if (!d.photos.length && !d.videos.length) { root.appendChild(emptyState('ยังไม่มีรูปในอัลบั้มนี้')); return; }
    root.appendChild(h('div', { class: 'photo-grid section' }, d.photos.map(function (ph, i) {
      return h('button', { type: 'button', class: 'photo-cell', 'aria-label': 'ดูรูปที่ ' + (i + 1), onclick: function () { openLightbox(d.photos, i); } },
        h('img', { src: ph.thumb, alt: '', loading: 'lazy' }));
    })));
  });
}

registerPage('gallery', {
  render: function (root, ctx) {
    if (ctx.params.id) return renderAlbum(root, ctx, ctx.params.id);
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'แกลเลอรีภาพและวิดีโอ'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openAlbumForm(); } }, '+ สร้างอัลบั้ม') : null));
    var grid = h('div', { class: 'grid grid-news', style: { marginTop: '14px' } }, loading());
    root.appendChild(grid);
    return callApi('albums.list', {}).then(function (list) {
      clear(grid);
      if (!list.length) grid.appendChild(emptyState('ยังไม่มีอัลบั้ม'));
      list.forEach(function (a) { grid.appendChild(albumCard(a, ctx)); });
    });
  },
});

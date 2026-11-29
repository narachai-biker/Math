/* ตัวช่วยสร้างหน้าจอ (ไม่ใช้เฟรมเวิร์ก) */
/* ทะเบียนหน้า: อยู่ไฟล์แรกเพราะไฟล์หน้า (pages/*) ลงทะเบียนก่อน app.js ทำงาน */
var PAGES = {};
function registerPage(name, def) {
  PAGES[name] = def;
}

var MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
var THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** h('div', {class:'x', onclick: fn}, 'text', child, [more]) */
function h(tag, attrs) {
  var el = document.createElement(tag);
  attrs = attrs || {};
  Object.keys(attrs).forEach(function (k) {
    var v = attrs[k];
    if (v === null || v === undefined || v === false) return;
    if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  appendChildren(el, Array.prototype.slice.call(arguments, 2));
  return el;
}

function appendChildren(el, kids) {
  kids.forEach(function (c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) appendChildren(el, c);
    else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  });
}

function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

function toast(msg, kind) {
  var box = document.querySelector('.toasts');
  if (!box) { box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(box); }
  var t = h('div', { class: 'toast ' + (kind || '') }, msg);
  box.appendChild(t);
  setTimeout(function () { t.remove(); }, kind === 'error' ? 6000 : 3500);
  return t;
}

function openModal(title, body) {
  var overlay;
  var close = function () { overlay.remove(); document.removeEventListener('keydown', onKey); };
  var onKey = function (e) { if (e.key === 'Escape') close(); };
  overlay = h('div', { class: 'overlay', onclick: function (e) { if (e.target === overlay) close(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal-head' }, h('h3', null, title),
        h('button', { class: 'icon-btn', 'aria-label': 'ปิด', onclick: close }, '✕')),
      h('div', { class: 'modal-body' }, body)));
  document.body.appendChild(overlay);
  document.addEventListener('keydown', onKey);
  var first = overlay.querySelector('input, select, textarea');
  if (first) setTimeout(function () { first.focus(); }, 30);
  return { close: close, el: overlay };
}

function confirmDialog(text, okLabel) {
  return new Promise(function (resolve) {
    var m;
    var body = h('div', null, h('p', null, text),
      h('div', { class: 'card-actions' },
        h('button', { class: 'btn btn-ghost', onclick: function () { m.close(); resolve(false); } }, 'ยกเลิก'),
        h('button', { class: 'btn btn-danger', onclick: function () { m.close(); resolve(true); } }, okLabel || 'ยืนยัน')));
    m = openModal('ยืนยัน', body);
  });
}

/** อ่านไฟล์เป็น {name, mimeType, base64}; ปฏิเสธไฟล์เกิน 20 MB ก่อนอ่าน */
function fileToUpload(file) {
  return new Promise(function (resolve, reject) {
    if (!file) return reject(new Error('ไม่พบไฟล์'));
    if (file.size > MAX_UPLOAD_BYTES) return reject(new Error('ไฟล์ใหญ่เกิน 20 MB'));
    var reader = new FileReader();
    reader.onload = function () {
      var s = String(reader.result);
      resolve({ name: file.name, mimeType: file.type || 'application/octet-stream', base64: s.slice(s.indexOf(',') + 1) });
    };
    reader.onerror = function () { reject(new Error('อ่านไฟล์ไม่สำเร็จ')); };
    reader.readAsDataURL(file);
  });
}

/** "2026-03-31" → "31 มี.ค. 2569" */
function formatThaiDate(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return Number(m[3]) + ' ' + THAI_MONTHS[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543);
}

function todayIso() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** แถบตัวกรองแคปซูลสีทีล: options = [{value, label}] */
function chips(options, value, onChange) {
  var bar = h('div', { class: 'chips', role: 'tablist' });
  options.forEach(function (o) {
    bar.appendChild(h('button', {
      class: String(o.value) === String(value) ? 'active' : '', role: 'tab', type: 'button',
      'aria-selected': String(String(o.value) === String(value)),
      onclick: function () { onChange(o.value); },
    }, o.label));
  });
  return bar;
}

function segmented(options, value, onChange) {
  var bar = h('div', { class: 'seg' });
  options.forEach(function (o) {
    bar.appendChild(h('button', { type: 'button', class: String(o.value) === String(value) ? 'active' : '',
      onclick: function () { onChange(o.value); } }, o.label));
  });
  return bar;
}

/** <select>: options = [{value,label}] หรือ ['a','b'] */
function selectEl(options, value, onChange, attrs) {
  var el = h('select', Object.assign({ class: 'input' }, attrs || {}));
  options.forEach(function (o) {
    var opt = typeof o === 'object' ? o : { value: o, label: String(o) };
    var node = h('option', { value: String(opt.value) }, opt.label);
    if (String(opt.value) === String(value)) node.selected = true;
    el.appendChild(node);
  });
  if (onChange) el.addEventListener('change', function () { onChange(el.value); });
  return el;
}

function field(label, control, hint) {
  return h('div', { class: 'field' }, h('label', null, label), control, hint ? h('div', { class: 'hint' }, hint) : null);
}

function emptyState(text, action) {
  return h('div', { class: 'empty' }, h('div', { style: { fontSize: '32px' } }, '🗂️'), h('p', null, text), action || null);
}

function loading() {
  return h('div', { class: 'boot', style: { minHeight: '120px' } }, h('div', { class: 'spinner' }));
}

function initials(name) {
  var s = String(name || '?').replace(/^(ครู|นาย|นางสาว|นาง)\s*/, '').trim();
  return s.charAt(0) || '?';
}

function debounce(fn, ms) {
  var t;
  return function () {
    var args = arguments;
    clearTimeout(t);
    t = setTimeout(function () { fn.apply(null, args); }, ms);
  };
}

function errorBox(err) {
  return h('div', { class: 'notice', style: { background: '#fde8e8', color: '#8a1f1f' } }, 'เกิดข้อผิดพลาด: ' + (err && err.message || err));
}

/** ปุ่มเลือกไฟล์ (รูปถ่าย/PDF) แสดงชื่อไฟล์ที่เลือก */
function filePicker(accept, label, hint) {
  var input = h('input', { type: 'file', accept: accept, class: 'hidden' });
  var text = h('span', null, label || 'แตะเพื่อเลือกไฟล์หรือถ่ายรูป');
  var box = h('label', { class: 'file-drop' }, input, h('div', { style: { fontSize: '26px' } }, '📎'), text,
    h('div', { class: 'hint small' }, hint || 'PDF หรือรูปภาพ ไม่เกิน 20 MB'));
  input.addEventListener('change', function () {
    var f = input.files[0];
    box.classList.toggle('has-file', !!f);
    text.textContent = f ? f.name : (label || 'แตะเพื่อเลือกไฟล์หรือถ่ายรูป');
    if (f && f.size > MAX_UPLOAD_BYTES) toast('ไฟล์ใหญ่เกิน 20 MB', 'error');
  });
  return { el: box, file: function () { return input.files[0] || null; } };
}

/** ปุ่ม submit ที่ปิดตัวเองระหว่างทำงาน */
function busy(btn, text, promise) {
  var old = btn.textContent;
  btn.disabled = true;
  btn.textContent = text;
  return promise.finally(function () { btn.disabled = false; btn.textContent = old; });
}

/** ย่อรูปให้ด้านยาวไม่เกิน maxSide แล้วแปลงเป็น JPEG → {name, mimeType, base64} */
function resizeImage(file, maxSide, quality) {
  return new Promise(function (resolve, reject) {
    if (!file) return reject(new Error('ไม่พบไฟล์'));
    if (!/^image\//.test(file.type)) return reject(new Error('กรุณาเลือกไฟล์รูปภาพ'));
    if (file.size > MAX_UPLOAD_BYTES) return reject(new Error('ไฟล์ใหญ่เกิน 20 MB'));
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      var data = canvas.toDataURL('image/jpeg', quality || 0.85);
      resolve({ name: String(file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', mimeType: 'image/jpeg', base64: data.slice(data.indexOf(',') + 1) });
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('อ่านรูปไม่สำเร็จ')); };
    img.src = url;
  });
}

/** เลือกแนบไฟล์ หรือวางลิงก์ https → value(): Promise<{upload}|{url}|null> (null = ไม่ได้แนบ) */
function fileOrLinkField(accept, optional) {
  var mode = 'upload';
  var picker = filePicker(accept || 'application/pdf,image/*', 'แตะเพื่อเลือกไฟล์หรือถ่ายรูป');
  var link = h('input', { class: 'input', type: 'url', placeholder: 'https://…', 'aria-label': 'ลิงก์' });
  var box = h('div');
  var draw = function () {
    clear(box).appendChild(segmented([{ value: 'upload', label: '📎 อัปโหลดไฟล์' }, { value: 'link', label: '🔗 วางลิงก์' }], mode,
      function (v) { mode = v; draw(); }));
    box.appendChild(h('div', { style: { marginTop: '8px' } }, mode === 'upload' ? picker.el : link));
  };
  draw();
  return {
    el: box,
    value: function () {
      if (mode === 'link') {
        var u = link.value.trim();
        if (!u) return optional ? Promise.resolve(null) : Promise.reject(new Error('กรุณาแนบไฟล์หรือวางลิงก์'));
        if (!/^https:\/\//i.test(u)) return Promise.reject(new Error('กรุณาวางลิงก์ที่ขึ้นต้นด้วย https://'));
        return Promise.resolve({ url: u });
      }
      if (!picker.file()) return optional ? Promise.resolve(null) : Promise.reject(new Error('กรุณาแนบไฟล์หรือวางลิงก์'));
      return fileToUpload(picker.file()).then(function (up) { return { upload: up }; });
    },
  };
}

function visibilityField(initial) {
  var vis = initial || 'สาธารณะ';
  var box = h('div');
  var draw = function () {
    clear(box).appendChild(segmented([{ value: 'สาธารณะ', label: '🌐 สาธารณะ' }, { value: 'เฉพาะครู', label: '🔒 เฉพาะครู' }], vis,
      function (v) { vis = v; draw(); }));
  };
  draw();
  return { el: box, value: function () { return vis; } };
}

function ownerActions(item, onEdit, deleteAction, label) {
  if (!item.canEdit) return null;
  return h('div', { class: 'card-actions', onclick: function (e) { e.stopPropagation(); } },
    h('button', { class: 'icon-btn', title: 'แก้ไข', 'aria-label': 'แก้ไข ' + label, onclick: onEdit }, '✎'),
    h('button', { class: 'icon-btn', title: 'ลบ', 'aria-label': 'ลบ ' + label, onclick: function () {
      confirmDialog('ลบ "' + label + '"?', 'ลบ').then(function (ok) {
        if (ok) callApi(deleteAction, { id: item.id }).then(function () { toast('ลบแล้ว', 'ok'); refresh(); }).catch(function (e) { toast(e.message, 'error'); });
      });
    } }, '🗑'));
}

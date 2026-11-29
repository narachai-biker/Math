/* โครงแอป: แถบบน เมนู ปุ่มลอย ส่วนท้าย และการสลับหน้า */
var APP = { user: null, settings: {}, categories: [], page: 'home', params: {} };

var NAV = [
  { page: 'home', label: 'หน้าแรก' },
  { label: 'ประชาสัมพันธ์', items: [
    { page: 'news', label: 'ข่าวสาร' }, { page: 'calendar', label: 'ปฏิทินกิจกรรม' }, { page: 'gallery', label: 'แกลเลอรี' }] },
  { page: 'docs', label: 'คลังเอกสาร' },
  { label: 'ผลงาน/รางวัล', items: [
    { page: 'works', label: 'ผลงานครู' }, { page: 'awards', label: 'รางวัล' }, { page: 'trainings', label: 'อบรม/เกียรติบัตร' }] },
  { page: 'achievement', label: 'ผลสัมฤทธิ์' },
  { label: 'งานบริหาร', role: 'teacher', items: [
    { page: 'meetings', label: 'การประชุม' }, { page: 'plan', label: 'แผนปฏิบัติการ' }, { page: 'report', label: 'รายงานประจำปี' }] },
  { page: 'staff', label: 'บุคลากร' },
  { page: 'contact', label: 'ติดต่อ' },
  { page: 'my', label: 'งานของฉัน', role: 'teacher', userMenu: true },
  { page: 'admin', label: 'ผู้ดูแล', role: 'admin', userMenu: true },
];

function navAllowed(item) {
  if (item.role === 'admin') return APP.user.isAdmin;
  if (item.role === 'teacher') return APP.user.isTeacher;
  return true;
}

function ctx() {
  return { user: APP.user, settings: APP.settings, categories: APP.categories, params: APP.params, go: go };
}

function newWindowUrl() {
  var base = APP.settings.webAppUrl || '';
  return base ? base + (base.indexOf('?') >= 0 ? '&' : '?') + 'page=' + APP.page : '';
}

/** เมนูแบบแบน (ใช้ในส่วนท้าย) */
function navFlat() {
  var out = [];
  NAV.filter(navAllowed).forEach(function (n) { (n.items || [n]).forEach(function (i) { out.push(i); }); });
  return out;
}

function navLink(item) {
  return h('a', {
    href: '#', class: APP.page === item.page ? 'active' : '',
    onclick: function (e) { e.preventDefault(); go(item.page); },
  }, item.label, item.page === 'contact' && APP.inboxNew ? h('span', { class: 'nav-badge', title: 'ข้อความใหม่' }, String(APP.inboxNew)) : null);
}

/** drawer=true: เมนูมือถือ แสดงกลุ่มเป็นหัวข้อ + รายการย่อย */
function navLinks(drawer) {
  return h('nav', { class: 'nav', 'aria-label': 'เมนูหลัก' }, NAV.filter(navAllowed).filter(function (item) { return drawer || !item.userMenu; }).map(function (item) {
    if (!item.items) return navLink(item);
    var active = item.items.some(function (i) { return i.page === APP.page; });
    if (drawer) {
      return h('div', { class: 'nav-group-flat' }, h('div', { class: 'nav-group-title' }, item.label), item.items.map(navLink));
    }
    var wrap = h('div', { class: 'nav-group' });
    var btn = h('button', { type: 'button', class: 'nav-group-btn' + (active ? ' active' : ''), 'aria-haspopup': 'true', 'aria-expanded': 'false',
      onclick: function (e) {
        e.stopPropagation();
        var open = !wrap.classList.contains('open');
        document.querySelectorAll('.nav-group.open').forEach(function (g) { g.classList.remove('open'); });
        wrap.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
      } }, item.label + ' ▾');
    wrap.appendChild(btn);
    wrap.appendChild(h('div', { class: 'nav-menu', role: 'menu' }, item.items.map(navLink)));
    return wrap;
  }));
}

document.addEventListener('click', function () {
  document.querySelectorAll('.nav-group.open').forEach(function (g) { g.classList.remove('open'); });
});

function searchBox() {
  var input = h('input', { type: 'search', placeholder: 'ค้นหา…', 'aria-label': 'ค้นหา' });
  var submit = function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (q) go('docs', { q: q });
  };
  return h('form', { class: 'search', role: 'search', onsubmit: submit }, input,
    h('button', { type: 'submit', 'aria-label': 'ค้นหา' }, '🔍'));
}

function userChip(inDrawer) {
  var u = APP.user;
  var chip = h('div', { class: 'userchip', title: u.email ? u.name + ' (' + u.email + ')' : 'ยังไม่ได้เข้าสู่ระบบด้วยบัญชีโรงเรียน' },
    h('span', { class: 'avatar' }, u.isTeacher ? initials(u.name) : '👤'),
    h('span', { class: 'uname' }, u.isTeacher ? u.name : 'บุคคลทั่วไป'), u.isTeacher && !inDrawer ? ' ▾' : null);
  var items = NAV.filter(navAllowed).filter(function (i) { return i.userMenu; });
  if (inDrawer || !items.length) return chip;
  // เมนูผู้ใช้: งานของฉัน / ผู้ดูแล (ลดความแน่นของแถบเมนูหลัก)
  var wrap = h('div', { class: 'nav-group user-group' });
  var btn = h('button', { type: 'button', class: 'user-btn', 'aria-haspopup': 'true', 'aria-label': 'เมนูผู้ใช้',
    onclick: function (e) { e.stopPropagation(); wrap.classList.toggle('open'); } }, chip);
  wrap.appendChild(btn);
  wrap.appendChild(h('div', { class: 'nav-menu user-menu', role: 'menu' }, items.map(function (i) {
    return h('a', { href: '#', class: APP.page === i.page ? 'active' : '', onclick: function (e) { e.preventDefault(); go(i.page); } }, i.label,
      i.page === 'admin' && APP.inboxNew ? h('span', { class: 'nav-badge' }, String(APP.inboxNew)) : null);
  })));
  return wrap;
}

function renderTopbar() {
  var bar = h('header', { class: 'topbar' });
  bar.appendChild(h('div', { class: 'topbar-inner' },
    h('a', { href: '#', class: 'brand', onclick: function (e) { e.preventDefault(); go('home'); } },
      h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, '∑'),
      h('span', { class: 'brand-text' }, h('b', null, 'กลุ่มสาระการเรียนรู้คณิตศาสตร์'),
        h('span', null, 'โรงเรียนบางปลาม้า "สูงสุมารผดุงวิทย์"'))),
    navLinks(),
    h('button', { class: 'search-icon', type: 'button', 'aria-label': 'ค้นหา', title: 'ค้นหา', onclick: function () { go('docs', { focusSearch: true }); } }, '🔍'),
    userChip(false),
    h('button', { class: 'menu-btn', 'aria-label': 'เมนู', onclick: function () { bar.classList.toggle('open'); } }, '☰')));
  bar.appendChild(h('div', { class: 'drawer' }, navLinks(true), searchBox(), userChip(true)));
  return bar;
}

function openHelpNewWindow() {
  var url = newWindowUrl();
  openModal('เข้าสู่ระบบไม่ถูกบัญชี?', h('div', null,
    h('p', null, 'ถ้าในเบราว์เซอร์เดียวกันล็อกอินทั้ง Gmail ส่วนตัวและบัญชีโรงเรียน ระบบอาจจำผิดบัญชี'),
    h('ol', null,
      h('li', null, 'กดปุ่มด้านล่างเพื่อเปิดเว็บในแท็บใหม่'),
      h('li', null, 'ถ้ายังไม่ใช่บัญชี @smschool.ac.th ให้ออกจากระบบ Gmail ส่วนตัว หรือเปิดหน้าต่างไม่ระบุตัวตนแล้วเข้าด้วยบัญชีโรงเรียน')),
    url ? h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, 'เปิดในหน้าต่างใหม่ ↗') : null));
}

function renderFooter() {
  return h('footer', { class: 'site' }, h('div', { class: 'footer-inner' },
    h('div', null, h('b', null, 'กลุ่มสาระการเรียนรู้คณิตศาสตร์'),
      h('span', { class: 'muted' }, 'คิดอย่างเป็นระบบ · แก้ปัญหาอย่างสร้างสรรค์ · พัฒนาสู่ความเป็นเลิศ')),
    h('div', null, h('b', null, 'เมนู'), navFlat().map(function (n) {
      return h('a', { href: '#', onclick: function (e) { e.preventDefault(); go(n.page); } }, n.label);
    })),
    h('div', null, h('b', null, 'ลิงก์'),
      h('a', { href: 'https://www.smschool.ac.th', target: '_blank', rel: 'noopener' }, 'www.smschool.ac.th'),
      h('a', { href: '#', onclick: function (e) { e.preventDefault(); openHelpNewWindow(); } }, 'เปิดในหน้าต่างใหม่ / ปัญหาการเข้าสู่ระบบ'))));
}

function openQuickAdd() {
  var m;
  var pick = function (fnName) {
    return function () {
      m.close();
      if (typeof window[fnName] === 'function') window[fnName]();
    };
  };
  m = openModal('บันทึกงานของฉัน', h('div', { class: 'sheet-list' },
    h('button', { onclick: pick('openNewsForm') }, h('span', { class: 'ico' }, '📰'),
      h('span', null, h('b', null, 'เขียนข่าว/ประกาศ'), h('br'), h('span', { class: 'small muted' }, 'ข่าวกิจกรรม แข่งขัน ทุน ประกาศ'))),
    h('button', { onclick: pick('openEventForm') }, h('span', { class: 'ico' }, '📅'),
      h('span', null, h('b', null, 'เพิ่มกิจกรรมในปฏิทิน'), h('br'), h('span', { class: 'small muted' }, 'วันสอบ วันแข่งขัน วันส่งงาน'))),
    h('button', { onclick: pick('openAlbumForm') }, h('span', { class: 'ico' }, '🖼️'),
      h('span', null, h('b', null, 'สร้างอัลบั้มภาพ'), h('br'), h('span', { class: 'small muted' }, 'ลิงก์โฟลเดอร์ Drive หรืออัปโหลดรูป'))),
    h('button', { onclick: pick('openAwardForm') }, h('span', { class: 'ico' }, '🏆'),
      h('span', null, h('b', null, 'บันทึกรางวัล'), h('br'), h('span', { class: 'small muted' }, 'รางวัลของนักเรียนหรือครู'))),
    h('button', { onclick: pick('openWorkForm') }, h('span', { class: 'ico' }, '💡'),
      h('span', null, h('b', null, 'บันทึกผลงาน/นวัตกรรม'), h('br'), h('span', { class: 'small muted' }, 'สื่อ นวัตกรรม วิจัยในชั้นเรียน'))),
    h('button', { onclick: pick('openTrainingForm') }, h('span', { class: 'ico' }, '🎓'),
      h('span', null, h('b', null, 'บันทึกการอบรม / เกียรติบัตร'), h('br'), h('span', { class: 'small muted' }, 'ถ่ายรูปเกียรติบัตรแล้วกรอกรายละเอียด'))),
    h('button', { onclick: pick('openGradeForm') }, h('span', { class: 'ico' }, '📊'),
      h('span', null, h('b', null, 'กรอกผลสัมฤทธิ์'), h('br'), h('span', { class: 'small muted' }, 'จำนวนนักเรียนแต่ละเกรด ได้หลายห้องพร้อมกัน'))),
    h('button', { onclick: pick('openDocForm') }, h('span', { class: 'ico' }, '📄'),
      h('span', null, h('b', null, 'เพิ่มเอกสาร'), h('br'), h('span', { class: 'small muted' }, 'แผนการสอน ใบงาน ข้อสอบ ฯลฯ')))));
}

function renderShell() {
  var app = clear(document.getElementById('app'));
  app.appendChild(renderTopbar());
  app.appendChild(h('main', { id: 'main' }));
  app.appendChild(renderFooter());
  if (APP.user.isTeacher) {
    app.appendChild(h('button', { class: 'fab', 'aria-label': 'บันทึกงานของฉัน', title: 'บันทึกงานของฉัน', onclick: openQuickAdd }, '+'));
  }
}

function go(page, params) {
  APP.page = PAGES[page] ? page : 'home';
  APP.params = params || {};
  renderShell();
  var main = document.getElementById('main');
  var def = PAGES[APP.page];
  document.body.removeAttribute('data-ready');
  window.scrollTo(0, 0);
  if (!def) {
    main.appendChild(emptyState('หน้านี้ยังไม่พร้อมใช้งาน'));
    document.body.setAttribute('data-ready', APP.page);
    return;
  }
  Promise.resolve()
    .then(function () { return def.render(main, ctx()); })
    .catch(function (err) { main.appendChild(errorBox(err)); })
    .then(function () { document.body.setAttribute('data-ready', APP.page); });
  try {
    if (window.google && google.script && google.script.history) {
      google.script.history.replace(null, null, { page: APP.page });
    }
  } catch (e) { /* ไม่รองรับ */ }
}

/** เรนเดอร์หน้าปัจจุบันใหม่ (หลังบันทึกข้อมูล) */
function refresh() {
  go(APP.page, APP.params);
}

function boot() {
  callApi('bootstrap')
    .then(function (data) {
      APP.user = data.user;
      APP.settings = data.settings;
      APP.categories = data.categories;
      APP.inboxNew = data.inboxNew || 0;
      go(window.__PAGE__ || 'home', window.__ID__ ? { id: window.__ID__ } : {});
    })
    .catch(function (err) {
      var app = clear(document.getElementById('app'));
      app.appendChild(h('main', null, errorBox(err)));
    });
}

boot();

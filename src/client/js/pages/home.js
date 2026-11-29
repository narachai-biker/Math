/* หน้าแรก: แบนเนอร์ ผลสัมฤทธิ์ (ย่อ) เอกสารล่าสุด และการอบรมล่าสุด */
function heroBanner(ctx) {
  var url = ctx.settings.bannerUrl;
  var fallback = h('div', { class: 'hero-fallback' },
    h('small', null, 'กลุ่มสาระการเรียนรู้'), h('b', null, 'คณิตศาสตร์'),
    h('div', { class: 'muted' }, 'โรงเรียนบางปลาม้า "สูงสุมารผดุงวิทย์"'));
  if (!url) return h('section', { class: 'hero' }, fallback);
  var img = h('img', { src: url, alt: 'กลุ่มสาระการเรียนรู้คณิตศาสตร์ โรงเรียนบางปลาม้า "สูงสุมารผดุงวิทย์"' });
  var hero = h('section', { class: 'hero' }, img);
  img.addEventListener('error', function () { clear(hero).appendChild(fallback); });
  return hero;
}

function homeRecentDocs(ctx) {
  var box = h('div', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, 'เอกสารล่าสุด'),
    h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('docs'); } }, 'ดูทั้งหมด →')));
  var list = h('div', { class: 'grid grid-4' }, loading());
  box.appendChild(list);
  callApi('docs.list', { sort: 'new' }).then(function (data) {
    clear(list);
    if (!data.items.length) { list.appendChild(emptyState('ยังไม่มีเอกสาร')); return; }
    data.items.slice(0, 4).forEach(function (d) { list.appendChild(docCard(d, ctx)); });
  }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
  return box;
}

function homeRecentTrainings(ctx) {
  var box = h('div', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, 'อบรม/พัฒนาตนเองล่าสุด'),
    h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('trainings'); } }, 'ดูทั้งหมด →')));
  var list = h('div', { class: 'grid grid-2' }, loading());
  box.appendChild(list);
  callApi('trainings.list', {}).then(function (data) {
    clear(list);
    if (!data.items.length) { list.appendChild(emptyState('ยังไม่มีการบันทึกการอบรม')); return; }
    data.items.slice(0, 4).forEach(function (t) { list.appendChild(trainingCard(t, ctx, true)); });
  }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
  return box;
}

/** สไลด์หน้าแรก: แบนเนอร์ + ข่าวปักหมุด */
function homeSlider(ctx, pinned) {
  var slides = [heroBanner(ctx)].concat(pinned.map(function (n) {
    return h('a', { class: 'slide-news', href: '#', onclick: function (e) { e.preventDefault(); ctx.go('news', { id: n.id }); } },
      n.coverUrl ? h('img', { src: n.coverUrl, alt: '', onerror: function (e) { e.target.remove(); } }) : null,
      h('div', { class: 'slide-caption' }, h('span', { class: 'tag' }, '📌 ' + n.category), h('b', null, n.title),
        h('span', { class: 'btn btn-accent btn-sm' }, 'อ่านต่อ')));
  }));
  if (slides.length === 1) return slides[0];
  var idx = 0;
  var track = h('div', { class: 'slider-track' }, slides.map(function (s) { return h('div', { class: 'slide' }, s); }));
  var dots = h('div', { class: 'slider-dots' });
  var show = function (i) {
    idx = (i + slides.length) % slides.length;
    track.style.transform = 'translateX(' + (-100 * idx) + '%)';
    Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('active', k === idx); });
  };
  slides.forEach(function (_, k) { dots.appendChild(h('button', { type: 'button', 'aria-label': 'สไลด์ ' + (k + 1), onclick: function () { show(k); } })); });
  var box = h('section', { class: 'slider', 'aria-roledescription': 'carousel' }, track,
    h('button', { class: 'slider-arrow prev', type: 'button', 'aria-label': 'ก่อนหน้า', onclick: function () { show(idx - 1); } }, '‹'),
    h('button', { class: 'slider-arrow next', type: 'button', 'aria-label': 'ถัดไป', onclick: function () { show(idx + 1); } }, '›'),
    dots);
  var paused = false;
  box.addEventListener('mouseenter', function () { paused = true; });
  box.addEventListener('mouseleave', function () { paused = false; });
  var startX = null;
  box.addEventListener('pointerdown', function (e) { startX = e.clientX; });
  box.addEventListener('pointerup', function (e) {
    if (startX !== null && Math.abs(e.clientX - startX) > 40) show(idx + (e.clientX < startX ? 1 : -1));
    startX = null;
  });
  var timer = setInterval(function () {
    if (!document.body.contains(box)) { clearInterval(timer); return; }
    if (!paused) show(idx + 1);
  }, 6000);
  setTimeout(function () { show(0); }, 0);
  return box;
}

function homeLinks(links) {
  if (!links.length) return null;
  return h('div', { class: 'links-row' }, links.map(function (l) {
    return h('a', { class: 'link-tile', href: l.url, target: '_blank', rel: 'noopener' }, h('span', { class: 'link-icon' }, l.icon), h('span', null, l.name));
  }));
}

function homeSection(title, page, ctx, body) {
  return h('div', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, title),
    h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go(page); } }, 'ดูทั้งหมด →')), body);
}

function homeNews(ctx, items) {
  var list = h('div', { class: 'grid grid-news' });
  if (!items.length) list.appendChild(emptyState('ยังไม่มีข่าว'));
  items.slice(0, 4).forEach(function (n) { list.appendChild(newsCard(n, ctx)); });
  return homeSection('ข่าวล่าสุด', 'news', ctx, list);
}

function homeEvents(ctx, events) {
  var body = events.length ? h('div', { class: 'card upcoming' }, events.map(function (e) {
    return h('button', { type: 'button', class: 'upcoming-row', onclick: function () { openEventDetail(e); } },
      h('span', { class: 'upcoming-date' }, formatThaiDate(e.startDate).split(' ').slice(0, 2).join(' ')),
      h('span', null, h('span', { class: 'tag', style: { background: EVENT_COLORS[e.type], color: '#fff' } }, e.type), ' ', e.title,
        h('span', { class: 'small muted' }, e.endDate !== e.startDate ? ' (ถึง ' + formatThaiDate(e.endDate) + ')' : '')));
  })) : h('div', { class: 'card' }, h('p', { class: 'muted', style: { margin: 0 } }, 'ยังไม่มีกิจกรรมที่จะถึง'));
  return homeSection('กิจกรรมที่จะถึง', 'calendar', ctx, body);
}

function homeAwards(ctx, awards) {
  var body = awards.length ? h('div', { class: 'grid grid-2' }, awards.slice(0, 4).map(function (a) {
    return typeof awardCard === 'function' ? awardCard(a, ctx) : h('div', { class: 'card' }, a.title);
  })) : h('div', { class: 'card' }, h('p', { class: 'muted', style: { margin: 0 } }, 'ยังไม่มีรางวัลที่บันทึก'));
  return homeSection('รางวัลล่าสุด', 'awards', ctx, body);
}

registerPage('home', {
  render: function (root, ctx) {
    var top = h('div');
    var linksBox = h('div');
    var ach = h('div', { class: 'section' });
    var newsBox = h('div');
    var twoCol = h('div', { class: 'grid grid-2 home-two' });
    root.appendChild(top);
    root.appendChild(linksBox);
    root.appendChild(newsBox);
    root.appendChild(twoCol);
    root.appendChild(ach);
    root.appendChild(homeRecentDocs(ctx));
    root.appendChild(homeRecentTrainings(ctx));
    var safe = function (p, fallback) { return p.catch(function () { return fallback; }); };
    var data = Promise.all([
      safe(callApi('news.list', { limit: 12 }), { items: [], pinned: [] }),
      safe(callApi('links.list', {}), []),
      safe(callApi('events.upcoming', { limit: 5 }), []),
      safe(callApi('awards.list', {}), []),
    ]).then(function (r) {
      top.appendChild(homeSlider(ctx, r[0].pinned));
      var links = homeLinks(r[1]);
      if (links) linksBox.appendChild(links);
      // ข่าวที่ปักหมุดอยู่ในสไลด์แล้ว: ส่วนข่าวล่าสุดแสดงข่าวอื่น (ถ้าข่าวไม่พอ ใช้ข่าวปักหมุดเติม)
      var others = r[0].items.filter(function (n) { return !n.isPinned; });
      newsBox.appendChild(homeNews(ctx, others.length ? others : r[0].items));
      twoCol.appendChild(homeEvents(ctx, r[2]));
      twoCol.appendChild(homeAwards(ctx, r[3]));
    });
    return Promise.all([data, achievementPanel(ach, ctx, { compact: true })]);
  },
});

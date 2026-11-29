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

registerPage('home', {
  render: function (root, ctx) {
    root.appendChild(heroBanner(ctx));
    var ach = h('div', { class: 'section' });
    root.appendChild(ach);
    root.appendChild(homeRecentDocs(ctx));
    root.appendChild(homeRecentTrainings(ctx));
    return achievementPanel(ach, ctx, { compact: true });
  },
});

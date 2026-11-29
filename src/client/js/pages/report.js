/* รายงานสรุปประจำปี (ครูดู, แอดมินส่งออก) */
function kvTable(obj, k, v) {
  var keys = Object.keys(obj || {});
  if (!keys.length) return h('p', { class: 'muted small' }, 'ไม่มีข้อมูล');
  return h('table', { class: 'table' }, h('thead', null, h('tr', null, h('th', null, k), h('th', { class: 'num' }, v))),
    h('tbody', null, keys.map(function (key) { return h('tr', null, h('td', null, key), h('td', { class: 'num' }, obj[key])); })));
}

registerPage('report', {
  render: function (root, ctx) {
    var p = APP.params;
    p.yearType = p.yearType || 'academic';
    root.appendChild(h('div', { class: 'page-title no-print' }, h('h1', null, 'รายงานสรุปประจำปี')));
    var bar = h('div', { class: 'filters no-print', style: { margin: '14px 0' } });
    var body = h('div', null, loading());
    root.appendChild(bar);
    root.appendChild(body);
    return callApi('report.get', { yearType: p.yearType, year: p.year }).then(function (r) {
      p.year = r.year;
      var years = [];
      for (var y = r.year + 1; y >= r.year - 4; y--) years.push(y);
      bar.appendChild(segmented([{ value: 'academic', label: 'ปีการศึกษา' }, { value: 'fiscal', label: 'ปีงบประมาณ' }], p.yearType,
        function (v) { p.yearType = v; p.year = undefined; refresh(); }));
      bar.appendChild(selectEl(years, r.year, function (v) { p.year = Number(v); refresh(); }, { 'aria-label': 'ปี' }));
      bar.appendChild(h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { window.print(); } }, '🖨 พิมพ์ / บันทึก PDF'));
      if (ctx.user.isAdmin) {
        var ex = h('button', { class: 'btn btn-sm', onclick: function () {
          busy(ex, 'กำลังสร้าง…', callApi('report.export', { yearType: p.yearType, year: r.year }).then(function (o) {
            toast('สร้าง Google Sheet แล้ว', 'ok');
            window.open(o.url, '_blank', 'noopener');
          }).catch(function (e) { toast(e.message, 'error'); }));
        } }, '📊 ส่งออกเป็น Google Sheet');
        bar.appendChild(ex);
      }
      var label = (r.yearType === 'fiscal' ? 'ปีงบประมาณ ' : 'ปีการศึกษา ') + r.year;
      clear(body);
      body.appendChild(h('h2', null, 'สรุปกลุ่มสาระการเรียนรู้คณิตศาสตร์ ' + label));
      body.appendChild(h('div', { class: 'tiles' },
        [['การประชุม', r.meetings + ' ครั้ง'], ['ข่าว', r.news + ' เรื่อง'], ['กิจกรรมในปฏิทิน', r.events], ['รางวัล', r.awards.total], ['ผลงานครู', r.works.total]]
          .concat(r.plan ? [['ส่งสรุปกิจกรรม', r.plan.summarized + '/' + r.plan.activities], ['งบแผนปฏิบัติการ', fmtBaht(r.plan.budget) + ' ฿']] : [])
          .map(function (t) { return h('div', { class: 'tile' }, h('div', { class: 'label' }, t[0]), h('div', { class: 'value' }, String(t[1]))); })));
      var grid = h('div', { class: 'grid grid-2 section', style: { alignItems: 'start' } });
      body.appendChild(grid);
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'ชั่วโมงอบรมรายคน'), r.trainings.length ? h('table', { class: 'table' },
        h('thead', null, h('tr', null, h('th', null, 'ครู'), h('th', { class: 'num' }, 'ครั้ง'), h('th', { class: 'num' }, 'ชั่วโมง'))),
        h('tbody', null, r.trainings.map(function (t) { return h('tr', null, h('td', null, t.name), h('td', { class: 'num' }, t.count), h('td', { class: 'num' }, t.hours)); })))
        : h('p', { class: 'muted small' }, 'ไม่มีข้อมูล')));
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'รางวัลตามระดับ'), kvTable(r.awards.byLevel, 'ระดับ', 'จำนวน'),
        h('h3', { style: { marginTop: '12px' } }, 'ผู้ได้รับรางวัล'), kvTable(r.awards.byRecipient, 'ประเภท', 'จำนวน')));
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'ผลงานครูตามประเภท'), kvTable(r.works.byType, 'ประเภท', 'จำนวน')));
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'เอกสารในคลังตามหมวด'), kvTable(r.docs, 'หมวด', 'จำนวน')));
      if (r.yearType === 'academic') grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'ผลสัมฤทธิ์ (ร้อยละได้ 2 ขึ้นไป)'),
        r.achievement.length ? h('table', { class: 'table' }, h('thead', null, h('tr', null, h('th', null, 'ชั้น'), h('th', { class: 'num' }, 'นักเรียน'),
          h('th', { class: 'num' }, 'ได้ 2 ขึ้นไป'), h('th', { class: 'num' }, 'ได้ 3 ขึ้นไป'))),
          h('tbody', null, r.achievement.map(function (g) {
            return h('tr', null, h('td', null, g.grade), h('td', { class: 'num' }, g.students), h('td', { class: 'num' }, fmtPct(g.pct2) || '–'), h('td', { class: 'num' }, fmtPct(g.pct3) || '–'));
          }))) : h('p', { class: 'muted small' }, 'ไม่มีข้อมูล')));
      if (r.plan) body.appendChild(h('div', { class: 'card section' }, h('h3', null, 'แผนปฏิบัติการ'),
        h('div', { class: 'table-wrap' }, h('table', { class: 'table plan-table' },
          h('thead', null, h('tr', null, ['รหัส', 'กิจกรรม', 'งบประมาณ', 'ผู้รับผิดชอบ', 'สถานะ', 'สรุปกิจกรรม'].map(function (t) { return h('th', null, t); }))),
          h('tbody', null, r.plan.rows.map(function (a) {
            return h('tr', null, h('td', { 'data-label': 'รหัส' }, a.code), h('td', { 'data-label': 'กิจกรรม' }, a.name),
              h('td', { 'data-label': 'งบประมาณ', class: 'num' }, fmtBaht(a.budget)), h('td', { 'data-label': 'ผู้รับผิดชอบ' }, a.responsible || '–'),
              h('td', { 'data-label': 'สถานะ' }, a.status), h('td', { 'data-label': 'สรุปกิจกรรม' }, a.summarized ? '✅ ส่งแล้ว' : '⬜ ยังไม่ส่ง'));
          }))))));
      if (r.yearType === 'academic') body.appendChild(h('p', { class: 'small muted no-print' }, 'ส่วนแผนปฏิบัติการแสดงในรายงานแบบปีงบประมาณ'));
      if (r.yearType === 'fiscal') body.appendChild(h('p', { class: 'small muted no-print' }, 'ส่วนผลสัมฤทธิ์แสดงในรายงานแบบปีการศึกษา'));
    });
  },
});

/* หน้าผู้ดูแล: วิธีใช้เมนูใน Google Sheet และทางลัดไปหน้าผลสัมฤทธิ์ */
registerPage('admin', {
  render: function (root, ctx) {
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'ผู้ดูแลระบบ')));
    if (!ctx.user.isAdmin) {
      root.appendChild(h('div', { class: 'notice' }, 'หน้านี้สำหรับผู้ดูแลระบบเท่านั้น'));
      return;
    }
    root.appendChild(h('div', { class: 'section card' },
      h('h3', null, 'การจัดการข้อมูลผ่าน Google Sheet'),
      h('p', { class: 'small' }, 'เปิดไฟล์ "ฐานข้อมูลเว็บกลุ่มสาระคณิตศาสตร์" แล้วใช้เมนู 🧮 เว็บกลุ่มสาระ:'),
      h('ul', { class: 'small' },
        h('li', null, h('b', null, 'นำเข้าโฟลเดอร์เกียรติบัตรเดิม…'), ' วางลิงก์โฟลเดอร์ "เกียรติบัตรหมวดคณิต"'),
        h('li', null, h('b', null, 'นำเข้าเอกสารจากโฟลเดอร์…'), ' ทีละโฟลเดอร์ เลือกหมวด/ปี/การมองเห็น'),
        h('li', null, 'เพิ่มครูหรือเปลี่ยนสิทธิ์ที่แท็บ ', h('b', null, 'ผู้ใช้'), ' (บทบาท: แอดมิน หรือ ครู)'))));
    root.appendChild(h('div', { class: 'section card' }, h('h3', null, 'ผลสัมฤทธิ์ทางการเรียน'),
      h('p', { class: 'small' }, 'ครูกรอกผ่านหน้า "ผลสัมฤทธิ์" (ปุ่ม + กรอกผลสัมฤทธิ์) แอดมินแก้ไข/ลบได้ทุกรายการจากตารางสถานะการกรอกในหน้าเดียวกัน'),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { ctx.go('achievement'); } }, 'ไปหน้าผลสัมฤทธิ์ →')));
    if (APP.inboxNew) root.appendChild(h('div', { class: 'section notice' }, '📥 มีข้อความติดต่อใหม่ ' + APP.inboxNew + ' ข้อความ · ',
      h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('contact'); } }, 'ไปที่กล่องข้อความ →')));
    var stats = h('div', { class: 'section' }, h('h2', null, 'สถิติการใช้งาน'), loading());
    root.appendChild(stats);
    return callApi('stats.get', { months: 6 }).then(function (st) {
      stats.removeChild(stats.lastChild);
      var totals = st.months.map(function (m) { return Object.keys(st.pages).reduce(function (s, pg) { return s + (st.pages[pg][m] || 0); }, 0); });
      var labels = st.months.map(function (m) { var y = Number(m.slice(0, 4)) + 543; return THAI_MONTHS[Number(m.slice(5)) - 1] + ' ' + String(y).slice(-2); });
      stats.appendChild(chartCard('ยอดเข้าชมรายเดือน', 'รวมทุกหน้า (นับการเปิดหน้าเว็บ)', null, function (c) {
        makeChart(c, { type: 'bar', data: { labels: labels, datasets: [{ label: 'เข้าชม', data: totals, backgroundColor: MAIN_COLOR, maxBarThickness: 28,
          borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom' }] },
          options: { plugins: { legend: { display: false } }, scales: { x: axis({ grid: { display: false } }), y: axis({ beginAtZero: true, ticks: { precision: 0 } }) } } });
      }, function () {
        var pages = Object.keys(st.pages);
        return h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, h('th', null, 'หน้า'),
          labels.map(function (l) { return h('th', { class: 'num' }, l); }))), h('tbody', null, pages.map(function (pg) {
          return h('tr', null, h('td', null, pg), st.months.map(function (m) { return h('td', { class: 'num' }, st.pages[pg][m] || 0); }));
        }))));
      }));
      var grid = h('div', { class: 'grid grid-2', style: { marginTop: '14px', alignItems: 'start' } });
      stats.appendChild(grid);
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'ไฟล์ที่ถูกเปิดมากที่สุด'), st.topFiles.length ? h('table', { class: 'table' },
        h('tbody', null, st.topFiles.map(function (f, i) { return h('tr', null, h('td', null, (i + 1) + '. ' + f.title), h('td', null, f.kind), h('td', { class: 'num' }, f.count)); })))
        : h('p', { class: 'muted small' }, 'ยังไม่มีข้อมูล')));
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, 'ความเคลื่อนไหวเดือนนี้ (รายการที่เพิ่ม/แก้)'), st.activity.length ? h('table', { class: 'table' },
        h('tbody', null, st.activity.map(function (a) { return h('tr', null, h('td', null, a.name), h('td', { class: 'num' }, a.count)); })))
        : h('p', { class: 'muted small' }, 'ยังไม่มีข้อมูล')));
      stats.appendChild(h('p', { class: 'small muted' }, 'นับเฉพาะการเปิดผ่านเว็บ (ไม่นับการเปิดไฟล์จาก Drive โดยตรง)'));
    });
  },
});

/* หน้าผู้ดูแล: ตรวจข้อมูลผลสัมฤทธิ์ และวิธีใช้เมนูนำเข้าใน Google Sheet */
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
        h('li', null, h('b', null, 'นำเข้าไฟล์ผลสัมฤทธิ์เดิม…'), ' วางลิงก์ไฟล์ "… 1/2569 (ม.ต้น)" ได้ทีละหลายไฟล์ นำเข้าซ้ำได้ (แทนที่ข้อมูลห้องเดิม)'),
        h('li', null, h('b', null, 'เตรียมแบบกรอกภาคเรียนใหม่…'), ' แล้วให้ครูกรอกตัวเลขในแท็บ "กรอกใหม่" ของไฟล์ผลสัมฤทธิ์ จากนั้นกด ', h('b', null, 'บันทึกแบบกรอกเข้าฐานข้อมูล')),
        h('li', null, h('b', null, 'นำเข้าโฟลเดอร์เกียรติบัตรเดิม…'), ' วางลิงก์โฟลเดอร์ "เกียรติบัตรหมวดคณิต"'),
        h('li', null, h('b', null, 'นำเข้าเอกสารจากโฟลเดอร์…'), ' ทีละโฟลเดอร์ เลือกหมวด/ปี/การมองเห็น'),
        h('li', null, 'เพิ่มครูหรือเปลี่ยนสิทธิ์ที่แท็บ ', h('b', null, 'ผู้ใช้'), ' (บทบาท: แอดมิน หรือ ครู)'))));
    var box = h('div', { class: 'section card' }, h('h3', null, 'ตรวจข้อมูลผลสัมฤทธิ์'), loading());
    root.appendChild(box);
    return callApi('achievement.check', {}).then(function (rows) {
      box.removeChild(box.lastChild);
      if (!rows.length) { box.appendChild(h('p', { class: 'muted' }, '✅ ผลรวมเกรดเท่ากับจำนวนนักเรียนทุกห้อง')); return; }
      box.appendChild(h('p', { class: 'small' }, 'ห้องที่ผลรวมเกรด (รวม ร และ มส) ไม่เท่ากับจำนวนนักเรียน ' + rows.length +
        ' รายการ — กรุณาแก้ที่แท็บ "ข้อมูล" ในไฟล์ผลสัมฤทธิ์ (ส่วนต่างบวก = กรอกเกรดเกิน)'));
      box.appendChild(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', null, h('tr', null, ['ปี', 'ภาค', 'ระดับ', 'ชั้น', 'วิชา', 'ห้อง'].map(function (x) { return h('th', null, x); }),
          ['จำนวนนักเรียน', 'ผลรวมเกรด', 'ส่วนต่าง'].map(function (x) { return h('th', { class: 'num' }, x); }))),
        h('tbody', null, rows.map(function (r) {
          return h('tr', null, h('td', null, r.year), h('td', null, r.term), h('td', null, r.level), h('td', null, r.grade),
            h('td', null, r.subjectType), h('td', null, r.room), h('td', { class: 'num' }, r.total), h('td', { class: 'num' }, r.sum),
            h('td', { class: 'num', style: { color: r.diff > 0 ? '#8a4b00' : '#D64545', fontWeight: 600 } }, (r.diff > 0 ? '+' : '') + r.diff));
        })))));
    });
  },
});

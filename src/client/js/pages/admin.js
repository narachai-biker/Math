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
        h('li', null, h('b', null, 'นำเข้าโฟลเดอร์เกียรติบัตรเดิม…'), ' วางลิงก์โฟลเดอร์ "เกียรติบัตรหมวดคณิต"'),
        h('li', null, h('b', null, 'นำเข้าเอกสารจากโฟลเดอร์…'), ' ทีละโฟลเดอร์ เลือกหมวด/ปี/การมองเห็น'),
        h('li', null, 'เพิ่มครูหรือเปลี่ยนสิทธิ์ที่แท็บ ', h('b', null, 'ผู้ใช้'), ' (บทบาท: แอดมิน หรือ ครู)'))));
    root.appendChild(h('div', { class: 'section card' }, h('h3', null, 'ผลสัมฤทธิ์ทางการเรียน'),
      h('p', { class: 'small' }, 'ครูกรอกผ่านหน้า "ผลสัมฤทธิ์" (ปุ่ม + กรอกผลสัมฤทธิ์) แอดมินแก้ไข/ลบได้ทุกรายการจากตารางสถานะการกรอกในหน้าเดียวกัน'),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { ctx.go('achievement'); } }, 'ไปหน้าผลสัมฤทธิ์ →')));
  },
});

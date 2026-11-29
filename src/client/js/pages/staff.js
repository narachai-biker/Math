/* ทำเนียบบุคลากร และหน้าโปรไฟล์ครู */
function staffAvatar(p, size) {
  var style = { width: size + 'px', height: size + 'px', fontSize: Math.round(size / 2.6) + 'px' };
  var fallback = function () { return h('span', { class: 'avatar staff-photo', style: style, 'aria-hidden': 'true' }, initials(p.name)); };
  if (!p.photoUrl) return fallback();
  var img = h('img', { class: 'staff-photo', src: p.photoUrl, alt: 'รูป ' + p.name, style: style, loading: 'lazy' });
  img.addEventListener('error', function () { if (img.parentNode) img.parentNode.replaceChild(fallback(), img); });
  return img;
}

function contactRows(p) {
  return h('div', { class: 'contacts small' },
    p.phone ? h('div', null, '📞 ', h('a', { href: 'tel:' + p.phone.replace(/[^0-9+]/g, '') }, p.phone)) : null,
    p.line ? h('div', null, '💬 LINE: ' + p.line) : null,
    p.email ? h('div', null, '✉️ ', h('a', { href: 'mailto:' + p.email }, p.email)) : null);
}

function staffCard(p, ctx) {
  return h('article', { class: 'card staff-card', tabindex: '0', role: 'link',
    onclick: function () { ctx.go('staff', { key: p.key }); },
    onkeydown: function (e) { if (e.key === 'Enter') ctx.go('staff', { key: p.key }); } },
    staffAvatar(p, 84),
    h('div', { class: 'staff-name' }, p.name),
    p.position ? h('div', { class: 'small muted' }, p.position) : null,
    p.deptRole ? h('div', { class: 'small' }, p.deptRole) : null,
    p.schoolDuties.length ? h('div', { class: 'tags' }, p.schoolDuties.map(function (d) { return h('span', { class: 'tag' }, d); })) : null,
    p.subjects ? h('div', { class: 'small muted' }, '📘 ' + p.subjects) : null,
    contactRows(p),
    p.canEdit ? h('div', { class: 'card-actions', onclick: function (e) { e.stopPropagation(); } },
      h('button', { class: 'icon-btn', title: 'แก้ไขโปรไฟล์', 'aria-label': 'แก้ไขโปรไฟล์ ' + p.name, onclick: function () { openProfileForm(p); } }, '✎')) : null);
}

function openProfileForm(p) {
  var name = h('input', { class: 'input', value: p.name });
  var position = h('input', { class: 'input', value: p.position, placeholder: 'เช่น ครูชำนาญการพิเศษ' });
  var deptRole = h('input', { class: 'input', value: p.deptRole, placeholder: 'เช่น หัวหน้ากลุ่มสาระ, งานวัดผล' });
  var duties = h('input', { class: 'input', value: p.schoolDuties.join(', '), placeholder: 'คั่นด้วยจุลภาค เช่น งานทะเบียน, หัวหน้าระดับ ม.3' });
  var subjects = h('input', { class: 'input', value: p.subjects, placeholder: 'เช่น คณิตศาสตร์ ชั้น ม.6' });
  var phone = h('input', { class: 'input', type: 'tel', value: p.phone });
  var line = h('input', { class: 'input', value: p.line });
  var order = APP.user.isAdmin ? h('input', { class: 'input', type: 'number', value: p.order === '' ? '' : p.order }) : null;
  var toggle = function (label, checked) {
    var input = h('input', { type: 'checkbox' });
    input.checked = !!checked;
    return { input: input, el: h('label', { class: 'check' }, input, label) };
  };
  var showEmail = toggle('แสดงอีเมลต่อบุคคลทั่วไป', p.showEmail);
  var showPhone = toggle('แสดงเบอร์โทรต่อบุคคลทั่วไป', p.showPhone);
  var showLine = toggle('แสดง LINE ต่อบุคคลทั่วไป', p.showLine);
  var picker = filePicker('image/*', 'แตะเพื่อเลือกหรือถ่ายรูปโปรไฟล์', 'รูปภาพ ไม่เกิน 20 MB');
  var submit = h('button', { class: 'btn', type: 'submit' }, 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var payload = { email: p.email || undefined, name: name.value, position: position.value, deptRole: deptRole.value,
      schoolDuties: duties.value, subjects: subjects.value, phone: phone.value, line: line.value,
      showEmail: showEmail.input.checked, showPhone: showPhone.input.checked, showLine: showLine.input.checked };
    if (order) payload.order = order.value;
    var job = picker.file()
      ? fileToUpload(picker.file()).then(function (u) { payload.photo = u; return callApi('staff.save', payload); })
      : callApi('staff.save', payload);
    busy(submit, 'กำลังบันทึก…', job.then(function () { m.close(); toast('บันทึกแล้ว', 'ok'); refresh(); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } },
    h('div', { class: 'profile-photo-row' }, staffAvatar(p, 64), h('div', { style: { flex: 1 } }, picker.el)),
    field('ชื่อที่แสดง', name), field('ตำแหน่ง/วิทยฐานะ', position), field('หน้าที่ในกลุ่มสาระ', deptRole),
    field('งานพิเศษของโรงเรียน', duties), field('วิชาที่สอน', subjects),
    h('div', { class: 'row-2' }, field('โทรศัพท์', phone), field('LINE ID', line)),
    h('div', { class: 'field' }, h('label', null, 'ความเป็นส่วนตัว'), showEmail.el, showPhone.el, showLine.el,
      h('div', { class: 'hint' }, 'ครูในกลุ่มสาระเห็นช่องทางติดต่อทั้งหมดเสมอ')),
    order ? field('ลำดับการแสดง (แอดมิน)', order) : null,
    h('div', { class: 'card-actions' }, submit));
  m = openModal('แก้ไขโปรไฟล์', form);
}

function renderStaffProfile(root, ctx, key) {
  root.appendChild(h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('staff'); } }, '← กลับไปทำเนียบบุคลากร'));
  return callApi('staff.profile', { key: key }).then(function (data) {
    var p = data.person;
    var big = p.photoUrl ? h('img', { class: 'profile-photo', src: p.photoUrl.replace(/&sz=w\d+$/, '&sz=w800'), alt: 'รูป ' + p.name }) : null;
    if (big) big.addEventListener('error', function () { big.replaceWith(staffAvatar({ name: p.name }, 160)); });
    root.appendChild(h('div', { class: 'card profile-head', style: { marginTop: '12px' } },
      h('div', { class: 'profile-info' },
        h('h1', { class: 'staff-title' }, p.name),
        p.position ? h('div', { class: 'muted' }, p.position) : null,
        p.deptRole ? h('div', null, p.deptRole) : null,
        p.schoolDuties.length ? h('div', { class: 'tags' }, p.schoolDuties.map(function (d) { return h('span', { class: 'tag' }, d); })) : null,
        p.subjects ? h('div', { class: 'small muted' }, '📘 วิชาที่สอน: ' + p.subjects) : null,
        contactRows(p),
        p.canEdit ? h('button', { class: 'btn btn-ghost btn-sm', style: { marginTop: '8px' }, onclick: function () { openProfileForm(p); } }, '✎ แก้ไขโปรไฟล์') : null),
      big || staffAvatar(p, 160)));
    var works = data.works || [];
    var awards = data.awards || [];
    root.appendChild(h('div', { class: 'section' }, h('h2', null, 'ผลงานและนวัตกรรม (' + works.length + ')'),
      works.length ? h('div', { class: 'grid grid-4' }, works.map(function (w) { return workCard(w, ctx); }))
        : h('p', { class: 'muted' }, 'ยังไม่มีผลงาน')));
    root.appendChild(h('div', { class: 'section' }, h('h2', null, 'รางวัล (' + awards.length + ')'),
      awards.length ? h('div', { class: 'grid grid-2' }, awards.map(function (a) { return awardCard(a, ctx); }))
        : h('p', { class: 'muted' }, 'ยังไม่มีรางวัล')));
    root.appendChild(h('div', { class: 'section' }, h('h2', null, 'การอบรมและเกียรติบัตร (' + data.trainings.length + ')'),
      data.trainings.length ? h('div', { class: 'grid grid-2' }, data.trainings.map(function (t) { return trainingCard(t, ctx); }))
        : h('p', { class: 'muted' }, 'ยังไม่มีการบันทึก')));
    root.appendChild(h('div', { class: 'section' }, h('h2', null, 'เอกสาร (' + data.docs.length + ')'),
      data.docs.length ? h('div', { class: 'grid grid-4' }, data.docs.map(function (d) { return docCard(d, ctx); }))
        : h('p', { class: 'muted' }, 'ยังไม่มีเอกสาร')));
  });
}

registerPage('staff', {
  render: function (root, ctx) {
    if (ctx.params.key) return renderStaffProfile(root, ctx, ctx.params.key);
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'ทำเนียบบุคลากร')));
    var grid = h('div', { class: 'grid staff-grid', style: { marginTop: '14px' } }, loading());
    var mineBox = h('div');
    root.appendChild(mineBox);
    root.appendChild(grid);
    return callApi('staff.list', {}).then(function (list) {
      clear(grid);
      var me = list.filter(function (p) { return p.email && p.email === ctx.user.email; })[0];
      if (me) mineBox.appendChild(h('button', { class: 'btn btn-accent', style: { marginTop: '10px' }, onclick: function () { openProfileForm(me); } }, '✎ แก้ไขโปรไฟล์ของฉัน'));
      if (!list.length) { grid.appendChild(emptyState('ยังไม่มีรายชื่อครู (เพิ่มได้ที่แท็บ "ผู้ใช้" ใน Google Sheet)')); return; }
      list.forEach(function (p) { grid.appendChild(staffCard(p, ctx)); });
    });
  },
});

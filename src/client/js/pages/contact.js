/* ติดต่อ/ถาม-ตอบ + กล่องข้อความ (หัวหน้า/แอดมิน) */
function contactForm(topics) {
  var name = h('input', { class: 'input', placeholder: 'ชื่อ (ไม่บังคับ)', maxlength: 100 });
  var contact = h('input', { class: 'input', placeholder: 'เบอร์โทร/อีเมล/LINE สำหรับติดต่อกลับ (ไม่บังคับ)', maxlength: 150 });
  var topic = selectEl(['สอบถามทั่วไป'].concat(topics.map(function (t) { return t.topic; }).filter(function (t) { return t !== 'สอบถามทั่วไป'; })), 'สอบถามทั่วไป');
  var message = h('textarea', { class: 'input', rows: 5, required: true, maxlength: 2000, placeholder: 'พิมพ์คำถามหรือข้อความ' });
  var trap = h('input', { name: 'website', tabindex: '-1', autocomplete: 'off', class: 'hp', 'aria-hidden': 'true' });
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'ส่งข้อความ');
  var form = h('form', { class: 'card', onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังส่ง…', callApi('contact.submit', { name: name.value, contact: contact.value, topic: topic.value, message: message.value, website: trap.value })
      .then(function () { form.reset(); toast('ส่งข้อความแล้ว ขอบคุณครับ/ค่ะ', 'ok'); }).catch(function (err) { toast(err.message, 'error'); }));
  } }, h('h3', null, 'ส่งคำถาม/ติดต่อกลุ่มสาระ'), field('เรื่อง', topic), field('ข้อความ', message),
    h('div', { class: 'row-2' }, field('ชื่อ', name), field('ช่องทางติดต่อกลับ', contact)), trap,
    h('div', { class: 'card-actions' }, submit));
  return form;
}

function inboxSection(root) {
  var box = h('div', { class: 'section card' }, h('h3', null, '📥 กล่องข้อความ'), loading());
  root.appendChild(box);
  return callApi('inbox.list', {}).then(function (d) {
    box.removeChild(box.lastChild);
    box.appendChild(h('p', { class: 'small muted' }, 'ข้อความใหม่ ' + d.newCount + ' · ทั้งหมด ' + d.items.length + ' (เห็นเฉพาะหัวหน้ากลุ่มสาระและแอดมิน)'));
    if (!d.items.length) { box.appendChild(h('p', { class: 'muted' }, 'ยังไม่มีข้อความ')); return; }
    d.items.forEach(function (m) {
      var answer = h('textarea', { class: 'input', rows: 2, placeholder: 'พิมพ์คำตอบ' });
      answer.value = m.answer || '';
      var faq = h('input', { type: 'checkbox' });
      faq.checked = !!m.showInFaq;
      var save = h('button', { class: 'btn btn-sm', type: 'button', onclick: function () {
        busy(save, 'กำลังบันทึก…', callApi('inbox.answer', { id: m.id, answer: answer.value, showInFaq: faq.checked })
          .then(function () { toast('บันทึกคำตอบแล้ว', 'ok'); refresh(); }).catch(function (e) { toast(e.message, 'error'); }));
      } }, 'บันทึกคำตอบ');
      box.appendChild(h('div', { class: 'inbox-item' + (m.status === 'ใหม่' ? ' new' : '') },
        h('div', { class: 'small muted' }, (m.status === 'ใหม่' ? '🟠 ใหม่ · ' : '✅ ตอบแล้ว · ') + formatThaiDate(m.createdAt) + ' · ' + m.topic +
          (m.name ? ' · ' + m.name : '') + (m.contact ? ' · ติดต่อกลับ: ' + m.contact : '')),
        h('div', { class: 'news-body', style: { marginTop: '4px' } }, m.message),
        answer,
        h('div', { class: 'card-actions', style: { flexWrap: 'wrap', alignItems: 'center' } },
          h('label', { class: 'check' }, faq, 'แสดงใน FAQ'), save,
          h('button', { class: 'icon-btn', type: 'button', title: 'ลบ', 'aria-label': 'ลบข้อความ', onclick: function () {
            confirmDialog('ลบข้อความนี้?', 'ลบ').then(function (ok) {
              if (ok) callApi('inbox.delete', { id: m.id }).then(function () { toast('ลบแล้ว', 'ok'); refresh(); }).catch(function (e) { toast(e.message, 'error'); });
            });
          } }, '🗑'))));
    });
  });
}

registerPage('contact', {
  render: function (root, ctx) {
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'ติดต่อกลุ่มสาระ / ถาม-ตอบ')));
    var grid = h('div', { class: 'grid grid-2', style: { marginTop: '14px', alignItems: 'start' } }, loading());
    root.appendChild(grid);
    var jobs = [callApi('contact.info', {}).then(function (info) {
      clear(grid);
      grid.appendChild(contactForm(info.topics));
      grid.appendChild(h('div', null,
        info.topics.length ? h('div', { class: 'card' }, h('h3', null, 'ผู้รับผิดชอบแต่ละเรื่อง'),
          h('table', { class: 'table' }, h('tbody', null, info.topics.map(function (t) { return h('tr', null, h('td', null, t.topic), h('td', null, t.name)); })))) : null,
        h('div', { class: 'card', style: { marginTop: '14px' } }, h('h3', null, 'คำถามที่พบบ่อย (FAQ)'),
          info.faq.length ? info.faq.map(function (f) {
            return h('details', { class: 'faq' }, h('summary', null, f.q), h('div', { class: 'news-body' }, f.a));
          }) : h('p', { class: 'muted' }, 'ยังไม่มีคำถามที่พบบ่อย'))));
    })];
    if (ctx.user.isAdmin || (ctx.user.duty || []).indexOf('หัวหน้ากลุ่มสาระ') >= 0) jobs.push(inboxSection(root));
    return Promise.all(jobs);
  },
});

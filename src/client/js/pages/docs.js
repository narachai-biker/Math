/* คลังเอกสาร (การ์ดเอกสารและการเปิดไฟล์ใช้ร่วมกับหน้าอื่น) */
function openFile(kind, id, email) {
  var win = window.open('', '_blank');
  return callApi('file.open', { kind: kind, id: id, email: email }).then(function (r) {
    if (win) win.location.href = r.url; else window.open(r.url, '_blank');
  }).catch(function (e) {
    if (win) win.close();
    toast(e.message, 'error');
  });
}

function docCard(d, ctx, onChanged) {
  var meta = [d.subject, d.grade, d.year ? 'ปี ' + d.year : ''].filter(String).join(' · ');
  return h('article', { class: 'card item-card', tabindex: '0', role: 'link',
    onclick: function () { openFile('doc', d.id); },
    onkeydown: function (e) { if (e.key === 'Enter') openFile('doc', d.id); } },
    h('span', { class: 'badge' }, d.category),
    h('div', { class: 'title' }, '📄 ', d.title),
    meta ? h('div', { class: 'meta' }, meta) : null,
    h('div', { class: 'meta' }, d.ownerName, d.createdAt ? ' · ' + formatThaiDate(d.createdAt) : '',
      d.visibility === 'เฉพาะครู' ? h('span', { class: 'lock' }, ' · 🔒 เฉพาะครู') : null));
}

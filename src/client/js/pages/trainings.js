/* อบรมและเกียรติบัตร (การ์ดใช้ร่วมกับหน้าแรก) */
function dateRange(t) {
  if (!t.startDate) return 'ไม่ระบุวันที่';
  return formatThaiDate(t.startDate) + (t.endDate && t.endDate !== t.startDate ? ' – ' + formatThaiDate(t.endDate) : '');
}

function trainingCard(t, ctx) {
  return h('article', { class: 'card' },
    h('span', { class: 'badge teal' }, 'ลำดับ ' + t.seq),
    h('div', { class: 'title', style: { fontWeight: 500, paddingRight: '72px' } }, '🎓 ', t.title),
    h('div', { class: 'meta small muted' }, dateRange(t), t.hours ? ' · ' + t.hours + ' ชั่วโมง' : '',
      t.organizer ? ' · ' + t.organizer : ''),
    h('div', { class: 'people', style: { marginTop: '8px' } }, t.participants.map(function (p) {
      var inner = [h('span', { class: 'avatar' }, initials(p.name)), p.name];
      return h('span', { class: 'person' }, p.url
        ? h('a', { href: '#', title: 'เปิดเกียรติบัตร', onclick: function (e) { e.preventDefault(); openFile('cert', t.id, p.email); } }, inner, ' 📎')
        : inner);
    })));
}

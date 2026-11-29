// No teacher email may reach a public visitor through any phase-2 payload
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

test('public payloads contain no @smschool.ac.th address', () => {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }]);
  const A = S.resolveUser('a@smschool.ac.th', S.dbList('USERS'));
  S.apiSaveNews(A, { title: 'ข่าว', body: '', category: 'กิจกรรม', visibility: 'สาธารณะ' });
  S.apiSaveEvent(A, { title: 'สอบ', type: 'สอบ', startDate: '2026-06-01', visibility: 'สาธารณะ' });
  const al = S.apiSaveAlbum(A, { title: 'อัลบั้ม', date: '2026-06-01', visibility: 'สาธารณะ' });
  S.apiSaveWork(A, { title: 'ผลงาน', type: 'นวัตกรรม', year: 2569, url: 'https://x.example', visibility: 'สาธารณะ' });
  S.apiSaveAward(A, { title: 'รางวัล', competition: 'c', level: 'โรงเรียน', recipientType: 'นักเรียน', recipients: 'ด.ช.ก',
    advisors: ['a@smschool.ac.th'], date: '2026-06-01', url: 'https://x.example', visibility: 'สาธารณะ' });
  S.__setEmail('');
  const key = S.api('staff.list', {}).data[0].key;
  const calls = [['news.list', {}], ['events.list', { from: '2026-01-01', to: '2026-12-31' }], ['events.upcoming', {}],
    ['albums.list', {}], ['albums.get', { id: al.id }], ['works.list', {}], ['awards.list', {}], ['staff.profile', { key }],
    ['links.list', {}], ['search.hints', { q: 'x' }]];
  for (const [action, payload] of calls) {
    const r = S.api(action, payload);
    assert.equal(r.ok, true, action + ': ' + r.error);
    assert.ok(!JSON.stringify(r.data).includes('@smschool.ac.th'), action + ' leaks an email');
  }
});

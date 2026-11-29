const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }, { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const work = (o) => Object.assign({ title: 'สื่อ GeoGebra', type: 'สื่อการสอน', description: 'ฟังก์ชันกำลังสอง', year: 2569,
  url: 'https://www.geogebra.org/m/x', visibility: 'สาธารณะ' }, o);
const award = (o) => Object.assign({ title: 'เหรียญทอง', competition: 'แข่งขันคณิตศาสตร์', organizer: 'สพม.สุพรรณบุรี', level: 'เขตพื้นที่',
  recipientType: 'นักเรียน', recipients: 'ด.ช.ก ข, ด.ญ.ค ง', grade: 'ม.3', advisors: ['a@smschool.ac.th'], date: '2026-02-10',
  url: 'https://cert.example.org/1', visibility: 'สาธารณะ' }, o);
const pdf = () => ({ name: 'c.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });

test('works: create by link or file, filters, owner rules', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const w = S.apiSaveWork(A, work());
  S.apiSaveWork(A, work({ title: 'วิจัย', type: 'วิจัยในชั้นเรียน', url: '', upload: pdf(), year: 2568 }));
  assert.equal(S.apiListWorks(as(S, ''), {}).length, 2);
  assert.equal(S.apiListWorks(as(S, ''), { type: 'วิจัยในชั้นเรียน' }).length, 1);
  assert.equal(S.apiListWorks(as(S, ''), { year: 2569 }).length, 1);
  assert.equal(S.apiListWorks(as(S, ''), {})[0].ownerName, 'ครู A');
  assert.throws(() => S.apiSaveWork(A, work({ url: 'javascript:x' })), /https/);
  assert.throws(() => S.apiSaveWork(A, work({ url: '' })), /กรุณาแนบไฟล์หรือใส่ลิงก์/);
  assert.throws(() => S.apiSaveWork(A, work({ type: 'x' })), /กรุณาเลือกประเภท/);
  assert.throws(() => S.apiSaveWork(as(S, 'b@smschool.ac.th'), work({ id: w.id })), /ไม่มีสิทธิ์/);
  S.apiDeleteWork(A, { id: w.id });
  assert.equal(S.apiListWorks(A, {}).length, 1);
});

test('awards: validation, advisors must be department teachers, academic-year filter', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const a = S.apiSaveAward(A, award());
  assert.deepEqual(Array.from(a.advisorNames), ['ครู A']);
  assert.throws(() => S.apiSaveAward(A, award({ level: 'โลก' })), /กรุณาเลือกระดับ/);
  assert.throws(() => S.apiSaveAward(A, award({ recipientType: 'x' })), /กรุณาเลือกประเภทผู้ได้รับ/);
  assert.throws(() => S.apiSaveAward(A, award({ advisors: ['stranger@gmail.com'] })), /ครูที่ปรึกษา/);
  assert.throws(() => S.apiSaveAward(A, award({ recipients: ' ' })), /กรุณากรอกชื่อผู้ได้รับ/);
  S.apiSaveAward(A, award({ title: 'รองชนะเลิศ', date: '2026-06-10', level: 'จังหวัด' }));
  assert.equal(S.apiListAwards(as(S, ''), { year: 2568 }).length, 1); // Feb 2026 = ปีการศึกษา 2568
  assert.equal(S.apiListAwards(as(S, ''), { year: 2569 }).length, 1);
  assert.equal(S.apiListAwards(as(S, ''), { level: 'จังหวัด' }).length, 1);
  assert.deepEqual(Array.from(S.apiListAwards(as(S, ''), {})[0].recipientList), ['ด.ช.ก ข', 'ด.ญ.ค ง']);
  assert.throws(() => S.apiDeleteAward(as(S, 'b@smschool.ac.th'), { id: a.id }), /ไม่มีสิทธิ์/);
});

test('profile lists the teacher works and awards they advised', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveWork(A, work());
  S.apiSaveAward(as(S, 'b@smschool.ac.th'), award({ advisors: ['a@smschool.ac.th'] }));
  S.apiSaveAward(as(S, 'b@smschool.ac.th'), award({ title: 'ครูดีเด่น', recipientType: 'ครู', recipients: 'ครู A', advisors: [], recipientEmails: ['a@smschool.ac.th'] }));
  const key = S.apiListStaff(as(S, '')).find((p) => p.name === 'ครู A').key;
  const prof = S.apiStaffProfile(as(S, ''), { key });
  assert.equal(prof.works.length, 1);
  assert.equal(prof.awards.length, 2);
});

test('links: visible https links sorted by order', () => {
  const S = ready();
  S.dbInsertMany('LINKS', [
    { name: 'ระบบ B', icon: '📊', url: 'https://b.example', order: 2, visibility: 'สาธารณะ' },
    { name: 'ระบบ A', icon: '📝', url: 'https://a.example', order: 1, visibility: 'สาธารณะ' },
    { name: 'ภายใน', icon: '🔒', url: 'https://c.example', order: 3, visibility: 'เฉพาะครู' },
    { name: 'อันตราย', icon: '⚠', url: 'javascript:alert(1)', order: 4, visibility: 'สาธารณะ' },
  ]);
  assert.deepEqual(Array.from(S.apiListLinks(as(S, ''))).map((l) => l.name), ['ระบบ A', 'ระบบ B']);
  assert.equal(S.apiListLinks(as(S, 'a@smschool.ac.th')).length, 3);
});

test('search hints count matches across sections', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveNews(A, { title: 'แข่งขันคณิตคิดเร็ว', body: '', category: 'แข่งขัน', visibility: 'สาธารณะ' });
  S.apiSaveWork(A, work({ title: 'สื่อคณิตคิดเร็ว' }));
  S.apiSaveAward(A, award({ competition: 'คณิตคิดเร็ว ระดับเขต' }));
  const h = S.apiSearchHints(as(S, ''), { q: 'คิดเร็ว' });
  assert.deepEqual({ ...h }, { news: 1, works: 1, awards: 1, trainings: 0 });
});

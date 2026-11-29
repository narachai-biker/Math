const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3, toRecords } = require('./fixtures/grades-1-2569');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [
    { email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' },
  ]);
  S.dbInsertMany('GRADES', toRecords(lowerM3, { year: 2569, term: 1, subjectCode: 'ค23101', subjectName: 'พื้นฐาน', grade: 'ม.3',
    enteredBy: 'a@smschool.ac.th' }));
  return S;
}
const as = (S, email) => { S.__setEmail(email); return S; };
const AUTH = 'กรุณาเข้าสู่ระบบด้วยบัญชี @smschool.ac.th ที่ได้รับสิทธิ์';
const doc = (vis) => ({ title: 'ข้อสอบ', category: 'ข้อสอบเก่า', url: 'https://drive.google.com/file/d/abcdefghij/view', visibility: vis });

test('public cannot save documents; teacher can', () => {
  const S = ready();
  const r = as(S, '').api('docs.save', doc('สาธารณะ'));
  assert.equal(r.ok, false);
  assert.equal(r.error, AUTH);
  const t = as(S, 'a@smschool.ac.th').api('docs.save', doc('สาธารณะ'));
  assert.equal(t.ok, true);
  assert.equal(typeof t.data.createdAt, 'string'); // Dates serialised for google.script.run
});

test('school staff outside the department: rooms yes, edits and staff files no', () => {
  const S = ready();
  const saved = as(S, 'a@smschool.ac.th').api('docs.save', doc('เฉพาะครู')).data;
  as(S, 'other@smschool.ac.th');
  const a = S.api('achievement.get', { filter: {} });
  assert.equal(a.ok, true);
  assert.equal(a.data.rooms.length, 12);
  assert.equal(S.api('docs.save', doc('สาธารณะ')).ok, false);
  const open = S.api('file.open', { kind: 'doc', id: saved.id });
  assert.equal(open.ok, false);
  assert.equal(as(S, '').api('achievement.get', { filter: {} }).data.rooms, undefined);
});

test('file.open returns url for visible docs and counts the open', () => {
  const S = ready();
  const saved = as(S, 'a@smschool.ac.th').api('docs.save', doc('สาธารณะ')).data;
  const r = as(S, '').api('file.open', { kind: 'doc', id: saved.id });
  assert.equal(r.ok, true);
  assert.match(r.data.url, /abcdefghij/);
  assert.equal(S.openCounts()[saved.id], 1);
});

test('admin-only routes reject teachers', () => {
  const S = ready();
  S.ROUTES['adminonly'] = { auth: 'admin', fn: () => 'ok' };
  assert.equal(as(S, 'a@smschool.ac.th').api('adminonly', {}).ok, false);
  assert.equal(as(S, 'narachai@smschool.ac.th').api('adminonly', {}).data, 'ok');
});

test('bootstrap returns user, settings and categories for anyone', () => {
  const S = ready();
  const r = as(S, '').api('bootstrap', {});
  assert.equal(r.ok, true);
  assert.equal(r.data.user.role, 'public');
  assert.equal(r.data.categories.length, 5);
  assert.ok('bannerUrl' in r.data.settings);
});

test('my.items lists only the caller\'s docs and trainings', () => {
  const S = ready();
  as(S, 'a@smschool.ac.th').api('docs.save', doc('สาธารณะ'));
  as(S, 'narachai@smschool.ac.th').api('docs.save', doc('สาธารณะ'));
  const r = as(S, 'a@smschool.ac.th').api('my.items', {});
  assert.equal(r.data.docs.length, 1);
  assert.equal(r.data.trainings.length, 0);
});

test('unknown action and thrown errors become {ok:false}', () => {
  const S = ready();
  assert.deepEqual({ ...S.api('nope', {}) }, { ok: false, error: 'ไม่พบคำสั่ง' });
  S.ROUTES['boom'] = { auth: 'public', fn: () => { throw new Error('x'); } };
  assert.deepEqual({ ...S.api('boom', {}) }, { ok: false, error: 'x' });
});

test('doGet serves Index with page param and allows framing', () => {
  const S = ready();
  S.doGet({ parameter: {} });
  const ev = S.__html.find((c) => c[0] === 'evaluate');
  assert.equal(ev[1].page, 'home');
  assert.ok(S.__html.some((c) => c[0] === 'setXFrameOptionsMode' && c[1] === 'ALLOWALL'));
  assert.ok(S.__html.some((c) => c[0] === 'addMetaTag' && c[1] === 'viewport'));
  S.doGet({ parameter: { page: '<script>' } });
  const ev2 = S.__html.filter((c) => c[0] === 'evaluate').pop();
  assert.equal(ev2[1].page, 'home');
});

// Regression tests for the second final review (grades entry + staff directory)
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'secret.a@smschool.ac.th', name: 'ครู A', role: 'ครู' }, { email: 'b@smschool.ac.th', name: '', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = () => ({ name: 'c.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });
const room = (n, o) => Object.assign({ room: n, g4: 1 }, o);
const entry = (o) => Object.assign({ year: 2569, term: 1, subjectCode: 'ค23101', subjectName: 'พื้นฐาน', grade: 'ม.3', rooms: [room(1)] }, o);

test('R1: hidden emails never reach the public via profile, trainings or docs payloads', () => {
  const S = ready();
  const A = as(S, 'secret.a@smschool.ac.th');
  S.apiSaveProfile(A, { showEmail: false });
  S.apiCreateTraining(A, { title: 'อบรม', startDate: '2026-03-01', hours: 3, visibility: 'สาธารณะ', upload: pdf() });
  S.apiSaveDocument(A, { title: 'แผน', category: 'c', url: 'https://x.y/1', visibility: 'สาธารณะ' });
  const pub = as(S, '');
  const key = S.apiListStaff(pub).find((p) => p.name === 'ครู A').key;
  for (const payload of [S.apiStaffProfile(pub, { key }), S.apiListTrainings(pub, {}), S.apiListDocuments(pub, {}), S.apiListStaff(pub)]) {
    assert.ok(!JSON.stringify(payload).includes('secret.a'), JSON.stringify(payload).slice(0, 300));
  }
  // teachers still see emails
  assert.ok(JSON.stringify(S.apiListTrainings(as(S, 'b@smschool.ac.th'), {})).includes('secret.a@smschool.ac.th'));
});

test('R1: public can still filter docs by owner and open a public certificate by key', () => {
  const S = ready();
  const A = as(S, 'secret.a@smschool.ac.th');
  const t = S.apiCreateTraining(A, { title: 'อบรม', startDate: '2026-03-01', hours: 3, visibility: 'สาธารณะ', upload: pdf() });
  S.apiSaveDocument(A, { title: 'แผน', category: 'c', url: 'https://x.y/1', visibility: 'สาธารณะ' });
  const pub = as(S, '');
  const docs = S.apiListDocuments(pub, {});
  const ownerKey = docs.facets.owners[0].email;
  assert.equal(S.apiListDocuments(pub, { owner: ownerKey }).items.length, 1);
  const part = S.apiListTrainings(pub, {}).items[0].participants[0];
  assert.ok(part.key);
  assert.equal(part.email, '');
  S.__setEmail('');
  const r = S.api('file.open', { kind: 'cert', id: t.id, key: part.key });
  assert.equal(r.ok, true, r.error);
});

test('R2: blank USERS name never shows the email publicly', () => {
  const S = ready();
  const names = S.apiListStaff(as(S, '')).map((p) => p.name);
  assert.ok(!names.some((n) => n.includes('@')), names.join());
});

test('R3: withLock flushes spreadsheet writes before releasing the lock', () => {
  const S = ready();
  const order = [];
  S.SpreadsheetApp.flush = () => order.push('flush');
  S.LockService.getScriptLock = () => ({ waitLock: () => order.push('lock'), tryLock: () => true, releaseLock: () => order.push('release') });
  S.withLock(() => S.withLock(() => 1));
  assert.deepEqual(order, ['lock', 'flush', 'release']);
});

test('R3: duplicate check inside the lock ignores a stale cache', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'secret.a@smschool.ac.th'), entry());
  // simulate a stale cache written by a concurrent reader before the insert
  S.CacheService.getScriptCache().put('t:GRADES', '[]');
  assert.throws(() => S.apiSaveGradeEntry(as(S, 'b@smschool.ac.th'), entry()), /มีข้อมูลแล้ว/);
});

test('R4: a room with no students entered is rejected', () => {
  const S = ready();
  assert.throws(() => S.apiSaveGradeEntry(as(S, 'secret.a@smschool.ac.th'), entry({ rooms: [room(1), { room: 2 }] })),
    /ห้อง 2: ยังไม่ได้กรอกจำนวนนักเรียน/);
  assert.equal(S.dbList('GRADES').length, 0);
});

test('M2: subject codes are trimmed and upper-cased once', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'secret.a@smschool.ac.th'), entry({ subjectCode: ' i30201 ' }));
  assert.equal(S.dbList('GRADES')[0].subjectCode, 'I30201');
  assert.equal(S.filterGradeRows(S.dbList('GRADES'), { subject: 'I30201' }).length, 1);
});

test('M6: profile keeps following the USERS name unless the teacher set a different one', () => {
  const S = ready();
  S.apiSaveProfile(as(S, 'secret.a@smschool.ac.th'), { name: 'ครู A', position: 'x' });
  S.dbUpdate = S.dbUpdate;
  S.dbDeleteWhere('USERS', (u) => u.email === 'secret.a@smschool.ac.th');
  S.dbInsert('USERS', { email: 'secret.a@smschool.ac.th', name: 'ครู A (เปลี่ยนชื่อ)', role: 'ครู' });
  assert.ok(S.apiListStaff(as(S, '')).some((p) => p.name === 'ครู A (เปลี่ยนชื่อ)'));
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbUpdate = S.dbUpdate;
  S.dbDeleteWhere('USERS', () => true);
  S.dbInsertMany('USERS', [
    { email: 'narachai@smschool.ac.th', name: 'ครูนราชัย', role: 'แอดมิน' },
    { email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' },
    { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' },
    { email: 'x@smschool.ac.th', name: 'ไม่ใช่ครูหมวด', role: '' },
  ]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const img = () => ({ name: 'me.jpg', mimeType: 'image/jpeg', base64: Buffer.from('jpegdata').toString('base64') });

test('teachers without a profile row are listed with their name; non-department users are not', () => {
  const S = ready();
  const list = S.apiListStaff(as(S, ''));
  assert.deepEqual(Array.from(list).map((p) => p.name).sort(), ['ครู A', 'ครู B', 'ครูนราชัย']);
  assert.ok(list.every((p) => p.key && p.key.length >= 8));
});

test('first save creates the profile row; later saves update it', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveProfile(A, { position: 'ครูชำนาญการ', deptRole: 'หัวหน้างานวัดผล', schoolDuties: 'งานทะเบียน, หัวหน้าระดับ ม.3',
    subjects: 'ค21101', phone: '081-111-1111', line: 'teacherA', showEmail: true, showPhone: false, showLine: true });
  S.apiSaveProfile(A, { position: 'ครูชำนาญการพิเศษ' });
  const rows = S.dbList('STAFF');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].position, 'ครูชำนาญการพิเศษ');
  assert.equal(rows[0].phone, '081-111-1111');
});

test('public sees only contacts the teacher chose to show; teachers see all', () => {
  const S = ready();
  S.apiSaveProfile(as(S, 'a@smschool.ac.th'), { phone: '081-111-1111', line: 'teacherA', showEmail: false, showPhone: false, showLine: true });
  const pub = S.apiListStaff(as(S, '')).find((p) => p.name === 'ครู A');
  assert.equal(pub.phone, '');
  assert.equal(pub.email, '');
  assert.equal(pub.line, 'teacherA');
  assert.ok(!JSON.stringify(S.apiListStaff(as(S, ''))).includes('081-111-1111'));
  const t = S.apiListStaff(as(S, 'b@smschool.ac.th')).find((p) => p.name === 'ครู A');
  assert.equal(t.phone, '081-111-1111');
  assert.equal(t.email, 'a@smschool.ac.th');
});

test('school duties are a list', () => {
  const S = ready();
  S.apiSaveProfile(as(S, 'a@smschool.ac.th'), { schoolDuties: 'งานทะเบียน, หัวหน้าระดับ ม.3' });
  const p = S.apiListStaff(as(S, '')).find((x) => x.name === 'ครู A');
  assert.deepEqual(Array.from(p.schoolDuties), ['งานทะเบียน', 'หัวหน้าระดับ ม.3']);
});

test('only self or admin can edit a profile', () => {
  const S = ready();
  assert.throws(() => S.apiSaveProfile(as(S, 'b@smschool.ac.th'), { email: 'a@smschool.ac.th', position: 'x' }), /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  S.apiSaveProfile(as(S, 'narachai@smschool.ac.th'), { email: 'a@smschool.ac.th', position: 'แอดมินแก้' });
  assert.equal(S.apiListStaff(as(S, '')).find((x) => x.name === 'ครู A').position, 'แอดมินแก้');
  assert.throws(() => S.apiSaveProfile(as(S, 'narachai@smschool.ac.th'), { email: 'x@smschool.ac.th', position: 'y' }), /ไม่พบครู/);
});

test('canEdit flag on list items', () => {
  const S = ready();
  const l = S.apiListStaff(as(S, 'a@smschool.ac.th'));
  assert.equal(l.find((x) => x.name === 'ครู A').canEdit, true);
  assert.equal(l.find((x) => x.name === 'ครู B').canEdit, false);
});

test('photo upload makes a public thumbnail url and trashes the previous photo', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveProfile(A, { photo: img() });
  const first = S.dbList('STAFF')[0].photoFileId;
  assert.match(S.dbList('STAFF')[0].photoUrl, /^https:\/\/drive\.google\.com\/thumbnail\?id=.+&sz=w400$/);
  assert.equal(S.__drive.items.get(first).sharing.access, 'ANYONE_WITH_LINK');
  S.apiSaveProfile(A, { photo: img() });
  assert.equal(S.__drive.items.get(first).trashed, true);
  assert.notEqual(S.dbList('STAFF')[0].photoFileId, first);
});

test('order column sorts first, then name; blanks last', () => {
  const S = ready();
  S.apiSaveProfile(as(S, 'narachai@smschool.ac.th'), { email: 'b@smschool.ac.th', order: 1 });
  S.apiSaveProfile(as(S, 'narachai@smschool.ac.th'), { email: 'narachai@smschool.ac.th', order: 2 });
  assert.deepEqual(Array.from(S.apiListStaff(as(S, ''))).map((p) => p.name), ['ครู B', 'ครูนราชัย', 'ครู A']);
});

test('profile shows joined trainings and visible docs', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const pdf = { name: 'c.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') };
  S.apiCreateTraining(A, { title: 'อบรม 1', startDate: '2026-03-01', hours: 3, visibility: 'สาธารณะ', upload: pdf });
  S.apiSaveDocument(A, { title: 'แผนสาธารณะ', category: 'c', url: 'https://x.y/1', visibility: 'สาธารณะ' });
  S.apiSaveDocument(A, { title: 'แผนลับ', category: 'c', url: 'https://x.y/2', visibility: 'เฉพาะครู' });
  const key = S.apiListStaff(as(S, '')).find((p) => p.name === 'ครู A').key;
  const pub = S.apiStaffProfile(as(S, ''), { key });
  assert.equal(pub.person.name, 'ครู A');
  assert.equal(pub.trainings.length, 1);
  assert.deepEqual(Array.from(pub.docs).map((d) => d.title), ['แผนสาธารณะ']);
  assert.equal(S.apiStaffProfile(as(S, 'b@smschool.ac.th'), { key }).docs.length, 2);
  assert.throws(() => S.apiStaffProfile(as(S, ''), { key: 'nope' }), /ไม่พบ/);
});

test('routes', () => {
  const S = ready();
  S.__setEmail('');
  assert.equal(S.api('staff.list', {}).ok, true);
  assert.equal(S.api('staff.save', { position: 'x' }).ok, false);
  S.__setEmail('a@smschool.ac.th');
  assert.equal(S.api('staff.save', { position: 'x' }).ok, true);
});

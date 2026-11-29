const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const USERS = [
  { email: 'narachai@smschool.ac.th', name: 'ครูนราชัย', role: 'แอดมิน', duty: 'หัวหน้ากลุ่มสาระ, เลขากลุ่มสาระ' },
  { email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู', duty: '' },
  { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู', duty: '' },
];
const S = loadServer({ sheets: { 'ประวัติ': [['เวลา', 'อีเมล', 'การกระทำ', 'แท็บ', 'id']] } });
const admin = S.resolveUser(' Narachai@SMSCHOOL.ac.th ', USERS);
const teacherA = S.resolveUser('a@smschool.ac.th', USERS);
const teacherB = S.resolveUser('b@smschool.ac.th', USERS);
const pub = S.resolveUser('', USERS);

test('admin email matched case-insensitively and trimmed', () => {
  assert.equal(admin.isAdmin, true);
  assert.equal(admin.isTeacher, true);
  assert.equal(admin.role, 'admin');
  assert.equal(admin.email, 'narachai@smschool.ac.th');
  assert.deepEqual(Array.from(admin.duty), ['หัวหน้ากลุ่มสาระ', 'เลขากลุ่มสาระ']);
});

test('school staff outside the department is public but isSchool', () => {
  const u = S.resolveUser('other@smschool.ac.th', USERS);
  assert.equal(u.role, 'public');
  assert.equal(u.isTeacher, false);
  assert.equal(u.isSchool, true);
});

test('anonymous visitor is public and not school', () => {
  assert.equal(pub.role, 'public');
  assert.equal(pub.isSchool, false);
  assert.equal(S.resolveUser('x@gmail.com', USERS).isSchool, false);
});

test('canEdit: owner or admin only', () => {
  assert.equal(S.canEdit(teacherA, { owner: teacherB.email }), false);
  assert.equal(S.canEdit(teacherB, { owner: 'B@smschool.ac.th' }), true);
  assert.equal(S.canEdit(admin, { owner: teacherB.email }), true);
  assert.equal(S.canEdit(pub, { owner: '' }), false);
  assert.equal(S.canEdit(teacherA, { createdBy: teacherA.email }, 'createdBy'), true);
});

test('filterVisible hides staff-only items from the public', () => {
  const items = [{ visibility: 'สาธารณะ' }, { visibility: 'เฉพาะครู' }];
  assert.equal(S.filterVisible(pub, items).length, 1);
  assert.equal(S.filterVisible(teacherA, items).length, 2);
});

test('logAction appends one row to ประวัติ', () => {
  S.logAction(teacherA, 'create', 'DOCS', 'abc');
  const data = S.__active.getSheetByName('ประวัติ').data;
  assert.equal(data.length, 2);
  assert.equal(data[1][1], 'a@smschool.ac.th');
  assert.equal(data[1][2], 'create');
  assert.equal(data[1][4], 'abc');
});

test('currentUser reads Session email and ผู้ใช้ tab', () => {
  const T = loadServer({
    email: 'a@smschool.ac.th',
    sheets: { 'ผู้ใช้': [['อีเมล', 'ชื่อ', 'บทบาท', 'หน้าที่พิเศษ'], ['a@smschool.ac.th', 'ครู A', 'ครู', '']] },
  });
  const u = T.currentUser();
  assert.equal(u.role, 'teacher');
  assert.equal(u.name, 'ครู A');
});

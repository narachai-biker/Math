const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const DOC_HEADERS = ['id', 'ชื่อ', 'หมวด', 'วิชา', 'ชั้น', 'ภาคเรียน', 'ปีการศึกษา', 'ลิงก์', 'fileId', 'เจ้าของ', 'การมองเห็น', 'วันที่'];
const USERS = [['อีเมล', 'ชื่อ', 'บทบาท', 'หน้าที่พิเศษ'],
  ['narachai@smschool.ac.th', 'ครูนราชัย', 'แอดมิน', ''],
  ['a@smschool.ac.th', 'ครู A', 'ครู', ''],
  ['b@smschool.ac.th', 'ครู B', 'ครู', '']];

function server() {
  const S = loadServer({ sheets: {
    'เอกสาร': [DOC_HEADERS], 'ผู้ใช้': USERS, 'ประวัติ': [['เวลา', 'อีเมล', 'การกระทำ', 'แท็บ', 'id']],
  } });
  // Drive/Stats helpers land in later tasks: stub here
  S.saveUpload = (u, path) => ({ fileId: 'f-' + u.name, url: 'https://drive/f-' + u.name, path });
  S.applySharing = () => {};
  S.openCounts = () => ({});
  return S;
}
const users = (S) => S.dbList('USERS');
const as = (S, email) => S.resolveUser(email, users(S));
const docs = (S, list) => list.map((d, i) => Object.assign({ id: 'd' + i, visibility: 'สาธารณะ',
  createdAt: new Date(Date.UTC(2026, 0, i + 1)), owner: 'a@smschool.ac.th' }, d));

test('search: tokens trimmed, all must match', () => {
  const S = server();
  const list = docs(S, [{ title: 'แผนการสอน ค21101' }, { title: 'ใบงาน ค21101' }, { title: 'แผนการสอน ค22101' }]);
  const r = S.searchDocuments(list, { q: '  ค21101   แผน ' });
  assert.deepEqual(Array.from(r).map((d) => d.title), ['แผนการสอน ค21101']);
});

test('search is case-insensitive for English text', () => {
  const S = server();
  const list = docs(S, [{ title: 'ใบงาน pdf' }, { title: 'อื่น' }]);
  assert.equal(S.searchDocuments(list, { q: 'PDF' }).length, 1);
});

test('search also matches category, subject, grade, year and owner name', () => {
  const S = server();
  const list = docs(S, [{ title: 'x', category: 'ข้อสอบเก่า', grade: 'ม.2', year: 2568, ownerName: 'ครู B' }]);
  assert.equal(S.searchDocuments(list, { q: 'ข้อสอบ ม.2 2568 ครู B' }).length, 1);
});

test('filters and newest-first sort', () => {
  const S = server();
  const list = docs(S, [{ title: 'a', grade: 'ม.1' }, { title: 'b', grade: 'ม.1' }, { title: 'c', grade: 'ม.2' }]);
  const r = S.searchDocuments(list, { grade: 'ม.1' });
  assert.deepEqual(Array.from(r).map((d) => d.title), ['b', 'a']);
});

test('popular sort uses open counts', () => {
  const S = server();
  const list = docs(S, [{ title: 'a' }, { title: 'b' }, { title: 'c' }]);
  const r = S.searchDocuments(list, { sort: 'popular' }, { d0: 5, d2: 9 });
  assert.deepEqual(Array.from(r).map((d) => d.title), ['c', 'a', 'b']);
});

test('public list hides staff-only docs; teacher sees them; items carry ownerName/canEdit', () => {
  const S = server();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveDocument(A, { title: 'สาธารณะ', category: 'ข้อสอบเก่า', url: 'https://x', visibility: 'สาธารณะ' });
  S.apiSaveDocument(A, { title: 'ลับ', category: 'ข้อสอบเก่า', url: 'https://y', visibility: 'เฉพาะครู' });
  assert.equal(S.apiListDocuments(as(S, ''), {}).items.length, 1);
  const t = S.apiListDocuments(A, {});
  assert.equal(t.items.length, 2);
  assert.equal(t.items[0].ownerName, 'ครู A');
  assert.equal(t.items[0].canEdit, true);
  assert.equal(S.apiListDocuments(as(S, 'b@smschool.ac.th'), {}).items[0].canEdit, false);
  assert.ok(t.facets.categories.includes('ข้อสอบเก่า'));
});

test('save requires a file or a link', () => {
  const S = server();
  assert.throws(() => S.apiSaveDocument(as(S, 'a@smschool.ac.th'), { title: 't', category: 'c' }), /กรุณาแนบไฟล์หรือใส่ลิงก์/);
});

test('upload is stored under คลังเอกสาร/<หมวด>/<ปี>', () => {
  const S = server();
  const d = S.apiSaveDocument(as(S, 'a@smschool.ac.th'), { title: 't', category: 'ใบงาน/ใบความรู้', year: 2569,
    visibility: 'สาธารณะ', upload: { name: 'a.pdf', mimeType: 'application/pdf', base64: 'AA==' } });
  assert.equal(d.fileId, 'f-a.pdf');
  assert.equal(d.owner, 'a@smschool.ac.th');
});

test('only owner or admin may edit or delete', () => {
  const S = server();
  const d = S.apiSaveDocument(as(S, 'b@smschool.ac.th'), { title: 'ของ B', category: 'c', url: 'https://b' });
  assert.throws(() => S.apiSaveDocument(as(S, 'a@smschool.ac.th'), { id: d.id, title: 'แก้', category: 'c', url: 'https://b' }),
    /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  assert.throws(() => S.apiDeleteDocument(as(S, 'a@smschool.ac.th'), { id: d.id }), /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  const e = S.apiSaveDocument(as(S, 'narachai@smschool.ac.th'), { id: d.id, title: 'แอดมินแก้', category: 'c', url: 'https://b' });
  assert.equal(e.title, 'แอดมินแก้');
  assert.equal(e.owner, 'b@smschool.ac.th');
  S.apiDeleteDocument(as(S, 'narachai@smschool.ac.th'), { id: d.id });
  assert.equal(S.dbList('DOCS').length, 0);
});

test('changing visibility re-applies Drive sharing', () => {
  const S = server();
  const calls = [];
  S.applySharing = (id, vis) => calls.push([id, vis]);
  const A = as(S, 'a@smschool.ac.th');
  const d = S.apiSaveDocument(A, { title: 't', category: 'c', visibility: 'เฉพาะครู',
    upload: { name: 'a.pdf', mimeType: 'application/pdf', base64: 'AA==' } });
  S.apiSaveDocument(A, { id: d.id, title: 't', category: 'c', visibility: 'สาธารณะ' });
  assert.deepEqual(calls, [['f-a.pdf', 'เฉพาะครู'], ['f-a.pdf', 'สาธารณะ']]);
});

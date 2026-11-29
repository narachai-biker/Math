const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const plain = (x) => JSON.parse(JSON.stringify(x));
const DOC_HEADERS = ['id', 'ชื่อ', 'หมวด', 'วิชา', 'ชั้น', 'ภาคเรียน', 'ปีการศึกษา', 'ลิงก์', 'fileId', 'เจ้าของ', 'การมองเห็น', 'วันที่'];

function server(extra) {
  return loadServer({ sheets: Object.assign({ 'เอกสาร': [DOC_HEADERS], 'ตั้งค่า': [['คีย์', 'ค่า']] }, extra || {}) });
}

test('rowsToObjects maps by header text, ignores extra columns and blank rows', () => {
  const S = server();
  const rows = S.rowsToObjects([
    ['ชื่อ', 'อื่นๆ', 'id'],
    ['แผน 1', 'x', 'a1'],
    ['', '', ''],
    ['แผน 2', 'y', 'a2'],
  ], S.CONFIG.TABLES.DOCS.fields);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, 'a1');
  assert.equal(rows[1].title, 'แผน 2');
  assert.equal(rows[0].other, undefined);
});

test('objectToRow follows the sheet header order', () => {
  const S = server();
  const row = S.objectToRow({ id: 'z', title: 'T' }, ['ชื่อ', 'id', 'unknown'], S.CONFIG.TABLES.DOCS.fields);
  assert.deepEqual(plain(row), ['T', 'z', '']);
});

test('insert → list → update → delete round trip on DOCS', () => {
  const S = server();
  const d = S.dbInsert('DOCS', { title: 'ใบงาน 1', category: 'ใบงาน/ใบความรู้' });
  assert.ok(d.id && d.id.length === 8);
  assert.equal(S.dbList('DOCS').length, 1);
  S.dbUpdate('DOCS', d.id, { title: 'ใบงาน 1 (แก้)' });
  assert.equal(S.dbList('DOCS')[0].title, 'ใบงาน 1 (แก้)');
  assert.equal(S.dbList('DOCS')[0].category, 'ใบงาน/ใบความรู้');
  S.dbDelete('DOCS', d.id);
  assert.equal(S.dbList('DOCS').length, 0);
});

test('header order swapped in the sheet still maps correctly', () => {
  const S = server({ 'เอกสาร': [['ชื่อ', 'id'], ['สลับ', 'q1']] });
  S.dbInsert('DOCS', { id: 'q2', title: 'ใหม่' });
  const sheet = S.__active.getSheetByName('เอกสาร');
  assert.deepEqual(plain(sheet.data[2]), ['ใหม่', 'q2']);
  assert.equal(S.dbList('DOCS').find((r) => r.id === 'q1').title, 'สลับ');
});

test('dbList is cached and invalidated by writes', () => {
  const S = server();
  S.dbInsert('DOCS', { title: 'a' });
  assert.equal(S.dbList('DOCS').length, 1);
  // change sheet behind the cache's back: cached value still returned
  S.__active.getSheetByName('เอกสาร').appendRow(['zz', 'แอบเพิ่ม']);
  assert.equal(S.dbList('DOCS').length, 1);
  S.dbInsert('DOCS', { title: 'b' });
  assert.equal(S.dbList('DOCS').length, 3);
});

test('dbInsertMany and dbDeleteWhere', () => {
  const S = server();
  assert.equal(S.dbInsertMany('DOCS', [{ title: 'a' }, { title: 'b' }, { title: 'c' }]), 3);
  assert.equal(S.dbDeleteWhere('DOCS', (o) => o.title !== 'b'), 2);
  assert.deepEqual(plain(S.dbList('DOCS').map((r) => r.title)), ['b']);
});

test('dbUpdate on missing id throws Thai message', () => {
  const S = server();
  assert.throws(() => S.dbUpdate('DOCS', 'nope', {}), /ไม่พบรายการ/);
});

test('settings get/set', () => {
  const S = server();
  assert.equal(S.getSetting('MISSING'), '');
  S.setSetting('BANNER_URL', 'https://x/y.png');
  S.setSetting('BANNER_URL', 'https://x/z.png');
  assert.equal(S.getSetting('BANNER_URL'), 'https://x/z.png');
  assert.equal(S.dbList('SETTINGS').length, 1);
});

test('GRADES table opens the spreadsheet named in GRADES_FILE_ID', () => {
  const S = loadServer({
    sheets: { 'ตั้งค่า': [['คีย์', 'ค่า'], ['GRADES_FILE_ID', 'g1']] },
    spreadsheets: [{ id: 'g1', name: 'grades', sheets: { 'ข้อมูล': [['ปีการศึกษา', 'ห้อง', '4'], [2569, 1, 31]] } }],
  });
  const rows = S.dbList('GRADES');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].g4, 31);
});

test('withLock is re-entrant: nested calls take the script lock once', () => {
  const S = server();
  let waits = 0;
  S.LockService.getScriptLock = () => ({ waitLock: () => { waits++; }, releaseLock: () => {} });
  const v = S.withLock(() => S.withLock(() => 42));
  assert.equal(v, 42);
  assert.equal(waits, 1);
});

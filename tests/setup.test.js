const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

test('setup is idempotent and creates every tab with exact headers', () => {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.setup();
  const T = S.CONFIG.TABLES;
  for (const key of Object.keys(T).filter((k) => !T[k].external)) {
    const tabs = S.__active.getSheets().filter((s) => s.name === T[key].sheet);
    assert.equal(tabs.length, 1, key);
    assert.deepEqual(Array.from(tabs[0].data[0]), Array.from(T[key].fields).map((f) => f[1]), key);
  }
  const users = S.dbList('USERS');
  assert.equal(users.length, 1);
  assert.equal(users[0].email, 'narachai@smschool.ac.th');
  assert.equal(users[0].role, 'แอดมิน');
  assert.ok(S.getSetting('ROOT_FOLDER_ID'));
  const gid = S.getSetting('GRADES_FILE_ID');
  const grades = S.__spreadsheets.get(gid);
  assert.deepEqual(Array.from(grades.getSheets()).map((s) => s.name).sort(), ['กรอกใหม่', 'ข้อมูล', 'ตรวจสอบ']);
  assert.equal(S.dbList('DOC_CATEGORIES').length, 5);
  assert.ok(Number(S.getSetting('CURRENT_ACADEMIC_YEAR')) >= 2569);
  const roots = [...S.__drive.items.values()].filter((r) => r.name === 'เว็บกลุ่มสาระคณิตศาสตร์');
  assert.equal(roots.length, 1);
});

test('onOpen registers the sheet menu', () => {
  const S = loadServer();
  S.onOpen();
  const labels = S.__state.menu.items.map((i) => i[0]);
  assert.ok(labels.includes('ตั้งค่าครั้งแรก'));
  assert.ok(labels.includes('นำเข้าไฟล์ผลสัมฤทธิ์เดิม…'));
  for (const [, fn] of S.__state.menu.items) assert.equal(typeof S[fn], 'function', fn);
});

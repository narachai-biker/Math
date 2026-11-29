const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3 } = require('./fixtures/grades-1-2569');

function ready(opts) {
  const S = loadServer(Object.assign({ email: 'narachai@smschool.ac.th' }, opts));
  S.setup();
  return S;
}

test('importGradeFile adds rows, re-import replaces, unknown sheets are skipped', () => {
  const S = ready({ spreadsheets: [{ id: 'oldGradeFile1', name: 'ผลสัมฤทธิ์ทางการเรียนกลุ่มสาระฯคณิตศาสตร์ 1/2569 (ม.ต้น)',
    sheets: { 'พื้นฐาน ม.3': lowerM3, 'สรุป': [['x']] } }] });
  const r1 = S.importGradeFile('https://docs.google.com/spreadsheets/d/oldGradeFile1/edit');
  assert.equal(r1.added, 12);
  assert.equal(r1.replaced, 0);
  assert.deepEqual(Array.from(r1.skippedSheets), ['สรุป']);
  const r2 = S.importGradeFile('oldGradeFile1');
  assert.equal(r2.added, 0);
  assert.equal(r2.replaced, 12);
  const rows = S.dbList('GRADES');
  assert.equal(rows.length, 12);
  assert.equal(rows[0].level, 'ม.ต้น');
  assert.equal(rows[0].subjectType, 'พื้นฐาน');
  assert.equal(S.summarizeGrades(rows).pct2, 83.77);
});

test('importGradeFile refuses a file whose name has no term/year/level', () => {
  const S = ready({ spreadsheets: [{ id: 'badNameFile01', name: 'ไฟล์อะไรก็ไม่รู้', sheets: {} }] });
  assert.throws(() => S.importGradeFile('badNameFile01'), /ชื่อไฟล์/);
});

test('writeGradeCheck lists mismatched rooms in ตรวจสอบ', () => {
  const S = ready({ spreadsheets: [{ id: 'oldGradeFile1', name: 'x 1/2569 (ม.ต้น)', sheets: { 'พื้นฐาน ม.3': lowerM3 } }] });
  S.importGradeFile('oldGradeFile1');
  assert.equal(S.writeGradeCheck(), 5);
  assert.equal(S.dbList('GRADES_CHECK').length, 5);
});

test('prepare and commit a new term entry', () => {
  const S = ready({ spreadsheets: [{ id: 'oldGradeFile1', name: 'x 1/2569 (ม.ต้น)', sheets: { 'พื้นฐาน ม.3': lowerM3 } }] });
  S.importGradeFile('oldGradeFile1');
  assert.equal(S.prepareGradeEntry({ year: 2569, term: 1 }, { year: 2569, term: 2 }), 12);
  // teacher fills two rooms only
  const sheet = S.__spreadsheets.get(S.getSetting('GRADES_FILE_ID')).getSheetByName('กรอกใหม่');
  const head = sheet.data[0];
  const c4 = head.indexOf('4');
  sheet.data[1][c4] = 30;
  sheet.data[2][c4] = 31;
  S.dbInvalidate('GRADES_ENTRY');
  assert.equal(S.commitGradeEntry(), 2);
  assert.equal(S.filterGradeRows(S.dbList('GRADES'), { year: 2569, term: 2 }).length, 2);
  assert.equal(S.dbList('GRADES_ENTRY').length, 10); // unfilled rooms stay for later
});

test('importTrainingFolders adds parseable folders and lists the rest', () => {
  const S = ready({ driveItems: [
    { id: 'certParent', type: 'folder', name: 'เกียรติบัตรหมวดคณิต', parent: 'root' },
    { id: 'f411', type: 'folder', name: '41.1 อบรมบอร์ดเกม (13 ธ.ค. 68)', parent: 'certParent' },
    { id: 'fbad', type: 'folder', name: 'ไม่มีเลข', parent: 'certParent' },
  ] });
  const r = S.importTrainingFolders('https://drive.google.com/drive/folders/certParent');
  assert.equal(r.added, 1);
  assert.deepEqual(Array.from(r.skipped), ['ไม่มีเลข']);
  const t = S.dbList('TRAININGS')[0];
  assert.equal(t.seq, 41.1);
  assert.equal(t.folderId, 'f411');
  assert.equal(S.importTrainingFolders('certParent').added, 0);
});

test('importDocsFromFolder is idempotent and reads one level of subfolders', () => {
  const S = ready({ driveItems: [
    { id: 'docParentFolder', type: 'folder', name: 'ข้อสอบ', parent: 'root' },
    { id: 'file1', type: 'file', name: 'ข้อสอบกลางภาค ม.1.pdf', parent: 'docParentFolder', mimeType: 'application/pdf' },
    { id: 'sub1', type: 'folder', name: '2568', parent: 'docParentFolder' },
    { id: 'file2', type: 'file', name: 'ข้อสอบปลายภาค.docx', parent: 'sub1', mimeType: 'application/msword' },
  ] });
  const r = S.importDocsFromFolder('docParentFolder', { category: 'ข้อสอบเก่า', year: 2568, visibility: 'เฉพาะครู' });
  assert.equal(r.added, 2);
  const titles = Array.from(S.dbList('DOCS')).map((d) => d.title).sort();
  assert.deepEqual(titles, ['ข้อสอบกลางภาค ม.1', 'ข้อสอบปลายภาค']);
  assert.equal(S.dbList('DOCS')[0].owner, 'narachai@smschool.ac.th');
  assert.equal(S.importDocsFromFolder('docParentFolder', { category: 'ข้อสอบเก่า' }).added, 0);
});

// Regression tests for the final whole-branch review findings
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3 } = require('./fixtures/grades-1-2569');

function ready(opts) {
  const S = loadServer(Object.assign({ email: 'narachai@smschool.ac.th' }, opts || {}));
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }, { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = () => ({ name: 'c.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });
const tform = (o) => Object.assign({ title: 'อบรม', startDate: '2026-03-31', endDate: '2026-03-31', hours: 6, visibility: 'สาธารณะ', upload: pdf() }, o);

// I1
test('I1: document links must be https', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  assert.throws(() => S.apiSaveDocument(A, { title: 't', category: 'c', url: "javascript:alert(1)" }), /ลิงก์ต้องขึ้นต้นด้วย https:\/\//);
  assert.throws(() => S.apiSaveDocument(A, { title: 't', category: 'c', url: 'data:text/html,x' }), /https/);
  assert.ok(S.apiSaveDocument(A, { title: 't', category: 'c', url: ' https://drive.google.com/file/d/abcdefghijk/view ' }).id);
});

// I2
test('I2: text starting with = + - @ is stored as text, not a formula', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const d = S.apiSaveDocument(A, { title: '=IMPORTDATA("https://x")', category: 'c', subject: '- ออนไลน์', url: 'https://x.y/z' });
  const raw = S.__active.getSheetByName('เอกสาร').raw;
  assert.ok(raw.includes('\'=IMPORTDATA("https://x")'));
  assert.ok(raw.includes("'- ออนไลน์"));
  assert.equal(S.dbList('DOCS').find((x) => x.id === d.id).title, '=IMPORTDATA("https://x")');
});

test('I2: setup formats free-text columns as plain text', () => {
  const S = ready();
  const formats = S.__active.getSheetByName('เอกสาร').formats || [];
  assert.ok(formats.some(([, f]) => f === '@'));
});

// I3
test('I3: recordHit uses tryLock and never waits for a busy lock', () => {
  const S = ready();
  let waited = false;
  S.LockService.getScriptLock = () => ({ waitLock: () => { waited = true; }, tryLock: () => false, releaseLock: () => {} });
  S.recordHit('page', 'home');
  assert.equal(waited, false);
});

test('I3: dbDeleteWhere rewrites in one pass instead of deleting row by row', () => {
  const S = ready();
  S.dbInsertMany('DOCS', Array.from({ length: 30 }, (_, i) => ({ title: 't' + i, category: i % 2 ? 'x' : 'y' })));
  const sheet = S.__active.getSheetByName('เอกสาร');
  let deletes = 0;
  const orig = sheet.deleteRow.bind(sheet);
  sheet.deleteRow = (r) => { deletes++; return orig(r); };
  assert.equal(S.dbDeleteWhere('DOCS', (o) => o.category === 'x'), 15);
  assert.equal(deletes, 0);
  assert.equal(S.dbList('DOCS').length, 15);
  assert.ok(S.dbList('DOCS').every((o) => o.category === 'y'));
});

test('I3: training certificate upload happens outside the script lock', () => {
  const S = ready();
  let locked = false;
  S.LockService.getScriptLock = () => ({ waitLock: () => { locked = true; }, tryLock: () => true, releaseLock: () => { locked = false; } });
  const origSave = S.saveUploadToFolder_;
  let uploadedWhileLocked = null;
  S.saveUploadToFolder_ = function () { uploadedWhileLocked = locked; return origSave.apply(null, arguments); };
  S.apiCreateTraining(as(S, 'a@smschool.ac.th'), tform());
  assert.equal(uploadedWhileLocked, false);
});

// I4
test('I4: grade parser skips non-room rows and stops on variant total rows', () => {
  const S = ready();
  const variant = lowerM3.map((r) => r.slice());
  variant[14][0] = 'รวมทั้งหมด';
  assert.equal(S.parseGradeTable(variant).length, 12);
  const noTotal = lowerM3.filter((r) => String(r[0]).trim() !== 'รวม');
  const parsed = S.parseGradeTableDetailed(noTotal);
  assert.equal(parsed.rows.length, 12);
  assert.equal(parsed.skipped, 3); // the three summary lines
  const roomText = lowerM3.map((r) => r.slice());
  roomText[2][0] = 'ม.3/1';
  assert.equal(S.parseGradeTableDetailed(roomText).rows.length, 11);
});

test('I4: importGradeFile reports skipped rows', () => {
  const S = ready({ spreadsheets: [{ id: 'oldGradeFile1', name: 'x 1/2569 (ม.ต้น)',
    sheets: { 'พื้นฐาน ม.3': lowerM3.filter((r) => String(r[0]).trim() !== 'รวม') } }] });
  const r = S.importGradeFile('oldGradeFile1');
  assert.equal(r.added, 12);
  assert.equal(r.skippedRows, 3);
});

// I5
test('I5: joining a legacy training whose folder is read-only falls back to our own folder', () => {
  const S = ready({ driveItems: [
    { id: 'certParent', type: 'folder', name: 'เกียรติบัตรหมวดคณิต', parent: 'root' },
    { id: 'legacy41', type: 'folder', name: '41.1 อบรมบอร์ดเกม (13 ธ.ค. 68)', parent: 'certParent', readOnly: true },
  ] });
  S.importTrainingFolders('certParent');
  const t = S.dbList('TRAININGS')[0];
  const p = S.apiJoinTraining(as(S, 'a@smschool.ac.th'), { trainingId: t.id, visibility: 'สาธารณะ', upload: pdf() });
  const file = S.__drive.items.get(p.fileId);
  const parent = S.__drive.items.get(file.parent);
  assert.equal(parent.name, '41.1. อบรมบอร์ดเกม (13 ธ.ค. 68)');
});

// I6
test('I6: imported documents never get their sharing changed', () => {
  const S = ready({ driveItems: [
    { id: 'docParentFolder', type: 'folder', name: 'x', parent: 'root' },
    { id: 'importedFile01', type: 'file', name: 'a.pdf', parent: 'docParentFolder', mimeType: 'application/pdf' },
  ] });
  S.importDocsFromFolder('docParentFolder', { category: 'ข้อสอบเก่า', visibility: 'เฉพาะครู' });
  const d = S.dbList('DOCS')[0];
  assert.equal(d.fileId, '');
  assert.match(d.url, /importedFile01/);
  S.apiSaveDocument(as(S, 'narachai@smschool.ac.th'), { id: d.id, title: d.title, category: d.category, visibility: 'สาธารณะ' });
  assert.equal(S.__drive.items.get('importedFile01').sharing, undefined);
});

// I7
test('I7: creator or admin can update a training; others cannot', () => {
  const S = ready();
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), tform());
  assert.throws(() => S.apiUpdateTraining(as(S, 'b@smschool.ac.th'), { id: t.id, hours: 12 }), /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  S.apiUpdateTraining(as(S, 'a@smschool.ac.th'), { id: t.id, title: 'อบรม (แก้)', hours: 12, startDate: '2026-04-01', endDate: '2026-04-02' });
  const row = S.dbList('TRAININGS')[0];
  assert.equal(row.title, 'อบรม (แก้)');
  assert.equal(row.hours, 12);
  assert.throws(() => S.apiUpdateTraining(as(S, 'a@smschool.ac.th'), { id: t.id, startDate: '2026-04-05', endDate: '2026-04-01' }), /วันสิ้นสุด/);
});

test('I7: a teacher can withdraw; admin can remove anyone; creator/admin can delete', () => {
  const S = ready();
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), tform());
  const pb = S.apiJoinTraining(as(S, 'b@smschool.ac.th'), { trainingId: t.id, visibility: 'สาธารณะ', upload: pdf() });
  S.apiLeaveTraining(as(S, 'b@smschool.ac.th'), { trainingId: t.id });
  assert.equal(S.dbList('TRAINING_PEOPLE').length, 1);
  assert.equal(S.__drive.items.get(pb.fileId).trashed, true);
  assert.throws(() => S.apiLeaveTraining(as(S, 'b@smschool.ac.th'), { trainingId: t.id, email: 'a@smschool.ac.th' }), /ไม่มีสิทธิ์/);
  assert.throws(() => S.apiDeleteTraining(as(S, 'b@smschool.ac.th'), { id: t.id }), /ไม่มีสิทธิ์/);
  S.apiDeleteTraining(as(S, 'narachai@smschool.ac.th'), { id: t.id });
  assert.equal(S.dbList('TRAININGS').length, 0);
  assert.equal(S.dbList('TRAINING_PEOPLE').length, 0);
});

test('I7: training routes are wired with teacher auth', () => {
  const S = ready();
  assert.equal(S.ROUTES['trainings.update'].auth, 'teacher');
  assert.equal(S.ROUTES['trainings.leave'].auth, 'teacher');
  assert.equal(S.ROUTES['trainings.delete'].auth, 'teacher');
});

// Re-graded minors with user-visible effect
test('commitGradeEntry keeps unfilled template rows', () => {
  const S = ready({ spreadsheets: [{ id: 'oldGradeFile1', name: 'x 1/2569 (ม.ต้น)', sheets: { 'พื้นฐาน ม.3': lowerM3 } }] });
  S.importGradeFile('oldGradeFile1');
  S.prepareGradeEntry({ year: 2569, term: 1 }, { year: 2569, term: 2 });
  const sheet = S.__spreadsheets.get(S.getSetting('GRADES_FILE_ID')).getSheetByName('กรอกใหม่');
  sheet.data[1][sheet.data[0].indexOf('4')] = 30;
  S.dbInvalidate('GRADES_ENTRY');
  assert.equal(S.commitGradeEntry(), 1);
  assert.equal(S.dbList('GRADES_ENTRY').length, 11);
});

test('lock timeouts reach users in Thai', () => {
  const S = ready();
  S.ROUTES['busy'] = { auth: 'public', fn: () => { throw new Error('Lock timeout: another process was holding the lock for too long.'); } };
  assert.equal(S.api('busy', {}).error, 'ระบบกำลังทำงานอื่นอยู่ กรุณาลองใหม่อีกครั้ง');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready(opts) {
  const S = loadServer(Object.assign({ email: 'narachai@smschool.ac.th' }, opts));
  S.setup();
  return S;
}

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

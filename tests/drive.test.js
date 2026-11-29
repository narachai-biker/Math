const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const b64 = (bytes) => Buffer.alloc(bytes, 1).toString('base64');
function server(opts) {
  return loadServer(Object.assign({ sheets: { 'ตั้งค่า': [['คีย์', 'ค่า'], ['ROOT_FOLDER_ID', 'rootF']] },
    driveItems: [{ id: 'rootF', type: 'folder', name: 'เว็บกลุ่มสาระคณิตศาสตร์', parent: 'root' }] }, opts || {}));
}

test('extractDriveId handles folder, file, ?id= and bare ids', () => {
  const S = server();
  assert.equal(S.extractDriveId('https://drive.google.com/drive/folders/1AbC_xyz?usp=sharing'), '1AbC_xyz');
  assert.equal(S.extractDriveId('https://drive.google.com/file/d/9Zz-1/view'), '9Zz-1');
  assert.equal(S.extractDriveId('https://docs.google.com/spreadsheets/d/SHEETid123/edit#gid=0'), 'SHEETid123');
  assert.equal(S.extractDriveId('https://drive.google.com/open?id=QQ11'), 'QQ11');
  assert.equal(S.extractDriveId('  rawID_1234567890  '), 'rawID_1234567890');
  assert.throws(() => S.extractDriveId('hello world'), /ลิงก์ Google Drive ไม่ถูกต้อง/);
});

test('validateUpload rejects files over 20 MB and empty files', () => {
  const S = server();
  assert.doesNotThrow(() => S.validateUpload({ name: 'a.pdf', mimeType: 'application/pdf', base64: b64(1000) }));
  assert.throws(() => S.validateUpload({ name: 'a.pdf', mimeType: 'application/pdf', base64: b64(20 * 1024 * 1024 + 1) }),
    /ไฟล์ใหญ่เกิน 20 MB/);
  assert.throws(() => S.validateUpload({ name: 'a.pdf', mimeType: 'application/pdf', base64: '' }), /ไม่พบไฟล์/);
});

test('ensureFolderPath creates missing folders once and reuses them', () => {
  const S = server();
  const f1 = S.ensureFolderPath(['คลังเอกสาร', 'ข้อสอบเก่า', '2569']);
  const f2 = S.ensureFolderPath(['คลังเอกสาร', 'ข้อสอบเก่า', '2569']);
  assert.equal(f1.getId(), f2.getId());
  const folders = [...S.__drive.items.values()].filter((r) => r.type === 'folder' && r.name === 'คลังเอกสาร');
  assert.equal(folders.length, 1);
});

test('saveUpload writes the file into the path and returns id + url', () => {
  const S = server();
  const r = S.saveUpload({ name: 'แผน.pdf', mimeType: 'application/pdf', base64: b64(10) }, ['คลังเอกสาร'], 'ใหม่.pdf');
  const rec = S.__drive.items.get(r.fileId);
  assert.equal(rec.name, 'ใหม่.pdf');
  assert.match(r.url, /drive\.google\.com\/file\/d\//);
});

test('applySharing: public → anyone with link, staff → domain; falls back when domain blocks public', () => {
  const S = server();
  const r = S.saveUpload({ name: 'a.pdf', mimeType: 'application/pdf', base64: b64(10) }, ['x']);
  S.applySharing(r.fileId, 'สาธารณะ');
  assert.equal(S.__drive.items.get(r.fileId).sharing.access, 'ANYONE_WITH_LINK');
  S.applySharing(r.fileId, 'เฉพาะครู');
  assert.equal(S.__drive.items.get(r.fileId).sharing.access, 'DOMAIN_WITH_LINK');

  const B = server({ blockPublicSharing: true });
  const r2 = B.saveUpload({ name: 'b.pdf', mimeType: 'application/pdf', base64: b64(10) }, ['x']);
  B.applySharing(r2.fileId, 'สาธารณะ');
  assert.equal(B.__drive.items.get(r2.fileId).sharing.access, 'DOMAIN_WITH_LINK');
});

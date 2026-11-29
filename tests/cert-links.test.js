// Certificates by link + opening legacy training folders
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th', driveItems: [
    { id: 'certParent00', type: 'folder', name: 'เกียรติบัตรหมวดคณิต', parent: 'root' },
    { id: 'legacy41folder', type: 'folder', name: '41.1 อบรมบอร์ดเกม (13 ธ.ค. 68)', parent: 'certParent00' },
  ] });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }]);
  S.importTrainingFolders('certParent00');
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = () => ({ name: 'c.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });
const LINK = 'https://certificate.example.org/c/12345';

test('join with a certificate link instead of a file', () => {
  const S = ready();
  const t = S.dbList('TRAININGS')[0];
  const before = S.__drive.items.size;
  const p = S.apiJoinTraining(as(S, 'a@smschool.ac.th'), { trainingId: t.id, visibility: 'สาธารณะ', url: LINK });
  assert.equal(p.url, LINK);
  assert.equal(p.fileId, '');
  assert.equal(S.__drive.items.size, before, 'no Drive file created');
  const part = S.apiListTrainings(as(S, ''), {}).items[0].participants[0];
  assert.equal(part.url, LINK);
});

test('switching from an uploaded file to a link trashes the old upload', () => {
  const S = ready();
  const t = S.dbList('TRAININGS')[0];
  const A = as(S, 'a@smschool.ac.th');
  const first = S.apiJoinTraining(A, { trainingId: t.id, visibility: 'สาธารณะ', upload: pdf() });
  S.apiJoinTraining(A, { trainingId: t.id, visibility: 'สาธารณะ', url: LINK });
  assert.equal(S.__drive.items.get(first.fileId).trashed, true);
  assert.equal(S.dbList('TRAINING_PEOPLE').length, 1);
});

test('certificate links must be https; one of file or link is required', () => {
  const S = ready();
  const t = S.dbList('TRAININGS')[0];
  const A = as(S, 'a@smschool.ac.th');
  assert.throws(() => S.apiJoinTraining(A, { trainingId: t.id, url: 'javascript:alert(1)' }), /https/);
  assert.throws(() => S.apiJoinTraining(A, { trainingId: t.id }), /กรุณาแนบเกียรติบัตรหรือวางลิงก์/);
});

test('create a training with a certificate link', () => {
  const S = ready();
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), { title: 'อบรมออนไลน์', startDate: '2026-05-01', hours: 3,
    visibility: 'สาธารณะ', url: LINK });
  const p = S.dbList('TRAINING_PEOPLE').find((x) => x.trainingId === t.id);
  assert.equal(p.url, LINK);
});

test('teachers get a link to the training folder (legacy imports included); the public does not', () => {
  const S = ready();
  const teacher = S.apiListTrainings(as(S, 'a@smschool.ac.th'), {}).items[0];
  assert.equal(teacher.folderUrl, 'https://drive.google.com/drive/folders/legacy41folder');
  const pub = S.apiListTrainings(as(S, ''), {}).items[0];
  assert.ok(!pub.folderUrl);
  assert.ok(!JSON.stringify(pub).includes('legacy41folder'));
});

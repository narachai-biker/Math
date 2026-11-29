const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const iso = (S, d) => S.toIsoDate(d);
const H = {
  'ตั้งค่า': [['คีย์', 'ค่า'], ['ROOT_FOLDER_ID', 'rootF']],
  'ผู้ใช้': [['อีเมล', 'ชื่อ', 'บทบาท', 'หน้าที่พิเศษ'], ['a@smschool.ac.th', 'ครู A', 'ครู', ''], ['b@smschool.ac.th', 'ครู B', 'ครู', '']],
  'อบรม': [['id', 'ลำดับ', 'ชื่อเรื่อง', 'ผู้จัด', 'สถานที่', 'วันเริ่ม', 'วันสิ้นสุด', 'ชั่วโมง', 'ID โฟลเดอร์', 'ผู้สร้าง', 'วันที่บันทึก']],
  'อบรม_ผู้เข้าร่วม': [['id อบรม', 'อีเมลครู', 'ID ไฟล์เกียรติบัตร', 'ลิงก์เกียรติบัตร', 'การมองเห็น']],
  'ประวัติ': [['เวลา', 'อีเมล', 'การกระทำ', 'แท็บ', 'id']],
};
function server(extraDrive) {
  return loadServer({ sheets: H, driveItems: [{ id: 'rootF', type: 'folder', name: 'root', parent: 'root' }].concat(extraDrive || []) });
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = (bytes) => ({ name: 'cert.pdf', mimeType: 'application/pdf', base64: Buffer.alloc(bytes || 10, 1).toString('base64') });
const form = (over) => Object.assign({ title: 'อบรมเชิงปฏิบัติการด้านคณิตศาสตร์', organizer: 'สพม.', place: 'ออนไลน์',
  startDate: '2026-03-31', endDate: '2026-03-31', hours: 6, visibility: 'สาธารณะ', upload: pdf() }, over);

test('parseTrainingFolderName handles the existing folder names', () => {
  const S = server();
  const a = S.parseTrainingFolderName('41.1 อบรมบอร์ดเกม (13 ธ.ค. 68)');
  assert.equal(a.seq, 41.1);
  assert.equal(a.title, 'อบรมบอร์ดเกม');
  assert.equal(iso(S, a.date), '2025-12-13');
  const b = S.parseTrainingFolderName('41. อบรมบอร์ดเกม ออก');
  assert.equal(b.seq, 41);
  assert.equal(b.title, 'อบรมบอร์ดเกม ออก');
  assert.equal(b.date, null);
  assert.equal(S.parseTrainingFolderName('48.obec content center').seq, 48);
  assert.equal(S.parseTrainingFolderName('ไม่มีเลข'), null);
});

test('nextTrainingSeq continues after the highest number', () => {
  const S = server();
  assert.equal(S.nextTrainingSeq([40, 41, 41.1, 48]), 49);
  assert.equal(S.nextTrainingSeq([]), 1);
});

test('formatTrainingFolderName', () => {
  const S = server();
  assert.equal(S.formatTrainingFolderName(49, 'อบรมเชิงปฏิบัติการด้านคณิตศาสตร์', S.parseIsoDate('2026-03-31')),
    '49. อบรมเชิงปฏิบัติการด้านคณิตศาสตร์ (31 มี.ค. 69)');
});

test('oversized certificate is rejected before any Drive write', () => {
  const S = server();
  const before = S.__drive.items.size;
  assert.throws(() => S.apiCreateTraining(as(S, 'a@smschool.ac.th'), form({ upload: pdf(20 * 1024 * 1024 + 1) })),
    /ไฟล์ใหญ่เกิน 20 MB/);
  assert.equal(S.__drive.items.size, before);
  assert.equal(S.dbList('TRAININGS').length, 0);
});

test('create then another teacher joins: one training, two participants', () => {
  const S = server();
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), form());
  assert.equal(t.seq, 1);
  const folder = S.__drive.items.get(t.folderId);
  assert.equal(folder.name, '1. อบรมเชิงปฏิบัติการด้านคณิตศาสตร์ (31 มี.ค. 69)');
  S.apiJoinTraining(as(S, 'b@smschool.ac.th'), { trainingId: t.id, visibility: 'เฉพาะครู', upload: pdf() });
  assert.equal(S.dbList('TRAININGS').length, 1);
  const people = S.dbList('TRAINING_PEOPLE');
  assert.equal(people.length, 2);
  const files = [...S.__drive.items.values()].filter((r) => r.parent === t.folderId).map((r) => r.name).sort();
  assert.deepEqual(files, ['ครู A.pdf', 'ครู B.pdf']);
});

test('seq continues after existing folders already in อบรมและเกียรติบัตร', () => {
  const S = server([
    { id: 'certs', type: 'folder', name: 'อบรมและเกียรติบัตร', parent: 'rootF' },
    { id: 'old48', type: 'folder', name: '48.obec content center', parent: 'certs' },
  ]);
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), form());
  assert.equal(t.seq, 49);
});

test('re-joining replaces the participant row and trashes the old file', () => {
  const S = server();
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), form());
  const first = S.dbList('TRAINING_PEOPLE')[0].fileId;
  S.apiJoinTraining(as(S, 'a@smschool.ac.th'), { trainingId: t.id, visibility: 'สาธารณะ', upload: pdf() });
  const people = S.dbList('TRAINING_PEOPLE');
  assert.equal(people.length, 1);
  assert.notEqual(people[0].fileId, first);
  assert.equal(S.__drive.items.get(first).trashed, true);
});

test('join requires a certificate file and an existing training', () => {
  const S = server();
  assert.throws(() => S.apiJoinTraining(as(S, 'a@smschool.ac.th'), { trainingId: 'nope', upload: pdf() }), /ไม่พบรายการ/);
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), form());
  assert.throws(() => S.apiJoinTraining(as(S, 'b@smschool.ac.th'), { trainingId: t.id }), /กรุณาแนบเกียรติบัตร/);
});

test('hoursSummary by fiscal year', () => {
  const S = server();
  const trainings = [
    { id: 't1', startDate: S.parseIsoDate('2025-10-05'), hours: 6 },
    { id: 't2', startDate: S.parseIsoDate('2026-10-01'), hours: 12 },
    { id: 't3', startDate: S.parseIsoDate('2026-03-01'), hours: 3 },
  ];
  const people = [{ trainingId: 't1', email: 'a@smschool.ac.th' }, { trainingId: 't2', email: 'a@smschool.ac.th' },
    { trainingId: 't3', email: 'a@smschool.ac.th' }, { trainingId: 't3', email: 'b@smschool.ac.th' }];
  const s = S.hoursSummary(trainings, people, { yearType: 'fiscal', year: 2569 });
  assert.equal(s[0].email, 'a@smschool.ac.th');
  assert.equal(s[0].hours, 9);
  assert.equal(s[0].count, 2);
  assert.equal(s[1].hours, 3);
  const ac = S.hoursSummary(trainings, people, { yearType: 'academic', year: 2569 });
  assert.equal(ac.find((r) => r.email === 'a@smschool.ac.th').hours, 12);
});

test('public list hides staff-only certificate links', () => {
  const S = server();
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), form({ visibility: 'เฉพาะครู' }));
  S.apiJoinTraining(as(S, 'b@smschool.ac.th'), { trainingId: t.id, visibility: 'สาธารณะ', upload: pdf() });
  const pub = S.apiListTrainings(as(S, ''), {});
  const ps = pub.items[0].participants;
  assert.equal(ps.find((p) => p.email === 'a@smschool.ac.th').url, null);
  assert.ok(ps.find((p) => p.email === 'b@smschool.ac.th').url);
  assert.equal(ps.find((p) => p.email === 'b@smschool.ac.th').name, 'ครู B');
  assert.equal(pub.summary, undefined);
  const teacher = S.apiListTrainings(as(S, 'a@smschool.ac.th'), { yearType: 'academic', year: 2568 });
  assert.equal(teacher.summary.length, 2);
  assert.deepEqual(Array.from(teacher.years), [2568]);
});

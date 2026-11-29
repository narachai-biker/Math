const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready(driveItems) {
  const S = loadServer({ email: 'narachai@smschool.ac.th', driveItems: driveItems || [] });
  S.setup();
  S.dbInsertMany('USERS', [
    { email: 'head@smschool.ac.th', name: 'หัวหน้า', role: 'ครู', duty: 'หัวหน้ากลุ่มสาระ' },
    { email: 'sec@smschool.ac.th', name: 'เลขา', role: 'ครู', duty: 'เลขากลุ่มสาระ' },
    { email: 't@smschool.ac.th', name: 'ครูทั่วไป', role: 'ครู', duty: '' },
  ]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = (n) => ({ name: (n || 'x') + '.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });

test('roles: head/secretary/admin helpers', () => {
  const S = ready();
  assert.equal(S.isHead(as(S, 'head@smschool.ac.th')), true);
  assert.equal(S.isHead(as(S, 'sec@smschool.ac.th')), false);
  assert.equal(S.isSecretary(as(S, 'sec@smschool.ac.th')), true);
  assert.equal(S.isHead(as(S, 'narachai@smschool.ac.th')), true);
  assert.equal(S.isSecretary(as(S, 't@smschool.ac.th')), false);
});

test('head creates meetings with automatic numbering per BE year', () => {
  const S = ready();
  const H = as(S, 'head@smschool.ac.th');
  const m1 = S.apiSaveMeeting(H, { date: '2026-02-04', time: '15:30', place: 'ห้องหมวด', agenda: { url: 'https://docs.google.com/a' } });
  const m2 = S.apiSaveMeeting(H, { date: '2026-03-05' });
  const m3 = S.apiSaveMeeting(H, { date: '2027-01-10' });
  assert.equal(m1.no, 1);
  assert.equal(m1.beYear, 2569);
  assert.equal(m2.no, 2);
  assert.equal(m3.beYear, 2570);
  assert.equal(m3.no, 1);
  assert.equal(m1.status, 'รอรายงาน');
  assert.throws(() => S.apiSaveMeeting(as(S, 't@smschool.ac.th'), { date: '2026-04-01' }), /ไม่มีสิทธิ์/);
  assert.throws(() => S.apiSaveMeeting(as(S, 'sec@smschool.ac.th'), { date: '2026-04-01' }), /ไม่มีสิทธิ์/);
});

test('secretary attaches minutes; file named by the old convention; status becomes ครบ', () => {
  const S = ready();
  const m = S.apiSaveMeeting(as(S, 'head@smschool.ac.th'), { date: '2026-02-04' });
  assert.throws(() => S.apiAttachMinutes(as(S, 't@smschool.ac.th'), { id: m.id, kind: 'pdf', upload: pdf() }), /ไม่มีสิทธิ์/);
  const r = S.apiAttachMinutes(as(S, 'sec@smschool.ac.th'), { id: m.id, kind: 'pdf', upload: pdf() });
  const file = S.__drive.items.get(S.dbList('MEETINGS')[0].minutesPdfFileId);
  assert.equal(file.name, 'รายงานการประชุมหมวดครั้งที่1-2569(4-2-69).pdf');
  assert.equal(r.status, 'ครบ');
  S.apiAttachMinutes(as(S, 'sec@smschool.ac.th'), { id: m.id, kind: 'doc', url: 'https://docs.google.com/document/d/x' });
  assert.equal(S.dbList('MEETINGS')[0].minutesDocUrl, 'https://docs.google.com/document/d/x');
  assert.throws(() => S.apiAttachMinutes(as(S, 'sec@smschool.ac.th'), { id: m.id, kind: 'pdf', url: 'javascript:x' }), /https/);
});

test('future meeting without minutes is รอประชุม; list grouped by year; public denied via route', () => {
  const S = ready();
  const d = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10);
  S.apiSaveMeeting(as(S, 'head@smschool.ac.th'), { date: d });
  const l = S.apiListMeetings(as(S, 't@smschool.ac.th'), {});
  assert.equal(l.items[0].status, 'รอประชุม');
  assert.equal(l.items[0].canEdit, false);
  S.__setEmail('');
  assert.equal(S.api('meetings.list', {}).ok, false);
});

test('supporting files go to the meeting folder', () => {
  const S = ready();
  const m = S.apiSaveMeeting(as(S, 'head@smschool.ac.th'), { date: '2026-02-04' });
  const r = S.apiAddMeetingFile(as(S, 'sec@smschool.ac.th'), { id: m.id, upload: pdf('เอกสารประกอบ') });
  assert.match(r.folderUrl, /drive\/folders\//);
  assert.throws(() => S.apiAddMeetingFile(as(S, 't@smschool.ac.th'), { id: m.id, upload: pdf() }), /ไม่มีสิทธิ์/);
});

test('parse and import old meeting files (pdf + doc pairs)', () => {
  const S = ready([
    { id: 'meetFolder2569', type: 'folder', name: '2569', parent: 'root' },
    { id: 'f1', type: 'file', name: 'รายงานการประชุมหมวดครั้งที่2-2569(4-2-69) .doc', parent: 'meetFolder2569', mimeType: 'application/msword' },
    { id: 'f2', type: 'file', name: 'รายงานการประชุมหมวดครั้งที่2-2569(4-2-69) .pdf', parent: 'meetFolder2569', mimeType: 'application/pdf' },
    { id: 'f3', type: 'file', name: 'รายงานการประชุมหมวดครั้งที่6-2569( 24-8-69).pdf', parent: 'meetFolder2569', mimeType: 'application/pdf' },
    { id: 'f4', type: 'file', name: 'อื่นๆ.pdf', parent: 'meetFolder2569', mimeType: 'application/pdf' },
  ]);
  const p = S.parseMeetingFileName('รายงานการประชุมหมวดครั้งที่6-2569( 24-8-69).pdf');
  assert.equal(p.no, 6);
  assert.equal(p.be, 2569);
  assert.equal(S.toIsoDate(p.date), '2026-08-24');
  const r = S.importMeetingFolder('meetFolder2569');
  assert.equal(r.added, 2);
  assert.deepEqual(Array.from(r.skipped), ['อื่นๆ.pdf']);
  const m2 = S.dbList('MEETINGS').find((m) => Number(m.no) === 2);
  assert.match(m2.minutesPdfUrl, /f2/);
  assert.match(m2.minutesDocUrl, /f1/);
  assert.equal(m2.minutesPdfFileId, '');
  assert.equal(S.importMeetingFolder('meetFolder2569').added, 0);
});

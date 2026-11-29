// Regression tests for the phase-3 final review
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready(driveItems) {
  const S = loadServer({ email: 'narachai@smschool.ac.th', driveItems: driveItems || [] });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'head@smschool.ac.th', name: 'หัวหน้า ใจดี', role: 'ครู', duty: 'หัวหน้ากลุ่มสาระ' },
    { email: 'sec@smschool.ac.th', name: 'เลขา ใจเย็น', role: 'ครู', duty: 'เลขากลุ่มสาระ' },
    { email: 'a@smschool.ac.th', name: 'ครูเอ', role: 'ครู', duty: '' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = () => ({ name: 'x.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });

test('I1: folders the system creates (activity, meeting, training) are shared with the school', () => {
  const S = ready();
  S.seedPlan2570();
  const a = S.dbList('PLAN_ACTIVITIES')[0];
  S.dbUpdate('PLAN_ACTIVITIES', a.id, { responsible: 'a@smschool.ac.th' });
  S.apiAddActivityDoc(as(S, 'a@smschool.ac.th'), { id: a.id, upload: pdf() });
  const af = S.dbList('PLAN_ACTIVITIES').find((x) => x.id === a.id).folderId;
  assert.equal(S.__drive.items.get(af).sharing.access, 'DOMAIN_WITH_LINK');
  const m = S.apiSaveMeeting(as(S, 'head@smschool.ac.th'), { date: '2026-02-04' });
  S.apiAddMeetingFile(as(S, 'sec@smschool.ac.th'), { id: m.id, upload: pdf() });
  const mf = S.dbList('MEETINGS')[0].folderId;
  assert.equal(S.__drive.items.get(mf).sharing.access, 'DOMAIN_WITH_LINK');
  const t = S.apiCreateTraining(as(S, 'a@smschool.ac.th'), { title: 'อบรม', startDate: '2026-03-01', hours: 3, visibility: 'สาธารณะ', upload: pdf() });
  assert.equal(S.__drive.items.get(t.folderId).sharing.access, 'DOMAIN_WITH_LINK');
});

test('I2+I3: exported sheet is shared with the requesting admin and n/m stays text', () => {
  const S = ready();
  S.seedPlan2570();
  const out = S.apiExportReport(as(S, 'narachai@smschool.ac.th'), { yearType: 'fiscal', year: 2570 });
  const id = out.url.match(/\/d\/([^/]+)/)[1];
  assert.ok((S.__drive.items.get(id).editors || []).includes('narachai@smschool.ac.th'));
  const sheet = S.__spreadsheets.get(id).getSheetByName('สรุป');
  const row = sheet.data.find((r) => r[0] === 'กิจกรรมส่งสรุปแล้ว');
  assert.equal(row[1], 0);
  assert.equal(row[2], 8);
});

test('I4: a project cannot be moved to another fiscal year (activities would be stranded)', () => {
  const S = ready();
  S.seedPlan2570();
  const proj = S.dbList('PLAN_PROJECTS')[0];
  assert.throws(() => S.apiSaveProject(as(S, 'head@smschool.ac.th'), { id: proj.id, fiscalYear: 2571, name: proj.name }), /เปลี่ยนปีงบประมาณ/);
  const r = S.apiSaveProject(as(S, 'head@smschool.ac.th'), { id: proj.id, fiscalYear: 2570, name: 'ชื่อใหม่' });
  assert.equal(r.name, 'ชื่อใหม่');
});

test('I5: unmatched seed names can be edited or cleared', () => {
  const S = ready();
  S.seedPlan2570(); // all names unmatched in this user list
  const a = S.dbList('PLAN_ACTIVITIES')[0];
  assert.ok(a.responsibleText);
  S.apiSaveActivity(as(S, 'head@smschool.ac.th'), { id: a.id, code: a.code, name: a.name, responsible: ['a@smschool.ac.th'], responsibleText: '' });
  assert.equal(S.dbList('PLAN_ACTIVITIES').find((x) => x.id === a.id).responsibleText, '');
});

test('I6: meeting numbers are allocated uniquely; a duplicate (year, no) is refused', () => {
  const S = ready();
  const H = as(S, 'head@smschool.ac.th');
  const m1 = S.apiSaveMeeting(H, { date: '2026-02-04' });
  assert.throws(() => S.apiSaveMeeting(H, { date: '2026-03-04', no: 1 }), /ครั้งที่ 1\/2569 มีอยู่แล้ว/);
  const m2 = S.apiSaveMeeting(H, { date: '2026-03-04' });
  assert.equal(m2.no, 2);
  // moving meeting 2 into 2570 keeps no only if free
  S.apiSaveMeeting(H, { date: '2027-01-10' });
  assert.throws(() => S.apiSaveMeeting(H, { id: m2.id, date: '2027-02-01', no: 1 }), /มีอยู่แล้ว/);
  assert.equal(S.apiSaveMeeting(H, { id: m1.id, date: '2026-02-05', no: 1 }).no, 1, 'editing itself is fine');
});

test('M1: agenda files are not imported as minutes', () => {
  const S = ready([
    { id: 'meetFolder2569', type: 'folder', name: '2569', parent: 'root' },
    { id: 'ag1', type: 'file', name: 'วาระการประชุมหมวดครั้งที่3-2569(5-3-69).pdf', parent: 'meetFolder2569', mimeType: 'application/pdf' },
    { id: 'mn1', type: 'file', name: 'รายงานการประชุมหมวดครั้งที่3-2569(5-3-69).pdf', parent: 'meetFolder2569', mimeType: 'application/pdf' },
  ]);
  S.importMeetingFolder('meetFolder2569');
  const m = S.dbList('MEETINGS')[0];
  assert.match(m.minutesPdfUrl, /mn1/);
  assert.match(m.agendaUrl, /ag1/);
});

test('M2: a user with no surname does not swallow other people with the same first name', () => {
  const S = ready();
  const users = [{ email: 'x@smschool.ac.th', name: 'สมศรี', role: 'ครู' }, { email: 'y@smschool.ac.th', name: 'สมศรี ใจงาม', role: 'ครู' }];
  assert.equal(S.matchTeacherName_('นางสมศรี ใจงาม', users), 'y@smschool.ac.th');
});

test('M5: minutes of kind pdf must be a PDF file', () => {
  const S = ready();
  const m = S.apiSaveMeeting(as(S, 'head@smschool.ac.th'), { date: '2026-02-04' });
  assert.throws(() => S.apiAttachMinutes(as(S, 'sec@smschool.ac.th'), { id: m.id, kind: 'pdf',
    upload: { name: 'x.docx', mimeType: 'application/msword', base64: 'AA==' } }), /PDF/);
});

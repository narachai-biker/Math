const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }, { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const room = (n, o) => Object.assign({ room: n, g4: 10, g35: 5, g3: 5, g25: 3, g2: 2, g15: 1, g1: 1, g0: 0, gR: 1, gMS: 0 }, o);
const entry = (o) => Object.assign({ year: 2569, term: 1, subjectCode: 'ค23101', subjectName: 'คณิตศาสตร์พื้นฐาน 5', grade: 'ม.3',
  rooms: [room(1), room(2)] }, o);

test('save two rooms in one form', () => {
  const S = ready();
  assert.equal(S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry()).added, 2);
  const rows = S.dbList('GRADES');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].enteredBy, 'a@smschool.ac.th');
  assert.ok(rows[0].createdAt);
  assert.equal(rows[1].room, 2);
});

test('blank counts are 0', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry({ rooms: [{ room: 5, g4: 3, g35: '' }] }));
  const r = S.dbList('GRADES')[0];
  assert.equal(r.g35, 0);
  assert.equal(r.gMS, 0);
});

test('saving an existing room is rejected with who entered it', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry());
  assert.throws(() => S.apiSaveGradeEntry(as(S, 'b@smschool.ac.th'), entry({ rooms: [room(3), room(2)] })),
    /ห้อง ม\.3\/2 วิชา ค23101 มีข้อมูลแล้ว \(กรอกโดย ครู A\)/);
  assert.equal(S.dbList('GRADES').length, 2, 'nothing from the failed form is saved');
});

test('one bad room rejects the whole form', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ rooms: [room(1), room('3/1')] })), /เลขห้อง/);
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ rooms: [room(1, { g4: -1 })] })), /จำนวนนักเรียนต้องเป็นเลขจำนวนเต็มตั้งแต่ 0/);
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ rooms: [room(1, { g2: 2.5 })] })), /จำนวนนักเรียนต้องเป็นเลขจำนวนเต็มตั้งแต่ 0/);
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ grade: 'ม.7' })), /กรุณาเลือกชั้น ม\.1–ม\.6/);
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ rooms: [room(1), room(1)] })), /ห้อง 1 ซ้ำ/);
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ subjectCode: ' ' })), /กรุณากรอกรหัสวิชา/);
  assert.throws(() => S.apiSaveGradeEntry(A, entry({ rooms: [] })), /กรุณาเพิ่มอย่างน้อย 1 ห้อง/);
  assert.equal(S.dbList('GRADES').length, 0);
});

test('only the entering teacher or admin can edit or delete', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry());
  const id = S.dbList('GRADES')[0].id;
  assert.throws(() => S.apiUpdateGradeEntry(as(S, 'b@smschool.ac.th'), { id, g4: 1 }), /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  assert.throws(() => S.apiDeleteGradeEntry(as(S, 'b@smschool.ac.th'), { id }), /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  const r = S.apiUpdateGradeEntry(as(S, 'a@smschool.ac.th'), { id, g4: 12 });
  assert.equal(r.g4, 12);
  assert.ok(r.updatedAt);
  assert.equal(r.enteredBy, 'a@smschool.ac.th');
  S.apiUpdateGradeEntry(as(S, 'narachai@smschool.ac.th'), { id, g4: 13 });
  assert.equal(S.dbList('GRADES').find((x) => x.id === id).g4, 13);
  assert.throws(() => S.apiUpdateGradeEntry(as(S, 'a@smschool.ac.th'), { id, room: 2 }), /มีข้อมูลแล้ว/);
  S.apiDeleteGradeEntry(as(S, 'narachai@smschool.ac.th'), { id });
  assert.equal(S.dbList('GRADES').length, 1);
});

test('entry list: latest term by default, with total/name/canEdit', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry({ year: 2568, term: 2 }));
  S.apiSaveGradeEntry(as(S, 'b@smschool.ac.th'), entry({ subjectCode: 'ค31101', subjectName: 'พื้นฐาน 1', grade: 'ม.4', rooms: [room(3)] }));
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry());
  const l = S.apiListGradeEntries(as(S, 'a@smschool.ac.th'), {});
  assert.equal(l.year, 2569);
  assert.equal(l.term, 1);
  assert.equal(l.items.length, 3);
  assert.deepEqual(Array.from(l.years), [2569, 2568]);
  const first = l.items[0];
  assert.equal(first.subjectCode, 'ค23101');
  assert.equal(first.total, 28);
  assert.equal(first.enteredByName, 'ครู A');
  assert.equal(first.canEdit, true);
  assert.equal(l.items.find((i) => i.subjectCode === 'ค31101').canEdit, false);
  assert.equal(S.apiListGradeEntries(as(S, 'a@smschool.ac.th'), { year: 2568, term: 2 }).items.length, 2);
});

test('subjects list gives latest name per code', () => {
  const S = ready();
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry({ year: 2568, subjectName: 'ชื่อเก่า' }));
  S.apiSaveGradeEntry(as(S, 'a@smschool.ac.th'), entry());
  assert.deepEqual(JSON.parse(JSON.stringify(S.apiGradeSubjects())), [{ code: 'ค23101', name: 'คณิตศาสตร์พื้นฐาน 5' }]);
});

test('routes: teacher-only grade routes; legacy check route removed', () => {
  const S = ready();
  S.__setEmail('');
  assert.equal(S.api('grades.save', entry()).ok, false);
  assert.equal(S.api('grades.list', {}).ok, false);
  S.__setEmail('a@smschool.ac.th');
  assert.equal(S.api('grades.save', entry()).ok, true);
  assert.equal(S.api('grades.list', {}).data.items.length, 2);
  assert.equal(S.api('achievement.check', {}).error, 'ไม่พบคำสั่ง');
});

test('setup creates the ผลสัมฤทธิ์ tab and no separate grades file', () => {
  const S = ready();
  const tab = S.__active.getSheetByName('ผลสัมฤทธิ์');
  assert.deepEqual(Array.from(tab.data[0]), ['id', 'ปีการศึกษา', 'ภาคเรียน', 'รหัสวิชา', 'ชื่อวิชา', 'ชั้น', 'ห้อง',
    '4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'ร', 'มส', 'ผู้กรอก', 'วันที่บันทึก', 'วันที่แก้ไข']);
  assert.equal(S.__spreadsheets.size, 1);
  S.onOpen();
  const labels = S.__state.menu.items.map((i) => i[0]);
  assert.ok(!labels.some((l) => /ผลสัมฤทธิ์|แบบกรอก/.test(l)));
});

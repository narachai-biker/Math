const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3, toRecords } = require('./fixtures/grades-1-2569');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'head@smschool.ac.th', name: 'หัวหน้า', role: 'ครู', duty: 'หัวหน้ากลุ่มสาระ' },
    { email: 't@smschool.ac.th', name: 'ครูที', role: 'ครู', duty: '' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const msg = (o) => Object.assign({ name: 'ผู้ปกครอง', contact: '081-000-0000', topic: 'สอบถามทั่วไป', message: 'สอบถามเรื่องการสอบ', website: '' }, o);

test('anyone can submit; honeypot and length checks', () => {
  const S = ready();
  const pub = as(S, '');
  assert.equal(S.apiSubmitContact(pub, msg()).ok, true);
  assert.throws(() => S.apiSubmitContact(pub, msg({ website: 'http://spam' })), /ส่งไม่สำเร็จ/);
  assert.throws(() => S.apiSubmitContact(pub, msg({ message: 'ก'.repeat(2001) })), /ยาวเกิน/);
  assert.throws(() => S.apiSubmitContact(pub, msg({ message: ' ' })), /กรุณากรอกข้อความ/);
  assert.equal(S.dbList('MESSAGES').length, 1);
});

test('site-wide rate limit of 30 messages per hour', () => {
  const S = ready();
  for (let i = 0; i < 30; i++) S.apiSubmitContact(as(S, ''), msg());
  assert.throws(() => S.apiSubmitContact(as(S, ''), msg()), /ลองใหม่ภายหลัง/);
});

test('inbox: head/admin only; answer and publish to FAQ', () => {
  const S = ready();
  S.apiSubmitContact(as(S, ''), msg());
  assert.throws(() => S.apiInbox(as(S, 't@smschool.ac.th'), {}), /ไม่มีสิทธิ์/);
  const inbox = S.apiInbox(as(S, 'head@smschool.ac.th'), {});
  assert.equal(inbox.items.length, 1);
  assert.equal(inbox.newCount, 1);
  S.apiAnswerMessage(as(S, 'head@smschool.ac.th'), { id: inbox.items[0].id, answer: 'สอบวันที่ 5', showInFaq: true });
  assert.equal(S.apiInbox(as(S, 'head@smschool.ac.th'), {}).newCount, 0);
  const info = S.apiContactInfo(as(S, ''));
  assert.deepEqual(JSON.parse(JSON.stringify(info.faq)), [{ q: 'สอบถามเรื่องการสอบ', a: 'สอบวันที่ 5' }]);
  assert.ok(!JSON.stringify(info).includes('081-000-0000'));
});

test('contact topics list names (no emails) in order', () => {
  const S = ready();
  S.dbInsertMany('CONTACTS', [{ topic: 'วัดผล', email: 't@smschool.ac.th', order: 2 }, { topic: 'สอบถามทั่วไป', email: 'head@smschool.ac.th', order: 1 }]);
  const info = S.apiContactInfo(as(S, ''));
  assert.deepEqual(JSON.parse(JSON.stringify(info.topics)), [{ topic: 'สอบถามทั่วไป', name: 'หัวหน้า' }, { topic: 'วัดผล', name: 'ครูที' }]);
});

test('bootstrap tells head/admin how many messages are new', () => {
  const S = ready();
  S.apiSubmitContact(as(S, ''), msg());
  S.__setEmail('head@smschool.ac.th');
  assert.equal(S.api('bootstrap', {}).data.inboxNew, 1);
  S.__setEmail('t@smschool.ac.th');
  assert.equal(S.api('bootstrap', {}).data.inboxNew, undefined);
});

test('stats: monthly page views, top files, recent activity (admin only)', () => {
  const S = ready();
  S.dbInsertMany('STATS', [
    { date: '2026-10-03', type: 'page', refId: 'home', count: 5 },
    { date: '2026-11-03', type: 'page', refId: 'home', count: 7 },
    { date: '2026-11-04', type: 'page', refId: 'docs', count: 2 },
    { date: '2026-11-04', type: 'file', refId: 'd1', count: 9 },
  ]);
  S.dbInsert('DOCS', { id: 'd1', title: 'ข้อสอบเก่า', category: 'c', url: 'https://x', visibility: 'สาธารณะ', owner: 't@smschool.ac.th' });
  S.dbInsert('LOG', { at: new Date(), email: 't@smschool.ac.th', action: 'create', table: 'DOCS', refId: 'd1' });
  assert.throws(() => S.apiStats(as(S, 'head@smschool.ac.th'), {}), /ไม่มีสิทธิ์/);
  const st = S.apiStats(as(S, 'narachai@smschool.ac.th'), { months: 3 });
  assert.equal(st.pages.home['2026-11'], 7);
  assert.equal(st.pages.home['2026-10'], 5);
  assert.equal(st.topFiles[0].title, 'ข้อสอบเก่า');
  assert.equal(st.topFiles[0].count, 9);
  assert.equal(st.activity.find((a) => a.name === 'ครูที').count, 1);
});

test('annual report sums sections; export creates a sheet in รายงาน', () => {
  const S = ready();
  const H = as(S, 'head@smschool.ac.th');
  S.seedPlan2570();
  S.dbInsertMany('GRADES', toRecords(lowerM3, { year: 2569, term: 1, subjectCode: 'ค23101', subjectName: 'พื้นฐาน', grade: 'ม.3', enteredBy: 't@smschool.ac.th' }));
  S.apiSaveAward(H, { title: 'ทอง', competition: 'c', level: 'จังหวัด', recipientType: 'นักเรียน', recipients: 'ก', date: '2026-07-01', visibility: 'สาธารณะ' });
  S.apiSaveMeeting(H, { date: '2026-07-02' });
  const r = S.apiAnnualReport(H, { yearType: 'academic', year: 2569 });
  assert.equal(r.awards.byLevel['จังหวัด'], 1);
  assert.equal(r.achievement.find((g) => g.grade === 'ม.3').pct2, 83.77);
  assert.equal(r.meetings, 1);
  const f = S.apiAnnualReport(H, { yearType: 'fiscal', year: 2570 });
  assert.equal(f.plan.activities, 8);
  assert.equal(f.plan.budget, 89818);
  assert.throws(() => S.apiExportReport(H, { yearType: 'academic', year: 2569 }), /ไม่มีสิทธิ์/);
  const out = S.apiExportReport(as(S, 'narachai@smschool.ac.th'), { yearType: 'academic', year: 2569 });
  assert.match(out.url, /spreadsheets/);
  S.__setEmail('');
  assert.equal(S.api('report.get', { yearType: 'academic', year: 2569 }).ok, false);
});

test('my.items lists plan activities I am responsible for', () => {
  const S = ready();
  S.seedPlan2570();
  const acts = S.apiGetPlan(as(S, 'head@smschool.ac.th'), { fiscalYear: 2570 }).projects[0].activities;
  S.apiSaveActivity(as(S, 'head@smschool.ac.th'), Object.assign({}, acts[0], { responsible: ['t@smschool.ac.th'] }));
  S.__setEmail('t@smschool.ac.th');
  const my = S.api('my.items', {}).data;
  assert.equal(my.activities.length, 1);
  assert.equal(my.activities[0].code, 'ค01');
});

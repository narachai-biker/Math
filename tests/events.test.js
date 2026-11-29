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
const ev = (o) => Object.assign({ title: 'สอบกลางภาค', type: 'สอบ', startDate: '2026-05-30', endDate: '2026-06-02', time: '08:30–12:00',
  place: 'อาคาร 2', detail: '', visibility: 'สาธารณะ' }, o);
const iso = (d) => d.toISOString().slice(0, 10);
const day = (offset) => iso(new Date(Date.now() + 7 * 3600e3 + offset * 86400e3));

test('multi-day event appears in both months it covers', () => {
  const S = ready();
  S.apiSaveEvent(as(S, 'a@smschool.ac.th'), ev());
  assert.equal(S.apiListEvents(as(S, ''), { from: '2026-05-01', to: '2026-05-31' }).length, 1);
  assert.equal(S.apiListEvents(as(S, ''), { from: '2026-06-01', to: '2026-06-30' }).length, 1);
  assert.equal(S.apiListEvents(as(S, ''), { from: '2026-07-01', to: '2026-07-31' }).length, 0);
  const e = S.apiListEvents(as(S, ''), { from: '2026-05-01', to: '2026-06-30' })[0];
  assert.equal(e.startDate, '2026-05-30');
  assert.equal(e.endDate, '2026-06-02');
  assert.equal(e.createdBy, '');
});

test('validation: end before start, type, title', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  assert.throws(() => S.apiSaveEvent(A, ev({ endDate: '2026-05-01' })), /วันสิ้นสุดต้องไม่ก่อนวันเริ่ม/);
  assert.throws(() => S.apiSaveEvent(A, ev({ type: 'เล่น' })), /กรุณาเลือกประเภท/);
  assert.throws(() => S.apiSaveEvent(A, ev({ title: '' })), /กรุณากรอกชื่อกิจกรรม/);
  const one = S.apiSaveEvent(A, ev({ endDate: '' }));
  assert.equal(S.apiListEvents(A, { from: '2026-05-30', to: '2026-05-30' })[0].endDate, '2026-05-30');
  assert.ok(one.id);
});

test('type filter and staff-only visibility', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveEvent(A, ev());
  S.apiSaveEvent(A, ev({ title: 'ประชุมหมวด', type: 'ประชุม', visibility: 'เฉพาะครู' }));
  const range = { from: '2026-05-01', to: '2026-06-30' };
  assert.equal(S.apiListEvents(as(S, ''), range).length, 1);
  assert.equal(S.apiListEvents(A, range).length, 2);
  assert.equal(S.apiListEvents(A, Object.assign({ type: 'ประชุม' }, range)).length, 1);
});

test('upcoming: excludes past, includes ongoing, sorted, limited', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveEvent(A, ev({ title: 'ผ่านไปแล้ว', startDate: day(-5), endDate: day(-2) }));
  S.apiSaveEvent(A, ev({ title: 'กำลังจัด', startDate: day(-1), endDate: day(1) }));
  S.apiSaveEvent(A, ev({ title: 'อีก 10 วัน', startDate: day(10), endDate: day(10) }));
  S.apiSaveEvent(A, ev({ title: 'พรุ่งนี้', startDate: day(1), endDate: day(1) }));
  const u = S.apiUpcomingEvents(as(S, ''), { limit: 2 });
  assert.deepEqual(Array.from(u).map((e) => e.title), ['กำลังจัด', 'พรุ่งนี้']);
});

test('owner/admin edit rules and routes', () => {
  const S = ready();
  const e = S.apiSaveEvent(as(S, 'a@smschool.ac.th'), ev());
  assert.throws(() => S.apiSaveEvent(as(S, 'b@smschool.ac.th'), ev({ id: e.id, title: 'x' })), /ไม่มีสิทธิ์/);
  assert.throws(() => S.apiDeleteEvent(as(S, 'b@smschool.ac.th'), { id: e.id }), /ไม่มีสิทธิ์/);
  S.apiSaveEvent(as(S, 'narachai@smschool.ac.th'), ev({ id: e.id, title: 'แอดมินแก้' }));
  S.__setEmail('');
  assert.equal(S.api('events.list', { from: '2026-05-01', to: '2026-06-30' }).data[0].title, 'แอดมินแก้');
  assert.equal(S.api('events.save', ev()).ok, false);
  assert.equal(S.api('events.upcoming', {}).ok, true);
});

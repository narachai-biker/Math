const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3, upperM4 } = require('./fixtures/grades-1-2569');

const S = loadServer();
const tag = (rows, extra) => rows.map((r) => Object.assign({}, r, extra));
const M3 = tag(S.parseGradeTable(lowerM3), { year: 2569, term: 1, level: 'ม.ต้น', grade: 'ม.3', subjectType: 'พื้นฐาน' });
const M4 = tag(S.parseGradeTable(upperM4), { year: 2569, term: 1, level: 'ม.ปลาย', grade: 'ม.4', subjectType: 'พื้นฐาน' });
const OLD = tag(S.parseGradeTable(lowerM3), { year: 2568, term: 2, level: 'ม.ต้น', grade: 'ม.3', subjectType: 'พื้นฐาน' });
const ALL = M3.concat(M4, OLD);
const USERS = [{ email: 'narachai@smschool.ac.th', role: 'แอดมิน' }];
const pub = S.resolveUser('', USERS);
const staff = S.resolveUser('other@smschool.ac.th', USERS);
const admin = S.resolveUser('narachai@smschool.ac.th', USERS);

test('ม.ต้น summary matches the department report (83.77%)', () => {
  const s = S.summarizeGrades(M3);
  assert.equal(s.students, 368);
  assert.equal(s.graded, 345);
  assert.equal(s.pass2, 289);
  assert.equal(s.pct2, 83.77);
  assert.equal(s.pass3, 191);
  assert.equal(s.pct3, 55.36);
  assert.equal(s.counts.gMS, 7);
  assert.equal(s.counts.gR, 31);
});

test('ม.ปลาย summary matches the department report (72.56%)', () => {
  const s = S.summarizeGrades(M4);
  assert.equal(s.graded, 277);
  assert.equal(s.pass2, 201);
  assert.equal(s.pct2, 72.56);
  assert.equal(s.pct3, 46.21);
});

test('empty selection gives null percentages, not NaN', () => {
  const s = S.summarizeGrades([]);
  assert.equal(s.graded, 0);
  assert.equal(s.pct2, null);
  assert.equal(s.pct3, null);
});

test('validateGradeRows flags rooms whose grades do not add up', () => {
  const lo = S.validateGradeRows(M3);
  assert.deepEqual(Array.from(lo).map((r) => r.room), [3, 5, 7, 9, 11]);
  assert.deepEqual(Array.from(lo).map((r) => r.diff), [3, 3, 5, 2, 2]);
  const up = S.validateGradeRows(M4);
  assert.deepEqual(Array.from(up).map((r) => r.room), [6, 7, 8]);
  assert.deepEqual(Array.from(up).map((r) => r.diff), [1, 4, 3]);
  assert.equal(up[0].grade, 'ม.4');
});

test('filterGradeRows treats empty and "all" as no filter', () => {
  assert.equal(S.filterGradeRows(ALL, { year: 2569, term: 1, level: 'all', grade: '' }).length, 20);
  assert.equal(S.filterGradeRows(ALL, { year: '2569', level: 'ม.ต้น' }).length, 12);
});

test('gradeTrend gives one point per term in order', () => {
  const t = S.gradeTrend(ALL, { level: 'ม.ต้น' });
  assert.deepEqual(Array.from(t).map((p) => p.label), ['2/2568', '1/2569']);
  assert.equal(t[1].pct2, 83.77);
});

test('gradeByRoom labels rooms by grade', () => {
  const r = S.gradeByRoom(M3.concat(M4));
  assert.equal(r.length, 20);
  assert.equal(r[0].label, 'ม.3/1');
  assert.equal(r[12].label, 'ม.4/1');
  assert.equal(r[0].pct2, 100);
});

test('gradeOptions lists years descending', () => {
  const o = S.gradeOptions(ALL);
  assert.deepEqual(Array.from(o.years), [2569, 2568]);
  assert.deepEqual(Array.from(o.levels), ['ม.ต้น', 'ม.ปลาย']);
});

test('apiAchievement: public gets aggregate only, school staff gets rooms', () => {
  S.dbList = () => ALL;
  const p = S.apiAchievement(pub, { filter: { level: 'ม.ต้น' } });
  assert.equal(p.filter.year, 2569);
  assert.equal(p.filter.term, 1);
  assert.equal(p.summary.pct2, 83.77);
  assert.equal(p.rooms, undefined);
  assert.equal(p.issues, undefined);
  const s = S.apiAchievement(staff, { filter: { level: 'ม.ต้น' } });
  assert.equal(s.rooms.length, 12);
  const a = S.apiAchievement(admin, { filter: {} });
  assert.equal(a.issues, 13); // 5 (M3 1/2569) + 3 (M4) + 5 (copy in 2/2568)
});

test('apiAchievement with a filter matching nothing does not throw', () => {
  S.dbList = () => ALL;
  const p = S.apiAchievement(pub, { filter: { year: 2560, term: 1 } });
  assert.equal(p.summary.pct2, null);
});

test('apiAchievement compare returns a second summary', () => {
  S.dbList = () => ALL;
  const p = S.apiAchievement(pub, { filter: { year: 2569, term: 1, level: 'ม.ต้น' }, compare: { year: 2568, term: 2, level: 'ม.ต้น' } });
  assert.equal(p.compare.pct2, 83.77);
});

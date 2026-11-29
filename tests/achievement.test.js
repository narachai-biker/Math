const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3, upperM4, toRecords } = require('./fixtures/grades-1-2569');

const S = loadServer();
const M3 = toRecords(lowerM3, { year: 2569, term: 1, subjectCode: 'ค23101', subjectName: 'คณิตศาสตร์พื้นฐาน 5', grade: 'ม.3' });
const M4 = toRecords(upperM4, { year: 2569, term: 1, subjectCode: 'ค31101', subjectName: 'คณิตศาสตร์พื้นฐาน 1', grade: 'ม.4' });
const OLD = toRecords(lowerM3, { year: 2568, term: 2, subjectCode: 'ค22102', subjectName: 'คณิตศาสตร์พื้นฐาน 4', grade: 'ม.3' });
const ALL = M3.concat(M4, OLD);
const USERS = [{ email: 'narachai@smschool.ac.th', role: 'แอดมิน' }];
const pub = S.resolveUser('', USERS);
const staff = S.resolveUser('other@smschool.ac.th', USERS);
const admin = S.resolveUser('narachai@smschool.ac.th', USERS);

test('ม.ต้น summary keeps the department formula (83.77%); students = all grades incl. ร/มส', () => {
  const s = S.summarizeGrades(M3);
  assert.equal(s.graded, 345);
  assert.equal(s.pass2, 289);
  assert.equal(s.pct2, 83.77);
  assert.equal(s.pct3, 55.36);
  assert.equal(s.students, 383);
  assert.equal(s.counts.gMS, 7);
});

test('ม.ปลาย summary (72.56%)', () => {
  const s = S.summarizeGrades(M4);
  assert.equal(s.pct2, 72.56);
  assert.equal(s.pct3, 46.21);
});

test('empty selection gives null percentages', () => {
  const s = S.summarizeGrades([]);
  assert.equal(s.pct2, null);
  assert.equal(s.students, 0);
});

test('levelOf derives ม.ต้น/ม.ปลาย from the grade', () => {
  assert.equal(S.levelOf('ม.1'), 'ม.ต้น');
  assert.equal(S.levelOf('ม.4'), 'ม.ปลาย');
  assert.equal(S.levelOf('x'), '');
});

test('filterGradeRows by level (derived) and subject code', () => {
  assert.equal(S.filterGradeRows(ALL, { year: 2569, term: 1, level: 'all' }).length, 20);
  assert.equal(S.filterGradeRows(ALL, { level: 'ม.ต้น' }).length, 24);
  assert.equal(S.filterGradeRows(ALL, { subject: 'ค31101' }).length, 8);
});

test('gradeTrend and gradeByRoom', () => {
  const t = S.gradeTrend(ALL, { level: 'ม.ต้น' });
  assert.deepEqual(Array.from(t).map((p) => p.label), ['2/2568', '1/2569']);
  const r = S.gradeByRoom(M3.concat(M4));
  assert.equal(r[0].label, 'ม.3/1');
  assert.equal(r[12].label, 'ม.4/1');
});

test('gradeOptions lists subjects with names', () => {
  const o = S.gradeOptions(ALL);
  assert.deepEqual(Array.from(o.years), [2569, 2568]);
  assert.deepEqual(Array.from(o.levels), ['ม.ต้น', 'ม.ปลาย']);
  assert.deepEqual(JSON.parse(JSON.stringify(o.subjects)), [
    { code: 'ค22102', name: 'คณิตศาสตร์พื้นฐาน 4' }, { code: 'ค23101', name: 'คณิตศาสตร์พื้นฐาน 5' }, { code: 'ค31101', name: 'คณิตศาสตร์พื้นฐาน 1' }]);
});

test('apiAchievement: public aggregate only, staff gets rooms, no issues field', () => {
  S.dbList = () => ALL;
  const p = S.apiAchievement(pub, { filter: { level: 'ม.ต้น' } });
  assert.equal(p.filter.year, 2569);
  assert.equal(p.summary.pct2, 83.77);
  assert.equal(p.rooms, undefined);
  assert.equal(S.apiAchievement(staff, { filter: { level: 'ม.ต้น' } }).rooms.length, 12);
  assert.equal(S.apiAchievement(admin, { filter: {} }).issues, undefined);
  assert.equal(S.apiAchievement(pub, { filter: { year: 2560, term: 1 } }).summary.pct2, null);
  const c = S.apiAchievement(pub, { filter: { year: 2569, term: 1, level: 'ม.ต้น' }, compare: { year: 2568, term: 2, level: 'ม.ต้น' } });
  assert.equal(c.compare.pct2, 83.77);
});

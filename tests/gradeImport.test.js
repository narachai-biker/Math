const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');
const { lowerM3, upperM4 } = require('./fixtures/grades-1-2569');

const S = loadServer();

test('parseGradeFileName reads term, year and level', () => {
  const r = S.parseGradeFileName('ผลสัมฤทธิ์ทางการเรียนกลุ่มสาระฯคณิตศาสตร์ 1/2569 (ม.ต้น)');
  assert.deepEqual({ ...r }, { term: 1, year: 2569, level: 'ม.ต้น' });
  assert.equal(S.parseGradeFileName('ผลสัมฤทธิ์ 2/2568 (ม.ปลาย)').level, 'ม.ปลาย');
  assert.equal(S.parseGradeFileName('อื่นๆ'), null);
});

test('parseGradeSheetName reads subject type and grade', () => {
  assert.deepEqual({ ...S.parseGradeSheetName('เพิ่มเติม ม.5') }, { subjectType: 'เพิ่มเติม', grade: 'ม.5' });
  assert.deepEqual({ ...S.parseGradeSheetName('คณิตศาสตร์ประยุกต์ ม.3') }, { subjectType: 'คณิตศาสตร์ประยุกต์', grade: 'ม.3' });
  assert.equal(S.parseGradeSheetName('Sheet1'), null);
});

test('parseGradeTable stops at a padded รวม row and ignores summary lines', () => {
  const rows = S.parseGradeTable(lowerM3);
  assert.equal(rows.length, 12);
  assert.equal(rows[11].room, 12);
});

test('parseGradeTable: blanks are 0 and มส(ไม่มีตัว) merges into มส', () => {
  const rows = S.parseGradeTable(lowerM3);
  const r2 = rows[1];
  assert.equal(r2.g0, 0);
  assert.equal(r2.gR, 0);
  assert.equal(r2.gMS, 1);
  assert.equal(rows[2].gMS, 2);
  assert.equal(rows[11].gR, 7);
  assert.equal(rows[0].total, 31);
});

test('parseGradeTable on the ม.ปลาย sheet', () => {
  const rows = S.parseGradeTable(upperM4);
  assert.equal(rows.length, 8);
  assert.equal(rows[0].g25, 0);
  assert.equal(rows[5].gMS, 1);
});

test('buildEntryTemplate copies rooms and totals with blank grades', () => {
  const recs = S.parseGradeTable(lowerM3).map((r) => Object.assign(r, {
    year: 2569, term: 1, level: 'ม.ต้น', grade: 'ม.3', subjectType: 'พื้นฐาน' }));
  const t = S.buildEntryTemplate(recs, { year: 2569, term: 1 }, { year: 2569, term: 2 });
  assert.equal(t.length, 12);
  assert.equal(t[0].term, 2);
  assert.equal(t[0].total, 31);
  assert.equal(t[0].g4, '');
  assert.equal(t[0].subjectType, 'พื้นฐาน');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const S = loadServer();
const iso = (d) => S.toIsoDate(d);

test('academicYearOf: May–Dec is same BE year, Jan–Apr belongs to previous', () => {
  assert.equal(S.academicYearOf(new Date('2026-05-16T00:00:00+07:00')), 2569);
  assert.equal(S.academicYearOf(new Date('2027-03-01T00:00:00+07:00')), 2569);
});

test('fiscalYearOf: October starts next fiscal year', () => {
  assert.equal(S.fiscalYearOf(new Date('2026-10-01T00:00:00+07:00')), 2570);
  assert.equal(S.fiscalYearOf(new Date('2026-09-30T00:00:00+07:00')), 2569);
});

test('formatThaiShort uses Thai month abbreviation and 2-digit BE year', () => {
  assert.equal(S.formatThaiShort(new Date('2026-03-31T00:00:00+07:00')), '31 มี.ค. 69');
});

test('parseThaiShort reads folder-style dates', () => {
  assert.equal(iso(S.parseThaiShort('13 ธ.ค. 68')), '2025-12-13');
  assert.equal(iso(S.parseThaiShort('8 ม.ค.69')), '2026-01-08');
  assert.equal(S.parseThaiShort('ออก'), null);
});

test('harness exposes CONFIG tables', () => {
  assert.equal(S.CONFIG.TABLES.DOCS.sheet, 'เอกสาร');
});

test('parseIsoDate accepts form strings and Date objects from any realm', () => {
  assert.equal(iso(S.parseIsoDate('2026-03-31')), '2026-03-31');
  assert.equal(iso(S.parseIsoDate(new Date('2026-03-31T00:00:00+07:00'))), '2026-03-31');
  assert.equal(S.parseIsoDate(''), null);
});

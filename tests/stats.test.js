const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

test('recordHit aggregates per day/type/id; openCounts sums files', () => {
  const S = loadServer({ sheets: { 'สถิติ': [['วันที่', 'ประเภท', 'id', 'จำนวนครั้ง']] } });
  S.recordHit('file', 'a');
  S.recordHit('file', 'a');
  S.recordHit('page', 'home');
  const rows = S.dbList('STATS');
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.refId === 'a').count, 2);
  assert.equal(S.openCounts().a, 2);
  assert.equal(S.openCounts().home, undefined);
});

test('recordHit never throws (stats must not break the page)', () => {
  const S = loadServer({ sheets: {} });
  assert.doesNotThrow(() => S.recordHit('page', 'home'));
});

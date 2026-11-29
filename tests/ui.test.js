const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadUi() {
  const ctx = { console, window: {}, setTimeout, clearTimeout };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'client', 'js', 'ui.js'), 'utf8'), ctx);
  return ctx;
}

test('fileToUpload rejects files over 20 MB before reading them', async () => {
  const U = loadUi();
  await assert.rejects(U.fileToUpload({ name: 'big.pdf', type: 'application/pdf', size: 20 * 1024 * 1024 + 1 }),
    /ไฟล์ใหญ่เกิน 20 MB/);
});

test('formatThaiDate renders ISO dates in Thai', () => {
  const U = loadUi();
  assert.equal(U.formatThaiDate('2026-03-31'), '31 มี.ค. 2569');
  assert.equal(U.formatThaiDate(''), '');
});

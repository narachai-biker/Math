const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../build');

const ROOT = path.join(__dirname, '..');

test('build writes Code.gs, Index.html and appsscript.json', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'mdw-'));
  build({ outDir: out });
  const code = fs.readFileSync(path.join(out, 'Code.gs'), 'utf8');
  assert.ok(code.indexOf('var CONFIG') < code.indexOf('function doGet'));
  const html = fs.readFileSync(path.join(out, 'Index.html'), 'utf8');
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Prompt/);
  assert.match(html, /Chart\.js\/4\.4\.1\/chart\.umd\.min\.js/);
  assert.match(html, /window\.__PAGE__ = '<\?= page \?>'/);
  assert.equal((html.match(/<\?/g) || []).length, 2, 'only the page and id template tags');
  assert.ok(!html.includes('/*STYLES*/') && !html.includes('/*SCRIPTS*/'));
  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'appsscript.json'), 'utf8'));
  assert.equal(manifest.webapp.access, 'ANYONE_ANONYMOUS');
});

test('build refuses client sources containing <?', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mdw-client-'));
  fs.cpSync(path.join(ROOT, 'src', 'client'), tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'js', 'pages', 'zz-bad.js'), 'var s = "<?bad";');
  assert.throws(() => build({ clientDir: tmp, outDir: fs.mkdtempSync(path.join(os.tmpdir(), 'mdw-')) }), /<\?/);
});

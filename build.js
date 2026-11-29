// รวมไฟล์สำหรับนำไปวางใน Apps Script: dist/Code.gs, dist/Index.html, dist/appsscript.json
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PAGE_TAG = "<script>window.__PAGE__ = '<?= page ?>'; window.__ID__ = '<?= id ?>';</script>";
const SCRIPT_ORDER = ['api.js', 'ui.js', 'charts.js'];

function listJs(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort() : [];
}

function build(opts = {}) {
  const serverDir = opts.serverDir || path.join(ROOT, 'src', 'server');
  const clientDir = opts.clientDir || path.join(ROOT, 'src', 'client');
  const outDir = opts.outDir || path.join(ROOT, 'dist');
  fs.mkdirSync(outDir, { recursive: true });

  // ---- server ----
  const first = ['Config.js', 'Dates.js'];
  const serverFiles = first.concat(listJs(serverDir).filter((f) => !first.includes(f)));
  const code = serverFiles.map((f) => `// ===== ${f} =====\n` + fs.readFileSync(path.join(serverDir, f), 'utf8')).join('\n');
  fs.writeFileSync(path.join(outDir, 'Code.gs'), code);

  // ---- client ----
  const jsDir = path.join(clientDir, 'js');
  const scripts = SCRIPT_ORDER.filter((f) => fs.existsSync(path.join(jsDir, f))).map((f) => path.join(jsDir, f))
    .concat(listJs(path.join(jsDir, 'pages')).map((f) => path.join(jsDir, 'pages', f)))
    .concat([path.join(jsDir, 'app.js')]);
  const sources = [path.join(clientDir, 'index.html'), path.join(clientDir, 'styles.css')].concat(scripts);
  for (const file of sources) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('<?')) throw new Error(`${path.relative(ROOT, file)} มี "<?" ซึ่งชนกับ template ของ Apps Script`);
    if (file.endsWith('.js') && /<\/script/i.test(text)) throw new Error(`${path.relative(ROOT, file)} มี "</script"`);
  }
  const css = fs.readFileSync(path.join(clientDir, 'styles.css'), 'utf8');
  const js = scripts.map((f) => `// ===== ${path.basename(f)} =====\n` + fs.readFileSync(f, 'utf8')).join('\n');
  let html = fs.readFileSync(path.join(clientDir, 'index.html'), 'utf8');
  if (!html.includes('/*STYLES*/') || !html.includes('/*SCRIPTS*/')) throw new Error('index.html ต้องมี /*STYLES*/ และ /*SCRIPTS*/');
  html = html.replace('/*STYLES*/', () => css).replace('<script>/*SCRIPTS*/</script>', () => PAGE_TAG + '\n<script>\n' + js + '\n</script>');
  fs.writeFileSync(path.join(outDir, 'Index.html'), html);

  fs.copyFileSync(path.join(ROOT, 'appsscript.json'), path.join(outDir, 'appsscript.json'));
  return { outDir, serverFiles, scripts: scripts.map((s) => path.basename(s)) };
}

module.exports = { build, PAGE_TAG };

if (require.main === module) {
  try {
    const r = build();
    console.log('สร้างไฟล์แล้วที่ ' + path.relative(process.cwd(), r.outDir) + '/ (Code.gs, Index.html, appsscript.json)');
  } catch (e) {
    console.error('build ล้มเหลว: ' + e.message);
    process.exit(1);
  }
}

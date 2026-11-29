// เปิดเว็บจำลองที่ http://localhost:5173/?page=home&as=teacher
// as = public | staff | teacher | teacher2 | admin
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { build, PAGE_TAG } = require('../build');
const { createPreviewServer, EMAILS } = require('./seed');

const PORT = Number(process.env.PORT || 5173);
const CDN_CHART = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';

function shim(page, id) {
  return `<script>
window.__PAGE__ = ${JSON.stringify(page)};
window.__ID__ = ${JSON.stringify(id || '')};
(function () {
  var qs = location.search;
  function runner(ok, fail) {
    return {
      withSuccessHandler: function (fn) { return runner(fn, fail); },
      withFailureHandler: function (fn) { return runner(ok, fn); },
      api: function (action, payload) {
        fetch('/api' + qs, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: action, payload: payload }) })
          .then(function (r) { return r.json(); })
          .then(function (res) { setTimeout(function () { ok && ok(res); }, 120); })
          .catch(function (e) { fail && fail(e); });
      }
    };
  }
  window.google = { script: { run: runner(), history: { push: function () {}, replace: function () {}, setChangeHandler: function () {} } } };
})();
</script>`;
}

function start() {
  build();
  const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'Index.html'), 'utf8')
    .replace(CDN_CHART, '/vendor/chart.umd.min.js');
  const { S } = createPreviewServer();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/api') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const { action, payload } = JSON.parse(body || '{}');
        S.__setEmail(EMAILS[url.searchParams.get('as') || 'public'] || '');
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(S.api(action, payload)));
      });
      return;
    }
    const staticMap = { '/assets/banner.webp': ['assets/banner.webp', 'image/webp'],
      '/vendor/chart.umd.min.js': ['vendor/chart.umd.min.js', 'text/javascript'] };
    if (staticMap[url.pathname]) {
      const [file, type] = staticMap[url.pathname];
      res.writeHead(200, { 'content-type': type });
      fs.createReadStream(path.join(__dirname, file)).pipe(res);
      return;
    }
    const page = url.searchParams.get('page') || 'home';
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html.replace(PAGE_TAG, () => shim(page, url.searchParams.get('id'))));
  });
  return new Promise((resolve) => server.listen(PORT, () => resolve(server)));
}

module.exports = { start, PORT };

if (require.main === module) {
  start().then(() => console.log(`เว็บจำลอง: http://localhost:${PORT}/?page=home&as=teacher`));
}

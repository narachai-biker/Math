// ถ่ายภาพหน้าจอทุกหน้า × ทุกบทบาท × 2 ขนาดจอ และตรวจว่าไม่มีการเลื่อนแนวนอน/ไม่มี error ในคอนโซล
// ใช้: node dev/shots.js [--pages=home,docs] [--as=public,teacher] [--flow]
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { start, PORT } = require('./preview');

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const PAGES = (args.pages || 'home,news,calendar,gallery,docs,works,awards,trainings,achievement,staff,meetings,plan,report,contact,my,admin').split(',');
const ROLES = (args.as || 'public,staff,teacher,admin').split(',');
const VIEWPORTS = [{ name: 'mobile', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 900 }];
const LONG_NAME = 'นายทดสอบชื่อยาว นามสกุลยาวมากพิเศษ';

/** แถบบนต้องไม่มีอะไรทับกัน ทุกความกว้างจอ แม้ชื่อผู้ใช้ยาว */
async function checkHeader(browser, problems) {
  for (const w of [961, 1024, 1100, 1180, 1250, 1280, 1366, 1440, 1600, 1920]) {
    const p = await browser.newPage({ viewport: { width: w, height: 400 } });
    await p.goto(`http://localhost:${PORT}/?page=home&as=admin`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    const r = await p.evaluate((name) => {
      document.querySelectorAll('.userchip').forEach((c) => { (c.querySelector('.uname') || c.lastChild).textContent = name; });
      const inner = document.querySelector('.topbar-inner');
      const kids = Array.from(inner.children).filter((el) => getComputedStyle(el).display !== 'none');
      const boxes = kids.map((el) => el.getBoundingClientRect());
      const textOverflow = Array.from(inner.querySelectorAll('.brand-text b')).some((b) => b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).textOverflow !== 'ellipsis');
      let overlap = false;
      for (let i = 1; i < boxes.length; i++) if (boxes[i].left < boxes[i - 1].right - 1) overlap = true;
      return { overlap, textOverflow, overflowX: inner.scrollWidth - inner.clientWidth };
    }, LONG_NAME);
    if (r.overlap || r.textOverflow || r.overflowX > 0) problems.push(`header ${w}px: ${JSON.stringify(r)}`);
    await p.close();
  }
}
const OUT = path.join(__dirname, 'out');

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await start();
  const browser = await chromium.launch();
  const problems = [];
  try {
    if ('flow' in args) {
      const flow = require('./flow');
      const which = args.flow || 'all';
      if (which === 'all' || which === 'basic') await flow.run(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'grades') await flow.runGrades(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'pr') await flow.runPr(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'contact') await flow.runContact(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'admin') await flow.runAdmin(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'share') await flow.runShareLink(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'gallery') await flow.runGallery(browser, `http://localhost:${PORT}`, OUT, problems);
      if (which === 'all' || which === 'certs') await flow.runCerts(browser, `http://localhost:${PORT}`, OUT, problems);
      if ((which === 'all' || which === 'staff') && flow.runStaff) await flow.runStaff(browser, `http://localhost:${PORT}`, OUT, problems);
    } else {
      await checkHeader(browser, problems);
      for (const vp of VIEWPORTS) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
        for (const role of ROLES) {
          for (const page of PAGES) {
            const p = await context.newPage();
            const errors = [];
            p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
            p.on('pageerror', (e) => errors.push(e.message));
            await p.goto(`http://localhost:${PORT}/?page=${page}&as=${role}`);
            await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 15000 }).catch((e) => { errors.push('ไม่พร้อม: ' + e.message.split('\n')[0]); });
            await p.waitForTimeout(400);
            const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            const file = path.join(OUT, `${page}-${role}-${vp.name}.png`);
            await p.screenshot({ path: file, fullPage: true });
            if (overflow > 0) problems.push(`${page}/${role}/${vp.name}: เลื่อนแนวนอน ${overflow}px`);
            errors.filter((e) => !/fonts\.(googleapis|gstatic)/.test(e)).forEach((e) => problems.push(`${page}/${role}/${vp.name}: ${e}`));
            await p.close();
          }
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (problems.length) {
    console.error('พบปัญหา:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('ผ่าน: ภาพอยู่ที่ dev/out/');
}

main().catch((e) => { console.error(e); process.exit(1); });

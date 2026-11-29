// ทดสอบการใช้งานจริงบนจอมือถือ (390px): บันทึกอบรม, ครูอีกคนเข้าร่วม, เพิ่มเอกสารด้วยลิงก์, ค้นหา, ไฟล์ใหญ่เกิน
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

async function run(browser, base, out, problems) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-'));
  const smallPdf = path.join(tmp, 'cert.pdf');
  fs.writeFileSync(smallPdf, '%PDF-1.4 flow test');
  const check = (cond, msg) => { if (!cond) problems.push('flow: ' + msg); else console.log('✓ ' + msg); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (page, as) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push('flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=${page}&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    return p;
  };

  // 1) ครู A บันทึกการอบรมผ่านปุ่มลอย
  let p = await open('trainings', 'teacher');
  await p.click('.fab');
  await p.click('text=บันทึกการอบรม / เกียรติบัตร');
  await p.fill('.modal input[placeholder^="เช่น อบรมเชิง"]', 'อบรมทดสอบระบบใหม่');
  await p.fill('.modal input[placeholder^="เช่น สพม"]', 'สสวท.');
  await p.fill('.modal input[type=number]', '6');
  await p.setInputFiles('.modal input[type=file]', smallPdf);
  await p.screenshot({ path: path.join(out, 'flow-training-form.png'), fullPage: true });
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(500);
  const card = p.locator('article', { hasText: 'อบรมทดสอบระบบใหม่' });
  check(await card.count() === 1, 'การอบรมใหม่ปรากฏในรายการ');
  check((await card.locator('.person').count()) === 1, 'มีผู้เข้าร่วม 1 คน (ผู้บันทึก)');
  await p.close();

  // 2) ครู B กด "ฉันเข้าร่วมด้วย"
  p = await open('trainings', 'teacher2');
  const card2 = p.locator('article', { hasText: 'อบรมทดสอบระบบใหม่' });
  await card2.locator('text=ฉันเข้าร่วมด้วย').click();
  await p.setInputFiles('.modal input[type=file]', smallPdf);
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { timeout: 10000 });
  await p.waitForTimeout(800);
  check((await p.locator('article', { hasText: 'อบรมทดสอบระบบใหม่' }).locator('.person').count()) === 2, 'มีผู้เข้าร่วม 2 คนหลังครู B เข้าร่วม');
  await p.screenshot({ path: path.join(out, 'flow-joined.png'), fullPage: true });
  await p.close();

  // 3) ครู A เพิ่มเอกสารด้วยลิงก์ แล้วค้นหาด้วยช่องว่างเกิน
  p = await open('docs', 'teacher');
  await p.click('text=+ เพิ่มเอกสาร');
  await p.fill('.modal input[placeholder^="เช่น แผน"]', 'ใบงานทดสอบ ค23101 เรื่องความน่าจะเป็น');
  await p.click('.modal .seg >> text=วางลิงก์ Drive');
  await p.fill('.modal input[type=url]', 'https://drive.google.com/file/d/flowTestFile123/view');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.fill('input[aria-label="ค้นหาเอกสาร"]', '   ค23101    ความน่าจะเป็น  ');
  await p.waitForTimeout(1200);
  const found = await p.locator('article').allInnerTexts();
  check(found.length === 1 && found[0].includes('ใบงานทดสอบ ค23101'), 'ค้นหาแบบมีช่องว่างเกินเจอเอกสารเดียว');

  // 4) ไฟล์ใหญ่เกิน 20 MB ถูกปฏิเสธก่อนส่ง
  const big = path.join(tmp, 'big.pdf');
  fs.writeFileSync(big, Buffer.alloc(21 * 1024 * 1024, 1));
  await p.click('text=+ เพิ่มเอกสาร');
  await p.fill('.modal input[placeholder^="เช่น แผน"]', 'ไฟล์ใหญ่');
  await p.setInputFiles('.modal input[type=file]', big);
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.error', { timeout: 5000 });
  const errs = await p.locator('.toast.error').allInnerTexts();
  check(errs.some((t) => t.includes('ไฟล์ใหญ่เกิน 20 MB')), 'ไฟล์ 21 MB ขึ้นข้อความ "ไฟล์ใหญ่เกิน 20 MB"');
  await p.screenshot({ path: path.join(out, 'flow-bigfile.png') });
  await p.close();

  // 5) บุคคลทั่วไปไม่เห็นเอกสาร "เฉพาะครู" และไม่มีปุ่มลอย
  p = await open('docs', 'public');
  const pubTexts = (await p.locator('article').allInnerTexts()).join('\n');
  check(!pubTexts.includes('เฉพาะครู'), 'บุคคลทั่วไปไม่เห็นเอกสารเฉพาะครู');
  check(await p.locator('.fab').count() === 0, 'บุคคลทั่วไปไม่มีปุ่มลอยบันทึกงาน');
  await p.close();
  await ctx.close();
}

module.exports = { run };

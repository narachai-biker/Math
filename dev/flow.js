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

async function runGrades(browser, base, out, problems) {
  const check = (cond, msg) => { if (!cond) problems.push('grades flow: ' + msg); else console.log('✓ ' + msg); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (as) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push('grades flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=achievement&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    await p.waitForTimeout(500);
    return p;
  };
  const statusRows = (p) => p.locator('.section.card table tbody tr', { hasText: 'ค99999' });

  // ครู A กรอก 2 ห้องในฟอร์มเดียว
  let p = await open('teacher');
  await p.click('.page-title >> text=+ กรอกผลสัมฤทธิ์');
  await p.waitForTimeout(200); // ให้ฟอร์มเลื่อนโฟกัสช่องแรกเสร็จก่อน
  await p.fill('.modal input[list=subject-codes]', 'ค99999');
  await p.fill('.modal input[placeholder^="เช่น คณิตศาสตร์"]', 'วิชาทดสอบ');
  await p.selectOption('.modal select >> nth=1', 'ม.6');
  await p.fill('.modal .room-block >> nth=0 >> input[aria-label="เลขห้อง"]', '1');
  await p.fill('.modal .room-block >> nth=0 >> input[aria-label="เกรด 4"]', '20');
  await p.fill('.modal .room-block >> nth=0 >> input[aria-label="เกรด 2"]', '10');
  await p.click('.modal >> text=+ เพิ่มห้อง');
  await p.fill('.modal .room-block >> nth=1 >> input[aria-label="เกรด 3"]', '25');
  check((await p.locator('.modal .room-block >> nth=1 >> input[aria-label="เลขห้อง"]').inputValue()) === '2', 'ห้องถัดไปเติมเลข 2 ให้อัตโนมัติ');
  check((await p.locator('.modal .room-block >> nth=0 >> .room-total').innerText()) === 'รวม 30 คน', 'แสดงยอดรวมห้องก่อนบันทึก');
  await p.screenshot({ path: `${out}/flow-grade-form.png`, fullPage: false });
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(800);
  check(await statusRows(p).count() === 2, 'ตารางสถานะแสดง 2 ห้องที่เพิ่งกรอก');
  check((await statusRows(p).first().innerText()).includes('ครูสมศรี'), 'ตารางสถานะแสดงชื่อผู้กรอก');
  check(await statusRows(p).first().locator('button[title="แก้ไข"]').count() === 1, 'ผู้กรอกเห็นปุ่มแก้ไข');
  await p.screenshot({ path: `${out}/flow-grade-status.png`, fullPage: true });

  // แก้ไขห้อง 1
  await statusRows(p).first().locator('button[title="แก้ไข"]').click();
  await p.fill('.modal input[aria-label="เกรด 4"]', '22');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(800);
  check((await statusRows(p).first().innerText()).includes('32'), 'แก้ไขแล้วยอดนักเรียนเปลี่ยนเป็น 32');
  await p.close();

  // ครู B เห็นแต่แก้ไม่ได้ และกรอกห้องซ้ำไม่ได้
  p = await open('teacher2');
  check(await statusRows(p).count() === 2, 'ครูคนอื่นเห็นว่ามีข้อมูลแล้ว');
  check(await statusRows(p).first().locator('button[title="แก้ไข"]').count() === 0, 'ครูคนอื่นไม่เห็นปุ่มแก้ไข');
  await p.click('.page-title >> text=+ กรอกผลสัมฤทธิ์');
  await p.waitForTimeout(200); // ให้ฟอร์มเลื่อนโฟกัสช่องแรกเสร็จก่อน
  await p.fill('.modal input[list=subject-codes]', 'ค99999');
  await p.fill('.modal input[placeholder^="เช่น คณิตศาสตร์"]', 'วิชาทดสอบ');
  await p.selectOption('.modal select >> nth=1', 'ม.6');
  await p.fill('.modal input[aria-label="เลขห้อง"]', '2');
  await p.fill('.modal input[aria-label="เกรด 4"]', '1');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast', { timeout: 10000 }).catch(() => {});
  const dupToasts = await p.locator('.toast').allInnerTexts();
  check(dupToasts.some((t) => t.includes('มีข้อมูลแล้ว (กรอกโดย ครูสมศรี)')), 'กรอกห้องซ้ำขึ้นข้อความว่าใครกรอกไว้แล้ว ' + JSON.stringify(dupToasts));
  if (!dupToasts.length) await p.screenshot({ path: `${out}/flow-dup-debug.png` });
  await p.close();

  // บุคคลทั่วไปไม่เห็นตารางสถานะ
  p = await open('public');
  check(await p.locator('text=สถานะการกรอกข้อมูล').count() === 0, 'บุคคลทั่วไปไม่เห็นตารางสถานะการกรอก');
  await p.close();
  await ctx.close();
}

module.exports.runGrades = runGrades;

async function runStaff(browser, base, out, problems) {
  const path = require('node:path');
  const fs = require('node:fs');
  const os = require('node:os');
  const check = (cond, msg) => { if (!cond) problems.push('staff flow: ' + msg); else console.log('✓ ' + msg); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'staff-'));
  const photo = path.join(tmp, 'me.png');
  fs.writeFileSync(photo, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (as) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push('staff flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=staff&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    return p;
  };
  let p = await open('teacher');
  await p.click('text=✎ แก้ไขโปรไฟล์ของฉัน');
  await p.fill('.modal input[placeholder^="เช่น ครูชำนาญการ"]', 'ครูชำนาญการพิเศษ');
  await p.fill('.modal input[type=tel]', '081-234-5678');
  await p.setInputFiles('.modal input[type=file]', photo);
  await p.screenshot({ path: `${out}/flow-profile-form.png` });
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(500);
  const card = p.locator('.staff-card', { hasText: 'ครูสมศรี' });
  check((await card.innerText()).includes('081-234-5678'), 'ครูเห็นเบอร์โทรของตัวเองบนการ์ด');
  // ในเครื่องจำลองโหลดรูปจาก Drive ไม่ได้ (การ์ดจึงแสดงอักษรย่อแทน) ตรวจว่าบันทึกลิงก์รูปแล้ว
  const list = await p.evaluate(() => fetch('/api?as=teacher', { method: 'POST', body: JSON.stringify({ action: 'staff.list', payload: {} }) }).then((r) => r.json()));
  const me = list.data.find((x) => x.name === 'ครูสมศรี');
  check(/^https:\/\/drive\.google\.com\/thumbnail\?id=/.test(me.photoUrl), 'บันทึกรูปโปรไฟล์แล้ว (ลิงก์ภาพย่อ Drive)');
  check(await card.locator('.staff-photo').count() === 1, 'การ์ดแสดงรูป (หรืออักษรย่อเมื่อโหลดรูปไม่ได้)');
  await p.close();
  p = await open('public');
  const pubText = await p.locator('.staff-grid').innerText();
  check(!pubText.includes('081-234-5678'), 'บุคคลทั่วไปไม่เห็นเบอร์ที่ไม่ได้เปิดเผย');
  check(pubText.includes('ครูชำนาญการพิเศษ'), 'บุคคลทั่วไปเห็นตำแหน่ง');
  await p.locator('.staff-card', { hasText: 'ครูสมศรี' }).click();
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForSelector('text=การอบรมและเกียรติบัตร');
  check(await p.locator('text=การอบรมและเกียรติบัตร').count() === 1, 'หน้าโปรไฟล์แสดงการอบรมของครู');
  await p.screenshot({ path: `${out}/flow-profile-public.png`, fullPage: true });
  await p.close();
  await ctx.close();
}

module.exports.runStaff = runStaff;

async function runCerts(browser, base, out, problems) {
  const check = (cond, msg) => { if (!cond) problems.push('certs flow: ' + msg); else console.log('✓ ' + msg); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => problems.push('certs flow pageerror: ' + e.message));
  await p.goto(`${base}/?page=trainings&as=teacher2`);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  const card = p.locator('article', { hasText: 'อบรมเชิงปฏิบัติการด้านคณิตศาสตร์' });
  check(await card.locator('a.folder-link').count() === 1, 'ครูเห็นปุ่มเปิดโฟลเดอร์เกียรติบัตร');
  await card.locator('text=ฉันเข้าร่วมด้วย').click();
  await p.waitForTimeout(200);
  await p.click('.modal .seg >> text=วางลิงก์');
  await p.fill('.modal input[type=url]', 'http://not-secure.example/c');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.error', { state: 'attached', timeout: 5000 });
  check((await p.locator('.toast.error').last().innerText()).includes('https://'), 'ลิงก์ที่ไม่ใช่ https ถูกปฏิเสธ');
  await p.fill('.modal input[type=url]', 'https://certificate.example.org/c/999');
  await p.screenshot({ path: `${out}/flow-cert-link.png` });
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(500);
  const people = await p.locator('article', { hasText: 'อบรมเชิงปฏิบัติการด้านคณิตศาสตร์' }).locator('.person').allInnerTexts();
  check(people.some((t) => t.includes('ครูวิชัย') && t.includes('📎')), 'ชื่อครูที่แนบลิงก์ขึ้นพร้อมไอคอนเกียรติบัตร');
  await p.close();
  const pub = await ctx.newPage();
  await pub.goto(`${base}/?page=trainings&as=public`);
  await pub.waitForSelector('body[data-ready]', { state: 'attached' });
  check(await pub.locator('a.folder-link').count() === 0, 'บุคคลทั่วไปไม่เห็นปุ่มเปิดโฟลเดอร์');
  await pub.close();
  await ctx.close();
}

module.exports.runCerts = runCerts;

async function runPr(browser, base, out, problems) {
  const check = (cond, msg) => { if (!cond) problems.push('pr flow: ' + msg); else console.log('✓ ' + msg); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (page, as) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push('pr flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=${page}&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    return p;
  };
  // ครูเขียนข่าว
  let p = await open('news', 'teacher');
  await p.click('.page-title >> text=+ เขียนข่าว');
  await p.waitForTimeout(200);
  check(await p.locator('.modal >> text=ปักหมุดข่าวด่วน').count() === 0, 'ครูไม่เห็นตัวเลือกปักหมุด');
  await p.fill('.modal input[placeholder="หัวข้อข่าว"]', 'ข่าวทดสอบจากครู');
  await p.fill('.modal textarea', 'เนื้อหาข่าวทดสอบ');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.news-detail', { timeout: 10000 });
  check((await p.locator('.news-detail h1').innerText()) === 'ข่าวทดสอบจากครู', 'บันทึกข่าวแล้วเปิดหน้าอ่านข่าว');
  await p.close();
  // แอดมินปักหมุด
  p = await open('news', 'admin');
  await p.locator('article', { hasText: 'ข่าวทดสอบจากครู' }).click();
  await p.waitForSelector('.news-detail');
  await p.click('text=✎ แก้ไข');
  await p.waitForTimeout(200);
  await p.check('.modal .check input[type=checkbox]');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.close();
  p = await open('home', 'public');
  await p.waitForTimeout(500);
  check(await p.locator('.slider .slide').count() === 3, 'สไลด์หน้าแรกมีแบนเนอร์ + ข่าวปักหมุด 2 เรื่อง');
  check(await p.locator('.links-row .link-tile').count() === 2, 'แถวลิงก์ระบบแสดง 2 ลิงก์');
  check(!(await p.locator('main').innerText()).includes('ประชุมกลุ่มสาระประจำเดือน'), 'บุคคลทั่วไปไม่เห็นข่าวเฉพาะครู');
  await p.screenshot({ path: `${out}/flow-home-pr.png`, fullPage: true });
  await p.close();
  // ครูเพิ่มกิจกรรม 2 วัน
  p = await open('calendar', 'teacher');
  await p.click('.page-title >> text=+ เพิ่มกิจกรรม');
  await p.waitForTimeout(200);
  const d = new Date();
  const iso = (k) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(k).padStart(2, '0')}`;
  await p.fill('.modal input[placeholder^="เช่น สอบกลางภาค"]', 'กิจกรรมสองวันทดสอบ');
  await p.fill('.modal input[type=date] >> nth=0', iso(10));
  await p.fill('.modal input[type=date] >> nth=1', iso(11));
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(500);
  check(await p.locator('.event-chip', { hasText: 'กิจกรรมสองวันทดสอบ' }).count() === 2, 'กิจกรรม 2 วันแสดงในปฏิทินทั้ง 2 วัน');
  await p.screenshot({ path: `${out}/flow-calendar.png`, fullPage: true });
  await p.close();
  p = await open('calendar', 'public');
  await p.locator('.event-chip').first().click();
  await p.waitForTimeout(200);
  check(await p.locator('.modal >> text=✎ แก้ไข').count() === 0, 'บุคคลทั่วไปไม่เห็นปุ่มแก้ไขกิจกรรม');
  await p.close();
  await ctx.close();
}

module.exports.runPr = runPr;

async function runGallery(browser, base, out, problems) {
  const path = require('node:path');
  const fs = require('node:fs');
  const os = require('node:os');
  const check = (cond, msg) => { if (!cond) problems.push('gallery flow: ' + msg); else console.log('✓ ' + msg); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gal-'));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const files = [1, 2, 3].map((i) => { const f = path.join(tmp, `p${i}.png`); fs.writeFileSync(f, png); return f; });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (page, as) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push('gallery flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=${page}&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    return p;
  };
  let p = await open('gallery', 'teacher');
  await p.click('.page-title >> text=+ สร้างอัลบั้ม');
  await p.waitForTimeout(200);
  await p.fill('.modal input[placeholder^="เช่น ค่าย"]', 'อัลบั้มทดสอบ');
  await p.setInputFiles('.modal input[type=file][multiple]', files);
  await p.fill('.modal textarea >> nth=1', 'https://youtu.be/abcDEF12345');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.photo-grid', { timeout: 20000 });
  await p.waitForTimeout(300);
  check(await p.locator('.photo-cell').count() === 3, 'อัปโหลด 3 รูปแล้วอัลบั้มแสดง 3 รูป');
  check(await p.locator('.video-box iframe').count() === 1, 'วิดีโอ YouTube ฝังในอัลบั้ม');
  await p.locator('.photo-cell').first().click();
  await p.waitForSelector('.lightbox');
  const c1 = await p.locator('.lb-count').innerText();
  await p.click('.lb-next');
  const c2 = await p.locator('.lb-count').innerText();
  check(c1 === '1 / 3' && c2 === '2 / 3', 'ดูรูปใหญ่และเลื่อนรูปถัดไปได้');
  await p.keyboard.press('Escape');
  await p.close();
  // รางวัล: ครูที่ปรึกษา = ครูสมศรี → ขึ้นในโปรไฟล์
  p = await open('awards', 'teacher2');
  await p.click('.page-title >> text=+ บันทึกรางวัล');
  await p.waitForTimeout(300);
  await p.fill('.modal input[placeholder^="เช่น เหรียญทอง"]', 'รางวัลทดสอบ');
  await p.fill('.modal input[placeholder^="เช่น การแข่งขัน"]', 'แข่งขันทดสอบ');
  await p.fill('.modal textarea >> nth=0', 'ด.ช.ทดสอบ');
  await p.waitForSelector('.modal .check-list label');
  await p.locator('.modal .check-list label', { hasText: 'ครูสมศรี' }).first().click();
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.close();
  p = await open('works', 'teacher');
  await p.click('.page-title >> text=+ บันทึกผลงาน');
  await p.waitForTimeout(200);
  await p.fill('.modal input[placeholder="ชื่อผลงาน"]', 'ผลงานทดสอบ');
  await p.click('.modal .seg >> text=วางลิงก์');
  await p.fill('.modal input[type=url]', 'https://example.org/work');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(400);
  check(await p.locator('article', { hasText: 'ผลงานทดสอบ' }).count() === 1, 'ผลงานแบบลิงก์ขึ้นในหน้าผลงาน');
  await p.close();
  p = await open('staff', 'public');
  await p.locator('.staff-card', { hasText: 'ครูสมศรี' }).click();
  await p.waitForSelector('.profile-head');
  await p.waitForTimeout(300);
  const prof = await p.locator('main').innerText();
  check(prof.includes('รางวัลทดสอบ') && prof.includes('ผลงานทดสอบ'), 'รางวัลและผลงานขึ้นในโปรไฟล์ครู');
  check(await p.locator('main button[title="แก้ไข"]').count() === 0, 'บุคคลทั่วไปไม่เห็นปุ่มแก้ไข');
  await p.screenshot({ path: `${out}/flow-profile-awards.png`, fullPage: true });
  await p.close();
  await ctx.close();
}

module.exports.runGallery = runGallery;

async function runShareLink(browser, base, out, problems) {
  const check = (cond, msg) => { if (!cond) problems.push('share flow: ' + msg); else console.log('✓ ' + msg); };
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${base}/?page=home&as=public`);
  const list = await p.evaluate(async (b) => (await fetch(b + '/api?as=public', { method: 'POST', body: JSON.stringify({ action: 'news.list', payload: {} }) })).json(), base);
  const n = list.data.items[0];
  await p.goto(`${base}/?page=news&id=${n.id}&as=public`);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  check(await p.locator('.news-detail h1').count() === 1 && (await p.locator('.news-detail h1').innerText()) === n.title, 'ลิงก์ข่าวที่แชร์เปิดตรงข่าวนั้น');
  await p.goto(`${base}/?page=calendar&as=teacher`);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.click('button[aria-label="เดือนถัดไป"]');
  await p.waitForTimeout(400);
  const title = await p.locator('.cal-title').innerText();
  await p.locator('.cal-cell:not(.empty)').nth(14).click();
  await p.waitForTimeout(200);
  await p.fill('.modal input[placeholder^="เช่น สอบกลางภาค"]', 'กิจกรรมเดือนหน้า');
  await p.click('.modal button[type=submit]');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(400);
  check((await p.locator('.cal-title').innerText()) === title, 'บันทึกแล้วปฏิทินยังอยู่เดือนเดิม');
  check(await p.locator('.event-chip', { hasText: 'กิจกรรมเดือนหน้า' }).count() === 1, 'กิจกรรมที่เพิ่มในเดือนหน้าแสดงทันที');
  await p.close();
}

module.exports.runShareLink = runShareLink;

async function runAdmin(browser, base, out, problems) {
  const check = (cond, msg) => { if (!cond) problems.push('admin flow: ' + msg); else console.log('✓ ' + msg); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (page, as) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push('admin flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=${page}&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    return p;
  };
  const okToast = (p) => p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  // หัวหน้า (แอดมิน) สร้างการประชุม + วาระแบบลิงก์
  let p = await open('meetings', 'admin');
  await p.click('.page-title >> text=+ สร้างการประชุม');
  await p.waitForTimeout(200);
  await p.click('.modal .seg >> text=วางลิงก์');
  await p.fill('.modal input[type=url]', 'https://docs.google.com/document/d/agenda-test');
  await p.click('.modal button[type=submit]');
  await okToast(p);
  await p.close();
  // ครูทั่วไปไม่เห็นปุ่มสร้าง/แนบ
  p = await open('meetings', 'teacher');
  check(await p.locator('text=+ สร้างการประชุม').count() === 0, 'ครูทั่วไปไม่เห็นปุ่มสร้างการประชุม');
  check(await p.locator('text=📝 แนบรายงาน').count() === 0, 'ครูทั่วไปไม่เห็นปุ่มแนบรายงาน');
  await p.close();
  // เลขาแนบรายงาน → สถานะครบ
  p = await open('meetings', 'teacher2');
  const before = await p.locator('.meeting-card', { hasText: 'รอรายงาน' }).count();
  const waiting = p.locator('.meeting-card', { hasText: 'รอรายงาน' }).first();
  await waiting.locator('text=📝 แนบรายงาน').click();
  await p.waitForTimeout(200);
  await p.click('.modal .seg >> text=วางลิงก์');
  await p.fill('.modal input[type=url]', 'https://drive.google.com/file/d/minutes-test/view');
  await p.click('.modal button[type=submit]');
  await okToast(p);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(300);
  check(await p.locator('.meeting-card', { hasText: 'รอรายงาน' }).count() === before - 1, 'เลขาแนบรายงานแล้วสถานะเปลี่ยนเป็นครบ');
  await p.screenshot({ path: `${out}/flow-meetings.png`, fullPage: true });
  await p.close();
  // ผู้รับผิดชอบ ค01 ส่งสรุปกิจกรรม
  p = await open('plan', 'teacher');
  check((await p.locator('.tiles').innerText()).includes('1/8'), 'แผน 2570 แสดง 8 กิจกรรม ส่งสรุปแล้ว 1/8');
  check(await p.locator('button[aria-label="แก้ไข ค01"]').count() === 0, 'ครูทั่วไปแก้แผนไม่ได้');
  await p.click('button[aria-label="ส่งสรุปกิจกรรม ค01"]');
  await p.waitForTimeout(200);
  await p.click('.modal .seg >> text=วางลิงก์');
  await p.fill('.modal input[type=url]', 'https://drive.google.com/file/d/summary-k01/view');
  await p.click('.modal button[type=submit]');
  await okToast(p);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(300);
  check((await p.locator('.tiles').innerText()).includes('2/8'), 'ส่งสรุปแล้วเป็น 2/8');
  check(await p.locator('button[aria-label="ส่งสรุปกิจกรรม ค03"]').count() === 0, 'ส่งสรุปได้เฉพาะกิจกรรมที่รับผิดชอบ');
  await p.close();
  // หัวหน้าคัดลอกแผนไปปีถัดไป + ยุติ/เพิ่มกิจกรรม
  p = await open('plan', 'admin');
  await p.click('text=⧉ คัดลอกไปปี 2571');
  await p.click('.modal button:text-is("คัดลอก")');
  await okToast(p);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(400);
  check((await p.locator('select[aria-label="ปีงบประมาณ"]').inputValue()) === '2571', 'คัดลอกแล้วเปิดแผนปี 2571');
  check((await p.locator('.tiles').innerText()).includes('0/8'), 'แผนปีใหม่ยังไม่มีสรุปกิจกรรม (0/8)');
  await p.locator('.plan-project').first().locator('text=+ กิจกรรม').click();
  await p.waitForTimeout(400);
  await p.fill('.modal input[placeholder="เช่น ค09"]', 'ค09');
  await p.fill('.modal input[placeholder="ชื่อกิจกรรม"]', 'กิจกรรมใหม่ปี 2571');
  await p.click('.modal button[type=submit]');
  await okToast(p);
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(300);
  check((await p.locator('.tiles').innerText()).includes('0/9'), 'เพิ่มกิจกรรมใหม่ในปี 2571 ได้');
  await p.screenshot({ path: `${out}/flow-plan.png`, fullPage: true });
  await p.close();
  await ctx.close();
}

module.exports.runAdmin = runAdmin;

async function runContact(browser, base, out, problems) {
  const check = (cond, msg) => { if (!cond) problems.push('contact flow: ' + msg); else console.log('✓ ' + msg); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const open = async (page, as, vp) => {
    const p = await ctx.newPage();
    if (vp) await p.setViewportSize(vp);
    p.on('pageerror', (e) => problems.push('contact flow pageerror: ' + e.message));
    await p.goto(`${base}/?page=${page}&as=${as}`);
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    return p;
  };
  let p = await open('contact', 'public');
  check(await p.locator('text=กล่องข้อความ').count() === 0, 'บุคคลทั่วไปไม่เห็นกล่องข้อความ');
  await p.fill('textarea[placeholder="พิมพ์คำถามหรือข้อความ"]', 'คำถามทดสอบจากผู้ปกครอง');
  await p.click('button:text-is("ส่งข้อความ")');
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.close();
  p = await open('contact', 'admin', { width: 1400, height: 900 });
  check((await p.locator('.nav-badge').first().innerText()) === '2', 'แอดมินเห็นป้ายข้อความใหม่ 2 ข้อความ');
  const item = p.locator('.inbox-item', { hasText: 'คำถามทดสอบจากผู้ปกครอง' });
  await item.locator('textarea').fill('คำตอบทดสอบ');
  await item.locator('input[type=checkbox]').check();
  await item.locator('text=บันทึกคำตอบ').click();
  await p.waitForSelector('.toast.ok', { state: 'attached', timeout: 10000 });
  await p.screenshot({ path: `${out}/flow-inbox.png`, fullPage: true });
  await p.close();
  p = await open('contact', 'public');
  await p.locator('details.faq summary', { hasText: 'คำถามทดสอบจากผู้ปกครอง' }).click();
  check((await p.locator('details.faq', { hasText: 'คำถามทดสอบจากผู้ปกครอง' }).innerText()).includes('คำตอบทดสอบ'), 'คำถามที่ตอบแล้วขึ้นใน FAQ');
  await p.close();
  p = await open('report', 'admin', { width: 1280, height: 900 });
  check(await p.locator('h2', { hasText: 'สรุปกลุ่มสาระการเรียนรู้คณิตศาสตร์' }).count() === 1, 'หน้ารายงานประจำปีแสดงผล');
  await p.click('.segmented button:text-is("ปีงบประมาณ"), .seg button:text-is("ปีงบประมาณ")');
  await p.waitForSelector('body[data-ready]', { state: 'attached' });
  await p.waitForTimeout(400);
  check((await p.locator('main').innerText()).includes('แผนปฏิบัติการ'), 'รายงานปีงบประมาณมีส่วนแผนปฏิบัติการ');
  await p.screenshot({ path: `${out}/flow-report.png`, fullPage: true });
  await p.close();
  p = await open('report', 'public');
  check((await p.locator('main').innerText()).includes('กรุณาเข้าสู่ระบบ'), 'บุคคลทั่วไปดูรายงานไม่ได้');
  await p.close();
  await ctx.close();
}

module.exports.runContact = runContact;

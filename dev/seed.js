// ข้อมูลตัวอย่างสำหรับจำลองเว็บในเครื่อง: รันโค้ดเซิร์ฟเวอร์จริงในบริการ Google จำลอง
const { loadServer } = require('../tests/helpers/gas');
const { lowerM3, upperM4, toRecords } = require('../tests/fixtures/grades-1-2569');

const EMAILS = {
  public: '',
  staff: 'other@smschool.ac.th',
  teacher: 'a@smschool.ac.th',
  teacher2: 'b@smschool.ac.th',
  admin: 'narachai@smschool.ac.th',
};

// เลื่อนจำนวนนักเรียนระหว่างเกรดแบบกำหนดได้ เพื่อให้แต่ละภาคเรียนต่างกันเล็กน้อย
function shift(table, k) {
  return table.map((row, i) => {
    if (i < 2 || typeof row[0] !== 'number') return row.slice();
    const r = row.slice();
    const from = 2 + ((i + k) % 3); // 4 / 3.5 / 3
    const to = 6 + ((i + k) % 3); // 2 / 1.5 / 1
    const move = Math.min(Number(r[from]) || 0, (i + k) % 4);
    r[from] = (Number(r[from]) || 0) - move;
    r[to] = (Number(r[to]) || 0) + move;
    return r;
  });
}

function createPreviewServer() {
  const terms = [[1, 2568, 3], [2, 2568, 2], [1, 2569, 0]];
  const SUBJECTS = [
    ['ค21101', 'คณิตศาสตร์พื้นฐาน 1', 'ม.1', lowerM3, 1, 'a@smschool.ac.th'],
    ['ค22101', 'คณิตศาสตร์พื้นฐาน 3', 'ม.2', lowerM3, 2, 'b@smschool.ac.th'],
    ['ค23101', 'คณิตศาสตร์พื้นฐาน 5', 'ม.3', lowerM3, 0, 'a@smschool.ac.th'],
    ['ค22201', 'คณิตศาสตร์เพิ่มเติม 1', 'ม.2', lowerM3, 4, 'c@smschool.ac.th'],
    ['ค31101', 'คณิตศาสตร์พื้นฐาน 1', 'ม.4', upperM4, 0, 'b@smschool.ac.th'],
    ['ค32101', 'คณิตศาสตร์พื้นฐาน 3', 'ม.5', upperM4, 1, 'narachai@smschool.ac.th'],
    ['ค33101', 'คณิตศาสตร์พื้นฐาน 5', 'ม.6', upperM4, 2, 'c@smschool.ac.th'],
  ];
  const gradeRows = [];
  terms.forEach(([term, year, k]) => {
    SUBJECTS.forEach(([code, name, grade, table, off, by]) => {
      gradeRows.push(...toRecords(shift(table, k + off), { year, term, subjectCode: code, subjectName: name, grade,
        enteredBy: by, createdAt: new Date('2026-11-20T09:00:00+07:00'), updatedAt: '' }));
    });
  });
  const files = [];
  const S = loadServer({ email: EMAILS.admin, spreadsheets: files });
  S.setup();
  S.dbInsertMany('USERS', [
    { email: EMAILS.teacher, name: 'ครูสมศรี', role: 'ครู' },
    { email: EMAILS.teacher2, name: 'ครูวิชัย', role: 'ครู', duty: 'เลขากลุ่มสาระ' },
    { email: 'c@smschool.ac.th', name: 'ครูมาลี', role: 'ครู' },
  ]);
  S.dbUpdate = S.dbUpdate; // keep reference
  S.setSetting('BANNER_URL', '/assets/banner.webp');
  S.setSetting('WEB_APP_URL', 'http://localhost:5173/');
  S.dbInsertMany('GRADES', gradeRows);
  S.dbInsertMany('STAFF', [
    { email: EMAILS.admin, name: 'ผู้ดูแลระบบ', position: 'ครูชำนาญการพิเศษ', deptRole: 'หัวหน้ากลุ่มสาระ', schoolDuties: 'งานวิชาการ, งานสารสนเทศ',
      subjects: 'ค31101, ค32201', phone: '081-000-0000', showPhone: false, showEmail: true, order: 1 },
    { email: EMAILS.teacher, name: 'ครูสมศรี', position: 'ครูชำนาญการ', deptRole: 'งานวัดผล', schoolDuties: 'หัวหน้าระดับ ม.1',
      subjects: 'คณิตศาสตร์ ชั้น ม.1, ม.3', line: 'somsri.math', showLine: true, order: 2, photoUrl: '/assets/banner.webp' },
  ]);

  const as = (who) => { S.__setEmail(EMAILS[who]); return S; };
  const doc = (title, category, grade, year, vis) => ({ title, category, subject: 'คณิตศาสตร์พื้นฐาน', grade, term: 1, year,
    visibility: vis, url: 'https://drive.google.com/file/d/' + Buffer.from(title).toString('hex').slice(0, 24) + '/view' });
  [
    ['teacher', doc('หลักสูตรกลุ่มสาระการเรียนรู้คณิตศาสตร์ 2566', 'หลักสูตรกลุ่มสาระ', '', 2566, 'สาธารณะ')],
    ['teacher', doc('โครงสร้างรายวิชา ค21101', 'โครงสร้างรายวิชา', 'ม.1', 2569, 'สาธารณะ')],
    ['teacher', doc('แผนการจัดการเรียนรู้ ค21101 หน่วยที่ 1 จำนวนเต็ม', 'แผนการจัดการเรียนรู้', 'ม.1', 2569, 'เฉพาะครู')],
    ['teacher2', doc('ใบงานเรื่องอัตราส่วนและร้อยละ', 'ใบงาน/ใบความรู้', 'ม.2', 2569, 'สาธารณะ')],
    ['teacher2', doc('ใบความรู้ทฤษฎีบทพีทาโกรัส', 'ใบงาน/ใบความรู้', 'ม.2', 2568, 'สาธารณะ')],
    ['teacher2', doc('ข้อสอบกลางภาค ค22101 ปี 2568', 'ข้อสอบเก่า', 'ม.2', 2568, 'เฉพาะครู')],
    ['admin', doc('ข้อสอบปลายภาค ค31101 ปี 2568', 'ข้อสอบเก่า', 'ม.4', 2568, 'เฉพาะครู')],
    ['admin', doc('แผนการจัดการเรียนรู้ ค31101 เซต', 'แผนการจัดการเรียนรู้', 'ม.4', 2569, 'สาธารณะ')],
  ].forEach(([who, d]) => as(who).api('docs.save', d));

  const pdf = { name: 'cert.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF-1.4 sample').toString('base64') };
  const tr = (title, organizer, place, date, hours) => ({ title, organizer, place, startDate: date, endDate: date, hours,
    visibility: 'สาธารณะ', upload: pdf });
  const t1 = as('teacher').api('trainings.create', tr('อบรมบอร์ดเกมคณิตศาสตร์', 'สพม.สุพรรณบุรี', 'โรงเรียนบางปลาม้า', '2025-12-13', 6)).data;
  as('teacher2').api('trainings.join', { trainingId: t1.id, visibility: 'สาธารณะ', upload: pdf });
  as('admin').api('trainings.join', { trainingId: t1.id, visibility: 'เฉพาะครู', upload: pdf });
  as('teacher2').api('trainings.create', tr('วิทยากรค่ายคณิตศาสตร์', 'โรงเรียนบางปลาม้า', 'โรงเรียนบางปลาม้า', '2026-01-08', 12));
  const t3 = as('admin').api('trainings.create', tr('อบรมเชิงปฏิบัติการด้านคณิตศาสตร์', 'สสวท.', 'ออนไลน์', '2026-03-31', 6)).data;
  as('teacher').api('trainings.join', { trainingId: t3.id, visibility: 'สาธารณะ', upload: pdf });
  as('teacher').api('trainings.create', tr('การนิเทศห้องเรียน', 'กลุ่มบริหารวิชาการ', 'โรงเรียนบางปลาม้า', '2026-05-18', 3));
  // ระยะ 2: ข่าว ปฏิทิน ลิงก์ รางวัล ผลงาน
  const iso = (offset) => new Date(Date.now() + 7 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10);
  as('teacher').api('news.save', { title: 'รับสมัครนักเรียนแข่งขันคณิตศาสตร์ระดับเขตพื้นที่', body: 'นักเรียนที่สนใจติดต่อครูสมศรี\nภายในวันศุกร์นี้',
    category: 'แข่งขัน', visibility: 'สาธารณะ' });
  as('teacher2').api('news.save', { title: 'ทุนการศึกษาสำหรับนักเรียนเรียนดีวิชาคณิตศาสตร์', body: 'รายละเอียดทุน…', category: 'ทุน', visibility: 'สาธารณะ' });
  as('admin').api('news.save', { title: 'กิจกรรมสัปดาห์วิทยาศาสตร์และคณิตศาสตร์ 2569', body: 'ขอเชิญชวนนักเรียนทุกระดับชั้นร่วมกิจกรรม', category: 'กิจกรรม',
    visibility: 'สาธารณะ', pinned: true, pinnedUntil: iso(30) });
  as('admin').api('news.save', { title: 'ประชุมกลุ่มสาระประจำเดือน', body: 'วันพุธ 15.30 น.', category: 'ประกาศ', visibility: 'เฉพาะครู' });
  as('teacher').api('events.save', { title: 'สอบกลางภาค', type: 'สอบ', startDate: iso(3), endDate: iso(5), time: '08:30–12:00', place: 'อาคาร 2', visibility: 'สาธารณะ' });
  as('teacher2').api('events.save', { title: 'ส่งแผนการจัดการเรียนรู้', type: 'ส่งงาน', startDate: iso(7), visibility: 'เฉพาะครู' });
  as('admin').api('events.save', { title: 'แข่งขันคณิตคิดเร็ว', type: 'แข่งขัน', startDate: iso(12), place: 'หอประชุม', visibility: 'สาธารณะ' });
  as('admin').api('events.save', { title: 'ประชุมกลุ่มสาระ', type: 'ประชุม', startDate: iso(1), time: '15:30', visibility: 'เฉพาะครู' });
  S.dbInsertMany('LINKS', [
    { name: 'เว็บโรงเรียน', icon: '🏫', url: 'https://www.smschool.ac.th', order: 1, visibility: 'สาธารณะ' },
    { name: 'สสวท.', icon: '📐', url: 'https://www.ipst.ac.th', order: 2, visibility: 'สาธารณะ' },
  ]);
  if (S.ROUTES['awards.save']) {
    as('teacher').api('awards.save', { title: 'เหรียญทอง', competition: 'การแข่งขันคณิตศาสตร์ ม.ต้น', organizer: 'สพม.สุพรรณบุรี', level: 'เขตพื้นที่',
      recipientType: 'นักเรียน', recipients: 'ด.ช.สมชาย ใจดี, ด.ญ.สมหญิง รักเรียน', grade: 'ม.3', advisors: [EMAILS.teacher], date: iso(-20),
      url: 'https://cert.example.org/a1', visibility: 'สาธารณะ' });
    as('admin').api('works.save', { title: 'สื่อ GeoGebra เรื่องฟังก์ชันกำลังสอง', type: 'สื่อการสอน', description: 'ใช้สอน ม.4', year: 2569,
      url: 'https://www.geogebra.org/', visibility: 'สาธารณะ' });
  }
  // ระยะ 3: แผนปฏิบัติการ ประชุม ข้อความติดต่อ
  if (S.seedPlan2570) {
    S.seedPlan2570();
    const acts = S.dbList('PLAN_ACTIVITIES');
    const k01 = acts.find((a) => a.code === 'ค01');
    S.dbUpdate('PLAN_ACTIVITIES', k01.id, { responsible: EMAILS.teacher, responsibleText: '' });
    const k02 = acts.find((a) => a.code === 'ค02');
    S.dbUpdate('PLAN_ACTIVITIES', k02.id, { responsible: EMAILS.teacher2, responsibleText: '', summaryUrl: 'https://drive.google.com/file/d/sum02/view', summaryAt: new Date() });
    as('admin').api('meetings.save', { date: iso(-40), time: '15:30 น.', place: 'ห้องกลุ่มสาระ', agenda: { url: 'https://docs.google.com/document/d/agenda1' } });
    as('teacher2').api('meetings.minutes', { id: S.dbList('MEETINGS')[0].id, kind: 'pdf', url: 'https://drive.google.com/file/d/min1/view' });
    as('admin').api('meetings.save', { date: iso(-5), time: '15:30 น.', place: 'ห้องกลุ่มสาระ' });
    as('admin').api('meetings.save', { date: iso(9), time: '15:30 น.', place: 'ห้องกลุ่มสาระ' });
    S.dbInsertMany('CONTACTS', [{ topic: 'สอบถามทั่วไป', email: EMAILS.admin, order: 1 }, { topic: 'การวัดผล/สอบแก้ตัว', email: EMAILS.teacher, order: 2 }]);
    as('public').api('contact.submit', { name: 'ผู้ปกครอง', contact: 'โทร 08x', topic: 'สอบถามทั่วไป', message: 'สอบแก้ตัวคณิตศาสตร์เมื่อไหร่ครับ', website: '' });
  }
  S.__setEmail('');
  return { S, EMAILS };
}

module.exports = { createPreviewServer, EMAILS };

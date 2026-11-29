// ข้อมูลตัวอย่างสำหรับจำลองเว็บในเครื่อง: รันโค้ดเซิร์ฟเวอร์จริงในบริการ Google จำลอง
const { loadServer } = require('../tests/helpers/gas');
const { lowerM3, upperM4 } = require('../tests/fixtures/grades-1-2569');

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

function gradeFile(id, term, year, level, sheets) {
  return { id, name: `ผลสัมฤทธิ์ทางการเรียนกลุ่มสาระฯคณิตศาสตร์ ${term}/${year} (${level})`, sheets };
}

function createPreviewServer() {
  const terms = [[1, 2568, 3], [2, 2568, 2], [1, 2569, 0]];
  const files = [];
  terms.forEach(([term, year, k]) => {
    files.push(gradeFile(`grades${term}${year}lo`, term, year, 'ม.ต้น', {
      'พื้นฐาน ม.1': shift(lowerM3, k + 1), 'พื้นฐาน ม.2': shift(lowerM3, k + 2), 'พื้นฐาน ม.3': shift(lowerM3, k),
      'เพิ่มเติม ม.2': shift(lowerM3, k + 4),
    }));
    files.push(gradeFile(`grades${term}${year}up`, term, year, 'ม.ปลาย', {
      'พื้นฐาน ม.4': shift(upperM4, k), 'พื้นฐาน ม.5': shift(upperM4, k + 1), 'พื้นฐาน ม.6': shift(upperM4, k + 2),
    }));
  });

  const S = loadServer({ email: EMAILS.admin, spreadsheets: files });
  S.setup();
  S.dbInsertMany('USERS', [
    { email: EMAILS.teacher, name: 'ครูสมศรี', role: 'ครู' },
    { email: EMAILS.teacher2, name: 'ครูวิชัย', role: 'ครู' },
    { email: 'c@smschool.ac.th', name: 'ครูมาลี', role: 'ครู' },
  ]);
  S.dbUpdate = S.dbUpdate; // keep reference
  S.setSetting('BANNER_URL', '/assets/banner.webp');
  S.setSetting('WEB_APP_URL', 'http://localhost:5173/');
  files.forEach((f) => S.importGradeFile(f.id));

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
  S.__setEmail('');
  return { S, EMAILS };
}

module.exports = { createPreviewServer, EMAILS };

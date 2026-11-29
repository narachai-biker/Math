/**
 * ค่าคงที่ของระบบเว็บกลุ่มสาระการเรียนรู้คณิตศาสตร์
 * ใช้ var (ไม่ใช่ const) เพื่อให้เป็นตัวแปร global ทั้งใน Apps Script และในชุดทดสอบ
 */
var GRADE_FIELDS = [
  ['g4', '4'], ['g35', '3.5'], ['g3', '3'], ['g25', '2.5'], ['g2', '2'],
  ['g15', '1.5'], ['g1', '1'], ['g0', '0'], ['gR', 'ร'], ['gMS', 'มส'],
];

var GRADE_RECORD_FIELDS = [
  ['id', 'id'], ['year', 'ปีการศึกษา'], ['term', 'ภาคเรียน'], ['subjectCode', 'รหัสวิชา'], ['subjectName', 'ชื่อวิชา'],
  ['grade', 'ชั้น'], ['room', 'ห้อง'],
].concat(GRADE_FIELDS, [['enteredBy', 'ผู้กรอก'], ['createdAt', 'วันที่บันทึก'], ['updatedAt', 'วันที่แก้ไข']]);

var CONFIG = {
  DOMAIN: 'smschool.ac.th',
  INITIAL_ADMIN: 'narachai@smschool.ac.th',
  MAX_UPLOAD_BYTES: 20 * 1024 * 1024,
  ROLE: { ADMIN: 'แอดมิน', TEACHER: 'ครู' },
  DUTY: { HEAD: 'หัวหน้ากลุ่มสาระ', SECRETARY: 'เลขากลุ่มสาระ' },
  VIS: { PUBLIC: 'สาธารณะ', STAFF: 'เฉพาะครู' },
  ROOT_FOLDER_NAME: 'เว็บกลุ่มสาระคณิตศาสตร์',
  GRADE_KEYS: GRADE_FIELDS.map(function (f) { return f[0]; }),
  GRADE_LABELS: GRADE_FIELDS.map(function (f) { return f[1]; }),
  DEFAULT_DOC_CATEGORIES: ['หลักสูตรกลุ่มสาระ', 'โครงสร้างรายวิชา', 'แผนการจัดการเรียนรู้', 'ใบงาน/ใบความรู้', 'ข้อสอบเก่า'],
  GRADE_LEVELS: ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'],
  LISTS: {
    NEWS_CATEGORIES: ['กิจกรรม', 'โครงการ', 'แข่งขัน', 'ทุน', 'ประกาศ'],
    EVENT_TYPES: ['สอบ', 'แข่งขัน', 'ส่งงาน', 'กิจกรรม', 'ประชุม', 'วันหยุด', 'อื่นๆ'],
    WORK_TYPES: ['สื่อการสอน', 'นวัตกรรม', 'วิจัยในชั้นเรียน', 'โครงงาน', 'อื่นๆ'],
    AWARD_LEVELS: ['โรงเรียน', 'เขตพื้นที่', 'จังหวัด', 'ภาค', 'ประเทศ', 'นานาชาติ'],
    RECIPIENT_TYPES: ['นักเรียน', 'ครู'],
  },
  SETTING_KEYS: ['ROOT_FOLDER_ID', 'CALENDAR_ID', 'CURRENT_ACADEMIC_YEAR', 'BANNER_URL', 'WEB_APP_URL'],
  TABLES: {
    SETTINGS: { sheet: 'ตั้งค่า', fields: [['key', 'คีย์'], ['value', 'ค่า']] },
    USERS: { sheet: 'ผู้ใช้', fields: [['email', 'อีเมล'], ['name', 'ชื่อ'], ['role', 'บทบาท'], ['duty', 'หน้าที่พิเศษ']] },
    DOC_CATEGORIES: { sheet: 'หมวดเอกสาร', fields: [['name', 'ชื่อหมวด'], ['order', 'ลำดับ']] },
    DOCS: {
      sheet: 'เอกสาร',
      fields: [['id', 'id'], ['title', 'ชื่อ'], ['category', 'หมวด'], ['subject', 'วิชา'], ['grade', 'ชั้น'],
        ['term', 'ภาคเรียน'], ['year', 'ปีการศึกษา'], ['url', 'ลิงก์'], ['fileId', 'fileId'],
        ['owner', 'เจ้าของ'], ['visibility', 'การมองเห็น'], ['createdAt', 'วันที่']],
    },
    TRAININGS: {
      sheet: 'อบรม',
      fields: [['id', 'id'], ['seq', 'ลำดับ'], ['title', 'ชื่อเรื่อง'], ['organizer', 'ผู้จัด'], ['place', 'สถานที่'],
        ['startDate', 'วันเริ่ม'], ['endDate', 'วันสิ้นสุด'], ['hours', 'ชั่วโมง'], ['folderId', 'ID โฟลเดอร์'],
        ['createdBy', 'ผู้สร้าง'], ['createdAt', 'วันที่บันทึก']],
    },
    TRAINING_PEOPLE: {
      sheet: 'อบรม_ผู้เข้าร่วม',
      fields: [['trainingId', 'id อบรม'], ['email', 'อีเมลครู'], ['fileId', 'ID ไฟล์เกียรติบัตร'],
        ['url', 'ลิงก์เกียรติบัตร'], ['visibility', 'การมองเห็น']],
    },
    STATS: { sheet: 'สถิติ', fields: [['date', 'วันที่'], ['type', 'ประเภท'], ['refId', 'id'], ['count', 'จำนวนครั้ง']] },
    LOG: { sheet: 'ประวัติ', fields: [['at', 'เวลา'], ['email', 'อีเมล'], ['action', 'การกระทำ'], ['table', 'แท็บ'], ['refId', 'id']] },
    GRADES: { sheet: 'ผลสัมฤทธิ์', fields: GRADE_RECORD_FIELDS },
    NEWS: {
      sheet: 'ข่าว',
      fields: [['id', 'id'], ['title', 'หัวข้อ'], ['body', 'เนื้อหา'], ['coverFileId', 'ภาพปก fileId'], ['coverUrl', 'ภาพปก'],
        ['category', 'หมวด'], ['pinned', 'ปักหมุด'], ['pinnedUntil', 'ปักหมุดถึง'], ['visibility', 'การมองเห็น'],
        ['author', 'ผู้เขียน'], ['createdAt', 'วันที่'], ['updatedAt', 'วันที่แก้ไข']],
    },
    EVENTS: {
      sheet: 'ปฏิทิน',
      fields: [['id', 'id'], ['title', 'ชื่อกิจกรรม'], ['type', 'ประเภท'], ['startDate', 'วันเริ่ม'], ['endDate', 'วันสิ้นสุด'],
        ['time', 'เวลา'], ['place', 'สถานที่'], ['detail', 'รายละเอียด'], ['visibility', 'การมองเห็น'],
        ['createdBy', 'ผู้สร้าง'], ['createdAt', 'วันที่บันทึก']],
    },
    ALBUMS: {
      sheet: 'แกลเลอรี',
      fields: [['id', 'id'], ['title', 'ชื่ออัลบั้ม'], ['date', 'วันที่'], ['description', 'คำอธิบาย'], ['folderId', 'ID โฟลเดอร์'],
        ['videos', 'วิดีโอ'], ['visibility', 'การมองเห็น'], ['createdBy', 'ผู้สร้าง'], ['createdAt', 'วันที่บันทึก']],
    },
    WORKS: {
      sheet: 'ผลงาน',
      fields: [['id', 'id'], ['title', 'ชื่อผลงาน'], ['type', 'ประเภท'], ['description', 'คำอธิบาย'], ['year', 'ปีการศึกษา'],
        ['url', 'ลิงก์'], ['fileId', 'fileId'], ['owner', 'เจ้าของ'], ['visibility', 'การมองเห็น'], ['createdAt', 'วันที่']],
    },
    AWARDS: {
      sheet: 'รางวัล',
      fields: [['id', 'id'], ['title', 'ชื่อรางวัล'], ['competition', 'รายการแข่งขัน'], ['organizer', 'ผู้จัด'], ['level', 'ระดับ'],
        ['recipientType', 'ประเภทผู้ได้รับ'], ['recipients', 'ผู้ได้รับ'], ['recipientEmails', 'อีเมลครูผู้ได้รับ'], ['grade', 'ชั้น'],
        ['advisors', 'ครูที่ปรึกษา'], ['date', 'วันที่'], ['url', 'ลิงก์'], ['fileId', 'fileId'], ['visibility', 'การมองเห็น'],
        ['createdBy', 'ผู้บันทึก'], ['createdAt', 'วันที่บันทึก']],
    },
    LINKS: {
      sheet: 'ลิงก์',
      fields: [['name', 'ชื่อ'], ['icon', 'ไอคอน'], ['url', 'URL'], ['order', 'ลำดับ'], ['visibility', 'การมองเห็น']],
    },
    MEETINGS: {
      sheet: 'ประชุม',
      fields: [['id', 'id'], ['beYear', 'ปี พ.ศ.'], ['no', 'ครั้งที่'], ['date', 'วันที่'], ['time', 'เวลา'], ['place', 'สถานที่'],
        ['agendaUrl', 'วาระ'], ['agendaFileId', 'วาระ fileId'], ['minutesPdfUrl', 'รายงาน PDF'], ['minutesPdfFileId', 'รายงาน PDF fileId'],
        ['minutesDocUrl', 'รายงาน Word'], ['minutesDocFileId', 'รายงาน Word fileId'], ['folderId', 'ID โฟลเดอร์'],
        ['createdBy', 'ผู้สร้าง'], ['createdAt', 'วันที่บันทึก']],
    },
    PLAN_PROJECTS: {
      sheet: 'แผน_โครงการ',
      fields: [['id', 'id'], ['fiscalYear', 'ปีงบประมาณ'], ['order', 'ลำดับ'], ['name', 'ชื่อโครงการ']],
    },
    PLAN_ACTIVITIES: {
      sheet: 'แผน_กิจกรรม',
      fields: [['id', 'id'], ['fiscalYear', 'ปีงบประมาณ'], ['projectId', 'id โครงการ'], ['order', 'ลำดับ'], ['code', 'รหัส'],
        ['name', 'ชื่อกิจกรรม'], ['strategy', 'กลยุทธ์ สพฐ.'], ['standard', 'มาตรฐาน'], ['budget', 'งบประมาณ'], ['budgetNote', 'หมายเหตุงบ'],
        ['responsible', 'ผู้รับผิดชอบ'], ['responsibleText', 'ผู้รับผิดชอบ (ชื่อ)'], ['status', 'สถานะ'], ['folderId', 'ID โฟลเดอร์'],
        ['summaryUrl', 'สรุปกิจกรรม'], ['summaryFileId', 'สรุป fileId'], ['summaryAt', 'วันที่ส่งสรุป']],
    },
    MESSAGES: {
      sheet: 'ข้อความติดต่อ',
      fields: [['id', 'id'], ['name', 'ชื่อ'], ['contact', 'ติดต่อกลับ'], ['topic', 'เรื่อง'], ['message', 'ข้อความ'], ['status', 'สถานะ'],
        ['answer', 'คำตอบ'], ['showInFaq', 'แสดงใน FAQ'], ['answeredBy', 'ผู้ตอบ'], ['createdAt', 'วันที่'], ['answeredAt', 'วันที่ตอบ']],
    },
    CONTACTS: {
      sheet: 'ผู้รับผิดชอบงาน',
      fields: [['topic', 'เรื่อง'], ['email', 'อีเมล'], ['order', 'ลำดับ']],
    },
    STAFF: {
      sheet: 'บุคลากร',
      fields: [['email', 'อีเมล'], ['name', 'ชื่อ'], ['photoFileId', 'รูป fileId'], ['photoUrl', 'รูป'], ['position', 'ตำแหน่ง'],
        ['deptRole', 'หน้าที่ในกลุ่มสาระ'], ['schoolDuties', 'งานพิเศษ'], ['subjects', 'วิชาที่สอน'], ['phone', 'โทรศัพท์'],
        ['line', 'LINE'], ['showEmail', 'เปิดเผยอีเมล'], ['showPhone', 'เปิดเผยโทรศัพท์'], ['showLine', 'เปิดเผย LINE'], ['order', 'ลำดับ']],
    },
  },
};

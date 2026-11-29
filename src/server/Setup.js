/**
 * ตั้งค่าครั้งแรก และเมนู "🧮 เว็บกลุ่มสาระ" ใน Google Sheet
 * setup() เรียกซ้ำได้ ไม่สร้างของซ้ำ
 */
var NON_TEXT_FIELDS = ['createdAt', 'startDate', 'endDate', 'at', 'date', 'seq', 'hours', 'count', 'order',
  'year', 'term', 'room', 'updatedAt', 'pinned', 'pinnedUntil', 'beYear', 'no', 'fiscalYear', 'budget', 'summaryAt', 'answeredAt', 'showInFaq'].concat(CONFIG.GRADE_KEYS);

function ensureTab_(ss, table) {
  var headers = table.fields.map(function (f) { return f[1]; });
  var sheet = ss.getSheetByName(table.sheet) || ss.insertSheet(table.sheet);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  // คอลัมน์ข้อความล้วน: กันไม่ให้ Sheets แปลง "1/2", "001" เป็นวันที่/ตัวเลข
  table.fields.forEach(function (f, i) {
    if (NON_TEXT_FIELDS.indexOf(f[0]) < 0) sheet.getRange(1, i + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
  });
  return sheet;
}

/** ช่อง "บทบาท" ในแท็บผู้ใช้ เป็นดรอปดาวน์ ครู/แอดมิน (พิมพ์คำอื่นไม่ได้) */
function roleDropdown_(ss) {
  var t = CONFIG.TABLES.USERS;
  var col = t.fields.map(function (f) { return f[0]; }).indexOf('role') + 1;
  var sheet = ss.getSheetByName(t.sheet);
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList([CONFIG.ROLE.TEACHER, CONFIG.ROLE.ADMIN], true)
    .setAllowInvalid(false)
    .setHelpText('เลือก ครู หรือ แอดมิน')
    .build();
  sheet.getRange(2, col, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(rule);
  // หน้าที่พิเศษ: ดรอปดาวน์ (พิมพ์หลายค่าคั่นด้วยจุลภาคได้ จึงอนุญาตค่าอื่นแบบเตือน)
  var dcol = t.fields.map(function (f) { return f[0]; }).indexOf('duty') + 1;
  var drule = SpreadsheetApp.newDataValidation()
    .requireValueInList([CONFIG.DUTY.HEAD, CONFIG.DUTY.SECRETARY], true)
    .setAllowInvalid(true)
    .setHelpText('หัวหน้ากลุ่มสาระ หรือ เลขากลุ่มสาระ')
    .build();
  sheet.getRange(2, dcol, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(drule);
}

/** ล้างแคชทุกตาราง: หน้าเว็บเห็นข้อมูลล่าสุดทันที */
function clearAllCaches() {
  CacheService.getScriptCache().removeAll(Object.keys(CONFIG.TABLES).map(cacheKey_));
}

/** Simple trigger: แก้ข้อมูลในชีตเองแล้วล้างแคชของแท็บนั้นทันที */
function onEdit(e) {
  try {
    var name = e && e.range && e.range.getSheet().getName();
    Object.keys(CONFIG.TABLES).forEach(function (k) {
      if (CONFIG.TABLES[k].sheet === name) dbInvalidate(k);
    });
  } catch (err) { /* ห้ามทำให้การแก้ชีตสะดุด */ }
}

function menuRefreshWeb() {
  clearAllCaches();
  SpreadsheetApp.getUi().alert('อัปเดตหน้าเว็บแล้ว', 'รีเฟรชหน้าเว็บเพื่อดูข้อมูลล่าสุด', SpreadsheetApp.getUi().ButtonSet.OK);
}

function removeDefaultSheet_(ss) {
  ['Sheet1', 'ชีต1', 'แผ่นงาน1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
}

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var T = CONFIG.TABLES;
  Object.keys(T).forEach(function (k) { ensureTab_(ss, T[k]); });
  removeDefaultSheet_(ss);
  roleDropdown_(ss);
  clearAllCaches();

  CONFIG.SETTING_KEYS.forEach(function (k) {
    if (!dbList('SETTINGS').some(function (s) { return s.key === k; })) setSetting(k, '');
  });
  if (!getSetting('CURRENT_ACADEMIC_YEAR')) setSetting('CURRENT_ACADEMIC_YEAR', academicYearOf(new Date()));
  if (!dbList('USERS').length) {
    dbInsert('USERS', { email: CONFIG.INITIAL_ADMIN, name: 'ผู้ดูแลระบบ', role: CONFIG.ROLE.ADMIN, duty: '' });
  }
  if (!dbList('DOC_CATEGORIES').length) {
    dbInsertMany('DOC_CATEGORIES', CONFIG.DEFAULT_DOC_CATEGORIES.map(function (n, i) { return { name: n, order: i + 1 }; }));
  }
  if (!getSetting('ROOT_FOLDER_ID')) {
    setSetting('ROOT_FOLDER_ID', DriveApp.createFolder(CONFIG.ROOT_FOLDER_NAME).getId());
  }
}

var MENU_ITEMS = [
  ['ตั้งค่าครั้งแรก', 'setup'],
  ['อัปเดตหน้าเว็บทันที (หลังแก้ข้อมูลในชีต)', 'menuRefreshWeb'],
  ['นำเข้าเอกสารจากโฟลเดอร์…', 'menuImportDocs'],
  ['นำเข้าโฟลเดอร์เกียรติบัตรเดิม…', 'menuImportTrainings'],
  ['นำเข้ารายงานการประชุมเดิม…', 'menuImportMeetings'],
  ['ใส่แผนปฏิบัติการ 2570 ตั้งต้น', 'menuSeedPlan2570'],
];

function onOpen() {
  var menu = SpreadsheetApp.getUi().createMenu('🧮 เว็บกลุ่มสาระ');
  MENU_ITEMS.forEach(function (m) { menu.addItem(m[0], m[1]); });
  menu.addToUi();
}

function ask_(title, prompt) {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt(title, prompt, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) throw new Error('ยกเลิก');
  return r.getResponseText().trim();
}

function runMenu_(title, fn) {
  var ui = SpreadsheetApp.getUi();
  try {
    ui.alert(title, fn(), ui.ButtonSet.OK);
  } catch (e) {
    if (e.message !== 'ยกเลิก') ui.alert(title, 'เกิดข้อผิดพลาด: ' + e.message, ui.ButtonSet.OK);
  }
}

function menuImportDocs() {
  runMenu_('นำเข้าเอกสาร', function () {
    var link = ask_('นำเข้าเอกสาร', 'วางลิงก์โฟลเดอร์ Google Drive');
    var cats = dbList('DOC_CATEGORIES').map(function (c) { return c.name; });
    var category = ask_('หมวดเอกสาร', 'พิมพ์ชื่อหมวด (' + cats.join(' / ') + ')');
    var year = ask_('ปีการศึกษา', 'พิมพ์ปีการศึกษา เช่น 2568 (เว้นว่างได้)');
    var vis = ask_('การมองเห็น', 'พิมพ์ 1 = สาธารณะ, 2 = เฉพาะครู');
    var r = importDocsFromFolder(link, { category: category, year: year,
      visibility: vis === '1' ? CONFIG.VIS.PUBLIC : CONFIG.VIS.STAFF });
    return 'เพิ่ม ' + r.added + ' ไฟล์ (ข้ามไฟล์ที่มีอยู่แล้ว ' + r.skipped + ' ไฟล์)';
  });
}

function menuImportTrainings() {
  runMenu_('นำเข้าโฟลเดอร์เกียรติบัตร', function () {
    var r = importTrainingFolders(ask_('นำเข้าโฟลเดอร์เกียรติบัตร', 'วางลิงก์โฟลเดอร์ "เกียรติบัตรหมวดคณิต"'));
    return 'เพิ่ม ' + r.added + ' รายการ' + (r.skipped.length ? '\nอ่านชื่อไม่ได้: ' + r.skipped.join(', ') : '');
  });
}

function menuImportMeetings() {
  runMenu_('นำเข้ารายงานการประชุม', function () {
    var r = importMeetingFolder(ask_('นำเข้ารายงานการประชุม', 'วางลิงก์โฟลเดอร์ "รายงานการประชุม/ปี" (ทีละปี)'));
    return 'เพิ่ม ' + r.added + ' ครั้ง' + (r.skipped.length ? '\nอ่านชื่อไฟล์ไม่ได้: ' + r.skipped.join(', ') : '');
  });
}

function menuSeedPlan2570() {
  runMenu_('แผนปฏิบัติการ 2570', function () {
    var r = seedPlan2570();
    return 'เพิ่มโครงการ ' + r.projects + ' กิจกรรม ' + r.activities +
      (r.unmatched.length ? '\nจับคู่ชื่อไม่ได้ (เก็บเป็นข้อความ): ' + r.unmatched.join(', ') : '');
  });
}

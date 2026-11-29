/**
 * ตั้งค่าครั้งแรก และเมนู "🧮 เว็บกลุ่มสาระ" ใน Google Sheet
 * setup() เรียกซ้ำได้ ไม่สร้างของซ้ำ
 */
var NON_TEXT_FIELDS = ['createdAt', 'startDate', 'endDate', 'at', 'date', 'seq', 'hours', 'count', 'order',
  'year', 'term', 'room', 'total', 'sum', 'diff'].concat(CONFIG.GRADE_KEYS);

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

function removeDefaultSheet_(ss) {
  ['Sheet1', 'ชีต1', 'แผ่นงาน1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
}

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var T = CONFIG.TABLES;
  Object.keys(T).forEach(function (k) { if (!T[k].external) ensureTab_(ss, T[k]); });
  removeDefaultSheet_(ss);
  CacheService.getScriptCache().removeAll(Object.keys(T).map(cacheKey_));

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
  if (!getSetting('GRADES_FILE_ID')) {
    var g = SpreadsheetApp.create(CONFIG.GRADES_FILE_NAME);
    ['GRADES', 'GRADES_ENTRY', 'GRADES_CHECK'].forEach(function (k) { ensureTab_(g, T[k]); });
    removeDefaultSheet_(g);
    setSetting('GRADES_FILE_ID', g.getId());
  }
}

var MENU_ITEMS = [
  ['ตั้งค่าครั้งแรก', 'setup'],
  ['นำเข้าเอกสารจากโฟลเดอร์…', 'menuImportDocs'],
  ['นำเข้าโฟลเดอร์เกียรติบัตรเดิม…', 'menuImportTrainings'],
  ['นำเข้าไฟล์ผลสัมฤทธิ์เดิม…', 'menuImportGrades'],
  ['ตรวจข้อมูลผลสัมฤทธิ์', 'menuCheckGrades'],
  ['เตรียมแบบกรอกภาคเรียนใหม่…', 'menuPrepareEntry'],
  ['บันทึกแบบกรอกเข้าฐานข้อมูล', 'menuCommitEntry'],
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

function parseTermText_(s) {
  var m = String(s).match(/(\d)\s*\/\s*(\d{4})/);
  if (!m) throw new Error('กรุณาพิมพ์แบบ ภาคเรียน/ปี เช่น 1/2569');
  return { term: Number(m[1]), year: Number(m[2]) };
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

function menuImportGrades() {
  runMenu_('นำเข้าผลสัมฤทธิ์', function () {
    var links = ask_('นำเข้าผลสัมฤทธิ์', 'วางลิงก์ไฟล์ผลสัมฤทธิ์ (หลายไฟล์คั่นด้วยการเว้นวรรค)').split(/\s+/).filter(String);
    return links.map(function (l) {
      var r = importGradeFile(l);
      return 'เพิ่ม ' + r.added + ' แทนที่ ' + r.replaced + ' แถว' +
        (r.skippedSheets.length ? ' (ข้ามแผ่นงาน: ' + r.skippedSheets.join(', ') + ')' : '') +
        (r.skippedRows ? ' (ข้ามแถวที่ไม่ใช่เลขห้อง ' + r.skippedRows + ' แถว กรุณาตรวจไฟล์)' : '');
    }).join('\n');
  });
}

function menuCheckGrades() {
  runMenu_('ตรวจข้อมูลผลสัมฤทธิ์', function () {
    var n = writeGradeCheck();
    return n ? 'พบ ' + n + ' ห้องที่ผลรวมเกรดไม่เท่ากับจำนวนนักเรียน ดูที่แท็บ "ตรวจสอบ" ในไฟล์ผลสัมฤทธิ์' : 'ข้อมูลถูกต้องทุกห้อง';
  });
}

function menuPrepareEntry() {
  runMenu_('เตรียมแบบกรอก', function () {
    var from = parseTermText_(ask_('เตรียมแบบกรอก', 'คัดลอกรายการห้องจากภาคเรียน (เช่น 1/2569)'));
    var to = parseTermText_(ask_('เตรียมแบบกรอก', 'สร้างแบบกรอกสำหรับภาคเรียน (เช่น 2/2569)'));
    return 'สร้าง ' + prepareGradeEntry(from, to) + ' แถว ในแท็บ "กรอกใหม่" ของไฟล์ผลสัมฤทธิ์';
  });
}

function menuCommitEntry() {
  runMenu_('บันทึกแบบกรอก', function () {
    return 'บันทึก ' + commitGradeEntry() + ' แถวเข้าฐานข้อมูลแล้ว';
  });
}

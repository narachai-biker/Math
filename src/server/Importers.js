/**
 * นำเข้าข้อมูลเดิมจาก Google Drive (เรียกจากเมนูใน Google Sheet)
 * ไม่ย้าย/ไม่แก้ไฟล์เดิม เก็บเป็นลิงก์เท่านั้น
 */
function gradeRowKey_(r) {
  return [r.year, r.term, r.level, r.grade, r.subjectType, r.room].join('|');
}

/** แทนที่แถวที่มีคีย์ (ปี ภาค ระดับ ชั้น วิชา ห้อง) ซ้ำ แล้วเพิ่มใหม่ */
function upsertGradeRows_(rows) {
  var keys = {};
  rows.forEach(function (r) { keys[gradeRowKey_(r)] = true; });
  return withLock(function () {
    var removed = dbDeleteWhere('GRADES', function (o) { return keys[gradeRowKey_(o)]; });
    dbInsertMany('GRADES', rows);
    var replaced = Math.min(removed, rows.length);
    return { added: rows.length - replaced, replaced: replaced };
  });
}

function importGradeFile(urlOrId) {
  var ss = SpreadsheetApp.openById(extractDriveId(urlOrId));
  var meta = parseGradeFileName(ss.getName());
  if (!meta) throw new Error('ชื่อไฟล์ "' + ss.getName() + '" ต้องลงท้ายแบบ "1/2569 (ม.ต้น)"');
  var rows = [];
  var skipped = [];
  var skippedRows = 0;
  ss.getSheets().forEach(function (sheet) {
    var sm = parseGradeSheetName(sheet.getName());
    if (!sm) { skipped.push(sheet.getName()); return; }
    var parsed = parseGradeTableDetailed(sheet.getDataRange().getValues());
    skippedRows += parsed.skipped;
    parsed.rows.forEach(function (r) {
      rows.push(Object.assign({ year: meta.year, term: meta.term, level: meta.level,
        grade: sm.grade, subjectType: sm.subjectType }, r));
    });
  });
  var res = upsertGradeRows_(rows);
  res.skippedSheets = skipped;
  res.skippedRows = skippedRows;
  return res;
}

function writeGradeCheck() {
  var issues = validateGradeRows(dbList('GRADES'));
  dbDeleteWhere('GRADES_CHECK', function () { return true; });
  dbInsertMany('GRADES_CHECK', issues);
  return issues.length;
}

function prepareGradeEntry(from, to) {
  var rows = buildEntryTemplate(dbList('GRADES'), from, to);
  dbDeleteWhere('GRADES_ENTRY', function () { return true; });
  dbInsertMany('GRADES_ENTRY', rows);
  return rows.length;
}

function entryFilled_(r) {
  return CONFIG.GRADE_KEYS.some(function (k) { return r[k] !== '' && r[k] !== null && r[k] !== undefined; });
}

function commitGradeEntry() {
  var filled = dbList('GRADES_ENTRY').filter(entryFilled_).map(function (r) {
    var o = Object.assign({}, r);
    CONFIG.GRADE_KEYS.forEach(function (k) { o[k] = n_(o[k]); });
    return o;
  });
  upsertGradeRows_(filled);
  dbDeleteWhere('GRADES_ENTRY', entryFilled_);
  return filled.length;
}

function importTrainingFolders(parentUrl) {
  var parent = DriveApp.getFolderById(extractDriveId(parentUrl));
  var user = currentUser();
  var known = {};
  dbList('TRAININGS').forEach(function (t) { known[t.folderId] = true; });
  var rows = [];
  var skipped = [];
  var it = parent.getFolders();
  while (it.hasNext()) {
    var f = it.next();
    if (known[f.getId()]) continue;
    var p = parseTrainingFolderName(f.getName());
    if (!p) { skipped.push(f.getName()); continue; }
    rows.push({ seq: p.seq, title: p.title, organizer: '', place: '', startDate: p.date || '', endDate: p.date || '',
      hours: '', folderId: f.getId(), createdBy: user.email, createdAt: new Date() });
  }
  dbInsertMany('TRAININGS', rows);
  return { added: rows.length, skipped: skipped };
}

function importDocsFromFolder(folderUrl, defaults) {
  if (!defaults || !defaults.category) throw new Error('กรุณาระบุหมวดเอกสาร');
  var folder = DriveApp.getFolderById(extractDriveId(folderUrl));
  var user = currentUser();
  var known = {};
  dbList('DOCS').forEach(function (d) {
    if (d.fileId) known[d.fileId] = true;
    var m = String(d.url || '').match(/\/d\/([A-Za-z0-9_-]+)/);
    if (m) known[m[1]] = true;
  });
  var files = [];
  var collect = function (fld) {
    var fi = fld.getFiles();
    while (fi.hasNext()) files.push(fi.next());
  };
  collect(folder);
  var sub = folder.getFolders();
  while (sub.hasNext()) collect(sub.next());
  var rows = [];
  var skipped = 0;
  files.forEach(function (f) {
    if (known[f.getId()]) { skipped++; return; }
    rows.push({ title: f.getName().replace(/\.[A-Za-z0-9]{1,5}$/, ''), category: defaults.category,
      subject: defaults.subject || '', grade: defaults.grade || '', term: '', year: defaults.year || '',
      url: f.getUrl(), fileId: '', owner: user.email, // ไม่เก็บ fileId: ระบบจะไม่แก้การแชร์ไฟล์เดิม visibility: cleanVisibility_(defaults.visibility),
      createdAt: new Date() });
  });
  dbInsertMany('DOCS', rows);
  return { added: rows.length, skipped: skipped };
}

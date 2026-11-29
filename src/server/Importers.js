/**
 * นำเข้าข้อมูลเดิมจาก Google Drive (เรียกจากเมนูใน Google Sheet)
 * ไม่ย้าย/ไม่แก้ไฟล์เดิม เก็บเป็นลิงก์เท่านั้น
 */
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

/**
 * กรอกผลสัมฤทธิ์ผ่านหน้าเว็บ: 1 แถว = 1 ห้อง ของ 1 วิชา ใน 1 ภาคเรียน
 * ครูแก้/ลบได้เฉพาะแถวที่ตนกรอก แอดมินแก้ได้ทุกแถว
 */
function gradeKey_(r) {
  return [Number(r.year), Number(r.term), String(r.subjectCode).trim().toUpperCase(), r.grade, Number(r.room)].join('|');
}

function isWholeNumber_(v) {
  return /^\d+$/.test(String(v).trim());
}

/** ตรวจและแปลงจำนวนนักเรียนแต่ละเกรด (ว่าง = 0) */
function cleanCounts_(src, label) {
  var out = {};
  CONFIG.GRADE_KEYS.forEach(function (k) {
    var v = src[k];
    if (v === '' || v === null || v === undefined) { out[k] = 0; return; }
    if (!isWholeNumber_(v)) throw new Error(label + 'จำนวนนักเรียนต้องเป็นเลขจำนวนเต็มตั้งแต่ 0');
    out[k] = Number(v);
  });
  return out;
}

function cleanRoom_(v) {
  if (!isWholeNumber_(v) || Number(v) < 1) throw new Error('เลขห้อง "' + v + '" ไม่ถูกต้อง กรุณากรอกเป็นตัวเลข เช่น 10');
  return Number(v);
}

function cleanHeader_(p) {
  var year = Number(p.year);
  if (!(year >= 2500 && year <= 2700)) throw new Error('กรุณากรอกปีการศึกษา (พ.ศ.)');
  var term = Number(p.term);
  if (term !== 1 && term !== 2) throw new Error('กรุณาเลือกภาคเรียน 1 หรือ 2');
  var code = String(p.subjectCode || '').trim().toUpperCase();
  if (!code) throw new Error('กรุณากรอกรหัสวิชา');
  var name = String(p.subjectName || '').trim();
  if (!name) throw new Error('กรุณากรอกชื่อวิชา');
  if (CONFIG.GRADE_LEVELS.indexOf(p.grade) < 0) throw new Error('กรุณาเลือกชั้น ม.1–ม.6');
  return { year: year, term: term, subjectCode: code, subjectName: name, grade: p.grade };
}

function duplicateError_(r, existing) {
  var names = userNames_();
  return new Error('ห้อง ' + r.grade + '/' + r.room + ' วิชา ' + r.subjectCode + ' มีข้อมูลแล้ว (กรอกโดย ' +
    (names[normEmail_(existing.enteredBy)] || existing.enteredBy) + ') กรุณาแก้ไขรายการเดิมแทน');
}

function apiSaveGradeEntry(user, p) {
  var head = cleanHeader_(p);
  var rooms = p.rooms || [];
  if (!rooms.length) throw new Error('กรุณาเพิ่มอย่างน้อย 1 ห้อง');
  var seen = {};
  var rows = rooms.map(function (r) {
    var room = cleanRoom_(r.room);
    if (seen[room]) throw new Error('ห้อง ' + room + ' ซ้ำในแบบฟอร์ม');
    seen[room] = true;
    var counts = cleanCounts_(r, 'ห้อง ' + room + ': ');
    if (!sumKeys_(counts, CONFIG.GRADE_KEYS)) throw new Error('ห้อง ' + room + ': ยังไม่ได้กรอกจำนวนนักเรียน');
    return Object.assign({}, head, { room: room }, counts,
      { enteredBy: user.email, createdAt: new Date(), updatedAt: '' });
  });
  return withLock(function () {
    var existing = {};
    dbListFresh('GRADES').forEach(function (r) { existing[gradeKey_(r)] = r; });
    rows.forEach(function (r) {
      var hit = existing[gradeKey_(r)];
      if (hit) throw duplicateError_(r, hit);
    });
    dbInsertMany('GRADES', rows);
    logAction(user, 'create', 'GRADES', head.subjectCode + ' ' + head.grade);
    return { added: rows.length };
  });
}

function findGradeRow_(id) {
  var r = dbListFresh('GRADES').filter(function (x) { return String(x.id) === String(id); })[0];
  if (!r) throw new Error('ไม่พบรายการ');
  return r;
}

function apiUpdateGradeEntry(user, p) {
  return withLock(function () {
    var cur = findGradeRow_(p.id);
    if (!canEdit(user, cur, 'enteredBy')) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
    var merged = Object.assign({}, cur, p);
    var head = cleanHeader_(merged);
    var counts = cleanCounts_(merged, '');
    if (!sumKeys_(counts, CONFIG.GRADE_KEYS)) throw new Error('ยังไม่ได้กรอกจำนวนนักเรียน');
    var next = Object.assign(head, { room: cleanRoom_(merged.room) }, counts, { updatedAt: new Date() });
    var clash = dbListFresh('GRADES').filter(function (x) {
      return String(x.id) !== String(cur.id) && gradeKey_(x) === gradeKey_(next);
    })[0];
    if (clash) throw duplicateError_(next, clash);
    var r = dbUpdate('GRADES', cur.id, next);
    logAction(user, 'update', 'GRADES', cur.id);
    return r;
  });
}

function apiDeleteGradeEntry(user, p) {
  var cur = findGradeRow_(p.id);
  if (!canEdit(user, cur, 'enteredBy')) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  dbDelete('GRADES', cur.id);
  logAction(user, 'delete', 'GRADES', cur.id);
}

function apiListGradeEntries(user, p) {
  p = p || {};
  var rows = dbList('GRADES');
  var f = defaultGradeFilter_(rows, { year: p.year, term: p.term });
  var names = userNames_();
  var items = filterGradeRows(rows, { year: f.year, term: f.term }).map(function (r) {
    return Object.assign({}, r, {
      total: sumKeys_(r, CONFIG.GRADE_KEYS),
      enteredByName: names[normEmail_(r.enteredBy)] || r.enteredBy,
      canEdit: canEdit(user, r, 'enteredBy'),
      createdAt: r.createdAt ? toIsoDate(r.createdAt) : '',
      updatedAt: r.updatedAt ? toIsoDate(r.updatedAt) : '',
    });
  }).sort(function (a, b) {
    return String(a.subjectCode).localeCompare(String(b.subjectCode)) ||
      String(a.grade).localeCompare(String(b.grade)) || Number(a.room) - Number(b.room);
  });
  return { years: gradeOptions(rows).years, year: f.year, term: f.term, items: items };
}

function apiGradeSubjects() {
  return subjectList_(dbList('GRADES'));
}

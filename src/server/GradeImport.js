/**
 * อ่านไฟล์ผลสัมฤทธิ์รูปแบบเดิมของกลุ่มสาระ
 * - ชื่อไฟล์: "... 1/2569 (ม.ต้น)"
 * - ชื่อแผ่นงาน: "พื้นฐาน ม.3", "เพิ่มเติม ม.5", "คณิตศาสตร์ประยุกต์ ม.3"
 * - ตาราง: หัว 2 แถว, ข้อมูลเริ่มแถว 3 จนถึงแถว "รวม"
 *   คอลัมน์ A ห้อง, B จำนวนนักเรียน, C..L = 4..มส, M = มส(ไม่มีตัว) รวมเข้า มส
 */
function parseGradeFileName(name) {
  var m = String(name || '').match(/(\d)\s*\/\s*(\d{4})\s*\((ม\.ต้น|ม\.ปลาย)\)/);
  return m ? { term: Number(m[1]), year: Number(m[2]), level: m[3] } : null;
}

function parseGradeSheetName(name) {
  var m = String(name || '').trim().match(/^(.+?)\s*(ม\.[1-6])\s*$/);
  return m ? { subjectType: m[1].trim(), grade: m[2] } : null;
}

function num_(v) {
  var n = Number(v);
  return v === '' || v === null || v === undefined || isNaN(n) ? 0 : n;
}

/** คืน {rows, skipped}: ข้ามแถวที่คอลัมน์ห้องไม่ใช่เลขจำนวนเต็มบวก และหยุดที่แถวที่ขึ้นต้นด้วย "รวม" */
function parseGradeTableDetailed(values) {
  var rows = [];
  var skipped = 0;
  for (var r = 2; r < values.length; r++) {
    var line = values[r] || [];
    var a = String(line[0] === undefined ? '' : line[0]).trim();
    if (/^รวม/.test(a)) break;
    if (a === '') continue;
    if (!/^\d+$/.test(a) || Number(a) < 1) { skipped++; continue; }
    var row = { room: Number(a), total: num_(line[1]) };
    CONFIG.GRADE_KEYS.forEach(function (k, i) { row[k] = num_(line[2 + i]); });
    row.gMS += num_(line[12]);
    rows.push(row);
  }
  return { rows: rows, skipped: skipped };
}

function parseGradeTable(values) {
  return parseGradeTableDetailed(values).rows;
}

function buildEntryTemplate(rows, from, to) {
  return rows
    .filter(function (r) { return Number(r.year) === Number(from.year) && Number(r.term) === Number(from.term); })
    .map(function (r) {
      var t = { year: to.year, term: to.term, level: r.level, grade: r.grade, subjectType: r.subjectType,
        room: r.room, total: r.total };
      CONFIG.GRADE_KEYS.forEach(function (k) { t[k] = ''; });
      return t;
    });
}

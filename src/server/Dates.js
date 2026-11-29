/**
 * วันที่แบบไทย: ปี พ.ศ. ปีการศึกษา ปีงบประมาณ
 * คำนวณด้วยเวลาไทย (UTC+7) โดยตรง จึงได้ผลเหมือนกันทั้งใน Apps Script และ Node
 */
var THAI_MONTHS_ABBR = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
var BKK_OFFSET_MS = 7 * 60 * 60 * 1000;

function bkkParts_(d) {
  var t = new Date(new Date(d).getTime() + BKK_OFFSET_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}

function bkkDate_(y, m, d) {
  return new Date(Date.UTC(y, m, d) - BKK_OFFSET_MS);
}

function toBuddhistYear(d) {
  return bkkParts_(d).y + 543;
}

/** ปีการศึกษา: พ.ค.–ธ.ค. = ปี พ.ศ. เดียวกัน, ม.ค.–เม.ย. = ปีก่อนหน้า */
function academicYearOf(d) {
  var p = bkkParts_(d);
  return p.y + 543 - (p.m < 4 ? 1 : 0);
}

/** ปีงบประมาณ: ต.ค.–ธ.ค. นับเป็นปีถัดไป */
function fiscalYearOf(d) {
  var p = bkkParts_(d);
  return p.y + 543 + (p.m >= 9 ? 1 : 0);
}

function formatThaiShort(d) {
  var p = bkkParts_(d);
  return p.d + ' ' + THAI_MONTHS_ABBR[p.m] + ' ' + String(p.y + 543).slice(-2);
}

/** อ่าน "13 ธ.ค. 68", "8 ม.ค.69", "31 มี.ค. 2569" → Date (เที่ยงคืนเวลาไทย) หรือ null */
function parseThaiShort(text) {
  var s = String(text || '').replace(/\s+/g, ' ').trim();
  for (var i = 0; i < THAI_MONTHS_ABBR.length; i++) {
    var abbr = THAI_MONTHS_ABBR[i].replace(/\./g, '\\.');
    var m = s.match(new RegExp('^(\\d{1,2})\\s*' + abbr + '\\s*(\\d{2}|\\d{4})$'));
    if (m) {
      var be = Number(m[2]);
      if (be < 100) be += 2500;
      return bkkDate_(be - 543, i, Number(m[1]));
    }
  }
  return null;
}

/** "YYYY-MM-DD" ตามเวลาไทย */
function toIsoDate(d) {
  var p = bkkParts_(d);
  return p.y + '-' + String(p.m + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
}

/** อ่านค่าวันที่จากฟอร์ม ("YYYY-MM-DD") หรือ Date จากชีต */
function parseIsoDate(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v;
  var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? bkkDate_(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

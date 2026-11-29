/**
 * สถิติการเข้าชม/เปิดไฟล์ รวมเป็นรายวัน (1 แถว ต่อ วัน × ประเภท × id)
 * ห้ามทำให้หน้าเว็บพัง: ทุกข้อผิดพลาดถูกกลืน
 */
function sameDay_(cell, iso) {
  return Object.prototype.toString.call(cell) === '[object Date]' ? toIsoDate(cell) === iso : String(cell) === iso;
}

var STATS_SCAN_ROWS = 300;

function recordHit(type, refId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(500)) return; // ระบบไม่ว่าง: ข้ามการนับครั้งนี้ ไม่ให้หน้าเว็บต้องรอ
  try {
    var today = toIsoDate(new Date());
    var sheet = dbSheet_('STATS');
    var width = Math.max(sheet.getLastColumn(), 1);
    var header = sheet.getRange(1, 1, 1, width).getValues()[0].map(function (x) { return String(x).trim(); });
    var cDate = header.indexOf('วันที่'), cType = header.indexOf('ประเภท'), cId = header.indexOf('id'), cCount = header.indexOf('จำนวนครั้ง');
    var last = sheet.getLastRow();
    var first = Math.max(2, last - STATS_SCAN_ROWS + 1);
    var values = last >= 2 ? sheet.getRange(first, 1, last - first + 1, width).getValues() : [];
    for (var i = values.length - 1; i >= 0; i--) {
      var line = values[i];
      if (!sameDay_(line[cDate], today)) break; // แถวเรียงตามวัน: เลยวันนี้แล้ว
      if (line[cType] === type && String(line[cId]) === String(refId)) {
        sheet.getRange(first + i, cCount + 1).setValue((Number(line[cCount]) || 0) + 1);
        dbInvalidate('STATS');
        return;
      }
    }
    sheet.appendRow(objectToRow({ date: today, type: type, refId: refId, count: 1 }, header, CONFIG.TABLES.STATS.fields));
    dbInvalidate('STATS');
  } catch (e) {
    console.warn('recordHit: ' + e.message);
  } finally {
    lock.releaseLock();
  }
}

function openCounts() {
  var out = {};
  dbList('STATS').forEach(function (r) {
    if (r.type !== 'file') return;
    out[r.refId] = (out[r.refId] || 0) + (Number(r.count) || 0);
  });
  return out;
}

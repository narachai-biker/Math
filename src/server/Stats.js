/**
 * สถิติการเข้าชม/เปิดไฟล์ รวมเป็นรายวัน (1 แถว ต่อ วัน × ประเภท × id)
 * ห้ามทำให้หน้าเว็บพัง: ทุกข้อผิดพลาดถูกกลืน
 */
function sameDay_(cell, iso) {
  return Object.prototype.toString.call(cell) === '[object Date]' ? toIsoDate(cell) === iso : String(cell) === iso;
}

function recordHit(type, refId) {
  try {
    var today = toIsoDate(new Date());
    withLock(function () {
      var sheet = dbSheet_('STATS');
      var values = sheet.getDataRange().getValues();
      var h = values[0].map(function (x) { return String(x).trim(); });
      var cDate = h.indexOf('วันที่'), cType = h.indexOf('ประเภท'), cId = h.indexOf('id'), cCount = h.indexOf('จำนวนครั้ง');
      for (var r = values.length - 1; r >= 1; r--) {
        var line = values[r];
        if (sameDay_(line[cDate], today) && line[cType] === type && String(line[cId]) === String(refId)) {
          sheet.getRange(r + 1, cCount + 1).setValue((Number(line[cCount]) || 0) + 1);
          dbInvalidate('STATS');
          return;
        }
        if (!sameDay_(line[cDate], today)) break; // แถวเรียงตามวัน: เลยวันนี้แล้ว
      }
      var row = objectToRow({ date: today, type: type, refId: refId, count: 1 }, values[0], CONFIG.TABLES.STATS.fields);
      sheet.appendRow(row);
      dbInvalidate('STATS');
    });
  } catch (e) {
    console.warn('recordHit: ' + e.message);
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

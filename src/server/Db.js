/**
 * ชั้นข้อมูล: อ่าน/เขียนแท็บใน Google Sheet เป็นอ็อบเจ็กต์ตามหัวคอลัมน์ภาษาไทย
 * - จับคู่คอลัมน์ด้วย "ข้อความหัวคอลัมน์" (ผู้ดูแลสลับลำดับคอลัมน์ได้)
 * - อ่านแล้วแคช 5 นาที ล้างแคชทุกครั้งที่เขียน
 * - ทุกการเขียนอยู่ภายใต้ LockService
 */
var CACHE_SECONDS = 300;
var CACHE_MAX_CHARS = 90000; // CacheService เก็บได้ราว 100KB ต่อคีย์

function isBlank_(v) {
  return v === '' || v === null || v === undefined;
}

function rowsToObjects(values, fields) {
  if (!values || !values.length) return [];
  var header = values[0].map(function (h) { return String(h).trim(); });
  var map = []; // [colIndex, key]
  fields.forEach(function (f) {
    var idx = header.indexOf(f[1]);
    if (idx >= 0) map.push([idx, f[0]]);
  });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var line = values[r];
    if (line.every(isBlank_)) continue;
    var obj = {};
    map.forEach(function (m) { obj[m[1]] = line[m[0]] === undefined ? '' : line[m[0]]; });
    out.push(obj);
  }
  return out;
}

/** ข้อความที่ขึ้นต้นด้วย = + - @ จะกลายเป็นสูตรใน Sheets: ใส่ ' นำหน้าให้เป็นข้อความ */
function sheetSafe_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function objectToRow(obj, headerRow, fields) {
  var byHeader = {};
  fields.forEach(function (f) { byHeader[f[1]] = f[0]; });
  return headerRow.map(function (h) {
    var key = byHeader[String(h).trim()];
    if (!key) return '';
    var v = obj[key];
    return v === undefined || v === null ? '' : sheetSafe_(v);
  });
}

function newId() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

var LOCK_DEPTH_ = 0;

/** ล็อกแบบซ้อนได้: ล็อกจริงเฉพาะชั้นนอกสุด */
function withLock(fn) {
  if (LOCK_DEPTH_ > 0) {
    LOCK_DEPTH_++;
    try { return fn(); } finally { LOCK_DEPTH_--; }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  LOCK_DEPTH_ = 1;
  try {
    return fn();
  } finally {
    LOCK_DEPTH_ = 0;
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } // เขียนลงชีตจริงก่อนปล่อยล็อก
  }
}

function table_(tableKey) {
  var t = CONFIG.TABLES[tableKey];
  if (!t) throw new Error('ไม่รู้จักตาราง ' + tableKey);
  return t;
}

function dbSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function dbSheet_(tableKey) {
  var t = table_(tableKey);
  var sheet = dbSpreadsheet(tableKey).getSheetByName(t.sheet);
  if (!sheet) throw new Error('ไม่พบแท็บ "' + t.sheet + '" กรุณาเรียกเมนู "ตั้งค่าครั้งแรก"');
  return sheet;
}

function cacheKey_(tableKey) {
  return 't:' + tableKey;
}

function cacheEncode_(rows) {
  return JSON.stringify(rows, function (k, v) {
    var orig = this[k];
    if (Object.prototype.toString.call(orig) === '[object Date]') return { __d: orig.getTime() };
    return v;
  });
}

function cacheDecode_(text) {
  return JSON.parse(text, function (k, v) {
    return v && typeof v === 'object' && typeof v.__d === 'number' ? new Date(v.__d) : v;
  });
}

function dbInvalidate(tableKey) {
  CacheService.getScriptCache().remove(cacheKey_(tableKey));
}

/** อ่านจากชีตโดยตรง (ไม่ใช้แคช) ใช้ภายในล็อกเมื่อต้องการข้อมูลล่าสุดแน่นอน */
function dbListFresh(tableKey) {
  return rowsToObjects(dbSheet_(tableKey).getDataRange().getValues(), table_(tableKey).fields);
}

function dbList(tableKey) {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(cacheKey_(tableKey));
  if (hit) return cacheDecode_(hit);
  var rows = rowsToObjects(dbSheet_(tableKey).getDataRange().getValues(), table_(tableKey).fields);
  var text = cacheEncode_(rows);
  if (text.length < CACHE_MAX_CHARS) {
    try { cache.put(cacheKey_(tableKey), text, CACHE_SECONDS); } catch (e) { /* แคชเต็ม: ข้ามได้ */ }
  }
  return rows;
}

function header_(sheet) {
  var width = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, width).getValues()[0];
}

function hasIdField_(tableKey) {
  return table_(tableKey).fields.some(function (f) { return f[0] === 'id'; });
}

function dbInsert(tableKey, obj) {
  return dbInsertMany_(tableKey, [obj])[0];
}

function dbInsertMany(tableKey, objs) {
  return dbInsertMany_(tableKey, objs).length;
}

function dbInsertMany_(tableKey, objs) {
  if (!objs.length) return [];
  return withLock(function () {
    var sheet = dbSheet_(tableKey);
    var header = header_(sheet);
    var withId = hasIdField_(tableKey);
    var saved = objs.map(function (o) {
      var copy = Object.assign({}, o);
      if (withId && isBlank_(copy.id)) copy.id = newId();
      return copy;
    });
    var rows = saved.map(function (o) { return objectToRow(o, header, table_(tableKey).fields); });
    var start = sheet.getLastRow() + 1;
    sheet.getRange(start, 1, rows.length, header.length).setValues(rows);
    dbInvalidate(tableKey);
    return saved;
  });
}

function findRowIndex_(sheet, header, id) {
  var col = header.map(function (h) { return String(h).trim(); }).indexOf('id');
  if (col < 0) throw new Error('ตารางนี้ไม่มีคอลัมน์ id');
  var values = sheet.getDataRange().getValues();
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][col]) === String(id)) return { row: r + 1, values: values[r] };
  }
  return null;
}

function dbUpdate(tableKey, id, patch) {
  return withLock(function () {
    var sheet = dbSheet_(tableKey);
    var header = header_(sheet);
    var found = findRowIndex_(sheet, header, id);
    if (!found) throw new Error('ไม่พบรายการ');
    var current = rowsToObjects([header, found.values], table_(tableKey).fields)[0] || {};
    var next = Object.assign(current, patch, { id: current.id });
    sheet.getRange(found.row, 1, 1, header.length).setValues([objectToRow(next, header, table_(tableKey).fields)]);
    dbInvalidate(tableKey);
    return next;
  });
}

function dbDelete(tableKey, id) {
  withLock(function () {
    var sheet = dbSheet_(tableKey);
    var found = findRowIndex_(sheet, header_(sheet), id);
    if (!found) throw new Error('ไม่พบรายการ');
    sheet.deleteRow(found.row);
    dbInvalidate(tableKey);
  });
}

/** ลบทุกแถวที่ predicate(obj) เป็นจริง คืนจำนวนที่ลบ (อ่านครั้งเดียว เขียนกลับครั้งเดียว) */
function dbDeleteWhere(tableKey, predicate) {
  return withLock(function () {
    var sheet = dbSheet_(tableKey);
    var values = sheet.getDataRange().getValues();
    if (values.length < 2) return 0;
    var fields = table_(tableKey).fields;
    var keep = [];
    var removed = 0;
    for (var r = 1; r < values.length; r++) {
      if (values[r].every(isBlank_)) continue;
      var obj = rowsToObjects([values[0], values[r]], fields)[0];
      if (obj && predicate(obj)) removed++;
      else keep.push(values[r].map(sheetSafe_));
    }
    if (!removed) return 0;
    var width = values[0].length;
    sheet.getRange(2, 1, values.length - 1, width).clearContent();
    if (keep.length) sheet.getRange(2, 1, keep.length, width).setValues(keep);
    dbInvalidate(tableKey);
    return removed;
  });
}

function getSetting(key) {
  var row = dbList('SETTINGS').filter(function (s) { return s.key === key; })[0];
  return row ? String(row.value) : '';
}

function setSetting(key, value) {
  withLock(function () {
    var sheet = dbSheet_('SETTINGS');
    var values = sheet.getDataRange().getValues();
    for (var r = 1; r < values.length; r++) {
      if (values[r][0] === key) {
        sheet.getRange(r + 1, 2).setValue(value);
        dbInvalidate('SETTINGS');
        return;
      }
    }
    sheet.appendRow([key, value]);
    dbInvalidate('SETTINGS');
  });
}

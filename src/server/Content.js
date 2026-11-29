/**
 * ตัวช่วยร่วมของส่วนเนื้อหา (ข่าว ปฏิทิน แกลเลอรี ผลงาน รางวัล)
 */
function findRow_(tableKey, id, notFound) {
  var r = dbListFresh(tableKey).filter(function (x) { return String(x.id) === String(id); })[0];
  if (!r) throw new Error(notFound || 'ไม่พบรายการ');
  return r;
}

function requireEdit_(user, row, ownerField) {
  if (!canEdit(user, row, ownerField)) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
}

function requireText_(v, message) {
  var s = String(v === undefined || v === null ? '' : v).trim();
  if (!s) throw new Error(message);
  return s;
}

function requireIn_(v, list, message) {
  if (list.indexOf(v) < 0) throw new Error(message);
  return v;
}

function validateImage_(u) {
  validateUpload(u);
  if (!/^image\//.test(String(u.mimeType || ''))) throw new Error('กรุณาเลือกไฟล์รูปภาพ');
}

function thumbUrl_(fileId, size) {
  return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w' + (size || 400);
}

function isoOrBlank_(v) {
  var d = v ? parseIsoDate(v) : null;
  return d ? toIsoDate(d) : '';
}

/** ซ่อนอีเมลจากบุคคลทั่วไป */
function emailFor_(user, email) {
  return user.isTeacher ? normEmail_(email) : '';
}

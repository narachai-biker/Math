/**
 * Google Drive: อัปโหลดไฟล์ สร้างโฟลเดอร์ และตั้งค่าการแชร์
 * ไฟล์ใหม่ทุกไฟล์อยู่ใต้โฟลเดอร์ราก (ROOT_FOLDER_ID) ในไดรฟ์ของบัญชีผู้ดูแล
 */
function extractDriveId(urlOrId) {
  var s = String(urlOrId || '').trim();
  var m = s.match(/\/(?:folders|d)\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{10,}$/.test(s)) return s;
  throw new Error('ลิงก์ Google Drive ไม่ถูกต้อง');
}

function uploadBytes_(u) {
  var s = String(u && u.base64 || '');
  var pad = s.slice(-2) === '==' ? 2 : s.slice(-1) === '=' ? 1 : 0;
  return Math.floor(s.length * 3 / 4) - pad;
}

function validateUpload(u) {
  var bytes = uploadBytes_(u);
  if (!u || bytes <= 0) throw new Error('ไม่พบไฟล์');
  if (bytes > CONFIG.MAX_UPLOAD_BYTES) throw new Error('ไฟล์ใหญ่เกิน 20 MB');
}

function rootFolder_() {
  var id = getSetting('ROOT_FOLDER_ID');
  if (!id) throw new Error('ยังไม่ได้ตั้งค่าโฟลเดอร์หลัก (ROOT_FOLDER_ID) กรุณาเรียก "ตั้งค่าครั้งแรก"');
  return DriveApp.getFolderById(id);
}

function childFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function ensureFolderPath(names) {
  return names.reduce(function (folder, name) { return childFolder_(folder, String(name)); }, rootFolder_());
}

function fileExt_(u) {
  var m = String(u.name || '').match(/\.([A-Za-z0-9]{1,5})$/);
  if (m) return m[1].toLowerCase();
  if (/pdf/.test(u.mimeType)) return 'pdf';
  if (/png/.test(u.mimeType)) return 'png';
  return 'jpg';
}

function saveUploadToFolder_(u, folder, fileName) {
  validateUpload(u);
  var blob = Utilities.newBlob(Utilities.base64Decode(u.base64), u.mimeType || 'application/octet-stream',
    fileName || u.name || 'ไฟล์');
  var file = folder.createFile(blob);
  return { fileId: file.getId(), url: file.getUrl() };
}

function saveUpload(u, path, fileName) {
  validateUpload(u);
  return saveUploadToFolder_(u, ensureFolderPath(path), fileName);
}

function applySharing(fileOrFolderId, visibility) {
  var item;
  try {
    item = DriveApp.getFileById(fileOrFolderId);
  } catch (e) {
    item = DriveApp.getFolderById(fileOrFolderId);
  }
  if (visibility === CONFIG.VIS.PUBLIC) {
    try {
      item.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return;
    } catch (e) {
      // โดเมนไม่อนุญาตแชร์สาธารณะ: แชร์ภายในโรงเรียนแทน
      console.warn('แชร์สาธารณะไม่ได้ ใช้การแชร์ภายในโดเมนแทน: ' + e.message);
    }
  }
  item.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
}

/** โฟลเดอร์ที่ระบบสร้าง: แชร์ให้คนในโรงเรียนที่มีลิงก์เปิดดูได้ (ไม่งั้นปุ่ม "📁 เปิด" จะขอสิทธิ์) */
function shareFolderStaff_(folder) {
  try { folder.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.warn('shareFolderStaff_: ' + e.message); }
  return folder;
}

function trashQuietly_(fileId) {
  if (!fileId) return;
  try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { /* ไม่มีสิทธิ์หรือถูกลบแล้ว */ }
}

/**
 * การประชุมกลุ่มสาระ (เฉพาะครู): หัวหน้าสร้าง+แนบวาระ, เลขาแนบรายงาน, แอดมินทำได้ทุกอย่าง
 */
function requireHead_(user) {
  if (!isHead(user)) throw new Error('ไม่มีสิทธิ์: สำหรับหัวหน้ากลุ่มสาระหรือแอดมิน');
}

function meetingDateTag_(date) {
  var p = bkkParts_(date);
  return p.d + '-' + (p.m + 1) + '-' + String(p.y + 543).slice(-2);
}

function meetingBaseName_(m) {
  return 'ครั้งที่' + m.no + '-' + m.beYear + '(' + meetingDateTag_(parseIsoDate(m.date)) + ')';
}

function nextMeetingNo_(be) {
  return dbListFresh('MEETINGS').filter(function (m) { return Number(m.beYear) === Number(be); })
    .reduce(function (mx, m) { return Math.max(mx, Number(m.no) || 0); }, 0) + 1;
}

function meetingStatus_(m) {
  if (m.minutesPdfUrl || m.minutesDocUrl) return 'ครบ';
  return isoOrBlank_(m.date) > toIsoDate(new Date()) ? 'รอประชุม' : 'รอรายงาน';
}

function meetingView_(user, m) {
  return Object.assign({}, m, {
    date: isoOrBlank_(m.date), beYear: Number(m.beYear), no: Number(m.no), status: meetingStatus_(m),
    folderUrl: m.folderId ? 'https://drive.google.com/drive/folders/' + m.folderId : '',
    canEdit: isHead(user), canMinutes: isSecretary(user), createdAt: m.createdAt ? toIsoDate(m.createdAt) : '',
  });
}

function meetingFolder_(m) {
  if (m.folderId) { try { return DriveApp.getFolderById(m.folderId); } catch (e) { /* ใช้โฟลเดอร์ใหม่ */ } }
  var f = ensureFolderPath(['ประชุม', String(m.beYear), 'ครั้งที่ ' + m.no + ' (' + formatThaiShort(parseIsoDate(m.date)) + ')']);
  shareFolderStaff_(f);
  dbUpdate('MEETINGS', m.id, { folderId: f.getId() });
  m.folderId = f.getId();
  return f;
}

/** แนบไฟล์ (อัปโหลด → โฟลเดอร์การประชุม, แชร์ภายในโรงเรียน) หรือลิงก์ https */
function meetingAttach_(m, src, fileName) {
  if (src && src.upload) {
    var saved = saveUploadToFolder_(src.upload, meetingFolder_(m), fileName + '.' + fileExt_(src.upload));
    applySharing(saved.fileId, CONFIG.VIS.STAFF);
    return saved;
  }
  var url = cleanUrl_(src && src.url);
  if (!url) throw new Error('กรุณาแนบไฟล์หรือวางลิงก์');
  return { url: url, fileId: '' };
}

function apiListMeetings(user, p) {
  var rows = dbList('MEETINGS').map(function (m) { return meetingView_(user, m); });
  var years = uniq_(rows.map(function (m) { return m.beYear; })).sort(function (a, b) { return b - a; });
  var year = p && isActiveFilter_(p.year) ? Number(p.year) : years[0];
  return {
    years: years, year: year || '', canCreate: isHead(user),
    items: rows.filter(function (m) { return !year || m.beYear === year; })
      .sort(function (a, b) { return b.no - a.no; }),
  };
}

function apiSaveMeeting(user, p) {
  requireHead_(user);
  var cur = p.id ? findRow_('MEETINGS', p.id) : null;
  var date = parseIsoDate(p.date);
  if (!date) throw new Error('กรุณาระบุวันที่ประชุม');
  var be = toBuddhistYear(date);
  var row = { date: date, beYear: be, time: String(p.time || '').trim(), place: String(p.place || '').trim() };
  var r = withLock(function () {
    row.no = Number(p.no) || (cur && Number(cur.beYear) === be ? Number(cur.no) : nextMeetingNo_(be));
    var clash = dbListFresh('MEETINGS').some(function (x) {
      return Number(x.beYear) === be && Number(x.no) === row.no && (!cur || String(x.id) !== String(cur.id));
    });
    if (clash) throw new Error('การประชุมครั้งที่ ' + row.no + '/' + be + ' มีอยู่แล้ว');
    return cur ? dbUpdate('MEETINGS', cur.id, row) : dbInsert('MEETINGS', Object.assign(row, { createdBy: user.email, createdAt: new Date() }));
  });
  if (p.agenda && (p.agenda.upload || p.agenda.url)) {
    var a = meetingAttach_(r, p.agenda, 'วาระการประชุมหมวด' + meetingBaseName_(r));
    trashQuietly_(cur && a.fileId !== cur.agendaFileId ? cur.agendaFileId : '');
    r = dbUpdate('MEETINGS', r.id, { agendaUrl: a.url, agendaFileId: a.fileId });
  }
  logAction(user, cur ? 'update' : 'create', 'MEETINGS', r.id);
  return meetingView_(user, r);
}

function apiAttachMinutes(user, p) {
  if (!isSecretary(user)) throw new Error('ไม่มีสิทธิ์: สำหรับเลขากลุ่มสาระหรือแอดมิน');
  var m = findRow_('MEETINGS', p.id);
  var kind = p.kind === 'doc' ? 'Doc' : 'Pdf';
  if (kind === 'Pdf' && p.upload && !/pdf/i.test(String(p.upload.mimeType)) && !/\.pdf$/i.test(String(p.upload.name))) {
    throw new Error('กรุณาแนบไฟล์ PDF (ไฟล์ Word ให้เลือกชนิด "Word")');
  }
  var a = meetingAttach_(m, p, 'รายงานการประชุมหมวด' + meetingBaseName_(m));
  var patch = {};
  patch['minutes' + kind + 'Url'] = a.url;
  patch['minutes' + kind + 'FileId'] = a.fileId;
  trashQuietly_(m['minutes' + kind + 'FileId']);
  var r = dbUpdate('MEETINGS', m.id, patch);
  logAction(user, 'update', 'MEETINGS', m.id);
  return meetingView_(user, r);
}

function apiAddMeetingFile(user, p) {
  if (!isHead(user) && !isSecretary(user)) throw new Error('ไม่มีสิทธิ์: สำหรับหัวหน้า เลขา หรือแอดมิน');
  var m = findRow_('MEETINGS', p.id);
  var saved = saveUploadToFolder_(p.upload, meetingFolder_(m));
  applySharing(saved.fileId, CONFIG.VIS.STAFF);
  return { folderUrl: 'https://drive.google.com/drive/folders/' + m.folderId };
}

function apiDeleteMeeting(user, p) {
  requireHead_(user);
  var m = findRow_('MEETINGS', p.id);
  dbDelete('MEETINGS', m.id);
  logAction(user, 'delete', 'MEETINGS', m.id);
}

/** "รายงานการประชุมหมวดครั้งที่2-2569(4-2-69) .pdf" → {no, be, date} */
function parseMeetingFileName(name) {
  var m = String(name || '').match(/ครั้งที่\s*(\d+)\s*-\s*(\d{4})\s*\(\s*(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{2,4})\s*\)/);
  if (!m) return null;
  var yy = Number(m[5]);
  var be = yy < 100 ? 2500 + yy : yy;
  return { no: Number(m[1]), be: Number(m[2]), date: bkkDate_(be - 543, Number(m[4]) - 1, Number(m[3])) };
}

function importMeetingFolder(folderUrl) {
  var folder = DriveApp.getFolderById(extractDriveId(folderUrl));
  var user = currentUser();
  var existing = {};
  dbList('MEETINGS').forEach(function (m) { existing[m.beYear + '|' + m.no] = true; });
  var groups = {};
  var skipped = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    var p = parseMeetingFileName(f.getName());
    if (!p) { skipped.push(f.getName()); continue; }
    var key = p.be + '|' + p.no;
    if (existing[key]) continue;
    var g = groups[key] = groups[key] || { beYear: p.be, no: p.no, date: p.date, time: '', place: '', createdBy: user.email, createdAt: new Date() };
    if (/^\s*วาระ/.test(f.getName())) { g.agendaUrl = f.getUrl(); g.agendaFileId = ''; }
    else if (/\.pdf\s*$/i.test(f.getName())) { g.minutesPdfUrl = f.getUrl(); g.minutesPdfFileId = ''; }
    else { g.minutesDocUrl = f.getUrl(); g.minutesDocFileId = ''; }
  }
  var rows = Object.keys(groups).map(function (k) { return groups[k]; });
  dbInsertMany('MEETINGS', rows);
  return { added: rows.length, skipped: skipped };
}

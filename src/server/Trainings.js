/**
 * การอบรมและเกียรติบัตร
 * 1 รายการ = 1 งาน/การอบรม; ครูแต่ละคน "เข้าร่วม" พร้อมแนบเกียรติบัตรของตน
 * โฟลเดอร์: อบรมและเกียรติบัตร/<ลำดับ>. <ชื่องาน> (<วันที่>)/<ชื่อครู>.pdf
 */
var CERT_FOLDER = 'อบรมและเกียรติบัตร';

function parseTrainingFolderName(name) {
  var m = String(name || '').trim().match(/^(\d+(?:\.\d+)?)(?:\s*\.\s*|\s+)(.+?)\s*(?:\(([^)]*)\))?\s*$/);
  if (!m) return null;
  return { seq: Number(m[1]), title: m[2].trim(), date: m[3] ? parseThaiShort(m[3]) : null };
}

function nextTrainingSeq(seqs) {
  var max = seqs.reduce(function (a, b) { return Math.max(a, Number(b) || 0); }, 0);
  return Math.floor(max) + 1;
}

function formatTrainingFolderName(seq, title, date) {
  return seq + '. ' + String(title).trim() + (date ? ' (' + formatThaiShort(date) + ')' : '');
}

function yearOf_(date, yearType) {
  return yearType === 'fiscal' ? fiscalYearOf(date) : academicYearOf(date);
}

function hoursSummary(trainings, people, p) {
  var byId = {};
  trainings.forEach(function (t) { byId[t.id] = t; });
  var acc = {};
  people.forEach(function (pp) {
    var t = byId[pp.trainingId];
    if (!t || !t.startDate) return;
    if (yearOf_(parseIsoDate(t.startDate), p.yearType) !== Number(p.year)) return;
    var e = normEmail_(pp.email);
    acc[e] = acc[e] || { email: e, name: pp.name || e, hours: 0, count: 0 };
    acc[e].hours += Number(t.hours) || 0;
    acc[e].count += 1;
  });
  return Object.keys(acc).map(function (k) { return acc[k]; })
    .sort(function (a, b) { return b.hours - a.hours || b.count - a.count; });
}

function findTraining_(id) {
  var t = dbList('TRAININGS').filter(function (x) { return String(x.id) === String(id); })[0];
  if (!t) throw new Error('ไม่พบรายการ');
  return t;
}

function apiListTrainings(user, p) {
  p = p || {};
  var yearType = p.yearType === 'fiscal' ? 'fiscal' : 'academic';
  var names = userNames_();
  var trainings = dbList('TRAININGS');
  var people = dbList('TRAINING_PEOPLE').map(function (pp) {
    return Object.assign({}, pp, { name: displayName_(user, names, pp.email) });
  });
  var years = uniq_(trainings.filter(function (t) { return t.startDate; })
    .map(function (t) { return yearOf_(parseIsoDate(t.startDate), yearType); })).sort(function (a, b) { return b - a; });
  var tokens = normText_(p.q).split(' ').filter(String);
  var items = trainings.filter(function (t) {
    if (isActiveFilter_(p.year) && (!t.startDate || yearOf_(parseIsoDate(t.startDate), yearType) !== Number(p.year))) return false;
    var hay = normText_([t.title, t.organizer, t.place].join(' '));
    return tokens.every(function (tok) { return hay.indexOf(tok) >= 0; });
  }).sort(function (a, b) { return Number(b.seq) - Number(a.seq); }).map(function (t) {
    return Object.assign({}, t, {
      startDate: t.startDate ? toIsoDate(parseIsoDate(t.startDate)) : '',
      endDate: t.endDate ? toIsoDate(parseIsoDate(t.endDate)) : '',
      createdAt: t.createdAt ? toIsoDate(t.createdAt) : '',
      canEdit: canEdit(user, t, 'createdBy'),
      participants: people.filter(function (pp) { return String(pp.trainingId) === String(t.id); }).map(function (pp) {
        return { email: user.isTeacher ? normEmail_(pp.email) : '', key: staffKey_(pp.email), name: pp.name,
          url: canView(user, pp) && pp.url ? pp.url : null };
      }),
    }, user.isTeacher
      ? { folderUrl: t.folderId ? 'https://drive.google.com/drive/folders/' + t.folderId : '' }
      : { createdBy: '', folderId: '' });
  });
  var out = { items: items, years: years, yearType: yearType };
  if (user.isTeacher) {
    var year = isActiveFilter_(p.year) ? Number(p.year) : years[0];
    out.summary = hoursSummary(trainings, people, { yearType: yearType, year: year });
    out.summaryYear = year || '';
  }
  return out;
}

function fallbackTrainingFolder_(t) {
  return ensureFolderPath([CERT_FOLDER, formatTrainingFolderName(t.seq, t.title, t.startDate ? parseIsoDate(t.startDate) : null)]);
}

/** อัปโหลดเกียรติบัตรลงโฟลเดอร์ของรายการ; ถ้าโฟลเดอร์เดิมเขียนไม่ได้ ใช้โฟลเดอร์ของระบบแทน */
function saveCertificate_(user, t, upload) {
  var name = user.name + '.' + fileExt_(upload);
  if (t.folderId) {
    try {
      return saveUploadToFolder_(upload, DriveApp.getFolderById(t.folderId), name);
    } catch (e) {
      console.warn('โฟลเดอร์เดิมเขียนไม่ได้ ใช้โฟลเดอร์ของระบบแทน: ' + e.message);
    }
  }
  return saveUploadToFolder_(upload, fallbackTrainingFolder_(t), name);
}

function samePerson_(t, email) {
  return function (pp) { return String(pp.trainingId) === String(t.id) && normEmail_(pp.email) === email; };
}

/** เกียรติบัตรเป็นไฟล์ (upload) หรือลิงก์ https (url) อย่างใดอย่างหนึ่ง */
function certSource_(p) {
  if (p.upload) {
    validateUpload(p.upload);
    return { upload: p.upload };
  }
  var url = cleanUrl_(p.url);
  if (!url) throw new Error('กรุณาแนบเกียรติบัตรหรือวางลิงก์');
  return { url: url };
}

function joinTraining_(user, t, visibility, src) {
  var vis = cleanVisibility_(visibility);
  var saved;
  if (src.url) {
    saved = { fileId: '', url: src.url }; // ลิงก์จากผู้จัด: ไม่สร้างไฟล์ใน Drive
  } else {
    // งาน Drive (ช้า) ทำนอกล็อก
    saved = saveCertificate_(user, t, src.upload);
    applySharing(saved.fileId, vis);
  }
  var old = dbList('TRAINING_PEOPLE').filter(samePerson_(t, user.email));
  var row = withLock(function () {
    dbDeleteWhere('TRAINING_PEOPLE', samePerson_(t, user.email));
    return dbInsert('TRAINING_PEOPLE', { trainingId: t.id, email: user.email, fileId: saved.fileId, url: saved.url, visibility: vis });
  });
  old.forEach(function (pp) { trashQuietly_(pp.fileId); });
  return row;
}

function checkDates_(start, end) {
  if (!start) throw new Error('กรุณาระบุวันที่อบรม');
  if (end && end.getTime() < start.getTime()) throw new Error('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');
}

function apiCreateTraining(user, p) {
  if (!String(p.title || '').trim()) throw new Error('กรุณากรอกชื่อเรื่อง');
  var start = parseIsoDate(p.startDate);
  var end = parseIsoDate(p.endDate) || start;
  checkDates_(start, end);
  var src = certSource_(p);
  var parent = ensureFolderPath([CERT_FOLDER]);
  // ล็อกเฉพาะช่วงจองเลขลำดับ + สร้างโฟลเดอร์ + เพิ่มแถว
  var t = withLock(function () {
    var seqs = dbList('TRAININGS').map(function (x) { return Number(x.seq) || 0; });
    var it = parent.getFolders();
    while (it.hasNext()) {
      var parsed = parseTrainingFolderName(it.next().getName());
      if (parsed) seqs.push(parsed.seq);
    }
    var seq = nextTrainingSeq(seqs);
    var folder = shareFolderStaff_(parent.createFolder(formatTrainingFolderName(seq, p.title, start)));
    return dbInsert('TRAININGS', {
      seq: seq, title: String(p.title).trim(), organizer: p.organizer || '', place: p.place || '',
      startDate: start, endDate: end, hours: Number(p.hours) || 0,
      folderId: folder.getId(), createdBy: user.email, createdAt: new Date(),
    });
  });
  try {
    joinTraining_(user, t, p.visibility, src);
  } catch (e) {
    dbDelete('TRAININGS', t.id); // ไม่ทิ้งรายการที่ไม่มีผู้เข้าร่วม
    throw e;
  }
  logAction(user, 'create', 'TRAININGS', t.id);
  return t;
}

function apiJoinTraining(user, p) {
  var t = findTraining_(p.trainingId);
  var r = joinTraining_(user, t, p.visibility, certSource_(p));
  logAction(user, 'update', 'TRAINING_PEOPLE', t.id);
  return r;
}

/** แก้รายละเอียดการอบรม: ผู้สร้างหรือแอดมิน */
function apiUpdateTraining(user, p) {
  var t = findTraining_(p.id);
  if (!canEdit(user, t, 'createdBy')) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  var patch = {};
  if (p.title !== undefined) {
    if (!String(p.title).trim()) throw new Error('กรุณากรอกชื่อเรื่อง');
    patch.title = String(p.title).trim();
  }
  ['organizer', 'place'].forEach(function (k) { if (p[k] !== undefined) patch[k] = String(p[k]).trim(); });
  if (p.hours !== undefined) patch.hours = Number(p.hours) || 0;
  var start = p.startDate !== undefined ? parseIsoDate(p.startDate) : parseIsoDate(t.startDate);
  var end = p.endDate !== undefined ? parseIsoDate(p.endDate) : parseIsoDate(t.endDate);
  if (p.startDate !== undefined || p.endDate !== undefined) {
    checkDates_(start, end || start);
    patch.startDate = start;
    patch.endDate = end || start;
  }
  var r = dbUpdate('TRAININGS', t.id, patch);
  logAction(user, 'update', 'TRAININGS', t.id);
  return r;
}

/** ถอนชื่อ: ตัวเอง หรือแอดมินถอนชื่อคนอื่น (ย้ายไฟล์เกียรติบัตรลงถังขยะ) */
function apiLeaveTraining(user, p) {
  var t = findTraining_(p.trainingId);
  var email = normEmail_(p.email || user.email);
  if (email !== user.email && !user.isAdmin) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  var rows = dbList('TRAINING_PEOPLE').filter(samePerson_(t, email));
  if (!rows.length) throw new Error('ไม่พบรายการ');
  dbDeleteWhere('TRAINING_PEOPLE', samePerson_(t, email));
  rows.forEach(function (pp) { trashQuietly_(pp.fileId); });
  logAction(user, 'delete', 'TRAINING_PEOPLE', t.id);
}

/** ลบการอบรมทั้งรายการ: ผู้สร้างหรือแอดมิน (ไฟล์เกียรติบัตรที่อัปโหลดผ่านเว็บย้ายลงถังขยะ) */
function apiDeleteTraining(user, p) {
  var t = findTraining_(p.id);
  if (!canEdit(user, t, 'createdBy')) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  var rows = dbList('TRAINING_PEOPLE').filter(function (pp) { return String(pp.trainingId) === String(t.id); });
  dbDeleteWhere('TRAINING_PEOPLE', function (pp) { return String(pp.trainingId) === String(t.id); });
  dbDelete('TRAININGS', t.id);
  rows.forEach(function (pp) { trashQuietly_(pp.fileId); });
  logAction(user, 'delete', 'TRAININGS', t.id);
}

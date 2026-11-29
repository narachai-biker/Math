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
    return Object.assign({}, pp, { name: names[normEmail_(pp.email)] || pp.email });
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
      participants: people.filter(function (pp) { return String(pp.trainingId) === String(t.id); }).map(function (pp) {
        return { email: normEmail_(pp.email), name: pp.name, url: canView(user, pp) && pp.url ? pp.url : null };
      }),
    });
  });
  var out = { items: items, years: years, yearType: yearType };
  if (user.isTeacher) {
    var year = isActiveFilter_(p.year) ? Number(p.year) : years[0];
    out.summary = hoursSummary(trainings, people, { yearType: yearType, year: year });
    out.summaryYear = year || '';
  }
  return out;
}

function trainingFolder_(t) {
  if (t.folderId) {
    try { return DriveApp.getFolderById(t.folderId); } catch (e) { /* โฟลเดอร์เดิมเข้าไม่ได้ */ }
  }
  return ensureFolderPath([CERT_FOLDER, formatTrainingFolderName(t.seq, t.title, t.startDate ? parseIsoDate(t.startDate) : null)]);
}

function joinTraining_(user, t, visibility, upload) {
  var vis = cleanVisibility_(visibility);
  var old = dbList('TRAINING_PEOPLE').filter(function (pp) {
    return String(pp.trainingId) === String(t.id) && normEmail_(pp.email) === user.email;
  });
  var saved = saveUploadToFolder_(upload, trainingFolder_(t), user.name + '.' + fileExt_(upload));
  applySharing(saved.fileId, vis);
  old.forEach(function (pp) { trashQuietly_(pp.fileId); });
  dbDeleteWhere('TRAINING_PEOPLE', function (pp) {
    return String(pp.trainingId) === String(t.id) && normEmail_(pp.email) === user.email;
  });
  return dbInsert('TRAINING_PEOPLE', { trainingId: t.id, email: user.email, fileId: saved.fileId, url: saved.url, visibility: vis });
}

function apiCreateTraining(user, p) {
  if (!String(p.title || '').trim()) throw new Error('กรุณากรอกชื่อเรื่อง');
  var start = parseIsoDate(p.startDate);
  if (!start) throw new Error('กรุณาระบุวันที่อบรม');
  if (!p.upload) throw new Error('กรุณาแนบเกียรติบัตร');
  validateUpload(p.upload);
  var t = withLock(function () {
    var parent = ensureFolderPath([CERT_FOLDER]);
    var seqs = dbList('TRAININGS').map(function (x) { return Number(x.seq) || 0; });
    var it = parent.getFolders();
    while (it.hasNext()) {
      var parsed = parseTrainingFolderName(it.next().getName());
      if (parsed) seqs.push(parsed.seq);
    }
    var seq = nextTrainingSeq(seqs);
    var folder = parent.createFolder(formatTrainingFolderName(seq, p.title, start));
    var training = dbInsert('TRAININGS', {
      seq: seq, title: String(p.title).trim(), organizer: p.organizer || '', place: p.place || '',
      startDate: start, endDate: parseIsoDate(p.endDate) || start, hours: Number(p.hours) || 0,
      folderId: folder.getId(), createdBy: user.email, createdAt: new Date(),
    });
    joinTraining_(user, training, p.visibility, p.upload);
    return training;
  });
  logAction(user, 'create', 'TRAININGS', t.id);
  return t;
}

function apiJoinTraining(user, p) {
  var t = findTraining_(p.trainingId);
  if (!p.upload) throw new Error('กรุณาแนบเกียรติบัตร');
  validateUpload(p.upload);
  var r = withLock(function () { return joinTraining_(user, t, p.visibility, p.upload); });
  logAction(user, 'update', 'TRAINING_PEOPLE', t.id);
  return r;
}

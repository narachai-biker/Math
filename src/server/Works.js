/**
 * ผลงาน/นวัตกรรมครู และ รางวัล (ครูและนักเรียน)
 */
function fileOrLink_(p, path, visibility) {
  if (p.upload) {
    var saved = saveUpload(p.upload, path);
    applySharing(saved.fileId, visibility);
    return { url: saved.url, fileId: saved.fileId };
  }
  var url = cleanUrl_(p.url);
  return url ? { url: url, fileId: '' } : null;
}

/** เปลี่ยนการมองเห็นแล้ว แชร์ไฟล์ที่ระบบอัปโหลดไว้ใหม่ให้ตรงกัน */
function resyncSharing_(cur, row) {
  if (cur.fileId && cur.visibility !== row.visibility) {
    try { applySharing(cur.fileId, row.visibility); } catch (e) { console.warn('resyncSharing_: ' + e.message); }
  }
}

function matchesTokens_(text, q) {
  var hay = normText_(text);
  return normText_(q).split(' ').filter(String).every(function (t) { return hay.indexOf(t) >= 0; });
}

/* ---------- ผลงาน ---------- */
function workView_(user, w, names) {
  return Object.assign({}, w, {
    owner: emailFor_(user, w.owner), ownerKey: staffKey_(w.owner), ownerName: displayName_(user, names, w.owner),
    fileId: user.isTeacher ? w.fileId : '', canEdit: canEdit(user, w), createdAt: w.createdAt ? toIsoDate(w.createdAt) : '',
  });
}

function apiListWorks(user, p) {
  p = p || {};
  var names = userNames_();
  return filterVisible(user, dbList('WORKS'))
    .filter(function (w) {
      return (!isActiveFilter_(p.type) || w.type === p.type) && (!isActiveFilter_(p.year) || String(w.year) === String(p.year)) &&
        (!isActiveFilter_(p.owner) || staffKey_(w.owner) === p.owner) &&
        (!p.q || matchesTokens_([w.title, w.type, w.description].join(' '), p.q));
    })
    .map(function (w) { return workView_(user, w, names); })
    .sort(function (a, b) { return time_(b.createdAt) - time_(a.createdAt); });
}

function apiSaveWork(user, p) {
  var cur = p.id ? findRow_('WORKS', p.id) : null;
  if (cur) requireEdit_(user, cur);
  var row = {
    title: requireText_(p.title, 'กรุณากรอกชื่อผลงาน'),
    type: requireIn_(p.type, CONFIG.LISTS.WORK_TYPES, 'กรุณาเลือกประเภทผลงาน'),
    description: String(p.description || '').trim(), year: Number(p.year) || '',
    visibility: cleanVisibility_(p.visibility),
  };
  var src = fileOrLink_(p, ['ผลงานครู', user.name], row.visibility);
  if (src) Object.assign(row, src);
  else if (!cur) throw new Error('กรุณาแนบไฟล์หรือใส่ลิงก์');
  else resyncSharing_(cur, row);
  var r = cur ? dbUpdate('WORKS', cur.id, row) : dbInsert('WORKS', Object.assign(row, { owner: user.email, createdAt: new Date() }));
  logAction(user, cur ? 'update' : 'create', 'WORKS', r.id);
  return workView_(user, r, userNames_());
}

function apiDeleteWork(user, p) {
  var cur = findRow_('WORKS', p.id);
  requireEdit_(user, cur);
  dbDelete('WORKS', cur.id);
  logAction(user, 'delete', 'WORKS', cur.id);
}

/* ---------- รางวัล ---------- */
function emailList_(v) {
  var list = Array.isArray(v) ? v : String(v || '').split(',');
  return list.map(normEmail_).filter(String);
}

function checkTeachers_(emails, label, already) {
  var dept = {};
  departmentUsers_().forEach(function (u) { dept[normEmail_(u.email)] = true; });
  (already || []).forEach(function (e) { dept[e] = true; }); // ครูที่ย้ายออกแล้วแต่อยู่ในรางวัลเดิม
  emails.forEach(function (e) { if (!dept[e]) throw new Error(label + 'ต้องเป็นครูในกลุ่มสาระ'); });
  return emails;
}

function awardView_(user, a, names) {
  var advisors = emailList_(a.advisors);
  var recips = emailList_(a.recipientEmails);
  var date = isoOrBlank_(a.date);
  return Object.assign({}, a, {
    date: date, year: date ? academicYearOf(parseIsoDate(date)) : '',
    recipientList: String(a.recipients || '').split(/[,\n]/).map(function (s) { return s.trim(); }).filter(String),
    advisors: user.isTeacher ? advisors : [], advisorKeys: advisors.map(staffKey_),
    advisorNames: advisors.map(function (e) { return displayName_(user, names, e); }),
    recipientEmails: user.isTeacher ? recips : [], recipientKeys: recips.map(staffKey_),
    createdBy: emailFor_(user, a.createdBy), fileId: user.isTeacher ? a.fileId : '',
    canEdit: canEdit(user, a, 'createdBy'), createdAt: a.createdAt ? toIsoDate(a.createdAt) : '',
  });
}

function apiListAwards(user, p) {
  p = p || {};
  var names = userNames_();
  return filterVisible(user, dbList('AWARDS')).map(function (a) { return awardView_(user, a, names); })
    .filter(function (a) {
      return (!isActiveFilter_(p.year) || String(a.year) === String(p.year)) && (!isActiveFilter_(p.level) || a.level === p.level) &&
        (!isActiveFilter_(p.recipientType) || a.recipientType === p.recipientType) &&
        (!p.q || matchesTokens_([a.title, a.competition, a.organizer, a.recipients].join(' '), p.q));
    })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
}

function apiSaveAward(user, p) {
  var cur = p.id ? findRow_('AWARDS', p.id) : null;
  if (cur) requireEdit_(user, cur, 'createdBy');
  var date = parseIsoDate(p.date);
  if (!date) throw new Error('กรุณาระบุวันที่ได้รับรางวัล');
  var row = {
    title: requireText_(p.title, 'กรุณากรอกชื่อรางวัล'),
    competition: requireText_(p.competition, 'กรุณากรอกรายการแข่งขัน'),
    organizer: String(p.organizer || '').trim(),
    level: requireIn_(p.level, CONFIG.LISTS.AWARD_LEVELS, 'กรุณาเลือกระดับรางวัล'),
    recipientType: requireIn_(p.recipientType, CONFIG.LISTS.RECIPIENT_TYPES, 'กรุณาเลือกประเภทผู้ได้รับ'),
    recipients: requireText_(p.recipients, 'กรุณากรอกชื่อผู้ได้รับ'),
    recipientEmails: checkTeachers_(emailList_(p.recipientEmails), 'ครูผู้ได้รับ', cur ? emailList_(cur.recipientEmails) : []).join(','),
    grade: String(p.grade || '').trim(),
    advisors: checkTeachers_(emailList_(p.advisors), 'ครูที่ปรึกษา', cur ? emailList_(cur.advisors) : []).join(','),
    date: date, visibility: cleanVisibility_(p.visibility),
  };
  var src = fileOrLink_(p, ['รางวัล', String(academicYearOf(date))], row.visibility);
  if (src) Object.assign(row, src);
  else if (cur) resyncSharing_(cur, row);
  var r = cur ? dbUpdate('AWARDS', cur.id, row) : dbInsert('AWARDS', Object.assign(row, { createdBy: user.email, createdAt: new Date() }));
  logAction(user, cur ? 'update' : 'create', 'AWARDS', r.id);
  return awardView_(user, r, userNames_());
}

function apiDeleteAward(user, p) {
  var cur = findRow_('AWARDS', p.id);
  requireEdit_(user, cur, 'createdBy');
  dbDelete('AWARDS', cur.id);
  logAction(user, 'delete', 'AWARDS', cur.id);
}

/* ---------- ลิงก์ระบบ และค้นหารวม ---------- */
function apiListLinks(user) {
  return filterVisible(user, dbList('LINKS'))
    .filter(function (l) { return /^https:\/\/\S+$/i.test(String(l.url).trim()) && String(l.name).trim(); })
    .map(function (l) { return { name: String(l.name), icon: String(l.icon || '🔗'), url: String(l.url).trim(), order: Number(l.order) || 999 }; })
    .sort(function (a, b) { return a.order - b.order; });
}

function apiSearchHints(user, p) {
  var q = String((p && p.q) || '').trim();
  if (!q) return { news: 0, works: 0, awards: 0, trainings: 0 };
  return {
    news: apiListNews(user, { q: q }).total,
    works: apiListWorks(user, { q: q }).length,
    awards: apiListAwards(user, { q: q }).length,
    trainings: apiListTrainings(user, { q: q }).items.length,
  };
}

/**
 * ทำเนียบบุคลากร: ครูทุกคนในแท็บ "ผู้ใช้" (บทบาท ครู/แอดมิน) + โปรไฟล์ในแท็บ "บุคลากร"
 * ช่องทางติดต่อแสดงต่อบุคคลทั่วไปเฉพาะช่องที่ครูเลือกเปิดเผย
 */
var PROFILE_TEXT_FIELDS = ['position', 'deptRole', 'schoolDuties', 'subjects', 'phone', 'line'];

function truthy_(v) {
  return v === true || /^(true|1|yes|ใช่)$/i.test(String(v).trim());
}

/** คีย์อ้างอิงที่ไม่เปิดเผยอีเมล (FNV-1a 32 บิต) */
function staffKey_(email) {
  var h = 0x811c9dc5;
  var s = normEmail_(email);
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return 's' + ('0000000' + h.toString(16)).slice(-8);
}

function departmentUsers_() {
  return dbList('USERS').filter(function (u) {
    var r = String(u.role).trim();
    return r === CONFIG.ROLE.ADMIN || r === CONFIG.ROLE.TEACHER;
  });
}

function profileOf_(email) {
  return dbList('STAFF').filter(function (s) { return normEmail_(s.email) === normEmail_(email); })[0] || null;
}

function personView_(user, u, prof) {
  prof = prof || {};
  var seeAll = user.isTeacher;
  var email = normEmail_(u.email);
  return {
    key: staffKey_(email),
    email: seeAll || truthy_(prof.showEmail) ? email : '',
    name: String(prof.name || u.name || (seeAll ? email : 'ครูกลุ่มสาระคณิตศาสตร์')),
    photoUrl: prof.photoUrl || '',
    position: prof.position || '',
    deptRole: prof.deptRole || '',
    schoolDuties: String(prof.schoolDuties || '').split(',').map(function (s) { return s.trim(); }).filter(String),
    subjects: prof.subjects || '',
    phone: seeAll || truthy_(prof.showPhone) ? String(prof.phone || '') : '',
    line: seeAll || truthy_(prof.showLine) ? String(prof.line || '') : '',
    showEmail: truthy_(prof.showEmail), showPhone: truthy_(prof.showPhone), showLine: truthy_(prof.showLine),
    order: prof.order === '' || prof.order === undefined ? '' : Number(prof.order),
    canEdit: user.isAdmin || (user.isTeacher && user.email === email),
  };
}

function apiListStaff(user) {
  var profiles = {};
  dbList('STAFF').forEach(function (s) { profiles[normEmail_(s.email)] = s; });
  return departmentUsers_().map(function (u) { return personView_(user, u, profiles[normEmail_(u.email)]); })
    .sort(function (a, b) {
      var ao = a.order === '' ? Infinity : a.order;
      var bo = b.order === '' ? Infinity : b.order;
      return ao - bo || a.name.localeCompare(b.name, 'th');
    })
    .map(function (p) {
      if (!user.isTeacher) { delete p.showEmail; delete p.showPhone; delete p.showLine; }
      return p;
    });
}

function apiStaffProfile(user, p) {
  var u = departmentUsers_().filter(function (x) { return staffKey_(x.email) === p.key; })[0];
  if (!u) throw new Error('ไม่พบข้อมูลครู');
  var email = normEmail_(u.email);
  var person = personView_(user, u, profileOf_(email));
  var trainings = apiListTrainings(user, {}).items.filter(function (t) {
    return t.participants.some(function (pp) { return pp.key === person.key; });
  });
  var docs = decorateDocs_(user, filterVisible(user, dbList('DOCS').filter(function (d) { return normEmail_(d.owner) === email; })));
  var works = apiListWorks(user, {}).filter(function (w) { return w.ownerKey === person.key; });
  var awards = apiListAwards(user, {}).filter(function (a) {
    return a.advisorKeys.indexOf(person.key) >= 0 || a.recipientKeys.indexOf(person.key) >= 0;
  });
  return { person: person, trainings: trainings, docs: searchDocuments(docs, {}).map(function (d) { return publicDoc_(user, d); }),
    works: works, awards: awards };
}

function apiSaveProfile(user, p) {
  var email = normEmail_(p.email || user.email);
  if (email !== user.email && !user.isAdmin) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  var u = departmentUsers_().filter(function (x) { return normEmail_(x.email) === email; })[0];
  if (!u) throw new Error('ไม่พบครูในแท็บ "ผู้ใช้"');
  if (p.photo) validateUpload(p.photo);
  var current = dbListFresh('STAFF').filter(function (s) { return normEmail_(s.email) === email; })[0] || { email: email };
  var next = Object.assign({}, current, { email: email });
  PROFILE_TEXT_FIELDS.forEach(function (k) { if (p[k] !== undefined) next[k] = String(p[k]).trim(); });
  if (p.name !== undefined) {
    var nm = String(p.name).trim();
    next.name = nm && nm !== String(u.name || '').trim() ? nm : ''; // ว่าง = ใช้ชื่อจากแท็บ ผู้ใช้
  }
  ['showEmail', 'showPhone', 'showLine'].forEach(function (k) { if (p[k] !== undefined) next[k] = truthy_(p[k]); });
  if (p.order !== undefined && user.isAdmin) next.order = p.order === '' ? '' : Number(p.order);
  var oldPhoto = '';
  if (p.photo) {
    var saved = saveUpload(p.photo, ['บุคลากร'], email.split('@')[0] + '.' + fileExt_(p.photo));
    applySharing(saved.fileId, CONFIG.VIS.PUBLIC);
    oldPhoto = current.photoFileId || '';
    next.photoFileId = saved.fileId;
    next.photoUrl = 'https://drive.google.com/thumbnail?id=' + saved.fileId + '&sz=w400';
  }
  withLock(function () {
    dbDeleteWhere('STAFF', function (s) { return normEmail_(s.email) === email; });
    dbInsert('STAFF', next);
  });
  trashQuietly_(oldPhoto);
  logAction(user, 'update', 'STAFF', email);
  return personView_(user, u, next);
}

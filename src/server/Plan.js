/**
 * แผนปฏิบัติการ (แยกตามปีงบประมาณ): โครงการ → กิจกรรม
 * แก้แผน = หัวหน้ากลุ่มสาระ/แอดมิน; อัปโหลดเอกสาร/สรุป = ผู้รับผิดชอบกิจกรรม/แอดมิน; ดู = ครูทุกคน
 */
var ACTIVITY_STATUS = ['ดำเนินการ', 'ยุติ'];

/** แผนปีงบประมาณ 2570 ตามไฟล์ "สรุปโครงการ/งานตามแผนปฏิบัติการประจำปีงบประมาณ 2570" */
var PLAN_2570 = [
  { name: 'ส่งเสริมนักเรียนให้มีความรู้ และทักษะที่จำเป็นตามหลักสูตร เพื่อยกระดับผลสัมฤทธิ์ทางการเรียน', activities: [
    ['ค01', 'พัฒนาคณิตศาสตร์เพื่อส่งเสริมอัจฉริยภาพทางวิชาการ', '3', '1', 16080, '', ['นางสิริพรรษ์ คล้ายสุบรรณ์', 'น.ส.รัศพร พุฒจีบ']],
    ['ค02', 'สูตรคูณและธนาคารสูตรคูณ', '3', '1', '', '', ['นางทัศนีย์ กาญจนประกิจ', 'นายจักรพันธ์ วิจิตรบรรจง']],
    ['ค03', 'คลินิกคณิตศาสตร์', '3', '1', '', '', ['น.ส.รัศพร พุฒจีบ', 'น.ส.ณิชากร ชโลธร']],
    ['ค04', 'ยกระดับผลสัมฤทธิ์ทางการเรียนวิชาคณิตศาสตร์', '3', '1', '', '', ['น.ส.พรพิมล ยังฉิม', 'นางชมภูนุช รอดเชียงล้ำ']],
    ['ค05', 'คณิตคิดคล่อง', '3', '1', '', '', ['น.ส.พรพิมล ยังฉิม', 'นางศิรินภา จิตติชานนท์']],
  ] },
  { name: 'พัฒนาครูและบุคลากรทางการศึกษา', activities: [
    ['ค06', 'พัฒนาการจัดการเรียนการสอนกลุ่มสาระการเรียนรู้คณิตศาสตร์', '4', '3', 9200, 'งบบุคคล', ['น.ส.พรพรรณภสร ศรีจำพันธ์', 'นายจักรพันธ์ วิจิตรบรรจง']],
  ] },
  { name: 'ส่งเสริมการใช้กระบวนการวิจัยในการพัฒนานวัตกรรมเพื่อจัดการเรียนการสอน', activities: [
    ['ค07', 'ส่งเสริมการผลิตสื่อ และเผยแพร่สื่อการเรียนการสอนเพื่อพัฒนาการเรียนรู้', '2,3', '3', '', '', ['นางอรสุรางค์ แช่มช้อย', 'นายณราชัย เมฆวิไลพันธุ์']],
  ] },
  { name: 'พัฒนาสิ่งแวดล้อมและแหล่งเรียนรู้', activities: [
    ['ค08', 'พัฒนาแหล่งเรียนรู้กลุ่มสาระการเรียนรู้คณิตศาสตร์', '2', '2', 64538, '', ['นางทัศนีย์ กาญจนประกิจ', 'นางชมภูนุช รอดเชียงล้ำ']],
  ] },
];

function splitThaiName_(name) {
  var s = String(name || '').replace(/^\s*(นางสาว|น\.ส\.|นาง|นาย|ดร\.|ว่าที่ร้อยตรี)\s*/, '').trim().replace(/\s+/g, ' ');
  var parts = s.split(' ');
  return { first: parts[0] || '', last: parts.slice(1).join(' ') };
}

/** จับคู่ชื่อ (มีคำนำหน้า/นามสกุลเปลี่ยน/ตัดท้าย) กับแท็บผู้ใช้ → อีเมล หรือ '' */
function matchTeacherName_(name, users) {
  var want = splitThaiName_(name);
  if (!want.first) return '';
  var cands = users.map(function (u) { return { email: normEmail_(u.email), n: splitThaiName_(u.name) }; });
  var exact = cands.filter(function (c) { return c.n.first === want.first && c.n.last === want.last; });
  if (exact.length === 1) return exact[0].email;
  var prefix = cands.filter(function (c) {
    return c.n.first === want.first && want.last && c.n.last && (c.n.last.indexOf(want.last) === 0 || want.last.indexOf(c.n.last) === 0);
  });
  if (prefix.length === 1) return prefix[0].email;
  var first = cands.filter(function (c) { return c.n.first === want.first; });
  return first.length === 1 ? first[0].email : '';
}

function canEditPlan_(user) {
  return isHead(user);
}

function requirePlanEdit_(user) {
  if (!canEditPlan_(user)) throw new Error('ไม่มีสิทธิ์: แก้แผนได้เฉพาะหัวหน้ากลุ่มสาระหรือแอดมิน');
}

function activityView_(user, a, names) {
  var resp = emailList_(a.responsible);
  var canUpload = !!user.isAdmin || resp.indexOf(user.email) >= 0;
  return Object.assign({}, a, {
    fiscalYear: Number(a.fiscalYear), order: Number(a.order) || 0, budget: a.budget === '' ? '' : Number(a.budget) || 0,
    responsible: resp, responsibleNames: resp.map(function (e) { return displayName_(user, names, e); })
      .concat(String(a.responsibleText || '').split(',').map(function (s) { return s.trim(); }).filter(String)),
    status: a.status || 'ดำเนินการ', canUpload: canUpload,
    folderUrl: a.folderId ? 'https://drive.google.com/drive/folders/' + a.folderId : '',
    summaryAt: a.summaryAt ? toIsoDate(a.summaryAt) : '',
  });
}

function planYears_() {
  return uniq_(dbList('PLAN_PROJECTS').map(function (p) { return Number(p.fiscalYear); })).sort(function (a, b) { return b - a; });
}

function apiGetPlan(user, p) {
  var years = planYears_();
  var fy = p && isActiveFilter_(p.fiscalYear) ? Number(p.fiscalYear) :
    (years.indexOf(fiscalYearOf(new Date())) >= 0 ? fiscalYearOf(new Date()) : years[0] || fiscalYearOf(new Date()));
  var names = userNames_();
  var acts = dbList('PLAN_ACTIVITIES').filter(function (a) { return Number(a.fiscalYear) === fy; })
    .map(function (a) { return activityView_(user, a, names); });
  var projects = dbList('PLAN_PROJECTS').filter(function (x) { return Number(x.fiscalYear) === fy; })
    .sort(function (a, b) { return Number(a.order) - Number(b.order); })
    .map(function (x) {
      return Object.assign({}, x, { fiscalYear: fy, order: Number(x.order), activities: acts.filter(function (a) { return a.projectId === x.id; })
        .sort(function (a, b) { return a.order - b.order || String(a.code).localeCompare(String(b.code)); }) });
    });
  return {
    years: years, fiscalYear: fy, projects: projects, canEditPlan: canEditPlan_(user),
    totals: {
      budget: acts.reduce(function (s, a) { return s + (Number(a.budget) || 0); }, 0),
      activities: acts.length,
      summarized: acts.filter(function (a) { return a.summaryUrl; }).length,
    },
  };
}

function apiSaveProject(user, p) {
  requirePlanEdit_(user);
  var row = { fiscalYear: Number(p.fiscalYear), name: requireText_(p.name, 'กรุณากรอกชื่อโครงการ') };
  if (!(row.fiscalYear >= 2500)) throw new Error('กรุณาระบุปีงบประมาณ');
  if (p.id) {
    var cur = findRow_('PLAN_PROJECTS', p.id);
    if (Number(cur.fiscalYear) !== row.fiscalYear) throw new Error('เปลี่ยนปีงบประมาณของโครงการไม่ได้ (ใช้ "คัดลอกไปปีถัดไป" แทน)');
    if (p.order !== undefined) row.order = Number(p.order) || 0;
    var u = dbUpdate('PLAN_PROJECTS', p.id, row);
    logAction(user, 'update', 'PLAN_PROJECTS', p.id);
    return u;
  }
  row.order = Number(p.order) || dbList('PLAN_PROJECTS').filter(function (x) { return Number(x.fiscalYear) === row.fiscalYear; }).length + 1;
  var r = dbInsert('PLAN_PROJECTS', row);
  logAction(user, 'create', 'PLAN_PROJECTS', r.id);
  return r;
}

function apiDeleteProject(user, p) {
  requirePlanEdit_(user);
  var x = findRow_('PLAN_PROJECTS', p.id);
  if (dbList('PLAN_ACTIVITIES').some(function (a) { return a.projectId === x.id; })) throw new Error('กรุณาลบกิจกรรมในโครงการก่อน');
  dbDelete('PLAN_PROJECTS', x.id);
  logAction(user, 'delete', 'PLAN_PROJECTS', x.id);
}

function apiSaveActivity(user, p) {
  requirePlanEdit_(user);
  var cur = p.id ? findRow_('PLAN_ACTIVITIES', p.id) : null;
  var proj = findRow_('PLAN_PROJECTS', p.projectId || (cur && cur.projectId), 'ไม่พบโครงการ');
  var resp = checkTeachers_(emailList_(p.responsible), 'ผู้รับผิดชอบ', cur ? emailList_(cur.responsible) : []);
  var row = {
    fiscalYear: Number(proj.fiscalYear), projectId: proj.id,
    code: requireText_(p.code, 'กรุณากรอกรหัสกิจกรรม'), name: requireText_(p.name, 'กรุณากรอกชื่อกิจกรรม'),
    strategy: String(p.strategy || '').trim(), standard: String(p.standard || '').trim(),
    budget: p.budget === '' || p.budget === undefined || p.budget === null ? '' : Number(p.budget) || 0,
    budgetNote: String(p.budgetNote || '').trim(), responsible: resp.join(','),
    responsibleText: p.responsibleText !== undefined ? String(p.responsibleText).trim() : (cur ? cur.responsibleText : ''),
    status: ACTIVITY_STATUS.indexOf(p.status) >= 0 ? p.status : 'ดำเนินการ',
  };
  if (p.order !== undefined) row.order = Number(p.order) || 0;
  var r = cur ? dbUpdate('PLAN_ACTIVITIES', cur.id, row) : dbInsert('PLAN_ACTIVITIES', Object.assign(row, {
    order: row.order || dbList('PLAN_ACTIVITIES').filter(function (a) { return a.projectId === proj.id; }).length + 1,
    folderId: '', summaryUrl: '', summaryFileId: '', summaryAt: '' }));
  logAction(user, cur ? 'update' : 'create', 'PLAN_ACTIVITIES', r.id);
  return activityView_(user, r, userNames_());
}

function apiDeleteActivity(user, p) {
  requirePlanEdit_(user);
  var a = findRow_('PLAN_ACTIVITIES', p.id);
  dbDelete('PLAN_ACTIVITIES', a.id);
  logAction(user, 'delete', 'PLAN_ACTIVITIES', a.id);
}

function apiCopyPlan(user, p) {
  requirePlanEdit_(user);
  var from = Number(p.from);
  var to = Number(p.to);
  if (!(to >= 2500) || to === from) throw new Error('กรุณาระบุปีงบประมาณปลายทาง');
  return withLock(function () {
    var projects = dbListFresh('PLAN_PROJECTS');
    if (projects.some(function (x) { return Number(x.fiscalYear) === to; })) throw new Error('ปีงบประมาณ ' + to + ' มีแผนอยู่แล้ว');
    var src = projects.filter(function (x) { return Number(x.fiscalYear) === from; });
    if (!src.length) throw new Error('ไม่พบแผนปีงบประมาณ ' + from);
    var acts = dbListFresh('PLAN_ACTIVITIES');
    var nProj = 0;
    var nAct = 0;
    src.forEach(function (x) {
      var np = dbInsert('PLAN_PROJECTS', { fiscalYear: to, order: x.order, name: x.name });
      nProj++;
      var rows = acts.filter(function (a) { return a.projectId === x.id && a.status !== 'ยุติ'; }).map(function (a) {
        return { fiscalYear: to, projectId: np.id, order: a.order, code: a.code, name: a.name, strategy: a.strategy, standard: a.standard,
          budget: a.budget, budgetNote: a.budgetNote, responsible: a.responsible, responsibleText: a.responsibleText, status: 'ดำเนินการ',
          folderId: '', summaryUrl: '', summaryFileId: '', summaryAt: '' };
      });
      nAct += dbInsertMany('PLAN_ACTIVITIES', rows);
    });
    logAction(user, 'create', 'PLAN_PROJECTS', 'copy ' + from + '→' + to);
    return { projects: nProj, activities: nAct };
  });
}

function requireActivityUpload_(user, a) {
  if (!user.isAdmin && emailList_(a.responsible).indexOf(user.email) < 0) {
    throw new Error('ไม่มีสิทธิ์: อัปโหลดได้เฉพาะผู้รับผิดชอบกิจกรรมนี้หรือแอดมิน');
  }
}

function activityFolder_(a) {
  if (a.folderId) { try { return DriveApp.getFolderById(a.folderId); } catch (e) { /* สร้างใหม่ */ } }
  var f = shareFolderStaff_(ensureFolderPath(['แผนปฏิบัติการ', String(a.fiscalYear), a.code + ' ' + a.name]));
  dbUpdate('PLAN_ACTIVITIES', a.id, { folderId: f.getId() });
  a.folderId = f.getId();
  return f;
}

function apiAddActivityDoc(user, p) {
  var a = findRow_('PLAN_ACTIVITIES', p.id);
  requireActivityUpload_(user, a);
  var saved = saveUploadToFolder_(p.upload, activityFolder_(a));
  applySharing(saved.fileId, CONFIG.VIS.STAFF);
  logAction(user, 'update', 'PLAN_ACTIVITIES', a.id);
  return { folderUrl: 'https://drive.google.com/drive/folders/' + a.folderId };
}

function apiSetActivitySummary(user, p) {
  var a = findRow_('PLAN_ACTIVITIES', p.id);
  requireActivityUpload_(user, a);
  var patch;
  if (p.upload) {
    if (!/pdf/i.test(String(p.upload.mimeType)) && !/\.pdf$/i.test(String(p.upload.name))) throw new Error('กรุณาแนบไฟล์ PDF');
    var saved = saveUploadToFolder_(p.upload, activityFolder_(a), 'สรุปกิจกรรม ' + a.code + ' ' + a.name + '.pdf');
    applySharing(saved.fileId, CONFIG.VIS.STAFF);
    patch = { summaryUrl: saved.url, summaryFileId: saved.fileId };
  } else {
    var url = cleanUrl_(p.url);
    if (!url) throw new Error('กรุณาแนบไฟล์ PDF หรือวางลิงก์');
    patch = { summaryUrl: url, summaryFileId: '' };
  }
  trashQuietly_(a.summaryFileId);
  patch.summaryAt = new Date();
  var r = dbUpdate('PLAN_ACTIVITIES', a.id, patch);
  logAction(user, 'update', 'PLAN_ACTIVITIES', a.id);
  return activityView_(user, r, userNames_());
}

/** ใส่แผนปี 2570 ตั้งต้น (เรียกซ้ำได้: ถ้ามีแผนปีนี้แล้วจะไม่เพิ่ม) */
function seedPlan2570() {
  return withLock(seedPlan2570_);
}

function seedPlan2570_() {
  if (dbListFresh('PLAN_PROJECTS').some(function (x) { return Number(x.fiscalYear) === 2570; })) {
    return { projects: 0, activities: 0, unmatched: [] };
  }
  var users = departmentUsers_();
  var unmatched = [];
  var nAct = 0;
  PLAN_2570.forEach(function (proj, i) {
    var np = dbInsert('PLAN_PROJECTS', { fiscalYear: 2570, order: i + 1, name: proj.name });
    var rows = proj.activities.map(function (a, k) {
      var emails = [];
      var texts = [];
      a[6].forEach(function (n) {
        var e = matchTeacherName_(n, users);
        if (e) emails.push(e); else { texts.push(n); unmatched.push(n); }
      });
      return { fiscalYear: 2570, projectId: np.id, order: k + 1, code: a[0], name: a[1], strategy: a[2], standard: a[3], budget: a[4],
        budgetNote: a[5], responsible: emails.join(','), responsibleText: texts.join(', '), status: 'ดำเนินการ',
        folderId: '', summaryUrl: '', summaryFileId: '', summaryAt: '' };
    });
    nAct += dbInsertMany('PLAN_ACTIVITIES', rows);
  });
  return { projects: PLAN_2570.length, activities: nAct, unmatched: unmatched };
}

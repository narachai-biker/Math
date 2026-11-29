/**
 * จุดเข้าเว็บแอป
 * - doGet: ส่งหน้า Index (ฝังใน Google Sites ได้)
 * - api(action, payload): ทางเดียวที่หน้าเว็บเรียกผ่าน google.script.run ตรวจสิทธิ์ที่ฝั่งเซิร์ฟเวอร์ทุกครั้ง
 */
var PAGES = ['home', 'news', 'calendar', 'gallery', 'docs', 'works', 'awards', 'trainings', 'achievement', 'staff', 'meetings', 'plan', 'report', 'contact', 'my', 'admin'];
var AUTH_ERROR = 'กรุณาเข้าสู่ระบบด้วยบัญชี @smschool.ac.th ที่ได้รับสิทธิ์';

function doGet(e) {
  var page = e && e.parameter && e.parameter.page;
  if (PAGES.indexOf(page) < 0) page = 'home';
  var id = e && e.parameter && e.parameter.id;
  var tpl = HtmlService.createTemplateFromFile('Index');
  tpl.page = page;
  tpl.id = /^[A-Za-z0-9_-]{1,40}$/.test(String(id || '')) ? String(id) : '';
  recordHit('page', page);
  return tpl.evaluate()
    .setTitle('กลุ่มสาระการเรียนรู้คณิตศาสตร์')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** ลิงก์แชร์ของ Drive (…/file/d/ID/view, open?id=, uc?id=) → ลิงก์ภาพโดยตรง ลิงก์อื่นคงเดิม */
function imageUrl_(url) {
  var s = String(url || '').trim();
  if (!/^https:\/\/drive\.google\.com\//.test(s) || /\/thumbnail\?/.test(s)) return s;
  var m = s.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  return m ? thumbUrl_(m[1], 2000) : s;
}

function apiBootstrap(user) {
  var url = getSetting('WEB_APP_URL');
  if (!url) { try { url = ScriptApp.getService().getUrl(); } catch (e) { url = ''; } }
  return {
    user: user,
    settings: {
      bannerUrl: imageUrl_(getSetting('BANNER_URL')),
      webAppUrl: url,
      calendarId: getSetting('CALENDAR_ID'),
      currentYear: Number(getSetting('CURRENT_ACADEMIC_YEAR')) || academicYearOf(new Date()),
    },
    inboxNew: isHead(user) ? countNewMessages_() : undefined,
    categories: dbList('DOC_CATEGORIES').sort(function (a, b) { return Number(a.order) - Number(b.order); })
      .map(function (c) { return String(c.name); }),
  };
}

function apiMyItems(user) {
  var docs = decorateDocs_(user, dbList('DOCS').filter(function (d) { return normEmail_(d.owner) === user.email; }));
  var trainings = apiListTrainings(user, {}).items.filter(function (t) {
    return t.participants.some(function (p) { return p.email === user.email; });
  });
  var activities = dbList('PLAN_ACTIVITIES').filter(function (a) { return emailList_(a.responsible).indexOf(user.email) >= 0; })
    .map(function (a) { return activityView_(user, a, userNames_()); })
    .sort(function (a, b) { return b.fiscalYear - a.fiscalYear || String(a.code).localeCompare(String(b.code)); });
  return { docs: searchDocuments(docs, {}), trainings: trainings, activities: activities };
}

function apiOpenFile(user, p) {
  var url = null;
  if (p.kind === 'cert') {
    var pp = dbList('TRAINING_PEOPLE').filter(function (x) {
      if (String(x.trainingId) !== String(p.id)) return false;
      return p.key ? staffKey_(x.email) === p.key : normEmail_(x.email) === normEmail_(p.email);
    })[0];
    if (pp && canView(user, pp)) url = pp.url;
  } else {
    var d = dbList('DOCS').filter(function (x) { return String(x.id) === String(p.id); })[0];
    if (d && canView(user, d)) url = d.url;
  }
  if (!url) throw new Error(AUTH_ERROR);
  recordHit('file', p.kind === 'cert' ? 'cert:' + p.id : String(p.id));
  return { url: url };
}

var ROUTES = {
  'bootstrap': { auth: 'public', fn: function (u) { return apiBootstrap(u); } },
  'docs.list': { auth: 'public', fn: function (u, p) { return apiListDocuments(u, p); } },
  'docs.save': { auth: 'teacher', fn: function (u, p) { return apiSaveDocument(u, p); } },
  'docs.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteDocument(u, p); } },
  'trainings.list': { auth: 'public', fn: function (u, p) { return apiListTrainings(u, p); } },
  'trainings.create': { auth: 'teacher', fn: function (u, p) { return apiCreateTraining(u, p); } },
  'trainings.join': { auth: 'teacher', fn: function (u, p) { return apiJoinTraining(u, p); } },
  'trainings.update': { auth: 'teacher', fn: function (u, p) { return apiUpdateTraining(u, p); } },
  'trainings.leave': { auth: 'teacher', fn: function (u, p) { return apiLeaveTraining(u, p); } },
  'trainings.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteTraining(u, p); } },
  'achievement.get': { auth: 'public', fn: function (u, p) { return apiAchievement(u, p); } },
  'grades.list': { auth: 'teacher', fn: function (u, p) { return apiListGradeEntries(u, p); } },
  'grades.save': { auth: 'teacher', fn: function (u, p) { return apiSaveGradeEntry(u, p); } },
  'grades.update': { auth: 'teacher', fn: function (u, p) { return apiUpdateGradeEntry(u, p); } },
  'grades.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteGradeEntry(u, p); } },
  'grades.subjects': { auth: 'teacher', fn: function () { return apiGradeSubjects(); } },
  'staff.list': { auth: 'public', fn: function (u) { return apiListStaff(u); } },
  'staff.profile': { auth: 'public', fn: function (u, p) { return apiStaffProfile(u, p); } },
  'staff.save': { auth: 'teacher', fn: function (u, p) { return apiSaveProfile(u, p); } },
  'news.list': { auth: 'public', fn: function (u, p) { return apiListNews(u, p); } },
  'news.get': { auth: 'public', fn: function (u, p) { return apiGetNews(u, p); } },
  'news.save': { auth: 'teacher', fn: function (u, p) { return apiSaveNews(u, p); } },
  'news.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteNews(u, p); } },
  'events.list': { auth: 'public', fn: function (u, p) { return apiListEvents(u, p); } },
  'events.upcoming': { auth: 'public', fn: function (u, p) { return apiUpcomingEvents(u, p); } },
  'events.save': { auth: 'teacher', fn: function (u, p) { return apiSaveEvent(u, p); } },
  'events.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteEvent(u, p); } },
  'albums.list': { auth: 'public', fn: function (u) { return apiListAlbums(u); } },
  'albums.get': { auth: 'public', fn: function (u, p) { return apiGetAlbum(u, p); } },
  'albums.save': { auth: 'teacher', fn: function (u, p) { return apiSaveAlbum(u, p); } },
  'albums.photo': { auth: 'teacher', fn: function (u, p) { return apiAddAlbumPhoto(u, p); } },
  'albums.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteAlbum(u, p); } },
  'works.list': { auth: 'public', fn: function (u, p) { return apiListWorks(u, p); } },
  'works.save': { auth: 'teacher', fn: function (u, p) { return apiSaveWork(u, p); } },
  'works.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteWork(u, p); } },
  'awards.list': { auth: 'public', fn: function (u, p) { return apiListAwards(u, p); } },
  'awards.save': { auth: 'teacher', fn: function (u, p) { return apiSaveAward(u, p); } },
  'awards.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteAward(u, p); } },
  'links.list': { auth: 'public', fn: function (u) { return apiListLinks(u); } },
  'search.hints': { auth: 'public', fn: function (u, p) { return apiSearchHints(u, p); } },
  'meetings.list': { auth: 'teacher', fn: function (u, p) { return apiListMeetings(u, p); } },
  'meetings.save': { auth: 'teacher', fn: function (u, p) { return apiSaveMeeting(u, p); } },
  'meetings.minutes': { auth: 'teacher', fn: function (u, p) { return apiAttachMinutes(u, p); } },
  'meetings.file': { auth: 'teacher', fn: function (u, p) { return apiAddMeetingFile(u, p); } },
  'meetings.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteMeeting(u, p); } },
  'plan.get': { auth: 'teacher', fn: function (u, p) { return apiGetPlan(u, p); } },
  'plan.project': { auth: 'teacher', fn: function (u, p) { return apiSaveProject(u, p); } },
  'plan.projectDelete': { auth: 'teacher', fn: function (u, p) { return apiDeleteProject(u, p); } },
  'plan.activity': { auth: 'teacher', fn: function (u, p) { return apiSaveActivity(u, p); } },
  'plan.activityDelete': { auth: 'teacher', fn: function (u, p) { return apiDeleteActivity(u, p); } },
  'plan.copy': { auth: 'teacher', fn: function (u, p) { return apiCopyPlan(u, p); } },
  'plan.doc': { auth: 'teacher', fn: function (u, p) { return apiAddActivityDoc(u, p); } },
  'plan.summary': { auth: 'teacher', fn: function (u, p) { return apiSetActivitySummary(u, p); } },
  'contact.info': { auth: 'public', fn: function (u) { return apiContactInfo(u); } },
  'contact.submit': { auth: 'public', fn: function (u, p) { return apiSubmitContact(u, p); } },
  'inbox.list': { auth: 'teacher', fn: function (u, p) { return apiInbox(u, p); } },
  'inbox.answer': { auth: 'teacher', fn: function (u, p) { return apiAnswerMessage(u, p); } },
  'inbox.delete': { auth: 'teacher', fn: function (u, p) { return apiDeleteMessage(u, p); } },
  'stats.get': { auth: 'admin', fn: function (u, p) { return apiStats(u, p); } },
  'report.get': { auth: 'teacher', fn: function (u, p) { return apiAnnualReport(u, p); } },
  'report.export': { auth: 'teacher', fn: function (u, p) { return apiExportReport(u, p); } },
  'my.items': { auth: 'teacher', fn: function (u) { return apiMyItems(u); } },
  'file.open': { auth: 'public', fn: function (u, p) { return apiOpenFile(u, p); } },
};

function allowed_(user, auth) {
  if (auth === 'admin') return user.isAdmin;
  if (auth === 'teacher') return user.isTeacher;
  return true;
}

/** google.script.run ส่ง Date กลับไม่ได้: แปลงผลลัพธ์เป็น JSON ล้วน */
function plain_(v) {
  return v === undefined ? null : JSON.parse(JSON.stringify(v));
}

function api(action, payload) {
  try {
    var route = ROUTES[action];
    if (!route) return { ok: false, error: 'ไม่พบคำสั่ง' };
    var user = currentUser();
    if (!allowed_(user, route.auth)) return { ok: false, error: AUTH_ERROR };
    return { ok: true, data: plain_(route.fn(user, payload || {})) };
  } catch (e) {
    console.error(action + ': ' + (e && e.stack || e));
    var msg = String(e && e.message || e);
    if (/lock/i.test(msg) && /timeout|timed out/i.test(msg)) msg = 'ระบบกำลังทำงานอื่นอยู่ กรุณาลองใหม่อีกครั้ง';
    return { ok: false, error: msg };
  }
}

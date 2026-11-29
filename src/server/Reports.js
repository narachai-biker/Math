/**
 * สถิติการใช้งาน (แอดมิน) และรายงานสรุปประจำปี (ครูดู, แอดมินส่งออก)
 */
function monthKey_(d) {
  return toIsoDate(d).slice(0, 7);
}

function apiStats(user, p) {
  if (!user.isAdmin) throw new Error('ไม่มีสิทธิ์: สถิติสำหรับแอดมิน');
  var months = [];
  var now = bkkParts_(new Date());
  for (var i = Number((p && p.months) || 6) - 1; i >= 0; i--) {
    var d = new Date(Date.UTC(now.y, now.m - i, 15));
    months.push(d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'));
  }
  var pages = {};
  var files = {};
  dbList('STATS').forEach(function (r) {
    var key = Object.prototype.toString.call(r.date) === '[object Date]' ? monthKey_(r.date) : String(r.date).slice(0, 7);
    if (r.type === 'page' && months.indexOf(key) >= 0) {
      pages[r.refId] = pages[r.refId] || {};
      pages[r.refId][key] = (pages[r.refId][key] || 0) + (Number(r.count) || 0);
    }
    if (r.type === 'file') files[r.refId] = (files[r.refId] || 0) + (Number(r.count) || 0);
  });
  var docs = {};
  dbList('DOCS').forEach(function (d) { docs[d.id] = d.title; });
  var trainings = {};
  dbList('TRAININGS').forEach(function (t) { trainings[t.id] = t.title; });
  var topFiles = Object.keys(files).map(function (id) {
    var cert = /^cert:/.test(id);
    return { id: id, kind: cert ? 'เกียรติบัตร' : 'เอกสาร', title: cert ? (trainings[id.slice(5)] || 'เกียรติบัตร') : (docs[id] || '(ถูกลบแล้ว)'), count: files[id] };
  }).sort(function (a, b) { return b.count - a.count; }).slice(0, 10);
  var thisMonth = monthKey_(new Date());
  var names = userNames_();
  var act = {};
  dbList('LOG').forEach(function (l) {
    if (!l.at || monthKey_(l.at) !== thisMonth || (l.action !== 'create' && l.action !== 'update')) return;
    act[l.email] = (act[l.email] || 0) + 1;
  });
  var activity = Object.keys(act).map(function (e) { return { name: displayName_(user, names, e), count: act[e] }; })
    .sort(function (a, b) { return b.count - a.count; });
  return { months: months, pages: pages, topFiles: topFiles, activity: activity };
}

function inReportYear_(v, yearType, year) {
  var d = v ? parseIsoDate(v) : null;
  if (!d) return false;
  return (yearType === 'fiscal' ? fiscalYearOf(d) : academicYearOf(d)) === Number(year);
}

function countBy_(rows, key) {
  var out = {};
  rows.forEach(function (r) { var k = String(r[key] || 'ไม่ระบุ'); out[k] = (out[k] || 0) + 1; });
  return out;
}

function apiAnnualReport(user, p) {
  var yearType = p.yearType === 'fiscal' ? 'fiscal' : 'academic';
  var year = Number(p.year) || (yearType === 'fiscal' ? fiscalYearOf(new Date()) : academicYearOf(new Date()));
  var inYear = function (v) { return inReportYear_(v, yearType, year); };
  var names = userNames_();
  var people = dbList('TRAINING_PEOPLE').map(function (pp) { return Object.assign({}, pp, { name: displayName_(user, names, pp.email) }); });
  var awards = dbList('AWARDS').filter(function (a) { return inYear(a.date); });
  var works = dbList('WORKS').filter(function (w) { return inYear(w.createdAt); });
  var achievement = [];
  if (yearType === 'academic') {
    var rows = dbList('GRADES').filter(function (r) { return Number(r.year) === year; });
    CONFIG.GRADE_LEVELS.forEach(function (g) {
      var s = summarizeGrades(rows.filter(function (r) { return r.grade === g; }));
      if (s.students) achievement.push({ grade: g, students: s.students, pct2: s.pct2, pct3: s.pct3 });
    });
  }
  var plan = null;
  if (yearType === 'fiscal') {
    var pl = apiGetPlan(user, { fiscalYear: year });
    plan = { budget: pl.totals.budget, activities: pl.totals.activities, summarized: pl.totals.summarized,
      rows: pl.projects.reduce(function (acc, x) { return acc.concat(x.activities.map(function (a) {
        return { code: a.code, name: a.name, budget: a.budget, responsible: a.responsibleNames.join(', '), status: a.status, summarized: !!a.summaryUrl };
      })); }, []) };
  }
  return {
    yearType: yearType, year: year,
    trainings: hoursSummary(dbList('TRAININGS'), people, { yearType: yearType, year: year }),
    awards: { total: awards.length, byLevel: countBy_(awards, 'level'), byRecipient: countBy_(awards, 'recipientType') },
    works: { total: works.length, byType: countBy_(works, 'type') },
    achievement: achievement, plan: plan,
    meetings: dbList('MEETINGS').filter(function (m) { return inYear(m.date); }).length,
    news: dbList('NEWS').filter(function (n) { return inYear(n.createdAt); }).length,
    events: dbList('EVENTS').filter(function (e) { return inYear(e.startDate); }).length,
    docs: countBy_(dbList('DOCS').filter(function (d) { return inYear(d.createdAt); }), 'category'),
  };
}

function apiExportReport(user, p) {
  if (!user.isAdmin) throw new Error('ไม่มีสิทธิ์: ส่งออกรายงานได้เฉพาะแอดมิน');
  var r = apiAnnualReport(user, p);
  var label = (r.yearType === 'fiscal' ? 'ปีงบประมาณ ' : 'ปีการศึกษา ') + r.year;
  var ss = SpreadsheetApp.create('รายงานสรุปกลุ่มสาระคณิตศาสตร์ ' + label);
  var put = function (name, rows) {
    var sh = ss.insertSheet(name);
    if (rows.length) sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map(function (row) { return row.map(sheetSafe_); }));
  };
  var pairs = function (obj) { return Object.keys(obj).map(function (k) { return [k, obj[k]]; }); };
  put('สรุป', [['หัวข้อ', label], ['การประชุม (ครั้ง)', r.meetings], ['ข่าว', r.news], ['กิจกรรมในปฏิทิน', r.events],
    ['รางวัล', r.awards.total], ['ผลงานครู', r.works.total]].concat(r.plan ? [['งบประมาณแผนปฏิบัติการ', r.plan.budget],
    ['กิจกรรมส่งสรุปแล้ว', r.plan.summarized, r.plan.activities]] : []).map(function (row) { while (row.length < 3) row.push(''); return row; }));
  put('ชั่วโมงอบรม', [['ครู', 'จำนวนครั้ง', 'ชั่วโมงรวม']].concat(r.trainings.map(function (t) { return [t.name, t.count, t.hours]; })));
  put('รางวัล', [['ระดับ', 'จำนวน']].concat(pairs(r.awards.byLevel)).concat([['', ''], ['ผู้ได้รับ', 'จำนวน']]).concat(pairs(r.awards.byRecipient)));
  put('ผลงาน', [['ประเภท', 'จำนวน']].concat(pairs(r.works.byType)));
  if (r.achievement.length) put('ผลสัมฤทธิ์', [['ชั้น', 'นักเรียน', 'ร้อยละได้ 2 ขึ้นไป', 'ร้อยละได้ 3 ขึ้นไป']]
    .concat(r.achievement.map(function (g) { return [g.grade, g.students, g.pct2, g.pct3]; })));
  if (r.plan) put('แผนปฏิบัติการ', [['รหัส', 'กิจกรรม', 'งบประมาณ', 'ผู้รับผิดชอบ', 'สถานะ', 'ส่งสรุป']]
    .concat(r.plan.rows.map(function (a) { return [a.code, a.name, a.budget, a.responsible, a.status, a.summarized ? 'ส่งแล้ว' : 'ยังไม่ส่ง']; })));
  put('เอกสาร', [['หมวด', 'จำนวน']].concat(pairs(r.docs)));
  var first = ss.getSheetByName('Sheet1') || ss.getSheetByName('ชีต1') || ss.getSheetByName('แผ่นงาน1');
  if (first && ss.getSheets().length > 1) ss.deleteSheet(first);
  try {
    var file = DriveApp.getFileById(ss.getId());
    file.addEditor(user.email); // แอดมินที่กดส่งออกเปิดไฟล์ได้ (ไฟล์สร้างในบัญชีเจ้าของเว็บ)
    if (typeof file.moveTo === 'function') file.moveTo(ensureFolderPath(['รายงาน']));
  } catch (e) { console.warn('ย้าย/แชร์ไฟล์รายงานไม่สำเร็จ: ' + e.message); }
  logAction(user, 'create', 'REPORT', label);
  return { url: ss.getUrl(), name: ss.getName() };
}

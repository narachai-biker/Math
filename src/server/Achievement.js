/**
 * สารสนเทศผลสัมฤทธิ์ทางการเรียน
 * ผู้มีผลการเรียน = ผลรวมเกรด 4..0 (ไม่นับ ร, มส)
 * ร้อยละได้ 2 ขึ้นไป = (4+3.5+3+2.5+2) / ผู้มีผลการเรียน × 100
 */
var PASS2_KEYS = ['g4', 'g35', 'g3', 'g25', 'g2'];
var PASS3_KEYS = ['g4', 'g35', 'g3'];
var GRADED_KEYS = ['g4', 'g35', 'g3', 'g25', 'g2', 'g15', 'g1', 'g0'];
var FILTER_KEYS = ['year', 'term', 'grade'];

/** ม.1–3 = ม.ต้น, ม.4–6 = ม.ปลาย */
function levelOf(grade) {
  var m = String(grade || '').match(/^ม\.([1-6])$/);
  return m ? (Number(m[1]) <= 3 ? 'ม.ต้น' : 'ม.ปลาย') : '';
}

function n_(v) {
  var x = Number(v);
  return isNaN(x) ? 0 : x;
}

function pct_(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 10000) / 100 : null;
}

function sumKeys_(obj, keys) {
  return keys.reduce(function (s, k) { return s + n_(obj[k]); }, 0);
}

function isActiveFilter_(v) {
  return v !== undefined && v !== null && v !== '' && v !== 'all';
}

function filterGradeRows(rows, f) {
  f = f || {};
  return rows.filter(function (r) {
    if (isActiveFilter_(f.level) && levelOf(r.grade) !== f.level) return false;
    if (isActiveFilter_(f.subject) && String(r.subjectCode).trim().toUpperCase() !== String(f.subject).trim().toUpperCase()) return false;
    return FILTER_KEYS.every(function (k) {
      return !isActiveFilter_(f[k]) || String(r[k]) === String(f[k]);
    });
  });
}

function summarizeGrades(rows) {
  var counts = {};
  CONFIG.GRADE_KEYS.forEach(function (k) { counts[k] = 0; });
  rows.forEach(function (r) {
    CONFIG.GRADE_KEYS.forEach(function (k) { counts[k] += n_(r[k]); });
  });
  var students = sumKeys_(counts, CONFIG.GRADE_KEYS);
  var graded = sumKeys_(counts, GRADED_KEYS);
  var pass2 = sumKeys_(counts, PASS2_KEYS);
  var pass3 = sumKeys_(counts, PASS3_KEYS);
  return { students: students, graded: graded, pass2: pass2, pass3: pass3,
    pct2: pct_(pass2, graded), pct3: pct_(pass3, graded), counts: counts };
}

function termKey_(r) {
  return n_(r.year) * 10 + n_(r.term);
}

function gradeTrend(rows, f) {
  var filtered = filterGradeRows(rows, Object.assign({}, f, { year: '', term: '' }));
  var groups = {};
  filtered.forEach(function (r) {
    var k = termKey_(r);
    (groups[k] = groups[k] || []).push(r);
  });
  return Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).map(function (k) {
    var g = groups[k];
    return { label: g[0].term + '/' + g[0].year, year: n_(g[0].year), term: n_(g[0].term),
      pct2: summarizeGrades(g).pct2 };
  });
}

function gradeByRoom(rows) {
  var groups = {};
  rows.forEach(function (r) {
    var label = r.grade + '/' + r.room;
    (groups[label] = groups[label] || { grade: String(r.grade), room: n_(r.room), rows: [] }).rows.push(r);
  });
  return Object.keys(groups).map(function (k) { return groups[k]; })
    .sort(function (a, b) { return a.grade < b.grade ? -1 : a.grade > b.grade ? 1 : a.room - b.room; })
    .map(function (g) {
      var s = summarizeGrades(g.rows);
      return { label: g.grade + '/' + g.room, counts: s.counts, pct2: s.pct2 };
    });
}

function uniq_(arr) {
  var seen = {};
  return arr.filter(function (v) {
    if (v === '' || v === undefined || seen[v]) return false;
    seen[v] = true;
    return true;
  });
}

function gradeOptions(rows) {
  return {
    years: uniq_(rows.map(function (r) { return n_(r.year); })).sort(function (a, b) { return b - a; }),
    terms: uniq_(rows.map(function (r) { return n_(r.term); })).sort(),
    levels: uniq_(rows.map(function (r) { return levelOf(r.grade); })).sort(),
    grades: uniq_(rows.map(function (r) { return String(r.grade); })).sort(),
    subjects: subjectList_(rows),
  };
}

/** รหัสวิชาไม่ซ้ำ พร้อมชื่อวิชาล่าสุด (เรียงตามรหัส) */
function subjectList_(rows) {
  var latest = {};
  rows.forEach(function (r) {
    var code = String(r.subjectCode || '').trim();
    if (!code) return;
    var k = termKey_(r);
    if (!latest[code] || k >= latest[code].k) latest[code] = { k: k, name: String(r.subjectName || '') };
  });
  return Object.keys(latest).sort().map(function (c) { return { code: c, name: latest[c].name }; });
}

/** เติมปี/ภาคเรียนล่าสุดที่มีข้อมูล ถ้าผู้ใช้ไม่ได้เลือก */
function defaultGradeFilter_(rows, f) {
  var out = Object.assign({}, f || {});
  if (!isActiveFilter_(out.year)) {
    out.year = rows.reduce(function (m, r) { return Math.max(m, n_(r.year)); }, 0) || '';
  }
  if (!isActiveFilter_(out.term)) {
    out.term = rows.filter(function (r) { return String(r.year) === String(out.year); })
      .reduce(function (m, r) { return Math.max(m, n_(r.term)); }, 0) || '';
  }
  out.year = out.year === '' ? '' : n_(out.year);
  out.term = out.term === '' ? '' : n_(out.term);
  return out;
}

function apiAchievement(user, p) {
  p = p || {};
  var rows = dbList('GRADES');
  var filter = defaultGradeFilter_(rows, p.filter);
  var selected = filterGradeRows(rows, filter);
  var out = {
    options: gradeOptions(rows),
    filter: filter,
    summary: summarizeGrades(selected),
    trend: gradeTrend(rows, filter),
  };
  if (p.compare) {
    out.compareFilter = defaultGradeFilter_(rows, p.compare);
    out.compare = summarizeGrades(filterGradeRows(rows, out.compareFilter));
  }
  if (user.isSchool || user.isTeacher) out.rooms = gradeByRoom(selected);
  return out;
}

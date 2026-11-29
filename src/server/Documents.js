/**
 * คลังเอกสารวิชาการ: ค้นหา กรอง เพิ่ม แก้ ลบ
 */
var DOC_FILTER_KEYS = ['category', 'subject', 'grade', 'year', 'owner'];

function normText_(s) {
  return String(s === undefined || s === null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
}

function docHaystack_(d) {
  return normText_([d.title, d.category, d.subject, d.grade, d.year, d.ownerName].join(' '));
}

function time_(v) {
  var t = v ? new Date(v).getTime() : 0;
  return isNaN(t) ? 0 : t;
}

function searchDocuments(docs, p, counts) {
  p = p || {};
  counts = counts || {};
  var tokens = normText_(p.q).split(' ').filter(String);
  var out = docs.filter(function (d) {
    var hay = docHaystack_(d);
    if (!tokens.every(function (t) { return hay.indexOf(t) >= 0; })) return false;
    return DOC_FILTER_KEYS.every(function (k) {
      return !isActiveFilter_(p[k]) || String(d[k]) === String(p[k]);
    });
  });
  if (p.sort === 'popular') {
    out.sort(function (a, b) { return (counts[b.id] || 0) - (counts[a.id] || 0) || time_(b.createdAt) - time_(a.createdAt); });
  } else {
    out.sort(function (a, b) { return time_(b.createdAt) - time_(a.createdAt); });
  }
  return out;
}

function docFacets(docs) {
  var owners = {};
  docs.forEach(function (d) { if (d.owner) owners[d.owner] = d.ownerName || d.owner; });
  return {
    categories: uniq_(docs.map(function (d) { return String(d.category); })).sort(),
    subjects: uniq_(docs.map(function (d) { return String(d.subject); })).sort(),
    grades: uniq_(docs.map(function (d) { return String(d.grade); })).sort(),
    years: uniq_(docs.map(function (d) { return String(d.year); })).sort().reverse(),
    owners: Object.keys(owners).map(function (e) { return { email: e, name: owners[e] }; }),
  };
}

function userNames_() {
  var names = {};
  dbList('USERS').forEach(function (u) {
    var n = String(u.name || '').trim();
    if (n) names[normEmail_(u.email)] = n;
  });
  return names;
}

/** ชื่อที่แสดง: ถ้าไม่มีชื่อ ครูเห็นอีเมล บุคคลทั่วไปเห็นชื่อกลาง (ไม่เปิดเผยอีเมล) */
function displayName_(user, names, email) {
  var e = normEmail_(email);
  return names[e] || (user && user.isTeacher ? e : 'ครูกลุ่มสาระคณิตศาสตร์');
}

function decorateDocs_(user, docs) {
  var names = userNames_();
  return docs.map(function (d) {
    return Object.assign({}, d, {
      ownerName: displayName_(user, names, d.owner),
      canEdit: canEdit(user, d),
      createdAt: d.createdAt ? toIsoDate(d.createdAt) : '',
    });
  });
}

/** บุคคลทั่วไป: แทนอีเมลเจ้าของด้วยคีย์ทึบ และไม่ส่ง fileId */
function publicDoc_(user, d) {
  if (user.isTeacher) return d;
  return Object.assign({}, d, { owner: staffKey_(d.owner), fileId: '' });
}

function apiListDocuments(user, p) {
  var visible = decorateDocs_(user, filterVisible(user, dbList('DOCS'))).map(function (d) { return publicDoc_(user, d); });
  var items = searchDocuments(visible, p, openCounts());
  return { items: items, facets: docFacets(visible), total: visible.length };
}

function cleanVisibility_(v) {
  return v === CONFIG.VIS.PUBLIC ? CONFIG.VIS.PUBLIC : CONFIG.VIS.STAFF;
}

function cleanUrl_(u) {
  var s = String(u || '').trim();
  if (s && !/^https:\/\/[^\s]+$/i.test(s)) throw new Error('ลิงก์ต้องขึ้นต้นด้วย https://');
  return s;
}

function apiSaveDocument(user, p) {
  if (!String(p.title || '').trim() || !String(p.category || '').trim()) throw new Error('กรุณากรอกชื่อเอกสารและหมวด');
  p = Object.assign({}, p, { url: cleanUrl_(p.url) });
  var existing = null;
  if (p.id) {
    existing = dbList('DOCS').filter(function (d) { return String(d.id) === String(p.id); })[0];
    if (!existing) throw new Error('ไม่พบรายการ');
    if (!canEdit(user, existing)) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  }
  var doc = {
    title: String(p.title).trim(), category: String(p.category).trim(),
    subject: p.subject || '', grade: p.grade || '', term: p.term || '', year: p.year || '',
    visibility: cleanVisibility_(p.visibility),
    url: p.url || (existing ? existing.url : ''),
    fileId: existing ? existing.fileId : '',
  };
  if (p.upload) {
    var saved = saveUpload(p.upload, ['คลังเอกสาร', doc.category, String(doc.year || 'ไม่ระบุปี')]);
    doc.fileId = saved.fileId;
    doc.url = saved.url;
  } else if (p.url && existing && p.url !== existing.url) {
    doc.fileId = '';
  }
  if (!doc.url) throw new Error('กรุณาแนบไฟล์หรือใส่ลิงก์');
  if (doc.fileId && (!existing || p.upload || existing.visibility !== doc.visibility)) {
    applySharing(doc.fileId, doc.visibility);
  }
  var result;
  if (existing) {
    result = dbUpdate('DOCS', existing.id, doc);
    logAction(user, 'update', 'DOCS', existing.id);
  } else {
    result = dbInsert('DOCS', Object.assign(doc, { owner: user.email, createdAt: new Date() }));
    logAction(user, 'create', 'DOCS', result.id);
  }
  return result;
}

function apiDeleteDocument(user, p) {
  var existing = dbList('DOCS').filter(function (d) { return String(d.id) === String(p.id); })[0];
  if (!existing) throw new Error('ไม่พบรายการ');
  if (!canEdit(user, existing)) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');
  dbDelete('DOCS', existing.id);
  logAction(user, 'delete', 'DOCS', existing.id);
}

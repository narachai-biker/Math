/**
 * ข่าวและประกาศ — ครูโพสต์ได้ทันที, ปักหมุดได้เฉพาะแอดมิน (หมดอายุตาม "ปักหมุดถึง")
 */
function isPinnedNow_(n, today) {
  if (!truthy_(n.pinned)) return false;
  var until = isoOrBlank_(n.pinnedUntil);
  return !until || until >= toIsoDate(today || new Date());
}

function newsView_(user, n, names) {
  return Object.assign({}, n, {
    author: emailFor_(user, n.author),
    authorName: names[normEmail_(n.author)] || 'ครูกลุ่มสาระคณิตศาสตร์',
    canEdit: canEdit(user, n, 'author'),
    isPinned: isPinnedNow_(n),
    pinned: truthy_(n.pinned),
    pinnedUntil: isoOrBlank_(n.pinnedUntil),
    coverFileId: user.isTeacher ? n.coverFileId : '',
    createdAt: n.createdAt ? toIsoDate(n.createdAt) : '',
    updatedAt: n.updatedAt ? toIsoDate(n.updatedAt) : '',
  });
}

function apiListNews(user, p) {
  p = p || {};
  var names = userNames_();
  var tokens = normText_(p.q).split(' ').filter(String);
  var items = filterVisible(user, dbList('NEWS'))
    .filter(function (n) { return !isActiveFilter_(p.category) || n.category === p.category; })
    .filter(function (n) {
      var hay = normText_(n.title + ' ' + n.body + ' ' + n.category);
      return tokens.every(function (t) { return hay.indexOf(t) >= 0; });
    })
    .map(function (n) { return newsView_(user, n, names); })
    .sort(function (a, b) {
      return (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0) || time_(b.createdAt) - time_(a.createdAt);
    });
  var limited = p.limit ? items.slice(0, Number(p.limit)) : items;
  return { items: limited, pinned: items.filter(function (n) { return n.isPinned; }), total: items.length };
}

function apiGetNews(user, p) {
  var n = dbList('NEWS').filter(function (x) { return String(x.id) === String(p.id); })[0];
  if (!n || !canView(user, n)) throw new Error('ไม่พบข่าว');
  return newsView_(user, n, userNames_());
}

function apiSaveNews(user, p) {
  var cur = p.id ? findRow_('NEWS', p.id) : null;
  if (cur) requireEdit_(user, cur, 'author');
  var row = {
    title: requireText_(p.title, 'กรุณากรอกหัวข้อข่าว'),
    body: String(p.body || ''),
    category: requireIn_(p.category, CONFIG.LISTS.NEWS_CATEGORIES, 'กรุณาเลือกหมวดข่าว'),
    visibility: cleanVisibility_(p.visibility),
  };
  if (user.isAdmin && p.pinned !== undefined) {
    row.pinned = truthy_(p.pinned);
    row.pinnedUntil = row.pinned && p.pinnedUntil ? parseIsoDate(p.pinnedUntil) || '' : '';
  } else if (!cur) {
    row.pinned = false;
    row.pinnedUntil = '';
  }
  var oldCover = '';
  if (p.cover) {
    validateImage_(p.cover);
    var saved = saveUpload(p.cover, ['ข่าว']);
    row.coverFileId = saved.fileId;
    row.coverUrl = thumbUrl_(saved.fileId, 1600);
    oldCover = cur ? cur.coverFileId : '';
  }
  var coverId = row.coverFileId || (cur && cur.coverFileId);
  if (coverId && (p.cover || !cur || cur.visibility !== row.visibility)) applySharing(coverId, row.visibility);
  var result;
  if (cur) {
    result = dbUpdate('NEWS', cur.id, Object.assign(row, { updatedAt: new Date() }));
    logAction(user, 'update', 'NEWS', cur.id);
  } else {
    result = dbInsert('NEWS', Object.assign(row, { author: user.email, createdAt: new Date(), updatedAt: '' }));
    logAction(user, 'create', 'NEWS', result.id);
  }
  trashQuietly_(oldCover);
  return newsView_(user, result, userNames_());
}

function apiDeleteNews(user, p) {
  var cur = findRow_('NEWS', p.id);
  requireEdit_(user, cur, 'author');
  dbDelete('NEWS', cur.id);
  trashQuietly_(cur.coverFileId);
  logAction(user, 'delete', 'NEWS', cur.id);
}

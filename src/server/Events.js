/**
 * ปฏิทินกิจกรรม (กรอกผ่านหน้าเว็บ)
 */
function eventView_(user, e) {
  var start = isoOrBlank_(e.startDate);
  return Object.assign({}, e, {
    startDate: start,
    endDate: isoOrBlank_(e.endDate) || start,
    createdBy: emailFor_(user, e.createdBy),
    canEdit: canEdit(user, e, 'createdBy'),
    createdAt: e.createdAt ? toIsoDate(e.createdAt) : '',
  });
}

function visibleEvents_(user) {
  return filterVisible(user, dbList('EVENTS')).map(function (e) { return eventView_(user, e); })
    .filter(function (e) { return e.startDate; });
}

function apiListEvents(user, p) {
  p = p || {};
  var from = String(p.from || '0000-01-01');
  var to = String(p.to || '9999-12-31');
  return visibleEvents_(user).filter(function (e) {
    return e.startDate <= to && e.endDate >= from && (!isActiveFilter_(p.type) || e.type === p.type);
  }).sort(function (a, b) { return a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0; });
}

function apiUpcomingEvents(user, p) {
  var today = toIsoDate(new Date());
  return apiListEvents(user, { from: today }).slice(0, Number((p && p.limit) || 5));
}

function apiSaveEvent(user, p) {
  var cur = p.id ? findRow_('EVENTS', p.id) : null;
  if (cur) requireEdit_(user, cur, 'createdBy');
  var start = parseIsoDate(p.startDate);
  if (!start) throw new Error('กรุณาระบุวันเริ่ม');
  var end = parseIsoDate(p.endDate) || start;
  checkDates_(start, end);
  var row = {
    title: requireText_(p.title, 'กรุณากรอกชื่อกิจกรรม'),
    type: requireIn_(p.type, CONFIG.LISTS.EVENT_TYPES, 'กรุณาเลือกประเภทกิจกรรม'),
    startDate: start, endDate: end,
    time: String(p.time || '').trim(), place: String(p.place || '').trim(), detail: String(p.detail || '').trim(),
    visibility: cleanVisibility_(p.visibility),
  };
  var r;
  if (cur) {
    r = dbUpdate('EVENTS', cur.id, row);
    logAction(user, 'update', 'EVENTS', cur.id);
  } else {
    r = dbInsert('EVENTS', Object.assign(row, { createdBy: user.email, createdAt: new Date() }));
    logAction(user, 'create', 'EVENTS', r.id);
  }
  return eventView_(user, r);
}

function apiDeleteEvent(user, p) {
  var cur = findRow_('EVENTS', p.id);
  requireEdit_(user, cur, 'createdBy');
  dbDelete('EVENTS', cur.id);
  logAction(user, 'delete', 'EVENTS', cur.id);
}

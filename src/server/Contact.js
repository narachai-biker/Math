/**
 * ติดต่อ/ถาม-ตอบ: ทุกคนส่งข้อความได้ (ไม่ส่งอีเมล) → กล่องข้อความบนเว็บ (หัวหน้า/แอดมิน) → FAQ
 */
var CONTACT_MAX_PER_HOUR = 30;
var CONTACT_MAX_CHARS = 2000;

function countNewMessages_() {
  try { return dbList('MESSAGES').filter(function (m) { return m.status !== 'ตอบแล้ว'; }).length; } catch (e) { return 0; }
}

function apiContactInfo(user) {
  var names = userNames_();
  var topics = dbList('CONTACTS').filter(function (c) { return String(c.topic).trim(); })
    .sort(function (a, b) { return (Number(a.order) || 999) - (Number(b.order) || 999); })
    .map(function (c) { return { topic: String(c.topic), name: c.email ? displayName_({ isTeacher: false }, names, c.email) : '' }; });
  var faq = dbList('MESSAGES').filter(function (m) { return truthy_(m.showInFaq) && String(m.answer || '').trim(); })
    .sort(function (a, b) { return time_(b.answeredAt) - time_(a.answeredAt); })
    .map(function (m) { return { q: String(m.message), a: String(m.answer) }; });
  return { topics: topics, faq: faq };
}

function apiSubmitContact(user, p) {
  if (String(p.website || '').trim()) throw new Error('ส่งไม่สำเร็จ');
  var message = requireText_(p.message, 'กรุณากรอกข้อความ');
  if (message.length > CONTACT_MAX_CHARS) throw new Error('ข้อความยาวเกิน ' + CONTACT_MAX_CHARS + ' ตัวอักษร');
  var cache = CacheService.getScriptCache();
  var key = 'contact:' + toIsoDate(new Date()) + ':' + new Date().getUTCHours();
  return withLock(function () {
    var n = Number(cache.get(key) || 0);
    if (n >= CONTACT_MAX_PER_HOUR) throw new Error('มีผู้ส่งข้อความจำนวนมาก กรุณาลองใหม่ภายหลัง');
    cache.put(key, String(n + 1), 3600);
    dbInsert('MESSAGES', {
      name: String(p.name || '').trim().slice(0, 100), contact: String(p.contact || '').trim().slice(0, 150),
      topic: String(p.topic || 'สอบถามทั่วไป').trim().slice(0, 100), message: message, status: 'ใหม่',
      answer: '', showInFaq: false, answeredBy: '', createdAt: new Date(), answeredAt: '',
    });
    return { ok: true };
  });
}

function requireInbox_(user) {
  if (!isHead(user)) throw new Error('ไม่มีสิทธิ์: กล่องข้อความสำหรับหัวหน้ากลุ่มสาระหรือแอดมิน');
}

function apiInbox(user, p) {
  requireInbox_(user);
  var names = userNames_();
  var items = dbList('MESSAGES').filter(function (m) { return !p || !isActiveFilter_(p.status) || m.status === p.status; })
    .map(function (m) {
      return Object.assign({}, m, { showInFaq: truthy_(m.showInFaq), createdAt: m.createdAt ? toIsoDate(m.createdAt) : '',
        answeredAt: m.answeredAt ? toIsoDate(m.answeredAt) : '', answeredByName: m.answeredBy ? displayName_(user, names, m.answeredBy) : '' });
    })
    .sort(function (a, b) { return (a.status === 'ใหม่' ? 0 : 1) - (b.status === 'ใหม่' ? 0 : 1) || time_(b.createdAt) - time_(a.createdAt); });
  return { items: items, newCount: countNewMessages_() };
}

function apiAnswerMessage(user, p) {
  requireInbox_(user);
  var m = findRow_('MESSAGES', p.id);
  var r = dbUpdate('MESSAGES', m.id, { answer: String(p.answer || '').trim(), showInFaq: truthy_(p.showInFaq),
    status: 'ตอบแล้ว', answeredBy: user.email, answeredAt: new Date() });
  logAction(user, 'update', 'MESSAGES', m.id);
  return r;
}

function apiDeleteMessage(user, p) {
  requireInbox_(user);
  var m = findRow_('MESSAGES', p.id);
  dbDelete('MESSAGES', m.id);
  logAction(user, 'delete', 'MESSAGES', m.id);
}

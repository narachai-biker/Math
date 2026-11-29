const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }, { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const img = () => ({ name: 'cover.jpg', mimeType: 'image/jpeg', base64: Buffer.from('jpg').toString('base64') });
const news = (o) => Object.assign({ title: 'แข่งขันคณิตคิดเร็ว', body: 'รายละเอียด', category: 'แข่งขัน', visibility: 'สาธารณะ' }, o);
const iso = (d) => d.toISOString().slice(0, 10);
const day = (offset) => iso(new Date(Date.now() + 7 * 3600e3 + offset * 86400e3));

test('create, read, update and delete news with owner/admin rules', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const n = S.apiSaveNews(A, news());
  assert.equal(n.authorName, 'ครู A');
  assert.equal(S.apiGetNews(as(S, ''), { id: n.id }).title, 'แข่งขันคณิตคิดเร็ว');
  assert.throws(() => S.apiSaveNews(as(S, 'b@smschool.ac.th'), news({ id: n.id, title: 'x' })), /ไม่มีสิทธิ์แก้ไขรายการนี้/);
  assert.equal(S.apiSaveNews(as(S, 'narachai@smschool.ac.th'), news({ id: n.id, title: 'แก้โดยแอดมิน' })).title, 'แก้โดยแอดมิน');
  assert.throws(() => S.apiDeleteNews(as(S, 'b@smschool.ac.th'), { id: n.id }), /ไม่มีสิทธิ์/);
  S.apiDeleteNews(A, { id: n.id });
  assert.equal(S.apiListNews(as(S, ''), {}).items.length, 0);
});

test('validation: title, category', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  assert.throws(() => S.apiSaveNews(A, news({ title: ' ' })), /กรุณากรอกหัวข้อ/);
  assert.throws(() => S.apiSaveNews(A, news({ category: 'อื่น' })), /กรุณาเลือกหมวด/);
});

test('only admin can pin; teacher pin requests are ignored and preserved', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const n = S.apiSaveNews(A, news({ pinned: true }));
  assert.equal(n.isPinned, false);
  S.apiSaveNews(as(S, 'narachai@smschool.ac.th'), news({ id: n.id, pinned: true, pinnedUntil: '' }));
  const again = S.apiSaveNews(A, news({ id: n.id, title: 'ครูแก้ชื่อ', pinned: false }));
  assert.equal(again.isPinned, true, 'teacher edit keeps admin pin');
  assert.equal(S.apiListNews(as(S, ''), {}).pinned.length, 1);
});

test('pins expire after pinnedUntil', () => {
  const S = ready();
  const admin = as(S, 'narachai@smschool.ac.th');
  S.apiSaveNews(admin, news({ title: 'หมดแล้ว', pinned: true, pinnedUntil: day(-1) }));
  S.apiSaveNews(admin, news({ title: 'ถึงวันนี้', pinned: true, pinnedUntil: day(0) }));
  const l = S.apiListNews(as(S, ''), {});
  assert.deepEqual(Array.from(l.pinned).map((x) => x.title), ['ถึงวันนี้']);
  assert.equal(l.items[0].title, 'ถึงวันนี้', 'pinned first');
});

test('public list hides staff-only news and author emails; category filter', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveNews(A, news());
  S.apiSaveNews(A, news({ title: 'ภายใน', category: 'ประกาศ', visibility: 'เฉพาะครู' }));
  const pub = S.apiListNews(as(S, ''), {});
  assert.equal(pub.items.length, 1);
  assert.ok(!JSON.stringify(pub).includes('@smschool.ac.th'));
  assert.equal(S.apiListNews(A, { category: 'ประกาศ' }).items.length, 1);
  assert.throws(() => S.apiGetNews(as(S, ''), { id: S.apiListNews(A, { category: 'ประกาศ' }).items[0].id }), /ไม่พบข่าว/);
});

test('cover image saved under ข่าว and shared per visibility; replaced cover trashed', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const n = S.apiSaveNews(A, news({ cover: img() }));
  const rec = S.__drive.items.get(n.coverFileId);
  assert.equal(S.__drive.items.get(rec.parent).name, 'ข่าว');
  assert.equal(rec.sharing.access, 'ANYONE_WITH_LINK');
  assert.match(n.coverUrl, /thumbnail\?id=.+&sz=w1600/);
  const m = S.apiSaveNews(A, news({ id: n.id, cover: img() }));
  assert.equal(S.__drive.items.get(n.coverFileId).trashed, true);
  assert.notEqual(m.coverFileId, n.coverFileId);
  assert.throws(() => S.apiSaveNews(A, news({ cover: { name: 'x.pdf', mimeType: 'application/pdf', base64: 'AA==' } })), /กรุณาเลือกไฟล์รูปภาพ/);
});

test('formula-like body is stored as text', () => {
  const S = ready();
  const n = S.apiSaveNews(as(S, 'a@smschool.ac.th'), news({ body: '=IMPORTDATA("https://x")' }));
  assert.equal(S.apiGetNews(as(S, ''), { id: n.id }).body, '=IMPORTDATA("https://x")');
});

test('routes', () => {
  const S = ready();
  S.__setEmail('');
  assert.equal(S.api('news.list', {}).ok, true);
  assert.equal(S.api('news.save', news()).ok, false);
  S.__setEmail('a@smschool.ac.th');
  assert.equal(S.api('news.save', news()).ok, true);
});

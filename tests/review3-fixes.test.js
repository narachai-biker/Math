// Regression tests for the phase-2 final review
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready(driveItems) {
  const S = loadServer({ email: 'narachai@smschool.ac.th', driveItems: driveItems || [] });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: '', role: 'ครู' }, { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = () => ({ name: 'c.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });
const jpg = () => ({ name: 'p.jpg', mimeType: 'image/jpeg', base64: Buffer.from('jpg').toString('base64') });
const award = (o) => Object.assign({ title: 'ทอง', competition: 'c', level: 'โรงเรียน', recipientType: 'นักเรียน', recipients: 'ด.ช.ก',
  advisors: ['b@smschool.ac.th'], date: '2026-06-01', visibility: 'สาธารณะ' }, o);

test('C1: doGet passes a safe id so shared news/album links open the item', () => {
  const S = ready();
  S.doGet({ parameter: { page: 'news', id: 'ab12cd34' } });
  let ev = S.__html.filter((c) => c[0] === 'evaluate').pop()[1];
  assert.equal(ev.page, 'news');
  assert.equal(ev.id, 'ab12cd34');
  S.doGet({ parameter: { page: 'news', id: '"><script>' } });
  ev = S.__html.filter((c) => c[0] === 'evaluate').pop()[1];
  assert.equal(ev.id, '');
});

test('I2: teacher without a name never shows an email publicly (news, works, awards)', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  S.apiSaveNews(A, { title: 'ข่าว', body: '', category: 'กิจกรรม', visibility: 'สาธารณะ' });
  S.apiSaveWork(A, { title: 'ผลงาน', type: 'นวัตกรรม', year: 2569, url: 'https://x.example', visibility: 'สาธารณะ' });
  S.apiSaveAward(A, award({ advisors: ['a@smschool.ac.th'] }));
  const pub = as(S, '');
  for (const payload of [S.apiListNews(pub, {}), S.apiListWorks(pub, {}), S.apiListAwards(pub, {})]) {
    assert.ok(!JSON.stringify(payload).includes('@smschool'), JSON.stringify(payload).slice(0, 200));
  }
});

test('I3: an advisor who left the department is not shown by email', () => {
  const S = ready();
  S.apiSaveAward(as(S, 'b@smschool.ac.th'), award());
  S.dbDeleteWhere('USERS', (u) => u.email === 'b@smschool.ac.th');
  const a = S.apiListAwards(as(S, ''), {})[0];
  assert.ok(!JSON.stringify(a).includes('@smschool'));
});

test('M12: editing an award keeps an advisor who has since left', () => {
  const S = ready();
  const saved = S.apiSaveAward(as(S, 'narachai@smschool.ac.th'), award());
  S.dbDeleteWhere('USERS', (u) => u.email === 'b@smschool.ac.th');
  const r = S.apiSaveAward(as(S, 'narachai@smschool.ac.th'), award({ id: saved.id, title: 'ทอง (แก้)', advisors: ['b@smschool.ac.th'] }));
  assert.equal(r.title, 'ทอง (แก้)');
});

test('I4: changing visibility re-shares work and award files and album photos', () => {
  const S = ready();
  const B = as(S, 'b@smschool.ac.th');
  const w = S.apiSaveWork(B, { title: 'w', type: 'นวัตกรรม', year: 2569, upload: pdf(), visibility: 'เฉพาะครู' });
  const wf = S.dbList('WORKS')[0].fileId;
  assert.equal(S.__drive.items.get(wf).sharing.access, 'DOMAIN_WITH_LINK');
  S.apiSaveWork(B, { id: w.id, title: 'w', type: 'นวัตกรรม', year: 2569, visibility: 'สาธารณะ' });
  assert.equal(S.__drive.items.get(wf).sharing.access, 'ANYONE_WITH_LINK');

  const a = S.apiSaveAward(B, award({ upload: pdf(), visibility: 'สาธารณะ' }));
  const af = S.dbList('AWARDS')[0].fileId;
  S.apiSaveAward(B, award({ id: a.id, visibility: 'เฉพาะครู' }));
  assert.equal(S.__drive.items.get(af).sharing.access, 'DOMAIN_WITH_LINK');

  const al = S.apiSaveAlbum(B, { title: 'อัลบั้ม', date: '2026-06-01', visibility: 'เฉพาะครู' });
  const ph = S.apiAddAlbumPhoto(B, { albumId: al.id, photo: jpg() });
  S.apiSaveAlbum(B, { id: al.id, title: 'อัลบั้ม', date: '2026-06-01', visibility: 'สาธารณะ' });
  assert.equal(S.__drive.items.get(ph.id).sharing.access, 'ANYONE_WITH_LINK');
});

test('I5: linking a folder the admin cannot open, or a file link, is rejected', () => {
  const S = ready([{ id: 'aFileNotFolder1', type: 'file', name: 'x.jpg', parent: 'root', mimeType: 'image/jpeg' }]);
  const B = as(S, 'b@smschool.ac.th');
  assert.throws(() => S.apiSaveAlbum(B, { title: 'x', date: '2026-06-01', folderUrl: 'https://drive.google.com/drive/folders/doesNotExist123', visibility: 'สาธารณะ' }),
    /เปิดโฟลเดอร์นี้ไม่ได้/);
  assert.throws(() => S.apiSaveAlbum(B, { title: 'x', date: '2026-06-01', folderUrl: 'https://drive.google.com/file/d/aFileNotFolder1/view', visibility: 'สาธารณะ' }),
    /เปิดโฟลเดอร์นี้ไม่ได้/);
});

test('I6: album list is served from cache on later calls (no Drive listing per album)', () => {
  const S = ready();
  const B = as(S, 'b@smschool.ac.th');
  const al = S.apiSaveAlbum(B, { title: 'อัลบั้ม', date: '2026-06-01', visibility: 'สาธารณะ' });
  S.apiAddAlbumPhoto(B, { albumId: al.id, photo: jpg() });
  S.apiListAlbums(as(S, ''));
  let listings = 0;
  const orig = S.DriveApp.getFolderById;
  S.DriveApp.getFolderById = (id) => { listings++; return orig(id); };
  const l = S.apiListAlbums(as(S, ''));
  assert.equal(l[0].photoCount, 1);
  assert.equal(listings, 0);
});

test('I9: two albums with the same title and date get separate folders', () => {
  const S = ready();
  const B = as(S, 'b@smschool.ac.th');
  const a1 = S.apiSaveAlbum(B, { title: 'ซ้ำ', date: '2026-06-01', visibility: 'สาธารณะ' });
  const a2 = S.apiSaveAlbum(B, { title: 'ซ้ำ', date: '2026-06-01', visibility: 'สาธารณะ' });
  assert.notEqual(a1.folderId, a2.folderId);
});

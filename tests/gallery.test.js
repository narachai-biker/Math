const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready(driveItems) {
  const S = loadServer({ email: 'narachai@smschool.ac.th', driveItems: driveItems || [] });
  S.setup();
  S.dbInsertMany('USERS', [{ email: 'a@smschool.ac.th', name: 'ครู A', role: 'ครู' }, { email: 'b@smschool.ac.th', name: 'ครู B', role: 'ครู' }]);
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const album = (o) => Object.assign({ title: 'ค่ายคณิต', date: '2026-01-08', description: 'ภาพกิจกรรม', visibility: 'สาธารณะ' }, o);
const jpg = (n) => ({ name: (n || 'p') + '.jpg', mimeType: 'image/jpeg', base64: Buffer.from('jpg').toString('base64') });

test('album from a Drive folder lists only images, sorted by name', () => {
  const S = ready([
    { id: 'campFolder01', type: 'folder', name: 'ค่าย', parent: 'root' },
    { id: 'img2', type: 'file', name: 'b.jpg', parent: 'campFolder01', mimeType: 'image/jpeg' },
    { id: 'img1', type: 'file', name: 'a.png', parent: 'campFolder01', mimeType: 'image/png' },
    { id: 'doc1', type: 'file', name: 'รายงาน.pdf', parent: 'campFolder01', mimeType: 'application/pdf' },
    { id: 'sub1', type: 'folder', name: 'ย่อย', parent: 'campFolder01' },
    { id: 'img3', type: 'file', name: 'c.jpg', parent: 'sub1', mimeType: 'image/jpeg' },
  ]);
  const a = S.apiSaveAlbum(as(S, 'a@smschool.ac.th'), album({ folderUrl: 'https://drive.google.com/drive/folders/campFolder01' }));
  const g = S.apiGetAlbum(as(S, ''), { id: a.id });
  assert.deepEqual(Array.from(g.photos).map((p) => p.id), ['img1', 'img2']);
  assert.match(g.photos[0].thumb, /thumbnail\?id=img1&sz=w400/);
  assert.match(g.photos[0].large, /sz=w1600/);
  const l = S.apiListAlbums(as(S, ''));
  assert.equal(l[0].photoCount, 2);
  assert.match(l[0].cover, /img1/);
});

test('large folders are capped at 200 photos', () => {
  const items = [{ id: 'bigFolder001', type: 'folder', name: 'big', parent: 'root' }];
  for (let i = 0; i < 250; i++) items.push({ id: 'p' + i, type: 'file', name: String(i).padStart(3, '0') + '.jpg', parent: 'bigFolder001', mimeType: 'image/jpeg' });
  const S = ready(items);
  const a = S.apiSaveAlbum(as(S, 'a@smschool.ac.th'), album({ folderUrl: 'bigFolder001' }));
  assert.equal(S.apiGetAlbum(as(S, ''), { id: a.id }).photos.length, 200);
});

test('album without a folder gets its own folder; uploads must be images; owner only', () => {
  const S = ready();
  const A = as(S, 'a@smschool.ac.th');
  const a = S.apiSaveAlbum(A, album());
  const folder = S.__drive.items.get(a.folderId);
  assert.equal(folder.name, 'ค่ายคณิต (8 ม.ค. 69)');
  assert.equal(S.__drive.items.get(folder.parent).name, 'แกลเลอรี');
  const ph = S.apiAddAlbumPhoto(A, { albumId: a.id, photo: jpg('x') });
  assert.match(ph.thumb, /thumbnail/);
  assert.equal(S.__drive.items.get(ph.id).sharing.access, 'ANYONE_WITH_LINK');
  assert.equal(S.apiGetAlbum(A, { id: a.id }).photos.length, 1);
  assert.throws(() => S.apiAddAlbumPhoto(A, { albumId: a.id, photo: { name: 'x.pdf', mimeType: 'application/pdf', base64: 'AA==' } }), /กรุณาเลือกไฟล์รูปภาพ/);
  assert.throws(() => S.apiAddAlbumPhoto(as(S, 'b@smschool.ac.th'), { albumId: a.id, photo: jpg() }), /ไม่มีสิทธิ์/);
});

test('videos become embeddable urls', () => {
  const S = ready();
  assert.equal(S.videoEmbed_('https://www.youtube.com/watch?v=abcDEF12345&t=3'), 'https://www.youtube.com/embed/abcDEF12345');
  assert.equal(S.videoEmbed_('https://youtu.be/abcDEF12345'), 'https://www.youtube.com/embed/abcDEF12345');
  assert.equal(S.videoEmbed_('https://youtube.com/shorts/abcDEF12345'), 'https://www.youtube.com/embed/abcDEF12345');
  assert.equal(S.videoEmbed_('https://drive.google.com/file/d/vid123456789/view'), 'https://drive.google.com/file/d/vid123456789/preview');
  assert.equal(S.videoEmbed_('https://example.com/x'), '');
  const a = S.apiSaveAlbum(as(S, 'a@smschool.ac.th'), album({ videos: 'https://youtu.be/abcDEF12345\n\nhttps://example.com/x' }));
  const g = S.apiGetAlbum(as(S, ''), { id: a.id });
  assert.equal(g.videos.length, 1);
  assert.equal(g.videos[0].embed, 'https://www.youtube.com/embed/abcDEF12345');
});

test('staff-only albums hidden from the public; edit rules; delete', () => {
  const S = ready();
  const a = S.apiSaveAlbum(as(S, 'a@smschool.ac.th'), album({ visibility: 'เฉพาะครู' }));
  assert.equal(S.apiListAlbums(as(S, '')).length, 0);
  assert.throws(() => S.apiGetAlbum(as(S, ''), { id: a.id }), /ไม่พบอัลบั้ม/);
  assert.throws(() => S.apiSaveAlbum(as(S, 'b@smschool.ac.th'), album({ id: a.id })), /ไม่มีสิทธิ์/);
  S.apiDeleteAlbum(as(S, 'narachai@smschool.ac.th'), { id: a.id });
  assert.equal(S.apiListAlbums(as(S, 'a@smschool.ac.th')).length, 0);
});

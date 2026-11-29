/**
 * แกลเลอรี: อัลบั้ม = โฟลเดอร์รูปใน Drive (ลิงก์เดิม หรือโฟลเดอร์ที่ระบบสร้างให้) + วิดีโอฝัง
 */
var ALBUM_MAX_PHOTOS = 200;
var ALBUM_CACHE_SECONDS = 600;

function videoEmbed_(url) {
  var s = String(url || '').trim();
  var m = s.match(/youtube\.com\/watch\?(?:.*&)?v=([A-Za-z0-9_-]{6,})/) || s.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/) ||
    s.match(/youtube\.com\/(?:shorts|embed)\/([A-Za-z0-9_-]{6,})/);
  if (m) return 'https://www.youtube.com/embed/' + m[1];
  m = s.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
  return m ? 'https://drive.google.com/file/d/' + m[1] + '/preview' : '';
}

function albumPhotos_(album) {
  if (!album.folderId) return [];
  var cache = CacheService.getScriptCache();
  var key = 'album:' + album.id;
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var files = [];
  try {
    var it = DriveApp.getFolderById(album.folderId).getFiles();
    while (it.hasNext()) {
      var f = it.next();
      if (/^image\//.test(f.getMimeType())) files.push({ id: f.getId(), name: f.getName() });
    }
  } catch (e) {
    return [];
  }
  files.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  var photos = files.slice(0, ALBUM_MAX_PHOTOS).map(function (f) {
    return { id: f.id, thumb: thumbUrl_(f.id, 400), large: thumbUrl_(f.id, 1600) };
  });
  try { cache.put(key, JSON.stringify(photos), ALBUM_CACHE_SECONDS); } catch (e) { /* ใหญ่เกินแคช */ }
  return photos;
}

function albumView_(user, a) {
  var photos = albumPhotos_(a);
  return {
    id: a.id, title: a.title, date: isoOrBlank_(a.date), description: a.description || '', visibility: a.visibility,
    photoCount: photos.length, cover: photos.length ? photos[0].thumb : '',
    folderId: user.isTeacher ? a.folderId : '', videos: String(a.videos || ''),
    canEdit: canEdit(user, a, 'createdBy'),
  };
}

function apiListAlbums(user) {
  return filterVisible(user, dbList('ALBUMS')).map(function (a) { return albumView_(user, a); })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
}

function apiGetAlbum(user, p) {
  var a = dbList('ALBUMS').filter(function (x) { return String(x.id) === String(p.id); })[0];
  if (!a || !canView(user, a)) throw new Error('ไม่พบอัลบั้ม');
  var videos = String(a.videos || '').split(/\s+/).filter(String).map(function (u) { return { url: u, embed: videoEmbed_(u) }; })
    .filter(function (v) { return v.embed; });
  return { album: albumView_(user, a), photos: albumPhotos_(a), videos: videos };
}

function apiSaveAlbum(user, p) {
  var cur = p.id ? findRow_('ALBUMS', p.id) : null;
  if (cur) requireEdit_(user, cur, 'createdBy');
  var date = parseIsoDate(p.date);
  if (!date) throw new Error('กรุณาระบุวันที่');
  var row = {
    title: requireText_(p.title, 'กรุณากรอกชื่ออัลบั้ม'), date: date, description: String(p.description || '').trim(),
    videos: String(p.videos || '').split(/\s+/).filter(function (u) { return /^https:\/\//i.test(u); }).join('\n'),
    visibility: cleanVisibility_(p.visibility),
  };
  if (p.folderUrl) row.folderId = extractDriveId(p.folderUrl);
  else if (!cur || !cur.folderId) {
    row.folderId = ensureFolderPath(['แกลเลอรี', row.title + ' (' + formatThaiShort(date) + ')']).getId();
  }
  var r;
  if (cur) {
    r = dbUpdate('ALBUMS', cur.id, row);
    CacheService.getScriptCache().remove('album:' + cur.id);
    logAction(user, 'update', 'ALBUMS', cur.id);
  } else {
    r = dbInsert('ALBUMS', Object.assign(row, { createdBy: user.email, createdAt: new Date() }));
    logAction(user, 'create', 'ALBUMS', r.id);
  }
  return Object.assign(albumView_(user, r), { folderId: r.folderId });
}

function apiAddAlbumPhoto(user, p) {
  var a = findRow_('ALBUMS', p.albumId, 'ไม่พบอัลบั้ม');
  requireEdit_(user, a, 'createdBy');
  validateImage_(p.photo);
  var saved = saveUploadToFolder_(p.photo, DriveApp.getFolderById(a.folderId));
  applySharing(saved.fileId, a.visibility);
  CacheService.getScriptCache().remove('album:' + a.id);
  return { id: saved.fileId, thumb: thumbUrl_(saved.fileId, 400) };
}

function apiDeleteAlbum(user, p) {
  var a = findRow_('ALBUMS', p.id, 'ไม่พบอัลบั้ม');
  requireEdit_(user, a, 'createdBy');
  dbDelete('ALBUMS', a.id);
  logAction(user, 'delete', 'ALBUMS', a.id);
}

/**
 * แกลเลอรี: อัลบั้ม = โฟลเดอร์รูปใน Drive (ลิงก์เดิม หรือโฟลเดอร์ที่ระบบสร้างให้) + วิดีโอฝัง
 */
var ALBUM_MAX_PHOTOS = 200;
var ALBUM_CACHE_SECONDS = 3600;
var ALBUM_SCAN_LIMIT = 1000; // ไฟล์ที่อ่านสูงสุดต่อโฟลเดอร์ (กันหน้าแกลเลอรีช้า)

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
    var scanned = 0;
    while (it.hasNext() && scanned++ < ALBUM_SCAN_LIMIT) {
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
  if (p.folderUrl) {
    row.folderId = extractDriveId(p.folderUrl);
    try {
      DriveApp.getFolderById(row.folderId).getName();
    } catch (e) {
      throw new Error('เปิดโฟลเดอร์นี้ไม่ได้ กรุณาวางลิงก์โฟลเดอร์ (ไม่ใช่ลิงก์ไฟล์) และแชร์โฟลเดอร์ให้บัญชีผู้ดูแลเว็บก่อน');
    }
  } else if (!cur || !cur.folderId) {
    // โฟลเดอร์ใหม่ทุกครั้ง: อัลบั้มชื่อซ้ำจะไม่ปนกัน
    row.folderId = ensureFolderPath(['แกลเลอรี']).createFolder(row.title + ' (' + formatThaiShort(date) + ')').getId();
  }
  var r;
  if (cur) {
    if (cur.visibility !== row.visibility && !p.folderUrl) resyncAlbumPhotos_(cur, row.visibility);
    r = dbUpdate('ALBUMS', cur.id, row);
    CacheService.getScriptCache().remove('album:' + cur.id);
    logAction(user, 'update', 'ALBUMS', cur.id);
  } else {
    r = dbInsert('ALBUMS', Object.assign(row, { createdBy: user.email, createdAt: new Date() }));
    logAction(user, 'create', 'ALBUMS', r.id);
  }
  return Object.assign(albumView_(user, r), { folderId: r.folderId });
}

/** เปลี่ยนการมองเห็นอัลบั้ม: แชร์รูปในโฟลเดอร์ใหม่ทุกรูป (เฉพาะรูปที่ระบบแชร์ได้) */
function resyncAlbumPhotos_(album, visibility) {
  albumPhotos_(album).forEach(function (ph) {
    try { applySharing(ph.id, visibility); } catch (e) { console.warn('resyncAlbumPhotos_: ' + e.message); }
  });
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

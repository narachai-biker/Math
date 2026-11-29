// Test harness: evaluates every src/server/*.js file in one vm context with
// in-memory fakes of the Google Apps Script services the server code uses.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SERVER_DIR = path.join(__dirname, '..', '..', 'src', 'server');
const FIRST = ['Config.js', 'Dates.js'];

function serverFiles() {
  const all = fs.readdirSync(SERVER_DIR).filter((f) => f.endsWith('.js')).sort();
  return FIRST.filter((f) => all.includes(f)).concat(all.filter((f) => !FIRST.includes(f)));
}

// ---------- Spreadsheet fakes ----------
class FakeRange {
  constructor(sheet, row, col, nr, nc) {
    Object.assign(this, { sheet, row, col, nr, nc });
  }
  getValues() {
    const out = [];
    for (let r = 0; r < this.nr; r++) {
      const src = this.sheet.data[this.row - 1 + r] || [];
      const line = [];
      for (let c = 0; c < this.nc; c++) {
        const v = src[this.col - 1 + c];
        line.push(v === undefined ? '' : v);
      }
      out.push(line);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(values) {
    values.forEach((line, r) => {
      const idx = this.row - 1 + r;
      while (this.sheet.data.length <= idx) this.sheet.data.push([]);
      line.forEach((v, c) => {
        // Google Sheets: a leading apostrophe forces text and is not part of the value
        this.sheet.data[idx][this.col - 1 + c] = typeof v === 'string' && v[0] === "'" ? v.slice(1) : v;
        this.sheet.raw = this.sheet.raw || [];
        this.sheet.raw.push(v);
      });
    });
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() {
    for (let r = 0; r < this.nr; r++) {
      const src = this.sheet.data[this.row - 1 + r];
      if (!src) continue;
      for (let c = 0; c < this.nc; c++) src[this.col - 1 + c] = '';
    }
    return this;
  }
  setFontWeight() { return this; }
  setDataValidation(rule) { this.sheet.validations = this.sheet.validations || []; this.sheet.validations.push([this.col, rule]); return this; }
  setNumberFormat(f) { this.sheet.formats = this.sheet.formats || []; this.sheet.formats.push([this.col, f]); return this; }
  setBackground() { return this; }
}

class FakeSheet {
  constructor(name, data) {
    this.name = name;
    this.data = (data || []).map((r) => r.slice());
  }
  getName() { return this.name; }
  width() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
  getLastRow() {
    let n = this.data.length;
    while (n > 0 && this.data[n - 1].every((v) => v === '' || v === undefined || v === null)) n--;
    return n;
  }
  getLastColumn() { return this.width(); }
  getDataRange() {
    const nr = Math.max(this.getLastRow(), 1);
    const nc = Math.max(this.width(), 1);
    return new FakeRange(this, 1, 1, nr, nc);
  }
  getRange(row, col, nr, nc) { return new FakeRange(this, row, col, nr || 1, nc || 1); }
  appendRow(values) {
    this.data.length = this.getLastRow();
    this.data.push(values.map((v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)));
    return this;
  }
  getMaxRows() { return Math.max(this.data.length, 1000); }
  deleteRow(row) { this.data.splice(row - 1, 1); return this; }
  clear() { this.data = []; return this; }
  clearContents() { return this.clear(); }
  setFrozenRows() { return this; }
}

class FakeSpreadsheet {
  constructor(id, name, sheets) {
    this.id = id;
    this.name = name;
    this.sheets = Object.entries(sheets || {}).map(([n, d]) => new FakeSheet(n, d));
  }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; }
  getSheets() { return this.sheets; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n) {
    if (this.getSheetByName(n)) throw new Error('sheet exists: ' + n);
    const s = new FakeSheet(n, []);
    this.sheets.push(s);
    return s;
  }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
}

// ---------- Drive fakes ----------
function makeDrive(opts, ids) {
  const items = new Map(); // id -> record
  const calls = [];
  const Access = { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', DOMAIN_WITH_LINK: 'DOMAIN_WITH_LINK', PRIVATE: 'PRIVATE' };
  const Permission = { VIEW: 'VIEW', EDIT: 'EDIT' };

  function iter(list) {
    let i = 0;
    return { hasNext: () => i < list.length, next: () => list[i++] };
  }
  function children(id, type) {
    return [...items.values()].filter((r) => r.parent === id && r.type === type && !r.trashed).map(wrap);
  }
  function wrap(rec) {
    const base = {
      getId: () => rec.id,
      getName: () => rec.name,
      setName: (n) => { rec.name = n; return base; },
      getUrl: () => (rec.type === 'folder'
        ? 'https://drive.google.com/drive/folders/' + rec.id
        : 'https://drive.google.com/file/d/' + rec.id + '/view'),
      setSharing: (access, perm) => {
        if (access === Access.ANYONE_WITH_LINK && opts.blockPublicSharing) {
          throw new Error('Sharing to anyone is not allowed by your domain administrator');
        }
        rec.sharing = { access, perm };
        return base;
      },
      getSharingAccess: () => (rec.sharing ? rec.sharing.access : Access.PRIVATE),
      setTrashed: (t) => { rec.trashed = t; return base; },
      addEditor: (email) => { rec.editors = (rec.editors || []).concat([email]); return base; },
      isTrashed: () => !!rec.trashed,
      getParents: () => iter(rec.parent ? [wrap(items.get(rec.parent))] : []),
    };
    if (rec.type === 'folder') {
      Object.assign(base, {
        createFolder: (name) => wrap(addItem({ type: 'folder', name, parent: rec.id })),
        getFoldersByName: (name) => iter(children(rec.id, 'folder').filter((f) => f.getName() === name)),
        getFolders: () => iter(children(rec.id, 'folder')),
        getFiles: () => iter(children(rec.id, 'file')),
        createFile: (blob) => {
          if (rec.readOnly) throw new Error('Access denied: DriveApp.');
          return wrap(addItem({
          type: 'file', name: blob.getName(), parent: rec.id,
          mimeType: blob.getContentType(), bytes: blob.getBytes().length,
          }));
        },
      });
    } else {
      Object.assign(base, {
        getMimeType: () => rec.mimeType,
        getSize: () => rec.bytes || 0,
        getDateCreated: () => rec.created || new Date('2026-01-01T00:00:00+07:00'),
      });
    }
    return base;
  }
  function addItem(rec) {
    rec.id = rec.id || 'drv' + String(++ids.drive).padStart(4, '0');
    items.set(rec.id, rec);
    calls.push(['add', rec.type, rec.name]);
    return rec;
  }
  (opts.driveItems || []).forEach((r) => addItem(Object.assign({}, r)));
  const root = addItem({ id: 'root', type: 'folder', name: 'My Drive', parent: null });

  const DriveApp = {
    Access, Permission,
    getRootFolder: () => wrap(root),
    createFolder: (name) => wrap(addItem({ type: 'folder', name, parent: 'root' })),
    getFolderById: (id) => {
      const r = items.get(id);
      if (!r || r.type !== 'folder') throw new Error('No item with the given ID could be found: ' + id);
      return wrap(r);
    },
    getFileById: (id) => {
      const r = items.get(id);
      if (!r) throw new Error('No item with the given ID could be found: ' + id);
      return wrap(r);
    },
  };
  return { DriveApp, items, calls, addItem };
}

// ---------- main ----------
function loadServer(opts = {}) {
  const ids = { uuid: 0, drive: 0, ss: 0 };
  const state = { email: opts.email || '', uiResponses: (opts.uiResponses || []).slice(), alerts: [] };

  const spreadsheets = new Map();
  const active = new FakeSpreadsheet('active', 'ฐานข้อมูลเว็บกลุ่มสาระคณิตศาสตร์', opts.sheets || {});
  spreadsheets.set(active.id, active);
  (opts.spreadsheets || []).forEach((s) => {
    spreadsheets.set(s.id, new FakeSpreadsheet(s.id, s.name, s.sheets));
  });

  const drive = makeDrive(opts, ids);
  const cache = new Map();
  const htmlCalls = [];

  const ui = {
    ButtonSet: { OK: 'OK', OK_CANCEL: 'OK_CANCEL' },
    Button: { OK: 'OK', CANCEL: 'CANCEL' },
    prompt: () => {
      const text = state.uiResponses.shift();
      return {
        getSelectedButton: () => (text === null || text === undefined ? 'CANCEL' : 'OK'),
        getResponseText: () => text || '',
      };
    },
    alert: (a, b) => { state.alerts.push(b === undefined ? a : a + ': ' + b); return 'OK'; },
    createMenu: (name) => {
      const menu = { name, items: [], addItem: (label, fn) => { menu.items.push([label, fn]); return menu; },
        addSeparator: () => menu, addToUi: () => { state.menu = menu; } };
      return menu;
    },
  };

  const ctx = {
    console,
    Logger: { log: () => {} },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => active,
      openById: (id) => {
        const s = spreadsheets.get(id);
        if (!s) throw new Error('Spreadsheet not found: ' + id);
        return s;
      },
      create: (name) => {
        const s = new FakeSpreadsheet('ss' + (++ids.ss), name, { 'Sheet1': [] });
        spreadsheets.set(s.id, s);
        drive.addItem({ id: s.id, type: 'file', name, parent: 'root', mimeType: 'application/vnd.google-apps.spreadsheet' });
        return s;
      },
      getUi: () => ui,
      newDataValidation: () => {
        const rule = { values: null, allowInvalid: true };
        const b = { requireValueInList: (v) => { rule.values = v; return b; }, setAllowInvalid: (x) => { rule.allowInvalid = x; return b; },
          setHelpText: () => b, build: () => rule };
        return b;
      },
      flush: () => {},
    },
    DriveApp: drive.DriveApp,
    Session: { getActiveUser: () => ({ getEmail: () => state.email }), getScriptTimeZone: () => 'Asia/Bangkok' },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, tryLock: () => true, releaseLock: () => {} }) },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => { cache.set(k, v); },
        remove: (k) => { cache.delete(k); },
        removeAll: (ks) => ks.forEach((k) => cache.delete(k)),
      }),
    },
    Utilities: {
      getUuid: () => {
        ids.uuid += 1;
        return ids.uuid.toString(16).padStart(8, '0') + '-0000-4000-8000-000000000000';
      },
      base64Decode: (s) => Array.from(Buffer.from(s, 'base64')),
      newBlob: (bytes, mimeType, name) => {
        const blob = { _name: name, getBytes: () => bytes, getContentType: () => mimeType,
          getName: () => blob._name, setName: (n) => { blob._name = n; return blob; } };
        return blob;
      },
    },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: 'ALLOWALL', DEFAULT: 'DEFAULT' },
      createTemplateFromFile: (name) => {
        htmlCalls.push(['template', name]);
        const tpl = {
          evaluate: () => {
            htmlCalls.push(['evaluate', Object.assign({}, tpl)]);
            const out = {};
            ['setTitle', 'addMetaTag', 'setXFrameOptionsMode', 'setFaviconUrl'].forEach((m) => {
              out[m] = (...a) => { htmlCalls.push([m, ...a]); return out; };
            });
            return out;
          },
        };
        return tpl;
      },
      createHtmlOutputFromFile: (name) => ({ getContent: () => '<' + name + '>' }),
    },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/TEST/exec' }) },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of serverFiles()) {
    vm.runInContext(fs.readFileSync(path.join(SERVER_DIR, f), 'utf8'), ctx, { filename: f });
  }
  // test-only handles (prefixed with __ so they never clash with server globals)
  ctx.__state = state;
  ctx.__setEmail = (e) => { state.email = e; };
  ctx.__active = active;
  ctx.__spreadsheets = spreadsheets;
  ctx.__drive = drive;
  ctx.__cache = cache;
  ctx.__html = htmlCalls;
  return ctx;
}

module.exports = { loadServer, FakeSpreadsheet, FakeSheet };

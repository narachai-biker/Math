// Bug: names typed directly into the ผู้ใช้ tab did not appear on the staff page (5-minute cache, free-text role)
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  return S;
}
const names = (S) => Array.from(S.apiListStaff(S.resolveUser('', S.dbList('USERS')))).map((p) => p.name);
const editEvent = (sheetName) => ({ range: { getSheet: () => ({ getName: () => sheetName }) } });

test('a teacher typed into the ผู้ใช้ tab shows on the staff page right after the edit', () => {
  const S = ready();
  names(S); // warm the cache
  S.__active.getSheetByName('ผู้ใช้').appendRow(['new@smschool.ac.th', 'ครูใหม่', 'ครู', '']);
  S.onEdit(editEvent('ผู้ใช้'));
  assert.ok(names(S).includes('ครูใหม่'));
});

test('onEdit on an unrelated tab is harmless', () => {
  const S = ready();
  assert.doesNotThrow(() => S.onEdit(editEvent('อะไรก็ได้')));
  assert.doesNotThrow(() => S.onEdit({}));
});

test('setup turns the role column into a ครู/แอดมิน dropdown', () => {
  const S = ready();
  const v = S.__active.getSheetByName('ผู้ใช้').validations || [];
  const role = v.find(([col]) => col === 3);
  assert.ok(role, 'role column has validation');
  assert.deepEqual(Array.from(role[1].values), ['ครู', 'แอดมิน']);
  assert.equal(role[1].allowInvalid, false);
});

test('sheet menu offers an immediate cache refresh', () => {
  const S = ready();
  S.__cache.set('t:USERS', '[]');
  S.onOpen();
  const item = S.__state.menu.items.find(([label]) => label.includes('อัปเดตหน้าเว็บทันที'));
  assert.ok(item);
  S[item[1]]();
  assert.equal(S.__cache.has('t:USERS'), false);
});

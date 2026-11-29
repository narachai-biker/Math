const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

const TEACHERS = [
  ['siriphan12@smschool.ac.th', 'นางสิริพรรษ์ คล้ายสุบรรณ์'], ['rut123456@smschool.ac.th', 'นางสาวรัศพร พุฒจีบ'],
  ['tiwmath@smschool.ac.th', 'นางทัศนีย์ กาญจนประกิจ'], ['jagkaphan7206@smschool.ac.th', 'นายจักรพันธ์ วิจิตรบรรจง'],
  ['nichakorn13@smschool.ac.th', 'นางสาวณิชากร ชโลธร'], ['kaesmschool@smschool.ac.th', 'นางสาวพรพิมล ยังฉิม'],
  ['chompunuch9709@smschool.ac.th', 'นางชมภูนุช รอดเชียงล้ำ'], ['porfai29@smschool.ac.th', 'นางศิรินภา จิตติชานนท์'],
  ['pasonpps12@smschool.ac.th', 'นางสาวพรพรรณภสร ศรีจำพันธ์'], ['onsurang299@smschool.ac.th', 'นางสาวอรสุรางค์ ปานทรัพย์'],
];
function ready() {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.dbDeleteWhere('USERS', () => true);
  S.dbInsertMany('USERS', [{ email: 'narachai@smschool.ac.th', name: 'นายณราชัย เมฆวิไลพันธุ์', role: 'แอดมิน', duty: '' },
    { email: 'head@smschool.ac.th', name: 'หัวหน้า', role: 'ครู', duty: 'หัวหน้ากลุ่มสาระ' }]
    .concat(TEACHERS.map(([email, name]) => ({ email, name, role: 'ครู', duty: '' }))));
  return S;
}
const as = (S, e) => S.resolveUser(e, S.dbList('USERS'));
const pdf = () => ({ name: 'สรุป.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') });

test('seed 2570 creates 4 projects and 8 activities matching the plan PDF', () => {
  const S = ready();
  const r = S.seedPlan2570();
  assert.equal(r.projects, 4);
  assert.equal(r.activities, 8);
  assert.deepEqual(Array.from(r.unmatched), []);
  const plan = S.apiGetPlan(as(S, 'head@smschool.ac.th'), { fiscalYear: 2570 });
  assert.equal(plan.totals.budget, 89818);
  assert.equal(plan.totals.activities, 8);
  const all = plan.projects.flatMap((p) => p.activities);
  const k01 = all.find((a) => a.code === 'ค01');
  assert.equal(k01.budget, 16080);
  assert.deepEqual(Array.from(k01.responsible).sort(), ['rut123456@smschool.ac.th', 'siriphan12@smschool.ac.th']);
  const k06 = all.find((a) => a.code === 'ค06');
  assert.equal(k06.budgetNote, 'งบบุคคล');
  const k07 = all.find((a) => a.code === 'ค07');
  // "นางอรสุรางค์ แช่มช้อย" matches by unique first name
  assert.ok(Array.from(k07.responsible).includes('onsurang299@smschool.ac.th'));
  assert.ok(Array.from(k07.responsible).includes('narachai@smschool.ac.th'));
  assert.equal(S.seedPlan2570().activities, 0, 'seeding twice adds nothing');
});

test('matchTeacherName_ handles titles, abbreviations and unknown names', () => {
  const S = ready();
  const users = S.dbList('USERS');
  assert.equal(S.matchTeacherName_('น.ส.รัศพร พุฒจีบ', users), 'rut123456@smschool.ac.th');
  assert.equal(S.matchTeacherName_('นางชมภูนุช รอดเชียง', users), 'chompunuch9709@smschool.ac.th');
  assert.equal(S.matchTeacherName_('นายสมมติ ไม่มีจริง', users), '');
});

test('only head/admin edit the plan; teachers can read it', () => {
  const S = ready();
  S.seedPlan2570();
  const T = as(S, 'rut123456@smschool.ac.th');
  const plan = S.apiGetPlan(T, { fiscalYear: 2570 });
  assert.equal(plan.canEditPlan, false);
  const proj = plan.projects[0];
  assert.throws(() => S.apiSaveActivity(T, { fiscalYear: 2570, projectId: proj.id, code: 'ค09', name: 'ใหม่' }), /ไม่มีสิทธิ์/);
  assert.throws(() => S.apiSaveProject(T, { fiscalYear: 2570, name: 'x' }), /ไม่มีสิทธิ์/);
  assert.throws(() => S.apiCopyPlan(T, { from: 2570, to: 2571 }), /ไม่มีสิทธิ์/);
  const H = as(S, 'head@smschool.ac.th');
  const a = S.apiSaveActivity(H, { fiscalYear: 2570, projectId: proj.id, code: 'ค09', name: 'กิจกรรมใหม่', budget: 1000, responsible: ['rut123456@smschool.ac.th'] });
  assert.equal(S.apiGetPlan(H, { fiscalYear: 2570 }).totals.activities, 9);
  S.apiSaveActivity(H, { id: a.id, fiscalYear: 2570, projectId: proj.id, code: 'ค09', name: 'กิจกรรมใหม่', status: 'ยุติ', responsible: [] });
  S.apiDeleteActivity(H, { id: a.id });
  assert.equal(S.apiGetPlan(H, { fiscalYear: 2570 }).totals.activities, 8);
  assert.throws(() => S.apiDeleteProject(H, { id: proj.id }), /ลบกิจกรรมในโครงการก่อน/);
});

test('copy plan to the next fiscal year skips ended activities and documents; refuses an existing year', () => {
  const S = ready();
  S.seedPlan2570();
  const H = as(S, 'head@smschool.ac.th');
  const all = S.apiGetPlan(H, { fiscalYear: 2570 }).projects.flatMap((p) => p.activities);
  const k05 = all.find((a) => a.code === 'ค05');
  S.apiSaveActivity(H, Object.assign({}, k05, { status: 'ยุติ' }));
  const k01 = all.find((a) => a.code === 'ค01');
  S.apiSetActivitySummary(as(S, 'siriphan12@smschool.ac.th'), { id: k01.id, url: 'https://drive.google.com/file/d/sum1/view' });
  const r = S.apiCopyPlan(H, { from: 2570, to: 2571 });
  assert.equal(r.projects, 4);
  assert.equal(r.activities, 7);
  const next = S.apiGetPlan(H, { fiscalYear: 2571 });
  const n01 = next.projects.flatMap((p) => p.activities).find((a) => a.code === 'ค01');
  assert.equal(n01.summaryUrl, '');
  assert.equal(n01.folderId, '');
  assert.deepEqual(Array.from(n01.responsible).sort(), Array.from(k01.responsible).sort());
  assert.throws(() => S.apiCopyPlan(H, { from: 2570, to: 2571 }), /มีแผนอยู่แล้ว/);
  // old year unchanged
  assert.equal(S.apiGetPlan(H, { fiscalYear: 2570 }).totals.activities, 8);
  assert.deepEqual(Array.from(S.apiGetPlan(H, {}).years), [2571, 2570]);
});

test('responsible teacher uploads docs and summary; others cannot; replacing summary trashes the old file', () => {
  const S = ready();
  S.seedPlan2570();
  const k01 = S.apiGetPlan(as(S, 'head@smschool.ac.th'), { fiscalYear: 2570 }).projects[0].activities[0];
  const owner = as(S, 'siriphan12@smschool.ac.th');
  const other = as(S, 'tiwmath@smschool.ac.th');
  assert.throws(() => S.apiAddActivityDoc(other, { id: k01.id, upload: pdf() }), /ไม่มีสิทธิ์/);
  assert.throws(() => S.apiSetActivitySummary(other, { id: k01.id, upload: pdf() }), /ไม่มีสิทธิ์/);
  const d = S.apiAddActivityDoc(owner, { id: k01.id, upload: pdf() });
  assert.match(d.folderUrl, /drive\/folders\//);
  const s1 = S.apiSetActivitySummary(owner, { id: k01.id, upload: pdf() });
  const firstFile = S.dbList('PLAN_ACTIVITIES').find((a) => a.id === k01.id).summaryFileId;
  S.apiSetActivitySummary(owner, { id: k01.id, upload: pdf() });
  assert.equal(S.__drive.items.get(firstFile).trashed, true);
  assert.ok(s1.summaryUrl);
  const plan = S.apiGetPlan(owner, { fiscalYear: 2570 });
  assert.equal(plan.totals.summarized, 1);
  const a = plan.projects[0].activities[0];
  assert.equal(a.canUpload, true);
  assert.match(a.folderUrl, /drive\/folders\//);
  // summary must be a PDF when uploaded
  assert.throws(() => S.apiSetActivitySummary(owner, { id: k01.id, upload: { name: 'x.docx', mimeType: 'application/msword', base64: 'AA==' } }), /PDF/);
});

test('plan routes are teacher-only', () => {
  const S = ready();
  S.__setEmail('');
  assert.equal(S.api('plan.get', {}).ok, false);
  S.__setEmail('rut123456@smschool.ac.th');
  assert.equal(S.api('plan.get', {}).ok, true);
});

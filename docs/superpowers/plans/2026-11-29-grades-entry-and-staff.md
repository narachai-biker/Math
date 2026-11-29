# Grade Entry via Web + Staff Directory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace legacy grade-file import with a multi-room web entry form (teachers own their rows, admin edits all, everyone on staff sees entry status), and add the staff directory with self-edited profiles.

**Architecture:** Same Apps Script app. Grades move into the main spreadsheet tab `ผลสัมฤทธิ์`; achievement calculations keep their formulas but filter by subject code and derive level from grade. New `Grades.js` (entry CRUD) and `Staff.js` (directory) server modules behind new `api()` routes; client gets an entry form + status table on the achievement page and a new `staff` page.

**Tech Stack:** unchanged (Apps Script V8, node:test with fakes, vanilla JS, Chart.js 4.4.1).

**Spec:** `docs/superpowers/specs/2026-11-29-math-dept-website-design.md` — Appendix ก (A1–A10, B1–B5)

## Global Constraints
- All phase-1 Global Constraints still apply (Thai UI, tokens, 20 MB, https-only links, formula escaping, server-side auth).
- Grades tab `ผลสัมฤทธิ์` headers exactly: `id, ปีการศึกษา, ภาคเรียน, รหัสวิชา, ชื่อวิชา, ชั้น, ห้อง, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0, ร, มส, ผู้กรอก, วันที่บันทึก, วันที่แก้ไข`.
- Staff tab `บุคลากร` headers exactly: `อีเมล, ชื่อ, รูป fileId, รูป, ตำแหน่ง, หน้าที่ในกลุ่มสาระ, งานพิเศษ, วิชาที่สอน, โทรศัพท์, LINE, เปิดเผยอีเมล, เปิดเผยโทรศัพท์, เปิดเผย LINE, ลำดับ`.
- Grade levels `ม.1…ม.6` only; ม.1–3 = `ม.ต้น`, ม.4–6 = `ม.ปลาย`.
- Students per row = Σ(4…0, ร, มส); percentages unchanged (graded = Σ 4…0).
- Duplicate key = (year, term, subjectCode, grade, room).

## Review Focus
1. **Two teachers enter the same room at once** — second save rejected with the duplicate message (check runs inside the lock). Test in Task 1.
2. **A teacher edits someone else's row via a crafted request** — server rejects (`ไม่มีสิทธิ์แก้ไขรายการนี้`). Test in Task 1.
3. **Multi-room save with one bad room (duplicate / room "3/1" / negative count)** — nothing saved, error names the room. Test in Task 1.
4. **Public visitor opens staff page** — no hidden phone/LINE/email in the JSON, only flagged ones. Test in Task 2.
5. **Teacher with no profile row yet** — still listed with name from ผู้ใช้; first save creates the row. Test in Task 2.

---

### Task 1: Grades server (remove import, add entry CRUD)

**Files:** Modify `src/server/Config.js`, `Achievement.js`, `Setup.js`, `Importers.js`, `Api.js`, `Db.js` (drop external branch); Delete `src/server/GradeImport.js`; Create `src/server/Grades.js`; Tests: rewrite `tests/achievement.test.js`, `tests/importers.test.js` (drop grade parts), delete `tests/gradeImport.test.js`, update `tests/setup.test.js`, `tests/api.test.js`, `tests/review-fixes.test.js`; create `tests/grades.test.js`; fixture `tests/fixtures/grades-1-2569.js` gains `toRecords(table, extra)` helper (rows from the screenshot tables → records with the new fields).

**Interfaces (produces):**
- `CONFIG.TABLES.GRADES = { sheet:'ผลสัมฤทธิ์', fields:[id,year,term,subjectCode,subjectName,grade,room,g4…gMS,enteredBy,createdAt,updatedAt] }`; `GRADES_ENTRY`, `GRADES_CHECK`, `GRADES_FILE_ID` removed.
- `levelOf(grade:string):'ม.ต้น'|'ม.ปลาย'|''`
- `filterGradeRows(rows, f:{year?,term?,level?,grade?,subject?})` (`subject` = subjectCode)
- `summarizeGrades(rows)` — `students` = Σ all 10 keys
- `gradeOptions(rows)` → `{years, terms, levels, grades, subjects:{code,name}[]}`
- `apiAchievement(user, p)` — same shape as before minus `issues`
- `validateGradeCounts_(row):void`, `gradeKey_(r):string`
- `apiListGradeEntries(user, {year?, term?}) → {years:number[], year, term, items:(row & {enteredByName, total, canEdit})[]}` sorted by subjectCode, grade, room
- `apiSaveGradeEntry(user, {year, term, subjectCode, subjectName, grade, rooms:{room, g4…gMS}[]}) → {added:number}` — all-or-nothing, inside one lock
- `apiUpdateGradeEntry(user, {id, year?, term?, subjectCode?, subjectName?, grade?, room?, g4…gMS?}) → row`
- `apiDeleteGradeEntry(user, {id}) → void`
- `apiGradeSubjects() → {code, name}[]` (latest name per code)
- Routes: `grades.list`, `grades.save`, `grades.update`, `grades.delete`, `grades.subjects` (all `teacher`); `achievement.check` removed.

- [ ] **Step 1: Failing tests** (`tests/grades.test.js` + rewritten achievement tests):
  - M3 fixture records: summary `graded 345, pct2 83.77, pct3 55.36, students 383`
  - `levelOf('ม.4')==='ม.ปลาย'`; filter `{level:'ม.ต้น', subject:'ค23101'}`
  - save 2 rooms → `added 2`, rows have `enteredBy`, `createdAt`
  - **(RF1)** same room saved again → throws `ห้อง ม.3/2 วิชา ค23101 มีข้อมูลแล้ว (กรอกโดย ครู A)`
  - **(RF3)** payload with rooms `[1, '3/1']` → throws mentioning `ห้อง`; nothing saved; negative count → `จำนวนนักเรียนต้องเป็นเลขจำนวนเต็มตั้งแต่ 0`; grade `ม.7` → `กรุณาเลือกชั้น ม.1–ม.6`; duplicate rooms within one payload rejected
  - **(RF2)** teacher B updating/deleting A's row → `ไม่มีสิทธิ์แก้ไขรายการนี้`; admin succeeds; update into an existing key → duplicate error
  - `apiListGradeEntries` default = latest year/term; each item has `total`, `enteredByName`, `canEdit`
  - `apiGradeSubjects` returns latest name per code
  - routes: public `grades.save` → auth error; `achievement.check` → `ไม่พบคำสั่ง`
  - setup creates `ผลสัมฤทธิ์` tab with exact headers; no grades spreadsheet created; menu no longer lists grade items
- [ ] **Step 2:** FAIL · **Step 3:** implement · **Step 4:** `npm test` PASS
- [ ] **Step 5:** commit `feat: web grade entry replaces legacy grade import`

### Task 2: Staff server

**Files:** Modify `Config.js`, `Api.js`, `Setup.js` (tab); Create `src/server/Staff.js`, `tests/staff.test.js`

**Interfaces (produces):**
- `CONFIG.TABLES.STAFF = { sheet:'บุคลากร', fields:[email,name,photoFileId,photoUrl,position,deptRole,schoolDuties,subjects,phone,line,showEmail,showPhone,showLine,order] }`
- `apiListStaff(user) → Person[]` where `Person = {email|'' , name, photoUrl, position, deptRole, schoolDuties:string[], subjects, phone|'', line|'', key, canEdit}` — everyone in ผู้ใช้ with role ครู/แอดมิน; profile row merged by email; sorted by `order` (blank last) then name; for non-teachers fields not flagged `TRUE` are `''`; `key` = opaque id (`newId`-style hash not needed: use index-free `s` + first 8 hex of a stable string hash of email)
- `apiStaffProfile(user, {key}) → {person, trainings, docs}` — trainings the person joined (from `apiListTrainings(user,{})`), docs owned & visible
- `apiSaveProfile(user, {email?, name?, position, deptRole, schoolDuties, subjects, phone, line, showEmail, showPhone, showLine, photo?:Upload}) → Person` — self, or admin for any listed teacher; photo saved to `['บุคลากร']`, shared via `applySharing(…, 'สาธารณะ')`, `photoUrl = https://drive.google.com/thumbnail?id=<id>&sz=w400`; previous photo trashed; upsert row
- Routes `staff.list` (public), `staff.profile` (public), `staff.save` (teacher)
- [ ] **Step 1: Failing tests:** **(RF5)** teacher without profile listed with name from ผู้ใช้; **(RF4)** public sees phone only when `showPhone` true, email `''` unless `showEmail`; teacher sees all; non-department users not listed; B editing A → `ไม่มีสิทธิ์แก้ไขรายการนี้`, admin ok; photo upload sets thumbnail url and trashes previous; order sort; profile returns joined trainings and visible docs; `staff.save` public → auth error
- [ ] **Step 2:** FAIL · **Step 3:** implement · **Step 4:** PASS · **Step 5:** commit `feat: staff directory server`

### Task 3: Client — grade entry form, status table, filters

**Files:** Modify `src/client/js/pages/achievement.js`, `admin.js`, `app.js` (FAB item), `styles.css`; `dev/seed.js` (seed via `grades.save`), `dev/flow.js`

- `openGradeForm(existing?)`: header fields (ปีการศึกษา number default current, ภาคเรียน select, รหัสวิชา input with `<datalist>` from `grades.subjects` auto-filling ชื่อวิชา, ชื่อวิชา, ชั้น select ม.1–ม.6); room blocks each = เลขห้อง + 10 number inputs (labels 4…มส, `inputmode=numeric`, min 0) + live "รวม N คน" + remove; "+ เพิ่มห้อง" (new block pre-fills next room number); submit → `grades.save`. Editing existing = single room, submit → `grades.update`; delete via confirm → `grades.delete`.
- Status section (teachers only) on achievement page: year/term selects → `grades.list`; table columns วิชา · ชั้น · ห้อง · ยอดนักเรียน · ผู้กรอก · วันที่ · ✎/🗑 (when `canEdit`); count line "กรอกแล้ว N ห้อง".
- Filters: "ประเภทวิชา" replaced by วิชา select (`code ชื่อ`), key `subject`.
- Admin page: remove grade check; update how-to (no grade import).
- FAB sheet adds "📊 กรอกผลสัมฤทธิ์".
- [ ] **Step 1:** flow test (390px, teacher): open form, enter 2 rooms, save → status table lists 2 rows with own name; teacher2 sees rows without ✎; teacher2 entering same room gets duplicate toast; teacher edits own row count → summary changes
- [ ] **Step 2:** implement · **Step 3:** `npm test`, `npm run shots`, flow PASS · **Step 4:** commit `feat: grade entry form and entry status`

### Task 4: Client — staff page + profile, docs

**Files:** Create `src/client/js/pages/staff.js`; Modify `app.js` (nav `บุคลากร` after อบรม), `styles.css`, `dev/seed.js`, `dev/flow.js`, `docs/setup-guide-th.md`, `README.md`

- Staff grid of cards (photo circle or initials, name, position, deptRole, duty tags, subjects, contact rows shown only when present); "แก้ไขโปรไฟล์ของฉัน" for teachers, ✎ on cards with `canEdit`; profile form with photo picker (`image/*`), fields, three "แสดงต่อบุคคลทั่วไป" toggles; card click → profile view (`staff.profile`) with trainings and docs lists.
- Guide: remove grade-import sections; add grade entry + staff instructions; tab list updated.
- [ ] **Step 1:** flow: teacher edits own profile with photo + phone hidden → public staff page shows no phone; teacher view shows phone
- [ ] **Step 2:** implement · **Step 3:** tests, shots (add `staff` to pages), flow PASS · **Step 4:** commit `feat: staff directory page and profiles`

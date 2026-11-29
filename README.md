# เว็บกลุ่มสาระการเรียนรู้คณิตศาสตร์

เว็บแอปบน Google Apps Script + Google Sheets + Google Drive สำหรับฝังใน Google Sites

- คู่มือติดตั้ง: [docs/setup-guide-th.md](docs/setup-guide-th.md)
- เอกสารออกแบบ: [docs/superpowers/specs/2026-11-29-math-dept-website-design.md](docs/superpowers/specs/2026-11-29-math-dept-website-design.md)
- แผนระยะ 1: [docs/superpowers/plans/2026-11-29-phase1.md](docs/superpowers/plans/2026-11-29-phase1.md)

## โครงสร้าง
| โฟลเดอร์ | เนื้อหา |
|---|---|
| `src/server/` | โค้ดฝั่ง Apps Script (รวมเป็น `dist/Code.gs`) |
| `src/client/` | หน้าเว็บ (รวมเป็น `dist/Index.html`) |
| `tests/` | ชุดทดสอบ (`node --test`) ใช้บริการ Google จำลองใน `tests/helpers/gas.js` |
| `dev/` | เว็บจำลองในเครื่อง (`npm run preview`) และภาพหน้าจอ (`npm run shots`) |

## คำสั่ง
```bash
npm test
```
```bash
npm run build
```
```bash
npm run preview
```

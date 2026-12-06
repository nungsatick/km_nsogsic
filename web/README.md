# GSIC Knowledge Hub: แอป (Next.js + Payload)

ต้องมี Node.js 24.22.3 ขึ้นไป และเปิดบริการด้วย `docker compose up -d` ที่โฟลเดอร์หลักก่อน

```powershell
Copy-Item .env.example .env   # ใส่รหัส PostgreSQL ให้ตรงกับ .env ของโฟลเดอร์หลัก และสุ่ม PAYLOAD_SECRET ใหม่
python ..\scripts\keycloak_setup.py
npx pnpm@11 install
npx pnpm@11 migrate
npx pnpm@11 seed
npx pnpm@11 dev
```

- หน้าบ้าน http://localhost:3100 · หลังบ้าน http://localhost:3100/admin (ใช้ `localhost` ไม่ใช่ `127.0.0.1` เพราะ Keycloak ยอมรับที่อยู่เดียว)
- ผู้ดูแลคนแรก: `$env:KM_ADMIN_USERNAME='...'; $env:KM_ADMIN_NAME='...'; npx pnpm@11 first-admin` ได้ลิงก์ activate ครั้งเดียว คนถัดไปสร้างและออกลิงก์ในหลังบ้าน เมนูผู้ใช้
- login ผ่าน Keycloak บังคับ OTP ทุกครั้ง session หมดเมื่อไม่ใช้งาน 30 นาที หรือครบ 10 ชั่วโมง ช่องรหัสเป็น 6 ช่อง ครบแล้วส่งเอง (`../docker/keycloak-theme/km/login/resources/js/otp.js`)
- ทดสอบ: `npx pnpm@11 test` ใช้ฐาน `km_test` และ bucket `km-media-test` แยกจากข้อมูลจริง (สร้างฐานครั้งแรกด้วย `docker compose exec postgres createdb -U km km_test`)
- เปลี่ยนโครงสร้างข้อมูล: แก้ `src/collections/` แล้ว `npx pnpm@11 payload migrate:create <ชื่อ>` และ `npx pnpm@11 migrate`
- ทดสอบ login จริง: `python ..\scripts\keycloak_setup.py km-test` แล้วรันแอปด้วยค่าใน `.env.test` ที่ port 3001 จากนั้น `python ..\scripts\test_login.py` ก่อนรันซ้ำให้ล้างผู้ดูแลทดสอบด้วย `docker compose exec postgres psql -U km -d km_test -c "update users set role='reader'"`
- หน้าบ้าน: สีสว่าง/มืดอยู่ต้นไฟล์ `src/app/(frontend)/styles.css` ไอคอนอยู่ที่ `src/components/Icon.tsx` ภาพอยู่ที่ `public/images` หน้า login อยู่ที่ `../docker/keycloak-theme/km`
- อย่าวาง `loading.tsx` ที่ระดับบนสุดของหน้าบ้าน เพราะหน้าที่ไม่มีสิทธิ์จะตอบ 200 แทน 404
- หน้าแรกตามแนว FolioOne อยู่ที่ `src/app/(frontend)/page.tsx` และ `landing.css` สีและฟอนต์รวมอยู่ใน `styles.css`
- ค้นหา: OpenSearch จัดอันดับ ส่วนสิทธิ์อ่านตัดสินที่ Payload (`src/lib/search.ts`, `src/lib/data.ts`) คำพ้องแก้ในหลังบ้าน มีผลภายใน 1 นาที ไม่ต้องสร้างดัชนีใหม่ (ค่าตั้งต้นอยู่ที่ `src/lib/synonyms.ts`)
- สร้างดัชนีค้นหาใหม่: `npx pnpm@11 reindex` รันครั้งแรกหลังติดตั้ง และเมื่อ log แจ้งว่าดัชนีไม่ได้ปรับ
- หลังบ้าน: เมนูและหน้าหลักอยู่ที่ `src/components/admin` คิวงานอยู่ที่ `src/lib/queues.ts` ขั้นตอนตรวจ-เผยแพร่อยู่ที่ `src/lib/flow.ts` (ใช้ร่วมกันทั้งปุ่มและการบังคับฝั่งเซิร์ฟเวอร์) สีอยู่ที่ `src/app/(payload)/custom.scss`
- เนื้อหา: บล็อก (ตาราง code กล่องข้อความ ลิงก์ฝัง) อยู่ที่ `src/lib/editor.ts` แม่แบบแก้ในหลังบ้าน (โครงเริ่มต้นอยู่ที่ `src/lib/templates.ts`) เว็บที่แสดงเป็นกรอบได้อยู่ที่ `src/lib/embeds.ts` ตัวอย่างร่างอยู่ที่ `/preview/<id>`
- ฟอนต์ไทยไม่มีหัวทั้งระบบ: IBM Plex Sans Thai (เนื้อความ) และ Prompt (หัวข้อ) หน้า login ใช้ไฟล์ใน `../docker/keycloak-theme/km/login/resources/fonts`
- ตรวจทุกบทบาทกับทุกเมนู: รันแอปที่ port 3001 ด้วย `.env.test` แล้ว `python ..\scripts\test_roles.py`
- ห้ามตั้งคุกกี้ใน `src/proxy.ts` สำหรับคำขอที่มี header `next-action` เพราะ Next.js จะโหลดหน้าใหม่ทับฟอร์มหลังบ้านที่กำลังพิมพ์ เนื้อหาจะหาย
- ปี พ.ศ. ในหลังบ้านมาจาก `patches/date-fns@4.1.0.patch` ใช้รูปแบบ `yo` ถ้าอัปเกรด date-fns ต้องทำ patch ใหม่ (ทดสอบใน `tests/km.spec.ts`) ช่องเลือกวันที่ในตัวกรองยังเป็น ค.ศ.
- MCP: ผู้ใช้ออกโทเคนที่ `/me/tokens` (อ่าน หรืออ่านและเขียนร่าง ไม่เกิน 90 วัน) KM API อยู่ที่ `/api/km/v1/` (`lib/kmApi.ts` `lib/kmDrafts.ts`) เคสและเอกสารที่นำเข้าแล้วอยู่ใน `source_refs` ส่งเฉพาะชั้นใน `KM_MCP_LEVELS` (ไม่ตั้ง = สาธารณะ) ตัวนับความถี่อยู่ในหน่วยความจำ ใช้ได้กับเครื่องเดียว โปรแกรมฝั่งผู้ใช้อยู่ในโปรเจกต์ km-gsic-mcp
- ลบถาวร: ทำได้เฉพาะบัญชีใน `KM_DELETE_USERNAME` (ต้องเป็นผู้ดูแลระบบที่ใช้งานอยู่) ความรู้ต้องอยู่ในสถานะเลิกใช้ก่อน (หรือเป็นร่างที่ไม่เคยเผยแพร่) ไฟล์ต้องไม่ถูกใช้ ลบทีละเรื่อง ประวัติเวอร์ชันหายด้วย กู้ได้จากข้อมูลสำรองเท่านั้น
- ตัวกรองหลังบ้าน: แต่ละเมนูมีตัวกรองอะไรอยู่ที่ `src/lib/filters.ts` แถบ dropdown คือ `src/components/admin/ListFilters.tsx` หน้าตาหลังบ้านทั้งหมดอยู่ที่ `src/app/(payload)/custom.scss`
- หน้าแรก: คลื่นจุด (`HeroWave`), เครือข่ายเอียงตามเมาส์ (`KnowledgeScene`), แท่งกราฟคั่นส่วน, ตัวเลขวิ่ง (`CountUp`) ปุ่มหยุดปุ่มเดียวคุมทั้งหมด และปิดเองเมื่อเครื่องตั้งลดการเคลื่อนไหว
- ค้นในไฟล์แนบ: อ่านข้อความจาก PDF Word Excel CSV TXT ตอนอัปโหลด (`src/lib/fileText.ts`) เข้าดัชนีเฉพาะไฟล์ที่ชั้นไม่สูงกว่าความรู้ และไม่รวมชั้นจำกัด แก้รหัสสระและวรรณยุกต์ไทยจาก PDF ให้ตรงกับที่พิมพ์ค้น (`thaiPdf`) ยกเว้นฟอนต์ที่ไม่มีตารางรหัส ซึ่งวรรณยุกต์บางตัวหาย ไฟล์สแกนต้องใช้ OCR ซึ่งยังไม่มี

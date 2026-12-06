# GSIC Knowledge Hub (คลังความรู้ ศย.)

แพลตฟอร์มจัดการความรู้ของศูนย์สารสนเทศยุทธศาสตร์ภาครัฐ สำนักงานสถิติแห่งชาติ

- พิมพ์เขียวระบบ: `km-platform-blueprint.html` (ฉบับออนไลน์ https://claude.ai/artifact/NnEhxCqDK4nfMDMm9Hci5G)
- แผนงานและงบประมาณ: `km-plan-budget.html` (เก็บในเครื่อง ไม่ขึ้น git)
- ขั้นตอนย้ายขึ้นระบบจริง: [`docs/deploy-production.md`](docs/deploy-production.md)
- คำสั่งติดตั้งบน server และย้ายข้อมูลจาก localhost: [`docs/deploy-server.md`](docs/deploy-server.md)
- MCP สำหรับ Claude Desktop, Codex และ Antigravity อยู่อีก repository: `km-gsic-mcp`

## เริ่มพัฒนาบน localhost

ต้องมี Docker Desktop (WSL2) และ Python 3

```powershell
Copy-Item .env.example .env    # แล้วแก้รหัสใน .env เป็นค่าทดสอบของเครื่องตัวเอง
docker compose up -d
python scripts/smoke_test.py
```

| บริการ | URL บนเครื่อง | หมายเหตุ |
|---|---|---|
| PostgreSQL 18.7 | `localhost:5432` | ฐานข้อมูล `km` และ `keycloak` ผู้ใช้ `km` |
| OpenSearch 3.10.1 | http://localhost:9200 | ปิด security plugin เฉพาะ localhost |
| Redis 8.10.3 | `localhost:6379` | ต้องใช้รหัสผ่านจาก `.env` |
| SeaweedFS 4.55 (S3) | http://localhost:8333 | หน้าสถานะ http://localhost:9333 |
| Keycloak 26.8.2 | http://localhost:8080 | realm `km` นำเข้าจาก `docker/keycloak/km-realm.json` |

ทุก port ผูกกับ `127.0.0.1` เท่านั้น

## โครงสร้างไฟล์

```
docker-compose.yml             บริการทั้งหมดสำหรับ localhost
.env.example                   ตัวอย่างตัวแปร (คัดลอกเป็น .env ซึ่งไม่ถูก commit)
docker/postgres/initdb/        สคริปต์สร้างฐานข้อมูลครั้งแรก
docker/keycloak/km-realm.json  realm km: บังคับ 2FA, ปิดสมัครเอง, นโยบายรหัสผ่าน
scripts/smoke_test.py          ทดสอบว่าทุกบริการทำงาน
scripts/build_images.py        เตรียมภาพจาก pic/ ไปเป็นไฟล์ใช้งานใน public/images/
pic/                           ภาพต้นฉบับจาก GPT (รายการและ prompt ใน docs/image-prompts.md)
public/images/                 ภาพที่บีบอัดและจัดขนาดแล้ว พร้อมใช้ในแอป
web/                           แอป Next.js + Payload (ดู web/README.md)
docs/deploy-production.md      ขั้นตอนย้ายขึ้น staging และ production
docs/deploy-server.md          คำสั่งติดตั้งทีละขั้นบน server และย้ายข้อมูล (scripts/export_data.sh, import_data.sh, keycloak_server.sh)
```

## ข้อควรรู้

- ถ้าแก้ `docker/keycloak/km-realm.json` หลังจากเริ่มระบบแล้ว Keycloak จะไม่นำเข้าซ้ำ ต้องลบ realm ในหน้า admin หรือล้างข้อมูลด้วย `docker compose down -v` (ข้อมูลทั้งหมดในเครื่องหาย)
- สคริปต์ใน `docker/postgres/initdb/` ทำงานเฉพาะตอนสร้าง volume ครั้งแรก
- หยุดระบบ: `docker compose down` (ข้อมูลยังอยู่) · ล้างทั้งหมด: `docker compose down -v`

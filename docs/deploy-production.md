# ขั้นตอนย้าย GSIC Knowledge Hub ขึ้นระบบจริง

เอกสารนี้ใช้เมื่อพัฒนาบน localhost เสร็จแล้ว และจะย้ายขึ้น staging แล้วต่อด้วย production
ทุกขั้นใช้ image ชุดเดียวกับที่ทดสอบบน localhost สิ่งที่เปลี่ยนมีแค่ค่าตั้ง (config) และ secret

> สถานะเอกสาร: ร่างแรก 2 ธ.ค. 2569 ตัวอย่าง config ในเอกสารนี้ยังไม่ได้ทดสอบบนเครื่องจริง ให้ทดสอบบน staging ก่อนทุกครั้ง
>
> **คำสั่งติดตั้งทีละขั้นและการย้ายข้อมูลจาก localhost อยู่ใน [deploy-server.md](deploy-server.md)** (6 ธ.ค. 2569 สคริปต์ย้ายข้อมูลทดสอบแล้ว) เอกสารนี้เป็นแผนภาพรวม การอนุมัติ และสถาปัตยกรรมหลายเครื่อง
> แก้ 6 ธ.ค. 2569: Keycloak ย้ายจาก `/auth` เป็น `/sso` เพราะชนกับ `/auth/login` `/auth/callback` `/auth/logout` ของเว็บ และเอา OpenSearch Dashboards ออกจากระบบแล้ว

---

## สารบัญ

1. [ภาพรวมเส้นทาง](#1-ภาพรวมเส้นทาง)
2. [ไทม์ไลน์](#2-ไทม์ไลน์)
3. [ขั้นที่ 1 เตรียมเอกสารและการอนุมัติ (T-8 ถึง T-6 สัปดาห์)](#3-ขั้นที่-1-เตรียมเอกสารและการอนุมัติ)
4. [ขั้นที่ 2 เตรียมเครื่องและเครือข่าย (T-6 ถึง T-4 สัปดาห์)](#4-ขั้นที่-2-เตรียมเครื่องและเครือข่าย)
5. [ขั้นที่ 3 ปรับค่าจาก localhost เป็นระบบจริง](#5-ขั้นที่-3-ปรับค่าจาก-localhost-เป็นระบบจริง)
6. [ขั้นที่ 4 ตั้ง CI/CD](#6-ขั้นที่-4-ตั้ง-cicd)
7. [ขั้นที่ 5 ซ้อมบน staging (T-4 ถึง T-2 สัปดาห์)](#7-ขั้นที่-5-ซ้อมบน-staging)
8. [ขั้นที่ 6 เตรียมข้อมูลและผู้ใช้](#8-ขั้นที่-6-เตรียมข้อมูลและผู้ใช้)
9. [ขั้นที่ 7 รายการตรวจก่อนวันเปิดใช้ (T-1 สัปดาห์)](#9-ขั้นที่-7-รายการตรวจก่อนวันเปิดใช้)
10. [ขั้นที่ 8 วันเปิดใช้ทีละช่วงเวลา (D-day)](#10-ขั้นที่-8-วันเปิดใช้)
11. [แผนย้อนกลับ (rollback)](#11-แผนย้อนกลับ)
12. [หลังเปิดใช้ (D+1 ถึง D+14 และงานประจำ)](#12-หลังเปิดใช้)
13. [ผู้รับผิดชอบ](#13-ผู้รับผิดชอบ)

---

## 1. ภาพรวมเส้นทาง

```
localhost (Docker Desktop)  →  staging (เครื่องทดสอบ)  →  production
   pnpm dev + compose             compose + image จาก CI      compose (หรือ Kubernetes ภายหลัง)
   ค่าทดสอบใน .env                 ข้อมูลจริงที่ปิดบังแล้ว         secret จริง, TLS จริง, สำรองข้อมูล
```

| เรื่อง | localhost | staging | production |
|---|---|---|---|
| ที่ตั้ง | เครื่องนักพัฒนา | data center สสช. (ศท.) หรือ GDCC | data center สสช. (ศท.) หรือ GDCC |
| ผู้ใช้ | นักพัฒนา | ผู้ใช้นำร่อง ทีม KM | บุคลากร ศย. ทั้งหมด |
| ข้อมูล | ข้อมูลตัวอย่าง | สำเนาที่ปิดบังข้อมูลส่วนบุคคลแล้ว | ข้อมูลจริง |
| Keycloak | `start-dev` | `start` (โหมดจริง) | `start` (โหมดจริง) |
| OpenSearch security | ปิด | เปิด | เปิด |
| S3 (SeaweedFS) | ไม่มีกุญแจ | มีกุญแจแยกต่อบริการ | มีกุญแจแยกต่อบริการ |
| TLS | ไม่มี | มี (ใบรับรองภายในได้) | มี (ใบรับรองจริง) |
| สำรองข้อมูล | ไม่มี | ทดสอบกู้คืน | ทุกวัน + ทดสอบกู้คืนรายไตรมาส |

---

## 2. ไทม์ไลน์

| ช่วง | งานหลัก | ผลที่ต้องได้ |
|---|---|---|
| T-8 ถึง T-6 สัปดาห์ | เอกสาร อนุมัติ ขอโดเมนและเครื่อง | หนังสืออนุมัติ, ใบขอใช้ทรัพยากรกับ ศท. |
| T-6 ถึง T-4 สัปดาห์ | ติดตั้งเครื่อง staging และ production, ตั้ง CI/CD | เครื่องพร้อม, pipeline ส่งขึ้น staging อัตโนมัติ |
| T-4 ถึง T-2 สัปดาห์ | ซ้อมบน staging, UAT, ทดสอบเจาะระบบ, ซ้อมกู้คืน | รายงานผล UAT และ pentest ที่ปิดประเด็นร้ายแรงแล้ว |
| T-2 ถึง T-1 สัปดาห์ | นำเข้าข้อมูลตั้งต้น, เตรียมบัญชีผู้ใช้, สื่อสารผู้ใช้ | ข้อมูลตั้งต้นใน staging ผ่านการตรวจ, รายชื่อผู้ใช้รอบแรก |
| T-1 สัปดาห์ | รายการตรวจก่อนเปิดใช้, หยุดเปลี่ยนแปลงโค้ด | ผ่านรายการตรวจทุกข้อ |
| D-day | ย้ายขึ้น production ตามลำดับเวลา | ระบบเปิดใช้, smoke test ผ่าน |
| D+1 ถึง D+14 | ดูแลใกล้ชิด (hypercare) | ปัญหาร้ายแรงปิดภายใน 1 วันทำการ |

---

## 3. ขั้นที่ 1 เตรียมเอกสารและการอนุมัติ

1. **หนังสือขออนุมัติเปิดใช้ระบบ** เสนอผู้อำนวยการ ศย. ระบุวัตถุประสงค์ กลุ่มผู้ใช้ วันเปิดใช้ ผู้รับผิดชอบ
2. **ประสานศูนย์เทคโนโลยีสารสนเทศและการสื่อสาร (ศท.)** เรื่อง
   - เครื่อง (VM) ตามสเปกในขั้นที่ 2 หรือใช้ GDCC
   - ชื่อโดเมน เช่น `km.<โดเมนของ สสช.>` สำหรับ production และ `km-staging.<โดเมน>` สำหรับ staging
   - ใบรับรอง TLS
   - กฎ firewall: เปิดเข้าเฉพาะพอร์ต 443 ที่ Nginx
   - ช่องทางเข้าดูแลเครื่อง (VPN / bastion)
   - การเข้าถึงจากภายนอก: ถ้าจะให้ฝังความรู้ชั้นสาธารณะในเว็บอื่น ต้องเปิดเฉพาะเส้นทาง `/embed/*`, `/k/*` และ `/api/oembed` ออกภายนอก ส่วนอื่นเข้าได้จากเครือข่าย สสช. เท่านั้น
3. **ข้อมูลส่วนบุคคล (PDPA)**
   - ระบบเก็บข้อมูลบุคลากร (ชื่อ กลุ่มงาน ประวัติการใช้งาน) จึงต้องมีประกาศความเป็นส่วนตัว (privacy notice) ประสานกลุ่มวิจัยและพัฒนา (กวจ.ศย.) ซึ่งดูแล Privacy Notice ของ สสช.
   - ประเมินว่าต้องทำ DPIA หรือไม่ บันทึกกิจกรรมการประมวลผล (RoPA)
4. **นโยบายความมั่นคงปลอดภัย** ตรวจกับประกาศ สสช. เรื่องนโยบายและแนวปฏิบัติในการรักษาความมั่นคงปลอดภัยด้านสารสนเทศ พ.ศ. 2569
5. **บัญชีระบบสารสนเทศ** ขึ้นทะเบียนระบบตามแนวทางของ สสช. (ถ้ามี)
6. **เลือกผู้ดูแลระบบอย่างน้อย 2 คน** สำหรับ Keycloak และเครื่อง (เพื่อรีเซ็ตให้กันได้)

---

## 4. ขั้นที่ 2 เตรียมเครื่องและเครือข่าย

### 4.1 สเปกเครื่อง (ข้อเสนอเริ่มต้นสำหรับผู้ใช้หลักร้อยคน)

| เครื่อง | บริการ | vCPU | RAM | ดิสก์ |
|---|---|---|---|---|
| VM1 แอป | Nginx, Next.js + Payload, worker, Keycloak, Redis | 4 | 8 GB | 80 GB SSD |
| VM2 ข้อมูล | PostgreSQL, OpenSearch, SeaweedFS | 8 | 16 GB | 100 GB SSD (ฐานข้อมูล/ดัชนี) + 500 GB (ไฟล์) |
| VM3 ดูแลระบบ | Prometheus, Grafana, Loki, งานสำรองข้อมูล | 2 | 4 GB | 500 GB (เก็บสำรอง) |
| staging | ทุกบริการในเครื่องเดียว | 4 | 16 GB | 200 GB |

ตัวเลขอ้างอิงจากการวัดบน localhost: ทั้งชุดใช้หน่วยความจำราว 3 GB ตอนว่าง (OpenSearch heap 1 GB) บน production ตั้ง heap ของ OpenSearch ราวครึ่งหนึ่งของ RAM ที่ให้ OpenSearch แต่ไม่เกิน 31 GB

### 4.2 ติดตั้งระบบปฏิบัติการ (ทุกเครื่อง)

1. Ubuntu Server 24.04 LTS หรือ RHEL 9 ตามมาตรฐานของ ศท.
2. ติดตั้ง Docker Engine และ Docker Compose plugin จาก repository ทางการของ Docker
3. ปิด login ด้วยรหัสผ่านทาง SSH ใช้กุญแจเท่านั้น, ปิด login ของ root
4. เปิด firewall (ufw / firewalld) อนุญาตเฉพาะพอร์ตที่จำเป็นระหว่างเครื่อง
5. ตั้งอัปเดตความปลอดภัยอัตโนมัติ และ sync เวลา (chrony)
6. **เครื่อง VM2 เท่านั้น:** ตั้ง `vm.max_map_count` สำหรับ OpenSearch

   ```bash
   echo "vm.max_map_count=262144" | sudo tee /etc/sysctl.d/99-opensearch.conf
   sudo sysctl --system
   ```

### 4.3 เครือข่ายระหว่างเครื่อง

| จาก | ไป | พอร์ต | เพื่อ |
|---|---|---|---|
| ผู้ใช้ | VM1 Nginx | 443 | เว็บ, หลังบ้าน, login |
| VM1 | VM2 | 5432 | PostgreSQL |
| VM1 | VM2 | 9200 (HTTPS) | OpenSearch |
| VM1 | VM2 | 8333 | S3 (SeaweedFS) |
| VM3 | VM1, VM2 | 9100 และพอร์ต exporter | เก็บ metrics |
| VM3 | VM2 | 5432 | สำรองฐานข้อมูล |

พอร์ตอื่นปิดทั้งหมด ไม่มีบริการใดนอกจาก Nginx ที่เปิดให้ผู้ใช้เข้าตรง

---

## 5. ขั้นที่ 3 ปรับค่าจาก localhost เป็นระบบจริง

ใช้ไฟล์ `docker-compose.yml` เดิมเป็นฐาน แล้วสร้าง `docker-compose.prod.yml` สำหรับทับค่า และเก็บ secret แยก

### 5.1 รายการที่ต้องเปลี่ยน

| บริการ | localhost | ระบบจริง |
|---|---|---|
| ทุกบริการ | ไม่มี `restart` | `restart: unless-stopped` |
| ทุกบริการ | log ไม่จำกัด | จำกัดขนาด log (`max-size: 50m`, `max-file: 5`) และส่งเข้า Loki |
| ทุกบริการ | ไม่จำกัดทรัพยากร | กำหนด `mem_limit` / `cpus` ทุกบริการ |
| secret | `.env` | Docker secrets หรือไฟล์ในเครื่องสิทธิ์ 600 ที่ไม่อยู่ใน Git |
| PostgreSQL | ผู้ใช้ `km` ใช้ร่วมกับ Keycloak | แยกผู้ใช้ `km_app` และ `keycloak` สิทธิ์เฉพาะฐานของตัวเอง |
| PostgreSQL | ไม่มี TLS | บังคับ TLS ระหว่างเครื่อง (`hostssl` ใน `pg_hba.conf`) |
| OpenSearch | `DISABLE_SECURITY_PLUGIN=true` | เปิด security plugin, TLS, ตั้ง `OPENSEARCH_INITIAL_ADMIN_PASSWORD`, สร้างผู้ใช้ของแอปที่มีสิทธิ์เฉพาะ index ของระบบ |
| OpenSearch | heap 1 GB | ตามสเปกเครื่อง, ตั้ง snapshot repository |
| Redis | รหัสผ่านใน `.env` | รหัสผ่านจาก secret, ไม่เปิดพอร์ตออกนอกเครื่อง VM1 |
| SeaweedFS | S3 ไม่มีกุญแจ | ตั้งกุญแจแยกต่อบริการผ่าน `-s3.config` |
| Keycloak | `start-dev --import-realm` | `start` แบบ build ล่วงหน้า, ตั้ง hostname, อยู่หลัง Nginx |
| Keycloak | admin ชั่วคราวจาก `KC_BOOTSTRAP_ADMIN_*` | สร้าง admin ตัวจริงที่มี 2FA แล้วลบ admin ชั่วคราว |
| Keycloak realm | redirect URI `http://localhost:3100/*` | `https://km.<โดเมน>/*` เท่านั้น |
| Nginx | ไม่มี | TLS, security headers, จำกัด `/admin` ของ Keycloak ให้เข้าจากเครือข่ายภายใน |

### 5.2 ตัวอย่าง `docker-compose.prod.yml` (ส่วนสำคัญ)

```yaml
# ใช้คู่กับไฟล์หลัก: docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
x-common: &common
  restart: unless-stopped
  logging:
    driver: json-file
    options: { max-size: "50m", max-file: "5" }

services:
  postgres:
    <<: *common
    ports: !reset []                       # ไม่เปิดพอร์ตออกนอก docker network บนเครื่องเดียวกัน
    mem_limit: 4g

  opensearch:
    <<: *common
    ports: !reset []
    environment:
      DISABLE_SECURITY_PLUGIN: "false"
      DISABLE_INSTALL_DEMO_CONFIG: "true"
      OPENSEARCH_INITIAL_ADMIN_PASSWORD: ${OPENSEARCH_ADMIN_PASSWORD}
      OPENSEARCH_JAVA_OPTS: "-Xms4g -Xmx4g"
    volumes:
      - osdata:/usr/share/opensearch/data
      - ./deploy/opensearch/certs:/usr/share/opensearch/config/certs:ro
      - ./deploy/opensearch/opensearch.yml:/usr/share/opensearch/config/opensearch.yml:ro
    mem_limit: 8g

  redis:
    <<: *common
    ports: !reset []

  seaweedfs:
    <<: *common
    ports: !reset []
    command: "server -dir=/data -ip=seaweedfs -ip.bind=0.0.0.0 -filer -s3 -s3.port=8333 -s3.config=/etc/seaweedfs/s3.json"
    volumes:
      - s3data:/data
      - ./deploy/seaweedfs/s3.json:/etc/seaweedfs/s3.json:ro

  keycloak:
    <<: *common
    ports: !reset []
    command: ["start", "--optimized"]
    environment:
      KC_HOSTNAME: https://km.example.go.th/sso     # แก้เป็นโดเมนจริง
      KC_HTTP_RELATIVE_PATH: /sso                    # ไม่ใช้ /auth เพราะชนกับ /auth/login ของเว็บ
      KC_PROXY_HEADERS: xforwarded
      KC_HTTP_ENABLED: "true"                        # TLS จบที่ Nginx
      KC_HEALTH_ENABLED: "true"
      KC_METRICS_ENABLED: "true"
```

หมายเหตุ:

- ไวยากรณ์ `!reset` ใช้ได้ใน Docker Compose v2.24 ขึ้นไป ถ้าใช้ไม่ได้ให้แยกไฟล์ compose ของ production ทั้งไฟล์แทน
- Keycloak โหมด `--optimized` ต้องสร้าง image ของตัวเองที่รัน `kc.sh build` ไว้แล้ว ทำใน CI
- ไฟล์ `deploy/seaweedfs/s3.json` และใบรับรองห้าม commit เก็บเป็น secret ของ CI หรือบนเครื่องเท่านั้น

### 5.3 ตัวอย่างกุญแจ S3 ของ SeaweedFS (`deploy/seaweedfs/s3.json`)

```json
{
  "identities": [
    {
      "name": "km-app",
      "credentials": [{ "accessKey": "<สุ่มใหม่>", "secretKey": "<สุ่มใหม่>" }],
      "actions": ["Read:km-media", "Write:km-media", "List:km-media", "Tagging:km-media"]
    },
    {
      "name": "backup",
      "credentials": [{ "accessKey": "<สุ่มใหม่>", "secretKey": "<สุ่มใหม่>" }],
      "actions": ["Read", "List"]
    }
  ]
}
```

### 5.4 Nginx (ส่วนสำคัญ)

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name km.example.go.th;                  # แก้เป็นโดเมนจริง

    ssl_certificate     /etc/nginx/certs/fullchain.pem;
    ssl_certificate_key /etc/nginx/certs/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Content-Security-Policy "frame-ancestors 'self'" always;   # หน้าทั่วไปห้ามถูกฝัง

    client_max_body_size 500m;                     # อัปโหลดวิดีโอ

    location /embed/ {                             # หน้าฝัง: แอปตั้ง frame-ancestors เองตามชั้นข้อมูล
        # ต้องมี add_header ในบล็อกนี้ เพื่อไม่ให้รับ frame-ancestors 'self' จากระดับ server มาบล็อกการฝัง
        add_header Strict-Transport-Security "max-age=31536000" always;
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy strict-origin-when-cross-origin always;
        proxy_pass http://app:3100;                # CSP มาจากแอป อย่าใช้ proxy_hide_header กับ CSP
    }

    location /sso/admin/ {                         # หน้าจัดการ Keycloak เข้าได้จากเครือข่ายภายในเท่านั้น
        allow 10.0.0.0/8;                          # แก้เป็นช่วง IP ของ สสช.
        deny all;
        proxy_pass http://keycloak:8080;
    }

    location /sso/ {
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_pass http://keycloak:8080;
    }

    location / {
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_pass http://app:3100;
    }
}
```

### 5.5 Keycloak realm สำหรับระบบจริง

1. คัดลอก `docker/keycloak/km-realm.json` เป็นไฟล์ของ production
2. แก้ `redirectUris`, `webOrigins`, `post.logout.redirect.uris` เป็นโดเมนจริง
3. นำเข้าครั้งเดียวตอนติดตั้ง หลังจากนั้นแก้ผ่านหน้า admin และ export เก็บไว้ทุกครั้งที่เปลี่ยน
4. สร้าง admin ตัวจริง 2 คนใน realm `master` พร้อม 2FA แล้วลบผู้ใช้ admin ชั่วคราว
5. สร้าง secret ใหม่ของ client `km-app` และ `km-admin-api` แล้วเก็บเป็น secret ของแอป

---

## 6. ขั้นที่ 4 ตั้ง CI/CD

ใช้ GitLab CI (หรือระบบที่ ศท. ใช้อยู่) ทุก commit ผ่านขั้นตอนเดียวกัน

| ลำดับ | ขั้น | รายละเอียด | ถ้าไม่ผ่าน |
|---|---|---|---|
| 1 | lint + test | `pnpm lint`, `pnpm test`, `pytest` ของ AI service | หยุด |
| 2 | build image | tag เป็นเลขเวอร์ชัน (`v1.2.0`) และ git SHA | หยุด |
| 3 | สแกนช่องโหว่ | Trivy สแกน image และ dependency, gitleaks สแกนความลับในโค้ด | หยุดเมื่อพบระดับ High/Critical |
| 4 | push | เก็บ image ใน registry ภายใน | หยุด |
| 5 | deploy staging | อัตโนมัติเมื่อ merge เข้า `main` แล้วรัน smoke test | แจ้งทีม |
| 6 | deploy production | กดเองหลังผู้รับผิดชอบอนุมัติ ใช้ tag เวอร์ชันเท่านั้น ไม่ใช้ `latest` | ย้อนกลับตามหัวข้อ 11 |

อัปเดตเวอร์ชันของ image และแพ็กเกจด้วย Renovate เดือนละครั้ง แพตช์ความปลอดภัยของ Keycloak, PostgreSQL, Nginx ภายใน 7 วัน

---

## 7. ขั้นที่ 5 ซ้อมบน staging

1. **ติดตั้งเหมือน production ทุกอย่าง** ต่างแค่ขนาดเครื่องและโดเมน
2. **รัน smoke test** ปรับ `scripts/smoke_test.py` ให้ชี้ URL ของ staging (เพิ่มตัวเลือก URL และการยืนยันตัวตนของ OpenSearch / S3)
3. **ทดสอบการใช้งาน (UAT)** กับผู้ใช้นำร่อง (กจร.ศย. และ กมส.ศย.) ตามสถานการณ์:
   - admin สร้างบัญชี ออกลิงก์ ผู้ใช้ตั้งรหัสผ่าน สแกน QR และ login
   - ผู้เขียนสร้างร่างจากแม่แบบ แนบรูป โค้ด ลิงก์ แล้วส่งตรวจ
   - ผู้ตรวจของกลุ่มเจ้าของอนุมัติ ทีม KM เผยแพร่
   - คนต่างกลุ่มเสนอแก้ไข
   - ค้นหาคำไทย ค้นด้วย AI ผู้ช่วย ตรวจว่าไม่เห็นเนื้อหาที่ไม่มีสิทธิ์
   - ฝังความรู้ชั้นสาธารณะในหน้าเว็บทดสอบ
4. **ทดสอบเจาะระบบ (pentest)** โดยผู้ทดสอบภายนอกหรือ ศท. ปิดประเด็นระดับสูงและวิกฤตก่อนเปิดใช้
5. **ทดสอบรับโหลด** ด้วย k6: ผู้ใช้พร้อมกัน 100 คน ค้นหาและเปิดหน้าความรู้ เป้าหมาย: เวลาตอบสนอง p95 ไม่เกิน 1 วินาที
6. **ซ้อมสำรองและกู้คืน** กู้ฐานข้อมูลและไฟล์จากข้อมูลสำรองลงเครื่องเปล่า แล้วสร้างดัชนี OpenSearch ใหม่จากฐานข้อมูล จับเวลาจริง (เป้าหมายกู้คืนภายใน 4 ชั่วโมง)
7. **ซ้อมย้อนกลับ** ย้อนจากเวอร์ชันใหม่ไปเวอร์ชันก่อนหน้าตามหัวข้อ 11

---

## 8. ขั้นที่ 6 เตรียมข้อมูลและผู้ใช้

### 8.1 ข้อมูลตั้งต้น

1. นำเข้ากลุ่มงาน 9 กลุ่ม หมวดความรู้ คำศัพท์ควบคุม และแม่แบบ ผ่าน seed script ที่อยู่ใน Git
2. นำเข้าเอกสารเดิมบน staging ก่อน ให้เจ้าของความรู้ตรวจ
3. ย้ายข้อมูลที่ตรวจแล้วจาก staging ไป production:
   - ใช้ `scripts/export_data.sh` บนเครื่องต้นทาง และ `scripts/import_data.sh` บนเครื่องปลายทาง (ฐาน `km` + `keycloak` + ไฟล์แนบ พร้อมตรวจ checksum และจำนวนแถว) ขั้นตอนเต็มอยู่ใน [deploy-server.md](deploy-server.md) หัวข้อ 5
   - ดัชนีค้นหา: **ไม่ย้าย** ให้สั่งสร้างดัชนีใหม่จากฐานข้อมูลบน production
4. ตรวจนับ: จำนวนความรู้ ไฟล์แนบ และผลค้นหาตัวอย่าง 20 คำต้องตรงกับ staging

### 8.2 บัญชีผู้ใช้

1. ทีม KM รวบรวมรายชื่อ บทบาท และกลุ่มงาน ส่งให้ admin
2. admin สร้างบัญชีทีละกลุ่มงาน และออกลิงก์ activate (ใช้ครั้งเดียว อายุ 72 ชั่วโมง)
3. ส่งลิงก์ทางแชตส่วนตัวหรือส่งต่อหน้า พร้อมคู่มือ 1 หน้า (ติดตั้ง Authenticator, ตั้งรหัสผ่าน, สแกน QR)
4. ติดตามรายชื่อที่ยังไม่ activate ในหน้าจัดการผู้ใช้ ออกลิงก์ใหม่ให้คนที่ลิงก์หมดอายุ

---

## 9. ขั้นที่ 7 รายการตรวจก่อนวันเปิดใช้

**โครงสร้างพื้นฐาน**
- [ ] DNS ของโดเมนชี้ถูกเครื่อง, ใบรับรอง TLS ใช้ได้และตั้งเตือนก่อนหมดอายุ 30 วัน
- [ ] firewall เปิดเฉพาะ 443 จากผู้ใช้, พอร์ตภายในปิดจากภายนอก
- [ ] `vm.max_map_count` ตั้งแล้วบน VM2
- [ ] เวลาเครื่องตรงกันทุกเครื่อง

**ความปลอดภัย**
- [ ] ไม่มี secret ใน Git (gitleaks ผ่าน), `.env` ของ localhost ไม่ถูกใช้บนระบบจริง
- [ ] OpenSearch เปิด security plugin และ TLS
- [ ] S3 มีกุญแจ ทดสอบแล้วว่าเขียนโดยไม่มีกุญแจไม่ได้
- [ ] Keycloak: ลบ admin ชั่วคราวแล้ว, admin ตัวจริงมี 2FA, `/sso/admin` เข้าได้จากภายในเท่านั้น
- [ ] ปิดหน้าเครื่องมือที่ไม่ใช้ (หน้าสถานะ SeaweedFS พอร์ต 9333)
- [ ] ผลทดสอบเจาะระบบปิดประเด็นระดับสูงและวิกฤตแล้ว

**ข้อมูลและการกู้คืน**
- [ ] สำรองข้อมูลอัตโนมัติทำงาน และกู้คืนสำเร็จอย่างน้อย 1 ครั้ง
- [ ] มีข้อมูลสำรองล่าสุดก่อนวันเปิดใช้

**การเฝ้าระวัง**
- [ ] Grafana มี dashboard ของทุกบริการ
- [ ] ตั้งเตือน: เว็บล่ม, ดิสก์เกิน 80%, สำรองข้อมูลล้มเหลว, ใบรับรองใกล้หมดอายุ, login ล้มเหลวผิดปกติ
- [ ] การเตือนส่งถึงทีมผ่าน Teams หรือ LINE OA

**ผู้ใช้**
- [ ] ประกาศความเป็นส่วนตัวขึ้นในระบบ
- [ ] คู่มือผู้ใช้และคู่มือผู้ดูแลพร้อม
- [ ] แจ้งวันเปิดใช้และช่องทางแจ้งปัญหาให้ผู้ใช้
- [ ] หยุดรับการเปลี่ยนแปลงโค้ด (code freeze) ยกเว้นแก้ปัญหาร้ายแรง

---

## 10. ขั้นที่ 8 วันเปิดใช้

ตัวอย่างลำดับเวลา (ปรับตามจริง) ควรเปิดใช้วันอังคารถึงพฤหัสบดี ไม่ใช่วันศุกร์หรือก่อนวันหยุด

| เวลา | งาน | ผู้ทำ |
|---|---|---|
| 08:30 | ประชุมสั้นยืนยันว่าทุกคนพร้อม, ทบทวนเกณฑ์ย้อนกลับ | ทุกคน |
| 09:00 | ขึ้นหน้า “ปิดปรับปรุง” ที่ Nginx | DevOps |
| 09:15 | สำรองฐานข้อมูลและไฟล์ของ production (ถ้ามีข้อมูลแล้ว) | DevOps |
| 09:30 | deploy เวอร์ชันที่ tag ไว้ ด้วย pipeline | DevOps |
| 10:00 | รัน migration ของ Payload, นำเข้าข้อมูลตั้งต้น | นักพัฒนา |
| 10:30 | สร้างดัชนี OpenSearch ใหม่จากฐานข้อมูล | นักพัฒนา |
| 11:00 | smoke test อัตโนมัติ + ทดสอบด้วยมือตามรายการ UAT ย่อ 10 ข้อ | นักพัฒนา, ทีม KM |
| 11:30 | ตัดสินใจ: ไปต่อหรือย้อนกลับ | หัวหน้าโครงการ |
| 11:45 | เอาหน้าปิดปรับปรุงออก เปิดให้กลุ่มนำร่องก่อน | DevOps |
| 13:00 | ทยอยออกลิงก์ activate ให้กลุ่มงานที่เหลือ | admin |
| 16:00 | สรุปผลวันแรก ปัญหาที่พบ และแผนวันถัดไป | ทุกคน |

---

## 11. แผนย้อนกลับ

**เกณฑ์ที่ต้องย้อนกลับ** (ตัดสินโดยหัวหน้าโครงการ)
- ผู้ใช้ login ไม่ได้ และแก้ไม่ได้ภายใน 30 นาที
- ข้อมูลผิดหรือหาย หรือเห็นเนื้อหาที่ไม่มีสิทธิ์อ่าน
- ระบบล่มซ้ำหลายครั้งในชั่วโมงเดียว

**ขั้นตอน**
1. ขึ้นหน้า “ปิดปรับปรุง” ที่ Nginx
2. deploy image เวอร์ชันก่อนหน้า (tag ก่อนหน้าใน registry)
3. ถ้า migration เปลี่ยนโครงสร้างฐานข้อมูล ให้กู้ฐานข้อมูลจากข้อมูลสำรองของเช้าวันนั้น
4. สร้างดัชนีค้นหาใหม่จากฐานข้อมูล
5. รัน smoke test แล้วเปิดระบบ
6. แจ้งผู้ใช้ และบันทึกสาเหตุเพื่อแก้ก่อนลองใหม่

ทุก migration ต้องเขียนให้ย้อนกลับได้ หรือแยกเป็นสองรอบ (เพิ่มคอลัมน์ก่อน ลบทีหลัง)

---

## 12. หลังเปิดใช้

### 12.1 ดูแลใกล้ชิด 2 สัปดาห์แรก (hypercare)
- ทีมพัฒนาเฝ้าระบบทุกวันทำการ ดู log, metrics, คำค้นที่ไม่พบผล
- ปัญหาร้ายแรงแก้ภายใน 1 วันทำการ ปัญหาทั่วไปรวบรวมทำรุ่นปรับปรุงทุกสัปดาห์
- ประชุมสั้นทุกวันกับทีม KM 15 นาที

### 12.2 งานประจำ

| ความถี่ | งาน |
|---|---|
| ทุกวัน | สำรองฐานข้อมูล (incremental) และไฟล์, ตรวจการเตือน |
| ทุกสัปดาห์ | สำรองเต็ม, ตรวจลิงก์เสีย, ทบทวน log การ login ล้มเหลว |
| ทุกเดือน | อัปเดตเวอร์ชันตาม Renovate (ผ่าน staging ก่อน), ทบทวนการใช้ทรัพยากร |
| ทุกไตรมาส | ทดสอบกู้คืนจริง, ทบทวนบัญชีผู้ใช้ (ปิดบัญชีคนที่ย้ายออก), ทบทวนผู้มีสิทธิ์ admin |
| ทุกปี | ทดสอบเจาะระบบ, ขึ้นรุ่นใหญ่ PostgreSQL ตามแผน, ทบทวนสเปกเครื่อง |

### 12.3 เป้าหมายการกู้คืน
- ข้อมูลหายได้ไม่เกิน 24 ชั่วโมง (RPO)
- กู้ระบบกลับมาได้ภายใน 4 ชั่วโมง (RTO)
- เก็บข้อมูลสำรอง: รายวัน 14 วัน, รายสัปดาห์ 8 สัปดาห์, รายเดือน 12 เดือน และเก็บสำเนาหนึ่งชุดนอกเครื่อง VM2
- เก็บ log ไม่น้อยกว่า 90 วัน

---

## 13. ผู้รับผิดชอบ

| งาน | ผู้รับผิดชอบหลัก | ผู้ร่วม |
|---|---|---|
| อนุมัติเปิดใช้ และตัดสินใจย้อนกลับ | หัวหน้าโครงการ / ผอ.ศย. | ทีม KM |
| เครื่อง เครือข่าย โดเมน TLS | ศท. | DevOps ของโครงการ |
| CI/CD, deploy, สำรองข้อมูล, เฝ้าระวัง | DevOps ของโครงการ | ศท. |
| migration, ข้อมูลตั้งต้น, แก้ปัญหาโค้ด | นักพัฒนา | — |
| บัญชีผู้ใช้ ลิงก์ activate | ผู้ดูแลระบบ (อย่างน้อย 2 คน) | ทีม KM |
| UAT, คู่มือผู้ใช้, สื่อสารผู้ใช้ | ทีม KM | Knowledge Champion 9 กลุ่มงาน |
| ประกาศความเป็นส่วนตัว, ความมั่นคงปลอดภัย | กวจ.ศย. | ศท. |

# คู่มือติดตั้ง GSIC Knowledge Hub บน server และย้ายข้อมูลจาก localhost

ฉบับ 6 ธ.ค. 2569 · ใช้คู่กับ [deploy-production.md](deploy-production.md) (แผนภาพรวม การอนุมัติ และสถาปัตยกรรมหลายเครื่อง)

คู่มือนี้เป็นขั้นตอนลงมือจริงบน **server เครื่องเดียว** (ใช้ได้ทั้ง staging และระบบจริงขนาดเล็ก) ทำตามลำดับจากบนลงล่าง
ทุกคำสั่งคัดลอกไปรันได้ ส่วนที่ต้องแก้เป็นค่าของหน่วยงานเขียนไว้ใน `<...>`

> **สคริปต์ย้ายข้อมูลทดสอบแล้วบนเครื่องพัฒนา (6 ธ.ค. 2569)** ส่งออก → นำเข้าฐานชื่อทดสอบ → จำนวนแถวตรงทุกตาราง,
> นำเข้าซ้ำถูกปฏิเสธ, `FORCE=1` ถูกปฏิเสธบนเครื่องที่ APP_URL เป็น localhost, ไฟล์แนบชื่อภาษาไทยไปกลับได้ไฟล์เดิมทุกไบต์,
> และ Keycloak โหมด production บนเส้นทาง `/sso` ใช้ฐานที่ย้ายมาได้ secret ใหม่ใช้ได้ secret เดิมถูกปฏิเสธ

---

## สารบัญ

0. [ภาพรวม](#0-ภาพรวม)
1. [เตรียม server](#1-เตรียม-server)
2. [นำโค้ดขึ้น server](#2-นำโค้ดขึ้น-server)
3. [ตั้งค่าลับและไฟล์ตั้งค่า](#3-ตั้งค่าลับและไฟล์ตั้งค่า)
4. [เปิดบริการฐานข้อมูลและที่เก็บไฟล์](#4-เปิดบริการฐานข้อมูลและที่เก็บไฟล์)
5. [ย้ายข้อมูลจาก localhost](#5-ย้ายข้อมูลจาก-localhost)
6. [ติดตั้งและ build เว็บ](#6-ติดตั้งและ-build-เว็บ)
7. [Nginx และ HTTPS](#7-nginx-และ-https)
8. [เปิด Keycloak และเปลี่ยนไปใช้โดเมนจริง](#8-เปิด-keycloak-และเปลี่ยนไปใช้โดเมนจริง)
9. [เปิดเว็บและสร้างดัชนีค้นหา](#9-เปิดเว็บและสร้างดัชนีค้นหา)
10. [ตรวจหลังติดตั้ง](#10-ตรวจหลังติดตั้ง)
11. [งานหลังย้าย: บัญชีผู้ดูแล MCP และสำรองข้อมูล](#11-งานหลังย้าย)
12. [อัปเดตเวอร์ชันครั้งต่อไป](#12-อัปเดตเวอร์ชันครั้งต่อไป)
13. [ย้อนกลับและแก้ปัญหา](#13-ย้อนกลับและแก้ปัญหา)

---

## 0. ภาพรวม

### 0.1 อะไรอยู่ที่ไหน

| ส่วน | localhost (ตอนนี้) | server |
|---|---|---|
| PostgreSQL 18.7 ฐาน `km` และ `keycloak` | Docker | Docker เหมือนเดิม พอร์ตผูก 127.0.0.1 |
| OpenSearch 3.10.1 | Docker | Docker เหมือนเดิม heap 2 GB |
| SeaweedFS 4.55 (S3) | Docker ไม่มีกุญแจ | Docker **มีกุญแจ** ผ่าน `s3.json` |
| Redis 8.10.3 | Docker | Docker (เว็บยังไม่ได้ใช้ เปิดไว้รองรับงานถัดไป) |
| Keycloak 26.8.2 | `start-dev` ที่ `http://localhost:8080` | `start` โหมด production ที่ `https://kmgsic.gdcatalog.go.th/sso` |
| เว็บ Next.js + Payload | `pnpm start` ที่ 127.0.0.1:3100 | `pnpm start` ผ่าน systemd ที่ 127.0.0.1:3100 |
| HTTPS | ไม่มี | Nginx หน้าทุกบริการ เปิดพอร์ต 443 พอร์ตเดียว |

### 0.2 ข้อมูลที่ย้าย

| ข้อมูล | ย้ายอย่างไร | หมายเหตุ |
|---|---|---|
| ฐาน `km` (ความรู้ ประวัติแก้ไข ผู้ใช้ สิทธิ์ คะแนน สถิติ โทเคน MCP บันทึกตรวจสอบ) | `pg_dump` → `pg_restore` | ตารางทั้งหมด รวมประวัติ migration |
| ฐาน `keycloak` (บัญชี รหัสผ่านที่ hash แล้ว 2FA ตั้งค่า realm ธีม) | `pg_dump` → `pg_restore` | ผู้ใช้ **ไม่ต้อง** ตั้งรหัสหรือสแกน QR ใหม่ |
| ไฟล์แนบใน bucket `km-media` | อ่านผ่าน S3 API เขียนเป็นโฟลเดอร์ แล้วอัปโหลดกลับ | ตรวจขนาดทุกไฟล์ |
| ดัชนี OpenSearch | **ไม่ย้าย** สร้างใหม่ด้วย `pnpm reindex` | ใช้เวลาไม่กี่วินาทีต่อร้อยเรื่อง |
| Redis | **ไม่ย้าย** | ยังไม่มีข้อมูลที่ต้องเก็บ |
| session ที่ login ค้าง | **ไม่ย้าย** | ใช้ `PAYLOAD_SECRET` ใหม่ ทุกคน login ใหม่หนึ่งครั้ง |

ส่วนที่ "ไม่ปลอดภัยถ้าย้ายตามเดิม" และคู่มือนี้เปลี่ยนให้:

- secret ของ client Keycloak (`km-app`, `km-admin-api`) สร้างใหม่ในขั้น 8
- บัญชีผู้ดูแล realm `master` ของ Keycloak ย้ายมาพร้อมฐาน รหัสเดียวกับเครื่องพัฒนา **ต้องเปลี่ยน** ในขั้น 11.1
- รหัสผ่าน PostgreSQL, Redis, กุญแจ S3 และ `PAYLOAD_SECRET` สุ่มใหม่บน server ในขั้น 3

### 0.3 สิ่งที่ต้องมีก่อนเริ่ม

| รายการ | ขั้นต่ำ |
|---|---|
| server | Ubuntu Server 24.04 LTS, 4 vCPU, RAM 16 GB (ขั้น build ใช้หน่วยความจำมาก ถ้ามี 8 GB ต้องเพิ่ม swap 8 GB), ดิสก์ 100 GB |
| บัญชี | ผู้ใช้ที่ `sudo` ได้ และเข้าทาง SSH ด้วยกุญแจ |
| โดเมน | `kmgsic.gdcatalog.go.th` ชี้มาที่ IP ของ server |
| ใบรับรอง TLS | จาก ศท. (CA ภายใน) หรือ Let's Encrypt ถ้า server ออกอินเทอร์เน็ตได้ |
| อินเทอร์เน็ตขาออก | ดึง image ของ Docker และแพ็กเกจของ Node (ถ้าไม่มี ใช้วิธีออฟไลน์ในหัวข้อ 1.4 และ 6.1) |
| ช่วงเวลา | ประมาณ 2–3 ชั่วโมง ช่วงย้ายข้อมูลจริงหยุดแก้เนื้อหาประมาณ 15 นาที |

คู่มือนี้ใช้โดเมนระบบจริงด้านล่าง ให้แทนที่บัญชี SSH และ IP ด้วยค่าของ server:

```bash
DOMAIN=kmgsic.gdcatalog.go.th          # โดเมนของเว็บ
SERVER=admin@<IP ของ server>      # บัญชี SSH
```

---

## 1. เตรียม server

รันบน **server** ทั้งหมด

### 1.1 อัปเดตระบบ เวลา และผู้ใช้ของระบบ

```bash
sudo apt-get update && sudo apt-get -y upgrade
sudo timedatectl set-timezone Asia/Bangkok
sudo apt-get install -y ca-certificates curl git openssl unattended-upgrades

# ผู้ใช้เฉพาะของระบบ KM และโฟลเดอร์ติดตั้ง
sudo useradd --system --create-home --home-dir /opt/km --shell /bin/bash km
sudo mkdir -p /opt/km/app /opt/km/backups
sudo chown -R km:km /opt/km
```

### 1.2 ติดตั้ง Docker Engine และ Compose plugin (repository ทางการ)

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker km
docker compose version            # ต้องเป็น v2.24 ขึ้นไป (ใช้ !override ในไฟล์ compose)
```

### 1.3 ค่าระบบที่ OpenSearch ต้องการ และ swap

```bash
echo 'vm.max_map_count=262144' | sudo tee /etc/sysctl.d/99-opensearch.conf
sudo sysctl --system

# เฉพาะเครื่อง RAM 8 GB: เพิ่ม swap สำหรับขั้น build
sudo fallocate -l 8G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 1.4 ดึง image ล่วงหน้า (ตรวจเวอร์ชันให้ตรงกับเครื่องพัฒนา)

```bash
for i in postgres:18.7 opensearchproject/opensearch:3.10.1 redis:8.10.3-alpine \
         chrislusf/seaweedfs:4.55 quay.io/keycloak/keycloak:26.8.2; do sudo docker pull "$i"; done
```

ถ้า server ออกอินเทอร์เน็ตไม่ได้ ให้ส่ง image จากเครื่องพัฒนาแทน (รันบน **localhost** ใน Git Bash):

```bash
docker save postgres:18.7 opensearchproject/opensearch:3.10.1 redis:8.10.3-alpine \
  chrislusf/seaweedfs:4.55 quay.io/keycloak/keycloak:26.8.2 | gzip > ../km-images.tar.gz
scp ../km-images.tar.gz $SERVER:/tmp/
# แล้วบน server:  gunzip -c /tmp/km-images.tar.gz | sudo docker load
```

### 1.5 ติดตั้ง Node.js 24 และ pnpm 11

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pnpm@11
node -v && pnpm -v                # v24.x และ 11.x
```

### 1.6 Firewall

```bash
sudo apt-get install -y ufw
sudo ufw default deny incoming
sudo ufw allow from <ช่วง IP ของผู้ดูแล เช่น 10.10.0.0/16> to any port 22 proto tcp
sudo ufw allow 443/tcp
sudo ufw allow 80/tcp             # เฉพาะเพื่อ redirect ไป https และต่ออายุ Let's Encrypt
sudo ufw enable
sudo ufw status verbose
```

พอร์ตของ PostgreSQL, OpenSearch, S3, Redis, Keycloak และเว็บผูกกับ 127.0.0.1 อยู่แล้ว ภายนอกเข้าไม่ได้แม้ firewall ปิด
ข้อควรระวัง: Docker เขียนกฎ iptables เอง ถ้าแก้ `ports:` เป็น `0.0.0.0` พอร์ตจะเปิดออกนอกเครื่องโดยไม่ผ่าน ufw

---

## 2. นำโค้ดขึ้น server

### 2.1 วิธี ก: แพ็กไฟล์จากเครื่องพัฒนา (ใช้ได้เสมอ)

รันบน **localhost** ใน Git Bash ที่โฟลเดอร์โปรเจกต์ ไม่รวมค่าลับ ไฟล์ build ข้อมูลสำรอง และไฟล์ที่ห้ามแจกต่อ

```bash
cd ~/Documents/work_directory/km_nsogsic
tar --exclude=node_modules --exclude=.next --exclude='.next-*' --exclude=backups \
    --exclude=ex_html --exclude=pic --exclude=km-plan-budget.html \
    --exclude=.env --exclude='.env.test' --exclude='*.bak' --exclude='*.bak-*' \
    --exclude=__pycache__ --exclude=.pytest_cache --exclude='*.tsbuildinfo' --exclude='*.log' \
    -czf ../km-app.tar.gz .
tar -tzf ../km-app.tar.gz | grep -E '(^|/)\.env'     # ต้องเห็นแค่ .env.example สองไฟล์
scp ../km-app.tar.gz $SERVER:/tmp/
```

บน **server**:

```bash
sudo -iu km
tar -xzf /tmp/km-app.tar.gz -C /opt/km/app
ls /opt/km/app                     # docker-compose.yml  docker  docs  scripts  web ...
```

(ทดสอบแล้ว: ไฟล์ประมาณ 5 MB ราว 970 ไฟล์ ไม่มี `.env` ติดไป)

### 2.2 วิธี ข: git clone (เมื่อโค้ดอยู่ใน repository ภายในแล้ว)

```bash
sudo -iu km
git clone <URL ของ repository> /opt/km/app      # ใช้ deploy key แบบอ่านอย่างเดียว
cd /opt/km/app && git checkout <tag เวอร์ชัน เช่น v1.0.0>
```

ทั้งสองวิธีต่อจากนี้ทำในชื่อผู้ใช้ `km` ที่โฟลเดอร์ `/opt/km/app` ยกเว้นคำสั่งที่ขึ้นต้นด้วย `sudo` ให้รันจากบัญชีผู้ดูแล

---

## 3. ตั้งค่าลับและไฟล์ตั้งค่า

ค่าลับทุกตัวสุ่มใหม่บน server ไม่คัดลอกจากเครื่องพัฒนา ไม่พิมพ์ออกจอ และไม่ commit

### 3.1 สร้างไฟล์ `.env` (Docker) และ `web/.env` (เว็บ) พร้อมกัน

```bash
cd /opt/km/app
DOMAIN=kmgsic.gdcatalog.go.th
umask 077
PGPW=$(openssl rand -hex 24); S3K=$(openssl rand -hex 12); S3S=$(openssl rand -hex 24)

cat > .env <<EOF
POSTGRES_PASSWORD=$PGPW
REDIS_PASSWORD=$(openssl rand -hex 24)
KC_ADMIN_USER=bootstrap-admin
KC_ADMIN_PASSWORD=$(openssl rand -hex 24)
EOF

cat > web/.env <<EOF
DATABASE_URL=postgres://km:$PGPW@127.0.0.1:5432/km
PAYLOAD_SECRET=$(openssl rand -hex 32)
S3_ENDPOINT=http://127.0.0.1:8333
S3_BUCKET=km-media
S3_ACCESS_KEY=$S3K
S3_SECRET_KEY=$S3S
APP_URL=https://$DOMAIN
KEYCLOAK_URL=https://$DOMAIN/sso
KEYCLOAK_REALM=km
KEYCLOAK_CLIENT_SECRET=
KEYCLOAK_ADMIN_CLIENT_SECRET=
OPENSEARCH_URL=http://127.0.0.1:9200
OPENSEARCH_INDEX=km-knowledge
KM_DELETE_USERNAME=gsic_admin
KM_MCP_LEVELS=public
EOF

mkdir -p deploy/seaweedfs
cat > deploy/seaweedfs/s3.json <<EOF
{
  "identities": [
    {
      "name": "km-app",
      "credentials": [{ "accessKey": "$S3K", "secretKey": "$S3S" }],
      "actions": ["Read:km-media", "Write:km-media", "List:km-media", "Tagging:km-media"]
    }
  ]
}
EOF
chmod 644 deploy/seaweedfs/s3.json             # คอนเทนเนอร์ต้องอ่านได้ โฟลเดอร์ /opt/km ปิดจากผู้ใช้อื่นแล้ว
unset PGPW S3K S3S
ls -l .env web/.env deploy/seaweedfs/s3.json   # .env สองไฟล์ต้องเป็น -rw-------
```

หมายเหตุ:

- `KC_ADMIN_USER/PASSWORD` ใช้เฉพาะตอน Keycloak เจอฐานว่าง เมื่อ restore ฐานจาก localhost แล้ว ค่านี้ไม่ถูกใช้ (ผู้ดูแลมาจากฐานเดิม) แต่ไฟล์ compose บังคับให้มี
- secret สองตัวของ Keycloak เว้นว่างไว้ สคริปต์ในขั้น 8 เติมให้
- `KM_MCP_LEVELS=public` คือค่าที่ปลอดภัยที่สุด ถ้าต้องการให้ MCP ส่งชั้น `nso`/`center` ให้แก้หลังได้รับอนุมัติ
- ถ้าใบรับรองออกโดย CA ภายใน เพิ่ม `NODE_EXTRA_CA_CERTS` ในขั้น 9.1

### 3.2 ไฟล์ทับค่าสำหรับ server: `docker-compose.server.yml`

สร้างที่ `/opt/km/app/docker-compose.server.yml`

```yaml
# ใช้คู่กับไฟล์หลักเสมอ:
#   docker compose -f docker-compose.yml -f docker-compose.server.yml <คำสั่ง>
x-common: &common
  restart: unless-stopped
  logging:
    driver: json-file
    options: { max-size: "50m", max-file: "5" }

services:
  postgres:
    <<: *common
    mem_limit: 2g

  opensearch:
    <<: *common
    environment:
      OPENSEARCH_JAVA_OPTS: "-Xms2g -Xmx2g"     # ครึ่งหนึ่งของ mem_limit
    mem_limit: 4g

  redis:
    <<: *common

  seaweedfs:
    <<: *common
    command: "server -dir=/data -ip=seaweedfs -ip.bind=0.0.0.0 -filer -s3 -s3.port=8333 -s3.config=/etc/seaweedfs/s3.json -master.volumeSizeLimitMB=1024"
    ports: !override ["127.0.0.1:8333:8333"]   # ไม่เปิดหน้าสถานะ 9333
    volumes:
      - ./deploy/seaweedfs/s3.json:/etc/seaweedfs/s3.json:ro

  keycloak:
    <<: *common
    command: ["start"]                          # โหมด production ไม่ import realm (ใช้ฐานที่ย้ายมา)
    environment:
      KC_HOSTNAME: https://kmgsic.gdcatalog.go.th/sso
      KC_HTTP_RELATIVE_PATH: /sso               # ไม่ใช้ /auth เพราะเว็บมี /auth/login /auth/callback /auth/logout ของตัวเอง
      KC_PROXY_HEADERS: xforwarded
      KC_HTTP_ENABLED: "true"                   # TLS จบที่ Nginx
```

ตั้ง alias ให้พิมพ์สั้นลง (ใส่ใน `~/.bashrc` ของผู้ใช้ `km`):

```bash
echo "alias dc='docker compose -f /opt/km/app/docker-compose.yml -f /opt/km/app/docker-compose.server.yml --project-directory /opt/km/app'" >> ~/.bashrc
source ~/.bashrc
dc config --quiet && echo "ไฟล์ compose ถูกต้อง"
```

> **แก้จากแผนเดิม:** `deploy-production.md` ฉบับแรกวาง Keycloak ไว้ที่ `/auth` ซึ่งชนกับเส้นทางเข้าสู่ระบบของเว็บ คู่มือนี้ใช้ `/sso`

---

## 4. เปิดบริการฐานข้อมูลและที่เก็บไฟล์

**ยังไม่เปิด Keycloak** ถ้าเปิดก่อน Keycloak จะสร้างตารางของตัวเองในฐาน `keycloak` แล้ว restore จะชน

```bash
cd /opt/km/app
dc up -d postgres seaweedfs opensearch redis
dc ps                                           # postgres opensearch redis ต้อง healthy
docker exec km-gsic-postgres-1 psql -U km -d postgres -Atc "SELECT datname FROM pg_database ORDER BY 1"
#   ต้องเห็น keycloak และ km (ฐานว่าง สร้างโดย docker/postgres/initdb)

# สร้าง bucket ด้วยเครื่องมือของ SeaweedFS (กุญแจของแอปไม่มีสิทธิ์สร้าง bucket)
docker exec km-gsic-seaweedfs-1 sh -c 'echo "s3.bucket.create -name km-media" | weed shell -master=localhost:9333'
docker exec km-gsic-seaweedfs-1 sh -c 'echo "s3.bucket.list" | weed shell -master=localhost:9333'
```

---

## 5. ย้ายข้อมูลจาก localhost

### 5.1 หยุดการแก้ไขบน localhost

แจ้งผู้ใช้ก่อน แล้วหยุดเว็บบนเครื่องพัฒนา เพื่อไม่ให้มีการแก้ไขระหว่างส่งออก (Docker ยังเปิดไว้ สคริปต์ต้องใช้)

```powershell
Get-NetTCPConnection -LocalPort 3100 -State Listen | % { Stop-Process -Id $_.OwningProcess -Force }
```

### 5.2 ส่งออก (บน localhost ใน Git Bash)

```bash
cd ~/Documents/work_directory/km_nsogsic
bash scripts/export_data.sh
```

ผลที่ได้ `backups/km-export-<วันเวลา>.tar.gz` สคริปต์พิมพ์จำนวนแถวของตารางสำคัญไว้ เก็บผลนี้ไว้เทียบ ตัวอย่างจากการทดสอบ:

```text
knowledge 29
knowledge_published 29
knowledge_versions 231
media 0
users 2
...
keycloak_users_km 3
```

ภายในไฟล์มี `km.dump`, `keycloak.dump`, `media/` + `manifest.json`, `counts.txt`, `SHA256SUMS`
ไฟล์นี้มีข้อมูลบัญชีผู้ใช้ (รหัสผ่านแบบ hash และกุญแจ 2FA) ให้ถือเป็นข้อมูลลับ ส่งผ่าน `scp` เท่านั้น ลบสำเนาชั่วคราวเมื่อย้ายเสร็จ

### 5.3 ส่งไฟล์ไป server

```bash
scp backups/km-export-<วันเวลา>.tar.gz $SERVER:/tmp/
```

บน **server**:

```bash
sudo mv /tmp/km-export-*.tar.gz /opt/km/backups/ && sudo chown km:km /opt/km/backups/km-export-*
sudo chmod 600 /opt/km/backups/km-export-*
```

### 5.4 นำเข้า (บน server)

```bash
sudo -iu km
cd /opt/km/app
bash scripts/import_data.sh /opt/km/backups/km-export-<วันเวลา>.tar.gz
```

สคริปต์ทำ 6 ขั้น และหยุดทันทีเมื่อมีข้อผิดพลาด:

1. แตกไฟล์และตรวจ `SHA256SUMS` (ไฟล์เสียระหว่างส่งจะหยุดตรงนี้)
2. ตรวจว่า Keycloak และเว็บยังไม่ทำงาน และฐานปลายทางว่าง
3. `pg_restore` ฐาน `km`
4. `pg_restore` ฐาน `keycloak`
5. ตรวจ SHA-256 และขนาดไฟล์แนบกับ manifest ก่อนอัปโหลด ข้ามไฟล์ใน bucket เฉพาะเมื่อเนื้อหาตรงกัน และอ่านไฟล์ที่อัปโหลดกลับมาตรวจอีกครั้ง สำหรับ manifest รุ่นเก่า สคริปต์หลักตรวจ `SHA256SUMS` ก่อนนำเข้า แล้วใช้ SHA-256 ของไฟล์ในชุดสำรองเทียบกับ bucket
6. นับแถวบน server เทียบกับ `counts.txt` ต้องขึ้นว่า **"จำนวนแถวตรงกับต้นทางทุกตาราง"**

ถ้าต้องนำเข้าซ้ำ (เช่น ซ้อมย้ายบน staging แล้วย้ายจริงอีกครั้ง) ใช้ `FORCE=1` สคริปต์จะลบฐาน `km` และ `keycloak` ของ server แล้วนำเข้าใหม่
(สคริปต์ไม่ยอมลบถ้า `APP_URL` ใน `web/.env` เป็น localhost กันการลบข้อมูลเครื่องพัฒนาโดยไม่ตั้งใจ)

```bash
dc stop keycloak; sudo systemctl stop km-web 2>/dev/null
FORCE=1 bash scripts/import_data.sh /opt/km/backups/km-export-<วันเวลาใหม่>.tar.gz
```

<details>
<summary>ทำเองทีละคำสั่ง (ถ้าใช้สคริปต์ไม่ได้)</summary>

```bash
# localhost
docker exec km-gsic-postgres-1 sh -c 'pg_dump -U km -Fc km' > km.dump
docker exec km-gsic-postgres-1 sh -c 'pg_dump -U km -Fc keycloak' > keycloak.dump
(cd web && node scripts/s3-copy.mjs export ../media-export)
# server
docker exec -i km-gsic-postgres-1 pg_restore -U km -d km --no-owner --no-acl --exit-on-error < km.dump
docker exec -i km-gsic-postgres-1 pg_restore -U km -d keycloak --no-owner --no-acl --exit-on-error < keycloak.dump
(cd web && node scripts/s3-copy.mjs import ../media-export)
```
บน Git Bash ใส่ `MSYS_NO_PATHCONV=1` หน้าคำสั่ง docker ถ้าเจอ path แปลก

</details>

---

## 6. ติดตั้งและ build เว็บ

```bash
cd /opt/km/app/web
pnpm install --frozen-lockfile                 # ใช้เวอร์ชันตาม pnpm-lock.yaml เท่านั้น
pnpm payload migrate:status                    # ฐานที่ย้ายมามี migration ครบตามเครื่องพัฒนา
pnpm migrate                                   # ถ้าโค้ดใหม่กว่าฐาน จะรันเฉพาะส่วนที่ขาด ถ้าครบแล้วจะไม่ทำอะไร
NEXT_TELEMETRY_DISABLED=1 pnpm build           # ประมาณ 3–6 นาที ใช้ RAM สูงสุดราว 6–8 GB
```

### 6.1 server ที่ออกอินเทอร์เน็ตไม่ได้

`pnpm install` ต้องดึงแพ็กเกจจาก registry ทางเลือก:

1. ตั้ง proxy ของหน่วยงาน: `pnpm config set proxy http://<proxy>:<port>` และ `https-proxy`
2. หรือติดตั้งบนเครื่อง **Linux** อีกเครื่องที่ออกเน็ตได้ (Ubuntu 24.04 + Node 24 เหมือนกัน) แล้วแพ็ก `web/node_modules` มาด้วย
   ห้ามใช้ `node_modules` จาก Windows เพราะ `sharp` เป็นไฟล์เฉพาะระบบปฏิบัติการ

---

## 7. Nginx และ HTTPS

### 7.1 ติดตั้งและวางใบรับรอง

```bash
sudo apt-get install -y nginx
sudo mkdir -p /etc/nginx/certs && sudo chmod 700 /etc/nginx/certs
# ใบรับรองจาก ศท.: วาง fullchain.pem (ใบของโดเมน + CA กลาง) และ privkey.pem
sudo cp fullchain.pem privkey.pem /etc/nginx/certs/ && sudo chmod 600 /etc/nginx/certs/*
```

ถ้าใช้ Let's Encrypt (server ต้องเข้าถึงได้จากอินเทอร์เน็ตที่พอร์ต 80):

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot certonly --nginx -d kmgsic.gdcatalog.go.th
# แล้วเปลี่ยน path ใน config ด้านล่างเป็น /etc/letsencrypt/live/kmgsic.gdcatalog.go.th/{fullchain,privkey}.pem
```

### 7.2 ไฟล์ `/etc/nginx/sites-available/km`

```nginx
server {
    listen 80;
    server_name kmgsic.gdcatalog.go.th;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name kmgsic.gdcatalog.go.th;

    ssl_certificate     /etc/nginx/certs/fullchain.pem;
    ssl_certificate_key /etc/nginx/certs/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Content-Security-Policy "frame-ancestors 'self'" always;

    client_max_body_size 500m;                         # อัปโหลดวิดีโอ
    proxy_read_timeout 120s;

    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host  $host;
    proxy_set_header X-Forwarded-Port  443;

    # Keycloak
    location /sso/admin/ {                             # หน้าจัดการ Keycloak เข้าได้จากเครือข่ายภายในเท่านั้น
        allow 10.0.0.0/8;                              # แก้เป็นช่วง IP ของผู้ดูแล
        allow 127.0.0.1;                               # เว็บเรียก admin API จากเครื่องนี้
        deny all;
        proxy_pass http://127.0.0.1:8080;
    }
    location /sso/ {
        proxy_buffer_size 128k;                        # header ของ OIDC ใหญ่
        proxy_buffers 4 256k;
        proxy_pass http://127.0.0.1:8080;
    }

    # หน้าฝัง: แอปตั้ง frame-ancestors เองตามชั้นข้อมูล ต้องไม่รับค่าระดับ server ที่บล็อกการฝัง
    location /embed/ {
        add_header Strict-Transport-Security "max-age=31536000" always;
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy strict-origin-when-cross-origin always;
        proxy_pass http://127.0.0.1:3100;
    }

    # เว็บ (รวม /auth/login /auth/callback /admin /api)
    location / {
        proxy_pass http://127.0.0.1:3100;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/km /etc/nginx/sites-enabled/km
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

### 7.3 ให้ server เรียกโดเมนของตัวเองได้

เว็บเรียก Keycloak ที่ `https://kmgsic.gdcatalog.go.th/sso` จากในเครื่อง ถ้า DNS ภายในไม่ส่งกลับมาที่เครื่องนี้ ให้เพิ่ม:

```bash
echo "127.0.0.1 kmgsic.gdcatalog.go.th" | sudo tee -a /etc/hosts
curl -sI https://kmgsic.gdcatalog.go.th/ | head -1      # ตอนนี้ได้ 502 ถูกแล้ว (เว็บยังไม่เปิด) ที่สำคัญคือ TLS ผ่าน
```

ถ้า `curl` ฟ้องเรื่องใบรับรอง แปลว่าเครื่องไม่รู้จัก CA ภายใน ติดตั้งด้วย
`sudo cp nso-ca.pem /usr/local/share/ca-certificates/nso-ca.crt && sudo update-ca-certificates`
และตั้ง `NODE_EXTRA_CA_CERTS` ในขั้น 9.1

---

## 8. เปิด Keycloak และเปลี่ยนไปใช้โดเมนจริง

```bash
cd /opt/km/app
dc up -d keycloak
# รอจนพร้อม (ครั้งแรกโหมด start ใช้เวลา build ราว 30–60 วินาที)
until curl -fs http://127.0.0.1:8080/sso/realms/km/.well-known/openid-configuration > /dev/null; do sleep 3; done
curl -s http://127.0.0.1:8080/sso/realms/km/.well-known/openid-configuration | grep -o '"issuer":"[^"]*"'
#   ต้องได้ "issuer":"https://kmgsic.gdcatalog.go.th/sso/realms/km"
```

แก้ URL ของ client และสร้าง secret ใหม่ด้วยสคริปต์ (ถามชื่อและรหัสผู้ดูแล realm `master` ซึ่งเป็น **บัญชีเดียวกับบนเครื่องพัฒนา** เพราะมากับฐาน):

```bash
bash scripts/keycloak_server.sh https://kmgsic.gdcatalog.go.th
grep -c 'SECRET=.\+' web/.env                    # ต้องได้ 2
```

สคริปต์ทำ 3 อย่าง:

1. client `km-app`: redirect URI `https://kmgsic.gdcatalog.go.th/*`, web origin `https://kmgsic.gdcatalog.go.th`, logout redirect `https://kmgsic.gdcatalog.go.th/*` (ลบ localhost ออก)
2. สร้าง secret ใหม่ของ `km-app` และ `km-admin-api` (secret เดิมจากเครื่องพัฒนาใช้ไม่ได้อีก)
3. เขียน `APP_URL`, `KEYCLOAK_URL` และ secret ลง `web/.env` โดยไม่พิมพ์ค่าออกจอ แล้วล้าง token ผู้ดูแลที่ค้างในคอนเทนเนอร์

### ปรับรหัสผ่านขั้นต่ำเป็น 8 ตัวอักษร

สำหรับ realm `km` ที่มีอยู่แล้ว ให้เปิด Keycloak Admin Console เลือก **Authentication → Policies → Password policy** เปลี่ยนค่า **Minimum Length** เป็น `8` แล้วบันทึก โดยคงเงื่อนไขตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก ตัวเลข และชื่อผู้ใช้ไว้ ค่าในไฟล์ realm ใช้ตอนสร้าง realm ใหม่ ขั้นตอนนี้ทำได้จาก Admin Console โดยตรง

### เปิดรหัสกู้คืน 2FA

เมื่อไฟล์ธีม `docker/keycloak-theme/km` รุ่นใหม่อยู่บนเซิร์ฟเวอร์แล้ว ให้รีสตาร์ต Keycloak เพื่อโหลดธีมใหม่ และรันสคริปต์นี้บนเซิร์ฟเวอร์ด้วยบัญชีผู้ดูแล realm `master` ใช้คำสั่งเดียวกันได้เมื่ออัปเดตเซิร์ฟเวอร์เดิม

```bash
dc restart keycloak
until curl -fs http://127.0.0.1:8080/sso/realms/km/.well-known/openid-configuration > /dev/null; do sleep 3; done
python3 scripts/keycloak_recovery.py --base http://127.0.0.1:8080/sso
```

ผู้ใช้จะได้รับรหัสกู้คืนหลังยืนยัน OTP และต้องยืนยันว่าเก็บรหัสไว้แล้วก่อนเข้าหน้าเว็บ ผู้ใช้เดิมที่มี OTP แต่ยังไม่มีรหัสกู้คืนจะเห็นขั้นตอนนี้หลังยืนยัน OTP ครั้งถัดไป เมื่อไม่มีโทรศัพท์ ให้กรอกรหัสผ่านแล้วเลือก **เลือกวิธียืนยันตัวตนอื่น → รหัสกู้คืน** ระบบขอรหัสตามลำดับและแต่ละรหัสใช้ได้ครั้งเดียว

---

## 9. เปิดเว็บและสร้างดัชนีค้นหา

### 9.1 service ของ systemd: `/etc/systemd/system/km-web.service`

```ini
[Unit]
Description=GSIC Knowledge Hub (Next.js + Payload)
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=simple
User=km
WorkingDirectory=/opt/km/app/web
Environment=NODE_ENV=production
Environment=NEXT_TELEMETRY_DISABLED=1
# Environment=NODE_EXTRA_CA_CERTS=/usr/local/share/ca-certificates/nso-ca.crt   # เมื่อใช้ CA ภายใน
ExecStart=/usr/bin/pnpm start
Restart=always
RestartSec=5
# จำกัดสิทธิ์ของ process
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

`pnpm start` เปิดที่ 127.0.0.1:3100 อยู่แล้ว (ตั้งใน `web/package.json`) และ Next.js อ่าน `web/.env` เอง

```bash
which pnpm                                       # ถ้าไม่ใช่ /usr/bin/pnpm ให้แก้ ExecStart ตามนี้
sudo systemctl daemon-reload
sudo systemctl enable --now km-web
sudo systemctl status km-web --no-pager
journalctl -u km-web -n 50 --no-pager            # ต้องเห็น "Ready" และไม่มี error
```

### 9.2 สร้างดัชนีค้นหาใหม่จากฐานข้อมูล

```bash
cd /opt/km/app/web
pnpm reindex                                     # "สร้างดัชนีค้นหาใหม่ N เรื่อง" N ต้องเท่ากับ knowledge_published
curl -s 'http://127.0.0.1:9200/km-knowledge/_count'
```

---

## 10. ตรวจหลังติดตั้ง

### 10.1 คำสั่งตรวจบน server

```bash
dc ps                                                         # 5 บริการ Up และ healthy
systemctl is-active km-web nginx                              # active active
curl -s -o /dev/null -w '%{http_code}\n' https://kmgsic.gdcatalog.go.th/            # 200
curl -s -o /dev/null -w '%{http_code}\n' https://kmgsic.gdcatalog.go.th/auth/login  # 307 ไป /sso/...
curl -s https://kmgsic.gdcatalog.go.th/auth/login -o /dev/null -w '%{redirect_url}\n' # ต้องขึ้นต้น https://kmgsic.gdcatalog.go.th/sso/realms/km/
curl -s -o /dev/null -w '%{http_code}\n' https://kmgsic.gdcatalog.go.th/sso/admin/  # จากนอกช่วง IP ผู้ดูแลต้องได้ 403
sudo ss -tlnp | grep -vE '127.0.0.1|::1'                      # พอร์ตที่เปิดออกนอกเครื่องต้องมีแค่ 22 80 443
```

### 10.2 ตรวจด้วยเบราว์เซอร์ (ผู้ใช้จริงอย่างน้อย 2 บทบาท)

| # | ตรวจ | ผลที่ต้องได้ |
|---|---|---|
| 1 | เปิด `https://kmgsic.gdcatalog.go.th` | หน้าแรก ไอคอนกุญแจ ใบรับรองถูกต้อง |
| 2 | เข้าสู่ระบบด้วยบัญชีเดิม | หน้า login ธีม KM ใช้รหัสเดิม และกรอกรหัส 2FA จากแอปเดิมได้ ไม่ต้องสแกน QR ใหม่ |
| 3 | ค้นคำไทย 3 คำที่เคยค้นได้บน localhost | ผลเท่ากับบน localhost |
| 4 | เปิดความรู้ที่มีไฟล์แนบ หรือรูปภาพ | แสดงรูปและดาวน์โหลดไฟล์ได้ |
| 5 | `/admin` → แก้ร่างทดสอบ บันทึก แล้วลบร่างนั้น | บันทึกได้ เมนูตามบทบาทถูกต้อง |
| 6 | `/admin/stats` | แดชบอร์ดแสดงข้อมูลที่ย้ายมา |
| 7 | อัปโหลดรูปใหม่ในร่าง | อัปโหลดสำเร็จ (ยืนยันกุญแจ S3 ใหม่ใช้ได้) |
| 8 | ออกจากระบบ | กลับหน้าแรกของโดเมนจริง ไม่เด้งไป localhost |
| 9 | ผู้ดูแลออกลิงก์ activate ให้ผู้ใช้ทดสอบ | ลิงก์ขึ้นต้นด้วย `https://kmgsic.gdcatalog.go.th/activate` |

ถ้าข้อใดไม่ผ่าน ดูหัวข้อ 13.2

---

## 11. งานหลังย้าย

### 11.1 เปลี่ยนบัญชีผู้ดูแล Keycloak (ทำวันเดียวกัน)

บัญชีผู้ดูแล realm `master` มากับฐานจากเครื่องพัฒนา

1. เปิด `https://kmgsic.gdcatalog.go.th/sso/admin/` จากเครือข่ายผู้ดูแล เข้าด้วยบัญชีเดิม
2. realm `master` → Users → สร้างผู้ดูแลตัวจริงอย่างน้อย 2 คน → Role mapping ให้ `admin` → ให้แต่ละคนตั้งรหัสเองและเปิด OTP
3. เข้าด้วยบัญชีใหม่ แล้วลบบัญชีผู้ดูแลเดิม

### 11.2 เปลี่ยน MCP ให้ชี้ server

1. บนเครื่องผู้ใช้ เปิด [หน้าโทเคน MCP ของระบบจริง](https://kmgsic.gdcatalog.go.th/me/tokens) แล้วออกโทเคนตามสิทธิ์ที่ต้องใช้ เลือก **อ่านอย่างเดียว** สำหรับค้นและอ่านความรู้
2. เปิด PowerShell ในโฟลเดอร์ `km-gsic-mcp` ตั้ง URL ระบบจริง แล้วรัน `login` วางโทเคนเมื่อโปรแกรมขอให้กรอก จากนั้นรัน `check` เพื่อตรวจการเชื่อมต่อ

   ```powershell
   $env:KM_BASE_URL = "https://kmgsic.gdcatalog.go.th"
   uv run --locked km-gsic-mcp login
   uv run --locked km-gsic-mcp check
   ```

3. ในไฟล์ตั้งค่าของ Claude Desktop, Codex หรือ Antigravity ให้ตั้ง `KM_BASE_URL` เป็นค่าเดียวกับตอน `login` โปรแกรมจะอ่านโทเคนตาม URL จาก Windows Credential Manager โดยอัตโนมัติ

   ตัวอย่างส่วน `env` สำหรับไฟล์ JSON ของ Claude Desktop และ Antigravity:

   ```json
   {
     "env": {
       "KM_BASE_URL": "https://kmgsic.gdcatalog.go.th"
     }
   }
   ```

   สำหรับ Codex ให้ตั้งค่านี้ใต้ `[mcp_servers.km-gsic]` ใน `config.toml`:

   ```toml
   env = { KM_BASE_URL = "https://kmgsic.gdcatalog.go.th" }
   ```

4. โหลดการตั้งค่า MCP ใหม่หรือเปิดแอปใหม่ แล้วตรวจว่าเห็น `km-gsic` ลองค้นและอ่านความรู้สาธารณะหนึ่งเรื่องผ่าน MCP

ห้ามใส่โทเคนในไฟล์ตั้งค่าแอปหรือในแชต หากย้ายฐานจาก localhost โทเคนเดิมจะยังใช้ได้เมื่อยังไม่หมดอายุ ไม่ถูกเพิกถอน และบัญชียังใช้งานได้ ผู้ใช้ต้องมีค่าโทเคนเดิมเพื่อรัน `login` สำหรับ URL ใหม่ เพราะฐานเก็บเฉพาะ hash หากไม่มีค่าเดิม ให้ออกโทเคนใหม่จากระบบจริง

ดูวิธีติดตั้งและตัวอย่างตั้งค่าแต่ละแอปที่ [คู่มือ km-gsic-mcp](https://github.com/nungsatick/km-gsic-mcp#readme)

### 11.3 สำรองข้อมูลทุกคืน

ใช้สคริปต์ส่งออกตัวเดียวกัน ได้ไฟล์ที่นำเข้ากลับด้วย `import_data.sh` ได้ทันที

```bash
sudo -iu km crontab -e
```

```cron
# 01:30 ทุกคืน สำรองฐานและไฟล์แนบ เก็บ 14 วัน
30 1 * * * cd /opt/km/app && bash scripts/export_data.sh >> /opt/km/backups/export.log 2>&1 && mv backups/km-export-*.tar.gz /opt/km/backups/ && find /opt/km/backups -name 'km-export-*.tar.gz' -mtime +14 -delete
```

ไฟล์สำรองต้องคัดลอกออกนอกเครื่องด้วย (ที่เก็บของ ศท. หรือ NAS) เช่น `rsync` ทุกเช้า และซ้อมกู้คืนลงเครื่องเปล่าเดือนละครั้ง

### 11.4 ลบสำเนาชั่วคราว

```bash
rm -f /tmp/km-app.tar.gz /tmp/km-images.tar.gz        # server
```

บน localhost เก็บ `backups/km-export-*.tar.gz` ไว้จนระบบจริงใช้งานผ่าน 2 สัปดาห์ แล้วลบ

---

## 12. อัปเดตเวอร์ชันครั้งต่อไป

```bash
sudo -iu km && cd /opt/km/app
bash scripts/export_data.sh && mv backups/km-export-*.tar.gz /opt/km/backups/   # สำรองก่อนทุกครั้ง
# นำโค้ดใหม่ขึ้น: git pull / git checkout <tag> หรือแตก km-app.tar.gz ใหม่ทับ (ไฟล์ .env ไม่ถูกทับ)
cd web
pnpm install --frozen-lockfile
pnpm migrate                                     # ต้องดูรายการ migration ก่อนว่ามีอะไรบ้าง
NEXT_TELEMETRY_DISABLED=1 pnpm build
sudo systemctl restart km-web
```

ถ้ามีการเปลี่ยนเวอร์ชัน image ใน `docker-compose.yml` ให้ `dc pull && dc up -d` หลังสำรองข้อมูล
PostgreSQL ข้ามเลขหลัก (เช่น 18 → 19) ห้ามแค่เปลี่ยน tag ต้อง dump แล้ว restore ลง volume ใหม่

---

## 13. ย้อนกลับและแก้ปัญหา

### 13.1 ย้อนกลับ

| สถานการณ์ | ทำอย่างไร |
|---|---|
| ย้ายแล้วพบปัญหาก่อนเปิดให้ผู้ใช้ | เครื่องพัฒนายังมีข้อมูลครบ เปิดเว็บบน localhost กลับมาใช้ แก้ปัญหาแล้วนำเข้าใหม่ด้วย `FORCE=1` |
| เปิดใช้แล้ว อัปเดตเวอร์ชันพัง | กลับโค้ดเวอร์ชันก่อน (`git checkout <tag เดิม>`) → `pnpm install` → `pnpm build` → restart ถ้ามี migration ที่แก้ตารางไปแล้ว ให้นำเข้าไฟล์สำรองก่อนอัปเดตด้วย `FORCE=1` |
| ข้อมูลเสียหาย | หยุดเว็บและ keycloak แล้ว `FORCE=1 bash scripts/import_data.sh <ไฟล์สำรองล่าสุดที่ดี>` จากนั้น `pnpm reindex` |

### 13.2 ปัญหาที่พบบ่อย

| อาการ | สาเหตุที่เป็นไปได้ | วิธีแก้ |
|---|---|---|
| กดเข้าสู่ระบบแล้ว Keycloak ขึ้น "Invalid parameter: redirect_uri" | redirect URI ยังเป็น localhost | รัน `scripts/keycloak_server.sh` อีกครั้ง |
| login แล้วกลับมาที่ `/auth/error` | เว็บเรียก `https://kmgsic.gdcatalog.go.th/sso` ไม่ได้ หรือไม่เชื่อใบรับรอง | ตรวจขั้น 7.3 (`/etc/hosts`, CA) แล้ว `journalctl -u km-web` |
| หน้า login ไม่มีธีม หรือ CSS ไม่ขึ้น | Keycloak ไม่รู้ว่าอยู่หลัง https | ตรวจ `KC_HOSTNAME`, `KC_PROXY_HEADERS` และ header `X-Forwarded-*` ใน Nginx |
| เปิด `/auth/login` แล้วได้หน้า Keycloak 404 | ตั้ง Nginx ส่ง `/auth/` ไป Keycloak ตามแผนเดิม | Keycloak ต้องอยู่ที่ `/sso` เท่านั้น |
| อัปโหลดไฟล์ไม่ได้ (403/AccessDenied) | กุญแจใน `web/.env` ไม่ตรง `s3.json` หรือยังไม่สร้าง bucket | เทียบกุญแจสองไฟล์ แล้ว `dc restart seaweedfs` และตรวจขั้น 4 |
| อัปโหลดไฟล์ใหญ่แล้วได้ 413 | ขนาดเกิน `client_max_body_size` | เพิ่มใน Nginx |
| ค้นหาไม่เจออะไรเลย | ยังไม่ได้ `pnpm reindex` | ขั้น 9.2 |
| OpenSearch ไม่ healthy | ไม่ได้ตั้ง `vm.max_map_count` | ขั้น 1.3 แล้ว `dc restart opensearch` |
| `pnpm build` ถูก kill | หน่วยความจำไม่พอ | เพิ่ม swap ขั้น 1.3 |
| `import_data.sh` บอกฐานมีข้อมูลอยู่แล้ว | Keycloak เคยเปิดก่อน restore หรือเคยนำเข้าแล้ว | `dc stop keycloak` แล้วรันด้วย `FORCE=1` |
| ผู้ใช้กรอก 2FA ไม่ผ่านทั้งที่รหัสถูก | เวลาเครื่องคลาดเคลื่อน | `timedatectl` ต้องขึ้น `System clock synchronized: yes` |

---

## ภาคผนวก: ไฟล์ที่เกี่ยวข้องใน repository

| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `scripts/export_data.sh` | ส่งออกฐาน `km` `keycloak` ไฟล์แนบ จำนวนแถว และ checksum เป็น `.tar.gz` ไฟล์เดียว (Git Bash และ Linux) |
| `scripts/import_data.sh` | นำเข้าไฟล์จาก `export_data.sh` ตรวจ checksum ตรวจฐานว่าง เทียบจำนวนแถว |
| `scripts/counts.sql` | รายการตารางที่ใช้นับเทียบ |
| `scripts/keycloak_server.sh` | เปลี่ยน URL ของ client และสร้าง secret ใหม่หลังย้าย |
| `web/scripts/s3-copy.mjs` | คัดลอกไฟล์ใน bucket ออกเป็นโฟลเดอร์และกลับเข้า bucket ตรวจขนาดและ SHA-256 ทุกไฟล์ |
| `docker-compose.yml` | บริการทั้งหมด ใช้ร่วมกันทุกเครื่อง |
| `docker-compose.server.yml` | สร้างบน server ตามหัวข้อ 3.2 (ไม่อยู่ใน repository) |

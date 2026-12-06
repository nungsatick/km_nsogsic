#!/usr/bin/env bash
# ส่งออกข้อมูลทั้งหมดของ GSIC Knowledge Hub เป็นไฟล์เดียว เพื่อย้ายไปเครื่องอื่นหรือเก็บสำรอง
#
#   bash scripts/export_data.sh            ใช้ได้ทั้ง Git Bash บน Windows และ Linux
#
# ได้ไฟล์ backups/km-export-<วันเวลา>.tar.gz ภายในมี
#   km.dump        ฐานข้อมูลเนื้อหา (pg_dump -Fc)
#   keycloak.dump  ฐานข้อมูลบัญชีผู้ใช้ รหัสผ่านที่ hash แล้ว และ 2FA
#   media/ + manifest.json   ไฟล์แนบทั้งหมดจาก bucket
#   counts.txt     จำนวนแถวของตารางสำคัญ ใช้เทียบหลังนำเข้า
#   SHA256SUMS     ใช้ตรวจว่าไฟล์ไม่เสียระหว่างส่ง
# ไม่ส่งออกดัชนี OpenSearch (สร้างใหม่จากฐานข้อมูล) และ Redis (ยังไม่มีข้อมูลที่ต้องเก็บ)
# ไม่แก้ข้อมูลต้นทาง ควรหยุดเว็บก่อนรัน เพื่อไม่ให้มีการแก้ไขระหว่างส่งออก
set -euo pipefail
export MSYS_NO_PATHCONV=1                       # Git Bash: ไม่แปลง path ที่ส่งเข้า docker
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG="${PG_CONTAINER:-km-gsic-postgres-1}"
STAMP="$(date +%Y%m%d-%H%M)"
OUT="$ROOT/backups/km-export-$STAMP"
command -v node >/dev/null || export PATH="/c/Program Files/nodejs:$PATH"
native() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi; }   # path ที่ node บน Windows อ่านได้

mkdir -p "$OUT"
echo "1/4 ฐานข้อมูล km"
docker exec "$PG" sh -c 'pg_dump -U "$POSTGRES_USER" -Fc km' > "$OUT/km.dump"
echo "2/4 ฐานข้อมูล keycloak"
docker exec "$PG" sh -c 'pg_dump -U "$POSTGRES_USER" -Fc keycloak' > "$OUT/keycloak.dump"

echo "3/4 ไฟล์แนบ"
(cd "$ROOT/web" && ENV_FILE="${WEB_ENV_FILE:-.env}" node scripts/s3-copy.mjs export "$(native "$OUT")")

echo "4/4 นับแถวและทำ checksum"
docker exec -i "$PG" sh -c 'psql -U "$POSTGRES_USER" -d km -qAtF " " ' < "$ROOT/scripts/counts.sql" > "$OUT/counts.txt"
docker exec "$PG" sh -c "psql -U \"\$POSTGRES_USER\" -d keycloak -qAt -c \"SELECT 'keycloak_users_km', count(*) FROM user_entity u JOIN realm r ON r.id = u.realm_id WHERE r.name = 'km'\"" | tr '|' ' ' >> "$OUT/counts.txt"
(cd "$OUT" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)

tar -czf "$OUT.tar.gz" -C "$ROOT/backups" "km-export-$STAMP"
rm -rf "$OUT"
echo
cat <(tar -xzOf "$OUT.tar.gz" "km-export-$STAMP/counts.txt")
echo
echo "เสร็จ: backups/km-export-$STAMP.tar.gz ($(du -h "$OUT.tar.gz" | cut -f1))"

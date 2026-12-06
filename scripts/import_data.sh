#!/usr/bin/env bash
# นำข้อมูลจาก scripts/export_data.sh เข้าเครื่องปลายทาง (server)
#
#   bash scripts/import_data.sh backups/km-export-<วันเวลา>.tar.gz
#
# ก่อนรัน: เปิดเฉพาะ postgres และ seaweedfs ห้ามเปิด keycloak และเว็บ
#   (keycloak ที่เปิดก่อนจะสร้างตารางของตัวเองในฐาน keycloak แล้ว restore จะชนกัน)
# ฐานปลายทางต้องว่าง ถ้าไม่ว่างสคริปต์จะหยุด
#   FORCE=1  ลบฐาน km และ keycloak ของเครื่องนี้แล้วสร้างใหม่ก่อนนำเข้า (ใช้ตอนซ้อมย้ายซ้ำ)
#            ไม่ยอมทำถ้า APP_URL ในไฟล์ env ของเว็บเป็น localhost กันลบข้อมูลเครื่องพัฒนาโดยไม่ตั้งใจ
# ค่าที่เปลี่ยนได้: PG_CONTAINER, KM_DB, KC_DB, WEB_ENV_FILE (ค่าเริ่มต้น web/.env), S3_BUCKET
#   SKIP_RUNNING_CHECK=1  ไม่ตรวจว่า keycloak และเว็บหยุดแล้ว ใช้เฉพาะตอนทดสอบนำเข้าฐานชื่ออื่น (KM_DB/KC_DB)
set -euo pipefail
export MSYS_NO_PATHCONV=1
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG="${PG_CONTAINER:-km-gsic-postgres-1}"
KM_DB="${KM_DB:-km}"
KC_DB="${KC_DB:-keycloak}"
ENV_FILE="${WEB_ENV_FILE:-$ROOT/web/.env}"
ARCHIVE="${1:?ระบุไฟล์ km-export-*.tar.gz}"
command -v node >/dev/null || export PATH="/c/Program Files/nodejs:$PATH"
native() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi; }   # path ที่ node บน Windows อ่านได้
psqlc() { docker exec -i "$PG" sh -c "psql -U \"\$POSTGRES_USER\" -v ON_ERROR_STOP=1 -qAt $*"; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
echo "1/6 แตกไฟล์และตรวจ checksum"
tar -xzf "$ARCHIVE" -C "$WORK"
DIR="$(echo "$WORK"/km-export-*)"
(cd "$DIR" && sha256sum --quiet -c SHA256SUMS)

echo "2/6 ตรวจเครื่องปลายทาง"
if [ "${SKIP_RUNNING_CHECK:-}" = 1 ]; then :
elif docker ps --format '{{.Names}}' | grep -q 'keycloak'; then
  echo "keycloak กำลังทำงาน ให้หยุดก่อน: docker compose stop keycloak" >&2; exit 1
elif [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/ || true)" != "000" ]; then
  echo "เว็บที่พอร์ต 3100 ยังทำงานอยู่ ให้หยุดก่อน: sudo systemctl stop km-web" >&2; exit 1
fi
for db in "$KM_DB" "$KC_DB"; do
  n="$(psqlc -d postgres -c "\"SELECT count(*) FROM pg_database WHERE datname = '$db'\"")"
  [ "$n" = 1 ] && t="$(psqlc -d "$db" -c "\"SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'\"")" || t=0
  if [ "$n" = 1 ] && [ "$t" != 0 ]; then
    if [ "${FORCE:-}" != 1 ]; then
      echo "ฐาน $db มีข้อมูลอยู่แล้ว ($t ตาราง) หยุด ถ้าต้องการล้างแล้วนำเข้าใหม่ให้รันด้วย FORCE=1" >&2; exit 1
    fi
    if grep -Eq '^APP_URL=https?://(localhost|127\.0\.0\.1)' "$ENV_FILE"; then
      echo "APP_URL ใน $ENV_FILE เป็น localhost ไม่ล้างฐานบนเครื่องพัฒนา" >&2; exit 1
    fi
    echo "   ล้างฐาน $db"
    psqlc -d postgres -c "\"DROP DATABASE \\\"$db\\\" WITH (FORCE)\""
    n=0
  fi
  [ "$n" = 1 ] || psqlc -d postgres -c "\"CREATE DATABASE \\\"$db\\\" OWNER \\\"\$POSTGRES_USER\\\"\""
done

echo "3/6 นำเข้าฐาน $KM_DB"
docker exec -i "$PG" sh -c "pg_restore -U \"\$POSTGRES_USER\" -d $KM_DB --no-owner --no-acl --exit-on-error" < "$DIR/km.dump"
echo "4/6 นำเข้าฐาน $KC_DB"
docker exec -i "$PG" sh -c "pg_restore -U \"\$POSTGRES_USER\" -d $KC_DB --no-owner --no-acl --exit-on-error" < "$DIR/keycloak.dump"

echo "5/6 นำไฟล์แนบเข้า bucket"
(cd "$ROOT/web" && ENV_FILE="$(native "$ENV_FILE")" node scripts/s3-copy.mjs import "$(native "$DIR")")

echo "6/6 เทียบจำนวนแถวกับต้นทาง"
psqlc -d "$KM_DB" -F "' '" < "$ROOT/scripts/counts.sql" > "$WORK/after.txt"
psqlc -d "$KC_DB" -c "\"SELECT 'keycloak_users_km', count(*) FROM user_entity u JOIN realm r ON r.id = u.realm_id WHERE r.name = 'km'\"" | tr '|' ' ' >> "$WORK/after.txt"
if diff "$DIR/counts.txt" "$WORK/after.txt"; then
  echo "จำนวนแถวตรงกับต้นทางทุกตาราง"
else
  echo "จำนวนแถวไม่ตรง (บรรทัด < คือต้นทาง > คือปลายทาง)" >&2; exit 1
fi
echo
echo "เสร็จ ขั้นต่อไปตามคู่มือ: pnpm migrate → เปิด keycloak → แก้ URL ของ client → เปิดเว็บ → pnpm reindex"

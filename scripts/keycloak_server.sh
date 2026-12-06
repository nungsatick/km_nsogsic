#!/usr/bin/env bash
# ปรับ Keycloak หลังย้ายฐานข้อมูลมาเครื่องใหม่ (รันบน server ครั้งเดียวหลัง import_data.sh และเปิด keycloak แล้ว)
#
#   bash scripts/keycloak_server.sh https://km.example.go.th
#
# ทำ 3 อย่าง
#   1. แก้ redirect URI, web origin และ logout URI ของ client km-app เป็นโดเมนใหม่
#   2. สร้าง secret ใหม่ของ client km-app และ km-admin-api (ของเดิมมาจากเครื่องพัฒนา)
#   3. เขียน APP_URL KEYCLOAK_URL และ secret ทั้งสองลงไฟล์ env ของเว็บ โดยไม่พิมพ์ค่าออกจอ
# ถามชื่อผู้ดูแลของ realm master และรหัสผ่าน (พิมพ์เอง ไม่เก็บลงไฟล์)
# ค่าที่เปลี่ยนได้: KC_CONTAINER, KC_PATH (ค่าเริ่มต้น /sso), WEB_ENV_FILE (ค่าเริ่มต้น web/.env)
set -euo pipefail
export MSYS_NO_PATHCONV=1
URL="${1:?ระบุ URL ของเว็บ เช่น https://km.example.go.th}"
URL="${URL%/}"
case "$URL" in https://*) ;; *) echo "URL ต้องขึ้นต้นด้วย https://" >&2; exit 1 ;; esac
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV="${WEB_ENV_FILE:-$ROOT/web/.env}"
KC="${KC_CONTAINER:-km-gsic-keycloak-1}"
KC_PATH="${KC_PATH:-/sso}"
kc() { docker exec "$KC" /opt/keycloak/bin/kcadm.sh "$@"; }
setenv() {                                       # แทนบรรทัด KEY=... หรือเพิ่มท้ายไฟล์ คงสิทธิ์ไฟล์เดิม
  local tmp; tmp="$(mktemp)"
  grep -v "^$1=" "$ENV" > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > "$ENV"; rm -f "$tmp"
}
[ -f "$ENV" ] || { echo "ไม่พบไฟล์ $ENV" >&2; exit 1; }

echo "1/3 เข้าสู่ระบบ Keycloak (realm master)"
if [ -n "${KC_PASSWORD:-}" ]; then              # ใช้ตอนทดสอบอัตโนมัติเท่านั้น ส่งรหัสทาง environment ไม่พิมพ์ออกจอ
  docker exec -e KC_PASSWORD -e KC_USER="${KC_USER:?}" "$KC" sh -c \
    '/opt/keycloak/bin/kcadm.sh config credentials --server "http://localhost:8080'"$KC_PATH"'" --realm master --user "$KC_USER" --password "$KC_PASSWORD"' > /dev/null
else
  read -rp "ชื่อผู้ดูแล: " KC_USER
  docker exec -it "$KC" /opt/keycloak/bin/kcadm.sh config credentials \
    --server "http://localhost:8080$KC_PATH" --realm master --user "$KC_USER"
fi

cid() { kc get clients -r km -q "clientId=$1" --fields id --format csv --noquotes; }
APP="$(cid km-app)"
ADM="$(cid km-admin-api)"
[ -n "$APP" ] && [ -n "$ADM" ] || { echo "ไม่พบ client km-app หรือ km-admin-api ใน realm km" >&2; exit 1; }

echo "2/3 แก้ URL ของ client km-app เป็น $URL"
kc update "clients/$APP" -r km \
  -s "redirectUris=[\"$URL/*\"]" -s "webOrigins=[\"$URL\"]" \
  -s "attributes.\"post.logout.redirect.uris\"=$URL/*"

echo "3/3 สร้าง secret ใหม่และเขียนลง $ENV"
for pair in "KEYCLOAK_CLIENT_SECRET:$APP" "KEYCLOAK_ADMIN_CLIENT_SECRET:$ADM"; do
  key="${pair%%:*}"; id="${pair#*:}"
  kc create "clients/$id/client-secret" -r km > /dev/null
  setenv "$key" "$(kc get "clients/$id/client-secret" -r km --fields value --format csv --noquotes)"
done
setenv APP_URL "$URL"
setenv KEYCLOAK_URL "$URL$KC_PATH"
docker exec "$KC" sh -c 'rm -f "$HOME/.keycloak/kcadm.config"'   # ล้าง token ของผู้ดูแลที่ค้างในคอนเทนเนอร์
echo "เสร็จ ตรวจ: grep -c SECRET= $ENV ควรได้ 2 แล้ว sudo systemctl restart km-web"

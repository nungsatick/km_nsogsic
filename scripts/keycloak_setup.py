"""ตั้งค่า realm ของ Keycloak บน localhost (รันซ้ำได้) และเขียน secret ลง web/.env โดยไม่พิมพ์ออกมา

    python scripts/keycloak_setup.py            # realm km
    python scripts/keycloak_setup.py km-test    # realm แยกสำหรับทดสอบ เขียนลง web/.env.test
"""
import json
import pathlib
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
ROOT = pathlib.Path(__file__).resolve().parent.parent
REALM = sys.argv[1] if len(sys.argv) > 1 else "km"
TEST = REALM != "km"
APP = "http://localhost:3001" if TEST else "http://localhost:3100"
BASE = "http://localhost:8080"


def read_env(p):
    return dict(l.split("=", 1) for l in p.read_text(encoding="utf-8").splitlines() if "=" in l and not l.startswith("#"))


ENV = read_env(ROOT / ".env")
form = urllib.parse.urlencode({"grant_type": "password", "client_id": "admin-cli", "username": ENV["KC_ADMIN_USER"], "password": ENV["KC_ADMIN_PASSWORD"]}).encode()
TOKEN = json.load(urllib.request.urlopen(BASE + "/realms/master/protocol/openid-connect/token", form))["access_token"]


def api(method, path, body=None):
    req = urllib.request.Request(BASE + "/admin/realms" + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    with urllib.request.urlopen(req) as r:
        raw = r.read()
        return json.loads(raw) if raw else None


R = "/" + REALM
try:
    api("GET", R)
except urllib.error.HTTPError as e:
    if e.code != 404:
        raise
    realm = json.loads((ROOT / "docker/keycloak/km-realm.json").read_text(encoding="utf-8"))
    realm["realm"] = REALM
    api("POST", "", realm)
    print("สร้าง realm", REALM)

# ภาษาไทยภาษาเดียว: หน้า login ไม่มีตัวเลือกภาษา
api("PUT", R, {**api("GET", R), "loginTheme": "km", "internationalizationEnabled": True, "supportedLocales": ["th"], "defaultLocale": "th"})

# 1. บังคับ OTP ทุกครั้ง ไม่ใช่เฉพาะคนที่ตั้ง OTP ไว้แล้ว
WANT = {"Browser - Conditional 2FA": "REQUIRED", "auth-otp-form": "REQUIRED", "conditional-credential": "DISABLED"}
in_2fa = False
for e in api("GET", R + "/authentication/flows/browser/executions"):
    if e["displayName"] == "Browser - Conditional 2FA":
        in_2fa = True
    want = WANT.get(e["displayName"]) or WANT.get(e.get("providerId"))
    if in_2fa and e.get("providerId") == "conditional-user-configured":
        want = "DISABLED"
    if want and e["requirement"] != want:
        api("PUT", R + "/authentication/flows/browser/executions", {**e, "requirement": want})

# 2. ปิดหน้า account (ผู้ใช้ลบ OTP เองไม่ได้) และ login แบบรหัสผ่านอย่างเดียว
clients = {c["clientId"]: c for c in api("GET", R + "/clients")}
for cid in ("account", "account-console", "admin-cli"):
    if clients[cid]["enabled"]:
        api("PUT", f"{R}/clients/{clients[cid]['id']}", {**clients[cid], "enabled": False})

# 3. redirect URI แบบเจาะจง
c = clients["km-app"]
c["redirectUris"] = [APP + "/auth/callback"]
c["webOrigins"] = []
c["attributes"] = {**c.get("attributes", {}), "pkce.code.challenge.method": "S256", "post.logout.redirect.uris": APP + "/"}
api("PUT", f"{R}/clients/{c['id']}", c)

# Keycloak 26.8 รับ token ที่เรียก Admin API เฉพาะเมื่อมี scope นี้
scopes = {x["name"]: x["id"] for x in api("GET", R + "/client-scopes")}
api("PUT", f"{R}/clients/{clients['km-admin-api']['id']}/default-client-scopes/{scopes['kc-admin-api']}")

# 4. secret -> web/.env
target = ROOT / "web" / (".env.test" if TEST else ".env")
base = read_env(ROOT / "web" / ".env")
if TEST:
    base.update(DATABASE_URL=base["DATABASE_URL"].rsplit("/", 1)[0] + "/km_test", S3_BUCKET="km-media-test", PAYLOAD_SECRET=secrets.token_hex(32))
base.update(
    APP_URL=APP,
    KEYCLOAK_URL=BASE,
    KEYCLOAK_REALM=REALM,
    KEYCLOAK_CLIENT_SECRET=api("GET", f"{R}/clients/{clients['km-app']['id']}/client-secret")["value"],
    KEYCLOAK_ADMIN_CLIENT_SECRET=api("GET", f"{R}/clients/{clients['km-admin-api']['id']}/client-secret")["value"],
)
target.write_text("".join(f"{k}={v}\n" for k, v in base.items()), encoding="utf-8", newline="\n")
print(f"ตั้งค่า realm {REALM} แล้ว เขียน {target.relative_to(ROOT)}")

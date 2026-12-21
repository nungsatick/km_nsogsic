"""ทดสอบ login จริงผ่าน Keycloak ตั้งแต่ออกลิงก์ ตั้งรหัสผ่าน สแกน OTP จนเข้าหลังบ้าน

ใช้ realm km-test, ฐาน km_test และแอปที่ http://localhost:3001 เท่านั้น (ดู web/README.md)
"""
import base64
import hashlib
import hmac
import html
import http.cookiejar
import json
import pathlib
import re
import secrets
import socket
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
_gai = socket.getaddrinfo
socket.getaddrinfo = lambda h, *a, **k: _gai("127.0.0.1" if h == "localhost" else h, *a, **k)  # บน Windows ลอง IPv6 ก่อนทำให้ช้า 2 วินาทีต่อคำขอ
ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = "http://localhost:3001"
RUN = secrets.token_hex(3)
PASSWORD = "Aa1" + secrets.token_urlsafe(14)
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f" ({detail})" if detail and not ok else ""))


class Browser:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar(http.cookiejar.DefaultCookiePolicy(secure_protocols=("http", "https")))  # เบราว์เซอร์ก็ส่งคุกกี้ Secure บน localhost
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def go(self, url, data=None, headers=None, as_json=False):
        body = None if data is None else (json.dumps(data) if as_json else urllib.parse.urlencode(data)).encode()
        req = urllib.request.Request(url, body, headers or {})
        if as_json:
            req.add_header("Content-Type", "application/json")
        try:
            r = self.op.open(req, timeout=60)
        except urllib.error.HTTPError as e:
            r = e
        return r.status, r.geturl(), r.read().decode("utf-8", "replace")

    def post(self, path, data=None, origin=APP):
        s, _, t = self.go(APP + path, data or {}, {"Origin": origin}, as_json=True)
        try:
            return s, json.loads(t)
        except ValueError:
            return s, {}

    def me(self):
        return json.loads(self.go(APP + "/api/users/me")[2]).get("user")


def form(page, form_id=None):
    if form_id:
        page = page[page.index(f'<form id="{form_id}"'):]
    return html.unescape(re.search(r'<form[^>]*action="([^"]+)"', page).group(1))


def totp(secret, step=0):
    c = struct.pack(">Q", int(time.time()) // 30 + step)
    h = hmac.new(secret, c, hashlib.sha1).digest()
    o = h[-1] & 15
    return f"{(struct.unpack('>I', h[o:o + 4])[0] & 0x7FFFFFFF) % 10 ** 6:06d}"


def fresh_code(secret, used=[None]):
    while totp(secret) == used[0]:  # Keycloak ไม่รับรหัสเดิมซ้ำ
        time.sleep(1)
    used[0] = totp(secret)
    return used[0]


def login(username, password, secret=None, recovery=None, saved_codes=None):
    b = Browser()
    _, _, page = b.go(APP + "/auth/login?next=/api/users/me")
    s, url, page = b.go(form(page), {"username": username, "password": password})
    new_secret = None
    if 'name="totpSecret"' in page:
        new_secret = re.search(r'name="totpSecret" value="([^"]+)"', page).group(1).encode()
        s, url, page = b.go(form(page), {"totp": fresh_code(new_secret), "totpSecret": new_secret.decode(), "userLabel": "test"})
    elif 'name="otp"' in page and recovery:
        _, url, page = b.go(form(page, "kc-select-try-another-way-form"), {"tryAnotherWay": "on"})
        choices = re.findall(r'<form id="kc-select-credential-form"[^>]*action="([^"]+)"[^>]*>\s*<input[^>]*name="authenticationExecution" value="([^"]+)"[^>]*>\s*</form>(.*?)(?=<form|\Z)', page, re.S)
        target, execution, _ = next(c for c in choices if "รหัสกู้คืน" in c[2] or "Recovery Authentication Code" in c[2])
        _, url, page = b.go(html.unescape(target), {"authenticationExecution": execution})
        s, url, page = b.go(form(page), {"recoveryCodeInput": recovery})
    elif 'name="otp"' in page and secret:
        s, url, page = b.go(form(page), {"otp": fresh_code(secret)})
    if 'id="kc-recovery-codes-settings-form"' in page:
        if saved_codes is not None:
            check("ยังไม่เข้าสู่ระบบก่อนยืนยันการเก็บรหัสกู้คืน", not b.me())
            codes = re.search(r'<ol id="kc-recovery-codes-list"[^>]*>(.*?)</ol>', page, re.S).group(1)
            saved_codes.extend(re.findall(r'[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}', codes))
        data = {name: html.unescape(re.search(rf'name="{name}" value="([^"]+)"', page).group(1))
                for name in ("generatedRecoveryAuthnCodes", "generatedAt", "userLabel")}
        s, url, page = b.go(form(page), data)
    return b, url, page, new_secret


def invite_token(link):
    fragment = urllib.parse.urlsplit(link).fragment
    if fragment.startswith("token="):
        return urllib.parse.parse_qs(fragment)["token"][0]
    return fragment


def activate(link, username, password):
    return Browser().post("/activate-submit", {"token": invite_token(link), "username": username, "password": password})


# ผู้ดูแลคนแรก ออกลิงก์ผ่านสคริปต์ติดตั้ง
env = dict(l.split("=", 1) for l in (ROOT / "web/.env.test").read_text(encoding="utf-8").splitlines() if "=" in l)
import os

admin = f"admin-{RUN}"
out = subprocess.run(["node", "node_modules/payload/bin.js", "run", "src/scripts/first-admin.ts"], cwd=ROOT / "web", capture_output=True, text=True,
                     encoding="utf-8", env={**os.environ, **env, "KM_ADMIN_USERNAME": admin, "KM_ADMIN_NAME": "ผู้ดูแลทดสอบ", "NODE_OPTIONS": "--no-deprecation"})
m = re.search(r"http://\S+/activate#\S+", out.stdout)
check("ออกลิงก์ผู้ดูแลคนแรก", m, out.stdout[-300:] + out.stderr[-500:])
link = m.group(0)

_, url, page, _ = login(admin, PASSWORD)
check("ยังไม่ activate เข้าไม่ได้", "openid-connect" in url or "login-actions" in url)
s, r = activate(link, "someone-else", PASSWORD)
check("username ไม่ตรง ใช้ลิงก์ไม่ได้", s == 400)
s, r = activate(link, admin, "short")
check("รหัสผ่านอ่อนถูกปฏิเสธ และลิงก์ยังใช้ได้", s == 400 and "เงื่อนไข" in r.get("error", ""))
s, r = Browser().post("/activate-submit", {"token": invite_token(link), "username": admin, "password": PASSWORD}, origin="http://evil.test")
check("คำขอจากเว็บอื่นถูกปฏิเสธ", s == 403)
check("ตั้งรหัสผ่านสำเร็จ", activate(link, admin, PASSWORD)[0] == 200)
check("ใช้ลิงก์ซ้ำไม่ได้", activate(link, admin, PASSWORD + "x")[0] == 400)

backup_codes = []
b, url, page, otp = login(admin, PASSWORD, saved_codes=backup_codes)
check("login ครั้งแรกบังคับตั้ง OTP", otp)
check("ได้รหัสกู้คืน 12 ชุด", len(backup_codes) == len(set(backup_codes)) == 12)
me = b.me()
check("เข้าระบบได้หลังยืนยัน OTP", me and me["username"] == admin and me["role"] == "km-admin", url)
check("ไม่ส่งข้อมูลภายในออกทาง API", me and not {"keycloakId", "sessionVersion"} & set(me))
s, url, page = b.go(APP + "/admin")
check("เข้าหลังบ้านได้", s == 200 and url == APP + "/admin" and "NEXT_REDIRECT" not in page and "NEXT_REDIRECT" in Browser().go(APP + "/admin")[2], url)

b2, url, page, _ = login(admin, PASSWORD)
check("login ครั้งต่อไปต้องใช้ OTP", 'name="otp"' in page and not b2.me())
b2, url, page, _ = login(admin, PASSWORD, otp)
check("login ด้วย OTP สำเร็จ", b2.me())
if backup_codes:
    recovered, _, _, _ = login(admin, PASSWORD, recovery=backup_codes[0])
    check("เข้าสู่ระบบด้วยรหัสกู้คืนเมื่อไม่มี OTP", recovered.me())
    replay, _, _, _ = login(admin, PASSWORD, recovery=backup_codes[0])
    check("รหัสกู้คืนที่ใช้แล้วถูกปฏิเสธ", not replay.me())
    recovered, _, _, _ = login(admin, PASSWORD, recovery=backup_codes[1])
    check("ใช้รหัสกู้คืนลำดับถัดไปได้", recovered.me())
for c in list(b2.jar):
    if c.name == "km_session":
        b2.jar.clear(c.domain, c.path, c.name)
_, url, page = b2.go(APP + "/auth/login?next=/api/users/me")
check("session แอปหมด ต้องยืนยันตัวตนใหม่แม้ Keycloak ยังจำอยู่", "openid-connect" in url and not b2.me())
b2, url, page, _ = login(admin, PASSWORD, otp)
check("session ใช้จาก origin อื่นไม่ได้", b2.post("/api/users/%d/unlock" % me["id"], origin="http://localhost:8080")[0] == 403)

# ผู้ใช้ทั่วไป
u = f"writer-{RUN}"
s, r = b.post("/api/users", {"username": u, "name": "ผู้เขียนทดสอบ", "role": "contributor", "active": True})
check("ผู้ดูแลสร้างบัญชี", s == 201, r)
uid = r["doc"]["id"]
_, r1 = b.post(f"/api/users/{uid}/activate-link")
_, r2 = b.post(f"/api/users/{uid}/activate-link")
check("ออกลิงก์ใหม่แล้วลิงก์เก่าใช้ไม่ได้", activate(r1["url"], u, PASSWORD)[0] == 400)
check("ผู้ใช้ตั้งรหัสผ่านเอง", activate(r2["url"], u, PASSWORD)[0] == 200)
w, _, _, wotp = login(u, PASSWORD)
check("ผู้ใช้ login พร้อม OTP", w.me())
check("ผู้ใช้ทั่วไปออกลิงก์หรือสร้างบัญชีไม่ได้", w.post(f"/api/users/{me['id']}/reset-link")[0] == 403 and w.post("/api/users", {"username": "x-" + RUN, "name": "x", "role": "km-admin"})[0] == 403)
check("ไม่ login ออกลิงก์ไม่ได้", Browser().post(f"/api/users/{uid}/reset-link")[0] == 403)

b.post(f"/api/users/{uid}/logout-all")
check("ออกจากระบบทุกอุปกรณ์มีผลทันที", not w.me())

b.post(f"/api/users/{uid}/reset-2fa")
w, _, _, wotp2 = login(u, PASSWORD, wotp)
check("รีเซ็ต 2FA แล้วต้องสแกน QR ใหม่", wotp2 and wotp2 != wotp and w.me())

_, r = b.post(f"/api/users/{uid}/reset-link")
NEW = PASSWORD + "Z9"
reset_link = r["url"]
reset_username = urllib.parse.parse_qs(urllib.parse.urlsplit(reset_link).fragment).get("username", [""])[0]
check("ลิงก์ตั้งรหัสผ่านใหม่ระบุ username ของผู้ใช้", reset_username == u)
check("ลิงก์ตั้งรหัสผ่านใหม่ใช้กับ username อื่นไม่ได้", activate(reset_link, admin, NEW)[0] == 400)
check("ลิงก์ตั้งรหัสผ่านใหม่ใช้ได้", activate(reset_link, reset_username, NEW)[0] == 200 and not w.me())
w, _, page, _ = login(u, PASSWORD, wotp2)
check("รหัสเก่าใช้ไม่ได้", not w.me())
w, _, _, _ = login(u, NEW, wotp2)
check("รหัสใหม่กับ OTP เดิมใช้ได้", w.me())

for _ in range(6):
    login(u, "Wrong-password-1")
l, _, _, _ = login(u, NEW, wotp2)
check("ผิดครบแล้วบัญชีถูกล็อก", not l.me())
b.post(f"/api/users/{uid}/unlock")
l, _, _, _ = login(u, NEW, wotp2)
check("ผู้ดูแลปลดล็อกได้", l.me())

req = urllib.request.Request(f"{APP}/api/users/{uid}", json.dumps({"active": False}).encode(), {"Content-Type": "application/json", "Origin": APP}, method="PATCH")
b.op.open(req)
check("ปิดบัญชีแล้วหลุดทันที", not l.me())
l, _, _, _ = login(u, NEW, wotp2)
check("บัญชีที่ปิด login ไม่ได้", not l.me())
s, _, t = b.go(APP + "/api/audit_logs?limit=50")
acts = {d["action"] for d in json.loads(t)["docs"]}
check("มีบันทึกการใช้งาน", {"login", "user.create", "user.activate-link", "user.reset-2fa", "user.active"} <= acts, acts)
check("ผู้อื่นอ่านบันทึกไม่ได้", Browser().go(APP + "/api/audit_logs")[0] == 403)
s, _, t = b.go(APP + "/api/invites?limit=50")
check("hash ของลิงก์ไม่ถูกส่งออก", s == 200 and "tokenHash" not in t)
b.go(APP + "/auth/logout")
check("ออกจากระบบ", not b.me())

print(f"\n{sum(results)}/{len(results)} ผ่าน")
sys.exit(0 if all(results) else 1)

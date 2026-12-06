"""ตรวจทุกบทบาทกับทุกเมนูและทุกการกระทำ ผ่านระบบจริงที่ http://localhost:3001 (realm km-test, ฐาน km_test)

login ด้วยบัญชีทดสอบครั้งเดียว แล้วสลับบทบาทในฐานทดสอบ ระบบอ่านบทบาทใหม่ทุกคำขอ
"""
import pathlib

P = pathlib.Path(__file__).resolve().parent / "test_login.py"
exec(P.read_text(encoding="utf-8").split("# ผู้ดูแลคนแรก")[0].replace("__file__", repr(str(P))))
import os

env = dict(l.split("=", 1) for l in (ROOT / "web/.env.test").read_text(encoding="utf-8").splitlines() if "=" in l)
assert env["DATABASE_URL"].strip().endswith("/km_test")


def sql(q):
    r = subprocess.run(["docker", "exec", "km-gsic-postgres-1", "psql", "-U", "km", "-d", "km_test", "-qtAc", q], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return r.stdout.strip().splitlines()


sql("update users set role='reader' where role='km-admin'")
u = "role-" + RUN
out = subprocess.run(["node", "node_modules/payload/bin.js", "run", "src/scripts/first-admin.ts"], cwd=ROOT / "web", capture_output=True, text=True, encoding="utf-8",
                     env={**os.environ, **env, "KM_ADMIN_USERNAME": u, "KM_ADMIN_NAME": "ผู้ทดสอบบทบาท", "NODE_OPTIONS": "--no-deprecation"})
link = re.search(r"http://\S+/activate#\S+", out.stdout).group(0)
assert activate(link, u, PASSWORD)[0] == 200
b = login(u, PASSWORD)[0]
ME = b.me()["id"]
keep = sql(f"insert into users (username,name,role,active,keycloak_id,updated_at,created_at) values ('keep-{RUN}','สำรอง','km-admin',true,'keep-{RUN}',now(),now()) returning id")[0]
U6, U3 = sql("select id from units where code='กจร'")[0], sql("select id from units where code='กมส'")[0]
CAT = int(sql("select id from categories where slug='data-catalog'")[0])


TPL = sql("select id from templates where type='faq'")[0]


def call(who, method, path, data=None):
    req = urllib.request.Request(APP + path, None if data is None else json.dumps(data).encode(), {"Content-Type": "application/json", "Origin": APP}, method=method)
    try:
        r = who.op.open(req, timeout=60)
    except urllib.error.HTTPError as e:
        r = e
    t = r.read().decode("utf-8", "replace")
    try:
        return r.status, json.loads(t)
    except ValueError:
        return r.status, t


def role(r, unit=U6):
    sql(f"update users set role='{r}', unit_id={unit or 'null'} where id={ME}")


def page(who, path):
    s, url, t = who.go(APP + path)
    return s, url, t


def knowledge(owner, stage="draft", level="center", unit=U6, title=None):
    """สร้างความรู้ผ่านระบบด้วยบทบาทที่ทำได้ แล้วปรับเจ้าของ/สถานะในฐานทดสอบ"""
    role("contributor", unit)
    s, d = call(b, "POST", "/api/knowledge", {"title": title or f"ตรวจบทบาท {RUN}", "summary": "สรุป", "type": "sop", "category": CAT, "accessLevel": level})
    assert s == 201, d
    k = d["doc"]["id"]
    live = "published" if stage in ("published", "review_due", "archived") else "draft"
    sql(f"update knowledge set stage='{stage}', _status='{live}', owner_id={owner}, owner_unit_id={unit} where id={k}")
    sql(f"update _knowledge_v set version_stage='{stage}', version__status='{live}', version_owner_id={owner}, version_owner_unit_id={unit} where parent_id={k}")
    for t, c in (("knowledge_rels", "parent_id"),):
        sql(f"delete from {t} where {c}={k} and path='authors'")
    sql(f"delete from _knowledge_v_rels where path='version.authors' and parent_id in (select id from _knowledge_v where parent_id={k})")
    return k


anon = Browser()
ROLES = ["reader", "contributor", "reviewer", "km-team", "km-admin"]
WRITER = {"contributor", "reviewer", "km-team", "km-admin"}
KM = ("km-team", "km-admin")
other = keep  # เจ้าของคนอื่น
pub = {l: knowledge(other, "published", l) for l in ("public", "nso", "center", "restricted")}
sid = {l: sql(f"select short_id from knowledge where id={k}")[0] for l, k in pub.items()}

print("== หน้าเว็บ ==")
for who, name in [(anon, "ไม่ login"), *[(b, r) for r in ROLES]]:
    if name != "ไม่ login":
        role(name)
    for path in ("/", "/search", "/search?q=ckan"):
        check(f"{name}: เปิด {path}", page(who, path)[0] == 200)
    s, url, _ = page(who, "/me")
    check(f"{name}: โปรไฟล์", ("openid-connect" in url) if who is anon else (s == 200 and url.endswith("/me")), url)
    see = {l for l in pub if page(who, f"/k/{sid[l]}")[0] == 200}
    check(f"{name}: เห็นความรู้ตามชั้น", see == ({"public"} if who is anon else set(pub)), see)
    home = page(who, "/")[2]
    check(f"{name}: ปุ่มหลังบ้าน{'มี' if name in WRITER | {'km-admin'} else 'ไม่มี'}", ('href="/admin"' in home) == (name in WRITER | {"km-admin"}))
    check(f"{name}: หน้าไม่มีจริง 404", page(who, "/nope")[0] == 404)
for r in ROLES:
    role(r, U3)
    see = {l for l in pub if page(b, f"/k/{sid[l]}")[0] == 200}
    check(f"{r} ต่างกลุ่ม: {"เห็นทุกชั้น" if r == "km-admin" else "ไม่เห็นชั้นจำกัด"}", see == (set(pub) if r == "km-admin" else {"public", "nso", "center"}), see)
    role(r, None)
    see = {l for l in pub if page(b, f"/k/{sid[l]}")[0] == 200}
    check(f"{r} ไม่มีกลุ่มงาน", see == (set(pub) if r == "km-admin" else {"public", "nso", "center"} if r == "km-team" else {"public", "nso"}), see)

print("== เมนูหลังบ้าน ==")
MENU = {
    "reader": set(),
    "contributor": {"knowledge", "source_refs", "media"},
    "reviewer": {"knowledge", "source_refs", "media"},
    "km-team": {"knowledge", "source_refs", "media", "categories", "units", "templates", "synonyms"},
    "km-admin": {"knowledge", "source_refs", "media", "categories", "units", "templates", "synonyms", "users", "invites", "audit_logs"},
}
QUEUES = {
    "contributor": {"drafts", "sent"}, "reviewer": {"review", "due", "drafts", "sent"}, "km-team": {"publish", "due", "drafts", "sent"}, "km-admin": {"review", "publish", "due", "drafts", "sent"},
}
ALL = MENU["km-admin"]
s, url, t = page(anon, "/admin")
check("ไม่ login: เข้าหลังบ้านไม่ได้", "openid-connect" in url or "NEXT_REDIRECT" in t, url)
for r in ROLES:
    role(r)
    s, url, t = page(b, "/admin")
    if r == "reader":
        check("reader: เข้าหลังบ้านไม่ได้", 'id="nav-knowledge"' not in t)
        continue
    got = set(re.findall(r'id="nav-([a-z_]+)"', t)) - {"toggler"}
    check(f"{r}: เมนูที่เห็น", got == MENU[r], got)
    check(f"{r}: คิวงาน", set(re.findall(r'nav__link km-i-(review|publish|due|drafts|sent)"', t)) == QUEUES[r], set(re.findall(r'nav__link km-i-(\w+)"', t)))
    cards = set(re.findall(r'class="km-card__icon km-m-([a-z_]+)"', t))
    check(f"{r}: การ์ดเมนูหน้าหลักตรงกับเมนู", cards == MENU[r], cards)
    check(f"{r}: ปุ่มเขียนความรู้ใหม่", ("km-nav__new" in t) == (r in WRITER))
    for c in sorted(ALL):
        s, url, t = page(b, f"/admin/collections/{c}")
        ok = s == 200 and "collection-list" in t
        check(f"{r}: รายการ {c} {'เปิดได้' if c in MENU[r] else 'เปิดไม่ได้'}", ok == (c in MENU[r]), s)
    can_create = {"contributor": {"knowledge", "media"}, "reviewer": {"knowledge", "media"}, "km-team": {"knowledge", "media", "categories", "units", "templates", "synonyms"}, "km-admin": {"knowledge", "media", "categories", "units", "templates", "synonyms", "users"}}[r]
    for c in sorted(ALL):
        s, url, t = page(b, f"/admin/collections/{c}/create")
        ok = s == 200 and "collection-edit" in t
        check(f"{r}: หน้าเพิ่ม {c} {'ได้' if c in can_create else 'ไม่ได้'}", ok == (c in can_create), s)
    s, _, t = page(b, "/admin/account")
    check(f"{r}: หน้าบัญชีของฉัน", s == 200 and "collection-edit" in t, s)
    s, _, t = page(b, f"/admin/collections/knowledge/{pub['public']}")
    check(f"{r}: เปิดความรู้ที่เผยแพร่", s == 200 and "collection-edit" in t, s)

print("== การกระทำผ่าน API ==")
for who, name in [(anon, "ไม่ login"), *[(b, r) for r in ROLES]]:
    if name != "ไม่ login":
        role(name)
    ex = lambda m, p, d, ok: check(f"{name}: {m} {p.split('?')[0]} {'ได้' if ok else 'ไม่ได้'}", (call(who, m, p, d)[0] in (200, 201)) == ok, call(who, m, p, d) if m == "GET" else "")
    x = secrets.token_hex(3)
    ex("POST", "/api/knowledge", {"title": x, "summary": "s", "type": "faq", "category": CAT, "accessLevel": "center"}, name in WRITER)
    ex("POST", "/api/categories", {"slug": f"t-{x}", "name": f"ทดสอบ {x}", "ownerUnit": int(U6), "order": 99}, name in KM)
    ex("POST", "/api/units", {"code": f"t{x}", "name": "ทดสอบ", "abbr": f"t{x}", "active": False}, name in KM)
    ex("POST", "/api/synonyms", {"terms": [f"aa{x}", f"bb{x}"], "active": False}, name in KM)
    ex("GET", "/api/templates?limit=1", None, name != "ไม่ login")
    ex("GET", "/api/synonyms?limit=1", None, name != "ไม่ login")
    ex("PATCH", f"/api/templates/{TPL}", {"active": True}, name in KM)
    ex("POST", "/api/invites", {"user": int(keep), "purpose": "activate", "expiresAt": "2030-01-01"}, False)
    ex("POST", "/api/audit_logs", {"channel": "x", "action": "x"}, False)
    ex("GET", "/api/users?limit=1", None, name != "ไม่ login")
    ex("GET", "/api/invites?limit=1", None, name == "km-admin")
    ex("GET", "/api/audit_logs?limit=1", None, name == "km-admin")
    ex("GET", "/api/knowledge/versions?limit=1", None, name in WRITER | {"reader", "km-admin"})
    for c, i in (("knowledge", pub["public"]), ("categories", CAT), ("units", U6), ("users", keep)):
        ex("DELETE", f"/api/{c}/{i}", None, False)
    ex("PATCH", f"/api/users/{keep}", {"name": "สำรอง"}, name == "km-admin")
    for act in ("activate-link", "reset-link", "reset-2fa", "unlock", "logout-all"):
        s, d = call(who, "POST", f"/api/users/{keep}/{act}", {})
        check(f"{name}: {act} {'ผ่านสิทธิ์' if name == 'km-admin' else 'ไม่ได้'}", (s != 403) == (name == "km-admin"), (s, d))
    if who is b:
        call(b, "PATCH", f"/api/users/{ME}", {"role": "km-admin", "unit": int(U3), "active": True})
        now = sql(f"select role, unit_id from users where id={ME}")[0]
        want = f"km-admin|{U3}" if name == "km-admin" else f"{name}|{U6}"
        check(f"{name}: เลื่อนบทบาทหรือย้ายกลุ่มตัวเอง{'ได้' if name == 'km-admin' else 'ไม่ได้'}", now == want, now)
for stage in ("published", "archived"):
    k = knowledge(other, stage)
    for r in ROLES:
        role(r)
        check(f"{r}: ลบความรู้สถานะ {stage} ไม่ได้", call(b, "DELETE", f"/api/knowledge/{k}")[0] != 200 and call(b, "DELETE", f"/api/knowledge?where%5Bid%5D%5Bequals%5D={k}")[0] != 200 and sql(f"select count(*) from knowledge where id={k}") == ["1"])
# บัญชีที่ตั้งไว้ใน .env.test
sql(f"update users set username='spare-{RUN}' where username='only-deleter' and id<>{ME}")
sql(f"update users set username='only-deleter', role='km-admin' where id={ME}")
for stage in ("draft", "published", "archived"):
    k = knowledge(other, stage)
    sql(f"update users set role='km-admin' where id={ME}")
    s_, d_ = call(b, "DELETE", f"/api/knowledge/{k}")
    ok = sql(f"select count(*) from knowledge where id={k}") == ["0"]
    check(f"บัญชีลบได้: สถานะ {stage} {'ลบไม่ได้' if stage == 'published' else 'ลบได้'}", ok == (stage != "published"), (s_, str(d_)[:150]))
sql(f"update users set username='{u}' where id={ME}")
check("ลิงก์อ่านไม่ได้สำหรับผู้ไม่มีสิทธิ์ไม่มี hash", "tokenHash" not in json.dumps(call(b, "GET", "/api/invites?limit=5")[1]))
fields = set(call(anon, "GET", f"/api/knowledge/{pub['public']}?depth=2")[1])
check("ไม่ login: ไม่เห็นเหตุผลส่งกลับและผู้เขียน", not fields & {"reviewNote", "reviewNoteBy", "authors"}, fields)
t = json.dumps(call(anon, "GET", f"/api/knowledge/{pub['public']}?depth=3")[1])
check("ไม่ login: ไม่เห็นข้อมูลบัญชีของเจ้าของ", "username" not in t and "keycloakId" not in t)

print("== ขั้นตอนความรู้: ใครทำอะไรได้ ==")
FLOW = [("draft", "in_review"), ("in_review", "approved"), ("in_review", "draft"), ("approved", "published"), ("approved", "draft"), ("published", "draft"),
        ("published", "review_due"), ("published", "archived"), ("review_due", "published"), ("review_due", "archived"), ("archived", "draft"),
        ("draft", "published"), ("draft", "approved"), ("in_review", "published"), ("archived", "published")]
EXPECT = {  # บทบาทในกลุ่มเจ้าของ ไม่ใช่ผู้เขียน
    "reader": set(),
    "contributor": {("published", "draft")},
    "reviewer": {("draft", "in_review"), ("in_review", "approved"), ("in_review", "draft"), ("approved", "draft"), ("published", "draft"), ("published", "review_due"), ("published", "archived"), ("review_due", "published"), ("review_due", "archived"), ("archived", "draft")},
    "km-team": {("draft", "in_review"), ("in_review", "draft"), ("approved", "published"), ("approved", "draft"), ("published", "draft"), ("published", "review_due"), ("published", "archived"), ("review_due", "archived"), ("archived", "draft")},
}
EXPECT["km-admin"] = EXPECT["km-team"] | EXPECT["reviewer"]
for r in ROLES:
    for f, to in FLOW:
        k = knowledge(other, f)
        role(r)
        s, d = call(b, "PATCH", f"/api/knowledge/{k}", {"stage": to, "reviewNote": "เหตุผลทดสอบ"})
        check(f"{r}: {f} → {to} {'ได้' if (f, to) in EXPECT[r] else 'ไม่ได้'}", (s == 200) == ((f, to) in EXPECT[r]), (s, str(d)[:120]))
OWN = {("draft", "in_review"), ("approved", "draft"), ("published", "draft"), ("review_due", "published")}
for f, to in FLOW:
    k = knowledge(ME, f)
    role("contributor")
    s, d = call(b, "PATCH", f"/api/knowledge/{k}", {"stage": to, "reviewNote": "เหตุผลทดสอบ"})
    check(f"ผู้เขียนเจ้าของ: {f} → {to} {'ได้' if (f, to) in OWN else 'ไม่ได้'}", (s == 200) == ((f, to) in OWN), (s, str(d)[:120]))
k = knowledge(ME, "in_review")
role("reviewer")
role("km-admin", None)
check("ผู้ดูแลระบบ: รับรองเรื่องตัวเองได้", call(b, "PATCH", f"/api/knowledge/{knowledge(ME, 'in_review')}", {"stage": "approved"}) and (role("km-admin", None) or call(b, "PATCH", f"/api/knowledge/{k}", {"stage": "approved"})[0] == 200))
k = knowledge(ME, "in_review")
role("reviewer")
check("ผู้ตรวจ: รับรองเรื่องตัวเองไม่ได้", call(b, "PATCH", f"/api/knowledge/{k}", {"stage": "approved"})[0] != 200)
check("ผู้ตรวจ: ส่งกลับโดยไม่มีเหตุผลไม่ได้", call(b, "PATCH", f"/api/knowledge/{knowledge(other, 'in_review')}", {"stage": "draft"})[0] != 200)
for r in ("contributor", "reviewer"):
    for f, to in (("in_review", "approved"), ("published", "draft"), ("published", "archived")):
        k = knowledge(other, f)
        role(r, U3)
        check(f"{r} ต่างกลุ่ม: {f} → {to} ไม่ได้", call(b, "PATCH", f"/api/knowledge/{k}", {"stage": to})[0] != 200)

print("== ตัวอย่างร่าง ==")
for r in ROLES:
    k = knowledge(other, "draft")
    role(r)
    check(f"{r}: ตัวอย่างร่างคนอื่นในกลุ่ม {'เห็น' if r in ('reviewer', *KM) else 'ไม่เห็น'}", (page(b, f"/preview/{k}")[0] == 200) == (r in ("reviewer", *KM)))
    k = knowledge(ME, "draft")
    role(r)
    check(f"{r}: ตัวอย่างร่างของตัวเอง", page(b, f"/preview/{k}")[0] == 200)
k = knowledge(other, "draft", "restricted")
for r in KM:
    role(r, U3)
    check(f"{r} ต่างกลุ่ม: ร่างชั้นจำกัด", (page(b, f"/preview/{k}")[0] == 200) == (r == "km-admin"))
check("ไม่ login: ตัวอย่างร่างพาไป login", "openid-connect" in page(anon, f"/preview/{k}")[1])

print("== คิวงานนับตรงกับรายการ ==")
for r in ("contributor", "reviewer", *KM):
    role(r)
    t = html.unescape(page(b, "/admin")[2])
    for href, label in re.findall(r'<a href="(/admin/collections/knowledge\?[^"]+)" class="nav__link[^"]*" aria-label="([^"]+)"', t):
        n = int(re.search(r"(\d+) เรื่อง", label).group(1))
        q = href.split("?", 1)[1]
        total = call(b, "GET", f"/api/knowledge?draft=true&limit=1&{q}".replace("[", "%5B").replace("]", "%5D"))[1]["totalDocs"]
        check(f"{r}: {label}", n == total, total)

sql(f"update users set role='reader', active=false where id in ({ME},{keep})")
sql("delete from synonyms where label like 'aa______,%'")
sql("delete from categories where slug like 't-%'")
sql("delete from units where code like 't______' and name='ทดสอบ'")
bad = len(results) - sum(results)
print(f"\n{sum(results)}/{len(results)} ผ่าน" + (f" ไม่ผ่าน {bad}" if bad else ""))
sys.exit(1 if bad else 0)

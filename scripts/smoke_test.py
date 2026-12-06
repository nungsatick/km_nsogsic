"""ทดสอบว่าบริการใน docker-compose ทำงานครบ (ใช้แค่ Python standard library)

    python scripts/smoke_test.py

อ่านรหัสจาก .env แต่ไม่พิมพ์ค่ารหัสออกมา
"""
import json
import pathlib
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # คอนโซล Windows แสดงภาษาไทยได้

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV = {}
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
    if "=" in line and not line.lstrip().startswith("#"):
        k, v = line.split("=", 1)
        ENV[k.strip()] = v.strip()

results = []


def check(name, fn):
    try:
        detail = fn()
        results.append((True, name, detail))
    except Exception as e:  # noqa: BLE001
        results.append((False, name, f"{type(e).__name__}: {e}"))


def http(method, url, body=None, headers=None, raw=False):
    data = None
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    if body is not None and not isinstance(body, bytes):
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=30) as r:
        payload = r.read()
        return payload if raw else (json.loads(payload) if payload else {})


def compose_exec(service, *cmd):
    out = subprocess.run(["docker", "compose", "exec", "-T", service, *cmd],
                         cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip()[:300])
    return out.stdout.strip()


# PostgreSQL
def pg():
    v = compose_exec("postgres", "psql", "-U", "km", "-d", "km", "-tAc", "show server_version")
    dbs = compose_exec("postgres", "psql", "-U", "km", "-d", "km", "-tAc",
                       "select string_agg(datname, ',') from pg_database where datname in ('km','keycloak')")
    return f"server {v}; databases: {dbs}"


# OpenSearch: เวอร์ชัน, plugin k-NN, ตัดคำไทย, index ที่มีทั้งข้อความไทยและเวกเตอร์
def os_version():
    info = http("GET", "http://localhost:9200")
    plugins = http("GET", "http://localhost:9200/_cat/plugins?format=json")
    names = sorted({p["component"] for p in plugins})
    if "opensearch-knn" not in names:
        raise RuntimeError("ไม่พบ plugin opensearch-knn")
    return f"{info['version']['number']}; plugins: {len(names)} (มี opensearch-knn)"


def os_thai():
    r = http("POST", "http://localhost:9200/_analyze",
             {"analyzer": "thai", "text": "นำเข้าชุดข้อมูลจังหวัดสู่บัญชีข้อมูลภาครัฐ"})
    tokens = [t["token"] for t in r["tokens"]]
    if len(tokens) < 4:
        raise RuntimeError(f"ตัดคำได้น้อยผิดปกติ: {tokens}")
    return " | ".join(tokens)


def os_hybrid_index():
    idx = "km-smoke-test"
    try:
        http("DELETE", f"http://localhost:9200/{idx}")
    except urllib.error.HTTPError:
        pass
    http("PUT", f"http://localhost:9200/{idx}", {
        "settings": {"index": {"knn": True}},
        "mappings": {"properties": {
            "title": {"type": "text", "analyzer": "thai"},
            "embedding": {"type": "knn_vector", "dimension": 3,
                          "method": {"name": "hnsw", "engine": "lucene", "space_type": "cosinesimil"}}}}})
    http("PUT", f"http://localhost:9200/{idx}/_doc/1?refresh=true",
         {"title": "ขั้นตอนนำเข้าชุดข้อมูลจังหวัดสู่ gdcatalog", "embedding": [0.1, 0.9, 0.2]})
    hit_text = http("POST", f"http://localhost:9200/{idx}/_search",
                    {"query": {"match": {"title": "ชุดข้อมูล"}}})["hits"]["total"]["value"]
    hit_knn = http("POST", f"http://localhost:9200/{idx}/_search",
                   {"query": {"knn": {"embedding": {"vector": [0.1, 0.8, 0.3], "k": 1}}}})["hits"]["total"]["value"]
    http("DELETE", f"http://localhost:9200/{idx}")
    if hit_text < 1 or hit_knn < 1:
        raise RuntimeError(f"ค้นไม่เจอ text={hit_text} knn={hit_knn}")
    return f"ค้นคำไทยเจอ {hit_text}, ค้นเวกเตอร์เจอ {hit_knn}"


def dashboards():
    r = http("GET", "http://localhost:5601/api/status")
    return f"{r['version']['number']} state={r['status']['overall']['state']}"


# Redis
def redis():
    pong = compose_exec("redis", "redis-cli", "ping")
    ver = compose_exec("redis", "redis-cli", "info", "server")
    v = next(l.split(":")[1] for l in ver.splitlines() if l.startswith("redis_version"))
    if pong != "PONG":
        raise RuntimeError(pong)
    return f"PONG, redis {v.strip()}, ต้องใช้รหัสผ่าน"


def redis_requires_auth():
    out = subprocess.run(["docker", "compose", "exec", "-T", "-e", "REDISCLI_AUTH=", "redis", "redis-cli", "ping"],
                         cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    if "NOAUTH" not in (out.stdout + out.stderr):
        raise RuntimeError("Redis ตอบโดยไม่ต้องใช้รหัสผ่าน")
    return "ไม่มีรหัสผ่าน = ถูกปฏิเสธ (NOAUTH)"


# SeaweedFS S3
def s3():
    base = "http://localhost:8333/km-smoke-test"
    http("PUT", base, b"", raw=True)
    content = "ไฟล์ทดสอบภาษาไทย".encode("utf-8")
    http("PUT", base + "/hello.txt", content, headers={"Content-Type": "text/plain"}, raw=True)
    back = http("GET", base + "/hello.txt", raw=True)
    http("DELETE", base + "/hello.txt", raw=True)
    http("DELETE", base, raw=True)
    if back != content:
        raise RuntimeError("อ่านไฟล์กลับมาไม่ตรง")
    return "สร้าง bucket, อัปโหลด, อ่านกลับ, ลบ สำเร็จ"


# Keycloak: realm km ตั้งค่าตามพิมพ์เขียว
def keycloak():
    oidc = http("GET", "http://localhost:8080/realms/km/.well-known/openid-configuration")
    form = urllib.parse.urlencode({"grant_type": "password", "client_id": "admin-cli",
                                   "username": ENV["KC_ADMIN_USER"], "password": ENV["KC_ADMIN_PASSWORD"]}).encode()
    tok = json.loads(urllib.request.urlopen(urllib.request.Request(
        "http://localhost:8080/realms/master/protocol/openid-connect/token", data=form), timeout=30).read())["access_token"]
    h = {"Authorization": "Bearer " + tok}
    realm = http("GET", "http://localhost:8080/admin/realms/km", headers=h)
    actions = http("GET", "http://localhost:8080/admin/realms/km/authentication/required-actions", headers=h)
    totp = next(a for a in actions if a["alias"] == "CONFIGURE_TOTP")
    problems = []
    if realm.get("registrationAllowed"): problems.append("เปิดสมัครเอง")
    if realm.get("resetPasswordAllowed"): problems.append("เปิดลืมรหัสผ่านเอง")
    if realm.get("loginWithEmailAllowed"): problems.append("login ด้วยอีเมลได้")
    if not realm.get("bruteForceProtected") or realm.get("failureFactor") != 5: problems.append("กันเดารหัสไม่ตรง")
    if not (totp["enabled"] and totp["defaultAction"]): problems.append("ไม่บังคับ 2FA")
    if "length(12)" not in realm.get("passwordPolicy", ""): problems.append("นโยบายรหัสผ่านไม่ตรง")
    clients = {c["clientId"] for c in http("GET", "http://localhost:8080/admin/realms/km/clients", headers=h)}
    for c in ("km-app", "km-admin-api"):
        if c not in clients: problems.append("ไม่มี client " + c)
    if problems:
        raise RuntimeError(", ".join(problems))
    return (f"issuer {oidc['issuer']}; 2FA บังคับ, ปิดสมัครเอง, ล็อกหลังผิด {realm['failureFactor']} ครั้ง, "
            f"locale {realm.get('defaultLocale')}")


check("PostgreSQL", pg)
check("OpenSearch เวอร์ชันและ k-NN", os_version)
check("OpenSearch ตัดคำไทย", os_thai)
check("OpenSearch index ค้นคำไทย + เวกเตอร์", os_hybrid_index)
check("OpenSearch Dashboards (profile tools)", dashboards)
check("Redis", redis)
check("Redis บังคับรหัสผ่าน", redis_requires_auth)
check("SeaweedFS S3", s3)
check("Keycloak realm km", keycloak)

ok = all(r[0] for r in results)
for passed, name, detail in results:
    print(("PASS " if passed else "FAIL ") + name + " — " + str(detail))
print("\nผลรวม: " + ("ผ่านทั้งหมด" if ok else "มีรายการไม่ผ่าน"))
sys.exit(0 if ok else 1)

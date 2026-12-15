"""ตั้งค่า Keycloak realm KM ให้ใช้ OTP หรือรหัสกู้คืน โดยบังคับตั้ง OTP หากยังไม่มีทั้งสองอย่าง"""

import argparse
import getpass
import json
import urllib.parse
import urllib.request


BROWSER = "KM Browser 2FA"
FALLBACK = "KM Enroll OTP"
RECOVERY = "CONFIGURE_RECOVERY_AUTHN_CODES"


def configure_recovery(api, realm):
    if realm == "master":
        raise ValueError("ใช้กับ realm ของ KM เท่านั้น")
    root = "/" + urllib.parse.quote(realm, safe="")
    auth = root + "/authentication"
    binding = api("GET", root)["browserFlow"]
    if binding not in ("browser", BROWSER):
        raise ValueError("realm ใช้ Browser flow ที่กำหนดเองอยู่")

    def flow_path(alias):
        return auth + "/flows/" + urllib.parse.quote(alias, safe="") + "/executions"

    def executions(alias):
        return [item for item in api("GET", flow_path(alias)) if item["level"] == 0]

    def requirement(alias, item, value):
        if item["requirement"] != value:
            api("PUT", flow_path(alias), {**item, "requirement": value})

    def by_provider(alias, provider):
        return {e.get("providerId"): e for e in executions(alias)}[provider]

    if not any(f["alias"] == BROWSER for f in api("GET", auth + "/flows")):
        api("POST", auth + "/flows/browser/copy", {"newName": BROWSER})

    forms = next(e["displayName"] for e in executions(BROWSER) if e["displayName"].endswith(" forms"))
    factors = next(e for e in executions(forms) if e["displayName"].endswith("Browser - Conditional 2FA"))
    factors_alias = factors["displayName"]

    if not any(e["displayName"] == FALLBACK for e in executions(forms)):
        api("POST", flow_path(forms) + "/flow", {"alias": FALLBACK, "type": "basic-flow"})
    providers = {e.get("providerId") for e in executions(FALLBACK)}
    for provider in ("conditional-sub-flow-executed", "auth-otp-form"):
        if provider not in providers:
            api("POST", flow_path(FALLBACK) + "/execution", {"provider": provider})

    condition = by_provider(FALLBACK, "conditional-sub-flow-executed")
    config = {"alias": "KM OTP setup if no 2FA", "config": {"flow_to_check": factors_alias, "check_result": "not-executed"}}
    if config_id := condition.get("authenticationConfig"):
        api("PUT", f"{auth}/config/{config_id}", config)
    else:
        api("POST", f"{auth}/executions/{condition['id']}/config", config)
    requirement(FALLBACK, condition, "REQUIRED")
    requirement(FALLBACK, by_provider(FALLBACK, "auth-otp-form"), "REQUIRED")
    requirement(forms, next(e for e in executions(forms) if e["displayName"] == FALLBACK), "CONDITIONAL")

    for provider, value in {
        "conditional-user-configured": "REQUIRED",
        "conditional-credential": "DISABLED",
        "auth-otp-form": "ALTERNATIVE",
        "auth-recovery-authn-code-form": "ALTERNATIVE",
    }.items():
        requirement(factors_alias, by_provider(factors_alias, provider), value)
    requirement(forms, factors, "CONDITIONAL")

    actions = {a["alias"]: a for a in api("GET", auth + "/required-actions")}
    if RECOVERY not in actions:
        api("POST", auth + "/register-required-action", {"providerId": RECOVERY, "name": "Recovery Authentication Codes"})
    recovery = api("GET", auth + "/required-actions/" + RECOVERY)
    api("PUT", auth + "/required-actions/" + RECOVERY, {**recovery, "enabled": True})
    totp = actions["CONFIGURE_TOTP"]
    api("PUT", auth + "/required-actions/CONFIGURE_TOTP", {
        **totp, "enabled": True, "config": {**(totp.get("config") or {}), "add-recovery-codes": "true"},
    })
    if binding != BROWSER:
        api("PUT", root, {"browserFlow": BROWSER})

    enrolled = 0
    offset = 0
    while True:
        users = api("GET", f"{root}/users?first={offset}&max=100&briefRepresentation=false")
        for user in users:
            pending = user.get("requiredActions") or []
            if not user.get("enabled") or user["username"].startswith("service-account-") or RECOVERY in pending:
                continue
            path = f"{root}/users/{user['id']}"
            types = {c["type"] for c in api("GET", path + "/credentials")}
            if "otp" in types and "recovery-authn-codes" not in types:
                api("PUT", path, {"requiredActions": [*pending, RECOVERY]})
                enrolled += 1
        if len(users) < 100:
            return enrolled
        offset += len(users)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8080")
    parser.add_argument("--realm", default="km")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    url = urllib.parse.urlsplit(base)
    if url.scheme != "https" and (url.scheme != "http" or url.hostname not in {"localhost", "127.0.0.1", "::1"}):
        parser.error("ใช้ HTTPS หรือ Keycloak บน localhost")
    login = urllib.parse.urlencode({
        "grant_type": "password", "client_id": "admin-cli",
        "username": input("ผู้ดูแล Keycloak (realm master): "), "password": getpass.getpass(),
    }).encode()
    with urllib.request.urlopen(base + "/realms/master/protocol/openid-connect/token", login, timeout=30) as response:
        token = json.load(response)["access_token"]

    def api(method, path, body=None):
        request = urllib.request.Request(base + "/admin/realms" + path, method=method,
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
            data=json.dumps(body).encode() if body is not None else None)
        with urllib.request.urlopen(request, timeout=30) as response:
            data = response.read()
            return json.loads(data) if data else None

    print(f"ตั้งค่ารหัสกู้คืนใน realm {args.realm} แล้ว · ผู้ใช้เดิมที่จะตั้งรหัสในการเข้าสู่ระบบครั้งถัดไป {configure_recovery(api, args.realm)} คน")

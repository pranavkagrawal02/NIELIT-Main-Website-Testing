"""
Day05 master runner for the real NIELIT admin target.

It performs the known API login flow used by the admin dashboard, then runs a
small set of safe authenticated and unauthenticated checks that map to the
Day05 folder structure. Payload-driven test areas currently skip gracefully if
no payload files have been added yet.
"""
import json
import mimetypes
import os
import re
import tempfile
from datetime import datetime

import requests

DAY05_DIR = os.path.dirname(os.path.abspath(__file__))

BASE_UI_URL = os.environ.get("DAY05_BASE_UI_URL", "http://45.118.49.243")
BASE_API_URL = os.environ.get("DAY05_BASE_API_URL", "http://45.118.49.243/api")
LOGIN_URL = os.environ.get("DAY05_LOGIN_URL", f"{BASE_UI_URL}/adminLogin")
DASHBOARD_URL = os.environ.get("DAY05_DASHBOARD_URL", f"{BASE_UI_URL}/adminDashboard")
USERNAME = os.environ.get("DAY05_USERNAME", "Pranav")
PASSWORD = os.environ.get("DAY05_PASSWORD", "nielit@123456")
CENTER_CODE = os.environ.get("DAY05_CENTER_CODE", "HQ")
ROLE = os.environ.get("DAY05_ROLE", "88945")
LOGIN_FORM_ID = int(os.environ.get("DAY05_LOGIN_FORM_ID", "148"))
CUSTOM_FORM_ID = int(os.environ.get("DAY05_CUSTOM_FORM_ID", "0"))
TIMEOUT = int(os.environ.get("DAY05_HTTP_TIMEOUT", "30"))

session = requests.Session()
session.trust_env = False
session.headers.update(
    {
        "Origin": BASE_UI_URL,
        "Referer": f"{BASE_UI_URL}/adminLogin",
        "Accept": "application/json, text/plain, */*",
        "User-Agent": "Mozilla/5.0",
    }
)
auth_context = {}


def now_iso():
    return datetime.now().isoformat()


def area_path(area_name):
    return os.path.join(DAY05_DIR, area_name)


def results_path(area_name):
    return os.path.join(area_path(area_name), "results.txt")


def append_result(area_name, title, lines):
    block = ["---", f"[{now_iso()}] {title}"]
    block.extend(lines)
    block.append("")
    with open(results_path(area_name), "a", encoding="utf-8") as handle:
        handle.write("\n".join(block))


def build_headers(extra=None, include_auth=False):
    headers = {}
    if include_auth and auth_context.get("session_id"):
        headers["Authorization"] = f"Bearer {auth_context['session_id']}"
    if extra:
        headers.update(extra)
    return headers


def new_browser_like_session():
    temp_session = requests.Session()
    temp_session.trust_env = False
    temp_session.headers.update(
        {
            "Origin": BASE_UI_URL,
            "Referer": f"{BASE_UI_URL}/adminLogin",
            "Accept": "application/json, text/plain, */*",
            "User-Agent": "Mozilla/5.0",
        }
    )
    return temp_session


def post_json(url, payload=None, use_session=True, headers=None):
    if use_session:
        return session.post(url, json=payload, timeout=TIMEOUT, headers=headers)

    temp_session = new_browser_like_session()
    try:
        return temp_session.post(url, json=payload, timeout=TIMEOUT, headers=headers)
    finally:
        temp_session.close()


def get_json(url, use_session=True, headers=None):
    if use_session:
        return session.get(url, timeout=TIMEOUT, headers=headers)

    temp_session = new_browser_like_session()
    try:
        return temp_session.get(url, timeout=TIMEOUT, headers=headers)
    finally:
        temp_session.close()


def solve_captcha(question):
    match = re.search(r"(\d+)\s*([+\-*])\s*(\d+)", question or "")
    if not match:
        raise ValueError(f"Unsupported captcha question format: {question!r}")
    left = int(match.group(1))
    op = match.group(2)
    right = int(match.group(3))
    if op == "+":
        return str(left + right)
    if op == "-":
        return str(left - right)
    return str(left * right)


def auth_payload(extra=None):
    payload = {
        "center_code": CENTER_CODE,
        "session_id": auth_context.get("session_id", ""),
        "role": auth_context.get("role", ROLE),
        "Login_Name": auth_context.get("Login_Name", USERNAME),
        "User_ID": auth_context.get("User_ID", USERNAME),
    }
    if extra:
        payload.update(extra)
    return payload


def auth_token():
    return auth_context.get("session_id", "")


def extract_session_attributes(login_response_json):
    attrs = (
        login_response_json.get("v_data_status", {})
        .get("session", [{}])[0]
        .get("attributes", [])
    )
    output = {}
    for item in attrs:
        name = item.get("attrib_name")
        value = item.get("attrib_value")
        if name:
            output[name] = value
    return output


def response_preview(resp, limit=300):
    return resp.text[:limit].replace("\n", " ")


def parse_json_safe(resp):
    try:
        return resp.json()
    except Exception:
        return {"raw": resp.text}


def login():
    print(f"[+] Starting API login against {LOGIN_URL}")

    captcha_resp = session.post(f"{BASE_API_URL}/captcha", timeout=TIMEOUT)
    captcha_resp.raise_for_status()
    captcha_json = captcha_resp.json()
    captcha_id = captcha_json["captchaId"]
    captcha_answer = solve_captcha(captcha_json["question"])

    validate_resp = post_json(
        f"{BASE_API_URL}/api/validateCaptcha",
        {"captchaId": captcha_id, "answer": captcha_answer},
    )
    validate_resp.raise_for_status()

    email_resp = post_json(
        f"{BASE_API_URL}/getEmailByUsername_id",
        {"username": USERNAME},
    )
    email_resp.raise_for_status()
    email = email_resp.json().get("email")
    if not email:
        raise RuntimeError("Could not resolve email for the configured username.")

    send_otp_resp = post_json(
        f"{BASE_API_URL}/send2FACode",
        {
            "email": email,
            "username": USERNAME,
            "password": PASSWORD,
            "type": "login_verification",
        },
    )
    send_otp_resp.raise_for_status()
    print(f"[+] OTP sent to {email}.")
    verify_json = None
    otp = ""
    for attempt in range(1, 4):
        otp = input(f"Enter OTP for Day05 API login (attempt {attempt}/3): ").strip()
        verify_resp = post_json(
            f"{BASE_API_URL}/verify2FACode",
            {
                "email": email,
                "code": otp,
                "username": USERNAME,
                "type": "login_verification",
            },
        )
        verify_json = parse_json_safe(verify_resp)
        if verify_resp.status_code == 200 and verify_json.get("success"):
            break

        print(f"[-] OTP verification failed. HTTP {verify_resp.status_code}. Response: {json.dumps(verify_json)[:500]}")
    else:
        raise RuntimeError(f"OTP verification failed after 3 attempts: {json.dumps(verify_json)[:500]}")

    submit_resp = post_json(
        f"{BASE_API_URL}/spSubmitFormOperations",
        {
            "User_ID": USERNAME,
            "Password": PASSWORD,
            "Captcha": captcha_answer,
            "captchaId": captcha_id,
            "verification_code": otp,
            "email": email,
            "FormName": "Admin_Login",
            "buttontype": "saveandnext",
            "label": "Login",
            "formid": LOGIN_FORM_ID,
            "formaction": "insert",
        },
    )
    submit_resp.raise_for_status()
    submit_json = submit_resp.json()
    if submit_json.get("v_data_status", {}).get("status") != "success":
        raise RuntimeError(f"Login did not return success: {json.dumps(submit_json)[:500]}")

    auth_context.update(extract_session_attributes(submit_json))
    auth_context.setdefault("Login_Name", USERNAME)
    auth_context.setdefault("User_ID", USERNAME)
    auth_context.setdefault("role", ROLE)
    auth_context.setdefault("center_code", CENTER_CODE)

    print(f"[+] Authenticated as {USERNAME}. session_id={auth_context.get('session_id', '<missing>')}")


def load_payloads(folder_name):
    payloads = []
    folder = area_path(folder_name)
    for fname in os.listdir(folder):
        lower = fname.lower()
        if lower in {"readme.md", "results.txt"}:
            continue
        if lower == "payloads.txt" or lower.endswith(".payload"):
            file_path = os.path.join(folder, fname)
            with open(file_path, "r", encoding="utf-8") as handle:
                payloads.extend([line.strip() for line in handle if line.strip()])
    return payloads


def note_no_payloads(area_name, reason):
    append_result(area_name, "SKIPPED", [reason])
    print(f"[{area_name}] {reason}")


def discover_custom_form_id():
    global CUSTOM_FORM_ID
    if CUSTOM_FORM_ID:
        return CUSTOM_FORM_ID

    resp = post_json(
        f"{BASE_API_URL}/custom-forms/get-all",
        {"centerCode": CENTER_CODE},
        headers=build_headers(include_auth=True),
    )
    resp.raise_for_status()
    data = resp.json().get("data") or []
    if not data:
        raise RuntimeError("No custom forms returned from /custom-forms/get-all.")

    CUSTOM_FORM_ID = int(data[0]["id"])
    print(f"[+] Using live custom form id: {CUSTOM_FORM_ID}")
    return CUSTOM_FORM_ID


def create_temp_payload_file(area_name, payload_name):
    suffix = os.path.splitext(payload_name)[1] or ".bin"
    safe_prefix = re.sub(r"[^A-Za-z0-9._-]+", "_", area_name.lower())[:20]
    temp_dir = tempfile.mkdtemp(prefix=f"day05_{safe_prefix}_")
    safe_name_root = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", payload_name).strip(" .")
    safe_name_root = re.sub(r"_+", "_", safe_name_root)
    if not safe_name_root:
        safe_name_root = "payload"
    if "." not in safe_name_root and suffix:
        safe_name_root = f"{safe_name_root}{suffix}"
    file_path = os.path.join(temp_dir, safe_name_root)
    os.makedirs(os.path.dirname(file_path), exist_ok=True)

    lower = payload_name.lower()
    if area_name == "Photo Upload Testing":
        content = (
            b"\x89PNG\r\n\x1a\n"
            b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
            b"\x00\x00\x00\x0cIDAT\x08\x99c``\x00\x00\x00\x04\x00\x01\xf6\x178U"
            b"\x00\x00\x00\x00IEND\xaeB`\x82"
        )
    elif lower.endswith((".php", ".js", ".html", ".exe", ".sh")) or area_name == "Script Upload Testing":
        content = b"<?php echo 'upload-test'; ?>\n<script>alert(1)</script>\n"
    else:
        content = f"Day05 upload probe for {payload_name}\n".encode("utf-8")

    with open(file_path, "wb") as handle:
        handle.write(content)
    return file_path


def file_to_base64(file_path):
    with open(file_path, "rb") as handle:
        return handle.read().hex()


def file_to_data_url_base64_payload(file_path):
    import base64

    with open(file_path, "rb") as handle:
        return base64.b64encode(handle.read()).decode("ascii")


def run_api_security_checks():
    area = "API Security Testing"
    print(f"[{area}] Running authenticated API checks...")
    lines = [f"Base API: {BASE_API_URL}", f"Dashboard URL: {DASHBOARD_URL}"]
    live_form_id = discover_custom_form_id()

    endpoints = [
        ("POST", "/custom-forms/get-all", {"centerCode": CENTER_CODE}, build_headers(include_auth=True)),
        ("POST", "/custom-forms/get", {"id": live_form_id}, build_headers()),
        ("POST", "/custom-forms/get-data", {"form_id": live_form_id, "page": 1, "limit": 20}, build_headers(include_auth=True)),
        ("POST", "/getAccessRights", auth_payload({"sessionId": auth_context.get("session_id", "")}), build_headers()),
        ("POST", "/getHeaderLinks?centerCode=HQ", auth_payload({"centerCode": CENTER_CODE}), build_headers()),
    ]

    for method, path, payload, headers in endpoints:
        resp = post_json(f"{BASE_API_URL}{path}", payload, headers=headers)
        lines.append(f"{method} {path} => {resp.status_code}")
        lines.append(f"Headers: {json.dumps(headers)}")
        lines.append(f"Payload: {json.dumps(payload)}")
        lines.append(f"Body: {response_preview(resp)}")

    authz_probe = post_json(
        f"{BASE_API_URL}/custom-forms/get-all",
        {"centerCode": CENTER_CODE},
        headers=build_headers(),
    )
    lines.append("POST /custom-forms/get-all without bearer but with browser session headers")
    lines.append(f"Status: {authz_probe.status_code}")
    lines.append(f"Body: {response_preview(authz_probe)}")

    append_result(area, "Authenticated API smoke", lines)


def run_unauthorized_access_checks():
    area = "Unauthorized Data Access"
    print(f"[{area}] Running unauthenticated access checks...")
    lines = []
    live_form_id = discover_custom_form_id()
    endpoints = [
        ("POST", "/getEmployees", {"Center": CENTER_CODE, "sessionId": "invalid"}, None),
        ("POST", "/getDepartments", {}, None),
        ("POST", "/getSections", {}, None),
        ("POST", "/fetchRejectedContent", {}, None),
        ("POST", "/custom-forms/get-all", {"centerCode": CENTER_CODE}, None),
        ("POST", "/custom-forms/get-all", {"centerCode": CENTER_CODE}, {"Authorization": "Bearer invalid-token"}),
        ("POST", "/custom-forms/get-data", {"form_id": live_form_id, "page": 1, "limit": 1}, {"Authorization": "Bearer invalid-token"}),
    ]

    for method, path, payload, headers in endpoints:
        resp = post_json(f"{BASE_API_URL}{path}", payload, use_session=False, headers=headers)
        lines.append(f"{method} {path} => {resp.status_code}")
        lines.append(f"Headers: {json.dumps(headers or {})}")
        lines.append(f"Payload: {json.dumps(payload)}")
        lines.append(f"Body: {response_preview(resp)}")

    append_result(area, "Unauthenticated endpoint reachability", lines)


def run_csrf_checks():
    area = "CSRF"
    print(f"[{area}] Running CSRF-oriented checks...")
    lines = []
    resp = post_json(
        f"{BASE_API_URL}/getHeaderLinks?centerCode=HQ",
        {"centerCode": CENTER_CODE},
        use_session=False,
    )
    lines.append("POST /getHeaderLinks?centerCode=HQ without authenticated session")
    lines.append(f"Status: {resp.status_code}")
    lines.append(f"Body: {response_preview(resp)}")

    csrf_headers = {
        "Origin": "http://evil.example",
        "Referer": "http://evil.example/attack",
        "Authorization": f"Bearer {auth_context.get('session_id', '')}",
    }
    csrf_resp = post_json(
        f"{BASE_API_URL}/custom-forms/get-all",
        {"centerCode": CENTER_CODE},
        headers=csrf_headers,
    )
    lines.append("POST /custom-forms/get-all with valid bearer token but cross-site Origin/Referer")
    lines.append(f"Status: {csrf_resp.status_code}")
    lines.append(f"Headers: {json.dumps(csrf_headers)}")
    lines.append(f"Body: {response_preview(csrf_resp)}")
    append_result(area, "Unauthenticated state-changing precheck", lines)


def run_payload_review(area_name, limit=20):
    payloads = load_payloads(area_name)
    if not payloads:
        note_no_payloads(area_name, "No payload files found yet. Add .txt or .payload files to enable this area.")
        return

    lines = [f"Loaded {len(payloads)} payload entries."]
    for payload in payloads[:limit]:
        lines.append(f"Payload sample: {payload}")
    if len(payloads) > limit:
        lines.append(f"... {len(payloads) - limit} more payloads omitted from preview")
    append_result(area_name, "Payload inventory", lines)
    print(f"[{area_name}] Logged payload inventory for {len(payloads)} payloads.")


def run_xss_payload_probes():
    area = "XSS"
    payloads = load_payloads(area)
    if not payloads:
        note_no_payloads(area, "No payload files found yet. Add .txt or .payload files to enable this area.")
        return

    live_form_id = discover_custom_form_id()
    lines = [f"Loaded {len(payloads)} XSS payloads.", "Testing representative payloads against custom-forms/get id field."]
    for payload in payloads[:8]:
        resp = post_json(f"{BASE_API_URL}/custom-forms/get", {"id": payload}, headers=build_headers())
        lines.append(f"Payload: {payload}")
        lines.append(f"Status: {resp.status_code}")
        lines.append(f"Body: {response_preview(resp)}")
    control_resp = post_json(
        f"{BASE_API_URL}/custom-forms/get",
        {"id": live_form_id},
        headers=build_headers(),
    )
    lines.append(f"Control payload: valid id {live_form_id}")
    lines.append(f"Status: {control_resp.status_code}")
    lines.append(f"Body: {response_preview(control_resp)}")
    append_result(area, "XSS payload probe results", lines)
    print(f"[{area}] Logged XSS probe results.")


def run_upload_execution_checks(area_name, endpoint_path):
    payloads = load_payloads(area_name)
    if not payloads:
        note_no_payloads(area_name, "No payload files found yet. Add payload files to enable this area.")
        return

    lines = [f"Loaded {len(payloads)} payload entries.", f"Testing endpoint: {endpoint_path}"]

    for payload_name in payloads[:6]:
        file_path = create_temp_payload_file(area_name, payload_name)
        mime_type = mimetypes.guess_type(payload_name)[0] or "application/octet-stream"
        if endpoint_path == "/spPostUploadMultipleFiles":
            payload = {
                "data": [
                    {
                        "fileName": payload_name,
                        "data": file_to_data_url_base64_payload(file_path),
                    }
                ],
                "tokenid": auth_token(),
            }
            headers = build_headers()
        else:
            payload = {
                "doc": file_to_data_url_base64_payload(file_path),
                "document_id": "0",
                "doc_name": payload_name,
                "doc_type": mime_type,
                "doc_Size": os.path.getsize(file_path),
                "Token_ID": auth_token(),
                "FormName": "Day05_Upload_Probe",
            }
            headers = build_headers()

        resp = post_json(f"{BASE_API_URL}{endpoint_path}", payload, headers=headers)
        lines.append(f"Payload: {payload_name}")
        lines.append(f"MIME: {mime_type}")
        lines.append(f"Status: {resp.status_code}")
        lines.append(f"Body: {response_preview(resp)}")

    append_result(area_name, f"Upload execution probe - {endpoint_path}", lines)
    print(f"[{area_name}] Logged upload execution probe results.")


def run_upload_checks():
    run_upload_execution_checks("File Upload Testing", "/spPostUploadMultipleFiles")
    run_upload_execution_checks("Script Upload Testing", "/spPostUploadMultipleFiles")
    run_upload_execution_checks("Photo Upload Testing", "/spPostDocuments")


def run_other_security_checks():
    area = "Other Security Tests"
    print(f"[{area}] Running misc endpoint checks...")
    lines = []
    resp = post_json(f"{BASE_API_URL}/clear-redis-cache", {}, use_session=False)
    lines.append("POST /clear-redis-cache without authenticated session")
    lines.append(f"Status: {resp.status_code}")
    lines.append(f"Body: {response_preview(resp)}")

    dashboard_resp = get_json(DASHBOARD_URL, use_session=False)
    lines.append(f"GET /adminDashboard without authenticated session => {dashboard_resp.status_code}")
    lines.append(f"Body: {dashboard_resp.text[:200].replace(chr(10), ' ')}")
    append_result(area, "Misc security smoke", lines)


def write_latest_summary():
    summary_path = os.path.join(DAY05_DIR, "day05-latest-summary.txt")
    lines = [
        f"Day05 Latest Summary - {now_iso()}",
        f"Base UI: {BASE_UI_URL}",
        f"Base API: {BASE_API_URL}",
        f"Active custom form id: {CUSTOM_FORM_ID}",
        "",
        "Result files:",
    ]
    areas = [
        "API Security Testing",
        "Unauthorized Data Access",
        "CSRF",
        "XSS",
        "File Upload Testing",
        "Script Upload Testing",
        "Photo Upload Testing",
        "Other Security Tests",
    ]
    for area in areas:
        path = results_path(area)
        size = os.path.getsize(path) if os.path.exists(path) else 0
        lines.append(f"- {area}: {path} ({size} bytes)")

    with open(summary_path, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines) + "\n")
    print(f"[+] Wrote summary file: {summary_path}")


if __name__ == "__main__":
    login()
    run_api_security_checks()
    run_unauthorized_access_checks()
    run_csrf_checks()
    run_xss_payload_probes()
    run_upload_checks()
    run_other_security_checks()
    write_latest_summary()
    print("[+] Day05 checks completed.")

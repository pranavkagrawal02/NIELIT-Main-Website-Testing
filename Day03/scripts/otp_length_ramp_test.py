"""
OTP Rate-Limit Tester - Escalating Length mode  (Day03)

Sends 100 wrong OTPs, increasing the digit count every 10 attempts:

    Attempts  1-10  -> 1-digit OTPs
    Attempts 11-20  -> 2-digit OTPs
    Attempts 21-30  -> 3-digit OTPs
    ...
    Attempts 91-100 -> 10-digit OTPs

Goal: see whether the backend treats wrong-length OTPs differently
(client-side validation, different error, different status code,
different rate-limit behaviour) and whether any length triggers a
lockout / 429 / session kill.

Usage (from Day03/scripts):
    python otp_length_ramp_test.py

It reuses the same helper patterns as otp_rate_limit_test.py and
writes its log to:
    Day03/TestResult/otp-length-ramp-review.txt

Run only against systems you own or are authorized to test.
"""

from __future__ import annotations

import getpass
import random
import re
import sys
from datetime import datetime
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout
except ImportError:
    print("[!] Playwright is not installed. Run:")
    print("    pip install playwright")
    print("    python -m playwright install chromium")
    sys.exit(1)


SCRIPT_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = SCRIPT_DIR.parent / "TestResult"
OUTPUT_FILE = OUTPUT_DIR / "otp-length-ramp-review.txt"

TOTAL_ATTEMPTS = 100
ATTEMPTS_PER_LENGTH = 10        # 10 per length -> lengths 1..10
START_LENGTH = 1

BLOCK_KEYWORDS = [
    "too many", "locked", "blocked", "try again later", "temporarily",
    "exceed", "maximum", "limit reached", "captcha", "suspended",
    "account has been", "wait", "retry after",
]


def prompt(label: str, default: str = "") -> str:
    suffix = f" [{default}]" if default else ""
    value = input(f"{label}{suffix}: ").strip()
    return value or default


def first_visible(page, selectors, timeout_ms=4000):
    for sel in selectors:
        try:
            loc = page.locator(sel).first
            loc.wait_for(state="visible", timeout=timeout_ms)
            return loc
        except PWTimeout:
            continue
        except Exception:
            continue
    return None


def find_otp_input(page):
    candidates = [
        'input#verificationCode',
        'input[name="verificationCode"]',
        'input[name*="otp" i]',
        'input[id*="otp" i]',
        'input[placeholder*="otp" i]',
        'input[aria-label*="otp" i]',
        'input[name*="code" i]',
        'input[placeholder*="code" i]',
        'input[type="tel"]',
        'input[inputmode="numeric"]',
    ]
    return first_visible(page, candidates, timeout_ms=3000)


def find_submit_button(page):
    candidates = [
        'button:has-text("Verify")',
        'button:has-text("Sign In")',
        'button:has-text("Submit")',
        'button:has-text("Confirm")',
        'button:has-text("Continue")',
        'input[type="submit"]',
        'button[type="submit"]',
    ]
    return first_visible(page, candidates, timeout_ms=2000)


def read_visible_messages(page) -> str:
    selectors = [
        '.error', '.error-message', '.alert', '.alert-danger',
        '.toast', '.toast-message', '.invalid-feedback',
        '[role="alert"]', '[class*="error" i]', '[class*="danger" i]',
        '[id*="error" i]', '[id*="msg" i]',
    ]
    texts = []
    for sel in selectors:
        try:
            for el in page.locator(sel).all():
                if el.is_visible():
                    t = (el.inner_text() or "").strip()
                    if t and t not in texts:
                        texts.append(t)
        except Exception:
            continue
    return " | ".join(texts)


def looks_like_block(text: str) -> bool:
    low = text.lower()
    return any(k in low for k in BLOCK_KEYWORDS)


def generate_otp(length: int) -> str:
    return "".join(str(random.randint(0, 9)) for _ in range(length))


def dismiss_vite_overlay(page) -> None:
    """Vite dev overlay can intercept clicks. Remove it if present."""
    try:
        page.evaluate(
            "document.querySelectorAll('vite-error-overlay').forEach(e => e.remove())"
        )
    except Exception:
        pass


def log(lines, line):
    print(line)
    lines.append(line)


def main() -> int:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 70)
    print(" OTP Rate-Limit Tester - ESCALATING LENGTH mode  (Day03)")
    print(" 100 wrong OTPs, +1 digit every 10 attempts (1-digit -> 10-digit)")
    print("=" * 70)

    login_url = prompt("Login URL", "http://172.16.100.114:81/adminLogin")
    username = prompt("Username", "Pranav")
    password = getpass.getpass("Password (hidden): ")
    if not password:
        print("[!] Password is required."); return 2
    stop_on_block = prompt("Stop as soon as a block/error is detected? (y/n)",
                           "n").lower().startswith("y")

    log_lines = []
    started = datetime.now()
    log(log_lines, f"=== OTP length-ramp run @ {started.isoformat(timespec='seconds')} ===")
    log(log_lines, f"URL           : {login_url}")
    log(log_lines, f"Username      : {username}")
    log(log_lines, f"Total attempts: {TOTAL_ATTEMPTS} "
                   f"({ATTEMPTS_PER_LENGTH} per length, "
                   f"lengths {START_LENGTH}..{START_LENGTH + TOTAL_ATTEMPTS // ATTEMPTS_PER_LENGTH - 1})")
    log(log_lines, f"Stop on block : {stop_on_block}")
    log(log_lines, "-" * 70)

    # Per-length summary counters
    summary: dict[int, dict] = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context(ignore_https_errors=True,
                                      viewport={"width": 1440, "height": 900})
        page = context.new_page()

        last_responses = []
        page.on("response", lambda r: last_responses.append((r.url, r.status)))

        # ---- Phase 1: login ----
        log(log_lines, f"[1] Navigating to {login_url}")
        page.goto(login_url, wait_until="domcontentloaded", timeout=60000)

        user_loc = first_visible(page, [
            'input[name*="user" i]', 'input[id*="user" i]',
            'input[placeholder*="user" i]', 'input[type="text"]',
        ], timeout_ms=15000)
        pass_loc = first_visible(page, [
            'input[type="password"]',
        ], timeout_ms=15000)
        if not user_loc or not pass_loc:
            log(log_lines, "[!] Could not locate username/password fields.")
            browser.close(); return 3

        user_loc.fill(username)
        pass_loc.fill(password)

        login_btn = first_visible(page, [
            'button:has-text("Login")', 'button:has-text("Sign in")',
            'button:has-text("Submit")', 'input[type="submit"]',
            'button[type="submit"]',
        ], timeout_ms=3000)
        if login_btn:
            try: login_btn.click(timeout=8000)
            except Exception: pass_loc.press("Enter")
        else:
            pass_loc.press("Enter")

        log(log_lines, "[1] Credentials submitted.")

        # ---- Phase 2: OTP ramp ----
        print()
        print(">>> If the OTP screen is showing, press ENTER to start.")
        input()

        otp_input = find_otp_input(page)
        if not otp_input:
            log(log_lines, "[!] OTP input not found. Aborting.")
            browser.close(); return 4

        start_url = page.url
        log(log_lines, f"[2] OTP page URL: {start_url}")
        log(log_lines, "-" * 70)

        blocked_at = None

        for i in range(1, TOTAL_ATTEMPTS + 1):
            length = START_LENGTH + (i - 1) // ATTEMPTS_PER_LENGTH
            otp = generate_otp(length)
            last_responses.clear()
            dismiss_vite_overlay(page)

            # Type the OTP. Some inputs have a maxlength that will clip
            # longer values; that is intentional - we want to see what
            # the server does with whatever actually reaches it.
            try:
                otp_input = find_otp_input(page) or otp_input
                otp_input.click()
                otp_input.fill("")
                otp_input.type(otp, delay=20)
            except Exception as e:
                log(log_lines, f"[{i:03d}] (len={length}) type error: {e}")
                continue

            # What actually ended up in the field (accounts for maxlength)
            try:
                actual = otp_input.input_value()
            except Exception:
                actual = otp

            submit = find_submit_button(page)
            submit_status = "n/a"
            try:
                if submit:
                    with page.expect_response(
                        lambda r: r.request.method == "POST",
                        timeout=6000,
                    ) as resp_info:
                        submit.click(timeout=5000)
                    submit_status = resp_info.value.status
                else:
                    otp_input.press("Enter")
            except PWTimeout:
                if last_responses:
                    submit_status = last_responses[-1][1]
            except Exception as e:
                log(log_lines, f"[{i:03d}] submit error: {e}")

            page.wait_for_timeout(400)
            dismiss_vite_overlay(page)

            msg = read_visible_messages(page)
            current_url = page.url
            url_changed = current_url != start_url
            try:
                disabled = otp_input.is_disabled()
            except Exception:
                disabled = False

            short_msg = re.sub(r"\s+", " ", msg)[:200]
            log(log_lines,
                f"[{i:03d}] len={length:>2} sent={otp:<10} "
                f"typed={actual:<10} status={submit_status} "
                f"url_changed={url_changed} disabled={disabled} "
                f"msg=\"{short_msg}\"")

            # Update per-length summary
            bucket = summary.setdefault(length, {
                "count": 0, "statuses": {}, "messages": {}
            })
            bucket["count"] += 1
            bucket["statuses"][submit_status] = \
                bucket["statuses"].get(submit_status, 0) + 1
            key_msg = short_msg[:80] or "(empty)"
            bucket["messages"][key_msg] = \
                bucket["messages"].get(key_msg, 0) + 1

            block_detected = (
                looks_like_block(msg)
                or (isinstance(submit_status, int)
                    and submit_status in (401, 403, 423, 429))
                or disabled
                or (url_changed and "login" in current_url.lower()
                    and "admin" not in current_url.lower())
            )
            if block_detected and blocked_at is None:
                blocked_at = i
                log(log_lines, f"    >> BLOCK / LIMIT SIGNAL on attempt #{i}")
                if stop_on_block:
                    break

        # ---- Summary ----
        log(log_lines, "-" * 70)
        log(log_lines, "PER-LENGTH SUMMARY")
        log(log_lines, "-" * 70)
        for length in sorted(summary):
            b = summary[length]
            statuses = ", ".join(f"{k}:{v}" for k, v in sorted(
                b["statuses"].items(), key=lambda kv: str(kv[0])))
            log(log_lines, f"len={length:>2}  attempts={b['count']:>3}  statuses={{{statuses}}}")
            for m, c in sorted(b["messages"].items(), key=lambda kv: -kv[1]):
                log(log_lines, f"           msg x{c}: {m}")

        log(log_lines, "-" * 70)
        if blocked_at is None:
            log(log_lines, f"[!] No block detected across {TOTAL_ATTEMPTS} attempts (lengths 1..10).")
            log(log_lines, "    --> OTP endpoint has NO length-independent rate limit / lockout.")
        else:
            log(log_lines, f"[+] First block/limit signal at attempt #{blocked_at}.")

        log(log_lines, f"=== Finished @ {datetime.now().isoformat(timespec='seconds')} ===")

        print("\nLeaving the browser open for manual inspection.")
        input("Press ENTER to close the browser and save the report... ")
        browser.close()

    with OUTPUT_FILE.open("a", encoding="utf-8") as f:
        f.write("\n".join(log_lines) + "\n\n")
    print(f"\nReport appended to: {OUTPUT_FILE}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nInterrupted.")
        sys.exit(130)

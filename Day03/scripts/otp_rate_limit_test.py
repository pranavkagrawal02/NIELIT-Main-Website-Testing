"""
OTP Rate-Limit / Lockout Tester (Day02 security review)

Purpose
-------
Authorized security test for the NIELIT admin login flow (3 phases:
username+password -> OTP -> dashboard). The script probes how many
*wrong* OTP submissions the app accepts before it reacts (error
message, lock-out, forced re-login, CAPTCHA, network 4xx/5xx, etc.).

Usage (Windows CMD / PowerShell)
--------------------------------
    python otp_rate_limit_test.py

It will interactively ask:
  * Login URL (default: http://172.16.100.114:81/adminLogin)
  * Username
  * Password (hidden input)
  * OTP length (e.g. 4, 5, 6)
  * Max number of wrong-OTP attempts to try (e.g. 5, 10, 20)

Then it:
  1. Opens the page in Chrome (visible, not headless).
  2. Fills username + password and submits.
  3. Waits for you to confirm the OTP page is showing (so it can
     detect the correct OTP input field even if the marku   p varies).
  4. Generates N random numeric OTPs of the requested length and
     submits each one, capturing:
        - HTTP status of the submit response
        - Any visible error / toast / alert text
        - Whether the URL changed (e.g. redirected away / logged out)
        - Whether the OTP input became disabled
  5. Stops early if a clear "blocked / locked / too many attempts"
     signal is detected, otherwise continues until the max count.
  6. Writes a full log to:
        Day03/TestResult/otp-rate-limit-review.txt

Requirements
------------
    pip install playwright
    python -m playwright install chromium

Notes
-----
- Random OTPs only; no dictionary, no targeted guessing. This is a
  *rate-limit* test, not a credential attack.
- Run only against systems you own or are authorized to test.
"""

from __future__ import annotations

import getpass
import os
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
OUTPUT_FILE = OUTPUT_DIR / "otp-rate-limit-review.txt"

BLOCK_KEYWORDS = [
    "too many", "locked", "blocked", "try again later", "temporarily",
    "exceed", "maximum", "limit reached", "captcha", "suspended",
    "account has been", "wait", "retry after",
]


def prompt(label: str, default: str = "") -> str:
    suffix = f" [{default}]" if default else ""
    value = input(f"{label}{suffix}: ").strip()
    return value or default


def prompt_int(label: str, default: int) -> int:
    while True:
        raw = input(f"{label} [{default}]: ").strip()
        if not raw:
            return default
        try:
            v = int(raw)
            if v > 0:
                return v
        except ValueError:
            pass
        print("  Please enter a positive integer.")


def generate_otp(length: int) -> str:
    return "".join(str(random.randint(0, 9)) for _ in range(length))


def first_visible(page, selectors: list[str], timeout_ms: int = 4000):
    """Return the first selector locator that is visible, or None."""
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
    # Try specific hints first, then generic numeric/short inputs.
    candidates = [
        'input[name*="otp" i]',
        'input[id*="otp" i]',
        'input[placeholder*="otp" i]',
        'input[aria-label*="otp" i]',
        'input[name*="code" i]',
        'input[placeholder*="code" i]',
        'input[type="tel"]',
        'input[inputmode="numeric"]',
        'input[maxlength="4"]',
        'input[maxlength="5"]',
        'input[maxlength="6"]',
    ]
    return first_visible(page, candidates, timeout_ms=3000)


def find_submit_button(page):
    candidates = [
        'button:has-text("Verify")',
        'button:has-text("Submit")',
        'button:has-text("Confirm")',
        'button:has-text("Continue")',
        'input[type="submit"]',
        'button[type="submit"]',
    ]
    return first_visible(page, candidates, timeout_ms=2000)


def read_visible_messages(page) -> str:
    """Grab anything that looks like an error/alert/toast on the page."""
    selectors = [
        '.error', '.error-message', '.alert', '.alert-danger',
        '.toast', '.toast-message', '.invalid-feedback',
        '[role="alert"]', '[class*="error" i]', '[class*="danger" i]',
        '[id*="error" i]', '[id*="msg" i]',
    ]
    texts: list[str] = []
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


def log(lines: list[str], line: str) -> None:
    print(line)
    lines.append(line)


def main() -> int:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 70)
    print(" OTP Rate-Limit / Lockout Tester")
    print(" (authorized security test - Day03)")
    print("=" * 70)

    login_url = prompt("Login URL", "http://172.16.100.114:81/adminLogin")
    username = prompt("Username")
    if not username:
        print("[!] Username is required."); return 2
    password = getpass.getpass("Password (hidden): ")
    if not password:
        print("[!] Password is required."); return 2

    otp_length = prompt_int("OTP length (digits)", 6)
    max_attempts = prompt_int("How many wrong OTPs to try", 5)
    stop_on_block = prompt("Stop as soon as a block/error is detected? (y/n)", "y").lower().startswith("y")

    log_lines: list[str] = []
    started = datetime.now()
    log(log_lines, f"=== OTP rate-limit run @ {started.isoformat(timespec='seconds')} ===")
    log(log_lines, f"URL           : {login_url}")
    log(log_lines, f"Username      : {username}")
    log(log_lines, f"OTP length    : {otp_length}")
    log(log_lines, f"Max attempts  : {max_attempts}")
    log(log_lines, f"Stop on block : {stop_on_block}")
    log(log_lines, "-" * 70)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context(ignore_https_errors=True,
                                      viewport={"width": 1440, "height": 900})
        page = context.new_page()

        # Capture all response statuses for the OTP submit analysis.
        last_responses: list[tuple[str, int]] = []
        page.on("response", lambda r: last_responses.append((r.url, r.status)))

        # ---- Phase 1: login ----
        log(log_lines, f"[1] Navigating to {login_url}")
        page.goto(login_url, wait_until="domcontentloaded", timeout=60000)

        user_loc = first_visible(page, [
            'input[name*="user" i]', 'input[id*="user" i]',
            'input[placeholder*="user" i]', 'input[type="text"]',
        ], timeout_ms=15000)
        pass_loc = first_visible(page, [
            'input[type="password"]', 'input[name*="pass" i]',
            'input[id*="pass" i]',
        ], timeout_ms=15000)

        if not user_loc or not pass_loc:
            log(log_lines, "[!] Could not locate username/password fields.")
            OUTPUT_FILE.write_text("\n".join(log_lines) + "\n", encoding="utf-8")
            browser.close()
            return 3

        user_loc.fill(username)
        pass_loc.fill(password)

        login_btn = first_visible(page, [
            'button:has-text("Login")', 'button:has-text("Sign in")',
            'button:has-text("Submit")', 'input[type="submit"]',
            'button[type="submit"]',
        ], timeout_ms=3000)
        if login_btn:
            try:
                login_btn.click(timeout=8000)
            except Exception:
                pass_loc.press("Enter")
        else:
            pass_loc.press("Enter")

        log(log_lines, "[1] Credentials submitted.")

        # ---- Phase 2: OTP ----
        print()
        print(">>> If an OTP screen is showing, press ENTER to start the test.")
        print(">>> (This lets the script find the correct OTP field.)")
        input()

        otp_input = find_otp_input(page)
        if not otp_input:
            log(log_lines, "[!] OTP input not found. Aborting.")
            OUTPUT_FILE.write_text("\n".join(log_lines) + "\n", encoding="utf-8")
            browser.close()
            return 4

        start_url = page.url
        log(log_lines, f"[2] OTP page URL: {start_url}")
        log(log_lines, f"[2] Submitting {max_attempts} random {otp_length}-digit OTPs...")
        log(log_lines, "-" * 70)

        blocked_at: int | None = None

        for i in range(1, max_attempts + 1):
            otp = generate_otp(otp_length)
            last_responses.clear()

            try:
                otp_input = find_otp_input(page) or otp_input
                otp_input.click()
                otp_input.fill("")
                otp_input.type(otp, delay=30)
            except Exception as e:
                log(log_lines, f"[{i:03d}] Could not type OTP: {e}")
                break

            submit = find_submit_button(page)
            submit_status: int | str = "n/a"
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
                # No POST captured; fall back to last response.
                if last_responses:
                    submit_status = last_responses[-1][1]
            except Exception as e:
                log(log_lines, f"[{i:03d}] submit error: {e}")

            page.wait_for_timeout(600)  # let UI render response

            msg = read_visible_messages(page)
            current_url = page.url
            url_changed = current_url != start_url
            try:
                disabled = otp_input.is_disabled()
            except Exception:
                disabled = False

            short_msg = re.sub(r"\s+", " ", msg)[:200]
            log(log_lines,
                f"[{i:03d}] otp={otp} status={submit_status} "
                f"url_changed={url_changed} disabled={disabled} msg=\"{short_msg}\"")

            block_detected = (
                looks_like_block(msg)
                or (isinstance(submit_status, int) and submit_status in (401, 403, 423, 429))
                or disabled
                or (url_changed and "login" in current_url.lower())
            )

            if block_detected and blocked_at is None:
                blocked_at = i
                log(log_lines, f"    >> BLOCK / LIMIT SIGNAL detected on attempt #{i}")
                if stop_on_block:
                    break

        log(log_lines, "-" * 70)
        if blocked_at is None:
            log(log_lines, f"[!] No block detected after {max_attempts} wrong OTPs.")
            log(log_lines, "    --> OTP step appears to have NO rate limit / lockout.")
        else:
            log(log_lines, f"[+] First block/limit signal at attempt #{blocked_at}.")

        log(log_lines, f"=== Finished @ {datetime.now().isoformat(timespec='seconds')} ===")

        print("\nLeaving the browser open for manual inspection.")
        input("Press ENTER to close the browser and save the report... ")
        browser.close()

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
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

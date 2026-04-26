"""
Browser login smoke step for Day05.

This opens the real admin login page, fills known credentials, and lets you
finish OTP manually in the browser.
"""
import os

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
from playwright.sync_api import sync_playwright

LOGIN_URL = os.environ.get("DAY05_LOGIN_URL", "http://45.118.49.243/adminLogin")
USERNAME = os.environ.get("DAY05_USERNAME", "Pranav")
PASSWORD = os.environ.get("DAY05_PASSWORD", "nielit@123456")
DASHBOARD_URL = os.environ.get("DAY05_DASHBOARD_URL", "http://45.118.49.243/adminDashboard")


def fill_first_visible(page, selector_list, value):
    for selector in selector_list:
        locator = page.locator(selector).first
        if locator.count() > 0:
            try:
                locator.wait_for(state="visible", timeout=5000)
                locator.fill(value)
                return True
            except PlaywrightTimeoutError:
                continue
    return False


def click_login(page):
    candidates = [
        'button[type="submit"]',
        'input[type="submit"]',
        'button:has-text("Login")',
        'button:has-text("Sign in")',
    ]
    for selector in candidates:
        locator = page.locator(selector).first
        if locator.count() > 0:
            try:
                locator.click(timeout=3000)
                return
            except PlaywrightTimeoutError:
                continue


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(LOGIN_URL, wait_until="domcontentloaded")

        filled_user = fill_first_visible(
            page,
            [
                'input[name="username"]',
                'input[name*="user" i]',
                'input[id*="user" i]',
                'input[placeholder*="user" i]',
                'input[type="text"]',
            ],
            USERNAME,
        )
        filled_pass = fill_first_visible(
            page,
            [
                'input[name="password"]',
                'input[name*="pass" i]',
                'input[id*="pass" i]',
                'input[placeholder*="pass" i]',
                'input[type="password"]',
            ],
            PASSWORD,
        )

        if not filled_user or not filled_pass:
            raise RuntimeError("Could not find visible username/password inputs on the login page.")

        click_login(page)
        print("[+] Username and password filled on the Day05 target login page.")
        print("[!] Complete OTP manually in the browser.")
        print(f"[i] Expected dashboard after login: {DASHBOARD_URL}")
        input("Press Enter here after you have logged in...")
        browser.close()


if __name__ == "__main__":
    main()

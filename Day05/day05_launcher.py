"""
Day05 Unified Test Launcher

Default behavior runs the API-based authenticated checks directly.
Set DAY05_BROWSER_LOGIN=true if you also want a browser login smoke step first.
"""
import os
import subprocess
import sys


def run_step(label, command):
    print(f"[+] {label}...")
    completed = subprocess.run(command)
    if completed.returncode != 0:
        print(f"[-] Step failed with exit code {completed.returncode}: {' '.join(command)}")
        sys.exit(completed.returncode)

def main():
    if os.environ.get("DAY05_BROWSER_LOGIN", "false").lower() == "true":
        run_step("Launching browser login smoke step (Playwright)", [sys.executable, "playwright_login.py"])
    else:
        print("[+] Skipping browser login smoke step. Set DAY05_BROWSER_LOGIN=true to enable it.")

    run_step("Starting Day05 API security test runner", [sys.executable, "master_test_runner.py"])
    print("[+] All done.")


if __name__ == "__main__":
    main()

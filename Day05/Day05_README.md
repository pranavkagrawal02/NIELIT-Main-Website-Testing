# Day05 README


# Day05 Security Testing Automation

## Project Intent
This project is designed to automate and organize security testing for the form builder and related modules. The goal is to:
- Test for vulnerabilities such as file upload issues, XSS, CSRF, API security, unauthorized data access, and more.
- Use a modular folder structure for each test area, making it easy to add, update, and run tests.
- Automate login (including OTP) and test execution, with all results logged for later review.

## How to Run
1. Place your test scripts (.py, .js) or payload files (e.g., payloads.txt) in the relevant test area folders (e.g., File Upload Testing, XSS, etc.).
2. Open a terminal in the Day05 folder.
3. Run the unified launcher:
	```
	python day05_launcher.py
	```
4. By default, the launcher runs the public NIELIT admin API flow at `http://45.118.49.243/api` and prompts you for OTP in the terminal.
5. If you also want the browser login smoke step first, run with `DAY05_BROWSER_LOGIN=true`.
6. The main test runner executes authenticated API checks plus payload-driven folder checks.
7. Check `results.txt` in each folder for test outputs.

## Why This Structure?
- Easy to add new tests or payloads for any security area.
- All test results are automatically logged and organized.
- The workflow is repeatable and can be continued or extended at any time.

## Continuing Work
- Add new scripts or payloads to any folder and rerun the launcher.
- Update the main test runner or Playwright script as needed for new login flows or APIs.

## Summary of Automation
- Modular folders for each security test area
- Automated login (username, password, OTP)
- Unified launcher script for full workflow
- Results logged per test area

## Automated Testing Workflow
1. Run `python day05_launcher.py` to start the full workflow.
2. Enter OTP in the terminal when prompted for the API login flow.
3. The runner executes real checks against the configured admin API target.
4. Optional: set `DAY05_BROWSER_LOGIN=true` if you want the separate browser login smoke step before API checks.

## How Results Are Stored
- Each test area folder (e.g., File Upload Testing, XSS, etc.) will have a `results.txt` file generated after tests run.
- The output, status, and errors from each test script are appended to this file.
- If no test scripts or payloads are present, no results.txt will be created.

## Adding Tests
- Place your `.py` or `.js` scripts, or payload files (e.g., `payloads.txt`), in the relevant test area folder.
- Rerun the launcher to execute and log results.
- `XSS/payloads.txt`, `File Upload Testing/payloads.txt`, `Script Upload Testing/payloads.txt`, and `Photo Upload Testing/payloads.txt` now contain starter payload sets you can extend.
- The Day05 runner now sends bearer auth for `custom-forms` endpoints when a valid session token is available.
- CSRF and unauthorized checks now compare browser-like unauthenticated requests, invalid bearer tokens, and cross-site origin headers.
- The Day05 runner now auto-discovers a live `custom-form` id from `/custom-forms/get-all` instead of relying on a stale hardcoded id.
- Upload checks now perform real multipart probe requests against live upload endpoints instead of only logging payload inventories.
- Payload loading ignores `results.txt` and only reads `payloads.txt` or `.payload` files.

## Environment Variables
- `DAY05_BASE_UI_URL` default: `http://45.118.49.243`
- `DAY05_BASE_API_URL` default: `http://45.118.49.243/api`
- `DAY05_LOGIN_URL` default: `http://45.118.49.243/adminLogin`
- `DAY05_DASHBOARD_URL` default: `http://45.118.49.243/adminDashboard`
- `DAY05_USERNAME` default: `Pranav`
- `DAY05_PASSWORD` default: `nielit@123456`
- `DAY05_CENTER_CODE` default: `HQ`
- `DAY05_ROLE` default: `88945`
- `DAY05_CUSTOM_FORM_ID` default: `16`
- `DAY05_BROWSER_LOGIN` default: `false`

## Example Test Folders
- File Upload Testing
- Script Upload Testing
- Photo Upload Testing
- API Security Testing
- Unauthorized Data Access
- CSRF
- XSS
- Other Security Tests

## Contents
- form-builder-security-checklist.md: Main checklist for security testing
- Day05_History.txt: Log of activities and findings for Day 05

## Instructions
- Use the checklist to guide your testing
- Log all test activities, results, and observations in Day05_History.txt
- Store scripts and evidence in appropriate subfolders as needed

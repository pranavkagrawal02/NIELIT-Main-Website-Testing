# NIELIT Admin Dashboard Automation

This repository contains Playwright scripts for three checks:

1. Blog Management eye/public-view URL check
2. Blog Management edit/pen URL check
3. Blog Archive image-view check
4. Course Category to Course tree export

You can run each script separately or run all with one command.

## Install (PowerShell)

```powershell
npm.cmd install
npx.cmd playwright install chromium
```

If `npm` is blocked by PowerShell execution policy, use `npm.cmd` and `npx.cmd`.

## Run Commands

Run all suites:

```powershell
npm.cmd run test:all
```

Run individually:

```powershell
npm.cmd run test:eye
npm.cmd run test:edit
npm.cmd run test:archive
```

Run the Course Category tree export:

```powershell
python .\scripts\course_category_tree.py
```

Default output folder:

```text
D:\PranavData\NIELIT Courses\
```

Custom output path:

```powershell
python .\scripts\course_category_tree.py --output ".\Report to Share\course-tree.txt"
```

Run selected suites from combined runner:

```powershell
node scripts/blog-all-tests.js --suite=eye,edit
node scripts/blog-all-tests.js --suite=archive
```

## Output Structure

When using `test:all`, the script creates this folder structure:

```text
images/
  eye/
    blog-management-results.txt
    (eye test screenshots)
  edit/
    blog-management-edit-results.txt
    (edit test screenshots)
  archive/
    blog-archive-image-results.txt
    (archive test screenshots)
```

Each suite appends results to its own `.txt` file.

## Environment Variables

- `LOGIN_URL` default: `http://45.118.49.243/adminLogin`
- `DASHBOARD_URL` default: `http://45.118.49.243/adminDashboard`
- `LOGIN_USERNAME` default: `Pranav`
- `LOGIN_PASSWORD` default: `nielit@123456`
- `HEADLESS` default: `false`
- `RESUME_LAST_RUN` default: `true` (used by eye and archive resume logic)
- `EDIT_EXPECT_KEYWORD` default: `admin` (used by edit suite)

Example:

```powershell
$env:LOGIN_URL='http://45.118.49.243/adminLogin'
$env:DASHBOARD_URL='http://45.118.49.243/adminDashboard'
$env:LOGIN_USERNAME='Pranav'
$env:LOGIN_PASSWORD='nielit@123456'
$env:HEADLESS='false'
npm.cmd run test:all
```

## Runtime Flow

1. Browser opens.
2. Script fills username/password.
3. You complete OTP manually.
4. Press `ENTER` in terminal when dashboard is ready.
5. Suite runs checks and logs `PASS`, `FLAGGED`, or `SKIPPED`.
6. Screenshots are saved only when needed by the suite logic.

## Notes

- Combined run executes suites in sequence: eye, edit, archive.
- If one suite fails, combined run stops at that suite.
- Individual script runs still work and keep their default output folders when not launched by `test:all`.
- The Course Category export opens a browser, fills login credentials, waits for manual OTP, then reads the `Course Category` and `Course` dropdowns from the Course tab.
- The Python export creates both a `.txt` report and a matching `.json` file beside it.

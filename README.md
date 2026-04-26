# NIELIT Main Website Testing

This workspace has been updated to match the newer `NIELIT-Main-Website-Testing` project structure.

## Project Layout

- `Day01/` blog management, archive, and course-category automation
- `Day02/` authenticated security review scripts
- `Day03/` OTP security test scripts and reports
- `Day04/` API discovery plus basic, medium, and advance Playwright suites
- `Day05/` security checklists, Python runners, and focused test notes
- `scripts/` original Day01 root runners kept for backward compatibility with `npm` scripts

## Install

```powershell
npm.cmd install
npx.cmd playwright install chromium
```

If PowerShell blocks `npm`, use `npm.cmd` and `npx.cmd`.

## Common Commands

Day01 root runners:

```powershell
npm.cmd run test:all
npm.cmd run test:eye
npm.cmd run test:edit
npm.cmd run test:archive
```

Day02 security review:

```powershell
npm.cmd run day02:run -- --runs=3
```

Individual Day02 modules:

```powershell
npm.cmd run day02:auth
npm.cmd run day02:reqres
npm.cmd run day02:csrf
npm.cmd run day02:xss
npm.cmd run day02:config
```

## Notes

- The root `scripts/` folder still works and matches `Day01/scripts/`.
- Most browser-based flows require manual OTP completion after credential entry.
- Day-specific documentation is stored inside each `Day01` to `Day05` folder.

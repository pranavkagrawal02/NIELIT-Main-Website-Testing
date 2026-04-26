# Day02 Security Review Scripts

These scripts perform authenticated, passive security review checks after login.

## Available scripts
- auth-session-review.js
- request-response-review.js
- csrf-review.js
- xss-review.js
- security-config-review.js
- run-day02-security.js

## Usage
From the workspace root, run:

node Day02/scripts/run-day02-security.js --runs=3

Optional suite selection:

node Day02/scripts/run-day02-security.js --runs=2 --suite=auth,request,csrf

## Notes
- Username and password can be provided through environment variables.
- OTP is entered manually in the browser.
- Results are appended under Day02/TestResult.

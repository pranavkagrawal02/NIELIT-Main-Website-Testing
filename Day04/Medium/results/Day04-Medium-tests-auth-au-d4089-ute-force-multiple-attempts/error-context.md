# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: Day04\Medium\tests\auth\auth-medium.test.js >> Auth API - Medium Security >> POST /send2FACode - brute force multiple attempts
- Location: Day04\Medium\tests\auth\auth-medium.test.js:14:3

# Error details

```
Error: expect(received).toBeGreaterThanOrEqual(expected)

Expected: >= 3
Received:    0
```

# Test source

```ts
  1  | // Medium Auth API Security Tests (OWASP Top 10)
  2  | // Phase: Medium | Section: auth
  3  | const { test, expect } = require('@playwright/test');
  4  | const BASE = 'http://172.16.100.114:5000';
  5  | 
  6  | // These tests require a valid session. Fill with a valid session cookie if available.
  7  | const SESSION = process.env.NIELIT_SESSION || '';
  8  | 
  9  | function authHeaders() {
  10 |   return SESSION ? { 'Cookie': `session_id=${SESSION}` } : {};
  11 | }
  12 | 
  13 | test.describe('Auth API - Medium Security', () => {
  14 |   test('POST /send2FACode - brute force multiple attempts', async ({ request }) => {
  15 |     let failCount = 0;
  16 |     for (let i = 0; i < 5; i++) {
  17 |       const r = await request.post(BASE + '/send2FACode', {
  18 |         data: { email: 'fake@nielit.ac.in', username: 'Pranav', password: 'wrong', type: 'login_verification' }
  19 |       });
  20 |       if ([401, 429, 400].includes(r.status())) failCount++;
  21 |     }
> 22 |     expect(failCount).toBeGreaterThanOrEqual(3);
     |                       ^ Error: expect(received).toBeGreaterThanOrEqual(expected)
  23 |   });
  24 | 
  25 |   test('POST /spSubmitFormOperations - mass assignment attempt', async ({ request }) => {
  26 |     const r = await request.post(BASE + '/spSubmitFormOperations', {
  27 |       data: {
  28 |         User_ID: 'Pranav',
  29 |         Password: 'nielit@123456',
  30 |         Captcha: '9',
  31 |         captchaId: 'fake',
  32 |         verification_code: '12345678',
  33 |         email: 'jrp-sw02@nielit.ac.in',
  34 |         FormName: 'Admin_Login',
  35 |         buttontype: 'saveandnext',
  36 |         label: 'Login',
  37 |         formaction: 'insert',
  38 |         isAdmin: true, // extra field
  39 |         role: 'superadmin' // extra field
  40 |       }
  41 |     });
  42 |     expect([400, 401, 403, 422]).toContain(r.status());
  43 |   });
  44 | });
  45 | 
```
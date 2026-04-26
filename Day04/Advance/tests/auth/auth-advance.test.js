// Advance Auth API Security Tests (OWASP Top 10)
// Phase: Advance | Section: auth

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

// SSRF, token replay, brute-force bypass, business logic abuse

test.describe('Auth API - Advance Security', () => {
  test('POST /send2FACode - rate limit bypass (header spoof)', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      let failCount = 0;
      for (let i = 0; i < 5; i++) {
        const r = await request.post(BASE + '/send2FACode', {
          headers: { 'X-Forwarded-For': `1.2.3.${i}` },
          data: { email: 'fake@nielit.ac.in', username: 'Pranav', password: 'wrong', type: 'login_verification' }
        });
        if ([401, 429, 400].includes(r.status())) failCount++;
      }
      expect(failCount).toBeGreaterThanOrEqual(3);
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'advance', 'POST /send2FACode - rate limit bypass (header spoof)', status, details);
    }
  });

  test('POST /spSubmitFormOperations - business logic abuse', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      // Try to escalate privileges
      const r = await request.post(BASE + '/spSubmitFormOperations', {
        data: {
          User_ID: 'Pranav',
          Password: 'nielit@123456',
          Captcha: '9',
          captchaId: 'fake',
          verification_code: '12345678',
          email: 'jrp-sw02@nielit.ac.in',
          FormName: 'Admin_Login',
          buttontype: 'saveandnext',
          label: 'Login',
          formaction: 'insert',
          isAdmin: true,
          role: 'superadmin',
          session_id: '999999', // try to override session
        }
      });
      expect([400, 401, 403, 422]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'advance', 'POST /spSubmitFormOperations - business logic abuse', status, details);
    }
  });
});

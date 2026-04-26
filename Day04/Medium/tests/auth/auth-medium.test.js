// Medium Auth API Security Tests (OWASP Top 10)
// Phase: Medium | Section: auth

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

// These tests require a valid session. Fill with a valid session cookie if available.
const SESSION = process.env.NIELIT_SESSION || '';

function authHeaders() {
  return SESSION ? { 'Cookie': `session_id=${SESSION}` } : {};
}

test.describe('Auth API - Medium Security', () => {
  test('POST /send2FACode - brute force multiple attempts', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      let failCount = 0;
      for (let i = 0; i < 5; i++) {
        const r = await request.post(BASE + '/send2FACode', {
          data: { email: 'fake@nielit.ac.in', username: 'Pranav', password: 'wrong', type: 'login_verification' }
        });
        if ([401, 429, 400].includes(r.status())) failCount++;
      }
      expect(failCount).toBeGreaterThanOrEqual(3);
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'medium', 'POST /send2FACode - brute force multiple attempts', status, details);
    }
  });

  test('POST /spSubmitFormOperations - mass assignment attempt', async ({ request }) => {
    let status = 'pass', details = '';
    try {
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
          isAdmin: true, // extra field
          role: 'superadmin' // extra field
        }
      });
      expect([400, 401, 403, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'medium', 'POST /spSubmitFormOperations - mass assignment attempt', status, details);
    }
  });
});

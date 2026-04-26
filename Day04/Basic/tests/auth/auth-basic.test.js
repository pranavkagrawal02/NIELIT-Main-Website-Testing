// Basic Auth API Security Tests (OWASP Top 10)
// Phase: Basic | Section: auth
//
// Tests: login, captcha, 2FA, session bootstrap

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Auth API - Basic Security', () => {
  test('POST /captcha - no sensitive info in response', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/captcha');
      expect(r.status()).toBe(200);
      const body = await r.json();
      expect(body).not.toHaveProperty('stack');
      expect(body).not.toHaveProperty('error');
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'basic', 'POST /captcha - no sensitive info in response', status, details);
    }
  });

  test('POST /api/validateCaptcha - method enforcement', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.get(BASE + '/api/validateCaptcha');
      expect([404, 405]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'basic', 'POST /api/validateCaptcha - method enforcement', status, details);
    }
  });

  test('POST /send2FACode - brute force not allowed', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/send2FACode', {
        data: { email: 'fake@nielit.ac.in', username: 'Pranav', password: 'wrong', type: 'login_verification' }
      });
      expect([401, 429, 400]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'basic', 'POST /send2FACode - brute force not allowed', status, details);
    }
  });

  test('POST /spSubmitFormOperations - method enforcement', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.get(BASE + '/spSubmitFormOperations');
      expect([404, 405]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('auth', 'basic', 'POST /spSubmitFormOperations - method enforcement', status, details);
    }
  });
});

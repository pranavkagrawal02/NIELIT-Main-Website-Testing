// Advance Header API Security Tests (OWASP Top 10)
// Phase: Advance | Section: header

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Header API - Advance Security', () => {
  test('POST /updateHeader - XSS payload', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/updateHeader', { data: { header_text: '<img src=x onerror=alert(1)>' } });
      expect([400, 401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('header', 'advance', 'POST /updateHeader - XSS payload', status, details);
    }
  });
});

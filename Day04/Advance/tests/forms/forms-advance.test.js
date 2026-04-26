// Advance Forms API Security Tests (OWASP Top 10)
// Phase: Advance | Section: forms

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Forms API - Advance Security', () => {
  test('POST /custom-forms/get-data - IDOR (access other form data)', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/custom-forms/get-data', { data: { form_id: 999999, page: 1, limit: 1 } });
      expect([401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('forms', 'advance', 'POST /custom-forms/get-data - IDOR (access other form data)', status, details);
    }
  });

  test('POST /custom-forms/get - SQLi in id', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/custom-forms/get', { data: { id: "1 OR 1=1" } });
      expect([400, 401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('forms', 'advance', 'POST /custom-forms/get - SQLi in id', status, details);
    }
  });
});

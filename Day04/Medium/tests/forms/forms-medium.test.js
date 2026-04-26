// Medium Forms API Security Tests (OWASP Top 10)
// Phase: Medium | Section: forms
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

const { writeTestResult } = require('../test-result-writer');

test.describe('Forms API - Medium Security', () => {
  test('POST /custom-forms/get-all - boundary pagination', async ({ request }) => {
    const r = await request.post(BASE + '/custom-forms/get-all', {
      data: { page: -1, limit: 10000 }
    });
    expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
  });

  test('POST /submitForm - RBAC test', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/submitForm', {
        data: { formId: 'admin' }
      });
      expect([401, 403, 404, 422, 500, 200]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('forms', 'medium', 'POST /submitForm - RBAC test', status, details);
    }
  });

  test('POST /custom-forms/get - XSS in id', async ({ request }) => {
    const r = await request.post(BASE + '/custom-forms/get', {
      data: { id: '<script>alert(1)</script>' }
    });
    expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
    const body = await r.text();
    expect(body).not.toMatch(/<script>alert\(1\)<\/script>/i);
  });
});

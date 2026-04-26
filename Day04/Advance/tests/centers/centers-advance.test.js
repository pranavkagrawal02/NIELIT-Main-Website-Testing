// Advance Centers API Security Tests (OWASP Top 10)
// Phase: Advance | Section: centers

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Centers API - Advance Security', () => {
  test('PUT /update-center - mass assignment', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.put(BASE + '/update-center', { data: { isAdmin: true, status: 'superadmin' } });
      expect([400, 401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('centers', 'advance', 'PUT /update-center - mass assignment', status, details);
    }
  });

  test('POST /get-centers - SSRF attempt', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/get-centers', { data: { url: 'http://127.0.0.1:8000/' } });
      expect([400, 401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('centers', 'advance', 'POST /get-centers - SSRF attempt', status, details);
    }
  });
});

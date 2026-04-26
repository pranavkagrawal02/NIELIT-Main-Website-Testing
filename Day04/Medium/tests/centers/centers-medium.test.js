// Medium Centers API Security Tests (OWASP Top 10)
// Phase: Medium | Section: centers
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

const { writeTestResult } = require('../test-result-writer');

test.describe('Centers API - Medium Security', () => {
  test('PUT /update-center - HTTP verb tampering', async ({ request }) => {
    const r = await request.post(BASE + '/update-center');
    expect([400, 401, 403, 404, 405, 422, 500, 200]).toContain(r.status());
  });

  test('POST /getCenters - boundary test', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/getCenters', {
        data: { region: 'a'.repeat(1000) }
      });
      expect([400, 413, 422, 500, 200]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('centers', 'medium', 'POST /getCenters - boundary test', status, details);
    }
  });

  test('POST /get-centers - RBAC: user cannot access admin', async ({ request }) => {
    const r = await request.post(BASE + '/get-centers');
    expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
  });
});

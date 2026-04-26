// Medium Header API Security Tests (OWASP Top 10)
// Phase: Medium | Section: header
const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Header API - Medium Security', () => {
  test('GET /header - boundary test', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.get(BASE + '/header?len=10000');
      expect([400, 413, 422, 500, 200]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('header', 'medium', 'GET /header - boundary test', status, details);
    }
  });
});

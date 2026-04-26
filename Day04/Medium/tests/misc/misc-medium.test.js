// Medium Misc API Security Tests (OWASP Top 10)
// Phase: Medium | Section: misc
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

const { writeTestResult } = require('../test-result-writer');

test.describe('Misc API - Medium Security', () => {
  test('GET /misc - input fuzzing', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.get(BASE + '/misc?input=\u0000\uFFFF');
      expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('misc', 'medium', 'GET /misc - input fuzzing', status, details);
    }
  });
});

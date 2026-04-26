// Advance Misc API Security Tests (OWASP Top 10)
// Phase: Advance | Section: misc

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Misc API - Advance Security', () => {
  test('POST /clear-redis-cache - privilege escalation', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/clear-redis-cache', { data: { isAdmin: true } });
      expect([400, 401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('misc', 'advance', 'POST /clear-redis-cache - privilege escalation', status, details);
    }
  });
});

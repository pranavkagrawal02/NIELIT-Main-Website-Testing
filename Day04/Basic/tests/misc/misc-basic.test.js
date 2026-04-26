// Basic Misc API Security Tests (OWASP Top 10)
// Phase: Basic | Section: misc
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

test.describe('Misc API - Basic Security', () => {
  test('POST /clear-redis-cache - requires auth', async ({ request }) => {
    const r = await request.post(BASE + '/clear-redis-cache');
    expect([401, 403]).toContain(r.status());
  });

  test('POST /getEmployeeCategoryRights - error handling', async ({ request }) => {
    const r = await request.post(BASE + '/getEmployeeCategoryRights');
    expect([401, 403, 500]).toContain(r.status());
    const body = await r.text();
    expect(body).not.toMatch(/Exception|Trace|at /i);
  });
});

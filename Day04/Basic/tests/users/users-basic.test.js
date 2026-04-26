// Basic Users API Security Tests (OWASP Top 10)
// Phase: Basic | Section: users
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

test.describe('Users API - Basic Security', () => {
  test('POST /getEmployees - requires auth', async ({ request }) => {
    const r = await request.post(BASE + '/getEmployees');
    expect([401, 403]).toContain(r.status());
  });

  test('POST /getDepartments - requires auth', async ({ request }) => {
    const r = await request.post(BASE + '/getDepartments');
    expect([401, 403]).toContain(r.status());
  });
});

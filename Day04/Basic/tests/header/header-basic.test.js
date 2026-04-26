// Basic Header API Security Tests (OWASP Top 10)
// Phase: Basic | Section: header
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

test.describe('Header API - Basic Security', () => {
  test('POST /updateHeader - requires auth', async ({ request }) => {
    const r = await request.post(BASE + '/updateHeader');
    expect([401, 403]).toContain(r.status());
  });
});

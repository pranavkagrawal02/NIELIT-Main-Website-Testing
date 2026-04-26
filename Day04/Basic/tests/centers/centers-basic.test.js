// Basic Centers API Security Tests (OWASP Top 10)
// Phase: Basic | Section: centers
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

test.describe('Centers API - Basic Security', () => {
  test('POST /get-centers - requires auth', async ({ request }) => {
    const r = await request.post(BASE + '/get-centers');
    expect([401, 403]).toContain(r.status());
  });

  test('PUT /update-center - method enforcement', async ({ request }) => {
    const r = await request.get(BASE + '/update-center');
    expect([404, 405]).toContain(r.status());
  });
});

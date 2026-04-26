// Basic Forms API Security Tests (OWASP Top 10)
// Phase: Basic | Section: forms
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

test.describe('Forms API - Basic Security', () => {
  test('GET /getAllForms - requires auth', async ({ request }) => {
    const r = await request.get(BASE + '/getAllForms');
    expect([401, 403]).toContain(r.status());
  });

  test('POST /custom-forms/get-all - method enforcement', async ({ request }) => {
    const r = await request.get(BASE + '/custom-forms/get-all');
    expect([404, 405]).toContain(r.status());
  });
});

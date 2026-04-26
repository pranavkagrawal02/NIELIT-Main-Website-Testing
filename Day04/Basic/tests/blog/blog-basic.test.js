// Basic Blog API Security Tests (OWASP Top 10)
// Phase: Basic | Section: blog
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

test.describe('Blog API - Basic Security', () => {
  test('POST /getAllBlogs - requires auth', async ({ request }) => {
    const r = await request.post(BASE + '/getAllBlogs');
    expect([401, 403]).toContain(r.status());
  });

  test('POST /blog-archive - method enforcement', async ({ request }) => {
    const r = await request.get(BASE + '/blog-archive');
    expect([404, 405]).toContain(r.status());
  });

  test('POST /ImageDataArchive - input validation', async ({ request }) => {
    const r = await request.post(BASE + '/ImageDataArchive', { data: { imagedata: ['notanid'] } });
    expect([400, 422, 500]).toContain(r.status());
  });
});

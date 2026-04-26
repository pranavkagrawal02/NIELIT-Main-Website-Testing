// Medium Blog API Security Tests (OWASP Top 10)
// Phase: Medium | Section: blog

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Blog API - Medium Security', () => {
  test('POST /getAllBlogs - XSS payload in filter', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/getAllBlogs', {
        data: { filter: '<img src=x onerror=alert(1)>' }
      });
      expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
      const body = await r.text();
      expect(body).not.toMatch(/<img src=x onerror=alert\(1\)>/i);
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('blog', 'medium', 'POST /getAllBlogs - XSS payload in filter', status, details);
    }
  });

  test('POST /blog-archive - SQLi payload', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/blog-archive', {
        data: { id: "1 OR 1=1" }
      });
      expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
      const body = await r.text();
      expect(body).not.toMatch(/sql/i);
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('blog', 'medium', 'POST /blog-archive - SQLi payload', status, details);
    }
  });
});

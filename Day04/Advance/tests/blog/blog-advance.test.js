// Advance Blog API Security Tests (OWASP Top 10)
// Phase: Advance | Section: blog

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Blog API - Advance Security', () => {
  test('POST /ImageDataArchive - IDOR (access other image)', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      // Try to fetch image with arbitrary id
      const r = await request.post(BASE + '/ImageDataArchive', { data: { imagedata: [999999] } });
      expect([401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('blog', 'advance', 'POST /ImageDataArchive - IDOR (access other image)', status, details);
    }
  });

  test('POST /getAllBlogs - mass assignment', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/getAllBlogs', { data: { isAdmin: true, role: 'superadmin' } });
      expect([400, 401, 403, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('blog', 'advance', 'POST /getAllBlogs - mass assignment', status, details);
    }
  });
});

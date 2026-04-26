// Advance Users API Security Tests (OWASP Top 10)
// Phase: Advance | Section: users

const { test, expect } = require('@playwright/test');
const { writeTestResult } = require('../test-result-writer');
const BASE = 'http://172.16.100.114:5000';

test.describe('Users API - Advance Security', () => {
  test('POST /getEmployees - IDOR (access other user)', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/getEmployees', { data: { user_id: 999999 } });
      expect([401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('users', 'advance', 'POST /getEmployees - IDOR (access other user)', status, details);
    }
  });

  test('POST /getDepartments - injection', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/getDepartments', { data: { department: "1; DROP TABLE users;" } });
      expect([400, 401, 403, 404, 422, 500]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('users', 'advance', 'POST /getDepartments - injection', status, details);
    }
  });
});

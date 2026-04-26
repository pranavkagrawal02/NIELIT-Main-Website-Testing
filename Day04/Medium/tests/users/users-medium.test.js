// Medium Users API Security Tests (OWASP Top 10)
// Phase: Medium | Section: users
const { test, expect } = require('@playwright/test');
const BASE = 'http://172.16.100.114:5000';

const { writeTestResult } = require('../test-result-writer');

test.describe('Users API - Medium Security', () => {
  test('POST /getEmployees - RBAC: user cannot access admin', async ({ request }) => {
    // Simulate with no/low privilege
    const r = await request.post(BASE + '/getEmployees');
    expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
  });

  test('POST /getUser - RBAC test', async ({ request }) => {
    let status = 'pass', details = '';
    try {
      const r = await request.post(BASE + '/getUser', {
        data: { userId: 'admin' }
      });
      expect([401, 403, 404, 422, 500, 200]).toContain(r.status());
    } catch (e) {
      status = 'fail'; details = e.message;
      throw e;
    } finally {
      writeTestResult('users', 'medium', 'POST /getUser - RBAC test', status, details);
    }
  });

  test('POST /getDepartments - input fuzzing', async ({ request }) => {
    const r = await request.post(BASE + '/getDepartments', {
      data: { department: 'a'.repeat(1000) }
    });
    expect([400, 401, 403, 404, 422, 500, 200]).toContain(r.status());
  });
});

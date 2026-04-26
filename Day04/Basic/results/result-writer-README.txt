# Result Writer Utility Reference

## Purpose
This utility enables all Playwright API test scripts to automatically log their results (pass/fail, status, error details) into per-section result files for later review and reporting.

## Usage in Test Scripts
1. Import the result writer:
   ```js
   const { writeTestResult } = require('../test-result-writer');
   ```
2. In each test, wrap assertions in a try/catch/finally block:
   ```js
   test('API test name', async ({ request }) => {
     let status = 'pass', details = '';
     try {
       // ...test logic...
     } catch (e) {
       status = 'fail'; details = e.message;
       throw e;
     } finally {
       writeTestResult('section', 'phase', 'API test name', status, details);
     }
   });
   ```

## Result File Structure
- Results are saved in: `Day04/Basic/results/<section>/basic-results.txt` and `Day04/Medium/results/<section>/medium-results.txt`
- Each line format:
  ```
  [timestamp] <test name> | <pass/fail> | <error details>
  ```

## Example Entry
```
[2026-04-22T12:34:56.789Z] POST /getAllBlogs - requires auth | pass |
[2026-04-22T12:35:01.123Z] POST /getAllBlogs - requires auth | fail | expect(received).toContain(expected)
```

## Notes
- All test scripts should use this pattern for consistent result logging.
- You can review these files after test runs for audit, reporting, or debugging.

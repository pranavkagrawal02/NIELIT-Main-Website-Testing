const { appendBlock, formatDuration, nowIso, runStandaloneTest } = require('./common');

async function runCsrfReview({ page, context, runIndex, totalRuns }) {
  const started = Date.now();

  const formSummary = await page.evaluate(() => {
    const forms = Array.from(document.forms).map((form, index) => {
      const inputs = Array.from(form.querySelectorAll('input, textarea, select')).map((element) => ({
        name: element.getAttribute('name') || '',
        id: element.getAttribute('id') || '',
        type: element.getAttribute('type') || element.tagName.toLowerCase(),
      }));

      const tokenPresent = inputs.some((input) => /csrf|_token|token|authenticity/i.test(`${input.name} ${input.id} ${input.type}`));

      return {
        index: index + 1,
        action: form.getAttribute('action') || '',
        method: (form.getAttribute('method') || 'GET').toUpperCase(),
        fieldCount: inputs.length,
        tokenPresent,
      };
    });

    return { totalForms: forms.length, forms };
  });

  const cookies = await context.cookies();
  const sameSiteLines = cookies
    .filter((cookie) => /sess|auth|csrf|token/i.test(cookie.name))
    .map((cookie) => `- ${cookie.name}: SameSite=${cookie.sameSite || 'unset'}`);

  const findings = formSummary.forms
    .filter((form) => form.method !== 'GET' && !form.tokenPresent)
    .map((form) => `- Form ${form.index} uses ${form.method} without an obvious CSRF token`);

  const durationMs = Date.now() - started;
  const status = findings.length > 0 ? 'REVIEW' : 'PASS';

  const block = [
    '======================================================================',
    `Run ${runIndex}/${totalRuns}`,
    `Timestamp: ${nowIso()}`,
    `Status: ${status}`,
    `Run time: ${formatDuration(durationMs)}`,
    `Forms detected: ${formSummary.totalForms}`,
    'Form review:',
    ...(
      formSummary.forms.length
        ? formSummary.forms.map((form) => `- Form ${form.index} | method=${form.method} | fields=${form.fieldCount} | tokenPresent=${form.tokenPresent} | action=${form.action || '[same page]'}`)
        : ['- No forms detected on the current authenticated page']
    ),
    'Cookie SameSite review:',
    ...(sameSiteLines.length ? sameSiteLines : ['- No obvious auth-related cookies detected']),
    'Findings:',
    ...(findings.length ? findings : ['- No obvious CSRF gap observed on the current page']),
  ].join('\n');

  appendBlock('csrf-review.txt', block);
  return { name: 'CSRF Review', status, durationMs };
}

module.exports = { runCsrfReview };

if (require.main === module) {
  runStandaloneTest('CSRF Review', runCsrfReview).catch((error) => {
    console.error(error.message || String(error));
    process.exit(1);
  });
}

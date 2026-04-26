const { appendBlock, formatDuration, nowIso, runStandaloneTest } = require('./common');

async function runXssReview({ page, runIndex, totalRuns }) {
  const started = Date.now();

  const domSummary = await page.evaluate(() => {
    const inlineHandlers = [];
    const nodes = Array.from(document.querySelectorAll('*'));

    for (const node of nodes) {
      for (const attr of Array.from(node.attributes || [])) {
        if (attr.name.toLowerCase().startsWith('on')) {
          inlineHandlers.push(`${node.tagName.toLowerCase()}[${attr.name}]`);
        }
      }
      if (inlineHandlers.length >= 25) break;
    }

    const richInputs = Array.from(document.querySelectorAll('textarea, [contenteditable="true"], input[type="text"], input[type="search"]'))
      .slice(0, 25)
      .map((el) => el.getAttribute('name') || el.getAttribute('id') || el.tagName.toLowerCase());

    const metaCsp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '';

    return {
      inlineHandlers,
      richInputs,
      metaCsp,
      scriptCount: document.scripts.length,
    };
  });

  const findings = [];
  if (!domSummary.metaCsp) findings.push('No CSP meta tag found on the current page');
  if (domSummary.inlineHandlers.length > 0) findings.push(`Inline DOM event handlers present: ${domSummary.inlineHandlers.length}`);

  const durationMs = Date.now() - started;
  const status = findings.length > 0 ? 'REVIEW' : 'PASS';

  const block = [
    '======================================================================',
    `Run ${runIndex}/${totalRuns}`,
    `Timestamp: ${nowIso()}`,
    `Status: ${status}`,
    `Run time: ${formatDuration(durationMs)}`,
    `Script tags on page: ${domSummary.scriptCount}`,
    'Potential input surface:',
    ...(domSummary.richInputs.length ? domSummary.richInputs.map((item) => `- ${item}`) : ['- No text input surface detected']),
    'Inline handler sample:',
    ...(domSummary.inlineHandlers.length ? domSummary.inlineHandlers.map((item) => `- ${item}`) : ['- No inline handlers detected']),
    'Findings:',
    ...(findings.length ? findings.map((item) => `- ${item}`) : ['- No obvious passive XSS indicator observed on the current page']),
  ].join('\n');

  appendBlock('xss-review.txt', block);
  return { name: 'XSS Surface Review', status, durationMs };
}

module.exports = { runXssReview };

if (require.main === module) {
  runStandaloneTest('XSS Surface Review', runXssReview).catch((error) => {
    console.error(error.message || String(error));
    process.exit(1);
  });
}

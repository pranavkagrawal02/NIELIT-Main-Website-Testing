const { appendBlock, formatDuration, headerValue, nowIso, runStandaloneTest } = require('./common');

async function runSecurityConfigReview({ network, runIndex, totalRuns }) {
  const started = Date.now();

  const htmlResponse = [...network].reverse().find((entry) => {
    const contentType = headerValue(entry.headers, 'content-type');
    return entry.resourceType === 'document' || /text\/html/i.test(contentType);
  });

  const headers = htmlResponse?.headers || {};
  const checks = [
    ['Content-Security-Policy', headerValue(headers, 'content-security-policy')],
    ['X-Frame-Options', headerValue(headers, 'x-frame-options')],
    ['X-Content-Type-Options', headerValue(headers, 'x-content-type-options')],
    ['Referrer-Policy', headerValue(headers, 'referrer-policy')],
    ['Permissions-Policy', headerValue(headers, 'permissions-policy')],
    ['Strict-Transport-Security', headerValue(headers, 'strict-transport-security')],
    ['Access-Control-Allow-Origin', headerValue(headers, 'access-control-allow-origin')],
  ];

  const findings = checks.filter(([, value]) => !value).map(([name]) => `- Missing or empty header: ${name}`);
  const durationMs = Date.now() - started;
  const status = findings.length > 0 ? 'REVIEW' : 'PASS';

  const block = [
    '======================================================================',
    `Run ${runIndex}/${totalRuns}`,
    `Timestamp: ${nowIso()}`,
    `Status: ${status}`,
    `Run time: ${formatDuration(durationMs)}`,
    `Reference response: ${htmlResponse?.url || 'Unavailable'}`,
    'Header review:',
    ...checks.map(([name, value]) => `- ${name}: ${value || '[not set]'}`),
    'Findings:',
    ...(findings.length ? findings : ['- No missing baseline security header observed in the captured response']),
  ].join('\n');

  appendBlock('security-config-review.txt', block);
  return { name: 'Security Config Review', status, durationMs };
}

module.exports = { runSecurityConfigReview };

if (require.main === module) {
  runStandaloneTest('Security Config Review', runSecurityConfigReview).catch((error) => {
    console.error(error.message || String(error));
    process.exit(1);
  });
}

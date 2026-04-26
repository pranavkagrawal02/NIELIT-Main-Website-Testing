const { appendBlock, formatDuration, nowIso, runStandaloneTest } = require('./common');

async function runRequestResponseReview({ network, runIndex, totalRuns }) {
  const started = Date.now();

  const total = network.length;
  const counts = { ok: 0, redirect: 0, client: 0, server: 0 };

  for (const item of network) {
    if (item.status >= 200 && item.status < 300) counts.ok += 1;
    else if (item.status >= 300 && item.status < 400) counts.redirect += 1;
    else if (item.status >= 400 && item.status < 500) counts.client += 1;
    else if (item.status >= 500) counts.server += 1;
  }

  const samples = network.slice(-20).map((item) => {
    return `- ${item.method} | ${item.status} | ${item.resourceType} | ${item.url}`;
  });

  const durationMs = Date.now() - started;
  const status = counts.server > 0 ? 'REVIEW' : 'PASS';

  const block = [
    '======================================================================',
    `Run ${runIndex}/${totalRuns}`,
    `Timestamp: ${nowIso()}`,
    `Status: ${status}`,
    `Run time: ${formatDuration(durationMs)}`,
    `Requests captured: ${total}`,
    `2xx: ${counts.ok}`,
    `3xx: ${counts.redirect}`,
    `4xx: ${counts.client}`,
    `5xx: ${counts.server}`,
    'Recent request and response sample:',
    ...(samples.length ? samples : ['- No network entries captured']),
  ].join('\n');

  appendBlock('request-response-review.txt', block);
  return { name: 'Request & Response Review', status, durationMs };
}

module.exports = { runRequestResponseReview };

if (require.main === module) {
  runStandaloneTest('Request & Response Review', runRequestResponseReview).catch((error) => {
    console.error(error.message || String(error));
    process.exit(1);
  });
}

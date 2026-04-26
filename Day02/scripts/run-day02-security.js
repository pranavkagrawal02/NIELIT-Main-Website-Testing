const { appendBlock, buildAuthenticatedSession, ensureOutputDir, formatDuration, nowIso, parseArgs } = require('./common');
const { runAuthSessionReview } = require('./auth-session-review');
const { runRequestResponseReview } = require('./request-response-review');
const { runCsrfReview } = require('./csrf-review');
const { runXssReview } = require('./xss-review');
const { runSecurityConfigReview } = require('./security-config-review');

const SUITES = {
  auth: runAuthSessionReview,
  request: runRequestResponseReview,
  csrf: runCsrfReview,
  xss: runXssReview,
  config: runSecurityConfigReview,
};

async function main() {
  ensureOutputDir();
  const args = parseArgs(process.argv.slice(2));
  const requestedSuites = args.suite === 'all'
    ? Object.keys(SUITES)
    : args.suite.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);

  const invalidSuites = requestedSuites.filter((name) => !SUITES[name]);
  if (invalidSuites.length > 0) {
    throw new Error(`Invalid suite names: ${invalidSuites.join(', ')}. Use auth,request,csrf,xss,config or all.`);
  }

  const session = await buildAuthenticatedSession();
  const overallStarted = Date.now();

  appendBlock('run-history.txt', [
    '======================================================================',
    `Session start: ${nowIso()}`,
    `Requested runs: ${args.runs}`,
    `Suites: ${requestedSuites.join(', ')}`,
  ].join('\n'));

  try {
    for (let runIndex = 1; runIndex <= args.runs; runIndex += 1) {
      const runStarted = Date.now();
      session.network.length = 0;

      console.log(`Starting run ${runIndex}/${args.runs}...`);
      await session.page.goto(session.config.dashboardUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});

      const suiteResults = [];
      for (const suiteName of requestedSuites) {
        const result = await SUITES[suiteName]({
          page: session.page,
          context: session.context,
          network: session.network,
          runIndex,
          totalRuns: args.runs,
        });
        suiteResults.push(`${result.name}: ${result.status} (${formatDuration(result.durationMs)})`);
      }

      const runDuration = Date.now() - runStarted;
      appendBlock('run-history.txt', [
        `Run ${runIndex}/${args.runs}`,
        `Timestamp: ${nowIso()}`,
        `Run time: ${formatDuration(runDuration)}`,
        'Suite summary:',
        ...suiteResults.map((item) => `- ${item}`),
      ].join('\n'));
    }
  } finally {
    await session.browser.close();
  }

  const overallDuration = Date.now() - overallStarted;
  appendBlock('test-matrix.txt', [
    '======================================================================',
    `Last execution: ${nowIso()}`,
    `Requested runs: ${args.runs}`,
    `Suites executed: ${requestedSuites.join(', ')}`,
    `Overall time: ${formatDuration(overallDuration)}`,
  ].join('\n'));

  console.log(`Completed ${args.runs} run(s) in ${formatDuration(overallDuration)}.`);
}

main().catch((error) => {
  appendBlock('run-history.txt', [
    '======================================================================',
    `Failure time: ${nowIso()}`,
    `Error: ${error.message || String(error)}`,
  ].join('\n'));

  console.error(error.message || String(error));
  process.exit(1);
});

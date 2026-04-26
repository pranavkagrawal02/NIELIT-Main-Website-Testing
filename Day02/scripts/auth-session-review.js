const { appendBlock, formatDuration, nowIso, runStandaloneTest } = require('./common');

async function runAuthSessionReview({ page, context, runIndex, totalRuns }) {
  const started = Date.now();
  const url = page.url();
  const title = await page.title().catch(() => 'Unavailable');
  const cookies = await context.cookies();
  const sessionCookies = cookies.filter((cookie) => /sess|auth|token|csrf|otp/i.test(cookie.name));

  const warnings = [];
  for (const cookie of sessionCookies) {
    if (!cookie.httpOnly) warnings.push(`${cookie.name}: missing HttpOnly`);
    if (!cookie.secure) warnings.push(`${cookie.name}: missing Secure`);
    if (!cookie.sameSite || cookie.sameSite === 'None') {
      warnings.push(`${cookie.name}: SameSite is ${cookie.sameSite || 'unset'}`);
    }
  }

  const durationMs = Date.now() - started;
  const status = warnings.length > 0 ? 'REVIEW' : 'PASS';
  const cookieLines = (sessionCookies.length ? sessionCookies : cookies).slice(0, 20).map((cookie) => {
    return `- ${cookie.name} | httpOnly=${cookie.httpOnly} | secure=${cookie.secure} | sameSite=${cookie.sameSite || 'unset'}`;
  });

  const block = [
    '======================================================================',
    `Run ${runIndex}/${totalRuns}`,
    `Timestamp: ${nowIso()}`,
    `Status: ${status}`,
    `Run time: ${formatDuration(durationMs)}`,
    `Page title: ${title}`,
    `Current URL: ${url}`,
    `Cookies observed: ${cookies.length}`,
    'Session cookie review:',
    ...(cookieLines.length ? cookieLines : ['- No cookies observed']),
    'Warnings:',
    ...(warnings.length ? warnings.map((item) => `- ${item}`) : ['- No obvious session flag issue observed on this page']),
  ].join('\n');

  appendBlock('login-otp-review.txt', block);
  appendBlock('auth-session-review.txt', block);

  return { name: 'Auth & Session Review', status, durationMs };
}

module.exports = { runAuthSessionReview };

if (require.main === module) {
  runStandaloneTest('Auth & Session Review', runAuthSessionReview).catch((error) => {
    console.error(error.message || String(error));
    process.exit(1);
  });
}

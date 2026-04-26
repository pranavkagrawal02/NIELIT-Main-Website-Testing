const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');

const DAY02_ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(DAY02_ROOT, 'TestResult');

function ensureOutputDir() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function nowIso() {
  return new Date().toISOString();
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(2)} s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(1);
  return `${minutes}m ${seconds}s`;
}

function appendBlock(fileName, content) {
  ensureOutputDir();
  const filePath = path.join(OUTPUT_DIR, fileName);
  fs.appendFileSync(filePath, `${content.trim()}\n\n`, 'utf8');
}

function headerValue(headers, name) {
  if (!headers) return '';
  const lowerName = name.toLowerCase();
  return headers[lowerName] || headers[name] || '';
}

function attachNetworkCapture(page, bucket) {
  page.on('response', async (response) => {
    try {
      const request = response.request();
      bucket.push({
        url: response.url(),
        method: request.method(),
        status: response.status(),
        resourceType: request.resourceType(),
        headers: response.headers(),
      });

      if (bucket.length > 400) {
        bucket.splice(0, bucket.length - 400);
      }
    } catch {
      // ignore capture errors
    }
  });
}

function parseArgs(argv) {
  const parsed = { runs: 1, suite: 'all' };

  for (const arg of argv) {
    if (arg.startsWith('--runs=')) {
      const value = Number.parseInt(arg.split('=')[1], 10);
      if (Number.isFinite(value) && value > 0) parsed.runs = value;
    }

    if (arg.startsWith('--suite=')) {
      parsed.suite = arg.split('=')[1] || 'all';
    }
  }

  return parsed;
}

function getRuntimeConfig() {
  return {
    loginUrl: process.env.LOGIN_URL || 'http://172.16.100.114:81/adminLogin',
    dashboardUrl: process.env.DASHBOARD_URL || 'http://172.16.100.114:81/adminDashboard',
    username: process.env.LOGIN_USERNAME || 'Pranav',
    password: process.env.LOGIN_PASSWORD || 'nielit@123456',
    headless: (process.env.HEADLESS || 'false').toLowerCase() === 'true',
  };
}

async function loginWithManualOtp(page, config = getRuntimeConfig()) {
  await page.goto(config.loginUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

  const usernameInput = page
    .locator('input[type="text"], input[name*="user" i], input[id*="user" i], input[placeholder*="user" i]')
    .first();
  const passwordInput = page
    .locator('input[type="password"], input[name*="pass" i], input[id*="pass" i], input[placeholder*="pass" i]')
    .first();

  await usernameInput.waitFor({ state: 'visible', timeout: 20000 });
  await passwordInput.waitFor({ state: 'visible', timeout: 20000 });

  await usernameInput.fill(config.username);
  await passwordInput.fill(config.password);

  const loginButton = page
    .locator('button, input[type="submit"], a')
    .filter({ hasText: /login|sign in|submit/i })
    .first();

  if ((await loginButton.count()) > 0) {
    await loginButton.click({ timeout: 10000 }).catch(async () => {
      await passwordInput.press('Enter');
    });
  } else {
    await passwordInput.press('Enter');
  }

  console.log('Credentials submitted. Complete the OTP step in the browser.');
  await ask('After the dashboard is open, press ENTER to continue... ');

  if (config.dashboardUrl && !page.url().includes('adminDashboard')) {
    await page.goto(config.dashboardUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  }

  await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});
}

async function buildAuthenticatedSession() {
  ensureOutputDir();
  const config = getRuntimeConfig();
  const browser = await chromium.launch({ headless: config.headless });
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  const network = [];

  attachNetworkCapture(page, network);
  await loginWithManualOtp(page, config);

  return { browser, context, page, network, config };
}

async function runStandaloneTest(label, testFn) {
  const session = await buildAuthenticatedSession();

  try {
    const result = await testFn({
      page: session.page,
      context: session.context,
      network: session.network,
      runIndex: 1,
      totalRuns: 1,
    });

    console.log(`${label} finished with status ${result.status} in ${formatDuration(result.durationMs)}.`);
  } finally {
    await session.browser.close();
  }
}

module.exports = {
  OUTPUT_DIR,
  appendBlock,
  ask,
  attachNetworkCapture,
  buildAuthenticatedSession,
  ensureOutputDir,
  formatDuration,
  getRuntimeConfig,
  headerValue,
  nowIso,
  parseArgs,
  runStandaloneTest,
};

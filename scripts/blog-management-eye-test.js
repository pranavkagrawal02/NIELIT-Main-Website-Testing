const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');

const LOGIN_URL = process.env.LOGIN_URL || 'http://45.118.49.243/adminLogin';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'http://45.118.49.243/adminDashboard';
const LOGIN_USERNAME = process.env.LOGIN_USERNAME || 'Pranav';
const LOGIN_PASSWORD = process.env.LOGIN_PASSWORD || 'nielit@123456';
const HEADLESS = (process.env.HEADLESS || 'false').toLowerCase() === 'true';
const RESUME_LAST_RUN = (process.env.RESUME_LAST_RUN || 'true').toLowerCase() === 'true';
const SCREENSHOT_DIR = process.env.OUTPUT_BASE_DIR || path.join(process.cwd(), 'screenshots');
const RESULTS_FILE = process.env.RESULTS_FILE || path.join(SCREENSHOT_DIR, 'blog-management-results.txt');

function appendResultLine(line) {
  fs.appendFileSync(RESULTS_FILE, `${line}\n`, 'utf8');
}

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function getResumeCheckpoint() {
  if (!RESUME_LAST_RUN || !fs.existsSync(RESULTS_FILE)) {
    return { enabled: false, processedIds: new Set(), reason: 'resume-disabled-or-no-log' };
  }

  const logText = fs.readFileSync(RESULTS_FILE, 'utf8');
  const lines = logText.split(/\r?\n/);
  const startIndexes = [];

  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith('===== RUN START ')) {
      startIndexes.push(i);
    }
  }

  if (startIndexes.length === 0) {
    return { enabled: false, processedIds: new Set(), reason: 'no-run-block-found' };
  }

  const lastStart = startIndexes[startIndexes.length - 1];
  const blockLines = lines.slice(lastStart + 1);
  const processedIds = new Set();
  let runEndSeen = false;
  let runErrorSeen = false;

  for (const line of blockLines) {
    if (line.startsWith('===== RUN END ')) runEndSeen = true;
    if (line.startsWith('RUN_ERROR=')) runErrorSeen = true;

    const match = line.match(/\| ID=(\d+) \| STATUS=(PASS|FLAGGED|SKIPPED)/);
    if (match) {
      processedIds.add(match[1]);
    }
  }

  const resumable = !runEndSeen || runErrorSeen;
  return {
    enabled: resumable,
    processedIds,
    reason: resumable ? 'resuming-after-failed-or-interrupted-run' : 'last-run-completed',
  };
}

async function ensureBlogManagementTab(page) {
  console.log('Locating Blog Management tab...');
  const tab = page.locator('a, button').filter({ hasText: /blog management/i }).first();
  if ((await tab.count()) > 0) {
    console.log('Blog Management tab found. Clicking tab...');
    await tab.click({ timeout: 10000 }).catch(() => {});
  } else {
    console.log('Blog Management tab not found automatically.');
  }

  const idTable = page.locator('table').filter({ has: page.locator('th', { hasText: /^id$/i }) }).first();

  try {
    await idTable.waitFor({ state: 'visible', timeout: 15000 });
  } catch {
    console.log('Blog table not detected yet. Please open Blog Management tab manually.');
    await ask('After Blog Management table is visible, press ENTER to continue...');
    await idTable.waitFor({ state: 'visible', timeout: 30000 });
  }

  console.log('Blog Management table is visible.');
}

async function doLoginUntilOtp(page) {
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log(`Opened login page: ${page.url()}`);

  const usernameInput = page
    .locator('input[type="text"], input[name*="user" i], input[id*="user" i], input[placeholder*="user" i]')
    .first();

  const passwordInput = page
    .locator('input[type="password"], input[name*="pass" i], input[id*="pass" i], input[placeholder*="pass" i]')
    .first();

  await usernameInput.waitFor({ state: 'visible', timeout: 20000 });
  await passwordInput.waitFor({ state: 'visible', timeout: 20000 });

  await usernameInput.fill(LOGIN_USERNAME);
  await passwordInput.fill(LOGIN_PASSWORD);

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

  console.log('Credentials submitted. Enter OTP in browser and complete login.');
  await ask('After OTP is entered and dashboard is open, press ENTER to continue...');

  if (!/adminDashboard/i.test(page.url())) {
    await page.goto(DASHBOARD_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
}

async function getBlogRows(page) {
  const table = page.locator('table').filter({ has: page.locator('th', { hasText: /id/i }) }).first();

  if ((await table.count()) === 0) {
    throw new Error('Could not find Blog Management table with ID header.');
  }

  const ids = await table.locator('tbody tr').evaluateAll((rows) => {
    const output = [];
    for (const row of rows) {
      const htmlRow = row;
      if (htmlRow.offsetParent === null) continue;

      const firstCell = htmlRow.querySelector('td');
      if (!firstCell) continue;

      const idText = (firstCell.textContent || '').trim();
      if (!/^\d+$/.test(idText)) continue;

      output.push(idText);
    }
    return output;
  });

  const seen = new Set();
  const uniqueEntries = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    uniqueEntries.push({ id });
  }

  return { table, entries: uniqueEntries };
}

async function clickEyeAndCapture(page, table, id) {
  const formatPct = (done, total) => `${((done / total) * 100).toFixed(2)}%`;
  const now = () => new Date().toISOString();

  const [current, total] = clickEyeAndCapture.progressInfo;
  console.log(`[${current}/${total} | ${formatPct(current - 1, total)}] Testing ID: ${id}`);

  const row = table
    .locator('tbody tr', {
      has: page.locator('td').first().filter({ hasText: new RegExp(`^\\s*${id}\\s*$`) }),
    })
    .first();

  try {
    await row.waitFor({ state: 'visible', timeout: 15000 });
  } catch {
    const msg = `[${current}/${total} | ${formatPct(current, total)}] ID ${id} -> SKIPPED (row not visible after refresh)`;
    console.log(msg);
    appendResultLine(`${now()} | ID=${id} | STATUS=SKIPPED | REASON=row-not-visible`);
    return 'SKIPPED';
  }

  // Re-locate action controls each time to avoid stale references after navigation.
  const actionCell = row.locator('td').last();
  const controls = actionCell.locator('a, button, [role="button"]');
  const controlCount = await controls.count();

  let eyeControl = null;

  for (let i = 0; i < controlCount; i += 1) {
    const control = controls.nth(i);
    const title = ((await control.getAttribute('title')) || '').toLowerCase();
    const ariaLabel = ((await control.getAttribute('aria-label')) || '').toLowerCase();
    const className = ((await control.getAttribute('class')) || '').toLowerCase();
    const html = ((await control.innerHTML()) || '').toLowerCase();

    const combined = `${title} ${ariaLabel} ${className} ${html}`;
    if (combined.includes('eye') || combined.includes('view') || combined.includes('public')) {
      eyeControl = control;
      break;
    }
  }

  if (!eyeControl) {
    // Fallback: in this UI eye appears as the first action icon.
    eyeControl = controls.first();
  }

  const popupPromise = page.waitForEvent('popup', { timeout: 5000 }).catch(() => null);

  const currentUrlBefore = page.url();

  await eyeControl.click({ timeout: 10000 });

  const popup = await popupPromise;

  if (popup) {
    await popup.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
    const openedUrl = popup.url();
    let status = 'PASS';

    if (/admin/i.test(openedUrl)) {
      const shotPath = path.join(SCREENSHOT_DIR, `Blog Management_${id}.jpeg`);
      await popup.screenshot({ path: shotPath, type: 'jpeg', quality: 90, fullPage: true });
      console.log(`[${current}/${total} | ${formatPct(current, total)}] ID ${id} -> FLAGGED (admin found). Saved: ${shotPath}`);
      appendResultLine(`${now()} | ID=${id} | STATUS=FLAGGED | URL=${openedUrl} | SCREENSHOT=${shotPath}`);
      status = 'FLAGGED';
    } else {
      console.log(`[${current}/${total} | ${formatPct(current, total)}] ID ${id} -> PASS (no admin): ${openedUrl}`);
      appendResultLine(`${now()} | ID=${id} | STATUS=PASS | URL=${openedUrl}`);
      status = 'PASS';
    }

    await popup.close().catch(() => {});
    await page.bringToFront();
    return status;
  }

  await page.waitForTimeout(1500);
  const openedUrl = page.url();

  if (/admin/i.test(openedUrl)) {
    const shotPath = path.join(SCREENSHOT_DIR, `Blog Management_${id}.jpeg`);
    await page.screenshot({ path: shotPath, type: 'jpeg', quality: 90, fullPage: true });
    console.log(`[${current}/${total} | ${formatPct(current, total)}] ID ${id} -> FLAGGED (admin found). Saved: ${shotPath}`);
    appendResultLine(`${now()} | ID=${id} | STATUS=FLAGGED | URL=${openedUrl} | SCREENSHOT=${shotPath}`);
    if (openedUrl !== currentUrlBefore) {
      await page.goBack({ timeout: 20000 }).catch(async () => {
        await page.goto(currentUrlBefore, { waitUntil: 'domcontentloaded', timeout: 30000 });
      });
      await ensureBlogManagementTab(page);
    }
    return 'FLAGGED';
  } else {
    console.log(`[${current}/${total} | ${formatPct(current, total)}] ID ${id} -> PASS (no admin): ${openedUrl}`);
    appendResultLine(`${now()} | ID=${id} | STATUS=PASS | URL=${openedUrl}`);
    if (openedUrl !== currentUrlBefore) {
      await page.goBack({ timeout: 20000 }).catch(async () => {
        await page.goto(currentUrlBefore, { waitUntil: 'domcontentloaded', timeout: 30000 });
      });
      await ensureBlogManagementTab(page);
    }
    return 'PASS';
  }
}

(async () => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const checkpoint = getResumeCheckpoint();

  appendResultLine('');
  appendResultLine(`===== RUN START ${new Date().toISOString()} =====`);
  appendResultLine(`LOGIN_URL=${LOGIN_URL}`);
  appendResultLine(`DASHBOARD_URL=${DASHBOARD_URL}`);
  appendResultLine(`RESUME_LAST_RUN=${RESUME_LAST_RUN}`);
  appendResultLine(`RESUME_ACTIVE=${checkpoint.enabled}`);
  appendResultLine(`RESUME_REASON=${checkpoint.reason}`);
  appendResultLine(`RESUME_PROCESSED_IDS=${checkpoint.processedIds.size}`);

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();

  try {
    await doLoginUntilOtp(page);

    console.log(`Current page: ${page.url()}`);

    console.log('Preparing Blog Management page for testing...');
    await ensureBlogManagementTab(page);

    const { table, entries } = await getBlogRows(page);
    const totalDiscovered = entries.length;
    const pendingEntries = checkpoint.enabled
      ? entries.filter((entry) => !checkpoint.processedIds.has(entry.id))
      : entries;

    console.log(`Found ${totalDiscovered} ID rows on current Blog Management page.`);
    if (checkpoint.enabled) {
      console.log(`Resume active: skipping ${checkpoint.processedIds.size} already processed IDs from last failed/interrupted run.`);
    }
    console.log(`Pending IDs to test in this run: ${pendingEntries.length}`);
    console.log(`Screenshots folder: ${SCREENSHOT_DIR}`);
    console.log(`Result log file: ${RESULTS_FILE}`);
    appendResultLine(`ROWS_FOUND=${totalDiscovered}`);
    appendResultLine(`ROWS_PENDING=${pendingEntries.length}`);

    if (pendingEntries.length === 0) {
      console.log('No pending IDs left to test for resume mode. Nothing to do.');
      appendResultLine('NO_PENDING_IDS=true');
      appendResultLine(`===== RUN END ${new Date().toISOString()} =====`);
      return;
    }

    let passCount = 0;
    let flaggedCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < pendingEntries.length; i += 1) {
      const entry = pendingEntries[i];
      clickEyeAndCapture.progressInfo = [i + 1, pendingEntries.length];
      const status = await clickEyeAndCapture(page, table, entry.id);
      if (status === 'PASS') passCount += 1;
      if (status === 'FLAGGED') flaggedCount += 1;
      if (status === 'SKIPPED') skippedCount += 1;
    }

    console.log('Completed Blog Management eye icon URL scan.');
    console.log(`Summary -> PASS: ${passCount}, FLAGGED: ${flaggedCount}, SKIPPED: ${skippedCount}, TOTAL: ${pendingEntries.length}`);
    appendResultLine(`SUMMARY PASS=${passCount} FLAGGED=${flaggedCount} SKIPPED=${skippedCount} TOTAL=${pendingEntries.length}`);
    appendResultLine(`===== RUN END ${new Date().toISOString()} =====`);
  } catch (error) {
    console.error('Test failed:', error);
    appendResultLine(`RUN_ERROR=${error.message || String(error)}`);
    appendResultLine(`===== RUN END ${new Date().toISOString()} =====`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();

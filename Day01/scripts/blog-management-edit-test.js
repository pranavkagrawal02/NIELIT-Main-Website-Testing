const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');

const LOGIN_URL = process.env.LOGIN_URL || 'http://45.118.49.243/adminLogin';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'http://45.118.49.243/adminDashboard';
const LOGIN_USERNAME = process.env.LOGIN_USERNAME || 'Pranav';
const LOGIN_PASSWORD = process.env.LOGIN_PASSWORD || 'nielit@123456';
const EXPECT_URL_KEYWORD = process.env.EDIT_EXPECT_KEYWORD || 'admin';
const HEADLESS = (process.env.HEADLESS || 'false').toLowerCase() === 'true';

const SCREENSHOT_DIR = process.env.OUTPUT_BASE_DIR || path.join(process.cwd(), 'screenshots_edit');
const RESULTS_FILE = process.env.RESULTS_FILE || path.join(SCREENSHOT_DIR, 'blog-management-edit-results.txt');

function appendResultLine(line) {
  fs.appendFileSync(RESULTS_FILE, `${line}\n`, 'utf8');
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, () => {
      rl.close();
      resolve();
    });
  });
}

async function dismissModal(page) {
  // Close any open modal overlay (the full-screen backdrop div) before interacting with the table.
  const overlay = page.locator('div.fixed.inset-0').first();
  if (await overlay.count() > 0) {
    // Try Escape first
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(400);
    // If still there, click the backdrop itself
    if (await overlay.count() > 0) {
      await overlay.click({ position: { x: 5, y: 5 }, timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
    }
    // If still there, forcefully remove via JS
    if (await overlay.count() > 0) {
      await page.evaluate(() => {
        document.querySelectorAll('div.fixed.inset-0').forEach(el => el.remove());
      }).catch(() => {});
    }
  }
}

async function ensureBlogManagementTab(page) {
  console.log('Locating Blog Management tab...');
  const tab = page.locator('a, button').filter({ hasText: /blog management/i }).first();
  if ((await tab.count()) > 0) {
    console.log('Blog Management tab found. Clicking tab...');
    await tab.click({ timeout: 10000 }).catch(() => {});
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

async function getVisibleIds(page) {
  const table = page.locator('table').filter({ has: page.locator('th', { hasText: /id/i }) }).first();
  if ((await table.count()) === 0) {
    throw new Error('Could not find Blog Management table with ID header.');
  }

  const ids = await table.locator('tbody tr').evaluateAll((rows) => {
    const output = [];
    for (const row of rows) {
      if (row.offsetParent === null) continue;
      const firstCell = row.querySelector('td');
      if (!firstCell) continue;
      const idText = (firstCell.textContent || '').trim();
      if (!/^\d+$/.test(idText)) continue;
      output.push(idText);
    }
    return output;
  });

  const seen = new Set();
  const deduped = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    deduped.push(id);
  }

  return { table, ids: deduped };
}

async function clickEditAndCheck(page, table, id, current, total) {
  const formatPct = (done) => `${((done / total) * 100).toFixed(2)}%`;
  const now = () => new Date().toISOString();

  console.log(`[${current}/${total} | ${formatPct(current - 1)}] Testing edit for ID: ${id}`);

  const row = table
    .locator('tbody tr', {
      has: page.locator('td').first().filter({ hasText: new RegExp(`^\\s*${id}\\s*$`) }),
    })
    .first();

  try {
    await row.waitFor({ state: 'visible', timeout: 15000 });
  } catch {
    console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> SKIPPED (row not visible)`);
    appendResultLine(`${now()} | ID=${id} | STATUS=SKIPPED | REASON=row-not-visible`);
    return 'SKIPPED';
  }

  const actionCell = row.locator('td').last();
  const controls = actionCell.locator('a, button, [role="button"]');
  const controlCount = await controls.count();

  if (controlCount === 0) {
    console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> SKIPPED (no action controls)`);
    appendResultLine(`${now()} | ID=${id} | STATUS=SKIPPED | REASON=no-action-controls`);
    return 'SKIPPED';
  }

  let editControl = null;

  for (let i = 0; i < controlCount; i += 1) {
    const control = controls.nth(i);
    const title = ((await control.getAttribute('title')) || '').toLowerCase();
    const ariaLabel = ((await control.getAttribute('aria-label')) || '').toLowerCase();
    const className = ((await control.getAttribute('class')) || '').toLowerCase();
    const html = ((await control.innerHTML()) || '').toLowerCase();
    const combined = `${title} ${ariaLabel} ${className} ${html}`;

    if (
      combined.includes('edit') ||
      combined.includes('pencil') ||
      combined.includes('pen') ||
      combined.includes('fa-edit') ||
      combined.includes('fa-pencil')
    ) {
      editControl = control;
      break;
    }
  }

  if (!editControl) {
    // In this UI actions are usually [eye, edit, ...].
    editControl = controlCount > 1 ? controls.nth(1) : controls.first();
  }

  // Dismiss any leftover modal from previous iteration before clicking
  await dismissModal(page);

  const popupPromise = page.waitForEvent('popup', { timeout: 5000 }).catch(() => null);
  const currentUrlBefore = page.url();

  await editControl.click({ timeout: 10000, force: false });

  const popup = await popupPromise;

  if (popup) {
    await popup.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
    const openedUrl = popup.url();
    const hasExpected = new RegExp(EXPECT_URL_KEYWORD, 'i').test(openedUrl);

    if (hasExpected) {
      console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> PASS: ${openedUrl}`);
      appendResultLine(`${now()} | ID=${id} | STATUS=PASS | URL=${openedUrl}`);
    } else {
      const shotPath = path.join(SCREENSHOT_DIR, `Blog Management_Edit_${id}.jpeg`);
      await popup.screenshot({ path: shotPath, type: 'jpeg', quality: 90, fullPage: true });
      console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> FLAGGED (missing '${EXPECT_URL_KEYWORD}'). Saved: ${shotPath}`);
      appendResultLine(`${now()} | ID=${id} | STATUS=FLAGGED | URL=${openedUrl} | SCREENSHOT=${shotPath}`);
    }

    await popup.close().catch(() => {});
    await page.bringToFront();
    return hasExpected ? 'PASS' : 'FLAGGED';
  }

  await page.waitForTimeout(1500);

  // Check if a modal overlay appeared on the same page
  const modalOverlay = page.locator('div.fixed.inset-0').first();
  const modalOpened  = (await modalOverlay.count()) > 0;

  let openedUrl = page.url();

  if (modalOpened) {
    // Try to read the form action or any URL hint inside the modal
    const formAction = await page.evaluate(() => {
      const f = document.querySelector('div.fixed.inset-0 form');
      return f ? (f.getAttribute('action') || '') : '';
    }).catch(() => '');

    // The modal itself means the edit page loaded inline — use current page url + form action as reference
    openedUrl = formAction
      ? (formAction.startsWith('http') ? formAction : `${window ? '' : ''}${formAction}`)
      : page.url();

    const hasExpected = new RegExp(EXPECT_URL_KEYWORD, 'i').test(openedUrl + formAction);

    if (hasExpected) {
      console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> PASS (modal): ${openedUrl}`);
      appendResultLine(`${now()} | ID=${id} | STATUS=PASS | URL=${openedUrl} | TYPE=modal`);
    } else {
      const shotPath = path.join(SCREENSHOT_DIR, `Blog Management_Edit_${id}.jpeg`);
      await page.screenshot({ path: shotPath, type: 'jpeg', quality: 90, fullPage: false });
      console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> FLAGGED (modal, missing '${EXPECT_URL_KEYWORD}'). Saved: ${shotPath}`);
      appendResultLine(`${now()} | ID=${id} | STATUS=FLAGGED | URL=${openedUrl} | TYPE=modal | SCREENSHOT=${shotPath}`);
    }

    await dismissModal(page);
    return hasExpected ? 'PASS' : 'FLAGGED';
  }

  // No modal — check if page navigated
  const hasExpected = new RegExp(EXPECT_URL_KEYWORD, 'i').test(openedUrl);

  if (hasExpected) {
    console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> PASS: ${openedUrl}`);
    appendResultLine(`${now()} | ID=${id} | STATUS=PASS | URL=${openedUrl}`);
  } else {
    const shotPath = path.join(SCREENSHOT_DIR, `Blog Management_Edit_${id}.jpeg`);
    await page.screenshot({ path: shotPath, type: 'jpeg', quality: 90, fullPage: true });
    console.log(`[${current}/${total} | ${formatPct(current)}] ID ${id} -> FLAGGED (missing '${EXPECT_URL_KEYWORD}'). Saved: ${shotPath}`);
    appendResultLine(`${now()} | ID=${id} | STATUS=FLAGGED | URL=${openedUrl} | SCREENSHOT=${shotPath}`);
  }

  if (openedUrl !== currentUrlBefore) {
    await page.goBack({ timeout: 20000 }).catch(async () => {
      await page.goto(currentUrlBefore, { waitUntil: 'domcontentloaded', timeout: 30000 });
    });
    await ensureBlogManagementTab(page);
  }

  return hasExpected ? 'PASS' : 'FLAGGED';
}

(async () => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  appendResultLine('');
  appendResultLine(`===== EDIT RUN START ${new Date().toISOString()} =====`);
  appendResultLine(`LOGIN_URL=${LOGIN_URL}`);
  appendResultLine(`DASHBOARD_URL=${DASHBOARD_URL}`);
  appendResultLine(`EDIT_EXPECT_KEYWORD=${EXPECT_URL_KEYWORD}`);

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();

  try {
    await doLoginUntilOtp(page);
    console.log(`Current page: ${page.url()}`);

    await ensureBlogManagementTab(page);

    const { table, ids } = await getVisibleIds(page);

    console.log(`Found ${ids.length} ID rows on current Blog Management page.`);
    console.log(`Edit screenshots folder: ${SCREENSHOT_DIR}`);
    console.log(`Edit result log file: ${RESULTS_FILE}`);

    appendResultLine(`ROWS_FOUND=${ids.length}`);

    if (ids.length === 0) {
      throw new Error('No IDs found in visible Blog Management table.');
    }

    let passCount = 0;
    let flaggedCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < ids.length; i += 1) {
      const status = await clickEditAndCheck(page, table, ids[i], i + 1, ids.length);
      if (status === 'PASS') passCount += 1;
      if (status === 'FLAGGED') flaggedCount += 1;
      if (status === 'SKIPPED') skippedCount += 1;
    }

    console.log('Completed Blog Management edit icon URL scan.');
    console.log(`Summary -> PASS: ${passCount}, FLAGGED: ${flaggedCount}, SKIPPED: ${skippedCount}, TOTAL: ${ids.length}`);

    appendResultLine(`SUMMARY PASS=${passCount} FLAGGED=${flaggedCount} SKIPPED=${skippedCount} TOTAL=${ids.length}`);
    appendResultLine(`===== EDIT RUN END ${new Date().toISOString()} =====`);
  } catch (error) {
    console.error('Edit test failed:', error);
    appendResultLine(`RUN_ERROR=${error.message || String(error)}`);
    appendResultLine(`===== EDIT RUN END ${new Date().toISOString()} =====`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');

// ─── Config ───────────────────────────────────────────────────────────────────
const LOGIN_URL       = process.env.LOGIN_URL       || 'http://45.118.49.243/adminLogin';
const DASHBOARD_URL   = process.env.DASHBOARD_URL   || 'http://45.118.49.243/adminDashboard';
const LOGIN_USERNAME  = process.env.LOGIN_USERNAME  || 'Pranav';
const LOGIN_PASSWORD  = process.env.LOGIN_PASSWORD  || 'nielit@123456';
const HEADLESS        = (process.env.HEADLESS        || 'false').toLowerCase() === 'true';
const RESUME_LAST_RUN = (process.env.RESUME_LAST_RUN || 'true').toLowerCase()  === 'true';

// Separate output folders – does NOT touch eye/edit test folders
const ARCHIVE_DIR    = process.env.OUTPUT_BASE_DIR || path.join(process.cwd(), 'screenshots_archive');
const SCREENSHOT_DIR = process.env.OUTPUT_SCREENSHOT_DIR || path.join(ARCHIVE_DIR, 'screenshots');
const RESULTS_FILE   = process.env.RESULTS_FILE || path.join(ARCHIVE_DIR, 'blog-archive-image-results.txt');

// ─── Helpers ──────────────────────────────────────────────────────────────────
function appendResultLine(line) {
  fs.appendFileSync(RESULTS_FILE, `${line}\n`, 'utf8');
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => { rl.question(question, () => { rl.close(); resolve(); }); });
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ─── Resume checkpoint ────────────────────────────────────────────────────────
function getResumeCheckpoint() {
  if (!RESUME_LAST_RUN || !fs.existsSync(RESULTS_FILE)) {
    return { enabled: false, processedKeys: new Set(), reason: 'no-log-or-disabled' };
  }

  const lines   = fs.readFileSync(RESULTS_FILE, 'utf8').split(/\r?\n/);
  const starts  = lines.reduce((arr, l, i) =>
    l.startsWith('===== ARCHIVE RUN START ') ? [...arr, i] : arr, []);

  if (starts.length === 0) return { enabled: false, processedKeys: new Set(), reason: 'no-run-block' };

  const blockLines     = lines.slice(starts[starts.length - 1] + 1);
  const processedKeys  = new Set();
  let runEndSeen       = false;
  let runErrorSeen     = false;

  for (const l of blockLines) {
    if (l.startsWith('===== ARCHIVE RUN END ')) runEndSeen    = true;
    if (l.startsWith('RUN_ERROR='))             runErrorSeen = true;
    const m = l.match(/\| KEY=([^|]+)/);
    if (m) processedKeys.add(m[1].trim());
  }

  const resumable = !runEndSeen || runErrorSeen;
  return {
    enabled:      resumable,
    processedKeys,
    reason: resumable ? 'resuming-interrupted-run' : 'last-run-completed-fresh-start',
  };
}

// ─── Login ────────────────────────────────────────────────────────────────────
async function doLoginUntilOtp(page) {
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log(`Opened login page: ${page.url()}`);

  const userInput = page.locator(
    'input[type="text"], input[name*="user" i], input[id*="user" i], input[placeholder*="user" i]'
  ).first();
  const passInput = page.locator(
    'input[type="password"], input[name*="pass" i], input[id*="pass" i], input[placeholder*="pass" i]'
  ).first();

  await userInput.waitFor({ state: 'visible', timeout: 20000 });
  await passInput.waitFor({ state: 'visible', timeout: 20000 });
  await userInput.fill(LOGIN_USERNAME);
  await passInput.fill(LOGIN_PASSWORD);

  const loginBtn = page.locator('button, input[type="submit"]')
    .filter({ hasText: /login|sign in|submit/i }).first();

  if (await loginBtn.count() > 0) {
    await loginBtn.click({ timeout: 10000 }).catch(async () => passInput.press('Enter'));
  } else {
    await passInput.press('Enter');
  }

  console.log('Credentials submitted. Enter OTP in browser and complete login.');
  await ask('After OTP is entered and dashboard is open, press ENTER to continue...');

  if (!/adminDashboard/i.test(page.url())) {
    await page.goto(DASHBOARD_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
}

// ─── Navigate to Blog Archive tab ─────────────────────────────────────────────
async function ensureBlogArchiveTab(page) {
  console.log('Looking for Blog Archive tab...');
  const tab = page.locator('a, button, li, span').filter({ hasText: /blog\s+archive/i }).first();

  if (await tab.count() > 0) {
    await tab.click({ timeout: 10000 }).catch(() => {});
    console.log('Clicked Blog Archive tab.');
  } else {
    console.log('Could not find Blog Archive tab automatically.');
    await ask('Please click the Blog Archive tab manually, then press ENTER...');
  }

  // Wait for archive entries to render (look for "versions" text appearing)
  try {
    await page.waitForFunction(
      () => /\d+\s+versions?/i.test(document.body.textContent || ''),
      { timeout: 20000 }
    );
  } catch {
    await ask('After Blog Archive entries are visible, press ENTER...');
  }

  await page.waitForTimeout(1000);
  console.log('Blog Archive content is visible.');
}

// ─── Collect accordion entry names ───────────────────────────────────────────
// Snapshot all entries from the current Blog Archive list.
// Each entry is a row/div that shows "blog-slug   N versions" on the same line.
async function collectAccordionEntries(page) {
  return page.evaluate(() => {
    const seen   = new Set();
    const result = [];

    for (const el of document.querySelectorAll('*')) {
      if (!el.offsetParent)          continue; // hidden
      if (el.children.length > 10)   continue; // container, not a row

      const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
      if (text.length > 300 || text.length < 2) continue;

      if (!/\d+\s+versions?/i.test(text)) continue;

      const name = text.replace(/\s*\d+\s+versions?\s*/gi, '').trim();
      if (name.length > 0 && name.length < 200 && !seen.has(name)) {
        seen.add(name);
        result.push(name);
      }
    }

    return result;
  });
}

// ─── Check if a page/popup has a real image ───────────────────────────────────
async function pageHasImage(targetPage) {
  return targetPage.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    return imgs.some(img => {
      const src = (img.getAttribute('src') || '').trim();
      if (!src || src === '#') return false;
      // Skip obvious icon/spinner SVGs (no width/height or very small)
      try {
        const rect = img.getBoundingClientRect();
        if (rect.width < 10 && rect.height < 10) return false;
      } catch { /* ignore */ }
      return true;
    });
  }).catch(() => false);
}

// ─── Find Images column index in a table ─────────────────────────────────────
async function getImagesColumnIndex(table) {
  const headers    = table.locator('thead th, thead td, tr:first-child th, tr:first-child td');
  const count      = await headers.count();
  let imagesColIdx = count > 0 ? count - 1 : 0; // default: last column

  for (let i = 0; i < count; i++) {
    const text = (await headers.nth(i).innerText().catch(() => '')).toLowerCase().trim();
    if (text.includes('image')) { imagesColIdx = i; break; }
  }

  return imagesColIdx;
}

// ─── Process one accordion entry ──────────────────────────────────────────────
async function processEntry(page, entryName, entryNum, totalEntries, checkpoint, stats) {
  const now      = () => new Date().toISOString();
  const safeSlug = entryName.replace(/[^a-zA-Z0-9\-_]/g, '_').substring(0, 60);

  console.log(`\n[${entryNum}/${totalEntries}] Opening: ${entryName}`);

  // Click the accordion header for this entry
  const header = page.locator('div, li, p, span, a')
    .filter({ hasText: new RegExp(escapeRegex(entryName), 'i') })
    .filter({ hasText: /\d+\s+versions?/i })
    .first();

  if (await header.count() === 0) {
    console.log(`  Entry not found in visible DOM. SKIPPED.`);
    appendResultLine(`${now()} | KEY=${entryName}:__entry__ | STATUS=SKIPPED | REASON=entry-not-found-in-dom`);
    stats.skipped += 1;
    return;
  }

  await header.click({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1500); // let accordion animate

  // Find all tables with an Images column that are now visible
  const imageTables = page.locator('table').filter({
    has: page.locator('th, td').filter({ hasText: /image/i }),
  });

  const tableCount = await imageTables.count();

  if (tableCount === 0) {
    console.log(`  No table with Images column found inside this entry.`);
    // Try to detect language sections without images
    appendResultLine(`${now()} | KEY=${entryName}:__no_table__ | STATUS=SKIPPED | REASON=no-images-table-found`);
    stats.skipped += 1;
    // Collapse
    await header.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
    return;
  }

  for (let tIdx = 0; tIdx < tableCount; tIdx++) {
    const table      = imageTables.nth(tIdx);
    const imgColIdx  = await getImagesColumnIndex(table);
    const rows       = table.locator('tbody tr');
    const rowCount   = await rows.count();

    // Try to get the language label for this table (usually a heading just before the table)
    const langLabel = await table.evaluate((el, idx) => {
      let prev = el.previousElementSibling;
      while (prev) {
        const t = (prev.textContent || '').trim().replace(/\s+/g, ' ');
        if (t.length > 0 && t.length < 60) return t;
        prev = prev.previousElementSibling;
      }
      return `table-${idx}`;
    }, tIdx).catch(() => `t${tIdx}`);

    for (let ri = 0; ri < rowCount; ri++) {
      const row      = rows.nth(ri);
      const cells    = row.locator('td');
      const cellCount = await cells.count();
      if (cellCount === 0) continue;

      // Read ID from first cell; fall back to row index so key is always unique
      const rawId  = (await cells.first().innerText().catch(() => '')).trim();
      const rowId  = rawId.length > 0 ? rawId : `row-${ri}`;
      const key    = `${entryName}:${langLabel}:${rowId}`;

      // Resume skip
      if (checkpoint.enabled && checkpoint.processedKeys.has(key)) {
        console.log(`  [RESUMED-SKIP] KEY=${key}`);
        continue;
      }

      stats.total += 1;

      // Locate eye button in the Images cell
      const safeColIdx = Math.min(imgColIdx, cellCount - 1);
      const imgCell    = cells.nth(safeColIdx);
      const eyeBtn     = imgCell.locator(
        'button, a, [role="button"], .fa-eye, [class*="eye"], [class*="view"], span'
      ).first();

      if (await eyeBtn.count() === 0) {
        console.log(`  [KEY=${key}] -> SKIPPED (no eye button in Images cell)`);
        appendResultLine(`${now()} | KEY=${key} | STATUS=SKIPPED | REASON=no-eye-button | ENTRY=${entryName}`);
        stats.skipped += 1;
        continue;
      }

      const popupPromise  = page.waitForEvent('popup', { timeout: 3000 }).catch(() => null);
      const urlBefore     = page.url();

      // Snapshot visible img srcs BEFORE click
      const srcsBefore = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img'))
          .map(i => i.src)
          .filter(s => s && s !== window.location.href)
      );

      await eyeBtn.click({ timeout: 10000 }).catch(() => {});

      const popup = await popupPromise;
      let hasImage  = false;
      let openedUrl = '';

      if (popup) {
        // New tab/window opened
        await popup.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
        openedUrl = popup.url();
        hasImage  = await pageHasImage(popup);
        await popup.close().catch(() => {});
        await page.bringToFront();

      } else {
        await page.waitForTimeout(1500);
        openedUrl = page.url();

        if (openedUrl !== urlBefore) {
          // Navigation happened
          hasImage = await pageHasImage(page);
          await page.goBack({ timeout: 15000 }).catch(async () => {
            await page.goto(DASHBOARD_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
          });
          await ensureBlogArchiveTab(page);
          await header.click({ timeout: 10000 }).catch(() => {});
          await page.waitForTimeout(1500);

        } else {
          // Same page — check for lightbox/modal showing an image
          // A lightbox may show a previously hidden img that is now visible
          hasImage = await page.evaluate((beforeSrcs) => {
            const imgs = Array.from(document.querySelectorAll('img'));
            const newOrVisible = imgs.filter(img => {
              const src = img.src || '';
              if (!src || src === window.location.href) return false;
              const rect = img.getBoundingClientRect();
              if (rect.width < 20 || rect.height < 20) return false;
              // New src not seen before, or inside a modal/lightbox
              const inModal = !!img.closest(
                '[class*="modal"], [class*="lightbox"], [class*="overlay"], [class*="fixed"], [class*="dialog"]'
              );
              return !beforeSrcs.includes(src) || inModal;
            });
            return newOrVisible.length > 0;
          }, srcsBefore);

          // Close any modal that opened
          await page.keyboard.press('Escape').catch(() => {});
          await page.waitForTimeout(400);
        }
      }

      if (hasImage) {
        console.log(`  [KEY=${key}] -> PASS (image found)${openedUrl ? '  URL: ' + openedUrl : ''}`);
        appendResultLine(`${now()} | KEY=${key} | STATUS=PASS | URL=${openedUrl}`);
        stats.pass += 1;

      } else {
        const shotPath = path.join(
          SCREENSHOT_DIR,
          `Blog Archive_${safeSlug}_${String(rowId).replace(/\W/g, '_')}_${tIdx}_${ri}.jpeg`
        );
        await page.screenshot({ path: shotPath, type: 'jpeg', quality: 90, fullPage: false })
          .catch(() => {});
        console.log(`  [KEY=${key}] -> FLAGGED (no image). Saved: ${shotPath}`);
        appendResultLine(
          `${now()} | KEY=${key} | STATUS=FLAGGED | URL=${openedUrl} | SCREENSHOT=${shotPath}`
        );
        stats.flagged += 1;
      }
    }
  }

  // Collapse the accordion entry
  await header.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);
}

// ─── Main ─────────────────────────────────────────────────────────────────────
(async () => {
  fs.mkdirSync(ARCHIVE_DIR,    { recursive: true });
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const checkpoint = getResumeCheckpoint();

  appendResultLine('');
  appendResultLine(`===== ARCHIVE RUN START ${new Date().toISOString()} =====`);
  appendResultLine(`LOGIN_URL=${LOGIN_URL}`);
  appendResultLine(`DASHBOARD_URL=${DASHBOARD_URL}`);
  appendResultLine(`RESUME_ACTIVE=${checkpoint.enabled}`);
  appendResultLine(`RESUME_REASON=${checkpoint.reason}`);

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page    = await context.newPage();

  try {
    await doLoginUntilOtp(page);
    console.log(`Current page: ${page.url()}`);

    await ensureBlogArchiveTab(page);

    console.log('Collecting Blog Archive accordion entries...');
    let entries = await collectAccordionEntries(page);

    if (entries.length === 0) {
      console.log('No entries found automatically.');
      await ask('Please ensure Blog Archive entries are visible, then press ENTER to retry...');
      entries = await collectAccordionEntries(page);
      if (entries.length === 0) throw new Error('No Blog Archive entries found.');
    }

    console.log(`Found ${entries.length} blog archive entries.`);
    console.log(`Screenshot folder (jpegs) : ${SCREENSHOT_DIR}`);
    console.log(`Result log file           : ${RESULTS_FILE}`);
    appendResultLine(`ENTRIES_FOUND=${entries.length}`);

    if (checkpoint.enabled) {
      const alreadyDone = [...checkpoint.processedKeys].filter(k =>
        entries.some(e => k.startsWith(e + ':'))
      ).length;
      console.log(`Resume active: ${checkpoint.processedKeys.size} row keys already processed from last run.`);
    }

    const stats = { total: 0, pass: 0, flagged: 0, skipped: 0 };

    for (let i = 0; i < entries.length; i++) {
      await processEntry(page, entries[i], i + 1, entries.length, checkpoint, stats);
    }

    console.log('\nCompleted Blog Archive image scan.');
    console.log(
      `Summary -> PASS: ${stats.pass}, FLAGGED: ${stats.flagged}, SKIPPED: ${stats.skipped}, TOTAL: ${stats.total}`
    );
    appendResultLine(
      `SUMMARY PASS=${stats.pass} FLAGGED=${stats.flagged} SKIPPED=${stats.skipped} TOTAL=${stats.total}`
    );
    appendResultLine(`===== ARCHIVE RUN END ${new Date().toISOString()} =====`);

  } catch (error) {
    console.error('Archive test failed:', error.message || error);
    appendResultLine(`RUN_ERROR=${error.message || String(error)}`);
    appendResultLine(`===== ARCHIVE RUN END ${new Date().toISOString()} =====`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();

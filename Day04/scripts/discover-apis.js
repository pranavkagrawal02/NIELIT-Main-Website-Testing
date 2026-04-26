/*
 * Day04 - API discovery crawler (NIELIT admin + main site).
 *
 * Flow:
 *   1. Opens Chromium at the target login page (adminLogin for admin).
 *   2. You type username + password + OTP manually in the browser.
 *   3. Come back to this terminal and press ENTER.
 *   4. The script then walks every in-app navigation link it can find,
 *      waits for network idle on each page, and appends every unique
 *      XHR / fetch call to APIs/<app>-apis.txt together with the page
 *      that triggered it (= the "section").
 *   5. Press Ctrl+C (or close the browser) when done.
 *
 * Usage:
 *   node Day04/scripts/discover-apis.js --app=adminDashboard
 *   node Day04/scripts/discover-apis.js --app=mainWebsite
 *
 * Options:
 *   --max=N        max number of nav links to visit (default 200)
 *   --manual       skip auto-walk, only capture while you click manually
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');
const { CONFIG, APIS_DIR, ensureDir, appendLine, nowIso } = require('./common');

function parseArgs(argv) {
  const out = { app: 'adminDashboard', max: 200, manual: false };
  for (const a of argv.slice(2)) {
    if (a.startsWith('--app=')) out.app = a.split('=')[1];
    else if (a.startsWith('--max=')) out.max = Number(a.split('=')[1]) || 200;
    else if (a === '--manual') out.manual = true;
  }
  return out;
}

function waitForEnter(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, () => { rl.close(); resolve(); });
  });
}

function shortBody(text, max = 300) {
  if (!text) return '-';
  const oneLine = String(text).replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? oneLine.slice(0, max) + '...' : oneLine;
}

function sectionFromUrl(url) {
  try {
    const u = new URL(url);
    const seg = u.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    if (!seg.length) return 'home';
    return seg.slice(0, 2).join('/'); // e.g. admin/users
  } catch {
    return 'unknown';
  }
}

function attachCapture(page, outFile, seen, currentSectionRef) {
  page.on('requestfinished', async (request) => {
    try {
      const type = request.resourceType();
      if (type !== 'xhr' && type !== 'fetch') return;

      const url = request.url();
      const method = request.method();
      const key = `${method} ${url}`;
      if (seen.has(key)) return;
      seen.add(key);

      const response = await request.response();
      const status = response ? response.status() : 'no-response';
      const reqBody = shortBody(request.postData() || '');
      let respBody = '-';
      try { if (response) respBody = shortBody(await response.text()); }
      catch { respBody = '<unavailable>'; }

      const block = [
        `## Section: ${currentSectionRef.value}`,
        `- ${method} ${url}   -> ${status}`,
        `    Trigger    : page=${page.url()}`,
        `    Req  body  : ${reqBody}`,
        `    Resp body  : ${respBody}`,
        '',
      ].join('\n');
      appendLine(outFile, block);
      process.stdout.write(`  [${status}] ${method} ${url}\n`);
    } catch (err) {
      appendLine(outFile, `# capture error: ${err.message}`);
    }
  });
}

async function collectNavLinks(page, baseOrigin) {
  // Gather anchor hrefs inside the app that look like navigation (not logout/delete).
  return await page.evaluate((origin) => {
    const bad = /(logout|sign\s*out|delete|remove|logoff)/i;
    const links = Array.from(document.querySelectorAll('a[href]'));
    const out = new Set();
    for (const a of links) {
      const href = a.href;
      const text = (a.textContent || '').trim();
      if (!href) continue;
      if (!href.startsWith(origin)) continue;
      if (bad.test(text) || bad.test(href)) continue;
      if (href.includes('#')) continue;
      out.add(href);
    }
    return Array.from(out);
  }, baseOrigin);
}

async function main() {
  const { app, max, manual } = parseArgs(process.argv);
  const target = CONFIG[app];
  if (!target) {
    console.error(`Unknown app "${app}". Use --app=mainWebsite or --app=adminDashboard.`);
    process.exit(1);
  }

  ensureDir(APIS_DIR);
  const outFile = path.join(APIS_DIR, `${app}-apis.txt`);
  appendLine(outFile, `\n# --- Discovery session ${nowIso()} (${app}) ---`);

  const seen = new Set();
  const currentSection = { value: 'login' };

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  attachCapture(page, outFile, seen, currentSection);

  const startUrl = target.loginUrl || target.baseUrl;
  console.log(`[discover] opening ${startUrl}`);
  await page.goto(startUrl).catch((e) => console.warn('[discover] goto failed:', e.message));

  // Auto-fill username + password if provided; user still enters OTP.
  if (target.username && target.password) {
    try {
      const userSel = [
        'input[name="username" i]',
        'input[name="userName" i]',
        'input[name="user" i]',
        'input[name="email" i]',
        'input[id*="user" i]',
        'input[placeholder*="user" i]',
      ].join(', ');
      const passSel = 'input[type="password"]';
      await page.waitForSelector(userSel, { timeout: 10000 }).catch(() => {});
      await page.locator(userSel).first().fill(target.username).catch(() => {});
      await page.locator(passSel).first().fill(target.password).catch(() => {});
      console.log('[discover] username + password auto-filled. Click Login and enter OTP in the browser.');
    } catch (e) {
      console.warn('[discover] auto-fill skipped:', e.message);
    }
  }

  console.log('\n[discover] >>> Submit login, then complete OTP in the browser.');
  console.log('[discover] >>> When you are on the dashboard, come back here and press ENTER.\n');
  await waitForEnter('Press ENTER after login + OTP is complete... ');

  currentSection.value = sectionFromUrl(page.url());
  console.log(`[discover] post-login URL: ${page.url()} (section="${currentSection.value}")`);

  if (manual) {
    console.log('[discover] --manual mode: click through the app yourself. Close the browser when done.');
  } else {
    const origin = new URL(page.url()).origin;
    const queue = await collectNavLinks(page, origin);
    const visited = new Set([page.url()]);
    console.log(`[discover] initial nav links found: ${queue.length}`);

    let count = 0;
    while (queue.length && count < max) {
      const nextUrl = queue.shift();
      if (visited.has(nextUrl)) continue;
      visited.add(nextUrl);
      count++;

      currentSection.value = sectionFromUrl(nextUrl);
      console.log(`\n[discover] (${count}) visiting ${nextUrl}`);
      try {
        await page.goto(nextUrl, { waitUntil: 'networkidle', timeout: 20000 });
      } catch (e) {
        console.warn(`[discover]   goto warn: ${e.message}`);
        continue;
      }

      try {
        const more = await collectNavLinks(page, origin);
        for (const m of more) {
          if (!visited.has(m) && !queue.includes(m)) queue.push(m);
        }
      } catch {}
    }
    console.log(`\n[discover] auto-walk done. Pages visited: ${count}. Unique APIs: ${seen.size}`);
    console.log('[discover] browser will stay open for manual clicks. Close it (or Ctrl+C) when done.');
  }

  await new Promise((resolve) => {
    browser.on('disconnected', resolve);
    process.on('SIGINT', resolve);
  });

  appendLine(outFile, `# --- session ended ${nowIso()} (unique calls: ${seen.size}) ---\n`);
  try { await browser.close(); } catch {}
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

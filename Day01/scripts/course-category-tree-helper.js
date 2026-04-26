const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');

const DEFAULTS = {
  loginUrl: process.env.LOGIN_URL || 'https://uat.nielit.gov.in/adminLogin',
  dashboardUrl: process.env.DASHBOARD_URL || 'https://uat.nielit.gov.in/Dashboard',
  username: process.env.LOGIN_USERNAME || 'Pranav',
  password: process.env.LOGIN_PASSWORD || 'nielit@123456',
  headless: (process.env.HEADLESS || 'false').toLowerCase() === 'true',
};

function parseArgs(argv) {
  const options = {
    jsonOut: '',
    loginUrl: DEFAULTS.loginUrl,
    dashboardUrl: DEFAULTS.dashboardUrl,
    username: DEFAULTS.username,
    password: DEFAULTS.password,
    headless: DEFAULTS.headless,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json-out') options.jsonOut = argv[i + 1] || '';
    if (arg === '--login-url') options.loginUrl = argv[i + 1] || options.loginUrl;
    if (arg === '--dashboard-url') options.dashboardUrl = argv[i + 1] || options.dashboardUrl;
    if (arg === '--username') options.username = argv[i + 1] || options.username;
    if (arg === '--password') options.password = argv[i + 1] || options.password;
    if (arg === '--headless') {
      options.headless = ((argv[i + 1] || 'false').toLowerCase() === 'true');
    }
  }

  if (!options.jsonOut) {
    throw new Error('Missing required argument: --json-out <path>');
  }

  return options;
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

function normalizeOptionText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function isMeaningfulOption(text) {
  const value = normalizeOptionText(text).toLowerCase();
  if (!value) return false;

  const ignored = new Set([
    'all',
    'select',
    'select course',
    'select category',
    'select course category',
    '--select--',
    'choose',
  ]);

  return !ignored.has(value);
}

async function doLoginUntilOtp(page, options) {
  await page.goto(options.loginUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log(`Opened login page: ${page.url()}`);

  const usernameInput = page
    .locator('input[type="text"], input[name*="user" i], input[id*="user" i], input[placeholder*="user" i]')
    .first();
  const passwordInput = page
    .locator('input[type="password"], input[name*="pass" i], input[id*="pass" i], input[placeholder*="pass" i]')
    .first();

  await usernameInput.waitFor({ state: 'visible', timeout: 20000 });
  await passwordInput.waitFor({ state: 'visible', timeout: 20000 });

  await usernameInput.fill(options.username);
  await passwordInput.fill(options.password);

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

  console.log('Credentials submitted. Complete OTP in the browser.');
  await ask('After OTP is completed and the dashboard is open, press ENTER to continue...');

  if (!/dashboard/i.test(page.url())) {
    await page.goto(options.dashboardUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
}

async function clickCourseTabIfAvailable(page) {
  const tab = page.locator('a, button').filter({ hasText: /^course$/i }).first();
  if ((await tab.count()) > 0) {
    console.log('Course tab found. Opening Course tab...');
    await tab.click({ timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1200);
  }
}

async function inspectVisibleSelects(page) {
  return page.evaluate(() => {
    const compact = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const selects = Array.from(document.querySelectorAll('select'));

    return selects.map((select, index) => {
      const contexts = [];
      const rect = select.getBoundingClientRect();
      let node = select.parentElement;

      if (select.previousElementSibling) {
        contexts.push(select.previousElementSibling.innerText || select.previousElementSibling.textContent || '');
      }

      for (let depth = 0; node && depth < 4; depth += 1) {
        contexts.push(node.innerText || node.textContent || '');
        node = node.parentElement;
      }

      return {
        index,
        name: compact(select.getAttribute('name')),
        id: compact(select.getAttribute('id')),
        className: compact(select.getAttribute('class')),
        context: compact(contexts.join(' | ')),
        visible: rect.width > 0 && rect.height > 0,
      };
    });
  });
}

function chooseSelectIndexes(descriptors) {
  const visible = descriptors.filter((item) => item.visible);
  const category = visible.find((item) => {
    const haystack = `${item.name} ${item.id} ${item.className} ${item.context}`.toLowerCase();
    return haystack.includes('course category');
  });

  const course = visible.find((item) => {
    const haystack = `${item.name} ${item.id} ${item.className} ${item.context}`.toLowerCase();
    return haystack.includes('course') && !haystack.includes('course category');
  });

  return {
    categoryIndex: category ? category.index : null,
    courseIndex: course ? course.index : null,
    descriptors: visible,
  };
}

async function ensureCourseFilters(page) {
  await clickCourseTabIfAvailable(page);

  let selection = chooseSelectIndexes(await inspectVisibleSelects(page));
  if (selection.categoryIndex !== null && selection.courseIndex !== null) {
    return selection;
  }

  console.log('Could not detect Course filters automatically.');
  console.log('Visible select diagnostics:');
  for (const item of selection.descriptors) {
    console.log(`  [${item.index}] name="${item.name}" id="${item.id}" context="${item.context}"`);
  }

  await ask('Please open the Course tab so Course Category and Course dropdowns are visible, then press ENTER...');
  await page.waitForTimeout(1000);

  selection = chooseSelectIndexes(await inspectVisibleSelects(page));
  if (selection.categoryIndex === null || selection.courseIndex === null) {
    throw new Error('Could not detect Course Category and Course dropdowns on the page.');
  }

  return selection;
}

async function readSelectOptions(selectLocator) {
  await selectLocator.waitFor({ state: 'visible', timeout: 15000 });
  return selectLocator.locator('option').evaluateAll((options) => {
    return options.map((option, index) => ({
      index,
      value: option.value || '',
      text: (option.textContent || '').replace(/\s+/g, ' ').trim(),
      disabled: option.disabled,
      selected: option.selected,
    }));
  });
}

function signatureForOptions(options) {
  return options.map((item) => `${item.value}::${item.text}`).join('|');
}

async function waitForCourseOptionsToSettle(page, courseSelect, previousSignature) {
  const start = Date.now();
  let latest = [];

  while ((Date.now() - start) < 12000) {
    await page.waitForTimeout(350);
    latest = await readSelectOptions(courseSelect);
    const latestSignature = signatureForOptions(latest);

    if (latestSignature !== previousSignature) {
      await page.waitForTimeout(500);
      latest = await readSelectOptions(courseSelect);
      return latest;
    }
  }

  return latest.length > 0 ? latest : await readSelectOptions(courseSelect);
}

async function collectCourseTree(page, selection) {
  const categorySelect = page.locator('select').nth(selection.categoryIndex);
  const courseSelect = page.locator('select').nth(selection.courseIndex);

  const categoryOptions = await readSelectOptions(categorySelect);
  const categoryMap = new Map();
  const allCourses = new Set();

  console.log(`Detected ${categoryOptions.length} category dropdown options.`);

  for (const option of categoryOptions) {
    const categoryName = normalizeOptionText(option.text);
    if (option.disabled || !isMeaningfulOption(categoryName)) {
      continue;
    }

    console.log(`Reading courses for category: ${categoryName}`);
    const beforeOptions = await readSelectOptions(courseSelect);
    const beforeSignature = signatureForOptions(beforeOptions);

    if (option.value) {
      await categorySelect.selectOption(option.value);
    } else {
      await categorySelect.selectOption({ index: option.index });
    }

    const updatedCourseOptions = await waitForCourseOptionsToSettle(page, courseSelect, beforeSignature);
    const courses = updatedCourseOptions
      .map((item) => normalizeOptionText(item.text))
      .filter((item) => !item.startsWith('Select'))
      .filter(isMeaningfulOption);

    const uniqueCourses = Array.from(new Set(courses)).sort((a, b) => a.localeCompare(b));
    categoryMap.set(categoryName, uniqueCourses);

    for (const courseName of uniqueCourses) {
      allCourses.add(courseName);
    }
  }

  return {
    allCourses: Array.from(allCourses).sort((a, b) => a.localeCompare(b)),
    categoryTree: Array.from(categoryMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([category, courses]) => ({ category, courses })),
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(options.jsonOut), { recursive: true });

  const browser = await chromium.launch({ headless: options.headless });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();

  try {
    await doLoginUntilOtp(page, options);
    const selection = await ensureCourseFilters(page);
    const data = await collectCourseTree(page, selection);

    const payload = {
      generatedAt: new Date().toISOString(),
      loginUrl: options.loginUrl,
      dashboardUrl: options.dashboardUrl,
      allCourses: data.allCourses,
      categoryTree: data.categoryTree,
    };

    fs.writeFileSync(options.jsonOut, JSON.stringify(payload, null, 2), 'utf8');

    console.log('');
    console.log(`All courses found: ${payload.allCourses.length}`);
    console.log(`Categories found: ${payload.categoryTree.length}`);
    console.log(`JSON output: ${options.jsonOut}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(`Course tree helper failed: ${error.message || String(error)}`);
  process.exitCode = 1;
});

const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');

const scriptDir = __dirname;

const SUITES = {
  eye: path.join(scriptDir, 'blog-management-eye-test.js'),
  edit: path.join(scriptDir, 'blog-management-edit-test.js'),
  archive: path.join(scriptDir, 'blog-archive-image-test.js'),
};

const IMAGES_ROOT = path.join(process.cwd(), 'images');

const SUITE_OUTPUTS = {
  eye: {
    dir: path.join(IMAGES_ROOT, 'eye'),
    resultsFile: 'blog-management-results.txt',
  },
  edit: {
    dir: path.join(IMAGES_ROOT, 'edit'),
    resultsFile: 'blog-management-edit-results.txt',
  },
  archive: {
    dir: path.join(IMAGES_ROOT, 'archive'),
    resultsFile: 'blog-archive-image-results.txt',
  },
};

function parseSuites(argv) {
  const arg = argv.find((item) => item.startsWith('--suite='));
  if (!arg) {
    return ['eye', 'edit', 'archive'];
  }

  const requested = arg
    .replace('--suite=', '')
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);

  if (requested.length === 0) {
    throw new Error('No valid suites passed in --suite. Use eye,edit,archive');
  }

  const invalid = requested.filter((name) => !SUITES[name]);
  if (invalid.length > 0) {
    throw new Error(`Invalid suite name(s): ${invalid.join(', ')}`);
  }

  return requested;
}

function runNodeScript(scriptPath, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      stdio: 'inherit',
      env: { ...process.env, ...extraEnv },
      cwd: process.cwd(),
    });

    child.on('error', (err) => reject(err));

    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`Script failed with exit code ${code}: ${scriptPath}`));
    });
  });
}

function ensureSuiteFolders() {
  fs.mkdirSync(IMAGES_ROOT, { recursive: true });

  for (const output of Object.values(SUITE_OUTPUTS)) {
    fs.mkdirSync(output.dir, { recursive: true });
  }
}

(async () => {
  const startedAt = new Date();
  console.log('===== COMBINED BLOG TEST RUN START =====');
  console.log(`Started: ${startedAt.toISOString()}`);

  ensureSuiteFolders();
  console.log(`Output root: ${IMAGES_ROOT}`);

  let suitesToRun;
  try {
    suitesToRun = parseSuites(process.argv.slice(2));
  } catch (err) {
    console.error(`Argument error: ${err.message || String(err)}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Suites: ${suitesToRun.join(', ')}`);
  console.log('Tip: use --suite=eye,edit or --suite=archive to run selected suites only.');

  let passed = 0;

  for (const suite of suitesToRun) {
    const scriptPath = SUITES[suite];
    const suiteStart = new Date();
    const outputConfig = SUITE_OUTPUTS[suite];
    const suiteResultsPath = path.join(outputConfig.dir, outputConfig.resultsFile);

    console.log('');
    console.log(`----- START SUITE: ${suite.toUpperCase()} -----`);
    console.log(`Script: ${scriptPath}`);
    console.log(`Output folder: ${outputConfig.dir}`);
    console.log(`Results file: ${suiteResultsPath}`);

    const childEnv = {
      OUTPUT_BASE_DIR: outputConfig.dir,
      RESULTS_FILE: suiteResultsPath,
    };

    if (suite === 'archive') {
      childEnv.OUTPUT_SCREENSHOT_DIR = outputConfig.dir;
    }

    try {
      await runNodeScript(scriptPath, childEnv);
      passed += 1;
      const suiteEnd = new Date();
      console.log(`----- END SUITE: ${suite.toUpperCase()} (PASS, ${((suiteEnd - suiteStart) / 1000).toFixed(1)}s) -----`);
    } catch (err) {
      const suiteEnd = new Date();
      console.error(`----- END SUITE: ${suite.toUpperCase()} (FAIL, ${((suiteEnd - suiteStart) / 1000).toFixed(1)}s) -----`);
      console.error(err.message || String(err));
      console.error('Stopping combined run because one suite failed.');
      process.exitCode = 1;
      break;
    }
  }

  const finishedAt = new Date();
  console.log('');
  console.log('===== COMBINED BLOG TEST RUN END =====');
  console.log(`Finished: ${finishedAt.toISOString()}`);
  console.log(`Summary: passed suites ${passed}/${suitesToRun.length}`);
})();

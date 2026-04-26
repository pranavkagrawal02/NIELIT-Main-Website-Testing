const fs = require('fs');
const path = require('path');

const DAY04_ROOT = path.resolve(__dirname, '..');
const APIS_DIR = path.join(DAY04_ROOT, 'APIs');

// Base configuration. Fill real credentials only if you want auto-fill;
// otherwise leave blank and type them in the browser during discovery.
const CONFIG = {
  mainWebsite: {
    baseUrl: 'http://172.16.100.114:80',
    loginUrl: 'http://172.16.100.114:80/',
    username: '',
    password: '',
  },
  adminDashboard: {
    baseUrl: 'http://172.16.100.114:80',
    loginUrl: 'http://172.16.100.114:80/adminLogin',
    username: 'Pranav',
    password: 'nielit@123456',
  },
};

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function appendLine(filePath, line) {
  ensureDir(path.dirname(filePath));
  fs.appendFileSync(filePath, line.endsWith('\n') ? line : line + '\n', 'utf8');
}

function nowIso() {
  return new Date().toISOString();
}

function phaseResultFile(phase, section) {
  const dir = path.join(DAY04_ROOT, phase, 'results');
  ensureDir(dir);
  return path.join(dir, `${section}.txt`);
}

function writeResult(phase, section, entry) {
  const file = phaseResultFile(phase, section);
  const block = [
    `=== ${section} - ${phase} - ${nowIso()} ===`,
    `Endpoint : ${entry.method} ${entry.path}`,
    `Test     : ${entry.test}`,
    `Expected : ${entry.expected}`,
    `Actual   : ${entry.actual}`,
    `Verdict  : ${entry.verdict}`,
    `Notes    : ${entry.notes || '-'}`,
    '---',
    '',
  ].join('\n');
  fs.appendFileSync(file, block, 'utf8');
}

module.exports = {
  CONFIG,
  DAY04_ROOT,
  APIS_DIR,
  ensureDir,
  appendLine,
  nowIso,
  phaseResultFile,
  writeResult,
};

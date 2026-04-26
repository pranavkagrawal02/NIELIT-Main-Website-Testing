// Utility to write test results to results folder
const fs = require('fs-extra');
const path = require('path');

function writeTestResult(section, phase, testName, status, details) {
  const resultsDir = path.join(__dirname, `../results/${section}`);
  fs.ensureDirSync(resultsDir);
  const file = path.join(resultsDir, `${phase}-results.txt`);
  const line = `[${new Date().toISOString()}] ${testName} | ${status} | ${details || ''}\n`;
  fs.appendFileSync(file, line);
}

module.exports = { writeTestResult };

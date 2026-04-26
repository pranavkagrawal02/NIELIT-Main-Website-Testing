// Utility to write test results to results folder
const fs = require('fs-extra');
const path = require('path');


function writeTestResult(section, phase, testName, status, details) {
  const resultsDir = path.join(__dirname, `../results/${section}`);
  fs.ensureDirSync(resultsDir);
  const file = path.join(resultsDir, `${phase}-results.txt`);
  const line = `[${new Date().toISOString()}] ${testName} | ${status} | ${details || ''}\n`;
  fs.appendFileSync(file, line);

  // Also append to the global summary file for Advance phase
  if (phase === 'advance') {
    const summaryFile = path.join(__dirname, '../results/advance-results.txt');
    const summaryLine = `[${new Date().toISOString()}] [${section}] ${testName} | ${status} | ${details || ''}\n`;
    fs.appendFileSync(summaryFile, summaryLine);
  }
}

module.exports = { writeTestResult };

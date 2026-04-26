// Day05/run-all-tests.js
// This script will scan all subfolders in Day05, find scripts, and execute them automatically.
// Place your test scripts (e.g., .js, .py) in folders like "File Upload Testing", "Script Upload Testing", etc.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const DAY05_DIR = __dirname;

function isScript(file) {
  return file.endsWith('.js') || file.endsWith('.py');
}

function runScript(scriptPath, folderPath) {
  const ext = path.extname(scriptPath);
  const scriptName = path.basename(scriptPath);
  let output = '';
  let error = null;
  try {
    if (ext === '.js') {
      console.log(`Running JS: ${scriptName}`);
      output = execSync(`node "${scriptPath}"`, { encoding: 'utf8' });
    } else if (ext === '.py') {
      console.log(`Running Python: ${scriptName}`);
      output = execSync(`python "${scriptPath}"`, { encoding: 'utf8' });
    } else {
      output = `Skipping unsupported file: ${scriptName}\n`;
    }
  } catch (err) {
    error = err;
    output += `Error running ${scriptName}: ${err.message}\n`;
    if (err.stdout) output += err.stdout;
    if (err.stderr) output += err.stderr;
  }
  // Append output to results.txt in the folder
  const resultsPath = path.join(folderPath, 'results.txt');
  const log = `---\n[${new Date().toISOString()}] ${scriptName}\n${output}\n`;
  fs.appendFileSync(resultsPath, log);
}

function runAllTests() {
  const folders = fs.readdirSync(DAY05_DIR, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory() && !dirent.name.startsWith('.'))
    .map(dirent => dirent.name);

  folders.forEach(folder => {
    const folderPath = path.join(DAY05_DIR, folder);
    const files = fs.readdirSync(folderPath);
    files.forEach(file => {
      if (isScript(file)) {
        runScript(path.join(folderPath, file), folderPath);
      }
    });
  });
}

runAllTests();

#!/usr/bin/env node
/**
 * Cross-platform i18n compile script.
 * Compiles all JSON message files in src/i18n/messages/ using formatjs.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { brandMessages } = require('./clipnote-brand');

const projectDir = path.join(__dirname, '..');
const formatjs = require.resolve('@formatjs/cli/bin/formatjs');
const messagesDir = path.join(projectDir, 'src', 'i18n', 'messages');
const compiledDir = path.join(projectDir, 'src', 'i18n', 'compiled');

fs.mkdirSync(compiledDir, { recursive: true });

const files = fs.readdirSync(messagesDir).filter((f) => f.endsWith('.json'));
const brandedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipnote-i18n-'));

for (const file of files) {
  const locale = path.basename(file, '.json');
  const source = JSON.parse(fs.readFileSync(path.join(messagesDir, file), 'utf8'));
  const brandedFile = path.join(brandedDir, file);
  fs.writeFileSync(brandedFile, JSON.stringify(brandMessages(source)));
  const inFile = brandedFile.split(path.sep).join('/');
  const outFile = path.join(compiledDir, `${locale}.json`);
  execFileSync(process.execPath, [formatjs, 'compile', inFile, '--out-file', outFile], {
    stdio: 'inherit',
    cwd: projectDir,
  });
}

fs.rmSync(brandedDir, { recursive: true, force: true });

#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const [,, thresholdsPath, ackPath, reportPath] = process.argv;
const t = JSON.parse(fs.readFileSync(thresholdsPath, 'utf8'));
const maxChangedFiles = Number(t.maxChangedFiles ?? 20);
const envChanged = process.env.CHANGED_FILES || '';
let files = envChanged.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
if (files.length === 0) {
  try {
    const inRepo = execSync('git rev-parse --is-inside-work-tree', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === 'true';
    if (inRepo) {
      files = execSync('git diff --name-only HEAD~1..HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    } else {
      files = [];
    }
  } catch {
    files = [];
  }
}
const over = files.length > maxChangedFiles;
let ackOk = false;
if (over && fs.existsSync(ackPath)) {
  const ack = JSON.parse(fs.readFileSync(ackPath, 'utf8'));
  ackOk = ack.approved === true && typeof ack.reason === 'string' && ack.reason.length > 0;
}
const pass = !over || ackOk;
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify({ changedFiles: files.length, maxChangedFiles, pass }, null, 2) + '\n');
if (!pass) {
  console.error('[radius-gate] FAIL: changed files exceed threshold and no valid ack');
  process.exit(1);
}
console.log('[radius-gate] PASS');

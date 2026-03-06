#!/usr/bin/env node
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const [,, ackPath] = process.argv;
const highRiskPrefixes = ['backend/src/modules/auth/', 'backend/src/main.ts', '.github/workflows/', '.gitlab-ci.yml'];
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
const hit = files.some((f) => highRiskPrefixes.some((p) => f.startsWith(p)));
if (!hit) {
  console.log('[risk-gate] PASS: no high-risk changed');
  process.exit(0);
}
if (!fs.existsSync(ackPath)) {
  console.error('[risk-gate] FAIL: missing risk ack');
  process.exit(1);
}
const ack = JSON.parse(fs.readFileSync(ackPath, 'utf8'));
if (ack.approved !== true || typeof ack.reason !== 'string' || ack.reason.length === 0) {
  console.error('[risk-gate] FAIL: invalid risk ack');
  process.exit(1);
}
console.log('[risk-gate] PASS');

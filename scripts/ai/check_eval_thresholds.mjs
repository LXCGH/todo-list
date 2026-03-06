#!/usr/bin/env node
import fs from 'node:fs';
const [,, thresholdsPath, metricsPath] = process.argv;
const t = JSON.parse(fs.readFileSync(thresholdsPath, 'utf8'));
const m = JSON.parse(fs.readFileSync(metricsPath, 'utf8'));
const minPassRate = Number(t.minPassRate ?? 0.8);
const minCriticalPassRate = Number(t.minCriticalPassRate ?? 1);
if ((m.passRate ?? 0) < minPassRate || (m.criticalPassRate ?? 0) < minCriticalPassRate) {
  console.error('[eval-gate] FAIL');
  process.exit(1);
}
console.log('[eval-gate] PASS');

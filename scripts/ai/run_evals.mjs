#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, datasetPath, outputPath] = process.argv;
const data = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
const cases = Array.isArray(data.cases) ? data.cases : [];
const total = cases.length;
const passed = cases.filter((c) => c.pass !== false).length;
const criticalCases = cases.filter((c) => c.critical);
const criticalPassed = criticalCases.filter((c) => c.pass !== false).length;
const metrics = {
  total,
  passed,
  failed: total - passed,
  passRate: total === 0 ? 1 : passed / total,
  criticalTotal: criticalCases.length,
  criticalPassed,
  criticalPassRate: criticalCases.length === 0 ? 1 : criticalPassed / criticalCases.length
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(metrics, null, 2) + '\n');
const casesOut = outputPath.replace(/latest-metrics\.json$/, 'latest-cases.json');
fs.writeFileSync(casesOut, JSON.stringify({ cases }, null, 2) + '\n');
console.log('[eval-run] summary:', passed + '/' + total, 'passed, critical', criticalPassed + '/' + criticalCases.length);

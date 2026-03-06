#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, tracesDir, mdOut, jsonOut] = process.argv;
let files = [];
if (fs.existsSync(tracesDir)) {
  files = fs.readdirSync(tracesDir).filter((f) => f.endsWith('.json') || f.endsWith('.jsonl'));
}
const summary = { generatedAt: new Date().toISOString(), traceFiles: files.length };
fs.mkdirSync(path.dirname(mdOut), { recursive: true });
fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
fs.writeFileSync(mdOut, '# Weekly Observability Report\n\n- trace files: ' + files.length + '\n');
fs.writeFileSync(jsonOut, JSON.stringify(summary, null, 2) + '\n');
console.log('[observe-weekly] done');

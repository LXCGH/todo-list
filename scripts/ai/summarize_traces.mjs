#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, tracesDir, outPath] = process.argv;
let files = [];
if (fs.existsSync(tracesDir)) {
  files = fs.readdirSync(tracesDir).filter((f) => f.endsWith('.json') || f.endsWith('.jsonl'));
}
const data = { generatedAt: new Date().toISOString(), traceFiles: files.length };
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n');
console.log('[observe] done');

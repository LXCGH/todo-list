#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, outFile = '.ai/ops/traces/agent-runs.jsonl', payload = '{}'] = process.argv;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
const line = JSON.stringify({ ts: new Date().toISOString(), ...JSON.parse(payload) }) + '\n';
fs.appendFileSync(outFile, line);
console.log('[trace-log] appended');

#!/usr/bin/env node
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const argv = process.argv.slice(2);
const cmd = argv[0] || 'help';
if (cmd === 'help' || cmd === '-h' || cmd === '--help') {
  console.log('Usage: ai-skill init [target] [--project-type auto|node|python|java|other] [--mode copy|hybrid|generate] [--wizard|--no-wizard]');
  process.exit(0);
}
if (cmd === 'version' || cmd === '-v' || cmd === '--version') {
  console.log('0.1.0');
  process.exit(0);
}
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const installerPath = path.join(scriptDir, 'install_ai_standards_skill.mjs');
const args = cmd === 'init' ? argv.slice(1) : argv;
const first = args[0];
const normalized = first && !first.startsWith('-') ? ['--target', first, ...args.slice(1)] : args;
const forwarded = cmd === 'init' ? ['init', ...normalized] : normalized;
const r = spawnSync(process.execPath, [installerPath, ...forwarded], { stdio: 'inherit' });
process.exit(r.status ?? 1);

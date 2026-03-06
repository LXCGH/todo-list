#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, sourceDir = '.ai/skills', targetDir = '.agents/skills'] = process.argv;
if (!fs.existsSync(sourceDir)) process.exit(0);
fs.mkdirSync(targetDir, { recursive: true });
for (const f of fs.readdirSync(sourceDir)) {
  if (!f.endsWith('.md')) continue;
  const name = f.replace(/\.md$/, '');
  const dst = path.join(targetDir, name, 'SKILL.md');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const body = fs.readFileSync(path.join(sourceDir, f), 'utf8');
  fs.writeFileSync(dst, '# Skill: ' + name + '\n\n' + body);
}
console.log('[sync-skills] done');

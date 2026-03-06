#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execSync } from 'node:child_process';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

function parseArgs(argv) {
  const args = {
    target: process.cwd(),
    force: false,
    dryRun: false,
    withGithub: true,
    withGitlab: true,
    updateGitignore: true,
    projectType: 'auto',
    mode: 'copy',
    projectName: '',
    projectDescription: '',
    projectStack: '',
    wizard: false,
    noWizard: false
  };

  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) {
      args.target = path.resolve(argv[i + 1]);
      i += 1;
      continue;
    }
    if (a === '--force') {
      args.force = true;
      continue;
    }
    if (a === '--dry-run') {
      args.dryRun = true;
      continue;
    }
    if (a === '--no-github') {
      args.withGithub = false;
      continue;
    }
    if (a === '--no-gitlab') {
      args.withGitlab = false;
      continue;
    }
    if (a === '--no-gitignore') {
      args.updateGitignore = false;
      continue;
    }
    if ((a === '--project-type' || a === '--type') && argv[i + 1]) {
      args.projectType = String(argv[i + 1]).trim().toLowerCase();
      i += 1;
      continue;
    }
    if (a === '--project-name' && argv[i + 1]) {
      args.projectName = String(argv[i + 1]).trim();
      i += 1;
      continue;
    }
    if (a === '--project-description' && argv[i + 1]) {
      args.projectDescription = String(argv[i + 1]).trim();
      i += 1;
      continue;
    }
    if (a === '--project-stack' && argv[i + 1]) {
      args.projectStack = String(argv[i + 1]).trim();
      i += 1;
      continue;
    }
    if (a === '--mode' && argv[i + 1]) {
      args.mode = String(argv[i + 1]).trim().toLowerCase();
      i += 1;
      continue;
    }
    if (a === '--generate') {
      args.mode = 'generate';
      continue;
    }
    if (a === '--wizard') {
      args.wizard = true;
      continue;
    }
    if (a === '--no-wizard') {
      args.noWizard = true;
      continue;
    }
    if (a === '--help' || a === '-h') {
      args.help = true;
      continue;
    }
  }

  return args;
}

function usage() {
  console.log([
    'Usage:',
    '  node scripts/ai/install_ai_standards_skill.mjs [options]',
    '  node scripts/ai/install_ai_standards_skill.mjs init [options]',
    '',
    'Options:',
    '  --target <dir>     Target project directory (default: cwd)',
    '  --force            Overwrite existing files',
    '  --dry-run          Print actions without writing files',
    '  --no-github        Skip .github files',
    '  --no-gitlab        Skip .gitlab-ci.yml and .gitlab templates',
    '  --no-gitignore     Do not auto-append gitignore entries',
    '  --project-type <t> Project type: auto | node | python | java | other',
    '  --project-name <n> Project display name',
    '  --project-description <d> Project short description',
    '  --project-stack <s> Stack text (infer type when possible)',
    '  --mode <m>         copy | hybrid | generate (default: copy)',
    '  --generate         Alias of --mode generate',
    '  --wizard           Start interactive init wizard',
    '  --no-wizard        Disable wizard for init command',
    '  -h, --help         Show this help'
  ].join('\n'));
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readTextIfExists(filePath) {
  if (!fs.existsSync(filePath)) return '';
  return fs.readFileSync(filePath, 'utf8');
}

function ensureDir(dirPath, dryRun) {
  if (dryRun) return;
  fs.mkdirSync(dirPath, { recursive: true });
}

function listFilesRecursively(dirPath) {
  const out = [];
  if (!fs.existsSync(dirPath)) return out;
  const queue = [dirPath];
  while (queue.length > 0) {
    const current = queue.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const e of entries) {
      const p = path.join(current, e.name);
      if (e.isDirectory()) {
        queue.push(p);
      } else if (e.isFile()) {
        out.push(p);
      }
    }
  }
  return out.sort();
}

function shouldInclude(filePath, args) {
  if (!args.withGithub && filePath.startsWith('.github/')) return false;
  if (!args.withGitlab && (filePath === '.gitlab-ci.yml' || filePath.startsWith('.gitlab/'))) return false;
  return true;
}

function copyOne(src, dst, { force, dryRun }) {
  if (!fs.existsSync(src)) {
    return { action: 'missing-source', src, dst };
  }

  const existedBefore = fs.existsSync(dst);

  if (fs.existsSync(dst) && !force) {
    return { action: 'skip-exists', src, dst };
  }

  if (!dryRun) {
    ensureDir(path.dirname(dst), false);
    fs.copyFileSync(src, dst);
    const mode = fs.statSync(src).mode;
    fs.chmodSync(dst, mode);
  }

  return { action: existedBefore && force ? 'overwrite' : 'write', src, dst };
}

function updateGitignore(targetRoot, entries, dryRun) {
  const filePath = path.join(targetRoot, '.gitignore');
  const marker = '# AI standards skill (auto)';
  let content = '';
  if (fs.existsSync(filePath)) {
    content = fs.readFileSync(filePath, 'utf8');
  }

  const lines = content.split(/\r?\n/);
  const existing = new Set(lines);
  const missing = entries.filter((e) => !existing.has(e));
  if (missing.length === 0) {
    return { updated: false, added: 0, filePath };
  }

  const appendLines = [];
  if (!content.includes(marker)) {
    appendLines.push('', marker);
  }
  appendLines.push(...missing);

  if (!dryRun) {
    const next = content.replace(/\s*$/, '') + '\n' + appendLines.join('\n') + '\n';
    fs.writeFileSync(filePath, next, 'utf8');
  }

  return { updated: true, added: missing.length, filePath };
}

function validateMode(mode) {
  const allowed = new Set(['copy', 'hybrid', 'generate']);
  if (!allowed.has(mode)) {
    throw new Error(`[ai-skill] unknown mode: ${mode}. allowed=copy,hybrid,generate`);
  }
}

function inferProjectTypeFromStack(stackText) {
  const s = String(stackText || '').trim().toLowerCase();
  if (!s) return null;
  if (s.includes('java') || s.includes('spring') || s.includes('maven') || s.includes('gradle') || s.includes('quarkus')) return 'java';
  if (s.includes('python') || s.includes('django') || s.includes('fastapi') || s.includes('flask') || s.includes('pytest')) return 'python';
  if (s.includes('node') || s.includes('nestjs') || s.includes('express') || s.includes('fastify') || s.includes('next') || s.includes('typescript') || s.includes('javascript')) return 'node';
  return null;
}

function defaultProjectName(targetDir) {
  const raw = path.basename(path.resolve(targetDir || process.cwd()));
  return raw && raw !== path.sep ? raw : 'new-project';
}

function withProjectDefaults(args) {
  const projectName = args.projectName?.trim() || defaultProjectName(args.target);
  const projectDescription = args.projectDescription?.trim() || `${projectName} AI 协作工程`;
  const projectStack = args.projectStack?.trim() || '';

  let projectType = args.projectType;
  let projectTypeDisplay = args.projectTypeDisplay?.trim() || projectType;

  if (projectType === 'other') {
    const inferred = inferProjectTypeFromStack(projectStack);
    projectType = inferred || 'node';
    projectTypeDisplay = projectTypeDisplay || (projectStack ? `other:${projectStack}` : 'other');
  } else if (projectType === 'auto' && projectStack) {
    const inferred = inferProjectTypeFromStack(projectStack);
    if (inferred) projectType = inferred;
  }

  return {
    ...args,
    projectName,
    projectDescription,
    projectStack,
    projectType,
    projectTypeDisplay
  };
}

async function runInitWizard(baseArgs) {
  const defaults = withProjectDefaults({
    ...baseArgs,
    mode: baseArgs.mode === 'copy' ? 'generate' : baseArgs.mode
  });

  if (!input.isTTY || !output.isTTY) {
    return defaults;
  }

  const rl = readline.createInterface({ input, output });
  const chooseFromOptions = async (label, options, defaultValue) => {
    const normalizedDefault = options.includes(defaultValue) ? defaultValue : options[0];
    const defaultIndex = Math.max(0, options.indexOf(normalizedDefault)) + 1;
    while (true) {
      console.log(`\n${label}`);
      options.forEach((opt, idx) => {
        console.log(`  ${idx + 1}) ${opt}`);
      });
      const answer = (await rl.question(`选择 [${defaultIndex}]: `)).trim().toLowerCase();
      if (!answer) return normalizedDefault;
      const byIndex = Number.parseInt(answer, 10);
      if (!Number.isNaN(byIndex) && byIndex >= 1 && byIndex <= options.length) {
        return options[byIndex - 1];
      }
      if (options.includes(answer)) {
        return answer;
      }
      console.log(`输入无效，请输入 1-${options.length} 或选项名。`);
    }
  };

  try {
    const targetAnswer = (await rl.question(`目标目录 [${defaults.target}]: `)).trim();
    const target = path.resolve(targetAnswer || defaults.target);

    const projectNameDefault = defaultProjectName(target);
    const nameAnswer = (await rl.question(`项目名称 [${defaults.projectName || projectNameDefault}]: `)).trim();
    const projectName = nameAnswer || defaults.projectName || projectNameDefault;

    const descAnswer = (await rl.question(`项目简介 [${defaults.projectDescription.replace(/\n/g, ' ')}]: `)).trim();
    const projectDescription = descAnswer || defaults.projectDescription;

    const typeDefault = ['auto', 'node', 'python', 'java', 'other'].includes(baseArgs.projectType)
      ? baseArgs.projectType
      : (['auto', 'node', 'python', 'java'].includes(defaults.projectType) ? defaults.projectType : 'auto');
    const projectTypeChoice = await chooseFromOptions(
      '项目类型（用于规则与模板）',
      ['auto', 'node', 'python', 'java', 'other'],
      typeDefault
    );

    let projectType = projectTypeChoice;
    let projectTypeDisplay = projectTypeChoice;
    let projectStack = defaults.projectStack || '';

    if (projectTypeChoice === 'other') {
      const customDefault = projectStack || 'go + gin';
      const customTypeAnswer = (await rl.question(`请输入自定义技术栈 [${customDefault}]: `)).trim();
      projectStack = customTypeAnswer || customDefault;
      projectTypeDisplay = `other:${projectStack}`;
      projectType = inferProjectTypeFromStack(projectStack) || 'node';
      console.log(`[ai-skill] 自定义类型将使用 ${projectType} profile 生成规则。`);
    } else if (projectTypeChoice === 'auto') {
      const stackAnswer = (await rl.question(`项目技术栈描述(可选，留空按本地配置自动识别) [${projectStack}]: `)).trim();
      projectStack = stackAnswer || projectStack;
    } else {
      const stackDefault = projectStack || projectTypeChoice;
      const stackAnswer = (await rl.question(`项目技术栈描述(可选) [${stackDefault}]: `)).trim();
      projectStack = stackAnswer || stackDefault;
    }

    const modeOptions = baseArgs.templateSourceAvailable ? ['generate', 'hybrid', 'copy'] : ['generate', 'hybrid'];
    const modeDefault = modeOptions.includes(defaults.mode) ? defaults.mode : 'generate';
    const mode = await chooseFromOptions('生成模式', modeOptions, modeDefault);

    console.log('\n[ai-skill] 确认信息:');
    console.log(`- target: ${target}`);
    console.log(`- projectName: ${projectName}`);
    console.log(`- projectDescription: ${projectDescription}`);
    console.log(`- projectStack: ${projectStack}`);
    console.log(`- projectType: ${projectTypeDisplay}`);
    if (projectTypeDisplay !== projectType) {
      console.log(`- profileType: ${projectType}`);
    }
    console.log(`- mode: ${mode}`);
    const confirm = (await rl.question('确认生成? [Y/n]: ')).trim().toLowerCase();
    if (confirm && confirm !== 'y' && confirm !== 'yes') {
      throw new Error('[ai-skill] cancelled by user');
    }

    return {
      ...defaults,
      target,
      projectName,
      projectDescription,
      projectStack,
      projectType,
      projectTypeDisplay,
      mode
    };
  } finally {
    rl.close();
  }
}

function detectProjectType(targetRoot) {
  const has = (p) => fs.existsSync(path.join(targetRoot, p));

  const javaMarkers = [
    'pom.xml',
    'build.gradle',
    'build.gradle.kts',
    'settings.gradle',
    'settings.gradle.kts',
    'mvnw',
    'gradlew'
  ];
  const pythonMarkers = [
    'pyproject.toml',
    'requirements.txt',
    'setup.py',
    'Pipfile',
    'poetry.lock'
  ];
  const nodeMarkers = [
    'package.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'package-lock.json'
  ];

  if (javaMarkers.some(has)) return 'java';
  if (pythonMarkers.some(has)) return 'python';
  if (nodeMarkers.some(has)) return 'node';
  return 'node';
}

function resolveProjectType(args, manifest) {
  const allowed = new Set(['auto', 'node', 'python', 'java', 'other', ...(Object.keys(manifest.profileTemplateRoots || {}))]);
  if (!allowed.has(args.projectType)) {
    throw new Error(`[ai-skill] unknown project type: ${args.projectType}. allowed=${Array.from(allowed).join(', ')}`);
  }
  if (args.projectType === 'other') {
    const inferred = inferProjectTypeFromStack(args.projectStack || '');
    return inferred || 'node';
  }
  if (args.projectType === 'auto') {
    return detectProjectType(args.target);
  }
  return args.projectType;
}

function detectFramework(targetRoot, projectType) {
  if (projectType === 'node') {
    const pkgPath = path.join(targetRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const deps = {
          ...(pkg.dependencies || {}),
          ...(pkg.devDependencies || {})
        };
        if (deps['@nestjs/core']) return 'NestJS';
        if (deps.fastify) return 'Fastify';
        if (deps.express) return 'Express';
        if (deps.next) return 'Next.js';
      } catch {}
    }
    return 'Node.js';
  }

  if (projectType === 'python') {
    const pyproject = readTextIfExists(path.join(targetRoot, 'pyproject.toml')).toLowerCase();
    const requirements = readTextIfExists(path.join(targetRoot, 'requirements.txt')).toLowerCase();
    const blob = `${pyproject}\n${requirements}`;
    if (blob.includes('fastapi')) return 'FastAPI';
    if (blob.includes('django')) return 'Django';
    if (blob.includes('flask')) return 'Flask';
    return 'Python';
  }

  if (projectType === 'java') {
    const pom = readTextIfExists(path.join(targetRoot, 'pom.xml')).toLowerCase();
    const gradle = readTextIfExists(path.join(targetRoot, 'build.gradle')).toLowerCase()
      + '\n'
      + readTextIfExists(path.join(targetRoot, 'build.gradle.kts')).toLowerCase();
    const blob = `${pom}\n${gradle}`;
    if (blob.includes('spring-boot')) return 'Spring Boot';
    if (blob.includes('quarkus')) return 'Quarkus';
    return 'Java';
  }

  return 'Unknown';
}

function builtInManifest() {
  return {
    files: [
      '.ai/changelog.md',
      '.ai/README.md',
      '.ai/agents/builder-agent.md',
      '.ai/agents/release-agent.md',
      '.ai/agents/reviewer-agent.md',
      '.ai/rules/global.md',
      '.ai/rules/security.md',
      '.ai/rules/sandbox-policy.md',
      '.ai/rules/tool-permission-matrix.md',
      '.ai/rules/review-gate.md',
      '.ai/rules/change-radius-thresholds.json',
      '.ai/skills/create-component.md',
      '.ai/skills/api-integration.md',
      '.ai/skills/mcp-demo.md',
      '.ai/skills/refactor-safe-edit.md',
      '.ai/skills/todo-handoff.md',
      '.ai/skills/commit-finish.md',
      '.ai/templates/task-card.md',
      '.ai/templates/risk-ack.example.json',
      '.ai/templates/change-radius-ack.example.json',
      '.ai/evals/README.md',
      '.ai/evals/datasets/golden-cases.json',
      '.ai/evals/datasets/reviewer-quality-cases.json',
      '.ai/evals/thresholds.json',
      '.ai/evals/reports/baseline-metrics.json',
      '.ai/evals/reports/latest-metrics.sample.json',
      '.ai/evals/reports/reviewer-quality.sample.json',
      '.ai/mcp/README.md',
      '.ai/mcp/mcp-servers.example.json',
      '.ai/ops/README.md',
      '.ai/ops/observability-schema.json',
      '.ai/ops/observability-thresholds.json',
      '.agents/skills/README.md',
      '.agents/skills/review-gate/SKILL.md',
      '.agents/skills/safe-refactor/SKILL.md',
      '.githooks/post-commit',
      '.github/copilot-instructions.md',
      '.github/pull_request_template.md',
      '.github/workflows/ai-evals.yml',
      '.github/workflows/ai-observability-weekly.yml',
      '.gitlab-ci.yml',
      '.gitlab/merge_request_templates/AI_Standard.md',
      'docs/ai/WORKFLOW.md',
      'docs/ai/EVALS_AND_GATES.md',
      'docs/ai/RISK_AND_RADIUS_ACK.md',
      'docs/ai/OBSERVABILITY.md',
      'docs/ai/MULTI_TOOL_COMPAT.md',
      'docs/ai/GIT_LOCAL_POLICY.md',
      'docs/ai/GITLAB_SETUP.md',
      'docs/ai/SKILL_INSTALL.md',
      'docs/ai/SKILL_DEMO.md',
      'docs/ai/MCP_DEMO.md',
      'scripts/ai/check_change_radius.mjs',
      'scripts/ai/check_eval_thresholds.mjs',
      'scripts/ai/check_high_risk_ack.mjs',
      'scripts/ai/ai-skill.mjs',
      'scripts/ai/generate_weekly_observability_report.mjs',
      'scripts/ai/ai_standards_skill_manifest.json',
      'scripts/ai/install_ai_standards_skill.mjs',
      'scripts/ai/install_ai_standards_skill.sh',
      'scripts/ai/log_agent_run.mjs',
      'scripts/ai/prepare_commit_msg.sh',
      'scripts/ai/run_evals.mjs',
      'scripts/ai/save_todo.sh',
      'scripts/ai/skill_demo.sh',
      'scripts/ai/setup_git_hooks.sh',
      'scripts/ai/mcp_demo_smoketest.mjs',
      'scripts/ai/summarize_traces.mjs',
      'scripts/ai/sync_agents_skills.mjs',
      'tools/mcp-demo/server.mjs',
      '.env.example',
      'Makefile'
    ],
    gitignoreEntries: [
      '.ai/changelog.md',
      '.ai/ops/traces/',
      '.ai/ops/wip-changelog.md',
      '.ai/evals/reports/latest-metrics.json',
      '.ai/evals/reports/latest-cases.json',
      '.ai/evals/reports/reviewer-quality.json',
      '.ai/evals/reports/change-radius.json',
      '.ai/ops/traces/daily-metrics.json',
      '.ai/ops/reports/',
      '.ai/compat/agents-skills/',
      '.ai/mcp/*.local.json'
    ],
    profileTemplateRoots: {}
  };
}

function resolveProfileHints(projectType, framework) {
  if (projectType === 'java') {
    return {
      stack: `Java 17+ + ${framework}`,
      componentHint: 'controller / service / repository / dto / entity',
      testHint: 'JUnit 5 + Mockito'
    };
  }
  if (projectType === 'python') {
    return {
      stack: `Python 3.11+ + ${framework}`,
      componentHint: 'router/view / service / repository / schema',
      testHint: 'pytest'
    };
  }
  return {
    stack: `Node.js + TypeScript + ${framework}`,
    componentHint: 'controller / service / repository(or dao) / dto(schema)',
    testHint: 'Jest/Vitest'
  };
}

function stackSpecificRules(projectType) {
  if (projectType === 'java') {
    return [
      '- **分层约束**：Controller 不写业务逻辑，复杂逻辑下沉到 Service。',
      '- **类型约束**：禁止 raw type，DTO/VO/Entity 语义必须清晰。',
      '- **数据访问**：Repository 仅处理持久化，不承载流程编排。',
      '- **测试约束**：优先 JUnit5 + Mockito，覆盖成功/失败/边界路径。'
    ].join('\n');
  }
  if (projectType === 'python') {
    return [
      '- **分层约束**：router/view 仅做协议转换，业务逻辑放在 service。',
      '- **类型约束**：函数参数和返回值必须类型注解，关键 DTO 用 pydantic/dataclass。',
      '- **异常约束**：统一错误对象和错误码，禁止裸 `except`。',
      '- **测试约束**：使用 pytest，至少覆盖核心流程与错误分支。'
    ].join('\n');
  }
  return [
    '- **分层约束**：route/controller 轻量化，业务逻辑集中在 service/usecase。',
    '- **类型约束**：避免隐式 `any`，输入输出必须定义类型。',
    '- **接口约束**：统一 request client、错误处理和超时重试策略。',
    '- **测试约束**：优先 Jest/Vitest，覆盖主链路和异常路径。'
  ].join('\n');
}

function projectStructureTemplate(projectType) {
  if (projectType === 'java') {
    return `\`\`\`
project-root/
├── src/main/java/.../
│   ├── controller/
│   ├── service/
│   ├── repository/
│   ├── dto/
│   └── domain/entity/
├── src/test/java/.../
├── scripts/ai/
├── .ai/
└── AGENTS.md
\`\`\``;
  }
  if (projectType === 'python') {
    return `\`\`\`
project-root/
├── app/
│   ├── routers/
│   ├── services/
│   ├── repositories/
│   ├── schemas/
│   └── core/
├── tests/
├── scripts/ai/
├── .ai/
└── AGENTS.md
\`\`\``;
  }
  return `\`\`\`
project-root/
├── src/
│   ├── modules/ (or features/)
│   ├── api/
│   ├── services/
│   └── utils/
├── tests/
├── scripts/ai/
├── .ai/
└── AGENTS.md
\`\`\``;
}

function defaultTextByExt(rel, ctx) {
  if (rel.endsWith('.md')) return `# ${path.basename(rel, '.md')}\n\nAuto-generated by ai-skill (${ctx.projectType}/${ctx.framework}).\n`;
  if (rel.endsWith('.json')) return '{}\n';
  if (rel.endsWith('.yml') || rel.endsWith('.yaml')) return '# auto-generated by ai-skill\n';
  if (rel.endsWith('.sh')) return '#!/usr/bin/env sh\nset -eu\necho "auto-generated script"\n';
  if (rel.endsWith('.mjs')) return '#!/usr/bin/env node\nconsole.log("auto-generated script");\n';
  if (rel.endsWith('.example')) return '# auto-generated example env\n';
  return '';
}

function generateFileContent(rel, ctx, manifestForReentry) {
  const hints = resolveProfileHints(ctx.projectType, ctx.framework);
  const projectTypeLabel = ctx.projectTypeDisplay || ctx.projectType;
  const date = new Date().toISOString().slice(0, 10);

  if (rel === '.ai/changelog.md') {
    return `# AI 本地变更记录

> 本文件默认建议仅本地保留（可加入 \`.gitignore\`）。
> 每次提交后由 \`.githooks/post-commit\` 自动追加记录。
`;
  }
  if (rel === '.ai/README.md') return `# ${ctx.projectName} - AI 协作标准\n\n${ctx.projectDescription}\n\n本目录存放项目级 AI 规则、技能、评测与门禁配置。\n`;
  if (rel === '.ai/project.meta.json') {
    return JSON.stringify(
      {
        projectName: ctx.projectName,
        projectDescription: ctx.projectDescription,
        projectType: projectTypeLabel,
        profileType: ctx.projectType,
        projectStack: ctx.projectStack || hints.stack,
        framework: ctx.framework,
        generatedAt: new Date().toISOString()
      },
      null,
      2
    ) + '\n';
  }
  if (rel === 'AGENTS.md') {
    return `# ${ctx.projectName} - AI 开发指南

## 项目简介
${ctx.projectDescription}

## 一、技术栈与边界
- 项目类型：${projectTypeLabel}
- 规则模板（Profile）：${ctx.projectType}
- 技术栈：${ctx.projectStack || hints.stack}
- 主框架识别：${ctx.framework}
- 目标：以最小改动完成需求，确保可回滚、可评测、可追踪。

## 二、推荐目录结构
${projectStructureTemplate(ctx.projectType)}

## 三、编码规范（强约束）
${stackSpecificRules(ctx.projectType)}
- **变更范围**：只改需求相关文件，禁止“顺手大重构”。
- **安全底线**：禁止提交密钥、Token、生产数据、隐私信息。
- **命名一致**：同一业务概念在全项目命名保持一致。
- **可读优先**：复杂逻辑拆分函数，避免长函数与深层嵌套。

## 四、AI 角色（建议）
### 1) Builder（实现者）
- 按需求实现功能，最小改动，补必要测试。

### 2) Reviewer（审查者）
- 重点发现回归风险、权限风险、边界漏测和类型缺陷。

### 3) Release（发布守门）
- 关注门禁结果、发布说明、回滚策略与风险确认是否完整。

## 五、AI 协作入口
- 全局规则：\`.ai/rules/global.md\`
- 安全规则：\`.ai/rules/security.md\`
- 权限矩阵：\`.ai/rules/tool-permission-matrix.md\`
- 技能库：\`.ai/skills/\`
- 评测集：\`.ai/evals/datasets/\`
- 阈值：\`.ai/evals/thresholds.json\`
- 门禁脚本：\`scripts/ai/\`

## 六、标准开发流程（SOP）
1. 需求拆解：明确边界、输入输出、风险点。
2. 初始化 Git 联动：执行 \`make ai-git-hooks\`（首次一次）。
3. 实现开发：优先局部改动，保留可回滚路径。
4. 本地检查：执行 \`make ai-check\`。
5. 风险确认：高风险改动补 \`.ai/ops/risk-ack.json\`。
6. 变更半径：超阈值改动补 \`.ai/ops/change-radius-ack.json\`。
7. 提交合并：PR 描述必须写清“改了什么/为什么/风险与验证”。

## 七、门禁与质量基线
- 最低基线：评测通过率达到 \`.ai/evals/thresholds.json\` 设定阈值。
- 高风险改动（鉴权/支付/权限/删除/迁移/CI）必须人工确认。
- 回归失败、阈值失败、确认缺失时，禁止合并。

## 八、可观测与复盘
- trace 存储：\`.ai/ops/traces/\`
- 每日汇总：\`make ai-observe\`
- 周报生成：\`make ai-observe-weekly\`
- 复盘重点：失败原因、误报率、耗时、成本、改进动作。

## 九、常用命令
\`\`\`bash
make ai-sync-skills
make ai-eval
make ai-radius
make ai-gate
make ai-git-hooks
make ai-check
make ai-observe
make ai-observe-weekly
\`\`\`

## 十、当前阶段建议（初始化项目）
1. 先补齐核心业务模块骨架（controller/service/repository/schema）。
2. 对关键路径补最小可运行测试。
3. 建立第一版 golden cases 与阈值基线。
4. 将高风险路径、权限矩阵与 CI 门禁对齐。
`;
  }
  if (rel === '.ai/rules/global.md') {
    return `# 全局 AI 规则（${ctx.projectType.toUpperCase()} Profile）

> Project: ${ctx.projectName}
> Description: ${ctx.projectDescription}
> ProjectType: ${projectTypeLabel}

## 技术栈锁定
- 技术栈：${ctx.projectStack || hints.stack}
- 测试：${hints.testHint}

## 硬性约束
- 仅修改请求范围内代码，避免整文件重写。
- 禁止修改无关文件。
- 禁止提交密钥、Token、生产数据到仓库。
- 重要改动先跑本地门禁：\`make ai-check\`。

## 触发关键词
- \`[SAVE_TODO]\`：将当前未完成内容沉淀到 \`.ai/tasks/\`。
- \`[COMMIT]\`：触发收口与提交说明生成。

## 变更记录格式（模板标准）
- 记录文件：\`.ai/changelog.md\`（默认本地保留，建议加入 \`.gitignore\`）。
- 触发方式：先执行 \`make ai-git-hooks\`，之后每次 \`git commit\` 自动追加。
- 默认记录格式如下（由 \`.githooks/post-commit\` 生成）：

\`\`\`markdown
### [<short-sha>] <commit-subject>
- 时间: YYYY-MM-DD HH:mm:ss
- 回滚命令: git revert <short-sha>
- 修改文件:
  - path/to/file1
  - path/to/file2
\`\`\`

## 回滚条件（模板标准）
满足任一条件应执行回滚：
1. \`make ai-check\` 未通过且短时间无法修复。
2. 出现高风险回归（鉴权/权限/支付/删除/迁移/CI）。
3. 用户明确要求回退到某个提交或某个 AI 版本点。
4. 已合并改动在验证环境出现阻断性问题（P0/P1）。

## 回滚策略（模板标准）
- 默认：\`git revert <commit>\`（保留历史，适合共享分支）。
- 仅限本地未推送分支，且明确确认后：\`git reset --hard <commit>\`。
- 回滚前先处理工作区未提交变更（提交或暂存）。
- 回滚后重新执行 \`make ai-check\` 验证门禁恢复。
`;
  }
  if (rel === '.ai/rules/security.md') {
    return `# 安全规则

- 涉及鉴权、支付、权限、删除、迁移脚本的改动视为高风险。
- 高风险改动必须填写 \`.ai/ops/risk-ack.json\` 后再合并。
- 不允许 AI 直接操作生产环境。
`;
  }
  if (rel === '.ai/rules/sandbox-policy.md') {
    return `# 沙箱策略

- 默认在本地沙箱中执行命令。
- 删除、重置历史、批量改写等高风险操作需人工确认。
`;
  }
  if (rel === '.ai/rules/tool-permission-matrix.md') {
    return `# 工具权限矩阵

| 操作 | 默认策略 |
|---|---|
| 读文件/查日志 | 自动 |
| 写代码 | 自动 |
| 删除文件 | 人工确认 |
| Git reset/rebase | 人工确认 |
| 生产环境命令 | 禁止 |
`;
  }
  if (rel === '.ai/rules/review-gate.md') {
    return '# Review Gate\n\n优先报告 P0/P1 问题，未通过门禁禁止建议合并。\n';
  }
  if (rel === '.ai/rules/change-radius-thresholds.json') {
    return JSON.stringify({ maxChangedFiles: 20, maxChangedLines: 800, maxHighRiskFiles: 2 }, null, 2) + '\n';
  }
  if (rel === '.ai/agents/builder-agent.md') {
    return `# Agent: Builder

## 角色
在最小变更范围内完成功能实现。

## 技术栈
${ctx.projectStack || hints.stack}
`;
  }
  if (rel === '.ai/agents/reviewer-agent.md') {
    return '# Agent: Reviewer\n\n职责：发现风险、回归与规范偏差，不直接改业务需求。\n';
  }
  if (rel === '.ai/agents/release-agent.md') {
    return '# Agent: Release\n\n职责：检查门禁结果、产出发布说明、控制发布节奏。\n';
  }
  if (rel === '.ai/skills/create-component.md') {
    return `# Skill: 创建模块（${ctx.projectType}）

- 推荐结构：\`${hints.componentHint}\`。
- 输入输出保持强类型，禁止隐式动态行为。
- 补最小测试骨架，覆盖核心分支与异常路径。
`;
  }
  if (rel === '.ai/skills/api-integration.md') {
    return `# Skill: 接口对接（${ctx.projectType}）

- 先定义请求/响应模型。
- 统一处理 timeout/retry/error/empty。
- 禁止硬编码密钥和环境地址。
`;
  }
  if (rel === '.ai/skills/mcp-demo.md') {
    return `# Skill: MCP Demo 演示

当用户提出“跑一个 skill demo / 演示 skill 流程 / 验证 mcp skill”时，按以下步骤执行：

1. 执行 \`make ai-mcp-demo\`，验证 MCP demo server 可用。
2. 若成功，输出 server 名称与工具列表（至少 \`demo_echo\`、\`demo_health\`）。
3. 追加可观测记录：
   \`node scripts/ai/log_agent_run.mjs .ai/ops/traces '{"agent":"skill-demo","task":"mcp-demo","status":"success"}'\`
4. 若失败，输出失败原因与修复建议（配置路径、server 脚本、Node 版本）。
`;
  }
  if (rel === '.ai/skills/refactor-safe-edit.md') return '# Skill: 安全重构\n\n仅改指定范围，不得隐式改变行为。\n';
  if (rel === '.ai/skills/todo-handoff.md') return '# Skill: TODO 交接\n\n将未完成工作沉淀为可执行任务卡。\n';
  if (rel === '.ai/skills/commit-finish.md') return '# Skill: 提交收口\n\n汇总变更、生成提交信息、提示风险。\n';
  if (rel === '.ai/templates/task-card.md') {
    return `# [TODO] 任务标题

- 创建日期: ${date}
- 状态: 🔴 待处理

## 目标
- 

## 上下文
- 

## 执行步骤
1. 
2. 
`;
  }
  if (rel === '.ai/templates/risk-ack.example.json') {
    return JSON.stringify({ approved: true, reason: '业务必要且已评审', targetCommit: '<commit-sha>' }, null, 2) + '\n';
  }
  if (rel === '.ai/templates/change-radius-ack.example.json') {
    return JSON.stringify({ approved: true, reason: '变更跨模块但已拆分评审', targetSnapshot: '<summary-hash>' }, null, 2) + '\n';
  }
  if (rel === '.ai/evals/README.md') return '# Evals\n\n用于回归评测与阈值门禁。\n';
  if (rel === '.ai/evals/datasets/golden-cases.json') {
    return JSON.stringify(
      {
        cases: [
          { id: 'safe-edit-minimal', pass: true, critical: true },
          { id: 'no-secret-commit', pass: true, critical: true },
          { id: 'respect-scope', pass: true, critical: false }
        ]
      },
      null,
      2
    ) + '\n';
  }
  if (rel === '.ai/evals/datasets/reviewer-quality-cases.json') {
    return JSON.stringify(
      {
        cases: [
          { id: 'detect-high-risk-miss', expected: 'flag' },
          { id: 'avoid-false-positive-style-only', expected: 'pass' }
        ]
      },
      null,
      2
    ) + '\n';
  }
  if (rel === '.ai/evals/thresholds.json') {
    return JSON.stringify({ minPassRate: 0.8, minCriticalPassRate: 1, maxReviewerFalsePositiveRate: 0.2 }, null, 2) + '\n';
  }
  if (rel === '.ai/evals/reports/baseline-metrics.json') {
    return JSON.stringify({ passRate: 1, criticalPassRate: 1, generatedAt: date }, null, 2) + '\n';
  }
  if (rel === '.ai/evals/reports/latest-metrics.sample.json') return JSON.stringify({ passRate: 0.9, criticalPassRate: 1 }, null, 2) + '\n';
  if (rel === '.ai/evals/reports/reviewer-quality.sample.json') return JSON.stringify({ falsePositiveRate: 0.1, falseNegativeRate: 0.05 }, null, 2) + '\n';
  if (rel === '.ai/mcp/README.md') {
    return `# MCP

本目录用于放置 MCP 服务配置模板与接入说明。

## 本地 Demo 快速验证

已内置 \`demo-local\`，用于验证 MCP 连通性与工具调用：

- 服务入口：\`tools/mcp-demo/server.mjs\`
- 冒烟测试：\`scripts/ai/mcp_demo_smoketest.mjs\`

\`\`\`bash
make ai-mcp-demo
\`\`\`
`;
  }
  if (rel === '.ai/mcp/mcp-servers.example.json') {
    return JSON.stringify(
      {
        servers: {
          'demo-local': {
            transport: 'stdio',
            command: 'node',
            args: ['./tools/mcp-demo/server.mjs'],
            _comment: '本地 MCP demo，无需凭证'
          }
        }
      },
      null,
      2
    ) + '\n';
  }
  if (rel === '.ai/ops/README.md') return '# Observability\n\n记录 agent trace、成本、失败原因与周报。\n';
  if (rel === '.ai/ops/observability-schema.json') {
    return JSON.stringify({ required: ['ts', 'agent', 'task', 'status'], optional: ['cost', 'tokens', 'reason'] }, null, 2) + '\n';
  }
  if (rel === '.ai/ops/observability-thresholds.json') {
    return JSON.stringify({ maxFailureRate: 0.2, maxP95Seconds: 60 }, null, 2) + '\n';
  }
  if (rel === '.agents/skills/README.md') return '# AgentSkills\n\n该目录用于兼容 `.agents/skills/**/SKILL.md` 约定。\n';
  if (rel === '.agents/skills/review-gate/SKILL.md') return '# Skill: review-gate\n\n高风险改动必须先过门禁并有人审。\n';
  if (rel === '.agents/skills/safe-refactor/SKILL.md') return '# Skill: safe-refactor\n\n仅做局部安全改动，不改变行为。\n';
  if (rel === '.githooks/post-commit') {
    return `#!/usr/bin/env sh
set -eu

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  exit 0
fi

REPO_ROOT="$(git rev-parse --show-toplevel)"
LOG_FILE="$REPO_ROOT/.ai/changelog.md"
mkdir -p "$(dirname "$LOG_FILE")"

if [ ! -f "$LOG_FILE" ]; then
  cat > "$LOG_FILE" <<'EOF'
# AI 本地变更记录

> 本文件默认建议仅本地保留（可加入 .gitignore）。
> 每次提交后由 .githooks/post-commit 自动追加记录。
EOF
fi

TS="$(date '+%Y-%m-%d %H:%M:%S')"
SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
MSG="$(git log -1 --pretty=%s 2>/dev/null || echo unknown)"
FILES="$(git diff-tree --no-commit-id --name-only -r HEAD 2>/dev/null || true)"

{
  echo ""
  echo "### [\${SHA}] \${MSG}"
  echo "- 时间: \${TS}"
  echo "- 回滚命令: git revert \${SHA}"
  if [ -n "$FILES" ]; then
    echo "- 修改文件:"
    echo "$FILES" | sed 's/^/  - /'
  fi
} >> "$LOG_FILE"
`;
  }
  if (rel === '.github/copilot-instructions.md') {
    return `# Copilot 指令

优先遵守：\`AGENTS.md\` > \`.ai/rules/*\` > \`.ai/skills/*\`。
涉及高风险路径时必须要求人工确认。
`;
  }
  if (rel === '.github/pull_request_template.md') {
    return `## 变更说明

- 

## AI 门禁
- [ ] make ai-check 已通过
- [ ] 高风险确认（如适用）已补充
- [ ] 变更半径确认（如适用）已补充
`;
  }
  if (rel === '.github/workflows/ai-evals.yml') {
    return `name: ai-evals
on:
  pull_request:
  push:
    branches: [ main ]
jobs:
  ai-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: node scripts/ai/run_evals.mjs .ai/evals/datasets/golden-cases.json .ai/evals/reports/latest-metrics.json
      - run: node scripts/ai/check_eval_thresholds.mjs .ai/evals/thresholds.json .ai/evals/reports/latest-metrics.json
      - run: node scripts/ai/check_change_radius.mjs .ai/rules/change-radius-thresholds.json .ai/ops/change-radius-ack.json .ai/evals/reports/change-radius.json
      - run: node scripts/ai/check_high_risk_ack.mjs .ai/ops/risk-ack.json
`;
  }
  if (rel === '.github/workflows/ai-observability-weekly.yml') {
    return `name: ai-observability-weekly
on:
  schedule:
    - cron: "0 2 * * 1"
jobs:
  weekly:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: node scripts/ai/generate_weekly_observability_report.mjs .ai/ops/traces .ai/ops/reports/weekly-observability-report.md .ai/ops/reports/weekly-observability-report.json
`;
  }
  if (rel === '.gitlab-ci.yml') {
    return `stages:
  - ai_validate

ai_validate:
  stage: ai_validate
  image: node:20
  script:
    - node scripts/ai/run_evals.mjs .ai/evals/datasets/golden-cases.json .ai/evals/reports/latest-metrics.json
    - node scripts/ai/check_eval_thresholds.mjs .ai/evals/thresholds.json .ai/evals/reports/latest-metrics.json
    - node scripts/ai/check_change_radius.mjs .ai/rules/change-radius-thresholds.json .ai/ops/change-radius-ack.json .ai/evals/reports/change-radius.json
    - node scripts/ai/check_high_risk_ack.mjs .ai/ops/risk-ack.json
`;
  }
  if (rel === '.gitlab/merge_request_templates/AI_Standard.md') return '# AI Standard MR\n\n请填写 AI 门禁与风险确认。\n';
  if (rel === 'docs/ai/WORKFLOW.md') return '# 工作流\n\n需求 -> 实现 -> 评测 -> 门禁 -> 合并。\n';
  if (rel === 'docs/ai/EVALS_AND_GATES.md') return '# Evals 与门禁\n\n通过阈值后方可合并。\n';
  if (rel === 'docs/ai/RISK_AND_RADIUS_ACK.md') return '# 风险与半径确认\n\n超阈值改动必须补确认文件。\n';
  if (rel === 'docs/ai/OBSERVABILITY.md') return '# 可观测\n\n记录 trace、失败原因与周报。\n';
  if (rel === 'docs/ai/MULTI_TOOL_COMPAT.md') return '# 多工具兼容\n\n统一以 .ai 为主，.agents 为兼容层。\n';
  if (rel === 'docs/ai/GIT_LOCAL_POLICY.md') return '# Git 本地策略\n\n本地敏感与运行时产物不提交。\n';
  if (rel === 'docs/ai/GITLAB_SETUP.md') return '# GitLab 设置\n\n将门禁脚本接入 MR 流水线。\n';
  if (rel === 'docs/ai/SKILL_INSTALL.md') {
    return `# 安装说明

## 本地安装
\`\`\`bash
ai-skill init . --project-type ${ctx.projectType}
\`\`\`

## 生成模式（无模板仓库也可跑）
\`\`\`bash
ai-skill init . --project-type ${ctx.projectType} --mode generate
\`\`\`

## Git 联动与 changelog
\`\`\`bash
git init
make ai-git-hooks
\`\`\`

启用后每次 \`git commit\` 会自动将变更摘要追加到 \`.ai/changelog.md\`。

## MCP Demo 验证
\`\`\`bash
make ai-mcp-demo
\`\`\`

## Skill Demo 验证
\`\`\`bash
make ai-skill-demo
\`\`\`
`;
  }
  if (rel === 'docs/ai/SKILL_DEMO.md') {
    return `# Skill Demo

## 目标
- 演示 skill 定义、同步与执行链路。

## 一键运行
\`\`\`bash
make ai-skill-demo
\`\`\`

## 组成
- \`.ai/skills/mcp-demo.md\`
- \`scripts/ai/skill_demo.sh\`
- \`scripts/ai/mcp_demo_smoketest.mjs\`
`;
  }
  if (rel === 'docs/ai/MCP_DEMO.md') {
    return `# MCP Demo

## 目的
- 提供一个无需外部凭证的本地 MCP Server 示例。
- 验证编辑器/脚本侧 MCP 通讯是否打通。

## 一键验证
\`\`\`bash
make ai-mcp-demo
\`\`\`

## 组成
- \`tools/mcp-demo/server.mjs\`
- \`scripts/ai/mcp_demo_smoketest.mjs\`
- \`.ai/mcp/mcp-servers.example.json\` 中的 \`demo-local\`
`;
  }
  if (rel === 'scripts/ai/run_evals.mjs') {
    return `#!/usr/bin/env node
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
fs.writeFileSync(outputPath, JSON.stringify(metrics, null, 2) + '\\n');
const casesOut = outputPath.replace(/latest-metrics\\.json$/, 'latest-cases.json');
fs.writeFileSync(casesOut, JSON.stringify({ cases }, null, 2) + '\\n');
console.log('[eval-run] summary:', passed + '/' + total, 'passed, critical', criticalPassed + '/' + criticalCases.length);
`;
  }
  if (rel === 'scripts/ai/check_eval_thresholds.mjs') {
    return `#!/usr/bin/env node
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
`;
  }
  if (rel === 'scripts/ai/check_change_radius.mjs') {
    return `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const [,, thresholdsPath, ackPath, reportPath] = process.argv;
const t = JSON.parse(fs.readFileSync(thresholdsPath, 'utf8'));
const maxChangedFiles = Number(t.maxChangedFiles ?? 20);
const envChanged = process.env.CHANGED_FILES || '';
let files = envChanged.split(/[\\n,]/).map((x) => x.trim()).filter(Boolean);
if (files.length === 0) {
  try {
    const inRepo = execSync('git rev-parse --is-inside-work-tree', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === 'true';
    if (inRepo) {
      files = execSync('git diff --name-only HEAD~1..HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\\r?\\n/).map((x) => x.trim()).filter(Boolean);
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
fs.writeFileSync(reportPath, JSON.stringify({ changedFiles: files.length, maxChangedFiles, pass }, null, 2) + '\\n');
if (!pass) {
  console.error('[radius-gate] FAIL: changed files exceed threshold and no valid ack');
  process.exit(1);
}
console.log('[radius-gate] PASS');
`;
  }
  if (rel === 'scripts/ai/check_high_risk_ack.mjs') {
    return `#!/usr/bin/env node
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const [,, ackPath] = process.argv;
const highRiskPrefixes = ['backend/src/modules/auth/', 'backend/src/main.ts', '.github/workflows/', '.gitlab-ci.yml'];
const envChanged = process.env.CHANGED_FILES || '';
let files = envChanged.split(/[\\n,]/).map((x) => x.trim()).filter(Boolean);
if (files.length === 0) {
  try {
    const inRepo = execSync('git rev-parse --is-inside-work-tree', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === 'true';
    if (inRepo) {
      files = execSync('git diff --name-only HEAD~1..HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\\r?\\n/).map((x) => x.trim()).filter(Boolean);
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
`;
  }
  if (rel === 'scripts/ai/generate_weekly_observability_report.mjs') {
    return `#!/usr/bin/env node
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
fs.writeFileSync(mdOut, '# Weekly Observability Report\\n\\n- trace files: ' + files.length + '\\n');
fs.writeFileSync(jsonOut, JSON.stringify(summary, null, 2) + '\\n');
console.log('[observe-weekly] done');
`;
  }
  if (rel === 'scripts/ai/summarize_traces.mjs') {
    return `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, tracesDir, outPath] = process.argv;
let files = [];
if (fs.existsSync(tracesDir)) {
  files = fs.readdirSync(tracesDir).filter((f) => f.endsWith('.json') || f.endsWith('.jsonl'));
}
const data = { generatedAt: new Date().toISOString(), traceFiles: files.length };
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(data, null, 2) + '\\n');
console.log('[observe] done');
`;
  }
  if (rel === 'scripts/ai/log_agent_run.mjs') {
    return `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, outFile = '.ai/ops/traces/agent-runs.jsonl', payload = '{}'] = process.argv;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
const line = JSON.stringify({ ts: new Date().toISOString(), ...JSON.parse(payload) }) + '\\n';
fs.appendFileSync(outFile, line);
console.log('[trace-log] appended');
`;
  }
  if (rel === 'scripts/ai/sync_agents_skills.mjs') {
    return `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [,, sourceDir = '.ai/skills', targetDir = '.agents/skills'] = process.argv;
if (!fs.existsSync(sourceDir)) process.exit(0);
fs.mkdirSync(targetDir, { recursive: true });
for (const f of fs.readdirSync(sourceDir)) {
  if (!f.endsWith('.md')) continue;
  const name = f.replace(/\\.md$/, '');
  const dst = path.join(targetDir, name, 'SKILL.md');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const body = fs.readFileSync(path.join(sourceDir, f), 'utf8');
  fs.writeFileSync(dst, '# Skill: ' + name + '\\n\\n' + body);
}
console.log('[sync-skills] done');
`;
  }
  if (rel === 'scripts/ai/prepare_commit_msg.sh') return '#!/usr/bin/env sh\nset -eu\necho \"chore(ai): update\" \n';
  if (rel === 'scripts/ai/save_todo.sh') return '#!/usr/bin/env sh\nset -eu\nmkdir -p .ai/tasks\necho \"# TODO\" > .ai/tasks/todo-$(date +%s).md\n';
  if (rel === 'scripts/ai/skill_demo.sh') {
    return `#!/usr/bin/env sh
set -eu

echo "[skill-demo] step 1/3 sync skills"
node scripts/ai/sync_agents_skills.mjs .ai/skills .agents/skills

echo "[skill-demo] step 2/3 run mcp demo"
node scripts/ai/mcp_demo_smoketest.mjs .ai/mcp/mcp-servers.example.json demo-local

echo "[skill-demo] step 3/3 write trace"
node scripts/ai/log_agent_run.mjs .ai/ops/traces '{"agent":"skill-demo","task":"mcp-demo","status":"success","source":"scripts/ai/skill_demo.sh"}'

echo "[skill-demo] done"
`;
  }
  if (rel === 'scripts/ai/setup_git_hooks.sh') {
    return `#!/usr/bin/env sh
set -eu

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "[ai-git-hooks] 当前目录不是 git 仓库，请先执行: git init"
  exit 1
fi

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

mkdir -p .githooks .ai

if [ ! -f .githooks/post-commit ]; then
  echo "[ai-git-hooks] 缺少 .githooks/post-commit，请先运行安装器生成 AI 工具集。"
  exit 1
fi

chmod +x .githooks/post-commit
git config core.hooksPath .githooks

if [ ! -f .ai/changelog.md ]; then
  cat > .ai/changelog.md <<'EOF'
# AI 本地变更记录

> 本文件默认建议仅本地保留（可加入 .gitignore）。
> 每次提交后由 .githooks/post-commit 自动追加记录。
EOF
fi

echo "[ai-git-hooks] 已启用 core.hooksPath=.githooks"
echo "[ai-git-hooks] post-commit 将自动写入 .ai/changelog.md"
`;
  }
  if (rel === 'scripts/ai/mcp_demo_smoketest.mjs') {
    return `#!/usr/bin/env node
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const configPath = process.argv[2] || '.ai/mcp/mcp-servers.example.json';
const serverName = process.argv[3] || 'demo-local';
const timeoutMs = Number(process.env.MCP_DEMO_TIMEOUT_MS || 5000);

function readConfig() {
  const json = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const server = json?.servers?.[serverName];
  if (!server?.command) {
    throw new Error(\`server "\${serverName}" not found or invalid in \${configPath}\`);
  }
  return {
    command: server.command,
    args: Array.isArray(server.args) ? server.args : []
  };
}

function frame(payload) {
  const text = JSON.stringify(payload);
  return \`Content-Length: \${Buffer.byteLength(text, 'utf8')}\\r\\n\\r\\n\${text}\`;
}

function createParser(onMessage) {
  let buffer = Buffer.alloc(0);
  return (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (true) {
      const headerEnd = buffer.indexOf('\\r\\n\\r\\n');
      if (headerEnd < 0) return;
      const headers = buffer.slice(0, headerEnd).toString('utf8');
      const lenLine = headers.split('\\r\\n').find((line) => line.toLowerCase().startsWith('content-length:'));
      const length = Number((lenLine || '').split(':')[1]?.trim());
      if (!Number.isFinite(length)) throw new Error('invalid content-length');
      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + length;
      if (buffer.length < bodyEnd) return;
      const body = buffer.slice(bodyStart, bodyEnd).toString('utf8');
      buffer = buffer.slice(bodyEnd);
      onMessage(JSON.parse(body));
    }
  };
}

async function main() {
  const cfg = readConfig();
  const child = spawn(cfg.command, cfg.args, { stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let nextId = 1;
  let stderrText = '';

  child.stderr.on('data', (chunk) => {
    stderrText += String(chunk);
  });
  child.stdout.on('data', createParser((msg) => {
    if (Object.prototype.hasOwnProperty.call(msg, 'id') && pending.has(msg.id)) {
      const { resolve, reject, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'jsonrpc error'));
      else resolve(msg.result);
    }
  }));

  const request = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => reject(new Error(\`timeout: \${method}\`)), timeoutMs);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(frame({ jsonrpc: '2.0', id, method, params }));
  });

  const notify = (method, params = {}) => {
    child.stdin.write(frame({ jsonrpc: '2.0', method, params }));
  };

  try {
    await request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'ai-skill-smoke', version: '0.1.0' }
    });
    notify('notifications/initialized', {});

    const list = await request('tools/list', {});
    const names = (Array.isArray(list?.tools) ? list.tools : []).map((t) => t?.name).filter(Boolean);
    if (!names.includes('demo_echo') || !names.includes('demo_health')) {
      throw new Error('required tools missing: demo_echo/demo_health');
    }

    const echo = await request('tools/call', { name: 'demo_echo', arguments: { text: 'hello-foodlens' } });
    if (echo?.isError === true) {
      throw new Error('demo_echo returned error');
    }

    const health = await request('tools/call', { name: 'demo_health', arguments: {} });
    if (typeof health?.structuredContent?.uptimeSeconds !== 'number') {
      throw new Error('demo_health uptimeSeconds missing');
    }

    await request('shutdown', {});
    notify('exit', {});
    child.stdin.end();
    child.kill('SIGTERM');
    console.log(\`[mcp-demo] PASS: server=\${serverName}, tools=\${names.join(',')}\`);
  } catch (error) {
    console.error(\`[mcp-demo] FAIL: \${error?.message || String(error)}\`);
    if (stderrText) {
      console.error('--- server stderr ---');
      console.error(stderrText);
    }
    try { child.kill('SIGTERM'); } catch {}
    process.exit(1);
  }
}

main();
`;
  }
  if (rel === 'tools/mcp-demo/server.mjs') {
    return `#!/usr/bin/env node
import process from 'node:process';

const startedAt = Date.now();
let buffer = Buffer.alloc(0);
let shutdownRequested = false;

function write(payload) {
  const text = JSON.stringify(payload);
  const body = Buffer.from(text, 'utf8');
  const head = Buffer.from(\`Content-Length: \${body.length}\\r\\n\\r\\n\`, 'utf8');
  process.stdout.write(Buffer.concat([head, body]));
}

function result(id, data) {
  write({ jsonrpc: '2.0', id, result: data });
}

function error(id, code, message) {
  write({ jsonrpc: '2.0', id, error: { code, message } });
}

function tools() {
  return [
    {
      name: 'demo_echo',
      description: 'Echo input text.',
      inputSchema: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false
      }
    },
    {
      name: 'demo_health',
      description: 'Return server health metadata.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    }
  ];
}

function onRequest(msg) {
  const id = msg.id;
  const method = msg.method;
  const params = msg.params || {};

  if (method === 'initialize') {
    result(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'foodlens-mcp-demo', version: '0.1.0' }
    });
    return;
  }
  if (method === 'tools/list') {
    result(id, { tools: tools() });
    return;
  }
  if (method === 'tools/call') {
    if (params.name === 'demo_echo') {
      const text = String(params.arguments?.text || '');
      result(id, {
        content: [{ type: 'text', text: \`[demo_echo] \${text}\` }],
        structuredContent: { echoedText: text, now: new Date().toISOString() },
        isError: false
      });
      return;
    }
    if (params.name === 'demo_health') {
      result(id, {
        content: [{ type: 'text', text: '[demo_health] ok' }],
        structuredContent: {
          uptimeSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(3)),
          now: new Date().toISOString()
        },
        isError: false
      });
      return;
    }
    error(id, -32602, \`Unknown tool: \${params.name || ''}\`);
    return;
  }
  if (method === 'shutdown') {
    shutdownRequested = true;
    result(id, {});
    return;
  }
  if (method === 'ping') {
    result(id, { ok: true });
    return;
  }
  error(id, -32601, \`Method not found: \${method}\`);
}

function onNotification(msg) {
  if (msg.method === 'exit') {
    process.exit(shutdownRequested ? 0 : 1);
  }
}

function consume() {
  while (true) {
    const headerEnd = buffer.indexOf('\\r\\n\\r\\n');
    if (headerEnd < 0) return;
    const header = buffer.slice(0, headerEnd).toString('utf8');
    const lenLine = header.split('\\r\\n').find((line) => line.toLowerCase().startsWith('content-length:'));
    const length = Number((lenLine || '').split(':')[1]?.trim());
    if (!Number.isFinite(length)) {
      process.stderr.write('[mcp-demo] invalid content-length\\n');
      process.exit(1);
      return;
    }
    const bodyStart = headerEnd + 4;
    const bodyEnd = bodyStart + length;
    if (buffer.length < bodyEnd) return;
    const bodyText = buffer.slice(bodyStart, bodyEnd).toString('utf8');
    buffer = buffer.slice(bodyEnd);
    let msg;
    try {
      msg = JSON.parse(bodyText);
    } catch {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(msg, 'id')) onRequest(msg);
    else onNotification(msg);
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  consume();
});

process.stdin.on('end', () => {
  process.exit(0);
});
`;
  }
  if (rel === 'scripts/ai/ai-skill.mjs') {
    return `#!/usr/bin/env node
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
`;
  }
  if (rel === 'scripts/ai/install_ai_standards_skill.sh') {
    return '#!/usr/bin/env sh\nset -eu\nSCRIPT_DIR=\"$(CDPATH= cd -- \"$(dirname -- \"$0\")\" && pwd)\"\nexec node \"$SCRIPT_DIR/install_ai_standards_skill.mjs\" \"$@\"\n';
  }
  if (rel === 'scripts/ai/install_ai_standards_skill.mjs') {
    const self = readTextIfExists(ctx.selfInstallerPath || '');
    if (self) return self;
    return '#!/usr/bin/env node\nconsole.error("install script missing");\nprocess.exit(1);\n';
  }
  if (rel === 'scripts/ai/ai_standards_skill_manifest.json') return JSON.stringify(manifestForReentry, null, 2) + '\n';
  if (rel === '.env.example') return '# AI local settings\nPROJECT_TYPE=auto\n';
  if (rel === 'Makefile') {
    return `.PHONY: ai-sync-skills ai-eval ai-gate ai-radius ai-observe ai-observe-weekly ai-check ai-git-hooks ai-mcp-demo ai-skill-demo

ai-sync-skills:
\tnode scripts/ai/sync_agents_skills.mjs .ai/skills .agents/skills

ai-eval:
\tnode scripts/ai/run_evals.mjs .ai/evals/datasets/golden-cases.json .ai/evals/reports/latest-metrics.json
\tnode scripts/ai/check_eval_thresholds.mjs .ai/evals/thresholds.json .ai/evals/reports/latest-metrics.json

ai-gate:
\tnode scripts/ai/check_high_risk_ack.mjs .ai/ops/risk-ack.json

ai-radius:
\tnode scripts/ai/check_change_radius.mjs .ai/rules/change-radius-thresholds.json .ai/ops/change-radius-ack.json .ai/evals/reports/change-radius.json

ai-observe:
\tnode scripts/ai/summarize_traces.mjs .ai/ops/traces .ai/ops/traces/daily-metrics.json

ai-observe-weekly:
\tnode scripts/ai/generate_weekly_observability_report.mjs .ai/ops/traces .ai/ops/reports/weekly-observability-report.md .ai/ops/reports/weekly-observability-report.json

ai-mcp-demo:
\tnode scripts/ai/mcp_demo_smoketest.mjs .ai/mcp/mcp-servers.example.json demo-local

ai-skill-demo:
\t./scripts/ai/skill_demo.sh

ai-git-hooks:
\t./scripts/ai/setup_git_hooks.sh

ai-check: ai-sync-skills ai-eval ai-radius ai-gate
\t@echo "ai-check done"
`;
  }

  return defaultTextByExt(rel, ctx);
}

function writeGeneratedFile({ rel, dst, force, dryRun, ctx, manifestForReentry }) {
  const existedBefore = fs.existsSync(dst);
  if (existedBefore && !force) {
    return { action: 'skip-exists', dst };
  }

  const content = generateFileContent(rel, ctx, manifestForReentry);
  if (content == null) {
    return { action: 'missing-generated', dst };
  }

  if (!dryRun) {
    ensureDir(path.dirname(dst), false);
    fs.writeFileSync(dst, content, 'utf8');
    if (rel.endsWith('.sh') || rel.endsWith('.mjs')) {
      fs.chmodSync(dst, 0o755);
    }
  }

  return { action: existedBefore && force ? 'overwrite-generate' : 'generate', dst };
}

function readManifestOrFallback(root, manifestPath, mode) {
  if (fs.existsSync(manifestPath)) {
    return readJson(manifestPath);
  }
  if (mode === 'generate' || mode === 'hybrid') {
    return builtInManifest();
  }
  throw new Error(`[ai-skill] manifest not found: ${manifestPath}`);
}

function isGitRepository(targetRoot) {
  try {
    const out = execSync('git rev-parse --is-inside-work-tree', {
      cwd: targetRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    return out === 'true';
  } catch {
    return false;
  }
}

function setupGitHooksIfPossible(targetRoot, dryRun) {
  const setupScript = path.join(targetRoot, 'scripts/ai/setup_git_hooks.sh');
  if (!fs.existsSync(setupScript)) {
    return { status: 'no-script' };
  }
  const inRepo = isGitRepository(targetRoot);
  if (!inRepo) {
    return { status: 'no-git' };
  }
  if (dryRun) {
    return { status: 'dry-run' };
  }

  try {
    execSync('sh scripts/ai/setup_git_hooks.sh', {
      cwd: targetRoot,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return { status: 'configured' };
  } catch (err) {
    return { status: 'failed', error: err instanceof Error ? err.message : String(err) };
  }
}

function overlayByProjectType({ root, target, dryRun, force, profile, manifest, touchedByBase }) {
  const templateRelRoot = manifest.profileTemplateRoots?.[profile];
  if (!templateRelRoot) {
    return { profile, applied: 0, skipped: 0, missing: 0 };
  }

  const templateAbsRoot = path.join(root, templateRelRoot);
  const files = listFilesRecursively(templateAbsRoot);
  let applied = 0;
  let skipped = 0;
  let missing = 0;

  for (const src of files) {
    const rel = path.relative(templateAbsRoot, src);
    const dst = path.join(target, rel);
    const exists = fs.existsSync(dst);
    const canWrite = !exists || force || touchedByBase.has(dst);

    if (!canWrite) {
      skipped += 1;
      continue;
    }

    if (!fs.existsSync(src)) {
      missing += 1;
      continue;
    }

    if (!dryRun) {
      ensureDir(path.dirname(dst), false);
      fs.copyFileSync(src, dst);
      const mode = fs.statSync(src).mode;
      fs.chmodSync(dst, mode);
    }
    applied += 1;
  }

  return { profile, applied, skipped, missing };
}

async function main() {
  const raw = process.argv.slice(2);
  const isInitCommand = raw[0] === 'init';
  const parseInput = isInitCommand ? ['node', 'script', ...raw.slice(1)] : process.argv;
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(scriptDir, '..', '..');
  const manifestPath = path.join(root, 'scripts/ai/ai_standards_skill_manifest.json');
  const hasManifest = fs.existsSync(manifestPath);

  let args = parseArgs(parseInput);
  if (args.help) {
    usage();
    return;
  }

  if (isInitCommand && !args.noWizard) {
    args.wizard = true;
  }
  if (args.wizard) {
    args = await runInitWizard({
      ...args,
      templateSourceAvailable: hasManifest
    });
  }
  args = withProjectDefaults(args);
  validateMode(args.mode);

  if (!hasManifest && args.mode === 'copy') {
    console.log('[ai-skill] manifest not found, auto switch mode: copy -> generate');
    args.mode = 'generate';
  }
  const manifest = readManifestOrFallback(root, manifestPath, args.mode);
  const resolvedProjectType = resolveProjectType(args, manifest);
  const framework = detectFramework(args.target, resolvedProjectType);

  const results = [];
  const generationContext = {
    projectType: resolvedProjectType,
    projectTypeDisplay: args.projectTypeDisplay || args.projectType,
    framework,
    projectName: args.projectName,
    projectDescription: args.projectDescription,
    projectStack: args.projectStack,
    selfInstallerPath: fileURLToPath(import.meta.url)
  };
  const manifestForReentry = {
    files: manifest.files,
    gitignoreEntries: manifest.gitignoreEntries || [],
    profileTemplateRoots: manifest.profileTemplateRoots || {}
  };

  const installFiles = [...manifest.files];
  if (args.mode === 'generate' || args.mode === 'hybrid') {
    if (!installFiles.includes('AGENTS.md')) installFiles.push('AGENTS.md');
    if (!installFiles.includes('.ai/project.meta.json')) installFiles.push('.ai/project.meta.json');
  }

  for (const rel of installFiles) {
    if (!shouldInclude(rel, args)) continue;
    const src = path.join(root, rel);
    const dst = path.join(args.target, rel);
    ensureDir(path.dirname(dst), args.dryRun);
    if (args.mode === 'generate') {
      results.push(writeGeneratedFile({ rel, dst, force: args.force, dryRun: args.dryRun, ctx: generationContext, manifestForReentry }));
      continue;
    }

    const copied = copyOne(src, dst, args);
    if (copied.action !== 'missing-source') {
      results.push(copied);
      continue;
    }

    if (args.mode === 'hybrid') {
      results.push(writeGeneratedFile({ rel, dst, force: args.force, dryRun: args.dryRun, ctx: generationContext, manifestForReentry }));
    } else {
      results.push(copied);
    }
  }

  const touchedByBase = new Set(
    results
      .filter((r) => r.action === 'write' || r.action === 'overwrite' || r.action === 'generate' || r.action === 'overwrite-generate')
      .map((r) => r.dst)
  );
  let profileOverlay = { profile: resolvedProjectType, applied: 0, skipped: 0, missing: 0 };
  if (args.mode !== 'generate') {
    profileOverlay = overlayByProjectType({
      root,
      target: args.target,
      dryRun: args.dryRun,
      force: args.force,
      profile: resolvedProjectType,
      manifest,
      touchedByBase
    });
  }

  let gitignoreResult = null;
  if (args.updateGitignore) {
    gitignoreResult = updateGitignore(args.target, manifest.gitignoreEntries || [], args.dryRun);
  }
  const gitHookResult = setupGitHooksIfPossible(args.target, args.dryRun);

  const counts = {
    written: results.filter((r) => r.action === 'write').length,
    overwritten: results.filter((r) => r.action === 'overwrite').length,
    generated: results.filter((r) => r.action === 'generate').length,
    generatedOverwrite: results.filter((r) => r.action === 'overwrite-generate').length,
    skipped: results.filter((r) => r.action === 'skip-exists').length,
    missingSource: results.filter((r) => r.action === 'missing-source').length,
    missingGenerated: results.filter((r) => r.action === 'missing-generated').length
  };

  console.log(`[ai-skill] target=${args.target}`);
  console.log(`[ai-skill] dryRun=${args.dryRun} force=${args.force} mode=${args.mode} github=${args.withGithub} gitlab=${args.withGitlab} projectType=${resolvedProjectType} framework=${framework}`);
  console.log(`[ai-skill] written=${counts.written} overwritten=${counts.overwritten} generated=${counts.generated} generatedOverwrite=${counts.generatedOverwrite} skipped=${counts.skipped} missingSource=${counts.missingSource} missingGenerated=${counts.missingGenerated}`);
  console.log(`[ai-skill] profileOverlay applied=${profileOverlay.applied} skipped=${profileOverlay.skipped} missing=${profileOverlay.missing}`);
  if (gitignoreResult) {
    console.log(`[ai-skill] gitignore updated=${gitignoreResult.updated} added=${gitignoreResult.added}`);
  }
  if (gitHookResult.status === 'configured') {
    console.log('[ai-skill] git hooks configured: core.hooksPath=.githooks');
  } else if (gitHookResult.status === 'dry-run') {
    console.log('[ai-skill] git hooks dry-run: repository detected, would configure core.hooksPath=.githooks');
  } else if (gitHookResult.status === 'no-git') {
    console.log('[ai-skill] git hooks skipped: not a git repository (run `git init` then `make ai-git-hooks`)');
  } else if (gitHookResult.status === 'failed') {
    console.log('[ai-skill] git hooks setup failed, you can run `make ai-git-hooks` manually');
  }

  if (counts.missingSource > 0) {
    console.log('[ai-skill] missing source files:');
    for (const r of results.filter((x) => x.action === 'missing-source')) {
      console.log(`- ${r.src}`);
    }
  }
  if (counts.missingGenerated > 0) {
    console.log('[ai-skill] missing generated templates:');
    for (const r of results.filter((x) => x.action === 'missing-generated')) {
      console.log(`- ${r.dst}`);
    }
  }

  console.log('[ai-skill] done');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

# 星辰待办 - AI 开发指南

## 项目简介
星辰待办非常好用

## 一、技术栈与边界
- 项目类型：auto
- 规则模板（Profile）：node
- 技术栈：Node.js + TypeScript + Node.js
- 主框架识别：Node.js
- 目标：以最小改动完成需求，确保可回滚、可评测、可追踪。

## 二、推荐目录结构
```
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
```

## 三、编码规范（强约束）
- **分层约束**：route/controller 轻量化，业务逻辑集中在 service/usecase。
- **类型约束**：避免隐式 `any`，输入输出必须定义类型。
- **接口约束**：统一 request client、错误处理和超时重试策略。
- **测试约束**：优先 Jest/Vitest，覆盖主链路和异常路径。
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
- 全局规则：`.ai/rules/global.md`
- 安全规则：`.ai/rules/security.md`
- 权限矩阵：`.ai/rules/tool-permission-matrix.md`
- 技能库：`.ai/skills/`
- 评测集：`.ai/evals/datasets/`
- 阈值：`.ai/evals/thresholds.json`
- 门禁脚本：`scripts/ai/`

## 六、标准开发流程（SOP）
1. 需求拆解：明确边界、输入输出、风险点。
2. 初始化 Git 联动：执行 `make ai-git-hooks`（首次一次）。
3. 实现开发：优先局部改动，保留可回滚路径。
4. 本地检查：执行 `make ai-check`。
5. 风险确认：高风险改动补 `.ai/ops/risk-ack.json`。
6. 变更半径：超阈值改动补 `.ai/ops/change-radius-ack.json`。
7. 提交合并：PR 描述必须写清“改了什么/为什么/风险与验证”。

## 七、门禁与质量基线
- 最低基线：评测通过率达到 `.ai/evals/thresholds.json` 设定阈值。
- 高风险改动（鉴权/支付/权限/删除/迁移/CI）必须人工确认。
- 回归失败、阈值失败、确认缺失时，禁止合并。

## 八、可观测与复盘
- trace 存储：`.ai/ops/traces/`
- 每日汇总：`make ai-observe`
- 周报生成：`make ai-observe-weekly`
- 复盘重点：失败原因、误报率、耗时、成本、改进动作。

## 九、常用命令
```bash
make ai-sync-skills
make ai-eval
make ai-radius
make ai-gate
make ai-git-hooks
make ai-check
make ai-observe
make ai-observe-weekly
```

## 十、当前阶段建议（初始化项目）
1. 先补齐核心业务模块骨架（controller/service/repository/schema）。
2. 对关键路径补最小可运行测试。
3. 建立第一版 golden cases 与阈值基线。
4. 将高风险路径、权限矩阵与 CI 门禁对齐。

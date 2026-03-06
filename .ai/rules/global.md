# 全局 AI 规则（NODE Profile）

> Project: 星辰待办
> Description: 星辰待办非常好用
> ProjectType: auto

## 技术栈锁定
- 技术栈：Node.js + TypeScript + Node.js
- 测试：Jest/Vitest

## 硬性约束
- 仅修改请求范围内代码，避免整文件重写。
- 禁止修改无关文件。
- 禁止提交密钥、Token、生产数据到仓库。
- 重要改动先跑本地门禁：`make ai-check`。

## 触发关键词
- `[SAVE_TODO]`：将当前未完成内容沉淀到 `.ai/tasks/`。
- `[COMMIT]`：触发收口与提交说明生成。

## 变更记录格式（模板标准）
- 记录文件：`.ai/changelog.md`（默认本地保留，建议加入 `.gitignore`）。
- 触发方式：先执行 `make ai-git-hooks`，之后每次 `git commit` 自动追加。
- 默认记录格式如下（由 `.githooks/post-commit` 生成）：

```markdown
### [<short-sha>] <commit-subject>
- 时间: YYYY-MM-DD HH:mm:ss
- 回滚命令: git revert <short-sha>
- 修改文件:
  - path/to/file1
  - path/to/file2
```

## 回滚条件（模板标准）
满足任一条件应执行回滚：
1. `make ai-check` 未通过且短时间无法修复。
2. 出现高风险回归（鉴权/权限/支付/删除/迁移/CI）。
3. 用户明确要求回退到某个提交或某个 AI 版本点。
4. 已合并改动在验证环境出现阻断性问题（P0/P1）。

## 回滚策略（模板标准）
- 默认：`git revert <commit>`（保留历史，适合共享分支）。
- 仅限本地未推送分支，且明确确认后：`git reset --hard <commit>`。
- 回滚前先处理工作区未提交变更（提交或暂存）。
- 回滚后重新执行 `make ai-check` 验证门禁恢复。

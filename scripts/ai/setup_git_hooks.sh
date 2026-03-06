#!/usr/bin/env sh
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

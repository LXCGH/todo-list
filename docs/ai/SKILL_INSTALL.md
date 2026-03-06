# 安装说明

## 本地安装
```bash
ai-skill init . --project-type node
```

## 生成模式（无模板仓库也可跑）
```bash
ai-skill init . --project-type node --mode generate
```

## Git 联动与 changelog
```bash
git init
make ai-git-hooks
```

启用后每次 `git commit` 会自动将变更摘要追加到 `.ai/changelog.md`。

## MCP Demo 验证
```bash
make ai-mcp-demo
```

## Skill Demo 验证
```bash
make ai-skill-demo
```

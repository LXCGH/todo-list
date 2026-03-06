# MCP Demo

## 目的
- 提供一个无需外部凭证的本地 MCP Server 示例。
- 验证编辑器/脚本侧 MCP 通讯是否打通。

## 一键验证
```bash
make ai-mcp-demo
```

## 组成
- `tools/mcp-demo/server.mjs`
- `scripts/ai/mcp_demo_smoketest.mjs`
- `.ai/mcp/mcp-servers.example.json` 中的 `demo-local`

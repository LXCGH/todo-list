# Skill: mcp-demo

# Skill: MCP Demo 演示

当用户提出“跑一个 skill demo / 演示 skill 流程 / 验证 mcp skill”时，按以下步骤执行：

1. 执行 `make ai-mcp-demo`，验证 MCP demo server 可用。
2. 若成功，输出 server 名称与工具列表（至少 `demo_echo`、`demo_health`）。
3. 追加可观测记录：
   `node scripts/ai/log_agent_run.mjs .ai/ops/traces '{"agent":"skill-demo","task":"mcp-demo","status":"success"}'`
4. 若失败，输出失败原因与修复建议（配置路径、server 脚本、Node 版本）。

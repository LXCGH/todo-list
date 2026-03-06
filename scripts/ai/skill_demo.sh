#!/usr/bin/env sh
set -eu

echo "[skill-demo] step 1/3 sync skills"
node scripts/ai/sync_agents_skills.mjs .ai/skills .agents/skills

echo "[skill-demo] step 2/3 run mcp demo"
node scripts/ai/mcp_demo_smoketest.mjs .ai/mcp/mcp-servers.example.json demo-local

echo "[skill-demo] step 3/3 write trace"
node scripts/ai/log_agent_run.mjs .ai/ops/traces '{"agent":"skill-demo","task":"mcp-demo","status":"success","source":"scripts/ai/skill_demo.sh"}'

echo "[skill-demo] done"

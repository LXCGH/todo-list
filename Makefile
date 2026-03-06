.PHONY: ai-sync-skills ai-eval ai-gate ai-radius ai-observe ai-observe-weekly ai-check ai-git-hooks ai-mcp-demo ai-skill-demo

ai-sync-skills:
	node scripts/ai/sync_agents_skills.mjs .ai/skills .agents/skills

ai-eval:
	node scripts/ai/run_evals.mjs .ai/evals/datasets/golden-cases.json .ai/evals/reports/latest-metrics.json
	node scripts/ai/check_eval_thresholds.mjs .ai/evals/thresholds.json .ai/evals/reports/latest-metrics.json

ai-gate:
	node scripts/ai/check_high_risk_ack.mjs .ai/ops/risk-ack.json

ai-radius:
	node scripts/ai/check_change_radius.mjs .ai/rules/change-radius-thresholds.json .ai/ops/change-radius-ack.json .ai/evals/reports/change-radius.json

ai-observe:
	node scripts/ai/summarize_traces.mjs .ai/ops/traces .ai/ops/traces/daily-metrics.json

ai-observe-weekly:
	node scripts/ai/generate_weekly_observability_report.mjs .ai/ops/traces .ai/ops/reports/weekly-observability-report.md .ai/ops/reports/weekly-observability-report.json

ai-mcp-demo:
	node scripts/ai/mcp_demo_smoketest.mjs .ai/mcp/mcp-servers.example.json demo-local

ai-skill-demo:
	./scripts/ai/skill_demo.sh

ai-git-hooks:
	./scripts/ai/setup_git_hooks.sh

ai-check: ai-sync-skills ai-eval ai-radius ai-gate
	@echo "ai-check done"

# AgentLoop FinOps Calculator (v1.0.0)

**100% Client-Side Multi-Turn $O(N^2)$ AI Agent Loop, MCP Tool Schema Overhead, Prompt Caching & Batch API 50% Cost Calculator.**

- **Live Calculator (GitHub Pages):** https://ontechnologyco.github.io/agentloop-cost-calculator/
- **LLM Documentation (`llms.txt`):** https://ontechnologyco.github.io/agentloop-cost-calculator/llms.txt

## Why Standard LLM Calculators Underestimate Agent Costs
Single-turn calculators miss three real-world cost drivers:
1. **$O(N^2)$ Multi-Turn Context Growth:** Prior turns & tool outputs accumulate on every iteration.
2. **MCP Tool Schema Overhead:** Connecting 20–40 MCP tools adds ~5,000–10,000 static tokens on every turn.
3. **Prompt Caching & Reasoning Tokens:** Cache write premiums (1.25×) vs cache read discounts (0.10×–0.25×) regularly cut multi-turn agent spend by **60–75%**.

## Run Unit Tests
```bash
node test/test_cost_engine.js
```

'use strict';

const assert = require('assert');
const eng = require('../src/cost-engine');

const cfg = {
  turns: 15,
  systemTokens: 3000,
  mcpTools: 25,
  tokensPerMcpTool: 240,
  avgTurnNewInput: 800,
  avgTurnOutput: 500,
  avgReasoningTokens: 400,
  sessionsPerMonth: 1000
};

const results = eng.compareAllModels(cfg);
assert.strictEqual(results.length, 7);
const sonnet = results.find((r) => r.modelId === 'claude-sonnet-4-6');
assert.ok(sonnet.monthlyCachedUsd < sonnet.monthlyNaiveUsd, 'Cached must be cheaper than naive');
assert.ok(sonnet.cacheSavingsPct > 40, 'Expected >40% cache savings on 15-turn loop, got ' + sonnet.cacheSavingsPct);
assert.strictEqual(sonnet.mcpOverheadTokensPerSession, 25 * 240 * 15);
assert.ok(results[0].monthlyCachedUsd <= results[results.length - 1].monthlyCachedUsd, 'Must be sorted ascending');

const md = eng.generateFinOpsMarkdown(cfg, results);
assert.ok(md.includes('AgentLoop FinOps Cost') && md.includes('Claude Sonnet 4.6'));

console.log('AGENT_COST_TESTS_PASSED:', JSON.stringify({
  cheapest: results[0].modelName,
  sonnetNaive: sonnet.monthlyNaiveUsd,
  sonnetCached: sonnet.monthlyCachedUsd,
  sonnetSavingsPct: sonnet.cacheSavingsPct
}));

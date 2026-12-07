(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AgentCostEngine = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Per 1M tokens (USD) reference rates
  const MODELS = [
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'Anthropic', inputPer1M: 3.00, outputPer1M: 15.00, cacheWriteMult: 1.25, cacheReadMult: 0.10, batchMult: 0.50 },
    { id: 'claude-opus-4-6', name: 'Claude Opus 4.6', provider: 'Anthropic', inputPer1M: 15.00, outputPer1M: 75.00, cacheWriteMult: 1.25, cacheReadMult: 0.10, batchMult: 0.50 },
    { id: 'gpt-5', name: 'GPT-5', provider: 'OpenAI', inputPer1M: 2.50, outputPer1M: 10.00, cacheWriteMult: 1.00, cacheReadMult: 0.10, batchMult: 0.50 },
    { id: 'gpt-5-mini', name: 'GPT-5 Mini', provider: 'OpenAI', inputPer1M: 0.25, outputPer1M: 2.00, cacheWriteMult: 1.00, cacheReadMult: 0.10, batchMult: 0.50 },
    { id: 'gemini-2-5-pro', name: 'Gemini 2.5 Pro', provider: 'Google', inputPer1M: 1.25, outputPer1M: 10.00, cacheWriteMult: 1.00, cacheReadMult: 0.25, batchMult: 0.50 },
    { id: 'gemini-2-5-flash', name: 'Gemini 2.5 Flash', provider: 'Google', inputPer1M: 0.15, outputPer1M: 0.60, cacheWriteMult: 1.00, cacheReadMult: 0.25, batchMult: 0.50 },
    { id: 'deepseek-v3', name: 'DeepSeek V3 / R1', provider: 'DeepSeek', inputPer1M: 0.27, outputPer1M: 1.10, cacheWriteMult: 1.00, cacheReadMult: 0.25, batchMult: 0.50 }
  ];

  function pos(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function simulateModel(model, cfg) {
    const turns = Math.max(1, Math.round(pos(cfg.turns, 12)));
    const systemTokens = pos(cfg.systemTokens, 2500);
    const mcpTools = Math.round(pos(cfg.mcpTools, 20));
    const tokensPerMcpTool = pos(cfg.tokensPerMcpTool, 240);
    const avgTurnNewInput = pos(cfg.avgTurnNewInput, 900);
    const avgTurnOutput = pos(cfg.avgTurnOutput, 500);
    const avgReasoningTokens = pos(cfg.avgReasoningTokens, 600);
    const sessionsPerMonth = Math.max(1, Math.round(pos(cfg.sessionsPerMonth, 1000)));

    const mcpSchemaTokens = mcpTools * tokensPerMcpTool;
    const staticPrefix = systemTokens + mcpSchemaTokens;

    let totalUncachedInput = 0;
    let totalCachedRead = 0;
    let totalCacheWrite = 0;
    let totalDynamicInput = 0;
    let totalOutput = 0;

    for (let t = 1; t <= turns; t++) {
      // History grows linearly with each turn -> O(N^2) cumulative input across session
      const historyTokens = (t - 1) * (avgTurnNewInput + avgTurnOutput);
      const turnInput = staticPrefix + historyTokens + avgTurnNewInput;
      totalUncachedInput += turnInput;

      if (t === 1) {
        totalCacheWrite += staticPrefix;
        totalDynamicInput += avgTurnNewInput;
      } else {
        // Static prefix + prior turns hit cache; only latest turn delta is uncached
        totalCachedRead += staticPrefix + historyTokens;
        totalDynamicInput += avgTurnNewInput;
      }
      totalOutput += avgTurnOutput + avgReasoningTokens;
    }

    const inRate = model.inputPer1M / 1e6;
    const outRate = model.outputPer1M / 1e6;

    const sessionNaiveUsd = totalUncachedInput * inRate + totalOutput * outRate;
    const sessionCachedUsd =
      totalCacheWrite * inRate * model.cacheWriteMult +
      totalCachedRead * inRate * model.cacheReadMult +
      totalDynamicInput * inRate +
      totalOutput * outRate;
    const sessionBatchUsd = sessionNaiveUsd * model.batchMult;

    const cacheSavingsPct = sessionNaiveUsd > 0
      ? Math.max(0, Math.round((1 - sessionCachedUsd / sessionNaiveUsd) * 1000) / 10)
      : 0;

    return {
      modelId: model.id,
      modelName: model.name,
      provider: model.provider,
      mcpOverheadTokensPerSession: mcpSchemaTokens * turns,
      totalInputTokensPerSession: totalUncachedInput,
      totalOutputTokensPerSession: totalOutput,
      sessionNaiveUsd: Number(sessionNaiveUsd.toFixed(4)),
      sessionCachedUsd: Number(sessionCachedUsd.toFixed(4)),
      monthlyNaiveUsd: Number((sessionNaiveUsd * sessionsPerMonth).toFixed(2)),
      monthlyCachedUsd: Number((sessionCachedUsd * sessionsPerMonth).toFixed(2)),
      monthlyBatchUsd: Number((sessionBatchUsd * sessionsPerMonth).toFixed(2)),
      cacheSavingsPct
    };
  }

  function compareAllModels(cfg) {
    return MODELS.map(function (m) { return simulateModel(m, cfg || {}); })
      .sort(function (a, b) { return a.monthlyCachedUsd - b.monthlyCachedUsd; });
  }

  function generateFinOpsMarkdown(cfg, results) {
    const c = cfg || {};
    const lines = [
      '# AgentLoop FinOps Cost & Prompt-Caching Report',
      '',
      '- **Workload:** ' + (c.turns || 12) + ' turns/session · ' + (c.mcpTools || 20) + ' MCP tools · ' + (c.sessionsPerMonth || 1000) + ' sessions/month',
      '',
      '| Model | Provider | Monthly Naive | Monthly Cached | Cache Savings | Monthly Batch (50%) |',
      '| --- | --- | ---: | ---: | ---: | ---: |'
    ];
    (results || []).forEach(function (r) {
      lines.push('| ' + r.modelName + ' | ' + r.provider + ' | $' + r.monthlyNaiveUsd.toFixed(2) + ' | $' + r.monthlyCachedUsd.toFixed(2) + ' | ' + r.cacheSavingsPct + '% | $' + r.monthlyBatchUsd.toFixed(2) + ' |');
    });
    return lines.join('\n') + '\n';
  }

  return { MODELS, simulateModel, compareAllModels, generateFinOpsMarkdown };
}));

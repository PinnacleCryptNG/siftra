// Deterministic MVP investigation planner.
// The plan is plain data produced by fixed rules — it is NOT LLM reasoning.

export function buildInvestigationPlan(subject, chainId, { interval, limit }) {
  return [
    {
      task: "identify_asset",
      tool: "query-token-info:search",
      params: { keyword: subject, chainIds: chainId },
    },
    {
      task: "retrieve_metadata",
      tool: "query-token-info:meta",
      params: { chainId },
    },
    {
      task: "retrieve_current_market",
      tool: "query-token-info:dynamic",
      params: { chainId },
    },
    {
      task: "retrieve_recent_history",
      tool: "query-token-info:kline",
      params: { chainId, interval, limit },
    },
    {
      task: "retrieve_security_audit",
      tool: "query-token-audit",
      params: { chainId },
    },
  ];
}

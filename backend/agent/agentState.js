// Plain, serializable agent state. No database, no state-management library.

export function createAgentState(question) {
  return {
    question,
    objective: null,
    token: null,
    chainId: null,
    contractAddress: null,
    focus: null,
    plannedSequence: [],
    toolCalls: [],
    evidence: [],
    findings: [],
    investigationEvents: [],
    iteration: 0,
    status: "received",
    limitations: [],
  };
}

export function addEvent(state, stage, message, opts = {}) {
  const event = { stage, message, timestamp: new Date().toISOString() };
  if (opts.tool) event.tool = opts.tool;
  event.status = opts.status ?? "completed";
  state.investigationEvents.push(event);
  return event;
}

// Appends evidence items with stable sequential ids (ev_1, ev_2, ...).
// Returns the assigned ids so tool calls stay traceable to evidence.
export function addEvidence(state, items) {
  const assigned = [];
  for (const item of items ?? []) {
    const withId = { id: `ev_${state.evidence.length + 1}`, ...item };
    state.evidence.push(withId);
    assigned.push(withId.id);
  }
  return assigned;
}

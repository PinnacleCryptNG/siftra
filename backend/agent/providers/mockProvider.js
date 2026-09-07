// MockProvider — DETERMINISTIC DEVELOPMENT FALLBACK.
//
// This is NOT an AI model. It is a fixed rule table that lets the agent
// architecture run end-to-end without an API key. Every decision it makes is
// deterministic keyword/sequence logic, and results produced with it are
// labeled executionMode: "deterministic_fallback". It must never be presented
// as LLM output.

const USAGE = { inputTokens: 0, outputTokens: 0, note: "mock provider — no model invoked" };

const KNOWN_TOKENS = ["BNB"];

const SECURITY_KEYWORDS = [
  "safe",
  "safety",
  "scam",
  "honeypot",
  "rug",
  "audit",
  "risk",
  "malicious",
  "interact",
  "trust",
];

const MARKET_KEYWORDS = [
  "matter",
  "matters",
  "price",
  "volume",
  "moving",
  "move",
  "momentum",
  "market",
  "now",
  "happening",
  "trend",
];

// Focus-specific tool sequences. The mock proposes these one batch at a time;
// a real LLM provider would choose tools freely from the registry definitions.
const SEQUENCES = {
  security: ["search_token", "get_token_metadata", "audit_token"],
  market: ["search_token", "get_market_data", "get_price_history"],
  general: [
    "search_token",
    "get_token_metadata",
    "get_market_data",
    "get_price_history",
    "audit_token",
  ],
};

function parsePayload(request) {
  const last = request?.messages?.at(-1);
  try {
    return JSON.parse(last?.content ?? "{}");
  } catch {
    return {};
  }
}

export class MockProvider {
  name = "mock";
  isRealLlm = false;

  async generate(request) {
    const payload = parsePayload(request);
    switch (payload.phase) {
      case "objective":
        return this.#objective(payload);
      case "select_tools":
        return this.#selectTools(payload);
      case "final":
        return this.#final(payload);
      default:
        return {
          text: JSON.stringify({ error: `unknown phase "${payload.phase}"` }),
          toolCalls: [],
          usage: USAGE,
        };
    }
  }

  #objective(p) {
    const question = String(p.question ?? "");
    const lower = question.toLowerCase();

    let token = typeof p.tokenHint === "string" && p.tokenHint ? p.tokenHint.toUpperCase() : null;
    if (!token) {
      token =
        KNOWN_TOKENS.find((t) =>
          new RegExp(`\\b\\$?${t}\\b`, "i").test(question),
        ) ?? null;
    }

    const securityHit = SECURITY_KEYWORDS.find((k) => lower.includes(k));
    const marketHit = MARKET_KEYWORDS.find((k) => lower.includes(k));
    const focus = securityHit ? "security" : marketHit ? "market" : "general";

    const objective = !token
      ? "Identify which asset the question refers to"
      : focus === "security"
        ? `Assess whether ${token} is safe to interact with, based on metadata and security audit evidence`
        : focus === "market"
          ? `Determine what currently matters for ${token} based on live market data and recent price history`
          : `Build a general evidence profile of ${token}`;

    return {
      text: JSON.stringify({
        objective,
        token,
        focus,
        sequence: SEQUENCES[focus],
        reason: securityHit
          ? `Question contains security-related term "${securityHit}"`
          : marketHit
            ? `Question contains market-related term "${marketHit}"`
            : "No security or market terms detected; using general profile",
      }),
      toolCalls: [],
      usage: USAGE,
    };
  }

  #selectTools(p) {
    const sequence = Array.isArray(p.sequence) && p.sequence.length > 0
      ? p.sequence
      : SEQUENCES[p.focus] ?? SEQUENCES.general;
    const attempted = new Set(p.attemptedTools ?? []);
    const remaining = sequence.filter((t) => !attempted.has(t));

    if (remaining.length === 0) {
      return {
        text: JSON.stringify({
          sufficient: true,
          reason: "All planned evidence for this objective has been retrieved",
        }),
        toolCalls: [],
        usage: USAGE,
      };
    }

    // Resolution must succeed before any address-based tool can run.
    if (remaining[0] !== "search_token" && !p.contractAddress) {
      return {
        text: JSON.stringify({
          sufficient: false,
          reason: "Asset could not be resolved to a contract address; stopping evidence collection",
        }),
        toolCalls: [],
        usage: USAGE,
      };
    }

    const batch =
      remaining[0] === "search_token" ? [remaining[0]] : remaining.slice(0, 2);

    const toolCalls = batch.map((name, i) => {
      const call = { id: `call_${Date.now()}_${i}`, name };
      if (name === "search_token") {
        call.arguments = {
          keyword: p.token ?? "",
          chainIds: p.chainId ?? "56",
        };
        call.reason = "The asset must be resolved to a chain and contract address first";
      } else {
        call.arguments = {
          chainId: p.chainId,
          contractAddress: p.contractAddress,
        };
        if (name === "get_price_history") {
          call.arguments.interval = "1h";
          call.arguments.limit = 24;
          call.reason = "Recent price movement requires historical comparison";
        } else if (name === "get_market_data") {
          call.reason = "The objective requires current market conditions";
        } else if (name === "get_token_metadata") {
          call.reason = "Identity and audit-status metadata informs the safety assessment";
        } else if (name === "audit_token") {
          call.reason = "A security question requires the contract audit";
        }
      }
      return call;
    });

    return { text: "", toolCalls, usage: USAGE };
  }

  #final(p) {
    const findings = Array.isArray(p.rankedFindings) ? p.rankedFindings : [];
    const raw = p.observationsRaw ?? {};
    const lines = [];

    lines.push(
      `Deterministic fallback summary (mock provider — no LLM configured). Objective: ${p.objective ?? "n/a"}.`,
    );

    if (findings.length > 0) {
      lines.push(
        `Findings that passed deterministic verification, by attention priority: ` +
          findings
            .map(
              (f) =>
                `#${f.rank} ${f.statement} (status: ${f.status}, confidence: ${f.confidence}, evidence: ${f.evidenceIds.join("/")})`,
            )
            .join("; ") +
          ".",
      );
    } else {
      lines.push(
        "No signal candidates crossed the deterministic attention thresholds in this window.",
      );
    }

    const identity = p.tokenIdentity ?? raw.tokenIdentity;
    if (identity && (identity.name || identity.symbol || identity.contractAddress || identity.network)) {
      const parts = [];
      if (identity.name) parts.push(`name ${identity.name}`);
      if (identity.symbol) parts.push(`symbol ${identity.symbol}`);
      if (identity.network) parts.push(`network ${identity.network}`);
      if (identity.native) parts.push("native asset (no contract)");
      else if (identity.contractAddress) parts.push(`contract ${identity.contractAddress}`);
      lines.push(`Retrieved identity: ${parts.join(", ")}.`);
    }

    if (typeof raw.currentPriceUsd === "number") {
      lines.push(
        `Current price $${raw.currentPriceUsd.toFixed(2)}` +
          (typeof raw.percentChange24h === "number"
            ? ` (${raw.percentChange24h}% over 24h)`
            : "") +
          (typeof raw.volume24hUsd === "number"
            ? `, 24h volume $${Math.round(raw.volume24hUsd).toLocaleString("en-US")}`
            : "") +
          ".",
      );
    }

    if (typeof p.auditSummary === "string" && p.auditSummary) {
      lines.push(p.auditSummary);
    }

    const limitations = Array.isArray(p.limitations) ? p.limitations : [];
    if (limitations.length > 0) {
      lines.push(`Limitations: ${limitations.join(" ")}`);
    }

    return { text: lines.join(" "), toolCalls: [], usage: USAGE };
  }
}

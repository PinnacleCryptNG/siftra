// Application-level tool registry — the ONLY surface the LLM can act through.
//
// SECURITY BOUNDARY:
// - Providers receive tool definitions (name/description/inputSchema) only.
// - Tool calls are executed exclusively via executeTool(), which rejects
//   unknown tool names and invalid arguments.
// - Every execute function is a plain JS function that calls the existing
//   Binance skill adapters. No shell, no CLI, no dynamic code, no filesystem.

import {
  searchToken,
  getTokenMeta,
  getTokenDynamic,
  getTokenKline,
} from "../agent_os/tokenInfo.js";
import { auditToken } from "../agent_os/tokenAudit.js";
import {
  makeEvidence,
  normalizeSearchHit,
  normalizeMeta,
  normalizeDynamic,
  normalizeKline,
  normalizeAudit,
} from "../investigation/normalize.js";

const SOURCE = "binance-web3";
const CHAIN_IDS = ["1", "56", "8453", "CT_501"];
const KLINE_INTERVALS = [
  "1s", "1min", "3min", "5min", "15min", "30min",
  "1h", "2h", "4h", "6h", "8h", "12h", "1d", "3d", "1w", "1m",
];

const addressArgs = {
  chainId: {
    type: "string",
    description: `Chain id: ${CHAIN_IDS.join(", ")}`,
  },
  contractAddress: {
    type: "string",
    description: "Token contract address (native coins use the 0xeee... placeholder)",
  },
};

function evidenceCtx(subject, args, tool) {
  return {
    subject: subject ?? null,
    chainId: args.chainId ?? null,
    contractAddress: args.contractAddress ?? null,
    source: SOURCE,
    tool,
  };
}

const TOOLS = {
  search_token: {
    name: "search_token",
    description:
      "Search for a token by symbol, name, or contract address and resolve it to a chain id and contract address. Must run before address-based tools.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", description: "Symbol, name, or contract address" },
        chainIds: {
          type: "string",
          description: `Optional comma-separated chain ids (${CHAIN_IDS.join(", ")})`,
        },
      },
      required: ["keyword"],
    },
    async execute(args, ctx) {
      const res = await searchToken(args.keyword, args.chainIds ?? undefined);
      if (!res.ok) return { ok: false, error: res.error };
      const keyword = String(args.keyword ?? "").trim();
      const subject = (ctx?.subject ?? keyword).toUpperCase();
      const hits = res.data ?? [];
      const addrEq = (a, b) =>
        String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
      const hit =
        hits.find((t) => addrEq(t.contractAddress, keyword)) ??
        hits.find((t) =>
          (t.tokenAddresses ?? []).some((a) =>
            addrEq(a.contractAddress, keyword),
          ),
        ) ??
        hits.find(
          (t) =>
            String(t.symbol ?? "").toUpperCase() === subject &&
            (t.tokenAddresses ?? []).some((a) => a.nativeAddressFlag === true),
        ) ??
        hits.find((t) => String(t.symbol ?? "").toUpperCase() === subject) ??
        null;
      if (!hit) {
        return {
          ok: false,
          error: {
            type: "token_not_resolved",
            message: `No token matching "${subject}" found in search results`,
          },
        };
      }
      const ectx = {
        subject: (hit.symbol || ctx?.subject || keyword).toUpperCase(),
        chainId: hit.chainId,
        contractAddress: hit.contractAddress,
        source: SOURCE,
        tool: "query-token-info:search",
      };
      const evidence = [
        makeEvidence({
          ...ectx,
          metric: "token_resolution",
          currentValue: hit.contractAddress,
          supportingData: {
            name: hit.name,
            symbol: hit.symbol,
            tokenId: hit.tokenId,
            native: (hit.tokenAddresses ?? []).some(
              (a) => a.nativeAddressFlag === true,
            ),
            riskLevel: hit.riskLevel ?? null,
          },
        }),
        ...normalizeSearchHit(hit, ectx),
      ];
      return {
        ok: true,
        evidence,
        resolution: {
          chainId: hit.chainId,
          contractAddress: hit.contractAddress,
          symbol: hit.symbol,
          name: hit.name,
        },
      };
    },
  },

  get_token_metadata: {
    name: "get_token_metadata",
    description:
      "Retrieve static token metadata: name, symbol, decimals, links, whitelist/blacklist status, description.",
    inputSchema: {
      type: "object",
      properties: addressArgs,
      required: ["chainId", "contractAddress"],
    },
    async execute(args, ctx) {
      const res = await getTokenMeta(args.chainId, args.contractAddress);
      if (!res.ok) return { ok: false, error: res.error };
      return {
        ok: true,
        evidence: normalizeMeta(
          res.data,
          evidenceCtx(ctx?.subject, args, "query-token-info:meta"),
        ),
      };
    },
  },

  get_market_data: {
    name: "get_market_data",
    description:
      "Retrieve real-time market data: price, 24h change, volume, liquidity, market cap, holders.",
    inputSchema: {
      type: "object",
      properties: addressArgs,
      required: ["chainId", "contractAddress"],
    },
    async execute(args, ctx) {
      const res = await getTokenDynamic(args.chainId, args.contractAddress);
      if (!res.ok) return { ok: false, error: res.error };
      return {
        ok: true,
        evidence: normalizeDynamic(
          res.data,
          evidenceCtx(ctx?.subject, args, "query-token-info:dynamic"),
        ),
      };
    },
  },

  get_price_history: {
    name: "get_price_history",
    description:
      "Retrieve recent OHLCV candles for trend/deviation analysis. Defaults to 24 hourly candles.",
    inputSchema: {
      type: "object",
      properties: {
        ...addressArgs,
        interval: {
          type: "string",
          description: `Candle interval, one of: ${KLINE_INTERVALS.join(", ")} (default 1h)`,
        },
        limit: { type: "number", description: "Number of candles, 1-500 (default 24)" },
      },
      required: ["chainId", "contractAddress"],
    },
    async execute(args, ctx) {
      const interval = args.interval ?? "1h";
      if (!KLINE_INTERVALS.includes(interval)) {
        return {
          ok: false,
          error: {
            type: "invalid_arguments",
            message: `interval "${interval}" is not supported`,
          },
        };
      }
      const limit = Math.max(1, Math.min(500, Math.trunc(args.limit ?? 24)));
      const res = await getTokenKline(
        args.chainId,
        args.contractAddress,
        interval,
        limit,
      );
      if (!res.ok) return { ok: false, error: res.error };
      const { candles, evidence } = normalizeKline(
        res.data,
        interval,
        evidenceCtx(ctx?.subject, args, "query-token-info:kline"),
      );
      return { ok: true, evidence, info: { candleCount: candles.length } };
    },
  },

  audit_token: {
    name: "audit_token",
    description:
      "Run the Binance security audit on a token contract: risk level, taxes, honeypot/scam checks. Not available for native chain coins.",
    inputSchema: {
      type: "object",
      properties: addressArgs,
      required: ["chainId", "contractAddress"],
    },
    async execute(args, ctx) {
      const res = await auditToken(args.chainId, args.contractAddress);
      if (!res.ok) return { ok: false, error: res.error };
      const available = res.audit.available === true;
      return {
        ok: true,
        evidence: normalizeAudit(
          res.audit,
          evidenceCtx(ctx?.subject, args, "query-token-audit"),
        ),
        info: {
          auditAvailable: available,
          ...(available
            ? { riskLevelEnum: res.audit.riskLevelEnum }
            : { reason: res.audit.reason }),
        },
      };
    },
  },
};

function validateArgs(schema, args) {
  if (args === null || typeof args !== "object" || Array.isArray(args)) {
    return "arguments must be a plain object";
  }
  for (const key of schema.required ?? []) {
    if (!(key in args)) return `missing required argument "${key}"`;
  }
  for (const [key, value] of Object.entries(args)) {
    const prop = schema.properties?.[key];
    if (!prop) return `unknown argument "${key}"`;
    if (prop.type === "string" && typeof value !== "string") {
      return `argument "${key}" must be a string`;
    }
    if (prop.type === "number" && typeof value !== "number") {
      return `argument "${key}" must be a number`;
    }
  }
  return null;
}

// Definitions only — safe to hand to any provider (no execute functions).
export function getToolDefinitions() {
  return Object.values(TOOLS).map(({ name, description, inputSchema }) => ({
    name,
    description,
    inputSchema,
  }));
}

export function listToolNames() {
  return Object.keys(TOOLS);
}

// The single execution gateway for provider-requested tool calls.
export async function executeTool(name, args, ctx = {}) {
  const tool = TOOLS[name];
  if (!tool) {
    return {
      ok: false,
      error: {
        type: "unknown_tool",
        message: `Tool "${String(name)}" is not registered. Available: ${Object.keys(TOOLS).join(", ")}`,
      },
    };
  }
  const validationError = validateArgs(tool.inputSchema, args);
  if (validationError) {
    return {
      ok: false,
      error: { type: "invalid_arguments", message: validationError },
    };
  }
  try {
    return await tool.execute(args, ctx);
  } catch (err) {
    return {
      ok: false,
      error: { type: "tool_execution_error", message: err.message },
    };
  }
}

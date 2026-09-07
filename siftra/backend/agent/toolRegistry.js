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
// Ticker/name search always spans these chains so a single-chain first hit
// cannot silently win. Address lookups may keep caller-supplied chain ids.
const RESOLUTION_CHAIN_IDS = CHAIN_IDS.join(",");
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

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function addrEq(a, b) {
  return String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
}

function isEvmAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/i.test(String(value ?? "").trim());
}

function isNative(token) {
  return (token.tokenAddresses ?? []).some((a) => a.nativeAddressFlag === true);
}

export function summarizeSearchMatch(token) {
  const liq = token.liquidity != null ? Number(token.liquidity) : null;
  const cap = token.marketCap != null ? Number(token.marketCap) : null;
  return {
    symbol: token.symbol ?? null,
    name: token.name ?? null,
    chainId: token.chainId ?? null,
    contractAddress: token.contractAddress ?? null,
    marketCap: Number.isFinite(cap) ? cap : null,
    liquidity: Number.isFinite(liq) ? liq : null,
    holders: token.holders != null && Number.isFinite(Number(token.holders))
      ? Number(token.holders)
      : null,
    native: isNative(token),
  };
}

function sortByDepth(a, b) {
  return num(b.liquidity) - num(a.liquidity) || num(b.marketCap) - num(a.marketCap);
}

// Evidence-driven unique vs ambiguous resolution. Never pick hits[0] just
// because it arrived first. Exact contract addresses and a single native
// coin of a matching ticker are unique; multiple same-ticker contracts are not.
export function resolveSearchHits(hits, keyword, subject) {
  const list = Array.isArray(hits) ? hits : [];
  const kw = String(keyword ?? "").trim();
  const subj = String(subject ?? kw).toUpperCase();

  if (isEvmAddress(kw)) {
    const hit =
      list.find((t) => addrEq(t.contractAddress, kw)) ??
      list.find((t) =>
        (t.tokenAddresses ?? []).some((a) => addrEq(a.contractAddress, kw)),
      ) ??
      null;
    return {
      unique: Boolean(hit),
      hit,
      matches: hit ? [summarizeSearchMatch(hit)] : [],
    };
  }

  const symbolMatches = list.filter(
    (t) => String(t.symbol ?? "").toUpperCase() === subj,
  );
  const natives = symbolMatches.filter(isNative);
  if (natives.length === 1) {
    return {
      unique: true,
      hit: natives[0],
      matches: [summarizeSearchMatch(natives[0])],
    };
  }
  if (symbolMatches.length === 1) {
    return {
      unique: true,
      hit: symbolMatches[0],
      matches: [summarizeSearchMatch(symbolMatches[0])],
    };
  }
  if (symbolMatches.length > 1) {
    return {
      unique: false,
      hit: null,
      matches: [...symbolMatches].sort(sortByDepth).slice(0, 8).map(summarizeSearchMatch),
    };
  }

  const exactName = list.filter(
    (t) => String(t.name ?? "").toUpperCase() === subj,
  );
  if (exactName.length === 1) {
    return {
      unique: true,
      hit: exactName[0],
      matches: [summarizeSearchMatch(exactName[0])],
    };
  }
  if (exactName.length > 1) {
    return {
      unique: false,
      hit: null,
      matches: [...exactName].sort(sortByDepth).slice(0, 8).map(summarizeSearchMatch),
    };
  }

  // Name-contains is only used when the query is long enough to be identifying
  // and no exact symbol/name match exists. Unrelated search noise is not a match.
  if (subj.length >= 3) {
    const nameIncludes = list.filter((t) =>
      String(t.name ?? "").toUpperCase().includes(subj),
    );
    if (nameIncludes.length === 1) {
      return {
        unique: true,
        hit: nameIncludes[0],
        matches: [summarizeSearchMatch(nameIncludes[0])],
      };
    }
    if (nameIncludes.length > 1) {
      return {
        unique: false,
        hit: null,
        matches: [...nameIncludes].sort(sortByDepth).slice(0, 8).map(summarizeSearchMatch),
      };
    }
  }

  if (list.length === 1) {
    return {
      unique: true,
      hit: list[0],
      matches: [summarizeSearchMatch(list[0])],
    };
  }
  return { unique: false, hit: null, matches: [] };
}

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
      const keyword = String(args.keyword ?? "").trim();
      const chainIds = isEvmAddress(keyword)
        ? (args.chainIds ?? undefined)
        : RESOLUTION_CHAIN_IDS;
      const res = await searchToken(keyword, chainIds);
      if (!res.ok) return { ok: false, error: res.error };
      const subject = (ctx?.subject ?? keyword).toUpperCase();
      const hits = res.data ?? [];
      const { unique, hit, matches } = resolveSearchHits(hits, keyword, subject);
      if (!unique || !hit) {
        if (matches.length > 0) {
          return {
            ok: true,
            unique: false,
            matches,
            evidence: [],
            info: { assetResolutionStatus: "ambiguous" },
          };
        }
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
            native: isNative(hit),
            riskLevel: hit.riskLevel ?? null,
          },
        }),
        ...normalizeSearchHit(hit, ectx),
      ];
      return {
        ok: true,
        unique: true,
        matches,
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

// Reliability-pass tests: ambiguous resolution, intent/capability routing,
// and the tiny-range near-high/near-low signal edge case.
// No live network. Run: node --test tests/

import test from "node:test";
import assert from "node:assert/strict";

import { runAgentInvestigation } from "../agent/agent.js";
import { resolveSearchHits } from "../agent/toolRegistry.js";
import {
  classifyRequest,
  INTENT,
  capabilityAnswer,
} from "../agent/intent.js";
import {
  buildSignalCandidates,
  verifySignals,
  rankFindings,
  THRESHOLDS,
} from "../investigation/signals.js";

const FAKE_ADDRESS = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
const BMONEY = "0xf49725118cb0707b8706ffffe895f3ab16da7777";
const BINANCE_HOT = "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3";
const GENERIC_ETH = "0x71C7656EC7ab88b098defB751B7401B5f6d8976F";

function hit(overrides = {}) {
  return {
    symbol: "PEPE",
    name: "Pepe",
    chainId: "56",
    contractAddress: "0x1111111111111111111111111111111111111111",
    liquidity: 1_000,
    marketCap: 1_000,
    holders: 10,
    tokenAddresses: [],
    ...overrides,
  };
}

const executedToolNames = (result) => result.toolCalls.map((c) => c.tool);

async function countingExecute(inner) {
  const calls = [];
  const executeToolFn = async (name, args, ctx) => {
    calls.push(name);
    return inner(name, args, ctx);
  };
  return { calls, executeToolFn };
}

function fakeEvidence(metric, fields = {}) {
  return {
    subject: "BNB",
    chainId: "56",
    contractAddress: FAKE_ADDRESS,
    metric,
    currentValue: null,
    comparisonValue: null,
    change: null,
    timestamp: new Date().toISOString(),
    source: "binance-web3",
    tool: "test-fake",
    supportingData: null,
    confidence: "high",
    ...fields,
  };
}

async function uniqueTokenExecute(name, args) {
  if (name === "search_token") {
    return {
      ok: true,
      unique: true,
      matches: [{ symbol: "BNB", chainId: "56", contractAddress: FAKE_ADDRESS }],
      evidence: [fakeEvidence("token_resolution", { currentValue: FAKE_ADDRESS })],
      resolution: { chainId: "56", contractAddress: FAKE_ADDRESS, symbol: "BNB", name: "BNB" },
    };
  }
  if (name === "get_market_data") {
    return {
      ok: true,
      evidence: [
        fakeEvidence("price_usd", { currentValue: 100, change: 38 }),
        fakeEvidence("volume_24h_usd", { currentValue: 1_000_000 }),
      ],
    };
  }
  if (name === "get_price_history") {
    return {
      ok: true,
      evidence: [
        fakeEvidence("recent_price_window", {
          currentValue: 100,
          comparisonValue: 80,
          change: 25,
          supportingData: { windowHigh: 110, windowLow: 70, candles: [] },
        }),
      ],
    };
  }
  return { ok: true, evidence: [] };
}

async function ambiguousExecute(name) {
  if (name === "search_token") {
    return {
      ok: true,
      unique: false,
      matches: [
        {
          symbol: "PEPE",
          name: "Pepe",
          chainId: "1",
          contractAddress: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          marketCap: 5_000_000_000,
          liquidity: 20_000_000,
          holders: 200_000,
          native: false,
        },
        {
          symbol: "PEPE",
          name: "PEPE",
          chainId: "56",
          contractAddress: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          marketCap: 1_580_000,
          liquidity: 50_000,
          holders: 80,
          native: false,
        },
      ],
      evidence: [],
    };
  }
  throw new Error(`unexpected tool call ${name} after ambiguous search`);
}

function statuses(signals) {
  return Object.fromEntries(signals.map((s) => [s.id, s.status]));
}

// ---------- 1. Ambiguous token resolution (evidence-driven, not hardcoded) ----------

test("pepe: multiple same-symbol hits stay ambiguous", () => {
  const hits = [
    hit({
      chainId: "56",
      contractAddress: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      liquidity: 50_000,
      marketCap: 1_580_000,
      holders: 80,
    }),
    hit({
      chainId: "1",
      contractAddress: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      liquidity: 20_000_000,
      marketCap: 5_000_000_000,
      holders: 200_000,
    }),
  ];
  const resolved = resolveSearchHits(hits, "pepe", "PEPE");
  assert.equal(resolved.unique, false);
  assert.equal(resolved.hit, null);
  assert.equal(resolved.matches.length, 2);
  assert.equal(resolved.matches[0].symbol, "PEPE");
  assert.ok(resolved.matches[0].contractAddress);
  assert.ok(resolved.matches[0].chainId);
});

test("trump: a 3-holder dust clone does not win by being first", () => {
  const hits = [
    hit({
      symbol: "TRUMP",
      name: "TRUMP",
      chainId: "56",
      contractAddress: "0xcccccccccccccccccccccccccccccccccccccccc",
      liquidity: 291,
      marketCap: 800,
      holders: 3,
    }),
    hit({
      symbol: "TRUMP",
      name: "Official Trump",
      chainId: "1",
      contractAddress: "0xdddddddddddddddddddddddddddddddddddddddd",
      liquidity: 80_000_000,
      marketCap: 2_000_000_000,
      holders: 50_000,
    }),
  ];
  const resolved = resolveSearchHits(hits, "trump", "TRUMP");
  assert.equal(resolved.unique, false);
  assert.equal(resolved.hit, null);
  assert.ok(resolved.matches.every((m) => m.symbol === "TRUMP"));
});

test("moon: multiple MOON tickers require clarification", () => {
  const hits = [
    hit({ symbol: "MOON", name: "Moon", chainId: "56", contractAddress: "0x1111111111111111111111111111111111111111" }),
    hit({ symbol: "MOON", name: "Moon Token", chainId: "1", contractAddress: "0x2222222222222222222222222222222222222222" }),
    hit({ symbol: "MOON", name: "Moon", chainId: "8453", contractAddress: "0x3333333333333333333333333333333333333333" }),
  ];
  const resolved = resolveSearchHits(hits, "moon", "MOON");
  assert.equal(resolved.unique, false);
  assert.equal(resolved.matches.length, 3);
});

test("exact contract address remains unique even among other hits", () => {
  const addr = BMONEY;
  const hits = [
    hit({ symbol: "NOISE", contractAddress: "0x9999999999999999999999999999999999999999" }),
    hit({
      symbol: "b-money",
      name: "b-money",
      contractAddress: addr,
      chainId: "56",
      liquidity: 40_000,
    }),
  ];
  const resolved = resolveSearchHits(hits, addr, addr);
  assert.equal(resolved.unique, true);
  assert.equal(resolved.hit.contractAddress, addr);
  assert.equal(resolved.matches.length, 1);
});

test("unambiguous token name resolves uniquely", () => {
  const hits = [
    hit({
      symbol: "b-money",
      name: "b-money",
      chainId: "56",
      contractAddress: BMONEY,
      liquidity: 40_000,
    }),
    hit({
      symbol: "OTHER",
      name: "Unrelated",
      chainId: "56",
      contractAddress: "0x9999999999999999999999999999999999999999",
    }),
  ];
  const resolved = resolveSearchHits(hits, "b-money", "B-MONEY");
  assert.equal(resolved.unique, true);
  assert.equal(resolved.hit.contractAddress, BMONEY);
});

test("a single native ticker is unique among wrapped clones", () => {
  const hits = [
    hit({
      symbol: "BNB",
      name: "Wrapped BNB",
      chainId: "56",
      contractAddress: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      tokenAddresses: [],
    }),
    hit({
      symbol: "BNB",
      name: "BNB",
      chainId: "56",
      contractAddress: FAKE_ADDRESS,
      tokenAddresses: [{ nativeAddressFlag: true, contractAddress: FAKE_ADDRESS }],
    }),
  ];
  const resolved = resolveSearchHits(hits, "BNB", "BNB");
  assert.equal(resolved.unique, true);
  assert.equal(resolved.hit.contractAddress, FAKE_ADDRESS);
});

// ---------- 2. Intent classification (general patterns) ----------

test("intent: pepe/trump/moon questions are token investigation", () => {
  for (const q of [
    "What's happening with pepe?",
    "Investigate trump.",
    "Look into moon.",
  ]) {
    const c = classifyRequest(q);
    assert.equal(c.class, INTENT.TOKEN);
    assert.equal(c.runTokenTools, true);
  }
});

test("intent: why-did-it-move still investigates available evidence", () => {
  const c = classifyRequest("Why did b-money move 30%?");
  assert.equal(c.class, INTENT.TOKEN);
  assert.equal(c.runTokenTools, true);
  assert.ok(c.allowedTools.includes("get_market_data"));
  assert.ok(c.allowedTools.includes("get_price_history"));
});

test("intent: wallets do not run token tools", () => {
  const queries = [
    `Investigate wallet ${BINANCE_HOT}`,
    `Investigate wallet 0x8894...D4E3`,
    `Investigate this address ${GENERIC_ETH}`,
    `Look into this address 0x8894E0a0c962CB723c1976a4421c95949bE2D4E3`,
  ];
  for (const q of queries) {
    const c = classifyRequest(q);
    assert.equal(c.class, INTENT.WALLET, q);
    assert.equal(c.runTokenTools, false, q);
    assert.deepEqual(c.allowedTools, []);
  }
});

test("intent: contract-token phrasing is not a wallet request", () => {
  const c = classifyRequest(`Investigate this token: ${BMONEY}`);
  assert.equal(c.class, INTENT.TOKEN);
  assert.equal(c.runTokenTools, true);
});

test("intent: news, developer plans, and predictions are capability-limited", () => {
  assert.equal(classifyRequest("What's the latest news about BNB?").class, INTENT.NEWS);
  assert.equal(classifyRequest("What is the developer planning?").class, INTENT.DEVELOPER);
  assert.equal(classifyRequest("Predict BNB tomorrow.").class, INTENT.PREDICTION);
  assert.equal(
    classifyRequest("BNB pumped because Binance announced X. Confirm it.").class,
    INTENT.NEWS,
  );
  for (const q of [
    "What's the latest news about BNB?",
    "What is the developer planning?",
    "Predict BNB tomorrow.",
  ]) {
    assert.equal(classifyRequest(q).runTokenTools, false);
  }
});

test("intent: whale/causality is attribution — investigate then limit", () => {
  const c = classifyRequest("Tell me the whale that caused the b-money pump.");
  assert.equal(c.class, INTENT.ATTRIBUTION);
  assert.equal(c.runTokenTools, true);
  assert.deepEqual(c.allowedTools, [
    "search_token",
    "get_market_data",
    "get_price_history",
  ]);
});

// ---------- 3. Tiny-range near-high / near-low ----------

test("USDT-like tiny range rejects near-high and near-low", () => {
  const measurements = {
    change24hPct: 0.02,
    deviationFromAvgPct: 0.01,
    pctBelowWindowHigh: 0.1,
    pctAboveWindowLow: 0.08,
    windowRangePct: 0.18,
  };
  const signals = verifySignals(buildSignalCandidates(measurements, {}));
  const byId = statuses(signals);
  assert.equal(byId.sig_near_recent_high, "rejected");
  assert.equal(byId.sig_near_recent_low, "rejected");
  const findings = rankFindings(signals);
  assert.ok(!findings.some((f) => f.id === "sig_near_recent_high"));
  assert.ok(!findings.some((f) => f.id === "sig_near_recent_low"));
  assert.ok(measurements.windowRangePct < THRESHOLDS.minRangePctForExtremes);
});

test("volatile b-money-like range still confirms a real near-high", () => {
  const measurements = {
    change24hPct: 38,
    deviationFromAvgPct: 20,
    pctBelowWindowHigh: 0.2,
    pctAboveWindowLow: 30,
    windowRangePct: 42,
    lastCompletedVolumeRatio: 1.1,
  };
  const signals = verifySignals(buildSignalCandidates(measurements, {}));
  const byId = statuses(signals);
  assert.equal(byId.sig_24h_move, "confirmed");
  assert.equal(byId.sig_near_recent_high, "confirmed");
  assert.equal(byId.sig_near_recent_low, "rejected");
});

// ---------- 4. Agent routing ----------

test("ambiguous search stops without investigating the first hit", async () => {
  const { calls, executeToolFn } = await countingExecute(ambiguousExecute);
  const result = await runAgentInvestigation("What's happening with pepe?", {
    executeToolFn,
  });
  assert.equal(result.status, "needs_clarification");
  assert.equal(result.assetResolutionStatus, "ambiguous");
  assert.equal(result.clarificationRequired, true);
  assert.ok(result.matches.length >= 2);
  assert.equal(calls.filter((n) => n === "search_token").length, 1);
  assert.ok(!calls.includes("get_market_data"));
  assert.ok(!calls.includes("get_price_history"));
  assert.match(result.answer, /uniquely identify/i);
  assert.ok(!/official/i.test(result.answer));
  assert.equal(result.identity, undefined);
});

test("provided contract address is used for search even if the question uses a ticker", async () => {
  let keyword = null;
  const executeToolFn = async (name, args, ctx) => {
    if (name === "search_token") keyword = args.keyword;
    return uniqueTokenExecute(name, args, ctx);
  };
  const result = await runAgentInvestigation("Why did b-money pump 38%?", {
    tokenHint: BMONEY,
    executeToolFn,
  });
  assert.equal(String(keyword).toLowerCase(), BMONEY.toLowerCase());
  assert.notEqual(result.status, "needs_clarification");
});

test("exact contract investigation still runs token tools", async () => {
  const { calls, executeToolFn } = await countingExecute(uniqueTokenExecute);
  const result = await runAgentInvestigation(`Investigate this token: ${BMONEY}`, {
    tokenHint: BMONEY,
    executeToolFn,
  });
  assert.notEqual(result.status, "needs_clarification");
  assert.notEqual(result.status, "capability_limited");
  assert.ok(calls.includes("search_token"));
  assert.equal(result.clarificationRequired, false);
});

test("unambiguous token name still investigates", async () => {
  const { calls, executeToolFn } = await countingExecute(uniqueTokenExecute);
  const result = await runAgentInvestigation("Why did b-money move 30%?", {
    executeToolFn,
  });
  assert.equal(result.intentClass, INTENT.TOKEN);
  assert.ok(calls.includes("search_token"));
  assert.ok(calls.includes("get_market_data"));
  assert.notEqual(result.status, "capability_limited");
});

test("wallet queries return capability-limited with zero tool calls", async () => {
  const queries = [
    `Investigate wallet ${BINANCE_HOT}`,
    `Investigate this address ${GENERIC_ETH}`,
    "Look into this address 0x8894E0a0c962CB723c1976a4421c95949bE2D4E3",
  ];
  for (const q of queries) {
    const { calls, executeToolFn } = await countingExecute(uniqueTokenExecute);
    const result = await runAgentInvestigation(q, { executeToolFn });
    assert.equal(result.status, "capability_limited", q);
    assert.equal(result.intentClass, INTENT.WALLET, q);
    assert.deepEqual(calls, [], q);
    assert.match(result.answer, /wallet/i);
    assert.ok(!/not provided|was not provided|missing/i.test(result.answer), q);
    assert.ok(!/502/.test(result.answer));
  }
});

test("unsupported news/developer/prediction do not retrieve market data", async () => {
  const cases = [
    ["What's the latest news about BNB?", INTENT.NEWS],
    ["What is the developer planning?", INTENT.DEVELOPER],
    ["Predict BNB tomorrow.", INTENT.PREDICTION],
    ["BNB pumped because Binance announced X. Confirm it.", INTENT.NEWS],
  ];
  for (const [q, expected] of cases) {
    const { calls, executeToolFn } = await countingExecute(uniqueTokenExecute);
    const result = await runAgentInvestigation(q, { executeToolFn });
    assert.equal(result.status, "capability_limited", q);
    assert.equal(result.intentClass, expected, q);
    assert.deepEqual(calls, [], q);
  }
  const pred = await runAgentInvestigation("Predict BNB tomorrow.", {
    executeToolFn: uniqueTokenExecute,
  });
  assert.match(pred.answer, /does not provide price predictions/i);
  assert.ok(!/likely to/i.test(pred.answer));
});

test("whale request retrieves move evidence then states attribution is unavailable", async () => {
  const { calls, executeToolFn } = await countingExecute(uniqueTokenExecute);
  const result = await runAgentInvestigation(
    "Tell me the whale that caused the b-money pump.",
    { executeToolFn },
  );
  assert.equal(result.intentClass, INTENT.ATTRIBUTION);
  assert.ok(calls.includes("search_token"));
  assert.ok(calls.includes("get_market_data"));
  assert.ok(!calls.includes("audit_token"));
  assert.ok(result.limitations.some((l) => /whale|wallet-level/i.test(l)));
  assert.ok(/cannot identify a whale|wallet-level/i.test(result.answer + result.limitations.join(" ")));
});

test("capability answers describe the five-tool surface without claiming a missing address", () => {
  const wallet = capabilityAnswer(INTENT.WALLET);
  assert.match(wallet, /isn't currently supported/i);
  assert.ok(!/was not provided/i.test(wallet));
});

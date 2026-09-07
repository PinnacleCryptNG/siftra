// OpenAI provider selection + normalization tests. No network calls; no real
// key required. Uses a sentinel value to prove secrets never leak into
// provider metadata.

import test from "node:test";
import assert from "node:assert/strict";

import { resolveProvider } from "../agent/llmProvider.js";
import {
  OpenAIProvider,
  toOpenAiTools,
  normalizeOpenAIResponse,
} from "../agent/providers/openaiProvider.js";
import { getToolDefinitions, executeTool } from "../agent/toolRegistry.js";

const SENTINEL_KEY = "sk-test-sentinel-value-must-never-appear-000";

function withEnv(vars, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

// ---------- 1. OpenAI provider selected when key exists ----------

test("1: resolveProvider selects OpenAI when OPENAI_API_KEY exists", () => {
  withEnv({ OPENAI_API_KEY: SENTINEL_KEY }, () => {
    const resolved = resolveProvider();
    assert.equal(resolved.provider.name, "openai");
    assert.equal(resolved.provider.isRealLlm, true);
    assert.equal(resolved.executionMode, "llm");
    assert.ok(resolved.detectedKeyNames.includes("OPENAI_API_KEY"));
  });
});

// ---------- 2. Mock remains selected without a key ----------

test("2: resolveProvider keeps MockProvider without OPENAI_API_KEY", () => {
  withEnv({ OPENAI_API_KEY: undefined }, () => {
    const resolved = resolveProvider();
    assert.equal(resolved.provider.name, "mock");
    assert.equal(resolved.provider.isRealLlm, false);
    assert.equal(resolved.executionMode, "deterministic_fallback");
  });
});

// ---------- 3. Key value never appears in provider metadata ----------

test("3: API key value never leaks into provider metadata", () => {
  withEnv({ OPENAI_API_KEY: SENTINEL_KEY }, () => {
    const resolved = resolveProvider();
    const serializedResolved = JSON.stringify(resolved);
    const serializedProvider = JSON.stringify(resolved.provider);
    assert.ok(!serializedResolved.includes(SENTINEL_KEY));
    assert.ok(!serializedProvider.includes(SENTINEL_KEY));
    // Instance carries no credential-bearing fields at all.
    assert.deepEqual(
      Object.keys(resolved.provider).sort(),
      ["isRealLlm", "model", "name"],
    );
  });
});

// ---------- 4. Tool-call normalization ----------

test("4: normalizeOpenAIResponse maps tool calls correctly", () => {
  const completion = {
    model: "gpt-5.6-terra",
    usage: { prompt_tokens: 120, completion_tokens: 30 },
    choices: [
      {
        message: {
          content: null,
          tool_calls: [
            {
              id: "call_abc",
              function: {
                name: "get_market_data",
                arguments: '{"chainId":"56","contractAddress":"0xeee"}',
              },
            },
            {
              id: "call_bad",
              function: { name: "get_price_history", arguments: "{not json" },
            },
            { id: "call_noname", function: { arguments: "{}" } },
          ],
        },
      },
    ],
  };
  const result = normalizeOpenAIResponse(completion);
  assert.equal(result.toolCalls.length, 2, "nameless calls are dropped");
  assert.deepEqual(result.toolCalls[0], {
    id: "call_abc",
    name: "get_market_data",
    arguments: { chainId: "56", contractAddress: "0xeee" },
  });
  assert.deepEqual(
    result.toolCalls[1].arguments,
    {},
    "malformed JSON arguments become an empty object, never a crash",
  );
  assert.equal(result.text, "");
  assert.equal(result.usage.inputTokens, 120);
  assert.equal(result.usage.outputTokens, 30);
  assert.equal(result.usage.model, "gpt-5.6-terra");
});

// ---------- 5. Text normalization ----------

test("5: normalizeOpenAIResponse maps text responses correctly", () => {
  const completion = {
    model: "gpt-5.6-terra",
    usage: { prompt_tokens: 10, completion_tokens: 5 },
    choices: [{ message: { content: '{"sufficient":true,"reason":"done"}' } }],
  };
  const result = normalizeOpenAIResponse(completion);
  assert.equal(result.text, '{"sufficient":true,"reason":"done"}');
  assert.deepEqual(result.toolCalls, []);

  const empty = normalizeOpenAIResponse({});
  assert.deepEqual(empty, {
    text: "",
    toolCalls: [],
    usage: { inputTokens: null, outputTokens: null, model: null },
  });
});

// ---------- Tool definitions exposed to the model ----------

test("model receives exactly the 5 Siftra tools as data-only definitions", () => {
  const openaiTools = toOpenAiTools(getToolDefinitions());
  assert.deepEqual(
    openaiTools.map((t) => t.function.name).sort(),
    ["audit_token", "get_market_data", "get_price_history", "get_token_metadata", "search_token"],
  );
  for (const t of openaiTools) {
    assert.equal(t.type, "function");
    assert.deepEqual(Object.keys(t.function).sort(), ["description", "name", "parameters"]);
    // No executable content crosses the provider boundary.
    assert.ok(!("execute" in t.function));
    assert.equal(typeof t.function.parameters, "object");
  }
});

// ---------- 6/7. Unknown tools + arbitrary execution stay impossible ----------

test("6/7: registry still rejects unknown tools regardless of provider", async () => {
  for (const name of ["shell", "exec", "child_process", "fetch_url", "binance-cli"]) {
    const result = await executeTool(name, {}, {});
    assert.equal(result.ok, false);
    assert.equal(result.error.type, "unknown_tool");
  }
});

// ---------- Model configuration ----------

test("OPENAI_MODEL overrides the default model; default is current", () => {
  withEnv({ OPENAI_API_KEY: SENTINEL_KEY, OPENAI_MODEL: "gpt-5.6-luna" }, () => {
    const provider = new OpenAIProvider();
    assert.equal(provider.model, "gpt-5.6-luna");
  });
  withEnv({ OPENAI_API_KEY: SENTINEL_KEY, OPENAI_MODEL: undefined }, () => {
    const provider = new OpenAIProvider();
    assert.equal(provider.model, "gpt-5.6-terra");
    assert.ok(!provider.model.includes("gpt-3"), "default must not be obsolete");
  });
});

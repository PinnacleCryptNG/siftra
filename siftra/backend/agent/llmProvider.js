// Provider-agnostic LLM interface for the Siftra agent core.
//
// A provider is any object with:
//   name: string           — provider identifier (e.g. "mock", "openai", "anthropic")
//   isRealLlm: boolean     — true only for actual model-backed providers
//   async generate(request) -> { text, toolCalls, usage }
//
// request:
//   {
//     system: string,          // system instructions
//     messages: [{ role, content }],
//     tools: [{ name, description, inputSchema }],  // definitions only, never execute fns
//     responseFormat: "json" | "text"
//   }
//
// normalized result:
//   {
//     text: string,                                  // model text output ("" if none)
//     toolCalls: [{ id, name, arguments, reason }],  // requested tool invocations
//     usage: { inputTokens, outputTokens, ... }
//   }
//
// SECURITY BOUNDARY: providers only ever receive tool *definitions* and return
// tool call *requests*. Execution happens exclusively through toolRegistry,
// which rejects anything that is not a registered application tool. A provider
// can never run shell commands or reach the Binance CLI directly.

import { MockProvider } from "./providers/mockProvider.js";
import { OpenAIProvider } from "./providers/openaiProvider.js";

// Env var NAMES checked for future real-provider support. Values are never read
// into results or logs — only presence is detected.
const REAL_PROVIDER_ENV_VARS = [
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "GOOGLE_API_KEY",
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "MISTRAL_API_KEY",
  "OPENROUTER_API_KEY",
  "XAI_API_KEY",
  "TOGETHER_API_KEY",
  "DEEPSEEK_API_KEY",
];

// Resolve the provider to use for an investigation.
// With OPENAI_API_KEY present, the real OpenAI provider is used ("llm" mode).
// Otherwise Siftra falls back to the deterministic mock so the backend always
// works without a key. Key presence is detected by NAME only; values are never
// read into results or logs.
export function resolveProvider() {
  const detectedKeyNames = REAL_PROVIDER_ENV_VARS.filter(
    (name) => typeof process.env[name] === "string" && process.env[name] !== "",
  );

  if (detectedKeyNames.includes("OPENAI_API_KEY")) {
    const provider = new OpenAIProvider();
    return {
      provider,
      executionMode: "llm",
      detectedKeyNames,
      note: `OpenAI provider selected (OPENAI_API_KEY present), model "${provider.model}".`,
    };
  }

  return {
    provider: new MockProvider(),
    executionMode: "deterministic_fallback",
    // Names only — values are never exposed.
    detectedKeyNames,
    note:
      detectedKeyNames.length > 0
        ? "Provider API key(s) detected but only OpenAI is implemented; using deterministic mock."
        : "No LLM provider configured; using deterministic mock.",
  };
}

// Defensive normalization of whatever a provider returns.
export function normalizeProviderResult(result) {
  return {
    text: typeof result?.text === "string" ? result.text : "",
    toolCalls: Array.isArray(result?.toolCalls)
      ? result.toolCalls.filter(
          (c) => c && typeof c.name === "string" && c.name.length > 0,
        )
      : [],
    usage: result?.usage ?? {},
  };
}

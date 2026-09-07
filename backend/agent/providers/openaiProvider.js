// OpenAIProvider — real LLM provider for the Siftra agent core.
//
// Implements the provider contract from ../llmProvider.js:
//   async generate({ system, messages, tools, responseFormat })
//     -> { text, toolCalls: [{ id, name, arguments }], usage }
//
// SECURITY:
// - The API key is read from process.env.OPENAI_API_KEY inside the lazy client
//   only. It is never stored on the provider instance, never logged, and never
//   included in results (JSON.stringify of this provider exposes no secret).
// - The model only receives Siftra tool DEFINITIONS. Tool calls it returns are
//   executed exclusively by toolRegistry.executeTool() in the orchestrator —
//   there is no shell, filesystem, subprocess, or arbitrary-HTTP surface here.
// - Model text is passed through as-is (final answers / structured JSON);
//   hidden reasoning is never requested or extracted.

import OpenAI from "openai";

const DEFAULT_MODEL = "gpt-5.6-terra"; // balanced production tier; override with OPENAI_MODEL
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_RETRIES = 1;

// Lazily constructed singleton so importing this module never requires a key
// and provider instances never carry credential state.
let client = null;
function getClient() {
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: REQUEST_TIMEOUT_MS,
      maxRetries: MAX_RETRIES,
    });
  }
  return client;
}

// Per-phase output instructions for the structured protocol the orchestrator
// expects. Tool selection uses native tool calling; objective/completion use
// JSON; the final answer is plain text.
const PHASE_INSTRUCTIONS = {
  objective:
    'Identify the investigation objective. Respond with ONLY a JSON object: ' +
    '{"objective": string, "token": string|null (token symbol in the question or tokenHint), ' +
    '"focus": "market"|"security"|"general", ' +
    '"sequence": string[] (names of the provided tools you expect to need, in order), ' +
    '"reason": string (one short, observable sentence — no hidden reasoning)}.',
  select_tools:
    "Decide whether more evidence is needed for the objective. " +
    "If yes, call one or more tools from unusedTools — never invent tool names, never repeat a tool already in attemptedTools, and never invent evidence. " +
    "If unusedTools is empty, stop. " +
    "If contractAddress is already set, do not call search_token again. " +
    "If contractAddress is not set, call search_token first. " +
    "Only call tools from unusedTools; do not invent tools. " +
    "Do not call tools whose evidence type cannot answer the objective. " +
    'If the collected evidence is sufficient, respond with ONLY a JSON object: ' +
    '{"sufficient": boolean, "reason": string (one short, observable sentence)}.',
  final:
    "Compose the final user-facing explanation as plain text (no JSON). " +
    "Ground every statement in the verified findings, raw observations, and limitations provided — never invent values. " +
    "The deterministic verification results are authoritative; do not contradict or re-rank them. " +
    "If nothing significant was found, say so clearly. State limitations honestly. " +
    "Never identify a wallet or whale as the cause of a move. Never confirm news or announcements. " +
    "Never describe a LOW audit risk as safe. No investment advice, no price predictions, no hidden reasoning. " +
    "If tokenIdentity is present, those fields are retrieved evidence — include them and never claim that name, symbol, network, or contract were missing. " +
    "Do not invent a contract address for native assets. Do not invent identity fields that are null.",
};

// Map Siftra tool definitions to OpenAI function-calling format.
// Definitions only — no executable code crosses this boundary.
export function toOpenAiTools(definitions) {
  return (definitions ?? []).map((def) => ({
    type: "function",
    function: {
      name: def.name,
      description: def.description,
      parameters: def.inputSchema,
    },
  }));
}

// Normalize an OpenAI chat completion into the Siftra provider result shape.
export function normalizeOpenAIResponse(completion) {
  const message = completion?.choices?.[0]?.message ?? {};
  const toolCalls = (message.tool_calls ?? [])
    .map((tc) => {
      let args = {};
      try {
        args = JSON.parse(tc.function?.arguments ?? "{}");
      } catch {
        args = {};
      }
      return { id: tc.id ?? null, name: tc.function?.name ?? "", arguments: args };
    })
    .filter((c) => c.name !== "");
  return {
    text: typeof message.content === "string" ? message.content : "",
    toolCalls,
    usage: {
      inputTokens: completion?.usage?.prompt_tokens ?? null,
      outputTokens: completion?.usage?.completion_tokens ?? null,
      model: completion?.model ?? null,
    },
  };
}

function parsePhase(request) {
  try {
    return JSON.parse(request?.messages?.at(-1)?.content ?? "{}").phase ?? "unknown";
  } catch {
    return "unknown";
  }
}

// Defensive redaction for error messages (SDK errors do not include keys, but
// nothing that even resembles one may propagate).
function sanitizeErrorMessage(message) {
  return String(message ?? "OpenAI request failed").replace(
    /sk-[A-Za-z0-9_-]{8,}/g,
    "[redacted]",
  );
}

export class OpenAIProvider {
  name = "openai";
  isRealLlm = true;
  model = process.env.OPENAI_MODEL || DEFAULT_MODEL;

  async generate(request) {
    const phase = parsePhase(request);
    const phaseInstruction = PHASE_INSTRUCTIONS[phase] ?? "";

    const body = {
      model: this.model,
      messages: [
        {
          role: "system",
          content: phaseInstruction
            ? `${request.system}\n\n${phaseInstruction}`
            : request.system,
        },
        ...(request.messages ?? []).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ],
    };

    if (phase === "select_tools") {
      // Native tool calling: the model may only pick from registered Siftra tools.
      // gpt-5.6-* rejects function tools on Chat Completions unless reasoning is
      // disabled (use /v1/responses if we later need reasoning + tools together).
      body.tools = toOpenAiTools(request.tools);
      body.tool_choice = "auto";
      body.reasoning_effort = "none";
    } else if (phase !== "final" && request.responseFormat === "json") {
      body.response_format = { type: "json_object" };
    }

    let completion;
    try {
      completion = await getClient().chat.completions.create(body);
    } catch (err) {
      throw new Error(`OpenAI request failed: ${sanitizeErrorMessage(err?.message)}`);
    }
    return normalizeOpenAIResponse(completion);
  }
}

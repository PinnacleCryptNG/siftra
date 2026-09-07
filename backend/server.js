// Siftra backend — minimal HTTP API on Node's built-in http module.
// Endpoints:
//   GET  /health
//   POST /investigate   { "token": "BNB" }                      → legacy deterministic engine
//   POST /investigate   { "question": "...", "token"?: "BNB" }  → agent core (mock provider fallback)

import http from "node:http";
import { investigateToken } from "./investigation/investigateToken.js";
import { runAgentInvestigation } from "./agent/agent.js";

const PORT = Number(process.env.PORT || 4617);
const hosted = Boolean(
  process.env.RAILWAY_ENVIRONMENT ||
    process.env.RENDER ||
    process.env.FLY_APP_NAME,
);
const HOST = process.env.HOST || (hosted ? "0.0.0.0" : "127.0.0.1");
const MAX_BODY_BYTES = 10_000;

const SUPPORTED_TOKENS = new Set(["BNB"]);
const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/i;

function sendJson(res, status, body) {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_BODY_BYTES) {
      throw Object.assign(new Error("request body too large"), { status: 413 });
    }
  }
  return body;
}

async function handleInvestigate(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, {
      error: "method_not_allowed",
      message: "Use POST /investigate.",
    });
  }

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return sendJson(res, err.status ?? 400, {
      error: "invalid_request",
      message: err.message,
    });
  }

  let parsed;
  try {
    parsed = body ? JSON.parse(body) : {};
  } catch {
    return sendJson(res, 400, {
      error: "invalid_json",
      message: "Request body must be valid JSON.",
    });
  }

  const rawToken = typeof parsed.token === "string" ? parsed.token.trim() : "";
  const isAddress = EVM_ADDRESS.test(rawToken);
  const token = isAddress ? rawToken : rawToken.toUpperCase();
  const question =
    typeof parsed.question === "string" ? parsed.question.trim() : "";

  if (!token && !question) {
    return sendJson(res, 400, {
      error: "missing_token_or_question",
      message:
        'Provide a token symbol ({ "token": "BNB" }) or a question ({ "question": "What actually matters with BNB right now?" }).',
    });
  }
  if (question.length > 500) {
    return sendJson(res, 400, {
      error: "question_too_long",
      message: "Questions are limited to 500 characters.",
    });
  }
  if (token && !SUPPORTED_TOKENS.has(token) && !isAddress) {
    return sendJson(res, 400, {
      error: "unsupported_token",
      message: `Only ${[...SUPPORTED_TOKENS].join(", ")} or an EVM contract address is supported in this version.`,
    });
  }

  let result;
  try {
    if (question || isAddress) {
      result = await runAgentInvestigation(
        question || `Investigate this token: ${token}`,
        { tokenHint: token || null },
      );
    } else {
      result = await investigateToken(token);
    }
  } catch (err) {
    return sendJson(res, 500, {
      error: "investigation_error",
      message: err.message,
    });
  }

  if (result.status === "failed") {
    return sendJson(res, 502, result);
  }
  // needs_clarification and capability_limited are successful, explicit
  // responses — never a 502 from routing an unsupported object through search.
  return sendJson(res, 200, result);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);

  if (url.pathname === "/health" && req.method === "GET") {
    return sendJson(res, 200, {
      status: "ok",
      service: "siftra-backend",
      version: "0.1.0",
      time: new Date().toISOString(),
    });
  }

  if (url.pathname === "/investigate") {
    return handleInvestigate(req, res);
  }

  return sendJson(res, 404, {
    error: "not_found",
    message: "Available endpoints: GET /health, POST /investigate",
  });
});

server.listen(PORT, HOST, () => {
  console.log(`siftra-backend listening on http://${HOST}:${PORT}`);
});

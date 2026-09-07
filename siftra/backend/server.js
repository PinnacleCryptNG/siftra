// Siftra backend — minimal HTTP API on Node's built-in http module.
// Endpoints:
//   GET  /health
//   POST /investigate   { "token": "BNB" }

import http from "node:http";
import { investigateToken } from "./investigation/investigateToken.js";

const PORT = Number(process.env.PORT || 4617);
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BODY_BYTES = 10_000;

const SUPPORTED_TOKENS = new Set(["BNB"]);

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

  const token =
    typeof parsed.token === "string" ? parsed.token.trim().toUpperCase() : "";
  if (!token) {
    return sendJson(res, 400, {
      error: "missing_token",
      message: 'Provide a token symbol, e.g. { "token": "BNB" }.',
    });
  }
  if (!SUPPORTED_TOKENS.has(token)) {
    return sendJson(res, 400, {
      error: "unsupported_token",
      message: `Only ${[...SUPPORTED_TOKENS].join(", ")} is supported in this version.`,
    });
  }

  let result;
  try {
    result = await investigateToken(token);
  } catch (err) {
    return sendJson(res, 500, {
      error: "investigation_error",
      message: err.message,
    });
  }

  if (result.status === "failed") {
    return sendJson(res, 502, result);
  }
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

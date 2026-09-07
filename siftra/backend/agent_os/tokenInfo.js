// Binance Agent OS adapter for the installed "query-token-info" skill.
// Imports the skill's exported COMMANDS/call directly (no shelling out).
// All Binance-specific details (endpoints, envelopes, business codes) stay in this file.

import {
  COMMANDS,
  call,
} from "../../.agents/skills/query-token-info/scripts/cli.mjs";

const SOURCE = "binance-web3";
const TOOL = "query-token-info";

// Business codes documented in the skill's references/cli.md
const BUSINESS_CODE_MESSAGES = {
  "000000": "ok",
  "100002": "bad parameter",
  "100004": "rate limited",
  "000400": "token not found / unsupported chain",
};

function errorResult(command, error) {
  return { ok: false, source: SOURCE, tool: TOOL, command, error };
}

function okResult(command, data) {
  return {
    ok: true,
    source: SOURCE,
    tool: TOOL,
    command,
    retrievedAt: new Date().toISOString(),
    data,
  };
}

async function run(command, params) {
  let raw;
  try {
    raw = await call(COMMANDS[command](params));
  } catch (err) {
    return errorResult(command, {
      type: err.exitCode === 3 ? "network_error" : "upstream_error",
      message: err.message,
      details: err.body ?? null,
    });
  }

  // kline uses a different envelope: { data, status: { error_code, error_message } }
  if (command === "kline") {
    const code = raw?.status?.error_code;
    if (code !== "0") {
      return errorResult(command, {
        type: "business_error",
        code: code ?? null,
        message: raw?.status?.error_message || "kline upstream error",
      });
    }
    return okResult(command, raw.data);
  }

  // search / meta / dynamic envelope: { code, message, data, success }
  if (raw?.code !== "000000") {
    return errorResult(command, {
      type: "business_error",
      code: raw?.code ?? null,
      message:
        raw?.message ||
        BUSINESS_CODE_MESSAGES[raw?.code] ||
        "Binance business error",
    });
  }
  return okResult(command, raw.data);
}

export function searchToken(keyword, chainIds) {
  return run("search", { keyword, chainIds });
}

export function getTokenMeta(chainId, contractAddress) {
  return run("meta", { chainId, contractAddress });
}

export function getTokenDynamic(chainId, contractAddress) {
  return run("dynamic", { chainId, contractAddress });
}

export function getTokenKline(chainId, contractAddress, interval, limit) {
  return run("kline", { chainId, contractAddress, interval, limit });
}

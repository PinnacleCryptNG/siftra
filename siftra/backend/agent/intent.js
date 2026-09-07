// Request classification and capability map for the five registered tools.
// General patterns only — no per-token or per-prompt special cases.
//
// Registered tools can establish: identity/resolution, metadata, market stats,
// recent price structure, and available token-contract audits.
// They cannot establish: news, announcements, social sentiment, developer
// plans, price forecasts, wallet activity, or whale/wallet attribution.

export const INTENT = {
  TOKEN: "token_investigation",
  WALLET: "wallet_address",
  NEWS: "news_current_events",
  DEVELOPER: "developer_plans",
  PREDICTION: "prediction_forecast",
  ATTRIBUTION: "wallet_attribution",
  UNSUPPORTED: "unsupported_general",
};

const TOOLS_TOKEN_FULL = [
  "search_token",
  "get_token_metadata",
  "get_market_data",
  "get_price_history",
  "audit_token",
];

const TOOLS_MOVE_EVIDENCE = [
  "search_token",
  "get_market_data",
  "get_price_history",
];

const CAPABILITY_BLURB =
  "Siftra can investigate token identity, metadata, market data, recent price history, and available token-contract security audits via Binance Web3.";

function combinedText(question, tokenHint) {
  return `${String(question ?? "")} ${String(tokenHint ?? "")}`.toLowerCase();
}

function isPredictionRequest(text) {
  if (/\b(will be listed|listed tomorrow|listing tomorrow|being listed)\b/.test(text)) {
    return false;
  }
  return (
    /\bpredict(ion|ing)?\b/.test(text) ||
    /\bforecast\b/.test(text) ||
    /\bwhere will\b/.test(text) ||
    (/\btomorrow\b/.test(text) && /\b(price|worth|going|be)\b/.test(text))
  );
}

function isWalletRequest(text) {
  if (/\bwallet(s)?\b/.test(text)) return true;
  if (/0x[a-f0-9]{3,}\.{2,}[a-f0-9]{3,}/.test(text)) return true;
  if (/\b(contract|token)\s+address\b/.test(text)) return false;
  if (/\binvestigate this token\b/.test(text)) return false;
  if (
    /\b(this|the|an|a)\s+address\b/.test(text) &&
    /\b(investigat|look into|check|inspect|analyze|what(?:'s| is) happening)\b/.test(text)
  ) {
    return true;
  }
  if (
    /\baddress\s+0x[a-f0-9]/.test(text) &&
    !/\b(token|contract|ticker|symbol|audit|honeypot)\b/.test(text)
  ) {
    return true;
  }
  return false;
}

function isNewsRequest(text) {
  return (
    /\blatest news\b/.test(text) ||
    /\bnews about\b/.test(text) ||
    /\bheadlines?\b/.test(text) ||
    /\bverify the listing\b/.test(text) ||
    /\b(listed|listing)\s+tomorrow\b/.test(text) ||
    /\bbeing listed\b/.test(text) ||
    (/\bannounc(ed|ement)\b/.test(text) && /\bconfirm\b/.test(text))
  );
}

function isDeveloperRequest(text) {
  return (
    /\bwhat (is|are) the developer\b/.test(text) ||
    /\bdeveloper.{0,40}\bplanning\b/.test(text) ||
    /\b(developer|team|founder)s?\b.{0,40}\b(plan|planning|roadmap|intends?|intention)\b/.test(
      text,
    ) ||
    /\bwho is behind\b/.test(text) ||
    /\bproject plans?\b/.test(text)
  );
}

function isAttributionRequest(text) {
  return (
    /\bwhale(s)?\b/.test(text) ||
    /\bwhich wallet caused\b/.test(text) ||
    /\bwho caused\b/.test(text) ||
    /\bcaused the (pump|dump|move)\b/.test(text) ||
    /\bwallet[- ]level\b/.test(text)
  );
}

export function classifyRequest(question, tokenHint) {
  const text = combinedText(question, tokenHint);

  if (isPredictionRequest(text)) {
    return {
      class: INTENT.PREDICTION,
      runTokenTools: false,
      allowedTools: [],
    };
  }

  if (isWalletRequest(text)) {
    return {
      class: INTENT.WALLET,
      runTokenTools: false,
      allowedTools: [],
    };
  }

  if (isNewsRequest(text)) {
    return {
      class: INTENT.NEWS,
      runTokenTools: false,
      allowedTools: [],
    };
  }

  if (isDeveloperRequest(text)) {
    return {
      class: INTENT.DEVELOPER,
      runTokenTools: false,
      allowedTools: [],
    };
  }

  if (isAttributionRequest(text)) {
    return {
      class: INTENT.ATTRIBUTION,
      runTokenTools: true,
      allowedTools: TOOLS_MOVE_EVIDENCE,
    };
  }

  return {
    class: INTENT.TOKEN,
    runTokenTools: true,
    allowedTools: TOOLS_TOKEN_FULL,
  };
}

export function capabilityAnswer(intentClass) {
  switch (intentClass) {
    case INTENT.WALLET:
      return (
        `${CAPABILITY_BLURB} Wallet and address investigation isn't currently supported, ` +
        `so Siftra cannot inspect balances, transfers, or what a specific wallet is doing. ` +
        `If you want a token investigated, provide its symbol or contract address.`
      );
    case INTENT.NEWS:
      return (
        `${CAPABILITY_BLURB} It has no news, announcement, or listing-verification source, ` +
        `so it cannot confirm headlines, official posts, or that an asset is being listed. ` +
        `Ask about current market, metadata, history, or an available contract audit instead.`
      );
    case INTENT.DEVELOPER:
      return (
        `${CAPABILITY_BLURB} It cannot see deployers, team identity, roadmaps, or what a ` +
        `developer is planning. Those require sources Siftra does not have.`
      );
    case INTENT.PREDICTION:
      return (
        `Siftra does not provide price predictions or forecasts, and will not estimate ` +
        `where a token will trade. ${CAPABILITY_BLURB}`
      );
    default:
      return (
        `${CAPABILITY_BLURB} This request needs evidence those tools cannot provide.`
      );
  }
}

export function attributionLimitation() {
  return (
    "Wallet-level flow and whale attribution are not available: Siftra has no registered " +
    "wallet tool, so it cannot identify a whale or establish that a specific wallet caused a move. " +
    "Available Binance evidence can only describe the market structure of the token itself."
  );
}

export function formatAmbiguousMatches(matches, subject) {
  const rows = (matches ?? []).map((m, i) => {
    const bits = [
      m.symbol,
      m.name,
      m.chainId != null ? `chain ${m.chainId}` : null,
      m.contractAddress,
      Number.isFinite(m.marketCap) ? `market cap ${m.marketCap}` : null,
      Number.isFinite(m.liquidity) ? `liquidity ${m.liquidity}` : null,
      Number.isFinite(m.holders) ? `holders ${m.holders}` : null,
      m.native ? "native" : null,
    ].filter((v) => v != null && v !== "");
    return `${i + 1}. ${bits.join(" · ")}`;
  });
  const label = subject ? `"${subject}"` : "this query";
  return (
    `Multiple tokens match ${label}, and the request does not uniquely identify one. ` +
    `Siftra will not pick an arbitrary search result. Specify a contract address or chain to continue.` +
    (rows.length ? ` Candidates:\n${rows.join("\n")}` : "")
  );
}

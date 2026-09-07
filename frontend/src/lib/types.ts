export type InvestigationStatus =
  | "completed"
  | "partial"
  | "failed"
  | "needs_clarification"
  | "capability_limited";

export type InvestigationEvent = {
  stage: string;
  message: string;
  timestamp: string;
  tool?: string;
  status?: string;
};

export type Evidence = {
  id?: string;
  subject?: string | null;
  chainId?: string | null;
  contractAddress?: string | null;
  metric: string;
  currentValue: unknown;
  comparisonValue?: unknown;
  change?: number | null;
  timestamp?: string;
  source?: string;
  tool?: string;
  supportingData?: Record<string, unknown> | null;
  confidence?: string;
};

export type RankedFinding = {
  id: string;
  rank?: number;
  category: string;
  statement: string;
  status: "confirmed" | "weakened" | "rejected" | string;
  attentionScore?: number;
  confidence?: string;
  evidenceIds?: string[];
  scoreComponents?: Record<string, number>;
};

export type Signal = RankedFinding & {
  check?: {
    mode?: string;
    value?: number;
    threshold?: number;
    unit?: string;
    rangePct?: number;
    minRangePct?: number;
  };
  verification?: {
    rule?: string;
    measuredValue?: unknown;
    outcome?: string;
  };
};

export type AssetMatch = {
  symbol?: string | null;
  name?: string | null;
  chainId?: string | number | null;
  contractAddress?: string | null;
  marketCap?: number | null;
  liquidity?: number | null;
  holders?: number | null;
  native?: boolean | null;
};

export type TokenIdentity = {
  name?: string | null;
  symbol?: string | null;
  network?: string | null;
  chainId?: string | null;
  contractAddress?: string | null;
  native?: boolean;
};

export type InvestigationResult = {
  investigationId?: string;
  subject?: string | null;
  identity?: TokenIdentity | null;
  question?: string;
  objective?: string | null;
  status?: InvestigationStatus | string;
  executionMode?: string;
  provider?: string;
  iterations?: number;
  events?: InvestigationEvent[];
  plan?: { task?: string; tool?: string }[];
  toolCalls?: {
    iteration?: number;
    tool: string;
    arguments?: Record<string, unknown>;
    ok?: boolean;
    evidenceIds?: string[];
    error?: { type?: string; message?: string };
  }[];
  evidence?: Evidence[];
  signals?: Signal[];
  rankedFindings?: RankedFinding[];
  observations?: {
    raw?: Record<string, unknown>;
    interpretations?: unknown[];
  };
  answer?: string | null;
  limitations?: string[];
  investigatedAt?: string;
  intentClass?: string;
  clarificationRequired?: boolean;
  assetResolutionStatus?: string;
  matches?: AssetMatch[];
  error?: {
    reason?: string;
    details?: string;
    message?: string;
    type?: string;
  };
};

export type ApiErrorKind =
  | "network"
  | "timeout"
  | "http_400"
  | "http_500"
  | "http_502"
  | "http_other"
  | "invalid_response"
  | "empty";

export type ApiError = {
  kind: ApiErrorKind;
  title: string;
  message: string;
  httpStatus?: number;
};

export type InvestigatePayload = {
  question?: string;
  token?: string;
};

export type Candle = {
  open?: number | null;
  high?: number | null;
  low?: number | null;
  close?: number | null;
  volume?: number | null;
  timestamp?: number | null;
  count?: number | null;
};

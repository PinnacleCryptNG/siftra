import type { ApiError, InvestigatePayload, InvestigationResult } from "./types";

const INVESTIGATE_PATH = "/backend/investigate";
const HEALTH_PATH = "/backend/health";
const TIMEOUT_MS = 120_000;

export class InvestigateRequestError extends Error {
  readonly error: ApiError;
  constructor(error: ApiError) {
    super(error.message);
    this.name = "InvestigateRequestError";
    this.error = error;
  }
}

function httpError(status: number, body: unknown): ApiError {
  const parsed = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const backendMessage =
    (typeof parsed.message === "string" && parsed.message) ||
    (typeof parsed.error === "string" && parsed.error) ||
    (parsed.error &&
    typeof parsed.error === "object" &&
    typeof (parsed.error as { details?: string }).details === "string"
      ? (parsed.error as { details: string }).details
      : null);

  if (status === 400) {
    return {
      kind: "http_400",
      httpStatus: 400,
      title: "The request was rejected",
      message:
        backendMessage ||
        "The backend could not accept this investigation request. Check the symbol, contract, or question and try again.",
    };
  }
  if (status === 502) {
    return {
      kind: "http_502",
      httpStatus: 502,
      title: "Investigation could not be completed",
      message:
        backendMessage ||
        "The backend reported a failed investigation. No fabricated results are shown.",
    };
  }
  if (status >= 500) {
    return {
      kind: "http_500",
      httpStatus: status,
      title: "Siftra backend error",
      message:
        backendMessage ||
        "The investigation service encountered an error. Live evidence was not returned.",
    };
  }
  return {
    kind: "http_other",
    httpStatus: status,
    title: `HTTP ${status}`,
    message: backendMessage || "The investigation service returned an unexpected status.",
  };
}

export async function investigate(
  payload: InvestigatePayload,
  signal?: AbortSignal,
): Promise<InvestigationResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);

  let response: Response;
  try {
    response = await fetch(INVESTIGATE_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new InvestigateRequestError({
        kind: "timeout",
        title: "Investigation timed out",
        message:
          "Siftra waited 120 seconds for live evidence and did not receive a complete response. Nothing on this screen is fabricated.",
      });
    }
    throw new InvestigateRequestError({
      kind: "network",
      title: "Could not reach the investigation service",
      message:
        "The frontend could not contact the Siftra backend. Confirm it is running on http://127.0.0.1:4617.",
    });
  }

  clearTimeout(timer);
  signal?.removeEventListener("abort", onAbort);

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new InvestigateRequestError({
        kind: "invalid_response",
        httpStatus: response.status,
        title: "Invalid response",
        message: "The backend returned a body that was not valid JSON. No results are shown.",
      });
    }
  }

  if (!response.ok) {
    throw new InvestigateRequestError(httpError(response.status, body));
  }

  if (!body || typeof body !== "object") {
    throw new InvestigateRequestError({
      kind: "empty",
      title: "Empty investigation",
      message: "The backend returned no investigation payload.",
    });
  }

  return body as InvestigationResult;
}

export async function checkBackendHealth(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(HEALTH_PATH, { method: "GET", signal: controller.signal });
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string };
    return data.status === "ok";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

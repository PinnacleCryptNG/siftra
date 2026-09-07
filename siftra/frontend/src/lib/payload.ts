import type { InvestigatePayload } from "./types";

export const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export function extractEvmAddress(text: string): string | null {
  const match = String(text ?? "").match(/0x[a-fA-F0-9]{40}/);
  return match ? match[0] : null;
}

export function isEvmAddress(value: string | null | undefined): boolean {
  return EVM_ADDRESS.test(String(value ?? "").trim());
}

/**
 * Map the desk input onto the frozen backend contract.
 *
 * The /investigate token field only accepts "BNB" or an EVM address.
 * Tickers such as PEPE/USDT must travel as `question` so the agent can
 * resolve (or ask for clarification) instead of returning HTTP 400.
 */
export function buildInvestigatePayload(
  input: string,
  selectedContract?: string | null,
): InvestigatePayload {
  const text = input.trim().slice(0, 500);
  const selected = selectedContract?.trim() || null;

  if (selected && isEvmAddress(selected)) {
    const question = text && !isEvmAddress(text) ? text : `Investigate this token: ${selected}`;
    return { question: question.slice(0, 500), token: selected };
  }

  if (selected && !isEvmAddress(selected)) {
    const question = `Investigate ${text || "this token"} at ${selected}`;
    return { question: question.slice(0, 500) };
  }

  if (isEvmAddress(text)) {
    return { question: `Investigate this token: ${text}`, token: text };
  }

  const embedded = extractEvmAddress(text);
  if (embedded) {
    return { question: text, token: embedded };
  }

  return { question: text };
}

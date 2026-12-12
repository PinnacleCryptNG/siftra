export type AomiPrompt = {
  id: string;
  title: string;
  detail: string;
  text: string;
};

/** Canonical USDC on Base. */
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** Uniswap SwapRouter02 on Base. */
const BASE_SWAP_ROUTER = "0x2626664c2603336E57B271c5C0b26F421741e481";

/** Public example address. Used only when this investigation has no address. */
const EXAMPLE_WALLET = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

function present(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Public guest mode when every value is empty. Next inlines NEXT_PUBLIC_*
 * at build time; blank strings are treated as unset.
 */
export const aomiConfig = {
  baseUrl: present(process.env.NEXT_PUBLIC_AOMI_BASE_URL),
  agent: present(process.env.NEXT_PUBLIC_AOMI_AGENT),
  apiKey: present(process.env.NEXT_PUBLIC_AOMI_API_KEY),
};

export function buildAomiPrompts(address: string | null): AomiPrompt[] {
  const tokenTarget = address ?? BASE_USDC;
  const walletTarget = address ?? EXAMPLE_WALLET;
  const tokenTitle = address
    ? "Inspect this address on Base"
    : "Inspect USDC on Base";
  const tokenDetail = address
    ? "Read the contract from this investigation. Nothing is sent."
    : "Canonical USDC: name, decimals, and whether it matches.";
  const walletTitle = address
    ? "Read balances for this address"
    : "Read a public wallet on Base";
  const walletDetail = address
    ? "ETH and USDC on Base for the address you investigated."
    : "A public example address. No wallet connection.";

  return [
    {
      id: "base-gas",
      title: "Base gas and network status",
      detail: "Current gas and whether Base looks healthy enough to send.",
      text: "Check Base mainnet (chain id 8453) network status and the current gas price. Say whether it looks healthy enough for a small transfer. Do not broadcast a transaction and do not ask me to sign.",
    },
    {
      id: "inspect-token",
      title: tokenTitle,
      detail: tokenDetail,
      text: `Inspect ${tokenTarget} on Base. If it is not deployed on Base, say so instead of guessing. Otherwise report the name, symbol, decimals, and any obvious contract risk. Read only. Do not send a transaction and do not ask me to sign.`,
    },
    {
      id: "inspect-wallet",
      title: walletTitle,
      detail: walletDetail,
      text: `On Base, read the ETH balance and the USDC (${BASE_USDC}) balance of ${walletTarget}. If that address is a contract, say so. This is a read-only check. Do not broadcast a transaction and do not ask me to connect a wallet.`,
    },
    {
      id: "simulate-swap",
      title: "Simulate a 1 USDC swap",
      detail: "Expected output on Base. The swap is not broadcast.",
      text: `Simulate swapping 1 USDC (${BASE_USDC}) for ETH on Base using Uniswap SwapRouter02 (${BASE_SWAP_ROUTER}). Show the expected output, the route, and the price impact. Do not broadcast the swap and do not ask me to sign.`,
    },
    {
      id: "approval-risk",
      title: "Check approval risk before signing",
      detail: "Unlimited USDC allowance versus an exact 1 USDC amount.",
      text: `Before I sign anything, compare the risk of an unlimited USDC allowance with an exact approval of 1 USDC (${BASE_USDC}) to Uniswap SwapRouter02 (${BASE_SWAP_ROUTER}) on Base. Describe what the wallet would be asked to sign. Do not broadcast a transaction and do not ask me to connect a wallet.`,
    },
  ];
}

"use client";

import { AomiWidget, type AomiWidgetProps } from "@aomi-labs/widget";
import "@aomi-labs/widget/styles.css";
import { base, mainnet } from "viem/chains";
import { aomiConfig } from "@/lib/aomi";

const wallets: NonNullable<AomiWidgetProps["wallets"]> = {
  evm: {
    chains: [base, mainnet],
    appName: "Siftra",
  },
  solana: false,
};

/**
 * Public guest embed. Chat starts without an API key and without a wallet.
 * Base is listed first, then Ethereum. Connect stays in the widget sidebar
 * and is used only when a transaction needs a signature.
 */
export default function AomiWidgetPane() {
  return (
    <AomiWidget
      agent={aomiConfig.agent}
      baseUrl={aomiConfig.baseUrl}
      theme="dark"
      height="100%"
      width="100%"
      className="h-full min-h-0"
      showSidebar
      showHeader
      walletPosition="footer"
      walletFamilies={["evm"]}
      controlBarProps={{ hideNetwork: true, hideSecrets: true }}
      wallets={wallets}
      clientOptions={aomiConfig.apiKey ? { apiKey: aomiConfig.apiKey } : undefined}
      persistThread={false}
    />
  );
}

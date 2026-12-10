# OursMeme Pyth Perpetuals AI Agent Starter (TypeScript)

A minimal, runnable TypeScript starter showing how autonomous AI agents and quantitative market makers on BNB Smart Chain discover Pyth-powered perpetual markets, evaluate open-interest (OI) skew fees, and build non-custodial unsigned EVM transactions.

## Overview

OursMeme is a permissionless perpetual DEX launchpad on BNB Chain powered by real-time Pyth Network oracle feeds across 11 assets (`BTC`, `ETH`, `XAU`, `XAG`, `BNB`, `SOL`, `XRP`, `DOGE`, `HYPE`, `TRX`, `PYTH`).

Key protocol mechanics for automated agents and market makers:

- **OI-Balancing Fee Schedule**: `0.02%` (`2 bps`) when opening on the minority OI side or closing on the majority OI side; `0.035%` (`3.5 bps`) standard fee otherwise, with `0%` profit haircut (`1%` of realized profit on profitable closes routes to `RiskReserve`).
- **Non-Custodial Unsigned Calldata**: Every write endpoint returns standard EVM transaction steps (`to`, `data`, `value`, `chainId`, `maxGasPriceWei`). The server never accepts or touches private keys.
- **Delegated Agent Sessions (`SubaccountRouter`)**: Users can authorize a dedicated session key with strict on-chain action count, expiry, and USDC/gas caps (`build_agent_authorize`) so automated bots trade without holding master wallet keys.
- **MCP & OpenAPI 3.1**: Available both via REST (`https://devapi.ours.meme/api/agent/openapi.json`) and remote Streamable HTTP MCP (`https://devapi.ours.meme/api/mcp`).

> **Network Note**: The default sandbox endpoint (`https://devapi.ours.meme`) targets **BNB Smart Chain Testnet (`chainId: 97`)**. Always verify target contract addresses and `maxGasPriceWei` limits before signing transactions on Mainnet (`chainId: 56`).

## Getting Started

### Prerequisites

- Node.js `>= 20` (Node `>= 22.6` can also run `npm run dry-run` directly without installing packages)

### Installation

```bash
cd typescript/oursmeme-pyth-perp-agent
npm install
```

### Running the Project

Run the read + unsigned calldata dry run (no private key required):

```bash
npm start
# or zero-install on Node 22+:
npm run dry-run
```

Customize the target Pyth asset, collateral, or delegated `SubaccountRouter` agent address via environment variables:

```bash
UNDERLYING=XAU COLLATERAL_USDC=100 LEVERAGE=5 ACCOUNT_ADDRESS=0xYourWallet npm start
```

## Signing Transactions with `viem`

When broadcasting returned `steps` with `viem`, respect `maxGasPriceWei` when present so keeper execution price ceilings are satisfied:

```typescript
import { createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

const account = privateKeyToAccount(process.env.AGENT_PRIVATE_KEY as `0x${string}`);
const walletClient = createWalletClient({
  account,
  chain: bscTestnet,
  transport: http(),
});

for (const step of txPlan.steps) {
  const hash = await walletClient.sendTransaction({
    to: step.to,
    data: step.data,
    value: BigInt(step.value),
    ...(step.maxGasPriceWei ? { gasPrice: BigInt(step.maxGasPriceWei) } : {}),
  });
  console.log(`Broadcast step ${step.step}: ${hash}`);
}
```

## Resources

- OpenAPI 3.1 Spec: `https://devapi.ours.meme/api/agent/openapi.json`
- Streamable HTTP MCP Endpoint: `https://devapi.ours.meme/api/mcp`
- Agent Skills & Security Guide: [muranwirebaugh-cmyk/oursmeme-agent-skills](https://github.com/muranwirebaugh-cmyk/oursmeme-agent-skills)

## License

MIT

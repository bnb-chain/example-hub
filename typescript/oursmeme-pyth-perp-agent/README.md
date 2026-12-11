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

## Signing Transactions with `viem` (Strict Pre-Sign Verification)

Never blindly sign or broadcast transactions returned by any remote API. Before calling `walletClient.sendTransaction`, always verify:

1. **Chain ID** matches the wallet chain (`97` for BSC Testnet).
2. **Signer / `from`** matches your intended wallet or delegated `SubaccountRouter` key.
3. **Target contract (`to`)** and **4-byte function selector (`data.slice(0, 10)`)** belong to an explicit local allowlist of audited OursMeme contracts and expected methods (e.g., ERC-20 `approve` `0x095ea7b3` or the protocol router/multicall methods).
4. **Native `value` and gas price (`maxGasPriceWei`)** stay within strict local caps.
5. **Decoded calldata parameters** match the user's intended market, collateral, and direction, with explicit approval before signing any unrecognized step.

```typescript
import { createWalletClient, decodeFunctionData, getAddress, http, parseEther, parseGwei } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

const account = privateKeyToAccount(process.env.AGENT_PRIVATE_KEY as `0x${string}`);
const walletClient = createWalletClient({
  account,
  chain: bscTestnet,
  transport: http(),
});

// Pin verified protocol contract addresses (from on-chain deployment docs / get_market)
// and permitted 4-byte function selectors for this workflow.
const ALLOWED_CONTRACTS = new Set(
  (process.env.ALLOWED_PROTOCOL_CONTRACTS ?? '')
    .split(',')
    .filter(Boolean)
    .map((addr) => getAddress(addr)),
);
const ALLOWED_SELECTORS = new Set([
  '0x095ea7b3', // ERC20 approve(address,uint256)
  // Add the exact verified router / subaccount selector(s) inspected from dry-run output
]);
const MAX_EXECUTION_FEE_WEI = parseEther('0.01');
const MAX_GAS_PRICE_WEI = parseGwei('20');

for (const step of txPlan.steps) {
  // 1. Verify chainId & expected signer
  if (step.chainId !== bscTestnet.id) {
    throw new Error(`Refusing step ${step.step}: unexpected chainId ${step.chainId}`);
  }
  if (getAddress(step.from) !== getAddress(account.address)) {
    throw new Error(`Refusing step ${step.step}: signer mismatch (${step.from})`);
  }

  // 2. Enforce contract address & function selector allowlists
  const target = getAddress(step.to);
  const selector = step.data.slice(0, 10).toLowerCase();
  if (!ALLOWED_CONTRACTS.has(target)) {
    throw new Error(`Refusing step ${step.step}: unapproved contract ${target}`);
  }
  if (!ALLOWED_SELECTORS.has(selector)) {
    throw new Error(`Refusing step ${step.step}: unapproved selector ${selector}`);
  }

  // 3. Enforce strict native value and gas price limits
  const nativeValue = BigInt(step.value);
  if (nativeValue > MAX_EXECUTION_FEE_WEI) {
    throw new Error(`Refusing step ${step.step}: value ${nativeValue} exceeds local cap`);
  }
  const gasPrice = step.maxGasPriceWei ? BigInt(step.maxGasPriceWei) : undefined;
  if (gasPrice !== undefined && gasPrice > MAX_GAS_PRICE_WEI) {
    throw new Error(`Refusing step ${step.step}: gasPrice ${gasPrice} exceeds local cap`);
  }

  // 4. Decode calldata (using your pinned ABI) and require explicit confirmation before broadcasting
  console.log('Verified step:', { step: step.step, target, selector, nativeValue: nativeValue.toString(), gasPrice: gasPrice?.toString() });

  const hash = await walletClient.sendTransaction({
    to: target,
    data: step.data,
    value: nativeValue,
    ...(gasPrice !== undefined ? { gasPrice } : {}),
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

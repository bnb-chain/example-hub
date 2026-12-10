/**
 * Non-custodial AI Agent & Market-Making Starter for Pyth Perpetuals on BNB Chain
 *
 * Demonstrates how an autonomous agent or market maker on BNB Smart Chain can:
 * 1. Discover live Pyth-powered perpetual markets across 11 feeds
 *    (BTC, ETH, XAU, XAG, BNB, SOL, XRP, DOGE, HYPE, TRX, PYTH).
 * 2. Inspect open-interest skew (`longPct`) to identify which side qualifies
 *    for the 0.02% (2 bps) OI-balancing fee vs. the 0.035% (3.5 bps) standard fee.
 * 3. Build non-custodial unsigned EVM transaction steps (`to`, `data`, `value`, `maxGasPriceWei`),
 *    optionally routing through `SubaccountRouter` so master wallet private keys stay offline.
 */

export interface MarketSummary {
  id: string;
  slug: string;
  sym: string;
  name: string;
  under: string;
  official: boolean;
  longPct: number;
  fundingHourly: number;
  maxLev: number;
  address: string;
}

export interface UnsignedTxStep {
  step: number;
  description: string;
  chainId: number;
  from: string;
  to: `0x${string}`;
  data: `0x${string}`;
  value: string;
  maxGasPriceWei?: string;
}

export interface BuildPositionResponse {
  summary: string;
  collateralUsdc: number;
  sizeUsd: number;
  effectiveLeverage: number;
  estimatedPrice: number;
  acceptablePrice: number;
  bid: number;
  ask: number;
  executionFeeNative: number;
  signer: string;
  steps: UnsignedTxStep[];
}

const API_BASE = process.env.OURSMEME_API_URL ?? 'https://devapi.ours.meme';
const DEMO_ACCOUNT =
  process.env.ACCOUNT_ADDRESS ?? '0x1111111111111111111111111111111111111111';
const DELEGATED_AGENT = process.env.AGENT_ADDRESS;

async function callAgentTool<T>(
  toolName: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${API_BASE}/api/agent/tools/${toolName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} calling ${toolName}: ${await response.text()}`,
    );
  }

  const json = (await response.json()) as {
    code: number;
    msg?: string;
    data: T;
  };
  if (json.code !== 0) {
    throw new Error(
      `Tool ${toolName} returned code ${json.code}: ${json.msg ?? 'unknown error'}`,
    );
  }
  return json.data;
}

export function selectOiBalancingSide(longPct: number): {
  recommendedSide: 'long' | 'short';
  expectedOpenFeeBps: number;
  rationale: string;
} {
  if (longPct < 50) {
    return {
      recommendedSide: 'long',
      expectedOpenFeeBps: 2,
      rationale: `Long OI is ${longPct.toFixed(2)}% (< 50%), so opening long rebalances skew at 0.02% (2 bps)`,
    };
  }
  if (longPct > 50) {
    return {
      recommendedSide: 'short',
      expectedOpenFeeBps: 2,
      rationale: `Long OI is ${longPct.toFixed(2)}% (> 50%), so opening short rebalances skew at 0.02% (2 bps)`,
    };
  }
  return {
    recommendedSide: 'long',
    expectedOpenFeeBps: 3.5,
    rationale: 'Open interest is balanced (50/50); standard 0.035% (3.5 bps) fee applies',
  };
}

async function main(): Promise<void> {
  const underlying = process.env.UNDERLYING ?? 'BTC';
  console.log(`[1/3] Querying live ${underlying} Pyth perpetual markets via ${API_BASE}...`);

  const marketList = await callAgentTool<{
    total: number;
    markets: MarketSummary[];
  }>('list_markets', {
    under: underlying,
    coinMargined: false,
    sort: 'vol24h',
    order: 'desc',
    limit: 5,
    officialOnly: false,
  });

  if (!marketList.markets.length) {
    console.log(`No active markets found for ${underlying}.`);
    return;
  }

  const target = marketList.markets[0];
  const skewDecision = selectOiBalancingSide(target.longPct);

  console.log(
    `Selected market: ${target.name} (${target.sym} / ${target.under}) at ${target.address}`,
  );
  console.log(`OI skew check: ${skewDecision.rationale}`);

  console.log('[2/3] Fetching live on-chain Pyth bid/ask quote...');
  const quote = await callAgentTool<Record<string, unknown>>('get_price', {
    market: target.address,
  });
  console.log('Quote snapshot:', JSON.stringify(quote));

  console.log('[3/3] Building non-custodial unsigned EVM transaction steps...');
  const buildPayload: Record<string, unknown> = {
    account: DEMO_ACCOUNT,
    market: target.address,
    side: skewDecision.recommendedSide,
    collateralUsdc: Number(process.env.COLLATERAL_USDC ?? '50'),
    leverage: Number(process.env.LEVERAGE ?? '5'),
    slippagePct: Number(process.env.SLIPPAGE_PCT ?? '0.3'),
  };

  if (DELEGATED_AGENT) {
    buildPayload.agent = DELEGATED_AGENT;
  }

  const txPlan = await callAgentTool<BuildPositionResponse>(
    'build_open_position',
    buildPayload,
  );

  console.log(
    `Built ${txPlan.steps.length} unsigned step(s) on chainId ${txPlan.steps[0]?.chainId ?? 97} (signer mode: ${txPlan.signer}):`,
  );

  for (const step of txPlan.steps) {
    console.log({
      step: step.step,
      description: step.description,
      chainId: step.chainId,
      to: step.to,
      valueWei: step.value,
      maxGasPriceWei: step.maxGasPriceWei ?? 'default',
      calldataPrefix: `${step.data.slice(0, 18)}... (${(step.data.length - 2) / 2} bytes)`,
    });
  }

  console.log(
    '\nDry run complete. Pass these unsigned steps to viem walletClient.sendTransaction() or your hardware/MPC/SubaccountRouter signer.',
  );
}

main().catch((err) => {
  console.error('Agent execution failed:', err);
  process.exit(1);
});

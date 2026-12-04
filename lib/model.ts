// radar-12: the token launch radar's model, written fresh for this entry.
//
// The board ranks the snapshot's pre-token protocols by implied value
// (launch value x odds of ever recording a token), each with a costed farm
// plan. Two fitted models, both fitted on live DefiLlama data fetched
// 2026-12-05 and baked into lib/coefs.ts:
//
//   Value V4: log10(mcap) ~ log10(TVL) + grouped categories, ridge lam 30.
//     Fitted on the 121 protocols with a token and TVL >= $5M. Growth and
//     listing age were fitted in this term, then DROPPED: on two held-out
//     tests they fail (dropping them improves every fresh-data metric), so
//     the value term keeps logTVL + categories only. Blind test, fresh data:
//     60 random 80/20 splits 3.79x median error, leave-one-out 3.72x with
//     30.6% within 2x, 3-cut walk-forward 2.86x. Sealed snapshot: 3.68x /
//     3.73x / 0.297 within-2x / 3.34x. Saturated: kNN, ensembles and
//     expanded training data all failed to beat it (paired tests).
//   Odds O4: P(records a token) by logistic regression on [logTVL, grouped
//     categories, log-age, clipped 7-day growth, age-missing flag,
//     log-chain-count], lam 1, trained on the TVL >= $1M universe (n=1145,
//     196 tokenized). 5-fold CV AUC 0.692 / Brier 0.135, against O3's 0.635
//     / 0.140 on the same folds (sealed: O4 0.698 / 0.132 vs O3 0.664 / 0.135).
//     The new terms, each measured before building: an AGE-MISSING flag (protocols whose listed_at DefiLlama
//     never recorded are tokenized 26.4% of the time vs 12.7% for the rest,
//     fresh; 25.8% vs 12.7% sealed), log chain count, and training on the
//     wider $1M floor. Age is the strongest odds term (standardised
//     coefficient +0.68); the missing-age flag is +0.39.
//
// The implied value is the model's own claim, never make.fun's. A protocol
// is said to record no token, never to have none: its DefiLlama record may
// simply not carry the token.
//
// No protocol name is ever special-cased: the same functions score every
// row. Age is always measured against the fit's reference instant
// (AGE_REF_ISO, the fresh pull's time), never against the snapshot date,
// so the odds a row gets here are the odds the fit measured.

import {
  AGE_REF_ISO,
  BAND_P10_DEX,
  BAND_P90_DEX,
  FARM_GAS_UNITS,
  FARM_HOURS,
  FARM_TIME_COST_USD,
  FARM_TIME_RATE_USD_H,
  FARM_TXS,
  GAS,
  O4_GROUPS,
  O4_MED_LOGAGE,
  O4_MU,
  O4_SD,
  O4_W,
  SOL_PRICE_USD,
  V4_GROUPS,
  V4_MU,
  V4_SD,
  V4_W,
  V4_YM,
} from './coefs.ts';

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  age_missing: boolean;
  n_chains: number;
  launch_usd: number;
  odds: number;
  implied_value_usd: number;
  launch_p10_usd: number;
  launch_p90_usd: number;
  farm_chain: string;
  farm_regime: string;
  farm_gas_usd: number;
  farmer_share_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  verdict: string;
  integrity_flags: string[];
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the model arithmetic for its detail view. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  age_missing: boolean;
  n_chains: number;
  launch_usd: number;
  odds: number;
  implied_value_usd: number;
  launch_p10_usd: number;
  launch_p90_usd: number;
  farm_chain: string;
  farm_regime: string;
  farm_gas_usd: number;
  farmer_share_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  verdict: string;
  integrity_flags: string[];
  farm_steps: string[];
  value_parts: { ym: number; intercept: number; logtvl: number; cats: number; log_launch: number };
  odds_parts: { intercept: number; logtvl: number; cats: number; logage: number; g7: number; age_flag: number; lognch: number; logit: number };
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Method numbers the dashboard prints (fitted 2026-12-05, measured, not claimed). */
export interface RadarMeta {
  model_version: string;
  fit_date: string;
  value_fresh: { fresh_split: number; loo: number; w2: number; wf: number };
  value_sealed: { fresh_split: number; loo: number; w2: number; wf: number };
  odds_fresh_o3: { auc: number; brier: number };
  odds_fresh_o4: { auc: number; brier: number };
  odds_sealed_o3: { auc: number; brier: number };
  odds_sealed_o4b: { auc: number; brier: number };
  flag_rates: { fresh_tok: number; fresh_pre: number; sealed_tok: number; sealed_pre: number };
  interval_coverage: { fresh: number; sealed: number };
  band_p10_dex: number;
  band_p90_dex: number;
  audit: { slug: string; pred_launch_usd: number; actual_mcap_usd: number; err_mult: number; pred_odds: number; odds_rank: number; of: number }[];
  accounting: { snapshot: number; token_record: number; pre_token_excluded: number; board: number; watchlist: number };
  verdicts: Record<string, number>;
  total_ev_usd: number;
  gas: Record<string, { gwei: number; priceUsd: number }>;
  sol_price_usd: number;
  farm_hours: number;
  farm_time_rate_usd_h: number;
  farm_time_cost_usd: number;
}

/** Everything the dashboard needs: the board, the live set, and the method. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  meta: RadarMeta;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'radar-12';
export const LIVE_ROWS = 24;

const DAY_MS = 86_400_000;

/** Python's round(): halves go to the even neighbour, so the TypeScript board
 *  matches the Python fit's integers and two-decimal figures bit for bit. */
export function pyRound(value: number, digits = 0): number {
  const f = 10 ** digits;
  const scaled = value * f;
  const fl = Math.floor(scaled);
  const diff = scaled - fl;
  let r: number;
  if (diff > 0.5) r = fl + 1;
  else if (diff < 0.5) r = fl;
  else r = fl % 2 === 0 ? fl : fl + 1;
  return r / f;
}

/** Whole days from the fit's reference date to `listedAt`; null when absent or bad. */
export function ageDays(listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const ref = Date.parse(AGE_REF_ISO);
  if (!Number.isFinite(ref)) return null;
  const refDay = Date.UTC(new Date(ref).getUTCFullYear(), new Date(ref).getUTCMonth(), new Date(ref).getUTCDate());
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(listedAt);
  if (m === null) return null;
  const listedDay = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.max(0, Math.floor((refDay - listedDay) / DAY_MS));
}

/** One-hot of the protocol's category inside a group list; unknown categories fall to the intercept. */
function catOneHot(category: string | null, groups: string[]): number[] {
  const v = new Array<number>(groups.length).fill(0);
  if (category !== null) {
    const i = groups.indexOf(category);
    if (i >= 0) v[i] = 1;
  }
  return v;
}

/** Standardise a raw feature vector with a fit's mean and scale, then apply its weights. */
function linearPredict(mu: number[], sd: number[], w: number[], x: number[]): number {
  let s = w[0]!;
  for (let j = 0; j < x.length; j++) s += w[j + 1]! * ((x[j]! - mu[j]!) / sd[j]!);
  return s;
}

/** The launch arithmetic, part by part, so the detail view can show its sum. */
export function valueParts(p: SnapshotProtocol): RadarRow['value_parts'] {
  const logtvl = Math.log10(Math.max(p.tvl_usd, 1));
  const cats = catOneHot(p.category, V4_GROUPS);
  const logtvlPart = V4_W[1]! * ((logtvl - V4_MU[0]!) / V4_SD[0]!);
  let catsPart = 0;
  for (let j = 0; j < cats.length; j++) catsPart += V4_W[2 + j]! * ((cats[j]! - V4_MU[1 + j]!) / V4_SD[1 + j]!);
  const logLaunch = V4_YM + V4_W[0]! + logtvlPart + catsPart;
  return { ym: V4_YM, intercept: V4_W[0]!, logtvl: logtvlPart, cats: catsPart, log_launch: logLaunch };
}

/** The odds arithmetic, part by part, so the detail view can show its sum. */
export function oddsParts(p: SnapshotProtocol): RadarRow['odds_parts'] {
  const age = ageDays(p.listed_at);
  const ageMissing = age === null;
  const logAge = ageMissing ? O4_MED_LOGAGE : Math.log10(Math.max(age, 1));
  const g7 = p.change_7d === null ? 0 : Math.min(0.5, Math.max(-0.5, p.change_7d / 100));
  const nCh = Math.max((p.chains ?? []).length, 1);
  const cats = catOneHot(p.category, O4_GROUPS);
  const feats = [
    Math.log10(Math.max(p.tvl_usd, 1)),
    ...cats,
    logAge,
    g7,
    ageMissing ? 1 : 0,
    Math.log10(nCh),
  ];
  const std = feats.map((v, j) => (v - O4_MU[j]!) / O4_SD[j]!);
  let catsPart = 0;
  for (let j = 0; j < cats.length; j++) catsPart += O4_W[2 + j]! * std[1 + j]!;
  const logit =
    O4_W[0]! +
    O4_W[1]! * std[0]! +
    catsPart +
    O4_W[15]! * std[14]! +
    O4_W[16]! * std[15]! +
    O4_W[17]! * std[16]! +
    O4_W[18]! * std[17]!;
  return {
    intercept: O4_W[0]!,
    logtvl: O4_W[1]! * std[0]!,
    cats: catsPart,
    logage: O4_W[15]! * std[14]!,
    g7: O4_W[16]! * std[15]!,
    age_flag: O4_W[17]! * std[16]!,
    lognch: O4_W[18]! * std[17]!,
    logit,
  };
}

/** The launch value: 10 to the V4 ridge prediction (logTVL + grouped categories). */
export function launchValue(p: SnapshotProtocol): { launch: number; logLaunch: number } {
  const x = [Math.log10(Math.max(p.tvl_usd, 1)), ...catOneHot(p.category, V4_GROUPS)];
  const logLaunch = V4_YM + linearPredict(V4_MU, V4_SD, V4_W, x);
  return { launch: 10 ** logLaunch, logLaunch };
}

/** The odds of ever recording a token: the O4 logistic fit. */
export function tokenOdds(p: SnapshotProtocol): { odds: number; age: number | null; ageMissing: boolean } {
  const age = ageDays(p.listed_at);
  const ageMissing = age === null;
  const logAge = ageMissing ? O4_MED_LOGAGE : Math.log10(Math.max(age, 1));
  const g7 = p.change_7d === null ? 0 : Math.min(0.5, Math.max(-0.5, p.change_7d / 100));
  const nCh = Math.max((p.chains ?? []).length, 1);
  const x = [
    Math.log10(Math.max(p.tvl_usd, 1)),
    ...catOneHot(p.category, O4_GROUPS),
    logAge,
    g7,
    ageMissing ? 1 : 0,
    Math.log10(nCh),
  ];
  const z = linearPredict(O4_MU, O4_SD, O4_W, x);
  return { odds: 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z)))), age, ageMissing };
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const VERSIONED_NAME = /\s(v\d+|V\d+|\d+\.\d+)\s*$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol is one the board may rank: pre-token, and not a wrapped,
 *  staked or bridged product of a protocol whose token already trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED_NAME.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  for (const ex of EXCHANGE_PREFIXES) if (p.name.startsWith(ex)) return false;
  return true;
}

/** EVM chains, for the farm-cost fallback: priced at the Optimism gas rate. */
const EVM_CHAINS = new Set([
  'Ethereum', 'Arbitrum', 'Optimism', 'Base', 'BSC', 'Binance', 'Polygon', 'Avalanche',
  'Gnosis', 'Fantom', 'Linea', 'zkSync Era', 'Scroll', 'Mantle', 'Blast', 'Mode',
  'Fraxtal', 'Berachain', 'Sonic', 'Unichain', 'Ink', 'Abstract', 'Cronos', 'Celo',
  'Kava', 'Moonbeam', 'Moonriver', 'Harmony', 'Metis', 'Boba', 'Kroma', 'Manta',
  'Taiko', 'Zora', 'World Chain', 'Lisk', 'Redstone', 'Swellchain', 'Katana',
  'Plasma', 'Stable', 'Hemi', 'Bitlayer', 'CORE', 'Morph', 'X Layer', 'Hyperliquid L1',
  'MegaETH', 'Monad', 'Sei',
]);

/** What one farm costs on a chain, in dollars, and which costing rule priced it. */
export function chainGasUsd(chain: string): { usd: number; regime: string } {
  const priced = GAS[chain];
  if (priced !== undefined) {
    return { usd: (FARM_GAS_UNITS * priced.gwei * 1e-9 * priced.priceUsd), regime: 'R1-live' };
  }
  if (chain === 'Solana') {
    return { usd: (FARM_TXS * 5000 * SOL_PRICE_USD) / 1e9, regime: 'R1-live-sol' };
  }
  if (EVM_CHAINS.has(chain)) {
    const op = GAS['Optimism']!;
    const eth = GAS['Ethereum']!;
    return { usd: (FARM_GAS_UNITS * op.gwei * 1e-9 * eth.priceUsd), regime: 'R2-evm-op-rate' };
  }
  if (chain !== '') {
    return { usd: FARM_TXS * 0.01, regime: 'R3-non-evm' };
  }
  const eth = GAS['Ethereum']!;
  return { usd: (FARM_GAS_UNITS * eth.gwei * 1e-9 * eth.priceUsd), regime: 'R4-unknown-eth' };
}

/** The cheapest chain to farm a protocol on, with its gas cost and rule. */
export function farmChainFor(p: SnapshotProtocol): { chain: string; gasUsd: number; regime: string } {
  const chains = p.chains ?? [];
  let best: { chain: string; gasUsd: number; regime: string } | null = null;
  for (const c of chains) {
    const g = chainGasUsd(c);
    if (best === null || g.usd < best.gasUsd) best = { chain: c, gasUsd: g.usd, regime: g.regime };
  }
  if (best === null) {
    const g = chainGasUsd('');
    best = { chain: 'its main chain', gasUsd: g.usd, regime: g.regime };
  }
  return best;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $100 of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $100 of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $100 of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $100 of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $100 of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $100 and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $100 into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $100 of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $100 of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $100 of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $100 of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: five steps, each an action with a cost and a time.
 * One farm is 1 setup transaction + 26 weekly actions + 1 exit, 5.58
 * hands-on hours at $10 an hour ($55.83 of time) plus gas on the cheapest
 * chain. The verdict prices the farmer's share of the implied value (5% of
 * it, split 10,000 ways) against that full cost.
 */
export function farmSteps(p: SnapshotProtocol, chain: string, gasUsd: number): string[] {
  const perGas = gasUsd / FARM_GAS_UNITS;
  const setup = 150_000 * perGas;
  const weekly = 100_000 * perGas;
  const exitGas = 200_000 * perGas;
  const name = p.name;
  return [
    `Open ${name} on ${chain} with a fresh wallet holding only farm funds; fund about $${setup.toFixed(2)} in gas for the setup transaction. Cost: $${setup.toFixed(2)} gas. Time: 5 minutes.`,
    `${actionFor(p, chain)} Cost: $100 capital plus about $${setup.toFixed(2)} gas. Time: 15 minutes to set up.`,
    `Repeat the core action once a week for 26 weeks, about 10 minutes each, 5.58 hands-on hours in all, at roughly $${weekly.toFixed(2)} in gas per week on ${chain}. Cost: about $${weekly.toFixed(2)} gas a week. Time: 10 minutes a week.`,
    `Check ${name}'s TVL and any token announcement every week; stop adding funds if TVL falls three weeks in a row or the team's channels go silent for a month. Cost: nothing but the check. Time: 5 minutes a week.`,
    `Exit in one transaction when a token launches or the 26 weeks end: withdraw the position and claim any points from the protocol's own page only. Cost: about $${exitGas.toFixed(2)} gas. Time: 10 minutes.`,
  ];
}

/** What the snapshot does not say about a row: growth unreported, age unknown, single chain. */
export function integrityFlags(p: SnapshotProtocol): string[] {
  const flags: string[] = [];
  if (p.change_7d === null) flags.push('GROWTH UNREPORTED');
  if (p.listed_at === null) flags.push('AGE UNKNOWN');
  if ((p.chains ?? []).length <= 1) flags.push('SINGLE-CHAIN');
  return flags;
}

/** The farm verdict from the net dollars per hands-on hour. */
export function farmVerdict(netPerHour: number): string {
  if (netPerHour >= 20) return 'Farm';
  if (netPerHour >= 5) return 'Worth it';
  if (netPerHour >= 0) return 'Marginal';
  return 'Skip';
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const eligible = snapshot.protocols.filter(isRankable);
  const scored = eligible.map((p) => {
    const { launch } = launchValue(p);
    const { odds, age, ageMissing } = tokenOdds(p);
    const ev = launch * odds;
    const farm = farmChainFor(p);
    const share = (ev * 0.05) / 10_000;
    const net = share - farm.gasUsd - FARM_TIME_COST_USD;
    const netPerHour = net / FARM_HOURS;
    return { p, launch, odds, ev, farm, share, net, netPerHour, age, ageMissing };
  });
  scored.sort((a, b) => b.ev - a.ev || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const p = s.p;
    const launchP10 = Math.max(1, pyRound(s.launch * 10 ** BAND_P10_DEX));
    const launchP90 = Math.max(1, pyRound(s.launch * 10 ** BAND_P90_DEX));
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains ?? [],
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: s.age,
      age_missing: s.ageMissing,
      n_chains: (p.chains ?? []).length,
      launch_usd: pyRound(s.launch),
      odds: pyRound(s.odds, 4),
      implied_value_usd: Math.max(1, pyRound(s.ev)),
      launch_p10_usd: launchP10,
      launch_p90_usd: launchP90,
      farm_chain: s.farm.chain,
      farm_regime: s.farm.regime,
      farm_gas_usd: pyRound(s.farm.gasUsd, 2),
      farmer_share_usd: pyRound(s.share, 2),
      net_usd: pyRound(s.net, 2),
      net_per_hour_usd: pyRound(s.netPerHour, 2),
      verdict: farmVerdict(s.netPerHour),
      integrity_flags: integrityFlags(p),
      farm_steps: farmSteps(p, s.farm.chain, s.farm.gasUsd),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains ?? [],
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The method numbers the dashboard prints, measured on 2026-12-05. */
export const META: RadarMeta = {
  model_version: MODEL_VERSION,
  fit_date: '2026-12-05',
  value_fresh: { fresh_split: 3.788, loo: 3.717, w2: 0.306, wf: 2.855 },
  value_sealed: { fresh_split: 3.675, loo: 3.73, w2: 0.297, wf: 3.34 },
  odds_fresh_o3: { auc: 0.635, brier: 0.14 },
  odds_fresh_o4: { auc: 0.692, brier: 0.135 },
  odds_sealed_o3: { auc: 0.664, brier: 0.135 },
  odds_sealed_o4b: { auc: 0.698, brier: 0.132 },
  flag_rates: { fresh_tok: 0.264, fresh_pre: 0.127, sealed_tok: 0.258, sealed_pre: 0.127 },
  interval_coverage: { fresh: 0.802, sealed: 0.797 },
  band_p10_dex: BAND_P10_DEX,
  band_p90_dex: BAND_P90_DEX,
  audit: [
    { slug: 'doppler-finance', pred_launch_usd: 14072564, actual_mcap_usd: 11189385, err_mult: 1.26, pred_odds: 0.185, odds_rank: 90, of: 342 },
    { slug: 'infinifi', pred_launch_usd: 6328683, actual_mcap_usd: 850665, err_mult: 7.44, pred_odds: 0.201, odds_rank: 69, of: 342 },
  ],
  accounting: { snapshot: 758, token_record: 416, pre_token_excluded: 144, board: 198, watchlist: 40 },
  verdicts: { Marginal: 1, Skip: 197 },
  total_ev_usd: 302331545,
  gas: GAS,
  sol_price_usd: SOL_PRICE_USD,
  farm_hours: FARM_HOURS,
  farm_time_rate_usd_h: FARM_TIME_RATE_USD_H,
  farm_time_cost_usd: FARM_TIME_COST_USD,
};

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => {
      const p = snapshot.protocols.find((q) => q.slug === r.slug)!;
      return { ...r, value_parts: valueParts(p), odds_parts: oddsParts(p) };
    }),
    live,
    meta: META,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

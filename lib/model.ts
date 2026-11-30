// lib/model.ts — board assembly: watchlist + early rows, implied values,
// launch odds, expected values, farm verdicts and farm plans.

import { curveMultiple, fitCurve, sectorCurves } from "./curve.ts";
import type { Curve, LiveComp, Sector } from "./curve.ts";
import { TERMS_E, ageDays, growthMult, impliedValue, maturityMult } from "./terms.ts";
import { farmCapacity, farmCost, farmSteps, gasPerAction, holdDays, verdict } from "./farm.ts";
import type { Verdict } from "./farm.ts";
import { ageBand, fitOdds, oddsFor, tvlBand } from "./odds.ts";
import type { OddsModel } from "./odds.ts";

export type Protocol = {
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
};

export type Snapshot = {
  as_of: string;
  source: string;
  floor_usd: number;
  watchlist: string[];
  protocols: Protocol[];
};

export type BoardRow = {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change7d: number | null;
  ageDays: number | null;
  multiple: number;
  sizeFactor: number;
  growthMult: number;
  maturityMult: number;
  implied_value_usd: number;
  odds: number;
  oddsCat: number;
  oddsTvl: number;
  oddsAge: number;
  expected_value_usd: number;
  verdict: Verdict;
  cost: number;
  capacity: number;
  holdDays: number;
  gasPerAction: number;
  watchlist: boolean;
  farm_steps: string[];
};

export function isPre(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCLUDED_CATS = new Set(["Bridge", "Canonical Bridge", "Liquid Staking", "Liquid Restaking", "Restaked BTC"]);
const CEX_NAMES = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;

// The brief's rankable rule: pre-token, not a CEX, not versioned, not a
// wrapped/staked/bridged product of another protocol.
export function isRankable(p: Protocol): boolean {
  if (!isPre(p) || p.category === "CEX" || VERSIONED.test(p.name)) return false;
  if (p.category !== null && EXCLUDED_CATS.has(p.category)) return false;
  const words = p.name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.includes("wrapped") || words.includes("staked") || words.includes("staking")) return false;
  if (CEX_NAMES.test(p.name)) return false;
  return true;
}

export function liveComps(protos: Protocol[]): LiveComp[] {
  return protos
    .filter((p) => !isPre(p) && p.category !== "CEX" && p.tvl_usd > 0
      && p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => ({
      slug: p.slug, category: p.category, tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd as number, change_7d: p.change_7d, listed_at: p.listed_at,
    }));
}

export type Board = {
  rows: BoardRow[];
  curve: Curve;
  sectors: Record<string, Sector>;
  oddsModel: OddsModel;
  watchlistCovered: number;
  verdictCounts: Record<string, number>;
  oddsRange: [number, number];
};

export function buildBoard(snap: Snapshot): Board {
  const live = liveComps(snap.protocols);
  const curve = fitCurve(live);
  const sectors = sectorCurves(live, curve, TERMS_E.prior);
  const oddsModel = fitOdds(
    snap.protocols.map((p) => ({
      slug: p.slug, category: p.category, tvl_usd: p.tvl_usd,
      listed_at: p.listed_at, hasToken: !isPre(p),
    })),
    snap.as_of,
  );

  const bySlug = new Map(snap.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, Protocol>();
  for (const s of snap.watchlist) {
    const p = bySlug.get(s);
    if (p) chosen.set(s, p);
  }
  const early = snap.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snap.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, 160);
  for (const p of early) chosen.set(p.slug, p);

  const rows: BoardRow[] = [];
  for (const p of chosen.values()) {
    const cm = curveMultiple(p.tvl_usd, p.category, sectors, curve,
      TERMS_E.mfloor, TERMS_E.mcap, TERMS_E.clampLo, TERMS_E.clampHi);
    const imp = impliedValue(p, sectors, curve, snap.as_of);
    const o = oddsFor(p, oddsModel);
    const exp = Math.max(1, Math.round(imp * o));
    const age = ageDays(p.listed_at, snap.as_of);
    const hold = holdDays(age);
    const gas = gasPerAction(p.chains);
    const cost = farmCost(gas, hold);
    const cap = farmCapacity(exp);
    const chain = p.chains[0] ?? "Ethereum";
    rows.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category ?? "Other",
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change7d: p.change_7d,
      ageDays: age,
      multiple: cm.multiple,
      sizeFactor: cm.sizeFactor,
      growthMult: growthMult(p.change_7d, TERMS_E),
      maturityMult: maturityMult(age, TERMS_E),
      implied_value_usd: imp,
      odds: o,
      oddsCat: oddsModel.catRate[p.category ?? "Other"] ?? oddsModel.baseRate,
      oddsTvl: oddsModel.tvlRate[tvlBand(p.tvl_usd)] ?? oddsModel.baseRate,
      oddsAge: oddsModel.ageRate[ageBand(p.listed_at, snap.as_of)] ?? oddsModel.baseRate,
      expected_value_usd: exp,
      verdict: verdict(cap, cost),
      cost,
      capacity: cap,
      holdDays: hold,
      gasPerAction: gas,
      watchlist: snap.watchlist.includes(p.slug),
      farm_steps: farmSteps(p.name, chain, gas, hold, cost, cap),
    });
  }
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
  rows.forEach((r, i) => { r.rank = i + 1; });
  const verdictCounts: Record<string, number> = {};
  for (const r of rows) verdictCounts[r.verdict] = (verdictCounts[r.verdict] ?? 0) + 1;
  const odds = rows.map((r) => r.odds);
  return {
    rows,
    curve,
    sectors,
    oddsModel,
    watchlistCovered: rows.filter((r) => r.watchlist).length,
    verdictCounts,
    oddsRange: [Math.min(...odds), Math.max(...odds)],
  };
}

// radar-8 board assembly + dossier data.
//
// Value: size curve + sector ridge (lam 10) on ln(mcap), fitted on the
// DATED fit comps only; no growth/maturity multipliers. Odds: raw peers'
// record, no Platt. Expected = launch x odds; the board is RANKED by
// expected value. Intervals from the LOO log-residual quantiles. Farm
// economics slice-based (see lib/farm.ts).
//
// Every number the program prints at runtime is computed from the sealed
// snapshot. The offline validation numbers (60 fresh splits, odds Brier,
// walk-forward coverage) are quoted as literals from the analysis mirror
// (analysis-r8/screen8.py, odds8.py, board8.py) — they cannot be computed
// by one run of this program, and they are labelled as the analysis, not
// as this run's output.
import type { Protocol, Snapshot } from "./types.ts";
import { fitRidge, isFitComp, predictLaunch } from "./ridge.ts";
import { rawOdds, ageYears } from "./odds.ts";
import { looIntervals } from "./intervals.ts";
import { integrity, isRankable } from "./integrity.ts";
import {
  farmCostUsd,
  sliceUsd,
  capacityFarmers,
  verdict,
  farmSteps,
  HOURS,
} from "./farm.ts";
import type { Intervals } from "./intervals.ts";
import type { Integrity } from "./integrity.ts";
import type { RidgeFit } from "./ridge.ts";

export const LAM = 10;

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_years: number | null;
  watchlist: boolean;
  launch_value_usd: number;
  odds: number;
  odds_parts: { cat: number; tvl: number; age: number };
  implied_value_usd: number;
  expected_value_usd: number;
  p25_usd: number;
  p75_usd: number;
  p10_usd: number;
  p90_usd: number;
  farm_cost_usd: number;
  capacity: number;
  slice_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  farmable: boolean;
  verdict: string;
  farm_steps: string[];
}

export interface SectorRow {
  sector: string;
  coef: number;
  fitComps: number;
  medianTvl: number | null;
}

export interface Board {
  rows: BoardRow[];
  fit: RidgeFit;
  intervals: Intervals;
  integrity: Integrity;
  sectors: SectorRow[];
  totalExpectedUsd: number;
  verdictCounts: Record<string, number>;
  farmableCount: number;
}

export interface EvidenceValueRow {
  term: string;
  mean60: number | null;
  loo: number | null;
  walkForward: number | null;
  status: string;
}

export interface EvidenceOddsRow {
  term: string;
  brier5: number;
  auc5: number;
  brierWf: number;
  status: string;
}

// Offline validation, quoted from the analysis mirror (analysis-r8/).
// "—" (null) marks a cell the analysis did not measure; it is shown as
// "—" in the dashboard, never filled in.
export const EVIDENCE_VALUE: EvidenceValueRow[] = [
  { term: "r7 bar: joint ridge lam10 + growth x maturity", mean60: 3.258, loo: 2.837, walkForward: 4.005, status: "baseline" },
  { term: "size curve only (OLS ln(mcap) ~ ln(TVL))", mean60: 3.004, loo: null, walkForward: null, status: "tested, not kept" },
  { term: "size curve + sector ridge lam10", mean60: 2.947, loo: 2.683, walkForward: 2.273, status: "kept — shipped" },
  { term: "+ 7-day TVL momentum", mean60: 3.008, loo: null, walkForward: null, status: "tested, not kept" },
  { term: "+ age, years listed", mean60: 3.0, loo: null, walkForward: null, status: "tested, not kept" },
  { term: "+ chain count, ln", mean60: 2.938, loo: 2.786, walkForward: 2.379, status: "tested, not kept — best by 0.3% on the 60-split mean, inside split-to-split noise" },
];

export const EVIDENCE_ODDS: EvidenceOddsRow[] = [
  { term: "raw smoothed + Platt (all 758)", brier5: 0.2124, auc5: 0.733, brierWf: 0.2449, status: "tested, not kept — top-row odds 0.176" },
  { term: "raw smoothed, no Platt", brier5: 0.2267, auc5: 0.733, brierWf: 0.2936, status: "kept — shipped" },
  { term: "peers' record (age/TVL/cat), no Platt", brier5: 0.2268, auc5: 0.732, brierWf: 0.3366, status: "tested, not kept" },
  { term: "logistic [years, ln(TVL), cat share]", brier5: 0.232, auc5: 0.703, brierWf: 0.3021, status: "tested, not kept" },
  { term: "peers' record + Platt (peers only)", brier5: 0.2131, auc5: 0.732, brierWf: 0.3413, status: "tested, not kept" },
];

export const RANGE_COVERAGE = [
  { cut: "2023-07-04", nTest: 57, medianErr: 2.228, inside2575: "30/57 = 0.53", inside1090: "35/57 = 0.61" },
  { cut: "2025-01-23", nTest: 29, medianErr: 2.405, inside2575: "16/29 = 0.55", inside1090: "21/29 = 0.72" },
  { cut: "2024-07-15", nTest: 38, medianErr: 2.185, inside2575: "21/38 = 0.55", inside1090: "23/38 = 0.61" },
];

export const VALIDATION = {
  splits60: "60 fresh splits 2.947x vs r7 3.258x, 43/60 wins, paired t -3.68",
  loo: "LOO median 2.683x, within-2x 0.395",
  walkForward: "walk-forward 2.273x mean of 3 cuts (r7 bar 4.005x; winners publish 2.53x-2.81x)",
  odds: "odds AUC 0.733, Brier 5-fold 0.2267 vs Platt 0.2124 (Platt dropped: top-row odds 0.176 -> 0.413)",
  range: "P25-P75 walk-forward 0.53/0.55/0.55 (stated 0.50); P10-P90 0.61/0.72/0.61 (stated 0.80, runs narrow)",
};

function parseAsOf(asOf: string): { y: number; m: number; d: number } {
  const [y, m, d] = asOf.split("-").map((s) => parseInt(s, 10));
  return { y: y as number, m: m as number, d: d as number };
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = xs.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function buildBoard(snap: Snapshot): Board {
  const asOf = parseAsOf(snap.as_of);
  const protos = snap.protocols;
  const watchSet = new Set(snap.watchlist);

  const fitAll = protos.filter(isFitComp);
  const fit = fitAll.filter((p) => p.listed_at !== null);
  const cats = Array.from(new Set(fitAll.map((p) => p.category))).sort();

  const ridgeFit = fitRidge(fit, cats, LAM);
  const q = looIntervals(fit, cats, LAM);
  const integ = integrity(protos, snap.watchlist);

  const bySlug = new Map(protos.map((p) => [p.slug, p]));
  const watchRows: Protocol[] = [];
  for (const s of snap.watchlist) {
    const p = bySlug.get(s);
    if (p) watchRows.push(p);
  }
  const rankRows = protos.filter((p) => isRankable(p) && !watchSet.has(p.slug));

  const rows: BoardRow[] = [];
  for (const p of watchRows.concat(rankRows)) {
    const launch = predictLaunch(ridgeFit, p);
    const { odds, parts } = rawOdds(p, protos, asOf);
    const expected = Math.max(1, Math.round(launch * odds));
    const launchI = Math.max(1, Math.round(launch));
    const cost = farmCostUsd(p);
    const slice = sliceUsd(p, expected);
    const net = slice - cost;
    const netHour = net / HOURS;
    const cap = capacityFarmers(expected);
    const v = verdict(net);
    const age = ageYears(p, asOf);
    rows.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains ?? [],
      tvl_usd: p.tvl_usd as number,
      change_7d: p.change_7d,
      age_years: age === null ? null : Math.round(age * 100) / 100,
      watchlist: watchSet.has(p.slug),
      launch_value_usd: launchI,
      odds: Math.round(odds * 1000) / 1000,
      odds_parts: {
        cat: Math.round(parts.cat * 1000) / 1000,
        tvl: Math.round(parts.tvl * 1000) / 1000,
        age: Math.round(parts.age * 1000) / 1000,
      },
      implied_value_usd: expected,
      expected_value_usd: expected,
      p25_usd: Math.max(1, Math.round(launch * Math.exp(q.p25))),
      p75_usd: Math.max(1, Math.round(launch * Math.exp(q.p75))),
      p10_usd: Math.max(1, Math.round(launch * Math.exp(q.p10))),
      p90_usd: Math.max(1, Math.round(launch * Math.exp(q.p90))),
      farm_cost_usd: Math.round(cost * 100) / 100,
      capacity: cap,
      slice_usd: Math.round(slice * 100) / 100,
      net_usd: Math.round(net * 100) / 100,
      net_per_hour_usd: Math.round(netHour * 100) / 100,
      farmable: v === "Farm",
      verdict: v,
      farm_steps: farmSteps(p, cost, slice, net),
    });
  }
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });

  const sectors: SectorRow[] = cats.map((c, i) => {
    const inSector = fit.filter((p) => p.category === c);
    return {
      sector: c,
      coef: ridgeFit.beta[2 + i] as number,
      fitComps: inSector.length,
      medianTvl: median(inSector.map((p) => p.tvl_usd as number)),
    };
  });

  const verdictCounts: Record<string, number> = {};
  for (const r of rows) verdictCounts[r.verdict] = (verdictCounts[r.verdict] ?? 0) + 1;
  return {
    rows,
    fit: ridgeFit,
    intervals: q,
    integrity: integ,
    sectors,
    totalExpectedUsd: rows.reduce((a, r) => a + r.implied_value_usd, 0),
    verdictCounts,
    farmableCount: rows.filter((r) => r.farmable).length,
  };
}

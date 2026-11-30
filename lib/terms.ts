// lib/terms.ts — radar-6 value terms (candidate E, unchanged from live r4)
// plus the held-out / LOO evaluation the printed terms line reports.
//
// Terms E: growth weight 0.75, maturity 0.5–1.0 over 1095 days (unknown age
// 365d), shrinkage prior 5, size-factor clamps [0.33, 3], multiple clamps
// [0.05, 1.5], growth clip [-60, +120]. The ONLY thing radar-6 changes is
// the sector multiple estimator, which lives in lib/curve.ts.

import { curveMultiple, fitCurve, median, sectorCurves } from "./curve.ts";
import type { Curve, LiveComp, Sector } from "./curve.ts";

export type Terms = {
  prior: number;
  mfloor: number;
  mcap: number;
  gw: number;
  gfloor: number;
  gcap: number;
  mfloorMult: number;
  mrange: number;
  mdays: number;
  unkAge: number;
  clampLo: number;
  clampHi: number;
};

export const TERMS_E: Terms = {
  prior: 5, mfloor: 0.05, mcap: 1.5, gw: 0.75, gfloor: -60, gcap: 120,
  mfloorMult: 0.5, mrange: 0.5, mdays: 1095, unkAge: 365,
  clampLo: 0.33, clampHi: 3.0,
};

export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (listedAt === null) return null;
  const [y, m, d] = listedAt.split("-").map(Number);
  const born = Date.UTC(y, m - 1, d);
  const [ay, am, ad] = asOf.split("-").map(Number);
  const now = Date.UTC(ay, am - 1, ad);
  return Math.max(0, Math.floor((now - born) / 86400000));
}

export function growthMult(change7d: number | null, t: Terms): number {
  const g = change7d === null || typeof change7d !== "number" ? 0 : change7d;
  const gpct = Math.min(t.gcap, Math.max(t.gfloor, g));
  return 1 + (gpct / 100) * t.gw;
}

export function maturityMult(age: number | null, t: Terms): number {
  const a = age === null ? t.unkAge : age;
  return t.mfloorMult + (Math.min(Math.max(a, 0), t.mdays) / t.mdays) * t.mrange;
}

export function impliedValue(
  p: { tvl_usd: number; category: string | null; change_7d: number | null; listed_at: string | null },
  sectors: Record<string, Sector>,
  curve: Curve,
  asOf: string,
  t: Terms = TERMS_E,
): number {
  const cm = curveMultiple(p.tvl_usd, p.category, sectors, curve,
    t.mfloor, t.mcap, t.clampLo, t.clampHi);
  const age = ageDays(p.listed_at, asOf);
  return Math.max(1, Math.round(
    p.tvl_usd * cm.multiple * growthMult(p.change_7d, t) * maturityMult(age, t)));
}

export type ErrStats = { medianX: number; meanX: number; within2x: number; n: number };

export function errStats(errs: number[]): ErrStats {
  const s = [...errs].sort((a, b) => a - b);
  const n = s.length;
  const med = n % 2 === 1 ? s[Math.floor(n / 2)] : (s[n / 2 - 1] + s[n / 2]) / 2;
  return {
    medianX: Math.round(10 ** med * 100) / 100,
    meanX: Math.round(10 ** (s.reduce((a, b) => a + b, 0) / n) * 100) / 100,
    within2x: Math.round((s.filter((e) => e <= Math.log10(2)).length / n) * 1000) / 1000,
    n,
  };
}

function predictFull(
  tgt: LiveComp,
  train: LiveComp[],
  asOf: string,
  t: Terms = TERMS_E,
): number {
  const curve = fitCurve(train);
  const sectors = sectorCurves(train, curve, t.prior);
  return impliedValue(tgt, sectors, curve, asOf, t);
}

// Leave-one-out over the fit comps, full predictor (curve + sectors refit
// without the target). Mirror: analysis-r6/board6.py loo_full.
export function looFull(comps: LiveComp[], asOf: string): ErrStats {
  const errs: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const tgt = comps[i];
    const others = comps.slice(0, i).concat(comps.slice(i + 1));
    const pred = predictFull(tgt, others, asOf);
    if (pred > 0) errs.push(Math.abs(Math.log10(pred / tgt.mcap_usd)));
  }
  return errStats(errs);
}

export type HeldOut = {
  slugA: number; slugB: number; tvlA: number; tvlB: number; loco: number;
  pooledMedian: number; meanOfFive: number; n: number;
};

// r4's five held-out sets, evaluated with the shipped terms:
// split-half by slug order (both directions), split-half by TVL (both
// directions), leave-one-category-out (categories with >= 5 fit comps).
// pooledMedian = median over ALL held-out errors pooled (307 errors);
// meanOfFive = mean of the five set-medians (r4's select.json convention,
// printed alongside so the numbers stay comparable with r4's 3.33x).
export function heldOutFive(comps: LiveComp[], asOf: string): HeldOut {
  const bySlug = [...comps].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const byTvl = [...comps].sort((a, b) => a.tvl_usd - b.tvl_usd);
  const idxSlug = new Map(bySlug.map((c, i) => [c.slug, i]));
  const idxTvl = new Map(byTvl.map((c, i) => [c.slug, i]));
  const sets: Array<[LiveComp[], LiveComp[]]> = [
    [comps.filter((c) => idxSlug.get(c.slug)! % 2 === 0), comps.filter((c) => idxSlug.get(c.slug)! % 2 === 1)],
    [comps.filter((c) => idxSlug.get(c.slug)! % 2 === 1), comps.filter((c) => idxSlug.get(c.slug)! % 2 === 0)],
    [comps.filter((c) => idxTvl.get(c.slug)! % 2 === 0), comps.filter((c) => idxTvl.get(c.slug)! % 2 === 1)],
    [comps.filter((c) => idxTvl.get(c.slug)! % 2 === 1), comps.filter((c) => idxTvl.get(c.slug)! % 2 === 0)],
  ];
  const setMeds: number[] = [];
  const allErrs: number[] = [];
  for (const [train, test] of sets) {
    const errs: number[] = [];
    for (const tgt of test) {
      const pred = predictFull(tgt, train, asOf);
      if (pred > 0) errs.push(Math.abs(Math.log10(pred / tgt.mcap_usd)));
    }
    setMeds.push(10 ** median(errs));
    allErrs.push(...errs);
  }
  // LOCO, pooled errors
  const byCat = new Map<string, LiveComp[]>();
  for (const c of comps) {
    const cat = c.category ?? "Other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(c);
  }
  const locoErrs: number[] = [];
  for (const [cat, test] of byCat) {
    if (test.length < 5) continue;
    const train = comps.filter((c) => (c.category ?? "Other") !== cat);
    for (const tgt of test) {
      const pred = predictFull(tgt, train, asOf);
      if (pred > 0) locoErrs.push(Math.abs(Math.log10(pred / tgt.mcap_usd)));
    }
  }
  setMeds.push(10 ** median(locoErrs));
  allErrs.push(...locoErrs);
  return {
    slugA: Math.round(setMeds[0] * 100) / 100,
    slugB: Math.round(setMeds[1] * 100) / 100,
    tvlA: Math.round(setMeds[2] * 100) / 100,
    tvlB: Math.round(setMeds[3] * 100) / 100,
    loco: Math.round(setMeds[4] * 100) / 100,
    pooledMedian: Math.round(10 ** median(allErrs) * 100) / 100,
    meanOfFive: Math.round((setMeds.reduce((a, b) => a + b, 0) / 5) * 100) / 100,
    n: allErrs.length,
  };
}
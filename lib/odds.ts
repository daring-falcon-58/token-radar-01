// lib/odds.ts — launch odds from the peers' record (r4 rates, unchanged) +
// Platt calibration (radar-7): the raw odds are under-confident, so a
// logistic fit on logit(raw odds) vs has-token stretches them. Held-out
// Brier 0.2191 -> 0.1965 on 5-fold (-10.3%); AUC unchanged (Platt is
// monotone). Beta fitted on all protocols at runtime.

import { ageDays } from './terms.ts';

export interface ProtocolLike {
  slug: string;
  category: string;
  tvlUsd: number;
  listedAt: string | null;
  isPre: boolean;
}

export function tvlBand(tvl: number): string {
  if (tvl < 1_000_000) return '<$1M';
  if (tvl < 10_000_000) return '$1-10M';
  if (tvl < 50_000_000) return '$10-50M';
  if (tvl < 250_000_000) return '$50-250M';
  return '>=$250M';
}

export function ageBand(p: ProtocolLike, asOf: Date): string {
  const a = ageDays(p.listedAt, asOf);
  if (a === null) return 'unknown';
  if (a < 180) return '<180d';
  if (a < 365) return '180-365d';
  if (a < 1095) return '1-3y';
  return '>3y';
}

export interface OddsRates {
  base: number;
  catRate: Record<string, number>;
  tvlRate: Record<string, number>;
  ageRate: Record<string, number>;
}

function smoothRate(
  rows: ProtocolLike[],
  keyFn: (p: ProtocolLike) => string,
  base: number,
  strength = 10,
): Record<string, number> {
  const tot: Record<string, [number, number]> = {};
  for (const p of rows) {
    const k = keyFn(p);
    if (!tot[k]) tot[k] = [0, 0];
    tot[k]![0] += 1;
    if (!p.isPre) tot[k]![1] += 1;
  }
  const out: Record<string, number> = {};
  for (const k of Object.keys(tot)) {
    const v = tot[k]!;
    out[k] = (v[1] + strength * base) / (v[0] + strength);
  }
  return out;
}

export function fitOddsRates(rows: ProtocolLike[], asOf: Date): OddsRates {
  const base = rows.filter((p) => !p.isPre).length / rows.length;
  return {
    base,
    catRate: smoothRate(rows, (p) => p.category || 'Other', base),
    tvlRate: smoothRate(rows, (p) => tvlBand(p.tvlUsd), base),
    ageRate: smoothRate(rows, (p) => ageBand(p, asOf), base),
  };
}

export function rawOdds(p: ProtocolLike, rates: OddsRates, asOf: Date): number {
  const c = rates.catRate[p.category || 'Other'] ?? rates.base;
  const t = rates.tvlRate[tvlBand(p.tvlUsd)] ?? rates.base;
  const a = rates.ageRate[ageBand(p, asOf)] ?? rates.base;
  return (c + t + a) / 3;
}

const clamp01 = (x: number): number => Math.max(1e-6, Math.min(1 - 1e-6, x));
const logit = (x: number): number => Math.log(clamp01(x)) - Math.log(1 - clamp01(x));
const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/** Platt scaling: logistic regression of has-token on logit(raw odds). Newton, 50 iters max. */
export function plattFit(rows: ProtocolLike[], scoreFn: (p: ProtocolLike) => number): [number, number] {
  const xs = rows.map((p) => logit(scoreFn(p)));
  const ys = rows.map((p) => (p.isPre ? 0 : 1));
  let b0 = 0;
  let b1 = 1;
  for (let iter = 0; iter < 50; iter++) {
    let g0 = 0;
    let g1 = 0;
    let h00 = 0;
    let h01 = 0;
    let h11 = 0;
    for (let i = 0; i < rows.length; i++) {
      const z = b0 + b1 * xs[i]!;
      const pr = sigmoid(z);
      const w = pr * (1 - pr) + 1e-8;
      const r = ys[i]! - pr;
      g0 += r;
      g1 += r * xs[i]!;
      h00 += w;
      h01 += w * xs[i]!;
      h11 += w * xs[i]! * xs[i]!;
    }
    h00 += 1e-6;
    h11 += 1e-6;
    const det = h00 * h11 - h01 * h01;
    const s0 = (h11 * g0 - h01 * g1) / det;
    const s1 = (h00 * g1 - h01 * g0) / det;
    b0 += s0;
    b1 += s1;
    if (Math.max(Math.abs(s0), Math.abs(s1)) < 1e-8) break;
  }
  return [b0, b1];
}

export function plattOdds(beta: [number, number], raw: number): number {
  return sigmoid(beta[0] + beta[1] * logit(raw));
}

/** Mann-Whitney AUC for the has-token label. */
export function auc(rows: ProtocolLike[], scoreFn: (p: ProtocolLike) => number): number {
  const pos = rows.filter((p) => !p.isPre).map(scoreFn);
  const neg = rows.filter((p) => p.isPre).map(scoreFn);
  let wins = 0;
  let ties = 0;
  for (const a of pos) {
    for (const b of neg) {
      if (a > b) wins += 1;
      else if (a === b) ties += 1;
    }
  }
  return (wins + 0.5 * ties) / (pos.length * neg.length);
}

/** Mean squared error of the probability vs the has-token label. */
export function brier(rows: ProtocolLike[], scoreFn: (p: ProtocolLike) => number): number {
  let s = 0;
  for (const p of rows) {
    const d = scoreFn(p) - (p.isPre ? 0 : 1);
    s += d * d;
  }
  return s / rows.length;
}

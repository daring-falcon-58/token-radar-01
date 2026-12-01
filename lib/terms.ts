// lib/terms.ts — growth + maturity terms (r4-E, unchanged in radar-7) and the
// implied-value product: tvl * ridge ratio * growth * maturity.

export function ageDays(listedAt: string | null, asOf: Date): number | null {
  if (listedAt === null) return null;
  const parts = listedAt.split('-');
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return Math.max(0, Math.floor((asOf.getTime() - d.getTime()) / 86400000));
}

/** Growth multiplier: 1 + clip(change_7d, -60, 120)/100 * 0.75. */
export function growthMult(change7d: number | null, gw = 0.75): number {
  const g = change7d === null || !Number.isFinite(change7d) ? 0 : change7d;
  const clipped = Math.min(120, Math.max(-60, g));
  return 1 + (clipped / 100) * gw;
}

/** Maturity multiplier: 0.5 + min(age, 1095)/1095 * 0.5; unknown age -> 365d. */
export function matMult(age: number | null): number {
  const a = age === null ? 365 : age;
  return 0.5 + (Math.min(Math.max(a, 0), 1095) / 1095) * 0.5;
}

/** Implied launch value in whole dollars, at least $1. JS Math.round (half-up). */
export function impliedValue(
  tvlUsd: number,
  ratio: number,
  change7d: number | null,
  listedAt: string | null,
  asOf: Date,
): { implied: number; growth: number; maturity: number } {
  const growth = growthMult(change7d);
  const maturity = matMult(ageDays(listedAt, asOf));
  return { implied: Math.max(1, Math.round(tvlUsd * ratio * growth * maturity)), growth, maturity };
}

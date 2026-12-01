// radar-8 prediction intervals, from the leave-one-out log-residuals.
//
// Fit the value model on all-but-one dated fit comps, record the log
// residual ln(true) - ln(pred) for the held-out comp, and take the
// empirical quantiles P10/P25/P75/P90. A row's printed range is
// launch x exp(q). The quantile interpolation matches the analysis mirror
// (board8.py) exactly: i = prob * (n - 1), linear between the bracketing
// order statistics.
//
// Walk-forward coverage, measured in the analysis (board8.py) and quoted
// in the dossier: P25-P75 holds 0.53 / 0.55 / 0.55 of later listings
// (stated 0.50) — honest; P10-P90 holds 0.61 / 0.72 / 0.61 (stated 0.80)
// — the wide range runs narrow, reported as-is.
import type { Protocol } from "./types.ts";
import { fitRidge, predictLog } from "./ridge.ts";

export interface Intervals {
  p10: number;
  p25: number;
  p75: number;
  p90: number;
}

export function quantile(sorted: number[], prob: number): number {
  const i = prob * (sorted.length - 1);
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}

export function looIntervals(fit: Protocol[], cats: string[], lam: number): Intervals {
  const residuals: number[] = [];
  for (let i = 0; i < fit.length; i++) {
    const train = fit.slice(0, i).concat(fit.slice(i + 1));
    const f = fitRidge(train, cats, lam);
    residuals.push(Math.log(fit[i]!.mcap_usd as number) - predictLog(f, fit[i]!));
  }
  const s = residuals.slice().sort((a, b) => a - b);
  return {
    p10: quantile(s, 0.1),
    p25: quantile(s, 0.25),
    p75: quantile(s, 0.75),
    p90: quantile(s, 0.9),
  };
}

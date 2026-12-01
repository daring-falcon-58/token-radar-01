// radar-8 value model: size curve + sector ridge on ln(market cap).
// Fresh implementation from analysis-r8/DESIGN-SPEC-r8.md. No growth or
// maturity multipliers: they cost -9.6% on random splits and -43% on
// walk-forward (screen8.py round 2), so they are dropped, not kept.
//
//   y = ln(mcap_usd)
//   X = [1, ln(tvl_usd) - mu, sector dummies]
//   ridge, lam = 10 on the sector dummies only; intercept and ln(TVL)
//   unpenalised. mu = mean ln(TVL) over the training comps.
//   launch value = max(1, exp(x . beta))
//
// The fit uses the DATED fit comps only (listed_at present). The sector
// vocabulary comes from ALL fit comps (117); a sector with no dated fit
// comp gets an all-zero column and a zero coefficient.
import type { Protocol } from "./types.ts";

export interface RidgeFit {
  beta: number[];
  mu: number;
  cats: string[];
  n: number;
}

export function isLiveComp(p: Protocol): boolean {
  if (isPreToken(p)) return false;
  if (p.category === "CEX") return false;
  const tvl = p.tvl_usd ?? 0;
  const mcap = p.mcap_usd ?? 0;
  return tvl > 0 && mcap > 0;
}

export function isPreToken(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isFitComp(p: Protocol): boolean {
  if (!isLiveComp(p)) return false;
  const r = (p.mcap_usd as number) / (p.tvl_usd as number);
  return r >= 0.001 && r <= 1000;
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

// Gaussian elimination with partial pivoting. Solves A x = b for a small
// dense system; deterministic, no dependencies.
export function solveLinear(Ain: number[][], bin: number[]): number[] {
  const n = bin.length;
  const A = Ain.map((row) => row.slice());
  const b = bin.slice();
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r]![col]!) > Math.abs(A[piv]![col]!)) piv = r;
    }
    if (piv !== col) {
      const t = A[col]!;
      A[col] = A[piv]!;
      A[piv] = t;
      const tb = b[col]!;
      b[col] = b[piv]!;
      b[piv] = tb;
    }
    const diag = A[col]![col]!;
    for (let r = col + 1; r < n; r++) {
      const f = A[r]![col]! / diag;
      if (f === 0) continue;
      for (let c = col; c < n; c++) A[r]![c]! -= f * A[col]![c]!;
      b[r]! -= f * b[col]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let c = r + 1; c < n; c++) s -= A[r]![c]! * x[c]!;
    x[r] = s / A[r]![r]!;
  }
  return x;
}

function designRow(p: Protocol, mu: number, cats: string[]): number[] {
  const row = new Array<number>(2 + cats.length).fill(0);
  row[0] = 1;
  row[1] = Math.log(p.tvl_usd as number) - mu;
  const ci = cats.indexOf(p.category);
  if (ci >= 0) row[2 + ci] = 1;
  return row;
}

export function fitRidge(train: Protocol[], cats: string[], lam: number): RidgeFit {
  const mu = mean(train.map((p) => Math.log(p.tvl_usd as number)));
  const k = 2 + cats.length;
  const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);
  for (const p of train) {
    const row = designRow(p, mu, cats);
    const y = Math.log(p.mcap_usd as number);
    for (let i = 0; i < k; i++) {
      xty[i]! += row[i]! * y;
      for (let j = 0; j < k; j++) xtx[i]![j]! += row[i]! * row[j]!;
    }
  }
  for (let i = 2; i < k; i++) xtx[i]![i]! += lam;
  const beta = solveLinear(xtx, xty);
  return { beta, mu, cats, n: train.length };
}

export function predictLaunch(fit: RidgeFit, p: Protocol): number {
  return Math.max(1, Math.exp(predictLog(fit, p)));
}

// The raw log-space prediction, without the max(1, .) floor. The
// leave-one-out residuals are computed from this, exactly as the analysis
// mirror does — the floor would corrupt a residual if a prediction ever
// fell below $1.
export function predictLog(fit: RidgeFit, p: Protocol): number {
  const row = designRow(p, fit.mu, fit.cats);
  let dot = 0;
  for (let i = 0; i < row.length; i++) dot += row[i]! * fit.beta[i]!;
  return dot;
}

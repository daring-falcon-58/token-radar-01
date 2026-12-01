// lib/ridge.ts — joint ridge regression on log10(mcap/TVL) (radar-7).
// The size slope and every sector effect are fitted TOGETHER in one ridge
// regression, replacing the sequential r4/r6 fit (OLS size curve first, then
// a per-category multiple). Ridge shrinkage partially pools the sector
// effects: n=1 sectors shrink hardest toward the intercept. Pure TS,
// deterministic, no dependencies.

export interface FitComp {
  slug: string;
  category: string;
  tvlUsd: number;
  mcapUsd: number;
}

export interface RidgeModel {
  intercept: number;
  logTvlCoef: number;
  ltvlMu: number;
  ltvlSd: number;
  cats: string[];
  coefs: number[]; // one per cat, same order as cats
  lam: number;
  n: number;
}

const log10 = (x: number): number => Math.log(x) / Math.LN10;

/** Solve A x = b by Gaussian elimination with partial pivoting. A is n x n. */
export function solveLinear(Ain: number[][], bin: number[]): number[] {
  const n = bin.length;
  const A: number[][] = Ain.map((row) => row.slice());
  const b: number[] = bin.slice();
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r]![col]!) > Math.abs(A[piv]![col]!)) piv = r;
    }
    if (piv !== col) {
      const tmp = A[col]!;
      A[col] = A[piv]!;
      A[piv] = tmp;
      const tb = b[col]!;
      b[col] = b[piv]!;
      b[piv] = tb;
    }
    const diag = A[col]![col]!;
    if (diag === 0) throw new Error('ridge: singular matrix');
    for (let r = col + 1; r < n; r++) {
      const f = A[r]![col]! / diag;
      if (f === 0) continue;
      for (let c = col; c < n; c++) A[r]![c]! -= f * A[col]![c]!;
      b[r]! -= f * b[col]!;
    }
  }
  const x: number[] = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let c = r + 1; c < n; c++) s -= A[r]![c]! * x[c]!;
    x[r] = s / A[r]![r]!;
  }
  return x;
}

/** Fit the ridge on the train comps. lam = 10 (validated). Intercept unpenalized. */
export function fitRidgeSector(train: FitComp[], lam = 10): RidgeModel {
  const cats = [...new Set(train.map((p) => p.category || 'Other'))].sort();
  const ltvl = train.map((p) => log10(p.tvlUsd));
  const mu = ltvl.reduce((a, b) => a + b, 0) / ltvl.length;
  const sd = Math.sqrt(ltvl.reduce((a, v) => a + (v - mu) * (v - mu), 0) / ltvl.length) || 1;
  const k = 2 + cats.length;
  const XtX: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const Xty: number[] = new Array<number>(k).fill(0);
  for (const p of train) {
    const x: number[] = new Array<number>(k).fill(0);
    x[0] = 1;
    x[1] = (log10(p.tvlUsd) - mu) / sd;
    const ci = cats.indexOf(p.category || 'Other');
    if (ci >= 0) x[2 + ci] = 1;
    const y = log10(p.mcapUsd / p.tvlUsd);
    for (let i = 0; i < k; i++) {
      Xty[i]! += x[i]! * y;
      for (let j = 0; j < k; j++) XtX[i]![j]! += x[i]! * x[j]!;
    }
  }
  for (let i = 1; i < k; i++) XtX[i]![i]! += lam; // intercept (index 0) unpenalized
  const beta = solveLinear(XtX, Xty);
  return {
    intercept: beta[0]!,
    logTvlCoef: beta[1]!,
    ltvlMu: mu,
    ltvlSd: sd,
    cats,
    coefs: beta.slice(2),
    lam,
    n: train.length,
  };
}

/** Predicted log10(mcap/TVL) for a protocol under the model. */
export function ridgeLogRatio(
  p: { category: string; tvlUsd: number },
  model: RidgeModel,
): number {
  const z = (log10(p.tvlUsd) - model.ltvlMu) / model.ltvlSd;
  let v = model.intercept + model.logTvlCoef * z;
  const ci = model.cats.indexOf(p.category || 'Other');
  if (ci >= 0) v += model.coefs[ci]!;
  return v;
}

/** Predicted mcap/TVL ratio (10^log-ratio). */
export function ridgeRatio(p: { category: string; tvlUsd: number }, model: RidgeModel): number {
  return Math.pow(10, ridgeLogRatio(p, model));
}

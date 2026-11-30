// lib/curve.ts — radar-6 curve fit + sector multiples.
//
// The radar-6 change, in one place: a category's mcap/TVL multiple is the
// WINSORIZED GEOMETRIC MEAN of its fit comps' ratios, shrunk toward the
// global winsorized geometric mean IN LOG SPACE (a weighted geometric mean).
// r4 took the shrunk median and shrank it arithmetically, which lets one
// extreme comp dictate a whole category: a single Prediction Market comp at
// ~400x mcap/TVL gave its category a 67x multiple; in log space that comp is
// one voice among the prior, not a dictator (0.85x). Winsorizing (clip log
// ratios at the 10th/90th percentiles) caps the 36x-ratio outliers that
// dominate the log-mean. Everything else in this file is the r4 curve.

export type LiveComp = {
  slug: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  listed_at: string | null;
};

export type Curve = {
  gamma: number;
  intercept: number;
  comps: number;
  excluded: number;
  globalMedian: number;
  globalWinsorGeomean: number;
  medianTvl: number;
};

export type Sector = {
  category: string;
  multiple: number;
  comps: number;
  median: number | null;
  refTvl: number;
};

export function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  const m = Math.floor(n / 2);
  return n % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Numpy-style linear-interpolation percentile of an ALREADY-SORTED array.
export function percentileSorted(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const rank = (p / 100) * (n - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (rank - lo) * (sorted[hi] - sorted[lo]);
}

// Clip log-ratios at the 10th/90th percentiles (numpy percentile, linear).
export function winsorizeLogs(logs: number[]): number[] {
  if (logs.length === 0) return [];
  const s = [...logs].sort((a, b) => a - b);
  const lo = percentileSorted(s, 10);
  const hi = percentileSorted(s, 90);
  return logs.map((x) => Math.min(hi, Math.max(lo, x)));
}

export function isFit(c: LiveComp): boolean {
  if (!(c.tvl_usd > 0) || !(c.mcap_usd > 0)) return false;
  const r = c.mcap_usd / c.tvl_usd;
  return Number.isFinite(r) && r >= 0.001 && r <= 1000;
}

export function fitCurve(comps: LiveComp[]): Curve {
  const cs = comps.filter(isFit);
  if (cs.length === 0) {
    return { gamma: 0, intercept: 0, comps: 0, excluded: comps.length,
             globalMedian: 0.25, globalWinsorGeomean: 0.25, medianTvl: 0 };
  }
  const xs = cs.map((c) => Math.log10(c.tvl_usd));
  const ys = cs.map((c) => Math.log10(c.mcap_usd / c.tvl_usd));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  const gamma = sxx > 0 ? sxy / sxx : 0;
  const ratios = cs.map((c) => c.mcap_usd / c.tvl_usd);
  const globalWinsorGeomean = 10 ** (winsorizeLogs(ys).reduce((a, b) => a + b, 0) / n);
  return {
    gamma: round4(gamma),
    intercept: round4(my - gamma * mx),
    comps: n,
    excluded: comps.length - n,
    globalMedian: round4(median(ratios)),
    globalWinsorGeomean: round4(globalWinsorGeomean),
    medianTvl: median(cs.map((c) => c.tvl_usd)),
  };
}

export function sectorCurves(live: LiveComp[], curve: Curve, prior = 5): Record<string, Sector> {
  const cs = live.filter(isFit);
  // Unrounded global log-center, exactly as the analysis mirror computes it:
  // mean of the winsorized log-ratios of ALL fit comps (not log10 of the
  // rounded globalWinsorGeomean display value).
  const allLogs = cs.map((c) => Math.log10(c.mcap_usd / c.tvl_usd));
  const globalLog = winsorizeLogs(allLogs).reduce((a, b) => a + b, 0) / Math.max(1, allLogs.length);
  const byCat = new Map<string, LiveComp[]>();
  for (const c of cs) {
    const cat = c.category ?? "Other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(c);
  }
  const out: Record<string, Sector> = {};
  const cats = new Set(live.map((p) => p.category ?? "Other"));
  for (const cat of cats) {
    const lst = byCat.get(cat) ?? [];
    if (lst.length > 0) {
      const logs = lst.map((c) => Math.log10(c.mcap_usd / c.tvl_usd));
      const mlog = winsorizeLogs(logs).reduce((a, b) => a + b, 0) / logs.length;
      const mult = 10 ** ((lst.length * mlog + prior * globalLog) / (lst.length + prior));
      out[cat] = {
        category: cat,
        multiple: round4(mult),
        comps: lst.length,
        median: round4(median(lst.map((c) => c.mcap_usd / c.tvl_usd))),
        refTvl: median(lst.map((c) => c.tvl_usd)),
      };
    } else {
      out[cat] = {
        category: cat,
        multiple: curve.globalMedian,
        comps: 0,
        median: null,
        refTvl: curve.medianTvl,
      };
    }
  }
  if (!("Other" in out)) {
    out["Other"] = { category: "Other", multiple: curve.globalMedian, comps: 0,
                     median: null, refTvl: curve.medianTvl };
  }
  return out;
}

export function curveMultiple(
  tvl: number,
  category: string | null,
  sectors: Record<string, Sector>,
  curve: Curve,
  mfloor = 0.05,
  mcap = 1.5,
  clampLo = 0.33,
  clampHi = 3.0,
): { multiple: number; sizeFactor: number } {
  // NOTE: multiple and sizeFactor are returned UNROUNDED, exactly as the
  // analysis mirror computes them (only the stored sector multiple is
  // rounded to 4dp, and only the final implied value is rounded to whole
  // dollars). Callers round for display.
  const sec = sectors[category ?? "Other"] ?? sectors["Other"];
  const ref = sec.refTvl > 0 ? sec.refTvl : curve.medianTvl;
  const raw = ref > 0 && tvl > 0 ? (tvl / ref) ** curve.gamma : 1;
  const sf = Math.min(clampHi, Math.max(clampLo, raw));
  const mult = Math.min(mcap, Math.max(mfloor, sec.multiple * sf));
  return { multiple: mult, sizeFactor: sf };
}

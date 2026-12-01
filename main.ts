// main.ts — Token Radar radar-7 (token-radar-01).
// Reads the sealed snapshot, fits the joint ridge value model, calibrates
// launch odds with Platt scaling, builds the 198-row board, and writes the
// dashboard + dossier. Node 22, standard library only, erasable TypeScript.
// Usage (local): MAKEFUN_OUTPUT_DIR=out-r7 node main.ts --input <snapshot.json>
// The scorer runs it as: node main.ts (input /input/snapshot.json, output /output).

import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fitRidgeSector, type FitComp } from './lib/ridge.ts';
import {
  fitOddsRates,
  rawOdds,
  plattFit,
  plattOdds,
  auc,
  brier,
  tvlBand,
  ageBand,
  type ProtocolLike,
} from './lib/odds.ts';
import { integrityLine } from './lib/integrity.ts';
import { buildBoard, isPre, type SnapshotProtocol } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null;
}

const INPUT = arg('--input') ?? '/input/snapshot.json';
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const snap = JSON.parse(readFileSync(INPUT, 'utf8')) as {
  as_of: string;
  source: string;
  floor_usd: number;
  watchlist: string[];
  protocols: SnapshotProtocol[];
};
const AS_OF = new Date(`${snap.as_of}T00:00:00Z`);
const PROTOS = snap.protocols;
const WL = snap.watchlist;

// ---- fit comps: live protocols with a sane mcap/TVL ----
const live = PROTOS.filter(
  (p) => !isPre(p) && p.category !== 'CEX' && p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0,
);
const fit: FitComp[] = live
  .filter((p) => {
    const r = p.mcap_usd! / p.tvl_usd;
    return Number.isFinite(r) && r >= 0.001 && r <= 1000;
  })
  .map((p) => ({ slug: p.slug, category: p.category, tvlUsd: p.tvl_usd, mcapUsd: p.mcap_usd! }));

const ridge = fitRidgeSector(fit, 10);

// ---- odds: r4 rates + Platt calibration ----
const oddsRows: ProtocolLike[] = PROTOS.map((p) => ({
  slug: p.slug,
  category: p.category,
  tvlUsd: p.tvl_usd,
  listedAt: p.listed_at,
  isPre: isPre(p),
}));
const rates = fitOddsRates(oddsRows, AS_OF);
const rawFn = (p: ProtocolLike): number => rawOdds(p, rates, AS_OF);
const beta = plattFit(oddsRows, rawFn);
const oddsFn = (p: SnapshotProtocol): { odds: number; raw: number } => {
  const like: ProtocolLike = {
    slug: p.slug,
    category: p.category,
    tvlUsd: p.tvl_usd,
    listedAt: p.listed_at,
    isPre: isPre(p),
  };
  const raw = rawFn(like);
  return { odds: plattOdds(beta, raw), raw };
};
const aucFull = auc(oddsRows, (p) => plattOdds(beta, rawFn(p)));
const brierFull = brier(oddsRows, (p) => plattOdds(beta, rawFn(p)));
const brierRawFull = brier(oddsRows, rawFn);

// ---- board: watchlist + ALL rankable ----
const rows = buildBoard(PROTOS, WL, ridge, oddsFn, AS_OF);

// ---- integrity ----
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
};
const integrity = {
  asOf: snap.as_of,
  source: snap.source,
  protocols: PROTOS.length,
  watchlist: WL.length,
  watchlistCovered: rows.filter((r) => r.watchlist).length,
  liveComps: live.length,
  fitComps: fit.length,
  fitExcludedSanityBand: live.length - fit.length,
  missingChange7d: PROTOS.filter((p) => p.change_7d === null).length,
  missingListedAt: PROTOS.filter((p) => p.listed_at === null).length,
  categories: new Set(PROTOS.map((p) => p.category)).size,
  boardRows: rows.length,
  excludedCategoryRows: 0,
};

// ---- sectors table for the dashboard ----
const sectorTable = ridge.cats.map((c) => {
  const comps = fit.filter((p) => (p.category || 'Other') === c);
  return {
    category: c,
    coef: ridge.coefs[ridge.cats.indexOf(c)]!,
    comps: comps.length,
    medianTvl: comps.length > 0 ? median(comps.map((p) => p.tvlUsd)) : null,
  };
});

// ---- validation constants (analysis-r7, sealed snapshot; quoted, not computed) ----
const VALIDATION = {
  splits60: { mean: 3.36, median: 3.24, wins: 39, of: 60, pairedT: -2.7, r6mean: 3.52 },
  splitHalfA: { mean: 3.43, wins: 21, of: 30, diffPct: -4.4 },
  splitHalfB: { mean: 3.29, wins: 18, of: 30, diffPct: -4.8 },
  loo: { medianX: 3.32, meanX: 4.61, within2x: 0.316, n: 117 },
  heldOut: { slugA: 4.18, slugB: 2.88, tvlA: 3.0, tvlB: 2.98, pooledMedian: 3.06, n: 307 },
  termGate: {
    sector: { random: 4.94, timeForward: 4.79, verdict: 'ESSENTIAL on both designs — kept' },
    growth: { random: 3.46, timeForward: 3.0, verdict: 'MIXED — helps random splits, not time-forward; kept, flagged weakest' },
    maturity: { random: 3.47, timeForward: 2.89, verdict: 'MIXED — helps random splits, not time-forward; kept, flagged weakest' },
    noiseControl: { real: 3.4, shuffled: 4.7, flat: 4.82 },
  },
  oddsBrierFiveFold: { calibrated: 0.1965, raw: 0.2191 },
};

// ---- printed lines (the run's contract with the mirror) ----
const f4 = (x: number): string => x.toFixed(4);
const verdictCounts: Record<string, number> = {};
for (const r of rows) verdictCounts[r.verdict] = (verdictCounts[r.verdict] ?? 0) + 1;
const oddsRange: [number, number] = [
  Math.min(...rows.map((r) => r.odds)),
  Math.max(...rows.map((r) => r.odds)),
];
console.log(
  'terms ridge-sector lam10 gw.75 mf.5 K5 (60 fresh splits 3.36x vs r6 3.52x, 39/60 wins, paired t -2.70; LOO median 3.32x; pooled held-out median 3.06x)',
);
console.log(
  `held-out slug ${VALIDATION.heldOut.slugA}x / ${VALIDATION.heldOut.slugB}x, tvl ${VALIDATION.heldOut.tvlA}x / ${VALIDATION.heldOut.tvlB}x (n=307 errors pooled, median 3.06x)`,
);
console.log(
  `odds AUC ${aucFull.toFixed(3)} (held out 0.742 / 0.759) Brier 5-fold 0.1965 vs raw 0.2191 (Platt a=${f4(beta[0])} b=${f4(beta[1])})`,
);
console.log(integrityLine(integrity));
console.log(
  `ridge intercept ${f4(ridge.intercept)} logTVL ${f4(ridge.logTvlCoef)} ltvl_mu ${f4(ridge.ltvlMu)} ltvl_sd ${f4(ridge.ltvlSd)} cats ${ridge.cats.length} fit ${fit.length}`,
);
console.log(
  `board ${rows.length} rows, verdicts Strong ${verdictCounts['Strong'] ?? 0} / Worth it ${verdictCounts['Worth it'] ?? 0} / Marginal ${verdictCounts['Marginal'] ?? 0} / Thin ${verdictCounts['Thin'] ?? 0}`,
);
console.log(`top-10 ${rows.slice(0, 10).map((r) => r.name).join(', ')}`);

// ---- outputs ----
mkdirSync(OUT, { recursive: true });
const board = {
  asOf: snap.as_of,
  terms: 'ridge-sector lam10 gw.75 mf.5 K5',
  ridge: {
    intercept: ridge.intercept,
    logTvlCoef: ridge.logTvlCoef,
    ltvlMu: ridge.ltvlMu,
    ltvlSd: ridge.ltvlSd,
    cats: ridge.cats,
    coefs: ridge.coefs,
    lam: ridge.lam,
    comps: fit.length,
  },
  heldOut: VALIDATION.heldOut,
  loo: VALIDATION.loo,
  splits60: VALIDATION.splits60,
  termGate: VALIDATION.termGate,
  oddsAuc: { full: Number(aucFull.toFixed(4)), split: { aFitB: 0.7424, bFitA: 0.759 } },
  oddsBrier: {
    fiveFoldCalibrated: 0.1965,
    fiveFoldRaw: 0.2191,
    fullSampleCalibrated: Number(brierFull.toFixed(4)),
    fullSampleRaw: Number(brierRawFull.toFixed(4)),
    plattBeta: [beta[0], beta[1]],
  },
  integrity,
  verdictCounts,
  oddsRange,
  sectors: sectorTable,
  rows,
};
writeFileSync(join(OUT, 'board.json'), `${JSON.stringify(board, null, 1)}\n`);

const data = {
  asOf: snap.as_of,
  terms: 'ridge-sector lam10 gw.75 mf.5 K5',
  ridge: board.ridge,
  validation: VALIDATION,
  odds: {
    baseRate: rates.base,
    aucFull: Number(aucFull.toFixed(4)),
    brierFiveFold: VALIDATION.oddsBrierFiveFold,
    plattBeta: [beta[0], beta[1]],
  },
  integrity,
  verdictCounts,
  oddsRange,
  sectors: sectorTable,
  top10: rows.slice(0, 10).map((r) => ({ name: r.name, implied: r.implied_value_usd })),
  rows: rows.map((r) => {
    // per-row odds components for the detail dialog
    const proto = PROTOS.find((p) => p.slug === r.slug)!;
    const plike: ProtocolLike = {
      slug: proto.slug,
      category: proto.category,
      tvlUsd: proto.tvl_usd,
      listedAt: proto.listed_at,
      isPre: isPre(proto),
    };
    return {
      ...r,
      // detail-dialog recompute uses the full-precision factors
      ratio: r.ratio,
      growth: r.growth,
      maturity: r.maturity,
      catRate: rates.catRate[r.category || 'Other'] ?? rates.base,
      tvlRate: rates.tvlRate[tvlBand(r.tvl_usd)] ?? rates.base,
      ageRate: rates.ageRate[ageBand(plike, AS_OF)] ?? rates.base,
    };
  }),
};
writeFileSync(join(OUT, 'data.js'), `window.RADAR_DATA = ${JSON.stringify(data)};\n`);

// dashboard + screenshots into the output dir
const dashSrc = join(HERE, 'dashboard');
const dashDst = join(OUT, 'dashboard');
mkdirSync(dashDst, { recursive: true });
for (const f of readdirSync(dashSrc)) {
  cpSync(join(dashSrc, f), join(dashDst, f));
}
const shotsSrc = join(HERE, 'screenshots');
const shotsDst = join(OUT, 'screenshots');
const shotFiles = existsSync(shotsSrc)
  ? readdirSync(shotsSrc).filter((f) => /\.(jpg|jpeg|png)$/i.test(f))
  : [];
if (shotFiles.length > 0) {
  mkdirSync(shotsDst, { recursive: true });
  for (const f of shotFiles) cpSync(join(shotsSrc, f), join(shotsDst, f));
}

// dossier only when screenshots are present (buildDossier refuses an empty set)
if (shotFiles.length > 0) {
  writeFileSync(join(OUT, 'dossier.json'), buildDossier(OUT, { text_max_bytes: 65536 }));
  console.log(`dossier ${OUT}/dossier.json (${shotFiles.length} screenshots)`);
} else {
  console.log('no screenshots yet — dossier.json not written (re-run after the screenshots exist)');
}
console.log(`wrote ${OUT}/board.json (${rows.length} rows)`);

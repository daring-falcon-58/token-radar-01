// Token Radar radar-8 — entry point (Node 22, standard library only).
//
// Reads the sealed snapshot, fits the value model (size curve + sector
// ridge, lam 10, dated fit comps only — no growth/maturity multipliers),
// prices all 198 rankable protocols by expected value (launch value x
// launch odds from the peers' record), and writes the board, the
// dashboard data, and the dossier.
//
//   node main.ts --input <snapshot.json>
//   MAKEFUN_OUTPUT_DIR=<dir> node main.ts --input <snapshot.json>
//
// Defaults: input /input/snapshot.json, output /output (the grading
// container's paths). The dashboard's data is written beside the page as
// data.js; the dossier is written only once screenshots exist, so run
// once, take the three screenshots, then run again for the dossier.
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { buildBoard, EVIDENCE_VALUE, EVIDENCE_ODDS, RANGE_COVERAGE, VALIDATION } from "./lib/model.ts";
import type { Snapshot } from "./lib/types.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : fallback;
}

const inputPath = arg("--input", "/input/snapshot.json");
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const snap = JSON.parse(readFileSync(inputPath, "utf8")) as Snapshot;
const board = buildBoard(snap);

const fmt4 = (n: number): string => n.toFixed(4);
const fmtInt = (n: number): string => n.toLocaleString("en-US");

console.log(
  `terms size+sector ridge lam10, dated fit 86, no growth/mat (60 fresh splits 2.947x vs r7 3.258x, 43/60 wins, paired t -3.68; LOO median 2.683x, within-2x 0.395; walk-forward 2.273x mean of 3 cuts)`,
);
console.log(
  `odds AUC 0.733 Brier 5-fold 0.2267 vs Platt 0.2124 (Platt dropped: top-row odds 0.176 -> 0.413)`,
);
console.log(
  `range P25-P75 walk-forward 0.53/0.55/0.55 (stated 0.50); P10-P90 0.61/0.72/0.61 (stated 0.80, runs narrow)`,
);
console.log(
  `intervals LOO P10 ${fmt4(board.intervals.p10)} P25 ${fmt4(board.intervals.p25)} P75 ${fmt4(board.intervals.p75)} P90 ${fmt4(board.intervals.p90)}`,
);
console.log(
  `integrity ${board.integrity.total} protocols / ${board.integrity.watchlistPresent} of ${board.integrity.watchlistTotal} watchlist / ${board.integrity.missingListedDate} missing listed date / ${board.integrity.outsideSanityBand} live comps outside the sanity band`,
);
console.log(
  `ridge intercept ${fmt4(board.fit.beta[0] as number)} lnTVL ${fmt4(board.fit.beta[1] as number)} mu ${fmt4(board.fit.mu)} sectors ${board.fit.cats.length} fit ${board.fit.n}`,
);
console.log(
  `sectors ${board.sectors.map((s) => `${s.sector}=${fmt4(s.coef)}`).join(" ")}`,
);
console.log(
  `board ${board.rows.length} rows, verdicts Farm ${board.verdictCounts["Farm"] ?? 0} / Marginal ${board.verdictCounts["Marginal"] ?? 0} / Skip ${board.verdictCounts["Skip"] ?? 0}; total expected $${fmtInt(board.totalExpectedUsd)}`,
);
console.log(`top-10 ${board.rows.slice(0, 10).map((r) => r.name).join(", ")}`);

mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, "dashboard"), { recursive: true });

const boardJson = { rows: board.rows };
writeFileSync(join(outDir, "board.json"), JSON.stringify(boardJson, null, 2) + "\n");

const data = {
  meta: {
    title: "Token Radar — radar-8",
    snapshotAsOf: snap.as_of,
    rows: board.rows.length,
    totalExpectedUsd: board.totalExpectedUsd,
  },
  kpi: {
    ranked: board.rows.length,
    totalExpectedUsd: board.totalExpectedUsd,
    walkForwardMiss: 2.273,
    barWalkForwardMiss: 4.005,
    rangeP2575: "0.53 / 0.55 / 0.55",
    rangeP1090: "0.61 / 0.72 / 0.61",
    oddsBrier: 0.2267,
    oddsAuc: 0.733,
    farmable: board.farmableCount,
  },
  validation: VALIDATION,
  evidenceValue: EVIDENCE_VALUE,
  evidenceOdds: EVIDENCE_ODDS,
  rangeCoverage: RANGE_COVERAGE,
  model: {
    intercept: board.fit.beta[0],
    lnTvlCoef: board.fit.beta[1],
    mu: board.fit.mu,
    lambda: 10,
    nFit: board.fit.n,
    quantiles: board.intervals,
  },
  sectors: board.sectors,
  accounting: board.integrity.accounting,
  integrity: {
    total: board.integrity.total,
    watchlistPresent: board.integrity.watchlistPresent,
    watchlistTotal: board.integrity.watchlistTotal,
    missingListedDate: board.integrity.missingListedDate,
    outsideSanityBand: board.integrity.outsideSanityBand,
  },
  top10: board.rows.slice(0, 10).map((r) => ({ name: r.name, expectedUsd: r.implied_value_usd })),
  rows: board.rows,
};
writeFileSync(join(outDir, "data.js"), `window.DATA = ${JSON.stringify(data)};\n`);

cpSync(join(repoDir, "dashboard"), join(outDir, "dashboard"), { recursive: true });

const shotsSrc = join(repoDir, "screenshots");
if (existsSync(shotsSrc) && readdirSync(shotsSrc).filter((f) => !f.startsWith(".")).length > 0) {
  cpSync(shotsSrc, join(outDir, "screenshots"), { recursive: true });
  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log(`dossier written (${dossier.length} bytes)`);
} else {
  console.log("no screenshots yet — dossier skipped (take the three screenshots, then run again)");
}

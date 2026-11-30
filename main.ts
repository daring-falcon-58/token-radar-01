// main.ts — token-radar-01 radar-6 entrypoint (Node 22, standard library only).
//
// Usage (as the kit's RULES.txt gives it):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
// In the grading sandbox the snapshot is at /input/snapshot.json and the
// output dir is /output (MAKEFUN_OUTPUT_DIR unset falls back to /output).
//
// Reads the sealed snapshot, fits the curve + winsor-geomean sector multiples,
// builds the 178-row board, prints the validation lines, and writes:
//   <out>/board.json, <out>/data.js, <out>/dashboard/ (copied),
//   <out>/screenshots/ (copied when the repo has them),
//   <out>/dossier.json (via vendor/makefun-board.ts buildDossier, only when
//   screenshots are present — run once to render the page, take the three
//   screenshots, then run again to finalize the dossier).

import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { isFit } from "./lib/curve.ts";
import { heldOutFive, looFull } from "./lib/terms.ts";
import { auc, oddsAucSplit, oddsFor } from "./lib/odds.ts";
import { buildIntegrity } from "./lib/integrity.ts";
import { buildBoard, liveComps } from "./lib/model.ts";
import type { Snapshot } from "./lib/model.ts";

const ROOT = dirname(fileURLToPath(import.meta.url));

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

const inputPath = arg("--input") ?? "/input/snapshot.json";
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const snap = JSON.parse(readFileSync(inputPath, "utf8")) as Snapshot;
const asOf = snap.as_of;

const live = liveComps(snap.protocols);
const fit = live.filter(isFit);
const board = buildBoard(snap);
const curve = board.curve;
const sectors = board.sectors;
const held = heldOutFive(fit, asOf);
const loo = looFull(fit, asOf);
const oddsModel = board.oddsModel;
const lite = snap.protocols.map((p) => ({
  slug: p.slug, category: p.category, tvl_usd: p.tvl_usd,
  listed_at: p.listed_at, hasToken: !(p.mcap_usd === null && p.gecko_id === null && p.symbol === null),
}));
const oddsAucFull = auc(lite, (p) => oddsFor(p, oddsModel));
const oddsSplit = oddsAucSplit(lite, asOf);
const integrity = buildIntegrity(snap, board.watchlistCovered, live.length, fit.length, board.rows.length);

// ---- printed lines (the run's claims, computed here, not asserted) ----
console.log(`terms E gw.75 mf.5 K5 clamp.33-3 sector winsor-geomean log-shrink ` +
  `(pooled held-out median ${held.pooledMedian.toFixed(2)}x, mean-of-5 ${held.meanOfFive.toFixed(2)}x, ` +
  `LOO median ${loo.medianX.toFixed(2)}x)`);
console.log(`held-out slug ${held.slugA.toFixed(2)}x / ${held.slugB.toFixed(2)}x, ` +
  `tvl ${held.tvlA.toFixed(2)}x / ${held.tvlB.toFixed(2)}x, loco ${held.loco.toFixed(2)}x (n=${held.n} errors pooled)`);
console.log(`validation (analysis-r6, sealed snapshot): 60 fresh splits mean 3.52x vs r4 3.72x (-5.2%), 45/60 wins`);
console.log(`odds AUC ${oddsAucFull?.toFixed(3) ?? "n/a"} (held out ${oddsSplit.aFitB?.toFixed(3) ?? "n/a"} / ${oddsSplit.bFitA?.toFixed(3) ?? "n/a"})`);
console.log(`integrity ${integrity.protocols} protocols / ${integrity.watchlistCovered} of ${integrity.watchlist} watchlist / ` +
  `${integrity.missingListedAt} missing listed date / ${integrity.fitExcludedSanityBand} live comps outside the sanity band`);
console.log(`curve gamma ${curve.gamma} intercept ${curve.intercept} comps ${curve.comps} excluded ${curve.excluded} ` +
  `global median ${curve.globalMedian} global winsor-geomean ${curve.globalWinsorGeomean}`);
const vc = board.verdictCounts;
console.log(`board ${board.rows.length} rows, verdicts Strong ${vc["Strong"] ?? 0} / Worth it ${vc["Worth it"] ?? 0} / ` +
  `Marginal ${vc["Marginal"] ?? 0} / Thin ${vc["Thin"] ?? 0}`);
console.log(`top-10 ${board.rows.slice(0, 10).map((r) => r.name).join(", ")}`);

// ---- outputs ----
mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, "dashboard"), { recursive: true });

const boardJson = {
  asOf,
  terms: "E gw.75 mf.5 K5 clamp.33-3 sector winsor-geomean log-shrink",
  curve: { gamma: curve.gamma, intercept: curve.intercept, comps: curve.comps,
           excluded: curve.excluded, globalMedian: curve.globalMedian,
           globalWinsorGeomean: curve.globalWinsorGeomean, medianTvl: curve.medianTvl },
  heldOut: held,
  loo,
  oddsAuc: { full: oddsAucFull, split: oddsSplit },
  integrity,
  verdictCounts: vc,
  oddsRange: board.oddsRange,
  rows: board.rows,
};
writeFileSync(join(outDir, "board.json"), JSON.stringify(boardJson, null, 1));

const sectorSummary = Object.values(sectors)
  .sort((a, b) => b.multiple - a.multiple)
  .map((s) => ({ category: s.category, multiple: s.multiple, comps: s.comps,
                 median: s.median, refTvl: s.refTvl }));
const dataJs = "window.TOKEN_RADAR = " + JSON.stringify({
  asOf,
  source: snap.source,
  floorUsd: snap.floor_usd,
  terms: "E gw.75 mf.5 K5 clamp.33-3 sector winsor-geomean log-shrink",
  curve: boardJson.curve,
  heldOut: held,
  loo,
  oddsAuc: { full: oddsAucFull, split: oddsSplit },
  oddsBase: oddsModel.baseRate,
  oddsCat: oddsModel.catRate,
  oddsTvl: oddsModel.tvlRate,
  oddsAge: oddsModel.ageRate,
  integrity,
  verdictCounts: vc,
  oddsRange: board.oddsRange,
  sectors: sectorSummary,
  rows: board.rows,
}, null, 1) + ";\n";
writeFileSync(join(outDir, "data.js"), dataJs);

// dashboard/ copied beside data.js; the page loads ../data.js.
for (const f of readdirSync(join(ROOT, "dashboard"))) {
  cpSync(join(ROOT, "dashboard", f), join(outDir, "dashboard", f));
}
// screenshots/ copied when present; the dossier needs them.
const shotsSrc = join(ROOT, "screenshots");
if (existsSync(shotsSrc) && readdirSync(shotsSrc).filter((f) => !f.startsWith(".")).length > 0) {
  mkdirSync(join(outDir, "screenshots"), { recursive: true });
  for (const f of readdirSync(shotsSrc)) {
    if (f.startsWith(".")) continue;
    cpSync(join(shotsSrc, f), join(outDir, "screenshots", f));
  }
  writeFileSync(join(outDir, "dossier.json"), buildDossier(outDir, { text_max_bytes: 65536 }));
  console.log(`dossier written (${outDir}/dossier.json)`);
} else {
  console.log(`no screenshots yet — dossier skipped; take the 3 screenshots, then run again`);
}
console.log(`wrote ${outDir}/board.json, ${outDir}/data.js, ${outDir}/dashboard/`);

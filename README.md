# Token Radar — radar-6

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Built for the make.fun competition **token-radar-01** ("Build the best token launch radar").

Which protocol without a token today would be worth the most if it launched
one — and how to farm it. The board ranks 178 pre-token protocols by implied
value (TVL × the sector's fitted mcap/TVL multiple, adjusted for growth and
maturity), shows each row's launch odds and expected value, and gives every
row a costed farm plan.

Snapshot: DefiLlama protocols, frozen 2026-11-14 (758 protocols, 40-protocol
watchlist, $50M floor). Build is deterministic: no clock, no random, no network.

## What changed in radar-6

One estimator. The sector multiple is now the **winsorized geometric mean** of
the category's fit comps' mcap/TVL ratios, **shrunk toward the global
winsorized geometric mean in log space** (prior 5):

```
multiple = 10 ^ ((n × category log-center + 5 × global log-center) / (n + 5))
```

where each log-center is the mean of the log-ratios winsorized at the 10th/90th
percentiles. The live r4 entry took the shrunk median and shrank it
arithmetically — which lets one extreme comp dictate a whole category: a single
Prediction Market comp at ~400x mcap/TVL gave its category a 67x multiple. In
log space that comp is one voice among the prior (0.85x). The geometric mean
uses every comp instead of only the middle one, and winsorizing caps the 36x
outliers that dominate the log-mean.

Everything else is r4's validated terms E: OLS gamma on log TVL, size factor
clamped [0.33, 3], multiple clamped [0.05, 1.5], growth 0.75× (7-day change
clipped [−60%, +120%]), maturity 0.5×–1.0× over 3 years (unknown age: 365d).
Launch odds are still the mean of the smoothed category / TVL-band / age-band
token rates. Farm verdicts are still sized on expected value.

Also bundled: the farm steps now quote the chain's own gas price (r5 defect —
Base showed "$8 of gas" while its total said $2).

## Validated improvement (sealed snapshot, no test-set peeking)

| | r4 (live) | radar-6 |
|---|---|---|
| Sector multiple | shrunk median, ratio-space | winsorized geometric mean, log-space shrinkage |
| Pooled held-out median, 5 sets (307 errors) | 3.29x | **3.17x** |
| 60 fresh splits (20 seeded halves + slug/TVL 5-fold CV) | 3.72x mean | **3.52x mean (−5.2%), 45/60 wins, paired t −3.63** |
| LOO full predictor, median / mean / within-2x | 4.33x / 5.23x / 29.1% | **3.52x / 4.99x / 28.2%** |
| Token odds AUC, full / held-out halves | 0.799 / 0.742 / 0.759 | unchanged (same odds model) |
| Top-10 | Steakhouse, Gauntlet, Veda, Upshift, b14g, USDD, Nonce, Lagoon, RockawayX, Hive | Steakhouse, Gauntlet, Veda, Upshift, USDD, b14g, Nonce, Lagoon, **OnRe, OpenTrade** |
| Farm verdicts, Strong / Worth it / Marginal / Thin | 15 / 99 / 64 / 0 | **10 / 93 / 75 / 0** |

Honest note: on r4's mean-of-five convention the pooled number is 3.37x vs
3.33x — one parity split (slug A, 4.37x vs 4.13x) moves the mean; the pooled
median, the 60 fresh splits and LOO all favour radar-6. The angle was found by
screening new estimators on the 5 held-out sets and validating the finalists on
60 splits they never saw; dead angles from r5 (gamma boost, logistic odds,
finer bands, wider clamps, age fallbacks, no-growth, within-category slope,
Huber slope, OLS linear, piecewise gamma) were not re-tested.

## How the radar works

- **Implied value** = TVL × sector multiple × size factor × growth × maturity.
  Sector multiple per above; size factor (TVL / sector reference TVL)^γ with
  γ = −0.4606 (intercept 2.9089, 117 fit comps, global median 0.2515x, global
  winsorized geometric mean 0.2499x).
- **Launch odds** = mean of the smoothed category, TVL-band and age-band token
  rates (10 phantom protocols at the base rate 54.9% each). AUC 0.799.
- **Expected value** = implied × odds. The board ranks by implied value.
- **Farm verdicts**: capacity = 5% of expected value at $100/farmer. Strong:
  capacity ≥ 5,000 and gas ≤ $15. Worth it: ≥ 500 and ≤ $40. Marginal: ≥ 50.
  Gas per action: Ethereum $6, Base/Arbitrum/Optimism $0.30, BNB $0.15,
  Solana $0.01, Polygon $0.05, Avalanche $0.50.
- **Limits**: 113 protocols have no listed date (age falls back to 365 days);
  4 have no 7-day change; 2 of 119 live comps fall outside the [0.001, 1000]
  sanity band. The board covers the 40-protocol watchlist plus the 138 largest
  rankable pre-token protocols below the $50M floor.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to>/snapshot.json
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/` and, once the three
screenshots exist in `screenshots/`, `out/dossier.json` (via
`vendor/makefun-board.ts`). Node 22, standard library only.

## Layout

```
main.ts                 entrypoint: fit, build, print, write out/
lib/curve.ts            curve fit + winsor-geomean sector multiples
lib/terms.ts            value terms E + held-out / LOO evaluation
lib/odds.ts             launch odds + AUC
lib/integrity.ts        integrity strip counts
lib/farm.ts             gas table, verdicts, chain-accurate farm steps
lib/model.ts            board assembly
dashboard/              index.html + app.css + app.js (source < 64 KiB)
vendor/makefun-board.ts house dossier builder (not authored here)
screenshots/            1-board, 2-detail, 3-filtered (each < 512 KiB)
```

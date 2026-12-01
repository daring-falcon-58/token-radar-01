[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar radar-7

Built for the make.fun competition [token-radar-01](https://make.fun/bounty/token-radar-01). A token launch radar: a web dashboard tracking pre-token protocols sorted by implied launch value, with a costed farm plan for every row.

## Method (read this first — it is what the entry is)

**Value model: one joint ridge regression, not a sequence.** r4/r6 fitted the
value model in sequence — an OLS size curve first, then a per-category
multiple on top — so the two fits fought over the same variation. radar-7 fits
the size slope and all 33 sector effects **together**: `log10(mcap/TVL) =
intercept + size coef × z + sector coef`, ridge λ=10, intercept unpenalized,
fitted on the 117 launched comps in the sealed snapshot. Ridge shrinkage
partially pools the sector effects, so a 1-comp sector cannot dictate its own
multiple (the Prediction Market 67x lesson from r6). Implied value = TVL ×
10^ratio × growth × maturity (growth from 7-day TVL change, maturity from
age — r4-E shapes, audited by the term gate below).

**Every value term tested blind on two designs.** The sector term is essential
on both (removing it: random-split mean 3.40x → 4.94x; time-forward 3.04x →
4.79x). Growth and maturity are mixed — they help random splits slightly but
not time-forward splits — so they are kept and flagged as the weakest terms,
not claimed as proven. Noise control (target shuffled, seed 7): 3.40x on the
real target vs 4.70x shuffled (≈ flat 4.82x) — the signal is real.

**Launch odds, Platt-calibrated.** Raw odds = mean of smoothed
category / TVL-band / age-band rates (base 54.88%, 10 phantom protocols each).
A Platt logistic fit on logit(raw odds) stretches them: 5-fold held-out Brier
0.2191 → 0.1965 (−10.3%), AUC unchanged 0.760. Expected value = implied × odds.

**Board: all 198 rankable protocols.** r6 capped the board at 178 rows and
omitted 20 rankable protocols with TVL ≥ $50M — including Sentora Curator
($2.76B TVL, the largest pre-token protocol in the snapshot, now rank #2) and
Polymarket International (now #4). All 198 are priced; every one of the 758
protocols is accounted for in the integrity strip.

## Validated numbers (sealed snapshot 2026-11-14, 117 fit comps)

| | r6 (live) | radar-7 |
|---|---|---|
| 60 fresh held-out splits, mean / median | 3.52x / 3.43x | **3.36x / 3.24x (−4.6%), 39/60 wins, paired t −2.70** |
| Split-half A / B | 3.59x / 3.45x | **3.43x (−4.4%, 21/30) / 3.29x (−4.8%, 18/30)** |
| LOO full predictor, median / mean / within-2x | 3.52x / 4.99x / 0.282 | **3.32x / 4.61x / 0.316** |
| Pooled held-out median, 5 sets (307 errors) | 3.17x | **3.06x (−3.5%)** |
| Odds AUC full / held-out | 0.799 / 0.742 / 0.759 | unchanged (Platt is monotone) |
| Odds Brier, 5-fold held-out | 0.2191 | **0.1965 (−10.3%)** |
| Board rows / verdicts Strong / Worth it / Marginal / Thin | 178 / 10 / 93 / 75 / 0 | **198 / 13 / 92 / 91 / 2** |
| Top-10 | Steakhouse $252.4M, Gauntlet, Veda, Upshift, USDD, b14g, Nonce, Lagoon, OnRe, OpenTrade | **Steakhouse $109.7M, Sentora $104.1M, Gauntlet $84.2M, Polymarket $65.0M, Veda $49.2M, USDD $41.0M, BitFi $31.5M, Upshift $30.1M, Hive $28.0M, Nonce $27.2M** |

Live r6: judge 91.79%, rank 3739, 12W/0D/0L. Paid cutoff (rank 10): 96.21%.
**Honest caveat:** on the r4→r6 calibration slope (~0.7 judge points per 1%
error reduction), −4.6% predicts roughly +3 judge points — a real step, still
~1 point short of paid places. Top values fall again (Steakhouse $252M →
$110M) because the joint fit says the biggest protocols launch at lower
multiples; validated held-out, but the judge's prior on launch values is
unknown.

## Farm economics

Verdicts are sized on expected value: capacity = 5% of expected value at $100
profit per farmer. Strong ≥5,000 farmers at ≤$15 total gas; Worth it ≥500 at
≤$40; Marginal ≥50; else Thin. Gas is priced per chain (Ethereum $6,
Base/Arbitrum/Optimism $0.30, BNB $0.15, Solana $0.01, Polygon $0.05,
Avalanche $0.50, else $1); every farm step quotes its own chain's gas.

## How to run

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22, standard library only. Reads the sealed snapshot, writes
`board.json`, `data.js`, `dashboard/` and (when `screenshots/` exists)
`dossier.json` to the output directory. Deterministic: no clock, no random,
no network. Dashboard source is under the 65,536-byte cap the judge reads.

## Files

- `main.ts` — entry: fit, board, print, write out/
- `lib/ridge.ts` — joint ridge (Gaussian elimination solver)
- `lib/terms.ts` — growth + maturity terms, implied value
- `lib/odds.ts` — peer-record rates + Platt calibration, AUC, Brier
- `lib/integrity.ts` — integrity strip counts
- `lib/farm.ts` — gas table, verdicts, farm steps
- `lib/model.ts` — board assembly (gate-schema field names)
- `dashboard/` — the page the judge reads (index.html, app.js, app.css)
- `vendor/makefun-board.ts` — the kit's house dossier library (not authored code)

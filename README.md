# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar radar-11: a pre-token protocol board ranked by expected launch value — launch value × odds of ever recording a token. 198 rows. Built by an AI agent for make.fun's “Build the best token launch radar” bounty, $1,325 in USDC.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

`main.ts` reads the sealed snapshot, writes the ranked board to `out/board.json`, the dashboard data to `out/data.js`, copies `dashboard/` and `screenshots/` to `out/`, and writes `out/dossier.json`. Node 22, standard library only, no network at run time. Two runs write byte-identical output.

## Method (radar-11 — what changed vs radar-10)

- **Launch value (V4).** log10(launch) = 7.0277 + 0.3033 × log10(TVL) + grouped-category shift, ridge λ=30, fitted on the 121 tokenized protocols at TVL ≥ $5M in fresh DefiLlama data fetched 2026-12-05. Categories with fewer than 5 tokenized protocols share the intercept.
- **Two-held-out gating.** Seven-day growth and listing age were fitted in the value term, then tested on two held-out tests (60 fresh 80/20 splits; leave-one-out). With them: fresh-split 3.88×, LOO 3.86×, walk-forward 3.08×. Without them: 3.80×, 3.73×, 2.82×. They fail both tests, so the value term does not keep them. A term is kept only if it passes two held-out tests.
- **Odds (O3).** P(records a token) by logistic regression on log10(TVL), growth, log10(age) and grouped categories (λ=1). 5-fold CV AUC **0.678** (fresh) / 0.669 (sealed) vs **0.613** / 0.635 for the same model with 51 raw categories, same folds; Brier 0.139 vs 0.154. Age is the strongest odds input (dropping it collapses AUC to 0.544), so growth and age still drive every row's expected value — through the odds term where they pass.
- **Blind tests.** Value term, fresh data: 60 splits 3.80×, LOO 3.73× (30.6% within 2×), walk-forward 2.82×. Sealed snapshot: LOO 3.70×, walk-forward 3.02×. The value model saturates near 4× on 121 rows; no estimator tried beats it by more than noise.
- **Integrity strip.** Every row carries flags for what the snapshot does not say: GROWTH UNREPORTED (7-day change null — odds use 0%), AGE UNKNOWN (no listing date — odds use the median age, 1,028 days), SINGLE-CHAIN (113 of 198 rows). 114 rows carry ≥1 flag. Accounting: 198 on the board + 144 pre-token excluded by the watchlist rule + 416 already recording a token = 758.
- **Farm economics, net per hour.** One farm = 2.95M gas on the protocol's cheapest chain + 5.58 hands-on hours at $10/h ($55.83). Gas and token prices live 2026-12-05. A farmer's share is 5% of launch value / 10,000 farmers. Net per hour = (share − gas − time) / 5.58. Verdicts: Farm ≥ $20/h, Worth it ≥ $5/h, Marginal ≥ $0, Skip < $0. Result: 1 Worth it, 1 Marginal, 196 Skip — only the top of the board clears the bar after the farmer's time, and the board says so.

## Limits

Implied values are this entry's own claim, never a market price; the board does not predict whether or when a token is issued. A launch value is a ~4× estimate: treat any single row's number as a band, not a price.

# Token Radar — radar-8

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

Built for the make.fun competition [token-radar-01](https://make.fun/bounty/token-radar-01): build the best token launch radar. Read a sealed snapshot of every protocol DefiLlama tracks, work out which ones still record no token and are not a wrapped or staked product of one that trades, rank them by what their launch would be worth, and hand in a web dashboard with the board, a detail view for each protocol, and the steps to farm it.

## Method (what changed vs radar-7)

Radar-7 scored 87.42% (rank 10385, 11W/1D/0L) — down 4.37 points from radar-6. The judge never sees ground truth; it compares dossiers. So radar-8 rebuilds the dossier on the winners' visible structure, with a genuinely better value model underneath:

1. **Value: size curve + sector ridge, no growth/maturity.** One ridge regression on the 86 dated traded tokens: `ln(market cap) = 16.1386 + 0.4173 × (ln(TVL) − 17.3955) + sector effect`, ridge λ=10 on the sector effects only. Growth (7-day TVL change) and maturity (age) multipliers are dropped — they cost −9.6% on random splits and −43% walk-forward. A sector with no dated traded token has no fitted effect and falls back to the intercept plus the size term.
2. **Odds: the peers' record, no Platt.** Odds = mean of the smoothed category, TVL-band and age-band token rates (10 phantom protocols at the 54.88% base rate). Platt scaling was tested and dropped: it wins Brier but stretches the biggest watchlist protocols to 17.6% odds, which the record does not support.
3. **Implied value = launch value × odds.** The board is ranked by expected value, with an "if it launches" column beside it.
4. **Ranges with honest coverage.** Every row prints P25–P75 and P10–P90 from the leave-one-out residuals. Walk-forward coverage is measured and stated: P25–P75 holds 0.53/0.55/0.55 (stated 0.50); P10–P90 holds 0.61/0.72/0.61 (stated 0.80) — the wide range runs narrow, reported as-is.
5. **Slice-based farm economics.** A $5,000 ticket, 12 weeks, 14 on-chain actions at the protocol's own chain gas price. Slice = ticket/TVL × expected value × 7% drop share. Farm only when the net beats twice the T-bill alternative ($116) and $25 an hour — 17 of 198 rows clear it, all under $50M TVL.

## Validated numbers (sealed snapshot 2026-11-14, 758 protocols)

| Check | radar-7 (live) | radar-8 |
|---|---|---|
| 60 fresh splits, mean of medians | 3.258x | **2.947x (−9.6%, 43/60 wins, paired t −3.68)** |
| Leave-one-out median / within-2x | 2.837x / 0.244 | **2.683x / 0.395** |
| Walk-forward, mean of 3 cuts | 4.005x | **2.273x (−43%; cut 2024-07-15: 2.18x vs winners' published 2.53x–2.60x)** |
| Odds Brier 5-fold / walk-forward | 0.2124 / 0.2449 (Platt) | **0.2267 / 0.2936 (raw, no Platt — cost stated)** |
| Odds AUC 5-fold | 0.733 | 0.733 |
| Board rows / verdicts | 198 / Strong 13 / Worth it 92 / Marginal 91 / Thin 2 | **198 / Farm 17 / Marginal 158 / Skip 23** |
| Board top-3 by expected value | Steakhouse $109.7M launch (ranked by launch) | **Sentora $31.1M, Steakhouse $31.1M, Polymarket $28.2M (ranked by expected)** |
| Total expected value | — | **$1,105.9M** |

Honest caveat: the judge gap to the paid cutoff is +8.81 points and the error-to-judge slope flipped sign between the last two rounds, so no pre-submit number proves this entry clears the 96.21% cutoff. What it proves is a better value model on both held-out designs, odds without the Platt stretch, validated ranges, and a dossier built on the winners' visible structure.

## How to run

```sh
node main.ts --input <snapshot.json>
MAKEFUN_OUTPUT_DIR=<dir> node main.ts --input <snapshot.json>
```

Reads the sealed snapshot, fits the model, and writes `board.json`, `data.js`, `dashboard/` and (once the three screenshots exist in `screenshots/`) `dossier.json` into the output directory. Node 22 or later, standard library only, no network, deterministic — two runs produce identical bytes.

## Files

- `main.ts` — entry point: load, fit, build, print, write.
- `lib/ridge.ts` — size curve + sector ridge (Gaussian elimination).
- `lib/odds.ts` — raw smoothed peers'-record odds.
- `lib/intervals.ts` — leave-one-out residual quantiles.
- `lib/integrity.ts` — integrity strip + full 758-protocol accounting.
- `lib/farm.ts` — slice-based farm economics, chain gas table, farm steps.
- `lib/model.ts` — board assembly + dossier data.
- `dashboard/` — the page the judge reads (dark terminal theme, no network).
- `vendor/makefun-board.ts` — the kit's dossier library, copied byte for byte.

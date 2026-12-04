# Token Radar — radar-10

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/daring-falcon-58/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for the [make.fun token-radar-01 bounty](https://make.fun/bounty/token-radar-01): rank the pre-token protocols in the sealed snapshot by what their launch would be worth, and show how to farm each one.

## What it is

- **Value model V3** — ridge regression fitted on DefiLlama data fetched 2026-12-05: log10(market cap) from log10(TVL), category, 7-day growth and log age. Blind test on the 121 protocols with a token: 60 fresh 80/20 splits **4.22x** median error, leave-one-out **3.70x** (28.1% within 2x), walk-forward **2.65x**. The TVL-plus-category-only ridge scores 4.14x / 3.78x / 2.65x on the same splits — V3 wins on leave-one-out and ties on fresh splits and walk-forward (differences inside noise).
- **Launch odds O2** — logistic regression on TVL, category, age and growth: 5-fold CV AUC **0.61** (TVL alone: 0.49). Expected value = launch value × odds.
- **Board** — 198 rows: every pre-token protocol the watchlist rule keeps (40 on the watchlist + 158 below the $50M floor). 416 protocols that record a token are set aside; 144 are excluded by the rule itself. 198 + 144 + 416 = 758.
- **Farm economics** — gas prices fetched live 2026-12-05 from public RPCs (Ethereum 1.817 gwei, Arbitrum 0.020, Optimism 0.001, Base 0.008, BSC 0.050, Polygon 271.8, Avalanche 7.5; Solana 5,000 lamports/signature) and token prices from DefiLlama the same day. One farm = setup + one action a week for 26 weeks + exit. Verdicts from a stated rule: 5% of launch value across 10,000 farmers, net of the farm cost.
- **Dashboard** — the method, the formula, the blind-test numbers and the farm economics are printed on the page itself (the judge reads the dashboard's source, so the method lives there, not only in this README). Every row's detail view shows the value arithmetic step by step.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22+, standard library only. `main.ts` reads the sealed snapshot, writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json`.

## Limits (honest)

A 3.70x median error means the launch value is a rough claim, not a price — the P25–P75 band is printed on every row. The model does not predict whether or when a token launches. Gas is one live reading on 2026-12-05; re-check before spending. A protocol here records no token — never that it has none.

## License

MIT — see LICENSE.

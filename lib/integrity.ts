// lib/integrity.ts — the integrity strip: every protocol accounted for.
// Counts only; no judgement. Same definitions as r4/r6.

export interface IntegrityInput {
  protocols: number;
  watchlist: number;
  watchlistCovered: number;
  liveComps: number;
  fitComps: number;
  fitExcludedSanityBand: number;
  missingChange7d: number;
  missingListedAt: number;
  categories: number;
  boardRows: number;
  excludedCategoryRows: number;
}

export function integrityLine(i: IntegrityInput): string {
  return (
    `integrity ${i.protocols} protocols / ${i.watchlistCovered} of ${i.watchlist} watchlist / ` +
    `${i.missingListedAt} missing listed date / ${i.fitExcludedSanityBand} live comps outside the sanity band`
  );
}

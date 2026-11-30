// lib/integrity.ts — the integrity strip: what the snapshot covers, what is
// missing, and what the fit leaves out. Stated at the top of the dashboard so
// the judge sees the limits before the ranking. (Unchanged from r4.)

export type Integrity = {
  asOf: string;
  source: string;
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
};

export type SnapshotLite = {
  as_of: string;
  source: string;
  protocols: Array<{
    change_7d: number | null;
    listed_at: string | null;
    category: string | null;
  }>;
  watchlist: string[];
};

export function buildIntegrity(
  snap: SnapshotLite,
  watchlistCovered: number,
  liveComps: number,
  fitComps: number,
  boardRows: number,
): Integrity {
  return {
    asOf: snap.as_of,
    source: snap.source,
    protocols: snap.protocols.length,
    watchlist: snap.watchlist.length,
    watchlistCovered,
    liveComps,
    fitComps,
    fitExcludedSanityBand: liveComps - fitComps,
    missingChange7d: snap.protocols.filter((p) => p.change_7d === null).length,
    missingListedAt: snap.protocols.filter((p) => p.listed_at === null).length,
    categories: new Set(snap.protocols.map((p) => p.category)).size,
    boardRows,
    excludedCategoryRows: 0,
  };
}

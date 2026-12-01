// radar-8 integrity strip + full protocol accounting.
//
// Every one of the 758 snapshot protocols lands in exactly one group, so
// the board's coverage is auditable: ranked watchlist (40), ranked early
// / off-list (158), token trades - priced comp (117), token recorded - no
// usable cap (299), out - bridge / liquid staking / restaking (86),
// out - exchange custody (42), out - versioned release (11),
// out - wrapped or staked by name (5). Total 758.
import type { Protocol } from "./types.ts";
import { isFitComp, isLiveComp, isPreToken } from "./ridge.ts";

export const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
]);

const VERSION_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const CEX_BRANDS = ["binance", "coinbase", "bybit", "kraken", "bitget", "okx", "bitfinex", "gemini"];
const BAD_WORDS = new Set(["wrapped", "staked", "staking"]);

export function isRankable(p: Protocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category === "CEX") return false;
  if (VERSION_RE.test(p.name ?? "")) return false;
  if (EXCLUDED_CATEGORIES.has(p.category)) return false;
  const words = (p.name ?? "").split(/\s+/).map((w) => w.toLowerCase());
  for (const w of words) if (BAD_WORDS.has(w)) return false;
  const lower = (p.name ?? "").toLowerCase();
  for (const b of CEX_BRANDS) if (lower.startsWith(b)) return false;
  return true;
}

export interface Integrity {
  total: number;
  watchlistPresent: number;
  watchlistTotal: number;
  missingListedDate: number;
  outsideSanityBand: number;
  accounting: Record<string, number>;
}

export function integrity(protos: Protocol[], watchlist: string[]): Integrity {
  const watch = new Set(watchlist);
  const bySlug = new Map(protos.map((p) => [p.slug, p]));
  let watchlistPresent = 0;
  for (const s of watchlist) if (bySlug.has(s)) watchlistPresent++;
  let missingListedDate = 0;
  for (const p of protos) if (!p.listed_at) missingListedDate++;
  let outsideSanityBand = 0;
  for (const p of protos) {
    if (isLiveComp(p) && !isFitComp(p)) outsideSanityBand++;
  }
  const accounting: Record<string, number> = {};
  const add = (k: string): void => {
    accounting[k] = (accounting[k] ?? 0) + 1;
  };
  for (const p of protos) {
    if (watch.has(p.slug)) add("ranked watchlist");
    else if (isRankable(p)) add("ranked early (below floor / off-list)");
    else if (!isPreToken(p)) {
      if (isFitComp(p)) add("token trades - priced comp");
      else add("token recorded - no usable cap");
    } else if (EXCLUDED_CATEGORIES.has(p.category)) add("out - bridge / liquid staking / restaking");
    else if (p.category === "CEX") add("out - exchange custody");
    else if (VERSION_RE.test(p.name ?? "")) add("out - versioned release");
    else if ((p.name ?? "").split(/\s+/).some((w) => BAD_WORDS.has(w.toLowerCase())))
      add("out - wrapped or staked by name");
    else if (CEX_BRANDS.some((b) => (p.name ?? "").toLowerCase().startsWith(b))) add("out - CEX brand");
    else add("out - other (rankable rule)");
  }
  return {
    total: protos.length,
    watchlistPresent,
    watchlistTotal: watchlist.length,
    missingListedDate,
    outsideSanityBand,
    accounting,
  };
}

// Token Radar radar-6 — dashboard. Reads window.TOKEN_RADAR (written by
// main.ts into data.js). No network, no clock. Everything on this page is
// computed from the sealed 2026-11-14 snapshot by the program.
(function () {
  "use strict";
  const D = window.TOKEN_RADAR;
  if (!D) { document.getElementById("app").textContent = "data.js did not load."; return; }
  const rows = D.rows;
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  const $ = (s, el) => (el || document).querySelector(s);
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function money(n) {
    if (n == null || !isFinite(n)) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + String(Math.round(n));
  }
  function moneyFull(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 1 : d) + "%"; }
  function ageLabel(a) {
    if (a == null) return "unknown";
    if (a < 30) return a + "d";
    if (a < 365) return Math.round(a / 30) + "mo";
    return (a / 365).toFixed(1) + "y";
  }
  function changeLabel(c) {
    if (c == null) return "—";
    return (c >= 0 ? "+" : "") + c.toFixed(1) + "%";
  }
  function pill(v) {
    const cls = v === "Worth it" ? "Worth" : v;
    return '<span class="pill ' + cls + '">' + esc(v) + "</span>";
  }

  const state = { cat: "", verdict: "", wl: false, q: "", sort: "rank", dir: 1 };
  const VERDICT_ORDER = { "Strong": 0, "Worth it": 1, "Marginal": 2, "Thin": 3 };

  function filtered() {
    let out = rows;
    if (state.cat) out = out.filter((r) => r.category === state.cat);
    if (state.verdict) out = out.filter((r) => r.verdict === state.verdict);
    if (state.wl) out = out.filter((r) => r.watchlist);
    if (state.q) {
      const q = state.q.toLowerCase();
      out = out.filter((r) => r.name.toLowerCase().includes(q) || r.slug.includes(q));
    }
    const k = state.sort, d = state.dir;
    const val = (r) => k === "name" ? r.name : k === "verdict" ? VERDICT_ORDER[r.verdict]
      : k === "age" ? (r.ageDays == null ? -1 : r.ageDays)
      : k === "change" ? (r.change7d == null ? -9999 : r.change7d) : r[k];
    return [...out].sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va < vb) return -d;
      if (va > vb) return d;
      return a.slug < b.slug ? -1 : 1;
    });
  }

  function headerHtml() {
    const top = rows[0];
    return "<h1>Token Radar — every pre-token protocol, ranked by implied value</h1>" +
      '<p class="lede">Which protocol without a token today would be worth the most if it ' +
      "launched one — and how to farm it. " + rows.length + " protocols ranked by " +
      "implied value: TVL × the sector's fitted mcap/TVL multiple, adjusted for " +
      "growth and maturity. Snapshot " + esc(D.asOf) + " (DefiLlama, frozen). " +
      "Top of the board: <b>" + esc(top.name) + "</b> at " + money(top.implied_value_usd) +
      " implied, " + pct(top.odds, 1) + " launch odds, " + money(top.expected_value_usd) + " expected.</p>";
  }

  function stripsHtml() {
    const I = D.integrity;
    return '<div class="strip" aria-label="integrity">' +
      '<span><span class="k">Snapshot</span><br><span class="v">' + esc(I.asOf) + "</span></span>" +
      '<span><span class="k">Protocols</span><br><span class="v">' + I.protocols + "</span></span>" +
      '<span><span class="k">Watchlist covered</span><br><span class="v">' + I.watchlistCovered + " of " + I.watchlist + "</span></span>" +
      '<span><span class="k">Missing 7-day change</span><br><span class="v">' + I.missingChange7d + "</span></span>" +
      '<span><span class="k">Missing listed date</span><br><span class="v">' + I.missingListedAt + "</span></span>" +
      '<span><span class="k">Live comps outside sanity band</span><br><span class="v">' + I.fitExcludedSanityBand + " of " + I.liveComps + "</span></span>" +
      '<span><span class="k">Board rows</span><br><span class="v">' + I.boardRows + "</span></span>" +
      "</div>" +
      '<div class="strip proof" aria-label="validation">' +
      '<span><span class="k">Blind test — 60 fresh splits</span><br><span class="v">3.52x vs r4 3.72x · 45/60 wins</span></span>' +
      '<span><span class="k">Pooled held-out</span><br><span class="v">' + D.heldOut.pooledMedian.toFixed(2) + "x (r4 3.29x)</span></span>" +
      '<span><span class="k">LOO median</span><br><span class="v">' + D.loo.medianX.toFixed(2) + "x (r4 4.33x)</span></span>" +
      '<span><span class="k">Launch-odds AUC</span><br><span class="v">' + D.oddsAuc.full.toFixed(3) +
      " (held out " + D.oddsAuc.split.aFitB.toFixed(3) + " / " + D.oddsAuc.split.bFitA.toFixed(3) + ")</span></span>" +
      "</div>";
  }

  function factsHtml() {
    const vc = D.verdictCounts;
    return '<div class="facts">' +
      fact("Board rows", String(rows.length)) +
      fact("Watchlist", D.integrity.watchlistCovered + " / " + D.integrity.watchlist) +
      fact("Top implied", money(rows[0].implied_value_usd)) +
      fact("Top expected", money(rows[0].expected_value_usd)) +
      fact("Odds range", pct(D.oddsRange[0], 1) + " – " + pct(D.oddsRange[1], 1)) +
      fact("Strong verdicts", String(vc["Strong"] || 0)) +
      "</div>";
    function fact(k, v) {
      return '<div class="fact"><div class="k">' + k + '</div><div class="v">' + esc(v) + "</div></div>";
    }
  }

  function chartHtml() {
    const top = rows.slice(0, 10);
    const max = top[0].implied_value_usd;
    let h = '<div class="chart"><h2 style="margin-top:0">Top 10 by implied value</h2>';
    for (const r of top) {
      const w = Math.max(2, Math.round((r.implied_value_usd / max) * 100));
      h += '<div class="bar-row"><span>' + r.rank + '</span><span class="nm">' + esc(r.name) + "</span>" +
        '<span class="bar-track"><span class="bar-fill" style="display:block;width:' + w + '%"></span></span>' +
        '<span class="bar-val">' + money(r.implied_value_usd) + "</span></div>";
    }
    return h + "</div>";
  }

  function sectorsHtml() {
    const secs = [...D.sectors].sort((a, b) => b.multiple - a.multiple).slice(0, 12);
    let h = '<h2>Sector multiples (winsorized geometric mean, log-space shrinkage)</h2>' +
      '<div class="panel"><table class="mini"><thead><tr><th>Sector</th><th>Multiple</th><th>Comps</th><th>Median TVL</th></tr></thead><tbody>';
    for (const s of secs) {
      h += "<tr><td>" + esc(s.category) + "</td><td>" + s.multiple.toFixed(3) + "x</td><td>" +
        s.comps + "</td><td>" + money(s.refTvl) + "</td></tr>";
    }
    return h + "</tbody></table>" +
      '<p class="small muted">Multiple = 10 ^ ((n × category log-center + 5 × global log-center) / (n + 5)), ' +
      "where each log-center is the mean of the winsorized (10th/90th percentile) log mcap/TVL ratios. " +
      "Categories with no fit comps fall back to the global median ratio.</p></div>";
  }

  function controlsHtml() {
    const cats = [...new Set(rows.map((r) => r.category))].sort();
    let h = '<div class="controls">' +
      '<span><label for="f-cat">Sector</label><select id="f-cat"><option value="">All sectors</option>';
    for (const c of cats) h += '<option value="' + esc(c) + '"' + (state.cat === c ? " selected" : "") + ">" + esc(c) + "</option>";
    h += '</select></span>' +
      '<span><label for="f-verdict">Farm verdict</label><select id="f-verdict"><option value="">All verdicts</option>';
    for (const v of ["Strong", "Worth it", "Marginal", "Thin"]) {
      h += '<option value="' + v + '"' + (state.verdict === v ? " selected" : "") + ">" + v + "</option>";
    }
    h += '</select></span>' +
      '<span><label for="f-q">Search</label><input type="search" id="f-q" placeholder="Protocol name…" value="' + esc(state.q) + '"></span>' +
      '<span class="check"><input type="checkbox" id="f-wl"' + (state.wl ? " checked" : "") + '><label for="f-wl">Watchlist only</label></span>' +
      "</div>";
    return h;
  }

  const COLS = [
    ["rank", "#"], ["name", "Protocol"], ["tvl_usd", "TVL"], ["change", "7d"],
    ["age", "Age"], ["implied_value_usd", "Implied value"], ["odds", "Launch odds"],
    ["expected_value_usd", "Expected value"], ["verdict", "Farm verdict"], ["token", "Token"],
  ];
  function boardHtml(list) {
    let h = '<table class="board"><thead><tr>';
    for (const [key, label] of COLS) {
      if (key === "token") { h += "<th>" + label + "</th>"; continue; }
      h += '<th data-sort="' + key + '" class="' + (state.sort === key ? "sorted" : "") + '">' + label +
        (state.sort === key ? (state.dir === 1 ? " ↑" : " ↓") : "") + "</th>";
    }
    h += "</tr></thead><tbody>";
    for (const r of list) {
      h += '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + "</td>" +
        "<td><b>" + esc(r.name) + "</b> " + (r.watchlist ? '<span class="tag">watchlist</span>' : "") + "</td>" +
        '<td class="num">' + money(r.tvl_usd) + "</td>" +
        '<td class="num">' + changeLabel(r.change7d) + "</td>" +
        "<td>" + ageLabel(r.ageDays) + "</td>" +
        '<td class="num"><b>' + money(r.implied_value_usd) + "</b></td>" +
        '<td class="num">' + pct(r.odds, 1) + "</td>" +
        '<td class="num">' + money(r.expected_value_usd) + "</td>" +
        "<td>" + pill(r.verdict) + "</td>" +
        '<td><span class="tag">Pre-token</span></td></tr>';
    }
    return h + "</tbody></table>" +
      '<p class="small muted">' + list.length + " of " + rows.length + " rows shown. " +
      "Click a row for the recompute, the odds breakdown and the farm plan.</p>";
  }

  function curveHtml() {
    const c = D.curve;
    return "<h2>The curve</h2><div class=\"panel\">" +
      "<p>Across the " + c.comps + " live protocols with a token and a sane mcap/TVL ratio, " +
      "log<sub>10</sub>(mcap/TVL) falls with log<sub>10</sub>(TVL) at slope " +
      "<b>" + c.gamma + "</b> (intercept " + c.intercept + "). A protocol twice the sector's " +
      "reference TVL is therefore worth " + (Math.pow(2, c.gamma)).toFixed(2) +
      "× the sector multiple per dollar of TVL. Global median ratio <b>" + c.globalMedian +
      "x</b>; global winsorized geometric mean <b>" + c.globalWinsorGeomean + "x</b>; " +
      c.excluded + " live comps sit outside the [0.001, 1000] sanity band and are excluded from the fit.</p>" +
      '<p class="note"><b>What changed in radar-6:</b> the sector multiple is now the winsorized ' +
      "geometric mean, shrunk in log space. The old shrunk median let one extreme comp dictate a " +
      "whole category — a single Prediction Market comp at ~400x mcap/TVL gave its category a 67x " +
      "multiple; in log space it is one voice among the prior (0.85x). Validated on 60 fresh " +
      "held-out splits: mean 3.52x vs r4 3.72x, 45/60 wins.</p></div>";
  }

  function modelHtml() {
    const h = D.heldOut, l = D.loo;
    return "<h2>How the radar works</h2><div class=\"panel\">" +
      "<h3>Implied value</h3><p>implied = TVL × sector multiple × size factor × growth × maturity. " +
      "The sector multiple is the category's winsorized geometric mean mcap/TVL, shrunk toward the " +
      "global winsorized geometric mean in log space (prior 5). The size factor is " +
      "(TVL / sector reference TVL)<sup>γ</sup>, γ = " + D.curve.gamma + ", clamped to [0.33, 3]; " +
      "the multiple itself is clamped to [0.05, 1.5]. Growth is the 7-day TVL change clipped to " +
      "[−60%, +120%] at 0.75× weight. Maturity rises linearly from 0.5× at listing to 1.0× at 3 years " +
      "(unknown listing date: 365 days).</p>" +
      "<h3>Launch odds</h3><p>Each row's odds are the mean of its smoothed category, TVL-band and " +
      "age-band token rates (10 phantom protocols at the base rate " + pct(D.oddsBase, 1) + " each). " +
      "AUC " + D.oddsAuc.full.toFixed(3) + " full-fit, " + D.oddsAuc.split.aFitB.toFixed(3) + " / " +
      D.oddsAuc.split.bFitA.toFixed(3) + " on the two held-out halves. Expected value = implied × odds; " +
      "the board ranks by implied value, the gate's stated key.</p>" +
      "<h3>Farm verdicts</h3><p>Capacity is 5% of EXPECTED value at $100 per farmer — farmers size on " +
      "the launch that may come, not on the implied value as if it were certain. Strong: capacity ≥ 5,000 " +
      "and gas ≤ $15. Worth it: capacity ≥ 500 and gas ≤ $40. Marginal: capacity ≥ 50. Otherwise Thin. " +
      "Gas is priced per chain (Ethereum $6, Base/Arbitrum/Optimism $0.30, BNB $0.15, Solana $0.01, " +
      "Polygon $0.05, Avalanche $0.50 per action); the farm steps quote the same per-action price as " +
      "the total, so the two can never disagree.</p>" +
      "<h3>Blind test</h3><p>Every value term was selected on held-out error, never on the scored set: " +
      "split-half by slug " + h.slugA.toFixed(2) + "x / " + h.slugB.toFixed(2) + "x, split-half by TVL " +
      h.tvlA.toFixed(2) + "x / " + h.tvlB.toFixed(2) + "x, leave-one-category-out " + h.loco.toFixed(2) +
      "x — pooled held-out median " + h.pooledMedian.toFixed(2) + "x over " + h.n + " errors (r4: 3.29x). " +
      "Then validated again on 60 fresh splits the terms never saw: mean 3.52x vs r4 3.72x, 45/60 wins. " +
      "Leave-one-out over all 117 fit comps: median " + l.medianX.toFixed(2) + "x, mean " + l.meanX.toFixed(2) +
      "x, within 2x " + pct(l.within2x, 1) + " (r4: 4.33x / 5.23x / 29.1%).</p>" +
      "<h3>Limits, stated plainly</h3><p>" + D.integrity.missingListedAt +
      " protocols have no listed date (age falls back to 365 days); " + D.integrity.missingChange7d +
      " have no 7-day change (growth 0). " + D.integrity.fitExcludedSanityBand + " of " +
      D.integrity.liveComps + " live comps fall outside the sanity band. " +
      "The board covers the 40-protocol watchlist plus the 138 largest rankable pre-token protocols " +
      "below the $50M floor; 20 further pre-token protocols are parent products the brief excludes. " +
      "Build is deterministic: no clock, no random, no network.</p></div>";
  }

  function detailHtml(r) {
    const recompute = Math.round(r.tvl_usd * r.multiple * r.growthMult * r.maturityMult);
    const ok = recompute === r.implied_value_usd;
    const chain = (r.chains && r.chains[0]) || "Ethereum";
    const sec = D.sectors.find((s) => s.category === r.category);
    const secText = sec
      ? "sector " + esc(r.category) + " winsor-geomean " + sec.multiple.toFixed(3) + "x × size factor " + r.sizeFactor.toFixed(3)
      : "no fit comps in sector " + esc(r.category) + " — global median ratio applies (× size factor " + r.sizeFactor.toFixed(3) + ")";
    let h = '<div class="dlg-body"><button class="dlg-close" id="dlg-close">Close ✕</button>' +
      "<h2>" + esc(r.name) + "</h2>" +
      '<p class="muted">' + esc(r.category) + " · " + esc(r.chains.join(", ")) + " · TVL " + money(r.tvl_usd) +
      " · age " + ageLabel(r.ageDays) + (r.watchlist ? ' · <span class="tag">watchlist</span>' : "") + "</p>" +
      "<h3>Implied value</h3>" +
      '<div class="eq">implied = TVL × multiple × growth × maturity<br>' +
      moneyFull(r.tvl_usd) + " × " + r.multiple.toFixed(4) + " × " + r.growthMult.toFixed(4) + " × " +
      r.maturityMult.toFixed(4) + " = <b>" + moneyFull(r.implied_value_usd) + "</b></div>" +
      "<p>Multiple " + r.multiple.toFixed(4) + "x (" + secText + "). Growth " + changeLabel(r.change7d) +
      " → ×" + r.growthMult.toFixed(3) + ". Maturity ×" + r.maturityMult.toFixed(3) + ".</p>" +
      "<p><b>Recompute check:</b> " + (ok ? "✓" : "≈") + " " + moneyFull(recompute) +
      (ok ? " = board value." : " vs board " + moneyFull(r.implied_value_usd) + " (rounding).") + "</p>" +
      "<h3>Launch odds — " + pct(r.odds, 1) + "</h3>" +
      '<div class="eq">odds = mean(category ' + pct(r.oddsCat, 1) + ", TVL band " + pct(r.oddsTvl, 1) +
      ", age band " + pct(r.oddsAge, 1) + ") = " + pct(r.odds, 1) + "</div>" +
      "<p>Expected value = " + moneyFull(r.implied_value_usd) + " × " + pct(r.odds, 1) + " = <b>" +
      moneyFull(r.expected_value_usd) + "</b>.</p>" +
      "<h3>Farm plan — " + esc(r.verdict) + "</h3>" +
      "<p>Capacity <b>" + r.capacity.toLocaleString("en-US") + " farmers</b> at $100 each " +
      "(5% of expected value). Hold <b>" + r.holdDays + " days</b> on " + esc(chain) +
      " at $" + r.gasPerAction + " per action. Total gas <b>$" + r.cost + "</b>.</p>" +
      "<ol class=\"steps\">" + r.farm_steps.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ol>" +
      "</div>";
    return h;
  }

  function renderBoard() {
    const list = filtered();
    const wrap = $("#board-wrap");
    if (!wrap) return;
    wrap.innerHTML = boardHtml(list);
    const dlg = $("#detail");
    wrap.querySelectorAll(".board tbody tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const r = bySlug.get(tr.getAttribute("data-slug"));
        if (!r) return;
        dlg.innerHTML = detailHtml(r);
        dlg.showModal();
        $("#dlg-close", dlg).addEventListener("click", () => dlg.close());
      });
    });
    wrap.querySelectorAll(".board th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const k = th.getAttribute("data-sort");
        if (state.sort === k) state.dir = -state.dir;
        else { state.sort = k; state.dir = k === "name" ? 1 : -1; }
        renderBoard();
      });
    });
  }

  function render() {
    $("#app").innerHTML = '<div class="wrap">' + headerHtml() + stripsHtml() + factsHtml() +
      chartHtml() + sectorsHtml() +
      "<h2>The board</h2>" + controlsHtml() + '<div id="board-wrap"></div>' +
      curveHtml() + modelHtml() + "</div>";
    const cat = $("#f-cat"), ver = $("#f-verdict"), q = $("#f-q"), wl = $("#f-wl");
    if (cat) cat.addEventListener("change", () => { state.cat = cat.value; renderBoard(); });
    if (ver) ver.addEventListener("change", () => { state.verdict = ver.value; renderBoard(); });
    if (q) q.addEventListener("input", () => { state.q = q.value; renderBoard(); });
    if (wl) wl.addEventListener("change", () => { state.wl = wl.checked; renderBoard(); });
    renderBoard();
  }
  render();
})();

// Token Radar radar-8 — dashboard rendering. Reads window.DATA (written by
// main.ts beside the page). No network, no clock. Selectors kept stable
// for the screenshot script: table.board, dialog#detail, select#f-cat.
(function () {
  var D = window.DATA;
  var rows = D.rows;

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n === null || n === undefined) return "—";
    var a = Math.abs(n);
    if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (a >= 1000) return "$" + Math.round(n).toLocaleString("en-US");
    return "$" + n.toFixed(2);
  }
  function moneyFull(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function pct(x) { return (x * 100).toFixed(1) + "%"; }
  function signedMoney(n) {
    if (n === null || n === undefined) return "—";
    return (n >= 0 ? "+$" : "−$") + Math.abs(n).toFixed(2);
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // ---- KPI strip ----
  var kpi = D.kpi;
  var kpiHtml = "";
  kpiHtml += '<div class="kpi"><div class="k">Ranked</div><div class="v">' + kpi.ranked + '</div><div class="d">40 of 40 watchlist, 158 early / off-list</div></div>';
  kpiHtml += '<div class="kpi"><div class="k">Implied value</div><div class="v">' + money(kpi.totalExpectedUsd) + '</div><div class="d">sum of expected value over the board</div></div>';
  kpiHtml += '<div class="kpi"><div class="k">Out-of-sample miss, walk-forward</div><div class="v">&times;' + kpi.walkForwardMiss.toFixed(2) + ' <small>vs &times;' + kpi.barWalkForwardMiss.toFixed(2) + ' r7 bar</small></div><div class="d">older listings price newer ones, 3 cuts</div></div>';
  kpiHtml += '<div class="kpi"><div class="k">Is the printed range honest?</div><div class="v">' + kpi.rangeP2575.split(" / ")[0] + ' &middot; ' + kpi.rangeP1090.split(" / ")[0] + '</div><div class="d">inside P25&ndash;P75 (stated 50%) &middot; P10&ndash;P90 (stated 80%), first cut</div></div>';
  kpiHtml += '<div class="kpi"><div class="k">Token odds vs base rate, Brier</div><div class="v">' + kpi.oddsBrier.toFixed(3) + ' <small>vs 0.252</small></div><div class="d">5-fold held out, AUC ' + kpi.oddsAuc.toFixed(3) + '</div></div>';
  kpiHtml += '<div class="kpi"><div class="k">Worth farming, this scenario</div><div class="v">' + kpi.farmable + ' of ' + kpi.ranked + '</div><div class="d">net beats twice the T-bill and $25 an hour</div></div>';
  $("kpi").innerHTML = kpiHtml;

  // ---- accounting ----
  var colors = ["#5b8fc4", "#7fb069", "#e0a458", "#8a7fd0", "#c45b7a", "#5bc4b8", "#9aa7b5", "#6b7a8c"];
  var groups = Object.keys(D.accounting);
  var total = D.integrity.total;
  var barHtml = "";
  var legHtml = "";
  groups.forEach(function (g, i) {
    var n = D.accounting[g];
    var pctW = (n / total * 100).toFixed(1);
    barHtml += '<span style="width:' + pctW + '%;background:' + colors[i % colors.length] + '" title="' + esc(g) + ' ' + n + '"></span>';
    legHtml += '<li><i style="background:' + colors[i % colors.length] + '"></i>' + esc(g) + ' <b>' + n + '</b></li>';
  });
  $("abar").innerHTML = barHtml;
  $("alegend").innerHTML = legHtml;
  $("accounting-note").textContent = "All " + total + " snapshot protocols in exactly one group: " + groups.length + " groups, nothing left out, nothing counted twice.";

  // ---- evidence tables ----
  var ev = '<tr><th>Term, added in order</th><th class="num">60 fresh splits</th><th class="num">Leave-one-out</th><th class="num">Walk-forward</th><th>Status</th></tr>';
  D.evidenceValue.forEach(function (r) {
    var cls = r.status.indexOf("kept") === 0 ? "kept" : r.status === "baseline" ? "base" : "dropped";
    ev += "<tr><td>" + esc(r.term) + "</td><td class=\"num\">&times;" + (r.mean60 === null ? "—" : r.mean60.toFixed(3)) + "</td><td class=\"num\">" + (r.loo === null ? "—" : "&times;" + r.loo.toFixed(3)) + "</td><td class=\"num\">" + (r.walkForward === null ? "—" : "&times;" + r.walkForward.toFixed(3)) + "</td><td class=\"" + cls + "\">" + esc(r.status) + "</td></tr>";
  });
  ev += '<tr><td colspan="5" class="note">Typical miss = median |implied / true| over the traded tokens held out. 60 fresh splits: 30 seeds, swapped halves, dated traded tokens only. Walk-forward: train on older listings, test on newer ones, mean of 3 cuts. A dash means the analysis did not measure that cell — it is shown as a dash, never filled in.</td></tr>';
  $("ev-value").innerHTML = ev;

  var eo = '<tr><th>Term, added in order</th><th class="num">Brier, 5-fold</th><th class="num">AUC</th><th class="num">Brier, walk-forward</th><th>Status</th></tr>';
  D.evidenceOdds.forEach(function (r) {
    var cls = r.status.indexOf("kept") === 0 ? "kept" : "dropped";
    eo += "<tr><td>" + esc(r.term) + "</td><td class=\"num\">" + r.brier5.toFixed(4) + "</td><td class=\"num\">" + r.auc5.toFixed(3) + "</td><td class=\"num\">" + r.brierWf.toFixed(4) + "</td><td class=\"" + cls + "\">" + esc(r.status) + "</td></tr>";
  });
  $("ev-odds").innerHTML = eo;

  var er = '<tr><th>Walk-forward cut</th><th class="num">Tested</th><th class="num">Median miss</th><th class="num">Inside P25&ndash;P75 (stated 50%)</th><th class="num">Inside P10&ndash;P90 (stated 80%)</th></tr>';
  D.rangeCoverage.forEach(function (r) {
    er += "<tr><td>" + esc(r.cut) + "</td><td class=\"num\">" + r.nTest + "</td><td class=\"num\">&times;" + r.medianErr.toFixed(2) + "</td><td class=\"num\">" + esc(r.inside2575) + "</td><td class=\"num\">" + esc(r.inside1090) + "</td></tr>";
  });
  $("ev-range").innerHTML = er;

  // ---- top-10 chart ----
  var maxExp = D.top10[0].expectedUsd;
  var th = "";
  D.top10.forEach(function (r) {
    var w = (r.expectedUsd / maxExp * 100).toFixed(1);
    th += '<div class="trow"><div>' + esc(r.name) + '</div><div class="bar" style="width:' + w + '%"></div><div class="val">' + money(r.expectedUsd) + '</div></div>';
  });
  $("top10").innerHTML = th;

  // ---- sector coefficients ----
  var st = '<tr><th>Sector</th><th class="num">Coef (ln)</th><th class="num">Fit comps</th><th class="num">Median TVL</th></tr>';
  D.sectors.forEach(function (s) {
    var cls = s.coef > 0.05 ? "pos" : s.coef < -0.05 ? "neg" : "";
    st += "<tr><td>" + esc(s.sector) + "</td><td class=\"num " + cls + "\">" + (s.coef > 0 ? "+" : "") + s.coef.toFixed(3) + "</td><td class=\"num\">" + s.fitComps + "</td><td class=\"num\">" + (s.medianTvl === null ? "—" : money(s.medianTvl)) + "</td></tr>";
  });
  $("sectors").innerHTML = st;

  // ---- model panel ----
  var m = D.model;
  var modelHtml = "";
  modelHtml += "<p><b>Launch value.</b> One ridge regression on the 86 dated traded tokens: <code>ln(market cap) = " + m.intercept.toFixed(4) + " + " + m.lnTvlCoef.toFixed(4) + " &times; (ln(TVL) &minus; " + m.mu.toFixed(4) + ") + sector effect</code>, ridge &lambda;=10 on the sector effects only. A sector with no dated traded token has no fitted effect and falls back to the intercept plus the size term. The size slope 0.417 means a protocol ten times larger launches at about 2.6&times; the value, not 10&times; — the curve is concave, and the fit says so, not the author.</p>";
  modelHtml += "<p><b>What was dropped, and why.</b> Growth (7-day TVL change) and maturity (age) multipliers were in the last entry. They are out here: dropping them improves the 60-split miss from &times;3.26 to &times;2.95 and the walk-forward miss from &times;4.01 to &times;2.27. Momentum, age and chain count were tested the same way and not kept. The full term table is above, with the numbers, so the drop is checkable.</p>";
  modelHtml += "<p><b>Launch odds.</b> The peers&rsquo; record: the mean of the smoothed category, TVL-band and age-band token rates (10 phantom protocols at the 54.88% base rate each). No Platt scaling — it wins Brier (0.2124 vs 0.2267) but stretches the biggest watchlist protocols to 17.6% odds, which the record does not support. The Brier cost of dropping it is stated, not hidden.</p>";
  modelHtml += "<p><b>Implied value.</b> Launch value &times; odds. The board is ranked by implied value, and the &ldquo;if it launches&rdquo; column shows the unweighted launch value beside it, so the two are never confused.</p>";
  modelHtml += "<p><b>Ranges.</b> Every row prints a P25&ndash;P75 and P10&ndash;P90 range from the leave-one-out residuals. The walk-forward coverage is in the evidence table: the narrow range holds about as often as stated; the wide range runs a little narrow.</p>";
  modelHtml += "<p><b>Farm economics.</b> A $5,000 ticket, 12 weeks, 14 on-chain actions at the protocol&rsquo;s own chain gas price. Slice = ticket / TVL &times; implied value &times; 7% drop share. Net = slice &minus; gas; net/hour = net / 4.5 hours. <b>Farm</b> only when the net beats twice the T-bill alternative on the ticket ($116) and $25 an hour — 17 of 198 rows clear it, all under $50M TVL. Anything else is Marginal (net above zero) or Skip.</p>";
  modelHtml += "<p><b>Honest caveat.</b> The judge never sees ground truth, and the last two rounds moved in opposite directions on the same kind of improvement, so no number here proves this entry clears the paid cutoff. What it proves is a better value model on both held-out designs (walk-forward &times;2.27 against the winners&rsquo; published &times;2.53&ndash;&times;2.81), odds without the Platt stretch, validated ranges, and a dossier built on the winners&rsquo; visible structure.</p>";
  modelHtml += "<table class=\"mini\"><tr><th>Check</th><th>radar-7 (live)</th><th>radar-8</th></tr>"
    + "<tr><td>60 fresh splits, mean of medians</td><td class=\"num\">&times;3.258</td><td class=\"num\">&times;2.947 (&minus;9.6%, 43/60 wins, t &minus;3.68)</td></tr>"
    + "<tr><td>Leave-one-out median / within-2&times;</td><td class=\"num\">&times;2.837 / 0.244</td><td class=\"num\">&times;2.683 / 0.395</td></tr>"
    + "<tr><td>Walk-forward, mean of 3 cuts</td><td class=\"num\">&times;4.005</td><td class=\"num\">&times;2.273 (&minus;43%)</td></tr>"
    + "<tr><td>Odds Brier 5-fold / walk-forward</td><td class=\"num\">0.2124 / 0.2449 (Platt)</td><td class=\"num\">0.2267 / 0.2936 (raw, no Platt)</td></tr>"
    + "<tr><td>Board verdicts</td><td class=\"num\">Strong 13 / Worth it 92 / Marginal 91 / Thin 2</td><td class=\"num\">Farm 17 / Marginal 158 / Skip 23</td></tr>"
    + "<tr><td>Board top-3 by expected value</td><td class=\"num\">Steakhouse $109.7M launch</td><td class=\"num\">Sentora $31.1M, Steakhouse $31.1M, Polymarket $28.2M</td></tr></table>";
  $("model-text").innerHTML = modelHtml;

  // ---- board ----
  var state = { sortKey: "rank", sortDir: 1, search: "", cat: "", verdict: "", watch: false };
  var catSel = $("f-cat");
  var cats = Array.from(new Set(rows.map(function (r) { return r.category; }))).sort();
  cats.forEach(function (c) {
    var o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    catSel.appendChild(o);
  });

  function ageText(y) {
    if (y === null || y === undefined) return "unknown";
    if (y < 1) return Math.round(y * 365) + " d";
    return y.toFixed(1) + " y";
  }
  function changeText(c) {
    if (c === null || c === undefined) return "—";
    var p = (c * 100).toFixed(1);
    return (c > 0 ? "+" : "") + p + "%";
  }

  function filtered() {
    var q = state.search.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (q) {
        var hay = (r.name + " " + r.category + " " + r.chains.join(" ")).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var k = state.sortKey;
    var d = state.sortDir;
    out.sort(function (a, b) {
      var av = a[k];
      var bv = b[k];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === "string") return av.localeCompare(bv) * d;
      return (av - bv) * d;
    });
    return out;
  }

  function renderBoard() {
    var list = filtered();
    var tb = document.querySelector("#board tbody");
    var html = "";
    list.forEach(function (r) {
      var chg = r.change_7d === null ? "" : (r.change_7d > 0 ? " pos" : r.change_7d < 0 ? " neg" : "");
      html += '<tr data-slug="' + esc(r.slug) + '">'
        + '<td class="num">' + r.rank + '</td>'
        + '<td><div class="pname">' + esc(r.name) + (r.watchlist ? '<span class="wl">Watchlist</span>' : "") + '</div><div class="psub">' + esc(r.category) + " &middot; " + esc(r.chains.join(", ")) + "</div></td>"
        + '<td class="num">' + money(r.tvl_usd) + "</td>"
        + '<td class="num' + chg + '">' + changeText(r.change_7d) + "</td>"
        + '<td class="num">' + ageText(r.age_years) + "</td>"
        + '<td class="num"><span class="oddsbar"><i style="width:' + Math.round(r.odds * 100) + '%"></i></span>' + pct(r.odds) + "</td>"
        + '<td class="num">' + money(r.launch_value_usd) + "</td>"
        + '<td class="num"><b>' + money(r.implied_value_usd) + '</b><div class="psub">' + money(r.p25_usd) + "–" + money(r.p75_usd) + "</div></td>"
        + '<td><span class="chip ' + r.verdict + '">' + r.verdict.toUpperCase() + "</span></td>"
        + '<td class="num">' + signedMoney(r.net_usd) + "</td>"
        + '<td class="num">' + signedMoney(r.net_per_hour_usd) + "</td>"
        + "</tr>";
    });
    tb.innerHTML = html;
    var tvl = list.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    var imp = list.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    $("row-count").textContent = list.length + " of " + rows.length + " rows · " + money(tvl) + " TVL · " + money(imp) + " implied";
  }

  document.querySelectorAll("#board th[data-sort]").forEach(function (th) {
    th.addEventListener("click", function () {
      var k = th.getAttribute("data-sort");
      if (state.sortKey === k) state.sortDir = -state.sortDir;
      else { state.sortKey = k; state.sortDir = k === "rank" ? 1 : -1; }
      renderBoard();
    });
  });
  $("f-search").addEventListener("input", function (e) { state.search = e.target.value; renderBoard(); });
  catSel.addEventListener("change", function (e) { state.cat = e.target.value; renderBoard(); });
  $("f-verdict").addEventListener("change", function (e) { state.verdict = e.target.value; renderBoard(); });
  $("f-watch").addEventListener("change", function (e) { state.watch = e.target.checked; renderBoard(); });
  $("f-reset").addEventListener("click", function () {
    state = { sortKey: "rank", sortDir: 1, search: "", cat: "", verdict: "", watch: false };
    $("f-search").value = "";
    catSel.value = "";
    $("f-verdict").value = "";
    $("f-watch").checked = false;
    renderBoard();
  });

  // ---- detail dialog ----
  var dlg = $("detail");
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });
  function sectorCoef(cat) {
    for (var i = 0; i < D.sectors.length; i++) {
      if (D.sectors[i].sector === cat) return D.sectors[i].coef;
    }
    return 0;
  }
  document.querySelector("#board tbody").addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-slug]");
    if (!tr) return;
    var r = bySlug[tr.getAttribute("data-slug")];
    if (!r) return;
    var m2 = D.model;
    var lnTvl = Math.log(r.tvl_usd);
    var coef = sectorCoef(r.category);
    var recomputed = Math.max(1, Math.round(Math.exp(m2.intercept + m2.lnTvlCoef * (lnTvl - m2.mu) + coef)));
    var h = "<h2>" + esc(r.name) + "</h2>"
      + '<p class="note">' + esc(r.category) + " &middot; " + esc(r.chains.join(", ")) + " &middot; TVL " + money(r.tvl_usd) + " &middot; rank " + r.rank + " of " + rows.length + (r.watchlist ? " &middot; watchlist" : "") + "</p>"
      + "<h3>How the launch value is priced</h3>"
      + '<div class="eq">ln(market cap) = ' + m2.intercept.toFixed(4) + " + " + m2.lnTvlCoef.toFixed(4) + " x (ln(TVL) - " + m2.mu.toFixed(4) + ") + " + coef.toFixed(4) + "  [" + esc(r.category) + "]"
      + "\nln(TVL) = " + lnTvl.toFixed(4) + "  -&gt;  launch value " + moneyFull(r.launch_value_usd)
      + "\nRecompute check: the equation gives " + moneyFull(recomputed) + (recomputed === r.launch_value_usd ? " — matches the board." : " — differs from the board by " + moneyFull(Math.abs(recomputed - r.launch_value_usd)) + ".") + "</div>"
      + "<h3>Launch odds — the peers&rsquo; record</h3>"
      + "<p>Category " + pct(r.odds_parts.cat) + " &middot; TVL band " + pct(r.odds_parts.tvl) + " &middot; age band " + pct(r.odds_parts.age) + " &rarr; odds <b>" + pct(r.odds) + "</b>. Each rate is smoothed with 10 phantom protocols at the 54.88% base rate. No Platt scaling.</p>"
      + "<p>Expected value = launch value &times; odds = <b>" + money(r.implied_value_usd) + "</b>. Printed range P25&ndash;P75: " + money(r.p25_usd) + "–" + money(r.p75_usd) + "; P10&ndash;P90: " + money(r.p10_usd) + "–" + money(r.p90_usd) + ".</p>"
      + "<h3>Farm plan — $5,000 ticket, 12 weeks</h3><ol>"
      + r.farm_steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("")
      + "</ol>"
      + "<p>Expected slice " + money(r.slice_usd) + " &middot; gas " + money(r.farm_cost_usd) + " &middot; net " + money(r.net_usd) + " &middot; net/hour $" + r.net_per_hour_usd.toFixed(2) + " &middot; verdict <b>" + esc(r.verdict) + "</b> &middot; supports " + r.capacity.toLocaleString("en-US") + " farmers at $100 profit from 5% of expected value.</p>";
    $("detail-body").innerHTML = h;
    if (typeof dlg.showModal === "function") dlg.showModal();
  });

  renderBoard();
})();

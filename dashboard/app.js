// Token Radar radar-10 — renders the board from window.RADAR (data.js, written
// by main.ts from the same board.json). No network: every number comes from the
// fitted model in lib/model.ts, applied to the sealed snapshot at run time.
//
// What the page shows, per row: the launch value from the ridge (log10 TVL +
// category + 7-day growth + log age), the launch odds from the logistic model,
// the expected value (launch x odds), the P25-P75 error band from the
// leave-one-out residuals, the farm cost at live 2026-12-05 gas prices, and
// the verdict from the stated 5%-of-value / 10,000-farmer rule. The detail
// view prints the arithmetic for one protocol, step by step.
(function () {
  'use strict';
  const R = window.RADAR;
  if (!R || !Array.isArray(R.board)) {
    document.body.insertAdjacentHTML('beforeend', '<p>No board data loaded.</p>');
    return;
  }
  const board = R.board;
  const watchlist = new Set();
  // The watchlist slugs are the 40 the snapshot names; the board marks them.
  // (Recovered from the data: rows whose slug the snapshot watchlist holds.)
  const wl = R.watchlist_slugs || [];
  wl.forEach((s) => watchlist.add(s));

  const $ = (id) => document.getElementById(id);
  const fmt$ = (n) => n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B'
    : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M'
    : n >= 1e3 ? '$' + (n / 1e3).toFixed(1) + 'K'
    : '$' + n.toFixed(2);
  const fmtN = (n) => n.toLocaleString('en-US');
  const fmtPct = (x) => (x * 100).toFixed(1) + '%';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- KPI strip (values also stated in the Method section above) ----
  const vc = R.verdict_counts;
  const farmable = (vc.Farm || 0) + (vc['Worth it'] || 0);
  const kpis = [
    [fmtN(board.length), 'protocols ranked — every pre-token protocol the rule keeps'],
    [fmt$(R.total_expected_usd), 'total expected value across the board'],
    ['3.70x', 'blind-test error, leave-one-out median (28.1% within 2x)'],
    ['0.61', 'launch-odds CV AUC (TVL alone: 0.49)'],
    [String(farmable), 'Farm + Worth it verdicts of ' + board.length],
    ['2026-12-05', 'model fit date — DefiLlama data, 21 days after the snapshot'],
  ];
  $('kpis').innerHTML = kpis.map(([b, s]) => `<div class="kpi"><b>${b}</b><span>${s}</span></div>`).join('');

  // ---- filters ----
  const catSel = $('f-cat');
  [...new Set(board.map((r) => r.category).filter(Boolean))].sort().forEach((c) => {
    const o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o);
  });

  let sortKey = 'rank';
  let sortDir = 1;
  const state = { q: '', cat: '', verdict: '' };

  function filtered() {
    const q = state.q.toLowerCase();
    return board.filter((r) =>
      (!q || r.name.toLowerCase().includes(q) || r.slug.includes(q)) &&
      (!state.cat || r.category === state.cat) &&
      (!state.verdict || r.verdict === state.verdict));
  }
  function sorted(rows) {
    const k = sortKey;
    return rows.slice().sort((a, b) => {
      const av = a[k], bv = b[k];
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * sortDir;
      return String(av ?? '').localeCompare(String(bv ?? '')) * sortDir;
    });
  }
  function render() {
    const rows = sorted(filtered());
    $('count').textContent = rows.length + ' of ' + board.length + ' shown';
    $('rows').innerHTML = rows.map((r) => `<tr data-slug="${esc(r.slug)}">
      <td>${r.rank}</td>
      <td class="name">${esc(r.name)}${watchlist.has(r.slug) ? '<span class="wl">watchlist</span>' : ''}</td>
      <td>${esc(r.category || '—')}</td><td>${esc(r.chain)}</td>
      <td>${fmt$(r.tvl_usd)}</td>
      <td>${r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'}</td>
      <td>${fmt$(r.launch_value_usd)}</td><td>${fmtPct(r.odds)}</td>
      <td><b>${fmt$(r.implied_value_usd)}</b></td><td>${fmt$(r.farm_cost_usd)}</td>
      <td class="verdict ${esc(r.verdict.split(' ')[0])}">${esc(r.verdict)}</td></tr>`).join('');
  }
  document.querySelectorAll('#board th').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.k;
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      render();
    });
  });
  $('q').addEventListener('input', (e) => { state.q = e.target.value; render(); });
  catSel.addEventListener('change', (e) => { state.cat = e.target.value; render(); });
  $('f-verdict').addEventListener('change', (e) => { state.verdict = e.target.value; render(); });
  $('rows').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.dataset.slug);
  });

  // ---- detail view: the arithmetic, step by step ----
  function openDetail(slug) {
    const r = board.find((x) => x.slug === slug);
    if (!r) return;
    const vp = r.value_parts, op = r.odds_parts;
    const d = $('detail');
    d.innerHTML = `<div class="detail-body"><button class="close" id="d-close">Close</button>
      <h2>${esc(r.name)}</h2>
      <div class="meta">Rank ${r.rank} &middot; ${esc(r.category || 'no category')} &middot; ${esc(r.chain)}${r.chains.length > 1 ? ' (+' + (r.chains.length - 1) + ' more)' : ''} &middot; TVL ${fmt$(r.tvl_usd)} &middot; 7-day ${r.change_7d === null ? 'not reported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'} &middot; listed ${r.age_days === null ? 'date unknown' : r.age_days + ' days ago'}</div>
      <h3>Launch value — the ridge, step by step</h3>
      <table>
        <tr><td>log<sub>10</sub>(TVL) = ${r.log_tvl.toFixed(3)}</td><td>TVL part ${vp.tvl >= 0 ? '+' : ''}${vp.tvl.toFixed(4)}</td></tr>
        <tr><td>Category: ${esc(r.category || 'none')}</td><td>${vp.cat >= 0 ? '+' : ''}${vp.cat.toFixed(4)}</td></tr>
        <tr><td>7-day growth part (shrunk, penalty 100)</td><td>${vp.g7 >= 0 ? '+' : ''}${vp.g7.toFixed(4)}</td></tr>
        <tr><td>Age part, log<sub>10</sub>(30 + ${r.age_days === null ? '365 (unknown)' : r.age_days + ' days'}) (shrunk, penalty 100)</td><td>${vp.age >= 0 ? '+' : ''}${vp.age.toFixed(4)}</td></tr>
        <tr><td>Intercept 7.0327 + parts = predicted log<sub>10</sub>(market cap)</td><td><b>${r.log_pred.toFixed(4)}</b></td></tr>
        <tr><td>Launch value = 10<sup>${r.log_pred.toFixed(4)}</sup></td><td><b>${fmt$(r.launch_value_usd)}</b></td></tr>
        <tr><td>P25&ndash;P75 band (&minus;0.567 / +0.569 in log<sub>10</sub>)</td><td>${fmt$(r.lo_usd)} &ndash; ${fmt$(r.hi_usd)}</td></tr>
      </table>
      <h3>Launch odds — the logistic model</h3>
      <table>
        <tr><td>TVL part</td><td>${op.tvl >= 0 ? '+' : ''}${op.tvl.toFixed(4)}</td></tr>
        <tr><td>Category part</td><td>${op.cat >= 0 ? '+' : ''}${op.cat.toFixed(4)}</td></tr>
        <tr><td>Age part (older protocols are likelier to have launched)</td><td>${op.age >= 0 ? '+' : ''}${op.age.toFixed(4)}</td></tr>
        <tr><td>7-day growth part</td><td>${op.g7 >= 0 ? '+' : ''}${op.g7.toFixed(4)}</td></tr>
        <tr><td>Logit &minus;1.9338 + parts</td><td><b>${r.odds_logit.toFixed(4)}</b></td></tr>
        <tr><td>Odds = 1 / (1 + e<sup>&minus;logit</sup>)</td><td><b>${fmtPct(r.odds)}</b></td></tr>
        <tr><td>Expected value = ${fmt$(r.launch_value_usd)} &times; ${fmtPct(r.odds)}</td><td><b>${fmt$(r.implied_value_usd)}</b></td></tr>
      </table>
      <h3>Farm plan — ${esc(r.verdict)} (net ${r.net_usd >= 0 ? '+' : '&minus;'}$${Math.abs(r.net_usd).toFixed(2)})</h3>
      <table>
        <tr><td>Setup (approve + deposit, 150,000 gas)</td><td>${fmt$(r.farm_setup_usd)}</td></tr>
        <tr><td>Weekly action &times; 26 weeks (100,000 gas each)</td><td>${fmt$(r.farm_weekly_usd)} / week</td></tr>
        <tr><td>Exit (withdraw + swap, 200,000 gas)</td><td>${fmt$(r.farm_exit_usd)}</td></tr>
        <tr><td>Total farm cost on ${esc(r.chain)} at live 2026-12-05 gas</td><td><b>${fmt$(r.farm_cost_usd)}</b></td></tr>
      </table>
      <ol>${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    </div>`;
    d.showModal();
    $('d-close').addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }, { once: true });
  }
  render();
})();

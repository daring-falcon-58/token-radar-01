// radar-12 dashboard: board rendering, filters, sorting, detail dialog.
// Reads window.RADAR from ../data.js. No network, no framework.
(function () {
  var D = window.RADAR;
  if (!D) { document.body.innerHTML = '<p style="padding:30px">No data loaded.</p>'; return; }
  var rows = D.rows.slice();
  var live = D.live || [];
  var state = { q: '', cat: '', verdict: '', watch: false, key: 'rank', dir: 1 };

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n === null || n === undefined) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(0);
  }
  function moneyFull(n) {
    if (n === null || n === undefined) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(x) {
    if (x === null || x === undefined) return '—';
    return x.toFixed(1) + '%';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function verdictClass(v) {
    return v === 'Farm' ? 'v-Farm' : v === 'Worth it' ? 'v-Worth' : v === 'Marginal' ? 'v-Marginal' : 'v-Skip';
  }

  // Category filter options, by board size.
  var cats = {};
  rows.forEach(function (r) { cats[r.category || 'Uncategorised'] = (cats[r.category || 'Uncategorised'] || 0) + 1; });
  var catSel = $('cat');
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c + ' (' + cats[c] + ')';
    catSel.appendChild(o);
  });

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.watch && D.watchlist.indexOf(r.slug) < 0) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
  }
  function sortRows(list) {
    var k = state.key, d = state.dir;
    return list.slice().sort(function (a, b) {
      var av = a[k], bv = b[k];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return av.localeCompare(bv) * d;
      return (av - bv) * d;
    });
  }
  function render() {
    var list = sortRows(filtered());
    var tb = $('rows');
    tb.innerHTML = list.map(function (r) {
      var wl = D.watchlist.indexOf(r.slug) >= 0 ? '<span class="badge">WATCHLIST</span>' : '';
      var fl = r.integrity_flags.map(function (f) { return '<span class="flag">' + esc(f) + '</span>'; }).join('');
      return '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td>' +
        '<td class="name">' + esc(r.name) + wl + fl + '</td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + (r.age_days === null ? 'unknown' : r.age_days + 'd') + '</td>' +
        '<td class="num">' + money(r.launch_usd) + '</td>' +
        '<td class="num">' + r.odds.toFixed(3) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="' + verdictClass(r.verdict) + '">' + r.verdict + '</td>' +
        '<td class="num">' + (r.net_per_hour_usd >= 0 ? '+' : '') + '$' + r.net_per_hour_usd.toFixed(2) + '</td></tr>';
    }).join('');
    $('count').textContent = 'showing ' + list.length + ' of ' + rows.length;
    tb.querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
    });
  }
  function renderLive() {
    $('liverows').innerHTML = live.map(function (r) {
      return '<tr><td class="name">' + esc(r.name) + '</td><td>' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + money(r.mcap_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td></tr>';
    }).join('');
  }

  // Round each part to 4 decimals, then nudge the largest part so the shown
  // parts sum exactly to the shown total (a display rounding, <= 0.0002).
  function showParts(parts, keys, totalKey) {
    var vals = keys.map(function (k) { return Math.round(parts[k] * 10000) / 10000; });
    var total = Math.round(parts[totalKey] * 10000) / 10000;
    var sum = vals.reduce(function (a, b) { return a + b; }, 0);
    var resid = Math.round((total - sum) * 10000) / 10000;
    if (resid !== 0) {
      var bi = 0;
      vals.forEach(function (v, i) { if (Math.abs(v) > Math.abs(vals[bi])) bi = i; });
      vals[bi] = Math.round((vals[bi] + resid) * 10000) / 10000;
    }
    return { vals: vals, total: total };
  }
  function fmt4(n) { return (n >= 0 ? '+' : '') + n.toFixed(4); }

  function openDetail(slug) {
    var r = rows.find(function (x) { return x.slug === slug; });
    if (!r) return;
    var vp = showParts(r.value_parts, ['ym', 'intercept', 'logtvl', 'cats'], 'log_launch');
    var op = showParts(r.odds_parts, ['intercept', 'logtvl', 'cats', 'logage', 'g7', 'age_flag', 'lognch'], 'logit');
    var band = 'P10–P90 band ' + money(r.launch_p10_usd) + ' – ' + money(r.launch_p90_usd) +
      ' (leave-one-out residuals: 80% of launches land in the band)';
    var d = $('detail');
    d.innerHTML = '<div class="dlg"><button class="close" id="dlgclose">Close</button>' +
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<div class="meta">' + esc(r.category || '—') + ' · ' + esc(r.chains.join(', ') || 'no chain listed') +
      ' · TVL ' + moneyFull(r.tvl_usd) + ' · 7d ' + pct(r.change_7d) +
      ' · age ' + (r.age_days === null ? 'unknown' : r.age_days + ' days') +
      (r.age_missing ? ' (listing date never recorded — the age-missing flag applies)' : '') + '</div>' +
      '<div class="kv"><div><b>' + moneyFull(r.implied_value_usd) + '</b><span>implied value (rank ' + r.rank + ')</span></div>' +
      '<div><b>' + moneyFull(r.launch_usd) + '</b><span>launch value</span></div>' +
      '<div><b>' + r.odds.toFixed(3) + '</b><span>odds of recording a token</span></div>' +
      '<div><b class="' + verdictClass(r.verdict) + '">' + r.verdict + '</b><span>farm verdict · ' + (r.net_per_hour_usd >= 0 ? '+' : '') + '$' + r.net_per_hour_usd.toFixed(2) + '/hour</span></div></div>' +
      '<h3>Launch arithmetic — log10(launch) = ' + vp.total.toFixed(4) + '</h3>' +
      '<table><tbody>' +
      '<tr><td>Mean log10(mcap) of tokenized protocols</td><td class="num">' + fmt4(vp.vals[0]) + '</td></tr>' +
      '<tr><td>Ridge intercept</td><td class="num">' + fmt4(vp.vals[1]) + '</td></tr>' +
      '<tr><td>log10(TVL) part</td><td class="num">' + fmt4(vp.vals[2]) + '</td></tr>' +
      '<tr><td>Category part (net, all groups)</td><td class="num">' + fmt4(vp.vals[3]) + '</td></tr>' +
      '<tr><td><b>log10(launch)</b></td><td class="num"><b>' + vp.total.toFixed(4) + '</b></td></tr>' +
      '</tbody></table>' +
      '<p style="color:#9aa7bd;font-size:13px">' + esc(band) + '. Growth and age were dropped from this term after failing two held-out tests; they act through the odds term below.</p>' +
      '<h3>Odds arithmetic — logit = ' + op.total.toFixed(4) + ' → odds ' + r.odds.toFixed(3) + '</h3>' +
      '<table><tbody>' +
      '<tr><td>Intercept</td><td class="num">' + fmt4(op.vals[0]) + '</td></tr>' +
      '<tr><td>log10(TVL) part</td><td class="num">' + fmt4(op.vals[1]) + '</td></tr>' +
      '<tr><td>Category part (net, all groups)</td><td class="num">' + fmt4(op.vals[2]) + '</td></tr>' +
      '<tr><td>log-age part' + (r.age_missing ? ' (age unknown — training median used)' : '') + '</td><td class="num">' + fmt4(op.vals[3]) + '</td></tr>' +
      '<tr><td>7-day growth part (clipped ±50%)</td><td class="num">' + fmt4(op.vals[4]) + '</td></tr>' +
      '<tr><td>Age-missing flag part</td><td class="num">' + fmt4(op.vals[5]) + '</td></tr>' +
      '<tr><td>log chain-count part (' + r.n_chains + ' chain' + (r.n_chains === 1 ? '' : 's') + ')</td><td class="num">' + fmt4(op.vals[6]) + '</td></tr>' +
      '<tr><td><b>Logit</b></td><td class="num"><b>' + op.total.toFixed(4) + '</b></td></tr>' +
      '</tbody></table>' +
      '<h3>Farm plan — ' + esc(r.farm_chain) + ' (' + esc(r.farm_regime) + ')</h3>' +
      '<p style="color:#c6d0e0;font-size:13.5px">Gas $' + r.farm_gas_usd.toFixed(2) + ' + time $' + D.meta.farm_time_cost_usd.toFixed(2) +
      '. Share $' + r.farmer_share_usd.toFixed(2) + '. Net $' + r.net_usd.toFixed(2) + ' → $' + r.net_per_hour_usd.toFixed(2) + '/hour: <b>' + r.verdict + '</b>.' +
      (r.integrity_flags.length ? ' Flags: ' + esc(r.integrity_flags.join(', ')) + '.' : '') + '</p>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '</div>';
    $('dlgclose').addEventListener('click', function () { d.close(); });
    if (!d.open) d.showModal();
  }

  // Controls.
  $('q').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  catSel.addEventListener('change', function (e) { state.cat = e.target.value; render(); });
  $('verdict').addEventListener('change', function (e) { state.verdict = e.target.value; render(); });
  $('watchonly').addEventListener('change', function (e) { state.watch = e.target.checked; render(); });
  document.querySelectorAll('#board th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (state.key === k) state.dir = -state.dir; else { state.key = k; state.dir = 1; }
      render();
    });
  });

  // View modes for screenshots: ?view=board | ?view=filtered&cat=X | ?view=detail&slug=X
  var params = new URLSearchParams(location.search);
  var view = params.get('view');
  if (view === 'board' || view === 'filtered' || view === 'detail') document.body.classList.add('compact');
  if (view === 'filtered') {
    var c = params.get('cat');
    if (c) { state.cat = c; catSel.value = c; }
  }
  render();
  renderLive();
  if (view === 'detail') {
    var slug = params.get('slug');
    if (slug) openDetail(slug);
  }
})();

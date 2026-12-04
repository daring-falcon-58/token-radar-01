// Token Radar radar-11 dashboard. Reads window.RADAR_DATA (written by
// main.ts beside this page), renders the board, filters, and the detail view
// with the value arithmetic step by step. No network: everything is local.
(function () {
  var D = window.RADAR_DATA;
  var rows = D.rows;

  function money(n) {
    if (n >= 1000000) return '$' + (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return '$' + Math.round(n).toLocaleString('en-US');
    return '$' + n.toFixed(2);
  }
  function moneyFull(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(x) { return (x * 100).toFixed(1) + '%'; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---- header stats + integrity strip counts (from the data, not hardcoded)
  var totalEV = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
  var verdicts = {};
  rows.forEach(function (r) { verdicts[r.verdict] = (verdicts[r.verdict] || 0) + 1; });
  document.getElementById('stats').innerHTML =
    '<div class="stat"><b>' + rows.length + '</b><span>rows</span></div>' +
    '<div class="stat"><b>' + money(totalEV) + '</b><span>total expected value</span></div>' +
    '<div class="stat"><b>' + (verdicts['Farm'] || 0) + ' / ' + (verdicts['Worth it'] || 0) +
    ' / ' + (verdicts['Marginal'] || 0) + ' / ' + (verdicts['Skip'] || 0) +
    '</b><span>Farm / Worth it / Marginal / Skip</span></div>';
  var flagCounts = {};
  var flaggedRows = 0;
  rows.forEach(function (r) {
    if (r.integrity_flags.length) flaggedRows++;
    r.integrity_flags.forEach(function (f) { flagCounts[f] = (flagCounts[f] || 0) + 1; });
  });
  document.getElementById('strip-counts').innerHTML =
    'Of the 198 rows, <b>' + flaggedRows + '</b> carry at least one flag: ' +
    Object.keys(flagCounts).sort().map(function (f) {
      return '<b>' + flagCounts[f] + '</b> ' + esc(f.toLowerCase().replace(/_/g, ' '));
    }).join(', ') + '. Flags change how a missing figure is handled; they never delete a row.';

  // ---- controls
  var cats = [];
  rows.forEach(function (r) { if (cats.indexOf(r.category) < 0) cats.push(r.category); });
  cats.sort();
  var catSel = document.getElementById('cat');
  cats.forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c;
    catSel.appendChild(o);
  });
  var q = document.getElementById('q');
  var sortSel = document.getElementById('sort');
  var watchBox = document.getElementById('watch');
  var flaggedBox = document.getElementById('flagged');

  function verdictClass(v) {
    return v === 'Worth it' ? 'Worth' : v;
  }

  function render() {
    var query = q.value.trim().toLowerCase();
    var cat = catSel.value;
    var list = rows.filter(function (r) {
      if (cat && r.category !== cat) return false;
      if (watchBox.checked && !r.watchlist) return false;
      if (flaggedBox.checked && !r.integrity_flags.length) return false;
      if (query && (r.name + ' ' + r.slug).toLowerCase().indexOf(query) < 0) return false;
      return true;
    });
    var sort = sortSel.value;
    if (sort === 'nph') list.sort(function (a, b) { return b.net_per_hour_usd - a.net_per_hour_usd; });
    else if (sort === 'tvl') list.sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    else if (sort === 'odds') list.sort(function (a, b) { return b.odds - a.odds; });
    else list.sort(function (a, b) { return a.rank - b.rank; });
    var tb = document.getElementById('rows');
    tb.innerHTML = list.map(function (r) {
      var nph = r.net_per_hour_usd;
      var nphCls = nph >= 0 ? 'num-good' : 'num-bad';
      var nphTxt = (nph >= 0 ? '+' : '') + '$' + nph.toFixed(2) + '/h';
      var flags = r.integrity_flags.map(function (f) {
        return '<span class="flag">' + esc(f) + '</span>';
      }).join('');
      return '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b>' +
        (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') +
        '<br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category) + '</td>' +
        '<td>' + money(r.tvl_usd) + '</td>' +
        '<td>' + money(r.launch_usd) + '</td>' +
        '<td>' + pct(r.odds) + '</td>' +
        '<td><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td>' + esc(r.farm_chain) + '</td>' +
        '<td class="' + nphCls + '">' + nphTxt + '</td>' +
        '<td><span class="verdict ' + verdictClass(r.verdict) + '">' + esc(r.verdict) + '</span></td>' +
        '<td>' + flags + '</td></tr>';
    }).join('');
    document.getElementById('count').textContent = list.length + ' of ' + rows.length + ' rows';
    tb.querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
    });
  }

  function openDetail(slug) {
    var r = null;
    rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    var body = document.getElementById('detail-body');
    var flagTxt = r.integrity_flags.length
      ? r.integrity_flags.join(' · ') + ' — see the integrity strip for what each flag means.'
      : 'None. TVL, seven-day growth and listing date are all reported.';
    body.innerHTML =
      '<h2>' + esc(r.name) + ' <span style="color:#9db3a4">#' + r.rank + '</span></h2>' +
      '<p>' + esc(r.category) + ' · TVL ' + moneyFull(r.tvl_usd) + ' · ' + esc(r.slug) +
      (r.watchlist ? ' · <b style="color:#34d399">WATCHLIST</b>' : '') + '</p>' +
      '<h3>Value, step by step</h3>' +
      '<table><tbody>' +
      '<tr><th>Launch value</th><td>10^(7.0277 + logTVL part ' + r.v4_logtvl_part.toFixed(3) +
      ' + category shifts, net ' + r.v4_cat_shift.toFixed(3) + ') = 10^' + r.v4_log10_launch.toFixed(3) +
      ' = <b>' + moneyFull(r.launch_usd) + '</b></td></tr>' +
      '<tr><th>Odds of recording a token</th><td>logistic(' + r.o3_logit.toFixed(3) + ') — TVL part ' +
      r.o3_logtvl_part.toFixed(3) + ', growth part ' + r.o3_g7_part.toFixed(3) +
      ', age part ' + r.o3_age_part.toFixed(3) + ', category shifts, net ' +
      r.o3_cat_shift.toFixed(3) + ' — = <b>' + pct(r.odds) + '</b></td></tr>' +
      '<tr><th>Expected value</th><td>' + moneyFull(r.launch_usd) + ' &times; ' + pct(r.odds) +
      ' = <b>' + moneyFull(r.implied_value_usd) + '</b></td></tr>' +
      '</tbody></table>' +
      '<h3>Farm economics — net per hour</h3>' +
      '<table><tbody>' +
      '<tr><th>Farmer share</th><td>5% of launch value / 10,000 farmers = ' + money(r.farmer_share_usd) + '</td></tr>' +
      '<tr><th>Gas</th><td>' + money(r.farm_gas_usd) + ' on ' + esc(r.farm_chain) +
      ' (regime ' + esc(r.farm_regime) + '; 2.95M gas units, live Dec-5 prices)</td></tr>' +
      '<tr><th>Time</th><td>' + r.farm_hours.toFixed(2) + ' hours at $10/h = ' + money(r.farm_time_usd) + '</td></tr>' +
      '<tr><th>Net</th><td>' + money(r.net_usd) + ' over the farm</td></tr>' +
      '<tr><th>Net per hour</th><td><b>' + (r.net_per_hour_usd >= 0 ? '+' : '') +
      '$' + r.net_per_hour_usd.toFixed(2) + '/h</b> — verdict <b>' + esc(r.verdict) + '</b></td></tr>' +
      '</tbody></table>' +
      '<h3>Integrity</h3><p>' + esc(flagTxt) + '</p>' +
      '<h3>Farm plan</h3><ol>' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>';
    document.getElementById('detail').showModal();
  }

  [q, catSel, sortSel, watchBox, flaggedBox].forEach(function (el) {
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  // Deep links for screenshots: #detail=<slug> opens a row, #cat=<category>
  // filters, #view=board|filtered hides the strip + method so the table
  // starts at the top (same page, no scrolling needed for the shot).
  var hash = (location.hash || '').slice(1);
  var params = new URLSearchParams(hash);
  if (params.get('view') === 'board' || params.get('view') === 'filtered') {
    document.body.classList.add('compact');
  }
  if (params.get('cat')) { catSel.value = params.get('cat'); }
  render();
  if (params.get('detail')) { openDetail(params.get('detail')); }
})();

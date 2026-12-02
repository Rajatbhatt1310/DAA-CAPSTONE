'use strict';
/* RouteForge front-end: every algorithm result comes from the Python API; this file only replays it. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const byId = a => Object.fromEntries(a.map(x => [x.id, x]));
const ekey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const f1 = x => Number(x).toFixed(1);
const PAL = ['#22d3ee', '#60a5fa', '#a78bfa', '#f472b6', '#fb7185', '#fbbf24'];
const legColor = (k, n) => PAL[n <= 1 ? 0 : Math.round(k / (n - 1) * (PAL.length - 1))];
const DEPOT = 'DEPOT';

let D = null, NODE = {}, PARCEL = {}, BENCH = null, VERIFY = null, current = 1;
const visited = new Set([1]);
const STOPPERS = [];
const stopAll = () => STOPPERS.forEach(s => s.stop());

const PHASES = [
  ['Problem Design', 'model & plan'], ['Prioritize & Pack', 'merge sort + knapsack'],
  ['Route Maker', 'Dijkstra + TSP'], ['Performance', 'benchmark & optimize'], ['Report & Demo', 'results & evidence']
];

/* ---------------------------------------------------------------- stepper */
function makeStepper(root, { count, onChange }) {
  root.innerHTML = `<div class="stp">
    <button data-a="first" title="Restart">⏮</button><button data-a="prev" title="Back">◀</button>
    <button data-a="play" class="primary">▶ Play</button>
    <button data-a="next" title="Next step">▶▶</button><button data-a="last" title="Skip to end">⏭</button>
    <div class="bar"><i></i></div><span class="cnt"></span>
    <select class="spd" title="Speed"><option value="1600">0.5×</option><option value="900" selected>1×</option><option value="420">2×</option></select></div>`;
  let i = 0, timer = null;
  const bar = $('.bar i', root), cnt = $('.cnt', root), play = $('[data-a=play]', root), spd = $('.spd', root);
  const stop = () => { clearInterval(timer); timer = null; play.textContent = '▶ Play'; play.classList.remove('on'); };
  const set = n => {
    i = Math.max(0, Math.min(count - 1, n));
    bar.style.width = (count > 1 ? i / (count - 1) * 100 : 100) + '%';
    cnt.textContent = `step ${i}/${count - 1}`;
    onChange(i);
    if (i >= count - 1 && timer) stop();
  };
  const start = () => {
    if (i >= count - 1) set(0);
    play.textContent = '❚❚ Pause'; play.classList.add('on');
    clearInterval(timer); timer = setInterval(() => set(i + 1), +spd.value);
  };
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'play') { timer ? stop() : start(); return; }
    stop(); set(a === 'first' ? 0 : a === 'prev' ? i - 1 : a === 'next' ? i + 1 : count - 1);
  };
  spd.onchange = () => { if (timer) start(); };
  const api = { set, stop, get: () => i };
  STOPPERS.push(api);
  return api;
}

/* ---------------------------------------------------------------- graph drawing */
const GW = 940, GH = 700;
function layout() {
  const ns = D.city.nodes, pad = 70;
  const xs = ns.map(n => n.x), ys = ns.map(n => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const sc = Math.min((GW - 2 * pad) / (maxX - minX || 1), (GH - 2 * pad) / (maxY - minY || 1));
  const ox = (GW - (maxX - minX) * sc) / 2, oy = (GH - (maxY - minY) * sc) / 2;
  const pos = {};
  ns.forEach(n => pos[n.id] = { x: ox + (n.x - minX) * sc, y: oy + (n.y - minY) * sc });
  return pos;
}
function drawGraph(svg, o = {}) {
  const pos = layout();
  svg.setAttribute('viewBox', `0 0 ${GW} ${GH}`);
  let h = `<defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  for (const e of D.city.edges) {
    const a = pos[e.u], b = pos[e.v], c = (o.edgeCls && o.edgeCls[ekey(e.u, e.v)]) || '';
    h += `<line class="edge ${c}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  }
  if (o.weights !== false) for (const e of D.city.edges) {
    const a = pos[e.u], b = pos[e.v];
    h += `<text class="ew" x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 + 3}">${f1(e.w)}</text>`;
  }
  for (const ov of o.overlays || []) {
    const pts = ov.path.map(id => pos[id]); if (pts.length < 2) continue;
    const d = 'M' + pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L');
    h += `<path d="${d}" pathLength="1" class="route ${ov.anim ? 'draw' : ''}" stroke="${ov.color}" filter="url(#glow)"/>`;
    const a = pts[pts.length - 2], b = pts[pts.length - 1];
    const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    h += `<polygon class="arrow ${ov.anim ? 'pop' : ''}" points="-8,-7 9,0 -8,7" fill="${ov.color}" transform="translate(${a.x + (b.x - a.x) * .62},${a.y + (b.y - a.y) * .62}) rotate(${ang})"/>`;
  }
  for (const d of o.dashed || []) {
    const a = pos[d.from], b = pos[d.to];
    h += `<line class="cand ${d.pick ? 'pick' : ''}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    h += `<text class="cl ${d.pick ? 'pick' : ''}" x="${a.x + (b.x - a.x) * .4}" y="${a.y + (b.y - a.y) * .4 - 5}">${d.label}</text>`;
  }
  for (const n of D.city.nodes) {
    const p = pos[n.id], isD = n.id === DEPOT;
    const c = (o.nodeCls && o.nodeCls[n.id]) || 'n-dim';
    const lab = o.nodeLabel && o.nodeLabel[n.id] !== undefined ? o.nodeLabel[n.id] : (isD ? '⌂' : n.id);
    h += `<g class="node ${c} ${isD ? 'n-depot' : ''}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">`;
    h += isD ? `<polygon class="shape" points="0,-23 20,-11.5 20,11.5 0,23 -20,11.5 -20,-11.5"/>` : `<circle class="shape" r="17"/>`;
    if (o.rings && o.rings.has(n.id)) h += `<circle class="ring" r="26"/>`;
    h += `<text class="lab" dy="4.5">${lab}</text><text class="nm" y="${isD ? 40 : 35}">${n.name}</text>`;
    if (o.tags && o.tags[n.id] !== undefined) h += `<g transform="translate(0,-33)"><rect class="tagbg" x="-26" y="-9" width="52" height="18" rx="9"/><text class="tag">${o.tags[n.id]}</text></g>`;
    h += `</g>`;
  }
  svg.innerHTML = h;
}

/* ---------------------------------------------------------------- FLIP card animation */
function flipRender(box, order, decorate) {
  const els = box._els || (box._els = new Map());
  const first = new Map();
  els.forEach((e, id) => first.set(id, e.getBoundingClientRect()));
  order.forEach((id, pos) => {
    let e = els.get(id);
    if (!e) {
      const p = PARCEL[id];
      e = document.createElement('div');
      e.innerHTML = `<b>${p.id}</b><span class="dest">${p.dest}</span><span class="dl">⏱ ${p.deadline}h</span><span class="st">${'★'.repeat(p.priority)}<em>${'★'.repeat(5 - p.priority)}</em></span>`;
      els.set(id, e);
    }
    decorate(e, pos);
    box.appendChild(e);
  });
  els.forEach((e, id) => {
    const a = first.get(id); if (!a) return;
    const b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (dx || dy) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}

/* ---------------------------------------------------------------- PHASE 1 */
function renderP1() {
  $('#p1-cap').textContent = D.capacity;
  $('#p1-count').textContent = `${D.parcels.length} parcels · ${D.city.nodes.length} nodes · ${D.city.edges.length} roads`;
  $('#p1-table').innerHTML = `<thead><tr><th>id</th><th>dest</th><th>kg</th><th>value ₹</th><th>priority</th><th>deadline</th></tr></thead><tbody>` +
    D.parcels.map(p => `<tr><td><b>${p.id}</b></td><td>${p.dest}</td><td>${p.weight}</td><td>${p.value}</td><td class="stars">${'★'.repeat(p.priority)}<em>${'★'.repeat(5 - p.priority)}</em></td><td>${p.deadline}h</td></tr>`).join('') + `</tbody>`;
  const cnt = {}; D.parcels.forEach(p => cnt[p.dest] = (cnt[p.dest] || 0) + 1);
  const nodeCls = {}, tags = {};
  D.city.nodes.forEach(n => { if (cnt[n.id]) { nodeCls[n.id] = 'n-stop'; tags[n.id] = cnt[n.id] + ' pkg'; } });
  drawGraph($('#p1-graph'), { nodeCls, tags });
  const steps = [
    ['INPUT', 'CSV data', 'parcels.csv + nodes/edges csv', 'O(n + E)'],
    ['SORT', 'Merge sort', 'urgent parcels first', 'O(n log n)'],
    ['PACK', '0/1 Knapsack DP', 'best value within van capacity', 'O(n · W)'],
    ['PATHS', 'Dijkstra', 'shortest road km between stops', 'O((V+E) log V) × k'],
    ['ROUTE', 'Nearest-neighbour TSP', 'visit order from depot and back', 'O(k²)'],
    ['OUTPUT', 'Route + report', 'sequence, km, runtimes, charts', '']
  ];
  $('#p1-flow').innerHTML = steps.map((s, i) => `<div class="fnode"><small>${String(i).padStart(2, '0')} · ${s[0]}</small><b>${s[1]}</b><span>${s[2]}</span><div class="cx">${s[3]}</div></div>` + (i < steps.length - 1 ? '<div class="farrow">➜</div>' : '')).join('');
  $('#p1-algos').innerHTML = `<thead><tr><th>Task</th><th>Algorithm</th><th>Why it suits the problem</th><th>Complexity</th></tr></thead><tbody>
   <tr><td>Prioritise parcels</td><td>Merge sort</td><td>Stable (ties keep arrival order) and O(n log n) in the worst case, unlike quicksort or bubble sort.</td><td>O(n log n)</td></tr>
   <tr><td>Fill the van</td><td>0/1 knapsack (DP)</td><td>Parcels cannot be split and greedy-by-value is not optimal, so DP gives the exact best subset.</td><td>O(n·W) time and space</td></tr>
   <tr><td>Road distances</td><td>Dijkstra (min-heap)</td><td>Road lengths are non-negative, so Dijkstra is correct and fast on sparse graphs.</td><td>O((V+E) log V) per source</td></tr>
   <tr><td>Delivery order</td><td>Nearest-neighbour TSP</td><td>TSP is NP-hard. NN is a fast approximation, checked against 2-opt and brute force.</td><td>O(k²)</td></tr></tbody>`;
}

/* ---------------------------------------------------------------- PHASE 2 */
let sortStp = null, knapStp = null;
function renderP2() {
  const n = D.sort.frames.length;
  $('#sort-viz').innerHTML = ''; $('#sort-viz')._els = null;
  $('#sort-result').classList.remove('show');
  $('#sort-table').innerHTML = `<thead><tr><th>rank</th><th>id</th><th>dest</th><th>deadline</th><th>priority</th><th>kg</th><th>value ₹</th></tr></thead><tbody>` +
    D.sort.order.map((id, k) => { const p = PARCEL[id]; return `<tr><td>${k + 1}</td><td><b>${id}</b></td><td>${p.dest}</td><td>${p.deadline}h</td><td class="stars">${'★'.repeat(p.priority)}<em>${'★'.repeat(5 - p.priority)}</em></td><td>${p.weight}</td><td>${p.value}</td></tr>`; }).join('') + `</tbody>`;
  sortStp = makeStepper($('#sort-ctl'), { count: n, onChange: renderSort });
  sortStp.set(0);

  const K = D.knapsack, m = K.order.length;
  knapStp = makeStepper($('#knap-ctl'), { count: 2 * m + 2, onChange: renderKnap });
  knapStp.set(0);
}
function renderSort(i) {
  const F = D.sort.frames, f = F[i], last = i === F.length - 1, n = f.arr.length;
  flipRender($('#sort-viz'), f.arr, (e, pos) => {
    let c = 'pc';
    if (last) c += ' ok';
    else if (f.type === 'split') c += pos >= f.lo && pos < f.mid ? ' L' : pos >= f.mid && pos < f.hi ? ' R' : ' dim';
    else if (f.type === 'merge') c += pos >= f.lo && pos < f.hi ? ' M' : ' dim';
    e.className = c; e.dataset.pos = pos + 1;
  });
  let t;
  if (f.type === 'init') t = `<b>Input</b> · ${n} parcels in arrival order. Sort key is <code>(deadline ↑, priority ↓)</code>. Merge sort <i>divides</i> the list down to single parcels, then <i>merges</i> sorted halves back together. T(n) = 2T(n/2) + O(n) = O(n log n).`;
  else if (f.type === 'split') t = `<b>Divide</b> positions ${f.lo + 1}–${f.hi} into a <span class="c-cyan">left half (${f.mid - f.lo})</span> and a <span class="c-violet">right half (${f.hi - f.mid})</span>.`;
  else t = `<b class="c-amber">Merge</b> two sorted runs into positions ${f.lo + 1}–${f.hi}, always taking the smaller front element. Comparisons so far: <b>${f.comparisons}</b>.`;
  if (last) t += ` <b class="c-cyan">Sorted.</b> Total comparisons: <b>${D.sort.comparisons}</b> (bubble sort would need up to ${n * (n - 1) / 2}).`;
  $('#sort-note').innerHTML = t;
  $('#sort-result').classList.toggle('show', last);
}
function renderKnap(s) {
  const K = D.knapsack, n = K.order.length, W = D.capacity, T = K.table;
  const rows = Math.min(s, n);
  const btTo = s > n ? Math.min(s - n - 1, K.path.length - 1) : -1;
  const fin = s === 2 * n + 1;
  const best = Math.max(1, T[n][W]);
  const pm = new Map(); for (let j = 0; j <= btTo; j++) pm.set(K.path[j].i + ',' + K.path[j].w, K.path[j]);
  const nowCell = btTo >= 0 ? K.path[btTo] : null;
  const chosenRows = new Set(K.chosen.map(i => i + 1));
  let h = `<thead><tr><th>parcel \\ capacity</th>` + Array.from({ length: W + 1 }, (_, w) => `<th>${w}</th>`).join('') + `</tr></thead><tbody>`;
  for (let i = 0; i <= n; i++) {
    const cls = (i === s && s <= n && s > 0) ? 'cur' : (fin && chosenRows.has(i) ? 'chosen' : '');
    const lab = i === 0 ? 'no parcels' : `${fin && chosenRows.has(i) ? '✔ ' : ''}${K.order[i - 1]}<small>${K.weights[i - 1]}kg · ₹${K.values[i - 1]}</small>`;
    h += `<tr class="${cls}"><th>${lab}</th>`;
    for (let w = 0; w <= W; w++) {
      if (i > rows) { h += `<td class="blank">·</td>`; continue; }
      const v = T[i][w], key = i + ',' + w, p = pm.get(key);
      const c = p ? 'bt' + (p.take ? ' take' : '') + (nowCell && nowCell.i === i && nowCell.w === w ? ' now' : '') : '';
      h += `<td class="${c}" style="background:rgba(34,211,238,${(0.03 + 0.4 * v / best).toFixed(3)})">${v}</td>`;
    }
    h += `</tr>`;
  }
  $('#knap-table').innerHTML = h + `</tbody>`;
  let t;
  if (s === 0) t = `<b>Base case</b> · with no parcels, dp[0][c] = 0 for every capacity c. Rows will be filled one parcel at a time (parcels are processed in the sorted order from 2A). Table size: ${n + 1} × ${W + 1} = ${(n + 1) * (W + 1)} cells.`;
  else if (s <= n) { const id = K.order[s - 1], w = K.weights[s - 1], v = K.values[s - 1]; t = `<b>Row ${s}</b> · parcel <b>${id}</b> (${w} kg, ₹${v}). For each capacity c: <code>dp[${s}][c] = max( dp[${s - 1}][c], dp[${s - 1}][c−${w}] + ${v} )</code>. Capacities below ${w} kg cannot hold it and copy the row above. Best so far at full capacity: <b class="c-cyan">₹${T[s][W]}</b>.`; }
  else if (!fin) {
    const c = K.path[btTo], id = K.order[c.i - 1];
    t = `<b>Backtrack ${btTo + 1}/${n}</b> · at (row ${c.i}, capacity ${c.w}): dp = ${T[c.i][c.w]} vs the row above = ${T[c.i - 1][c.w]}. ` + (c.take ? `Different, so <b class="c-rose">TAKE ${id}</b> and reduce capacity by ${K.weights[c.i - 1]} kg.` : `Same value, so <b>skip ${id}</b>.`);
  } else t = `<b class="c-cyan">Optimal packing found.</b> Maximum value ₹${K.best_value} using ${K.weight_used} of ${W} kg. Rose cells mark the parcels taken during backtracking.`;
  $('#knap-note').innerHTML = t;
  const sum = $('#knap-summary');
  sum.classList.toggle('show', fin);
  if (fin) sum.innerHTML = `<div class="sumrow"><span>value <b>₹${K.best_value}</b></span><span>weight <b>${K.weight_used}</b> / ${W} kg</span><span>${K.selected.length} of ${K.order.length} parcels (${Math.round(100 * K.best_value / K.total_value_all)}% of total value)</span></div>
    <div class="meter"><i style="width:${100 * K.weight_used / W}%"></i></div>
    <div class="chips">${K.selected.map(id => `<span class="chip sel">✔ ${id} · ${PARCEL[id].dest}</span>`).join('')}${K.skipped.map(id => `<span class="chip skip">${id}</span>`).join('')}</div>`;
}

/* ---------------------------------------------------------------- PHASE 3 */
let p3 = { tab: 'dij', route: 'nn' }, p3Stp = null;
const nm = id => (NODE[id] ? NODE[id].name : id);
function setLegend(items) { $('#p3-legend').innerHTML = items.map(([c, t]) => `<span><i class="lg ${c}"></i>${t}</span>`).join(''); }
function setP3Tab(tab) {
  stopAll(); p3.tab = tab;
  $$('#p3-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const ctl = $('#p3-ctl');
  if (tab === 'route') {
    const R = D.tsp.routes;
    const opts = [['nn', 'Nearest-neighbour'], ['two_opt', '2-opt improved'], ['optimal', 'Brute-force optimal']].filter(o => R[o[0]]);
    ctl.innerHTML = `<div class="seg" id="p3-seg">${opts.map(o => `<button data-r="${o[0]}" class="${p3.route === o[0] ? 'on' : ''}">${o[1]} · ${f1(R[o[0]].total)} km</button>`).join('')}</div><div id="p3-stp"></div>`;
    $('#p3-seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; p3.route = b.dataset.r; setP3Tab('route'); };
    const legs = R[p3.route].legs;
    p3Stp = makeStepper($('#p3-stp'), { count: legs.length + 1, onChange: renderRoute });
    setLegend([['dp', 'depot'], ['do', 'visited stop (number = order)'], ['st', 'colored line = road path of each leg']]);
    p3Stp.set(legs.length);
  } else if (tab === 'nn') {
    ctl.innerHTML = '<div id="p3-stp"></div>';
    p3Stp = makeStepper($('#p3-stp'), { count: D.tsp.nn_frames.length + 1, onChange: renderNN });
    setLegend([['dp', 'depot'], ['st', 'unvisited stop'], ['do', 'visited (number = order)'], ['cu', 'chosen next stop']]);
    p3Stp.set(0);
  } else {
    ctl.innerHTML = '<div id="p3-stp"></div>';
    p3Stp = makeStepper($('#p3-stp'), { count: D.dijkstra.frames.length + 1, onChange: renderDij });
    setLegend([['cu', 'node being settled'], ['do', 'settled (dist final)'], ['vi', 'frontier (tentative dist)'], ['st', 'delivery stop (dashed ring)']]);
    p3Stp.set(0);
  }
}
function renderDij(s) {
  const F = D.dijkstra.frames, f = s > 0 ? F[s - 1] : null;
  const done = new Set(f ? f.done : []), dist = f ? f.dist : { [DEPOT]: 0 }, prev = f ? f.prev : {};
  const nodeCls = {}, tags = {}, edgeCls = {};
  D.city.nodes.forEach(n => {
    nodeCls[n.id] = f && n.id === f.u ? 'n-cur' : done.has(n.id) ? 'n-done' : (n.id in dist) ? 'n-front' : 'n-dim';
    if (n.id in dist) tags[n.id] = f1(dist[n.id]);
  });
  if (!f) nodeCls[DEPOT] = 'n-cur';
  done.forEach(v => { if (prev[v]) edgeCls[ekey(v, prev[v])] = 'e-tree'; });
  if (f) f.relax.forEach(r => { edgeCls[ekey(f.u, r.v)] = r.improved ? 'e-relax' : 'e-skip'; });
  drawGraph($('#p3-graph'), { nodeCls, tags, edgeCls, rings: new Set(D.stops) });
  let t;
  if (!f) t = `<b>Initialise</b> · dist[DEPOT] = 0 and every other node = ∞. A min-heap always hands over the unsettled node with the smallest tentative distance. Blue edges will form the shortest-path tree.`;
  else {
    const rl = f.relax.map(r => `<div>→ <b>${nm(r.v)}</b>: ${f1(f.d)} + ${r.w} = ${f1(r.nd)} ${r.improved ? '<span class="c-amber">✔ improved</span>' : `<span class="muted">kept ${f1(f.dist[r.v])}</span>`}</div>`).join('') || '<div class="muted">no unsettled neighbours</div>';
    t = `<b>Settle ${nm(f.u)}</b> at <b>${f1(f.d)} km</b> (step ${s}/${F.length}). Relax its roads:<div style="margin-top:6px;font:12.5px var(--mono)">${rl}</div>`;
  }
  $('#p3-note').innerHTML = t;
  $('#p3-info').innerHTML = `<div class="muted" style="margin:6px 0 2px">Shortest road distance depot → stop</div><div class="dlist">` +
    D.stops.map(id => `<span class="chip ${done.has(id) ? 'sel' : ''}">${nm(id)} ${done.has(id) ? f1(dist[id]) + ' km ✔' : (id in dist ? '~' + f1(dist[id]) : '∞')}</span>`).join('') + `</div>`;
}
function routeOverlays(legs, upTo, animLast) {
  return legs.slice(0, upTo).map((l, k) => ({ path: l.path, color: legColor(k, legs.length), anim: animLast && k === upTo - 1 }));
}
function renderNN(s) {
  const F = D.tsp.nn_frames, legs = D.tsp.routes.nn.legs, f = s > 0 ? F[s - 1] : null;
  const stops = new Set(D.stops), nodeCls = {}, nodeLabel = {}, dashed = [];
  D.city.nodes.forEach(n => nodeCls[n.id] = stops.has(n.id) ? 'n-stop' : 'n-dim');
  let t, info = '';
  if (!f) {
    t = `<b>Start at the depot.</b> ${D.stops.length} stops to visit. Greedy rule: from the current stop always drive to the <b>nearest unvisited stop</b> (by Dijkstra road distance), then finally return to the depot.`;
  } else {
    f.route.forEach((id, k) => { if (k > 0 && id !== DEPOT) { nodeCls[id] = 'n-done'; nodeLabel[id] = k; } });
    nodeCls[f.chosen] = 'n-cur';
    f.cands.forEach(c => dashed.push({ from: f.from, to: c.node, label: f1(c.dist), pick: c.node === f.chosen }));
    const back = f.chosen === DEPOT;
    t = back ? `<b>All stops visited.</b> Return from <b>${nm(f.from)}</b> to the depot (${f1(f.dist)} km). Tour length = <b class="c-cyan">${f1(f.total)} km</b>.`
      : `<b>Step ${s}</b> · at <b>${nm(f.from)}</b>, ${f.cands.length} unvisited stop${f.cands.length > 1 ? 's' : ''}. Nearest is <b class="c-amber">${nm(f.chosen)}</b> at ${f1(f.dist)} km. Distance so far: <b>${f1(f.total)} km</b>.`;
    info = `<div class="muted" style="margin:6px 0">candidates from ${nm(f.from)} (road km)</div>` +
      f.cands.map(c => `<div class="cand-row ${c.node === f.chosen ? 'pick' : ''}"><span>${c.node === f.chosen ? '★ ' : ''}${nm(c.node)}</span><span>${f1(c.dist)} km</span></div>`).join('') +
      `<div class="muted" style="margin-top:10px">route so far</div><div class="chips">${f.route.map(id => `<span class="chip ${id === DEPOT ? 'dep' : 'stop'}">${id === DEPOT ? 'DEPOT' : id}</span>`).join('')}</div>`;
  }
  drawGraph($('#p3-graph'), { nodeCls, nodeLabel, dashed, overlays: routeOverlays(legs, s, true), rings: new Set() });
  $('#p3-note').innerHTML = t; $('#p3-info').innerHTML = info;
}
function renderRoute(s) {
  const R = D.tsp.routes[p3.route], legs = R.legs, nodeCls = {}, nodeLabel = {}, stops = new Set(D.stops);
  D.city.nodes.forEach(n => nodeCls[n.id] = stops.has(n.id) ? 'n-stop' : 'n-dim');
  R.route.forEach((id, k) => { if (id !== DEPOT && k <= s) { nodeCls[id] = 'n-done'; nodeLabel[id] = k; } });
  if (s > 0 && legs[s - 1]) { const to = legs[s - 1].to; nodeCls[to] = 'n-cur'; if (to !== DEPOT) nodeLabel[to] = s; }
  drawGraph($('#p3-graph'), { nodeCls, nodeLabel, overlays: routeOverlays(legs, s, true) });
  const nn = D.tsp.routes.nn.total, cmp = [['Nearest-neighbour', D.tsp.routes.nn], ['2-opt improved', D.tsp.routes.two_opt], ['Brute-force optimal', D.tsp.routes.optimal]].filter(x => x[1]);
  $('#p3-note').innerHTML = s === 0 ? `<b>${p3.route === 'nn' ? 'Nearest-neighbour' : p3.route === 'two_opt' ? '2-opt' : 'Optimal'} route</b> · ${legs.length} legs, ${f1(R.total)} km in total. Step through to see every leg drawn along the real roads.`
    : `<b>Leg ${s}/${legs.length}</b> · ${nm(legs[s - 1].from)} → ${nm(legs[s - 1].to)}, ${f1(legs[s - 1].dist)} km${s === legs.length ? `. <b class="c-cyan">Tour complete: ${f1(R.total)} km.</b>` : '.'}`;
  let cum = 0;
  $('#p3-info').innerHTML = `<table class="tbl"><thead><tr><th>#</th><th>leg</th><th>km</th><th>Σ</th></tr></thead><tbody>` + legs.map((l, k) => {
    cum += l.dist; const via = l.path.slice(1, -1).map(nm).join(' → ');
    return `<tr class="${k >= s ? 'dimrow' : k === s - 1 ? 'hl' : ''}"><td>${k + 1}</td><td>${nm(l.from)} → ${nm(l.to)}${via ? `<br><span class="muted">via ${via}</span>` : ''}</td><td>${f1(l.dist)}</td><td>${f1(cum)}</td></tr>`;
  }).join('') + `</tbody></table>` +
    `<div class="chips">${cmp.map(([n, r]) => `<span class="chip ${r.total === R.total ? 'sel' : ''}">${n}: ${f1(r.total)} km</span>`).join('')}</div>` +
    (D.tsp.approx_ratio ? `<p class="muted" style="margin-top:10px">Nearest-neighbour is ${f1((D.tsp.approx_ratio - 1) * 100)}% above the optimum on this instance (ratio ${D.tsp.approx_ratio}).</p>` : `<p class="muted" style="margin-top:10px">Brute force is skipped above ${D.tsp.brute_force_limit} stops (k! growth).</p>`);
}

/* ---------------------------------------------------------------- PHASE 4 */
function lineChart(title, xs, series) {
  const w = 520, h = 300, m = { l: 58, r: 16, t: 14, b: 40 }, iw = w - m.l - m.r, ih = h - m.t - m.b;
  const vals = series.flatMap(s => s.data).filter(v => v > 0);
  let lo = Math.pow(10, Math.floor(Math.log10(Math.min(...vals)))), hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...vals))));
  if (lo === hi) hi = lo * 10;
  const lx = v => Math.log10(v), x0 = lx(xs[0]), x1 = lx(xs[xs.length - 1]);
  const X = v => m.l + (lx(v) - x0) / (x1 - x0) * iw;
  const Y = v => m.t + ih - (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * ih;
  let g = '';
  for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e++) {
    const v = Math.pow(10, e), y = Y(v);
    g += `<line class="gr" x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}"/><text class="axl" x="${m.l - 8}" y="${y + 3}" text-anchor="end">${+v.toPrecision(2)}</text>`;
  }
  xs.forEach(x => g += `<line class="gr" y1="${m.t}" y2="${m.t + ih}" x1="${X(x)}" x2="${X(x)}"/><text class="axl" x="${X(x)}" y="${h - 20}" text-anchor="middle">${x}</text>`);
  g += `<line class="ax" x1="${m.l}" x2="${w - m.r}" y1="${m.t + ih}" y2="${m.t + ih}"/><line class="ax" x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${m.t + ih}"/>`;
  g += `<text class="axl" x="${m.l + iw / 2}" y="${h - 4}" text-anchor="middle">parcels (n), log scale</text><text class="axl" transform="translate(12 ${m.t + ih / 2}) rotate(-90)" text-anchor="middle">ms, log scale</text>`;
  series.forEach(s => {
    const pts = s.data.map((v, i) => `${X(xs[i]).toFixed(1)},${Y(v).toFixed(1)}`);
    g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.6" ${s.dash ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round" style="filter:drop-shadow(0 0 5px ${s.color}88)"/>`;
    s.data.forEach((v, i) => g += `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3.4" fill="#070c1b" stroke="${s.color}" stroke-width="2"><title>${s.name} · n=${xs[i]} · ${v} ms</title></circle>`);
  });
  return `<div class="card"><div class="cl-title">${title}</div><svg viewBox="0 0 ${w} ${h}">${g}</svg><div class="leg">${series.map(s => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('')}</div></div>`;
}
const BKEYS = { merge_sort: 'Merge sort', knapsack_2d: 'Knapsack DP (2-D)', dijkstra_heap: 'Dijkstra ×1 (heap)', distance_matrix: 'Dijkstra × k stops', nn_tsp: 'NN TSP' };
function renderBench() {
  const B = BENCH, S = B.series, xs = B.sizes, C = { cy: '#22d3ee', vi: '#a78bfa', am: '#fbbf24', ro: '#fb7185', bl: '#60a5fa' };
  $('#b-charts').innerHTML =
    lineChart('Major pipeline steps', xs, [{ name: 'Merge sort', data: S.merge_sort, color: C.cy }, { name: 'Knapsack DP', data: S.knapsack_2d, color: C.vi }, { name: 'Dijkstra ×1', data: S.dijkstra_heap, color: C.am }, { name: 'Dijkstra × k stops', data: S.distance_matrix, color: C.ro }, { name: 'NN TSP', data: S.nn_tsp, color: C.bl }]) +
    lineChart('Sorting: merge vs bubble vs built-in', xs, [{ name: 'Merge sort O(n log n)', data: S.merge_sort, color: C.cy }, { name: 'Bubble sort O(n²)', data: S.bubble_sort, color: C.ro }, { name: 'Python sorted()', data: S.builtin_sort, color: C.am, dash: 1 }]) +
    lineChart('Knapsack: 2-D table vs 1-D array', xs, [{ name: '2-D table (with backtrack)', data: S.knapsack_2d, color: C.vi }, { name: '1-D rolling array', data: S.knapsack_1d, color: C.cy }]) +
    lineChart('Dijkstra: heap vs O(V²) scan', xs, [{ name: 'Min-heap', data: S.dijkstra_heap, color: C.cy }, { name: 'Naive array scan', data: S.dijkstra_naive, color: C.ro }]);
  const rows = xs.map((n, i) => `<tr><td><b>${n}</b></td>${['merge_sort', 'knapsack_2d', 'dijkstra_heap', 'distance_matrix', 'nn_tsp'].map(k => `<td>${S[k][i]}</td>`).join('')}<td>${B.meta[i].selected}</td><td>${B.meta[i].stops}</td></tr>`).join('');
  $('#b-table').innerHTML = `<thead><tr><th>n parcels</th>${Object.values(BKEYS).map(v => `<th>${v}</th>`).join('')}<th>selected</th><th>stops</th></tr></thead><tbody>${rows}</tbody>`;
  const L = xs.length - 1, N = xs[L], g = k => S[k][L];
  const main = ['merge_sort', 'knapsack_2d', 'distance_matrix', 'nn_tsp'], tot = main.reduce((a, k) => a + g(k), 0);
  const top = [...main].sort((a, b) => g(b) - g(a));
  $('#b-notes').innerHTML = `<ul>
    <li><b>Bottleneck.</b> At n = ${N}, ${BKEYS[top[0]]} (${g(top[0])} ms) and ${BKEYS[top[1]]} (${g(top[1])} ms) take ${Math.round(100 * (g(top[0]) + g(top[1])) / tot)}% of the pipeline. Sorting and TSP stay in the low milliseconds.</li>
    <li><b>Merge sort vs bubble sort.</b> ${(g('bubble_sort') / g('merge_sort')).toFixed(0)}× faster at n = ${N}, and the gap keeps widening as n grows (O(n log n) vs O(n²)).</li>
    <li><b>Heap Dijkstra vs naive.</b> ${(g('dijkstra_naive') / g('dijkstra_heap')).toFixed(0)}× faster at ${B.meta[L].nodes} nodes; road graphs are sparse, so a heap pays off.</li>
    <li><b>Knapsack memory.</b> A 1-D array is ${Math.round(100 * (1 - g('knapsack_1d') / g('knapsack_2d')))}% faster and uses O(W) instead of O(nW) memory, but it loses the table needed for backtracking. Future fix: keep a compact take/skip bit-matrix.</li>
    <li><b>Distance matrix.</b> It runs one Dijkstra per stop. Future fixes: stop each run once all stops are settled, or run it in parallel.</li>
    <li><b>Route quality.</b> Nearest-neighbour is fast (O(k²)) but not optimal. A 2-opt pass fixes crossings and is the next improvement (see Phase 3C).</li></ul>`;
  const T = D.timings_ms, lab = { merge_sort: 'Merge sort', knapsack_dp: 'Knapsack DP', dijkstra_single: 'Dijkstra ×1', distance_matrix: 'Dijkstra × k', nn_tsp: 'NN TSP', two_opt: '2-opt', brute_force: 'Brute force' };
  const mx = Math.max(...Object.values(T));
  $('#b-run-bars').innerHTML = Object.keys(lab).filter(k => k in T).map(k => `<div class="hbar"><span>${lab[k]}</span><div class="tr"><i style="width:${Math.max(2, 100 * T[k] / mx)}%"></i></div><span>${T[k]} ms</span></div>`).join('') +
    `<p class="muted" style="margin-top:8px">Brute force is the exact optimum used only to measure approximation quality. Its k! cost is why it is limited to ${D.tsp.brute_force_limit} stops.</p>`;
}
function renderVerify() {
  $('#b-verify').innerHTML = VERIFY.map(c => `<div class="vrow ${c.passed ? '' : 'bad'}"><span class="ic">${c.passed ? '✓' : '✕'}</span><div>${c.name}<small>${c.detail}</small></div></div>`).join('');
}
async function loadBench(force) {
  const st = $('#b-status');
  if (!BENCH || force) {
    st.textContent = 'running benchmark…'; $('#b-run').disabled = true;
    try { BENCH = await (await fetch('/api/benchmark')).json(); st.textContent = `done · ${BENCH.sizes.length} sizes, median of repeated runs`; }
    catch (e) { st.textContent = 'benchmark failed: ' + e; }
    $('#b-run').disabled = false;
  }
  if (BENCH && D) renderBench();
  if (!VERIFY) { try { VERIFY = await (await fetch('/api/verify')).json(); } catch (e) { VERIFY = []; } }
  renderVerify();
}

/* ---------------------------------------------------------------- PHASE 5 */
let p5route = 'nn';
function renderP5() {
  const K = D.knapsack, R = D.tsp.routes, T = D.timings_ms;
  const total = ['merge_sort', 'knapsack_dp', 'distance_matrix', 'nn_tsp'].reduce((a, k) => a + T[k], 0);
  const st = (l, v, e) => `<div class="stat"><small>${l}</small><b>${v}</b><em>${e || ''}</em></div>`;
  $('#p5-stats').innerHTML = st('Parcels loaded', K.selected.length + ' / ' + D.parcels.length, `₹${K.best_value} of ₹${K.total_value_all}`) +
    st('Van load', K.weight_used + ' kg', `capacity ${D.capacity} kg`) + st('Stops', D.stops.length, 'unique delivery nodes') +
    st('Route (NN)', f1(R.nn.total) + ' km', `2-opt: ${f1(R.two_opt.total)} km`) + st('Compute time', total.toFixed(2) + ' ms', 'sort + DP + paths + TSP');
  const opts = [['nn', 'Nearest-neighbour'], ['two_opt', '2-opt improved'], ['optimal', 'Optimal']].filter(o => R[o[0]]);
  $('#p5-seg').innerHTML = opts.map(o => `<button data-r="${o[0]}" class="${p5route === o[0] ? 'on' : ''}">${o[1]} · ${f1(R[o[0]].total)} km</button>`).join('');
  $('#p5-seg').onclick = e => { const b = e.target.closest('button'); if (b) { p5route = b.dataset.r; drawP5(); } };
  drawP5();
  const first = PARCEL[D.sort.order[0]];
  $('#p5-explain').innerHTML = `<ul>
    <li><b>Prioritise.</b> Merge sort ordered ${D.parcels.length} parcels in ${D.sort.comparisons} comparisons. First in line: ${first.id} (deadline ${first.deadline} h, priority ${first.priority}).</li>
    <li><b>Pack.</b> The DP table picked ${K.selected.length} parcels worth ₹${K.best_value} (${Math.round(100 * K.best_value / K.total_value_all)}% of all value) using ${K.weight_used} of ${D.capacity} kg. Skipped: ${K.skipped.join(', ') || 'none'}.</li>
    <li><b>Route.</b> ${D.stops.length} stops. Nearest-neighbour gives ${f1(R.nn.total)} km${R.optimal ? `; the exact optimum is ${f1(R.optimal.total)} km, so NN is ${f1((D.tsp.approx_ratio - 1) * 100)}% longer` : ''}. A 2-opt pass reaches ${f1(R.two_opt.total)} km.</li>
    <li><b>Complexity.</b> Sorting O(n log n), DP O(nW), Dijkstra O((V+E) log V) per stop, NN O(k²). The DP table and the distance matrix dominate the runtime on large inputs (Phase 4).</li></ul>`;
  $('#p5-check').innerHTML = [
    ['Source code', 'app.py, src/*.py, public/*, api/*'], ['Documentation', 'README.md, docs/CAPSTONE_REPORT.md'],
    ['Sample datasets', 'data/sample_parcels.csv, sample_edges.csv, sample_nodes.csv'], ['Test cases', 'tests/test_algorithms.py + live checks in Phase 4'],
    ['Runtime charts', 'Phase 4 charts, or python -m src.benchmark_chart → docs/runtime_chart.png']
  ].map(x => `<li><div><b>${x[0]}</b> <span>${x[1]}</span></div></li>`).join('') +
    `<li class="todo"><div><b>Screenshots</b> <span>capture each phase from this site into docs/screenshots/</span></div></li><li class="todo"><div><b>Upload</b> <span>zip the folder or push it to a public GitHub repo</span></div></li>`;
  $('#p5-steps').innerHTML = `<span class="cm"># 1. run the unit tests</span>\npython -m unittest discover -s tests -v\n\n<span class="cm"># 2. start the website (standard library only, no installs)</span>\npython app.py\n\n<span class="cm"># 3. open it, then press RUN PIPELINE and walk through Phases 1 to 5</span>\nhttp://127.0.0.1:8000\n\n<span class="cm"># 4. optional: save the runtime chart as a PNG (needs matplotlib)</span>\npython -m src.benchmark_chart`;
}
function drawP5() {
  const R = D.tsp.routes[p5route], nodeCls = {}, nodeLabel = {}, stops = new Set(D.stops);
  $$('#p5-seg button').forEach(b => b.classList.toggle('on', b.dataset.r === p5route));
  D.city.nodes.forEach(n => nodeCls[n.id] = stops.has(n.id) ? 'n-done' : 'n-dim');
  R.route.forEach((id, k) => { if (id !== DEPOT) nodeLabel[id] = k; });
  drawGraph($('#p5-graph'), { nodeCls, nodeLabel, overlays: routeOverlays(R.legs, R.legs.length, false), weights: false });
  $('#p5-chips').innerHTML = R.route.map((id, k) => `<span class="chip ${id === DEPOT ? 'dep' : 'stop'}">${id === DEPOT ? (k ? 'DEPOT (return)' : 'DEPOT') : `${k}. ${nm(id)} · ${(D.stop_parcels[id] || []).join(', ')}`}</span>`).join('<span class="muted">→</span>');
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function buildReport() {
  const K = D.knapsack, R = D.tsp.routes, T = D.timings_ms;
  let m = `# RouteForge – Run Report\n\n**Rajat Bhatt** · Roll No 2501010143 · B.Tech CSE, Sec C · Design & Analysis of Algorithms · Instructor: Dr Shweta Agarwal · Coordinator: Dr Shweta Agarwal\n\nDataset: **${D.dataset}** · parcels: ${D.parcels.length} · van capacity: ${D.capacity} kg\n\n## Phase 2 – Priority order (merge sort)\n\n| rank | id | dest | deadline | priority | kg | value |\n|---|---|---|---|---|---|---|\n`;
  D.sort.order.forEach((id, k) => { const p = PARCEL[id]; m += `| ${k + 1} | ${id} | ${p.dest} | ${p.deadline}h | ${p.priority} | ${p.weight} | ${p.value} |\n`; });
  m += `\nComparisons: ${D.sort.comparisons}\n\n## Phase 2 – Knapsack\n\nSelected: ${K.selected.join(', ')}\n\nValue: ₹${K.best_value} · weight ${K.weight_used}/${D.capacity} kg · skipped: ${K.skipped.join(', ') || 'none'}\n\n## Phase 3 – Route\n\n`;
  for (const [k, n] of [['nn', 'Nearest-neighbour'], ['two_opt', '2-opt'], ['optimal', 'Brute-force optimal']]) if (R[k]) m += `- **${n}**: ${R[k].route.join(' → ')} = **${f1(R[k].total)} km**\n`;
  if (D.tsp.approx_ratio) m += `\nNN / optimal ratio: ${D.tsp.approx_ratio}\n`;
  m += `\n## Phase 4 – Timings of this run (ms)\n\n` + Object.entries(T).map(([k, v]) => `- ${k}: ${v}`).join('\n') + '\n';
  if (BENCH) {
    m += `\n### Benchmark (median ms)\n\n| n | ${Object.keys(BENCH.series).join(' | ')} |\n|---|${Object.keys(BENCH.series).map(() => '---').join('|')}|\n`;
    BENCH.sizes.forEach((n, i) => m += `| ${n} | ${Object.keys(BENCH.series).map(k => BENCH.series[k][i]).join(' | ')} |\n`);
  }
  return m;
}

/* ---------------------------------------------------------------- shell */
function buildRail() {
  $('#rail').innerHTML = PHASES.map((p, i) => `<button data-p="${i + 1}"><span class="num">${i + 1}</span><span><span class="t">${p[0]}</span><span class="s">${p[1]}</span></span></button>`).join('');
  $('#rail').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.p); };
}
function go(n) {
  stopAll(); current = n; visited.add(n);
  $$('.phase').forEach((s, i) => s.classList.toggle('on', i + 1 === n));
  $$('#rail button').forEach((b, i) => { b.classList.toggle('on', i + 1 === n); b.classList.toggle('visited', visited.has(i + 1) && i + 1 !== n); });
  $('#pg-prev').style.visibility = n === 1 ? 'hidden' : 'visible';
  $('#pg-next').style.visibility = n === 5 ? 'hidden' : 'visible';
  if (n === 4 && D) loadBench(false);
  window.scrollTo({ top: Math.max(0, $("#rail").offsetTop - 185), behavior: 'smooth' });
}
async function run() {
  const btn = $('#c-run'); btn.disabled = true; btn.textContent = '… RUNNING';
  document.body.classList.add('loading');
  const ds = $('#c-dataset').value, cap = $('#c-cap').value, n = $('#c-n').value, seed = $('#c-seed').value;
  try {
    const r = await fetch(`/api/run?dataset=${ds}&capacity=${cap}&n=${n}&seed=${seed}`);
    if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 700); } catch (_) {} throw new Error('HTTP ' + r.status + (t ? '\n' + t : '')); }
    D = await r.json();
  } catch (e) { alert('Could not run the pipeline: ' + e); btn.disabled = false; btn.textContent = '▶ RUN PIPELINE'; document.body.classList.remove('loading'); return; }
  stopAll(); STOPPERS.length = 0;
  NODE = byId(D.city.nodes); PARCEL = byId(D.parcels);
  $('#term-cmd').textContent = `routeforge plan --dataset ${ds}${ds === 'random' ? ` --n ${n} --seed ${seed}` : ''} --capacity ${D.capacity}kg`;
  renderP1(); renderP2(); setP3Tab('dij'); renderP5();
  if (BENCH) renderBench();
  btn.disabled = false; btn.textContent = '▶ RUN PIPELINE'; document.body.classList.remove('loading');
  if (current === 4) loadBench(false);
}
document.addEventListener('DOMContentLoaded', () => {
  buildRail();
  $('#ctl').onsubmit = e => { e.preventDefault(); run(); };
  $('#c-dataset').onchange = e => $('#ctl').classList.toggle('is-random', e.target.value === 'random');
  $('#p3-tabs').onclick = e => { const b = e.target.closest('button'); if (b && D) setP3Tab(b.dataset.t); };
  $('#pg-prev').onclick = () => go(current - 1);
  $('#pg-next').onclick = () => go(current + 1);
  $('#b-run').onclick = () => loadBench(true);
  $('#dl-md').onclick = () => download('routeforge_report.md', buildReport(), 'text/markdown');
  $('#dl-json').onclick = () => download('routeforge_results.json', JSON.stringify(D, null, 2), 'application/json');
  $$('.phase')[0].classList.add('on');
  go(1);
  run();
});

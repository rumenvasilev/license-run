// Licence Run — Apache License 2.0
// Map generator: a 4 x 4 km landscape around the town — terrain with hills and a river valley, an
// irregular town (rings and radial streets around a central square), winding country roads, and a
// curving motorway with two diamond interchanges (slip roads, acceleration/deceleration lanes,
// overpasses). Produces the road network the game drives on (network.json) and everything the
// world builder needs to draw it. Runs in Node (for tests) and in the browser (export).
//
// Coordinates follow the game: x east, z south (north is -z), y up. A road's "right" side for a
// heading (fx, fz) is (-fz, fx).
(function (root) {
  'use strict';
  const LW = 3.5, TAU = Math.PI * 2;
  const deg = d => d * Math.PI / 180;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hyp = Math.hypot;

  // ------------------------------------------------------------ deterministic noise
  function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  const LAT = new Float32Array(256 * 256);
  function seedNoise(seed) { const NR = rng(seed); for (let i = 0; i < LAT.length; i++) LAT[i] = NR(); }
  seedNoise(2024);
  const TW = (typeof module !== 'undefined' && module.exports) ? require('./towns.js') : root.LRTOWNS;
  // ------------------------------------------------------------ the worlds: one per town, each with its own lie of the land
  //   amp: hill height scale; extra(x, z): additional relief; seed: the noise
  const WORLDS = {
    berlin: { seed: 11, amp: .45, extra: () => 0 },                                      // flat, like the Spree plain
    paris: { seed: 7, amp: .75, extra: (x, z) => 22 * sstep(-200, -1500, z) },            // gentle basin, a ridge to the north
    ny: { seed: 2024, amp: 1, extra: () => 0 },                                           // rolling hills
    sofia: { seed: 31, amp: .9, extra: (x, z) => 105 * sstep(500, 1750, z) * sstep(650, -700, x) },   // the mountain to the south-west
  };
  let WP = WORLDS.berlin, OUTLINE = null;
  function townDist(x, z) { // 0 inside the town outline, else the distance to it
    if (!OUTLINE) return hyp(x, z);
    if (TW.inPoly(OUTLINE, x, z)) return 0;
    let d = 1e9; for (let i = 0; i < OUTLINE.length; i++) { const A = OUTLINE[i], B = OUTLINE[(i + 1) % OUTLINE.length], vx = B[0] - A[0], vz = B[1] - A[1], l2 = vx * vx + vz * vz || 1, t = clamp(((x - A[0]) * vx + (z - A[1]) * vz) / l2, 0, 1); d = Math.min(d, hyp(x - A[0] - vx * t, z - A[1] - vz * t)); }
    return d;
  }
  function vn(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, m = k => ((k % 256) + 256) % 256;
    const a = LAT[m(yi) * 256 + m(xi)], b = LAT[m(yi) * 256 + m(xi + 1)], c = LAT[m(yi + 1) * 256 + m(xi)], d = LAT[m(yi + 1) * 256 + m(xi + 1)];
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  const fbm = (x, y) => vn(x, y) * .55 + vn(x * 2.1, y * 2.1) * .28 + vn(x * 4.3, y * 4.3) * .17;

  // ------------------------------------------------------------ polylines
  // Catmull-Rom through control points, resampled every `step` metres
  function spline(ctrl, step) {
    const P = ctrl.map(p => [p[0], p[1]]), dense = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      const n = Math.max(2, Math.ceil(hyp(p2[0] - p1[0], p2[1] - p1[1]) / 2));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    dense.push(P[P.length - 1].slice());
    return resample(dense, step);
  }
  function resample(pts, step) {
    const out = [pts[0].slice()]; let acc = 0, prev = pts[0];
    for (let i = 1; i < pts.length; i++) {
      let a = prev, b = pts[i], d = hyp(b[0] - a[0], b[1] - a[1]);
      while (acc + d >= step) { const t = (step - acc) / d; const q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; out.push(q); a = q; d = hyp(b[0] - a[0], b[1] - a[1]); acc = 0; }
      acc += d; prev = b;
    }
    const last = pts[pts.length - 1]; if (hyp(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > step * .3) out.push(last.slice()); else out[out.length - 1] = last.slice();
    return out;
  }
  function lengths(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; }
  function offset(pts, d) { // parallel polyline, +d to the right of travel
    return pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz) || 1; return [p[0] - dz / l * d, p[1] + dx / l * d]; });
  }
  function nearestOn(pts, x, z) { // {i, t, d, s}
    let best = { d: 1e9, i: 0, t: 0 }; const S = lengths(pts);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1;
      const t = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / l2, 0, 1), d = hyp(x - a[0] - vx * t, z - a[1] - vz * t);
      if (d < best.d) best = { d, i, t, s: S[i] + t * Math.sqrt(l2) };
    }
    return best;
  }

  // ------------------------------------------------------------ the landscape
  const RIVER = spline([[-2100, 120], [-1500, 300], [-1000, 420], [-500, 545], [0, 575], [500, 620], [950, 820], [1300, 980], [1700, 1130], [2100, 1260]], 6);
  const RIVER_S = lengths(RIVER), RIVER_W = 34;
  const riverY = s => -9 - 5 * (s / RIVER_S[RIVER_S.length - 1]);   // water surface, falls west to east
  function terrain0(x, z) {
    // rolling hills: higher to the north and south-west, a broad valley along the river
    let h = WP.amp * (75 * (fbm(x / 1150 + 3.1, z / 1150 + 7.7) - .42) + 26 * (fbm(x / 430 + 11, z / 430 + 2) - .5));
    h += WP.amp * (38 * sstep(-300, -1800, z) + 30 * sstep(800, 1800, z) * sstep(500, -900, x) + 18 * sstep(-200, -1900, x)) + WP.extra(x, z);
    const rv = nearestOn(RIVER, x, z), ry = riverY(rv.s);
    h = lerp(ry + 1.6, Math.max(h, ry + 1.6), sstep(RIVER_W / 2 + 25, 480, rv.d));   // the valley floor, just above the water
    if (rv.d < RIVER_W / 2 + 6) h = Math.min(h, lerp(ry - 3, ry + 1.6, sstep(RIVER_W / 2 - 4, RIVER_W / 2 + 6, rv.d)));   // channel and banks
    h = lerp(0, h, sstep(25, 330, townDist(x, z)));   // the town stands on level ground
    return h;
  }

  // ------------------------------------------------------------ design graph
  // nodes: {id, x, z, kind:'j'|'gate'|'merge'|'diverge'|'end', town, H}
  // roads: {id, a, b, ctrl:[[x,z]...] | pts, zone, lanes, oneway, median, posted, kind}
  function design(key) {
    const N = [], R = [];
    const node = (x, z, kind, o) => { const n = Object.assign({ id: N.length, x, z, kind, town: false }, o || {}); N.push(n); return n; };
    const road = (a, b, ctrl, o) => { const r = Object.assign({ id: R.length, a: a.id, b: b.id, ctrl, zone: 'r', lanes: 1, oneway: false, median: 0, posted: 0 }, o || {}); R.push(r); return r; };

    // ---------------- the town: street lines arranged into junctions and roads (towns.js)
    const TD = TW.TOWNS[key]();
    const AR = TW.arrange(TD.lines, TD.outline, TD.outlineA, TD.mergeR);
    const TN = new Map();
    for (const an of AR.nodes) TN.set(an.key, node(an.x, an.z, 'j', { town: true, tags: an.tags, lines: an.lines }));
    for (const p of AR.pieces) {
      const at = p.attr;
      road(TN.get(p.a), TN.get(p.b), p.ctrl, { kind: 'town', zone: at.zone, lanes: at.lanes, oneway: at.oneway, median: at.median, imp: at.imp, avenue: !!at.avenue,
        boulevard: !!at.boulevard, zebra: at.zebra || 0, rb: !!at.rb, tags: at.tags });
    }
    for (const n of TN.values()) n.rb = R.some(r => r.rb && (r.a === n.id || r.b === n.id));
    // four ways out of town (N, E, S, W): the outline junction furthest that way, then a short link to the town sign
    const degOf = n => R.filter(r => r.a === n.id || r.b === n.id).length;
    const onEdge = [...TN.values()].filter(n => n.lines.has(0) && !n.rb);
    const EX = {}, gate = {}, used = new Set();
    for (const [k, d] of [['N', [0, -1]], ['E', [1, 0]], ['S', [0, 1]], ['W', [-1, 0]]]) {
      let best = null, bs = -1e9;
      for (const n of onEdge) { if (used.has(n)) continue; const sc = n.x * d[0] + n.z * d[1] - .7 * Math.abs(n.x * d[1] - n.z * d[0]) + (degOf(n) >= 3 ? 40 : 0); if (sc > bs) { bs = sc; best = n; } }
      used.add(best); EX[k] = best;
      const gx = best.x + d[0] * 75, gz = best.z + d[1] * 75;
      gate[k] = node(gx, gz, 'gate', { town: false });
      road(best, gate[k], [[best.x, best.z], [(best.x + gx) / 2, (best.z + gz) / 2], [gx, gz]], { kind: 'town', zone: 'u', imp: 3, avenue: true, link: true });
    }
    const GN = gate.N, GE = gate.E, GS = gate.S, GW = gate.W;

    // ---------------- motorway: axis from north to south, two carriageways
    const AX = spline([[1410, -1930], [1340, -1500], [1255, -1000], [1262, -480], [1305, 0], [1288, 520], [1190, 1010], [1205, 1460], [1240, 1700]], 4);
    const MW = { axis: AX, half: LW, cOff: 1.5 + LW };                     // carriageway centre 5 m from the axis
    const SB = offset(AX, MW.cOff);       // southbound (travel +z) — to the right of the N->S axis direction
    const NBpts = offset(AX.slice().reverse(), MW.cOff);   // northbound, listed north-going
    // interchanges: crossing roads at the motorway; diverge/merge points along each carriageway
    const ICs = [];
    for (const [zc, nm] of [[0, 'A'], [-1250, 'B']]) {
      // find axis point with z ~ zc
      let bi = 0; for (let i = 0; i < AX.length; i++) if (Math.abs(AX[i][1] - zc) < Math.abs(AX[bi][1] - zc)) bi = i;
      const p = AX[bi], q = AX[Math.min(AX.length - 1, bi + 1)], dx = q[0] - p[0], dz = q[1] - p[1], l = hyp(dx, dz);
      const tx = dx / l, tz = dz / l;           // axis heading (south-going)
      ICs.push({ nm, x: p[0], z: p[1], tx, tz, i: bi });
    }
    const S_SB = lengths(SB), S_NB = lengths(NBpts);
    const atS = (pts, S, s) => { let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / ((S[i + 1] - S[i]) || 1); return [lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t), i]; };
    const dirAt = (pts, i) => { const a = pts[Math.max(0, i)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz) || 1; return [dx / l, dz / l]; };
    const cwNodes = { SB: [], NB: [] };   // diverge/merge nodes along each carriageway (s positions)
    const ramps = [];
    for (const ic of ICs) {
      // terminals: 140 m either side of the axis on the crossing road
      const W = node(ic.x - 150, ic.z - 6, 'j', { ic: ic.nm, side: 'W' }), E = node(ic.x + 150, ic.z + 6, 'j', { ic: ic.nm, side: 'E' });
      ic.W = W; ic.E = E;
      road(W, E, [[W.x, W.z], [ic.x, ic.z], [E.x, E.z]], { zone: 'r', kind: 'over', overpass: true, posted: 70 });
      // southbound: exits before the crossing (north of it), joins after it (south)
      const sbc = nearestOn(SB, ic.x, ic.z), nbc = nearestOn(NBpts, ic.x, ic.z);
      for (const [cw, pts, S, c, sideNode] of [['SB', SB, S_SB, sbc, W], ['NB', NBpts, S_NB, nbc, E]]) {
        const sOff = c.s - 470, sOn = c.s + 500;
        const dv = atS(pts, S, sOff), mg = atS(pts, S, sOn);
        const dvn = node(dv[0], dv[1], 'diverge', { cw, s: sOff }), mgn = node(mg[0], mg[1], 'merge', { cw, s: sOn });
        cwNodes[cw].push(dvn, mgn);
        // off-ramp: 120 m deceleration lane beside the carriageway, then a curve up to the terminal
        const lat = 1.5 * LW, d1 = dirAt(pts, dv[2]);
        const rp = []; for (let s = sOff + 15; s <= sOff + 140; s += 25) { const q = atS(pts, S, s), dd = dirAt(pts, q[2]); rp.push([q[0] - dd[1] * lat, q[1] + dd[0] * lat]); }
        const tdx = sideNode.x - ic.x, tdz = sideNode.z - ic.z;
        const k1 = atS(pts, S, sOff + 300), dk = dirAt(pts, k1[2]);
        rp.push([k1[0] - dk[1] * (lat + 18), k1[1] + dk[0] * (lat + 18)]);
        rp.push([sideNode.x - d1[0] * 70 + Math.sign(tdx) * 4, sideNode.z - d1[1] * 70]);
        rp.push([sideNode.x, sideNode.z]);
        ramps.push({ from: dvn, to: sideNode, ctrl: rp, off: true, cw });
        // on-ramp: from the terminal down to a 180 m acceleration lane, ending at the merge
        const op = [[sideNode.x, sideNode.z], [sideNode.x + d1[0] * 70 + Math.sign(tdx) * 4, sideNode.z + d1[1] * 70]];
        const k2 = atS(pts, S, sOn - 320), dk2 = dirAt(pts, k2[2]);
        op.push([k2[0] - dk2[1] * (lat + 18), k2[1] + dk2[0] * (lat + 18)]);
        for (let s = sOn - 200; s <= sOn - 15 + .1; s += 37) { const q = atS(pts, S, s), dd = dirAt(pts, q[2]); op.push([q[0] - dd[1] * lat, q[1] + dd[0] * lat]); }
        ramps.push({ from: sideNode, to: mgn, ctrl: op, off: false, cw });
      }
    }
    // motorway ends: the carriageways meet a single road (end of motorway)
    const endN = node(AX[0][0], AX[0][1], 'end', { mwEnd: 'N' }), endS = node(AX[AX.length - 1][0], AX[AX.length - 1][1], 'end', { mwEnd: 'S' });
    // carriageway roads between their nodes (sorted along each carriageway)
    for (const cw of ['SB', 'NB']) {
      const pts = cw === 'SB' ? SB : NBpts, S = cw === 'SB' ? S_SB : S_NB, list = cwNodes[cw].slice().sort((a, b) => a.s - b.s);
      const startN = cw === 'SB' ? endN : endS, stopN = cw === 'SB' ? endS : endN;
      let prevN = startN, prevS = 0;
      const seq = list.concat([{ s: S[S.length - 1], n: stopN }]);
      for (const it of seq) {
        const nn = it.n || it, s1 = it.s;
        const seg = pts.filter((p, i) => S[i] >= prevS && S[i] <= s1);
        const a0 = atS(pts, S, prevS), a1 = atS(pts, S, s1);
        const poly = [[a0[0], a0[1]]].concat(seg.filter((p, i, arr) => true).map(p => p.slice())).concat([[a1[0], a1[1]]]);
        road(prevN, nn, poly, { zone: 'm', lanes: 2, oneway: true, kind: 'mw', cw, ready: true });
        prevN = nn; prevS = s1;
      }
    }
    for (const r of ramps) road(r.from, r.to, r.ctrl, { zone: 'r', lanes: 1, oneway: true, kind: 'ramp', posted: r.off ? 60 : 80, off: r.off, cw: r.cw });

    // ---------------- country roads
    const IA = ICs[0], IB = ICs[1];
    const HW = node(-1460, -240, 'j', {}), JNB = node(-130, -1470, 'j', {}), JS2 = node(60, 800, 'j', {});
    const JNE = node(1760, -560, 'j', {});
    road(GW, HW, [[GW.x, GW.z], [-700, 30], [-950, -40], [-1180, -160], [HW.x, HW.z]], { kind: 'country' });
    road(HW, JNB, [[HW.x, HW.z], [-1620, -560], [-1560, -980], [-1250, -1300], [-820, -1560], [-450, -1540], [JNB.x, JNB.z]], { kind: 'country', posted: 70 });
    road(GN, JNB, [[GN.x, GN.z], [-60, -700], [60, -960], [-40, -1220], [JNB.x, JNB.z]], { kind: 'country' });
    road(JNB, IB.W, [[JNB.x, JNB.z], [250, -1520], [620, -1390], [900, -1300], [IB.W.x, IB.W.z]], { kind: 'country' });
    road(endN, JNB, [[endN.x, endN.z], [1150, -2010], [700, -1900], [250, -1760], [JNB.x, JNB.z]], { kind: 'country', mwLink: true });
    road(IB.E, JNE, [[IB.E.x, IB.E.z], [1580, -1150], [1760, -920], [JNE.x, JNE.z]], { kind: 'country', posted: 70 });
    road(JNE, IA.E, [[JNE.x, JNE.z], [1760, -320], [1650, -80], [IA.E.x, IA.E.z]], { kind: 'country' });
    road(GE, IA.W, [[GE.x, GE.z], [700, -60], [950, -40], [IA.W.x, IA.W.z]], { kind: 'country' });
    road(GS, JS2, [[GS.x, GS.z], [30, 560], [50, 690], [JS2.x, JS2.z]], { kind: 'country', posted: 70 });
    road(JS2, HW, [[JS2.x, JS2.z], [-250, 960], [-700, 1180], [-1150, 1080], [-1330, 700], [-1380, 300], [-1420, 20], [HW.x, HW.z]], { kind: 'country' });
    road(JS2, endS, [[JS2.x, JS2.z], [420, 1000], [800, 1330], [1050, 1620], [endS.x, endS.z]], { kind: 'country', mwLink: true });
    return { N, R, MW, AX, SB, NB: NBpts, ICs, town: { def: TD, EX, outline: TD.outline } };
  }

  // ------------------------------------------------------------ build
  function build(key) {
    key = key || 'berlin';
    if (!WORLDS[key]) key = "berlin";
    WP = WORLDS[key]; seedNoise(WP.seed); OUTLINE = null;
    const D = design(key), N = D.N, R = D.R;
    OUTLINE = D.town.outline;
    // polylines
    for (const r of R) {
      const ctrl = r.ctrl.map(p => [p[0], p[1]]);
      // ramps keep their end beside the carriageway (the merge/diverge node is on the carriageway itself)
      if (!(r.kind === 'ramp' && r.off)) ctrl[0] = [N[r.a].x, N[r.a].z];
      if (!(r.kind === 'ramp' && !r.off)) ctrl[ctrl.length - 1] = [N[r.b].x, N[r.b].z];
      r.pts = r.kind === 'mw' ? resample(ctrl, 2) : spline(ctrl, 2);
      r.S = lengths(r.pts); r.len = r.S[r.S.length - 1];
      r.half = r.oneway ? r.lanes * LW / 2 : r.median / 2 + r.lanes * LW;
    }
    // ---------------- heights
    const T0 = (x, z) => terrain0(x, z);
    for (const n of N) n.y = n.town ? 0 : null;
    const smoothArr = (a, w) => { const o = a.slice(); for (let i = 0; i < a.length; i++) { let s = 0, c = 0; for (let k = -w; k <= w; k++) { const j = i + k; if (j >= 0 && j < a.length) { s += a[j]; c++; } } o[i] = s / c; } return o; };
    // grade-limited profile with pinned ends and minimum constraints
    function profile(r, y0, y1, gMax, mins, exact) {
      const n = r.pts.length, step = r.len / (n - 1);
      let y = r.pts.map(p => T0(p[0], p[1]));
      y = smoothArr(y, Math.round(60 / step));
      // cut the peaks / fill the dips so that the grade stays below gMax
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < n; i++) y[i] = clamp(y[i], y[i - 1] - gMax * step, y[i - 1] + gMax * step);
        for (let i = n - 2; i >= 0; i--) y[i] = clamp(y[i], y[i + 1] - gMax * step, y[i + 1] + gMax * step);
      }
      const pins = [[0, y0], [n - 1, y1]].concat(exact || []).concat((mins || []).map(m => [m[0], m[1], true]));
      for (const [ip, yp, isMin] of pins) {
        for (let i = 0; i < n; i++) {
          const d = Math.abs(i - ip) * step, lo = yp - gMax * .9 * d, hi = yp + gMax * .9 * d;
          y[i] = isMin ? Math.max(y[i], lo) : clamp(y[i], lo, hi);
        }
      }
      y = smoothArr(y, Math.round(14 / step));
      y[0] = y0; y[n - 1] = y1;
      for (const [ip, yp] of (exact || [])) y[ip] = yp;
      return y;
    }
    const town = r => N[r.a].town && N[r.b].town;
    // nodes on open ground: smoothed terrain
    const nodeY = n => { let s = 0, c = 0; for (let dx = -30; dx <= 30; dx += 15) for (let dz = -30; dz <= 30; dz += 15) { s += T0(n.x + dx, n.z + dz); c++; } return s / c; };
    for (const n of N) if (n.y === null && n.kind !== 'merge' && n.kind !== 'diverge') n.y = n.kind === 'gate' ? 0 : nodeY(n);
    // motorway carriageways first: one shared axis profile
    const AX = D.AX, AXS = lengths(AX);
    const axR = { pts: AX, len: AXS[AXS.length - 1] };
    const axY = profile(axR, nodeY(N.find(n => n.mwEnd === 'N')), nodeY(N.find(n => n.mwEnd === 'S')), .035, riverMins(AX, AXS, 12));
    const axHeight = (x, z) => { const q = nearestOn(AX, x, z), i = q.i; return lerp(axY[i], axY[Math.min(axY.length - 1, i + 1)], q.t); };
    for (const n of N) if (n.mwEnd) n.y = axHeight(n.x, n.z);
    for (const n of N) if (n.kind === 'merge' || n.kind === 'diverge') n.y = axHeight(n.x, n.z);
    // interchange terminals: 7.2 m above the motorway
    for (const ic of D.ICs) { const ym = axHeight(ic.x, ic.z); ic.W.y = ym + 7.2; ic.E.y = ym + 7.2; ic.ym = ym; }
    function riverMins(pts, S, clear) { // keep at least `clear` m above the water where the road crosses the river
      const mins = [];
      for (let i = 0; i < pts.length; i++) { const q = nearestOn(RIVER, pts[i][0], pts[i][1]); if (q.d < RIVER_W / 2 + 25) mins.push([i, riverY(q.s) + clear]); }
      return mins;
    }
    for (const r of R) {
      const step = r.len / (r.pts.length - 1);
      if (town(r)) { r.y = r.pts.map(() => 0); continue; }
      if (r.kind === 'mw') { r.y = r.pts.map(p => axHeight(p[0], p[1])); continue; }
      const mins = riverMins(r.pts, r.S, 10);
      if (r.overpass) { r.y = r.pts.map(() => N[r.a].y); continue; }
      const g = r.kind === 'ramp' ? .05 : .075;
      if (r.kind === 'ramp') {
        // slip roads: beside the carriageway they follow its height; from there an even grade to the terminal
        const n = r.pts.length, beside = r.pts.map(p => nearestOn(AX, p[0], p[1]).d < 13);
        const yA = r.pts.map(p => axHeight(p[0], p[1]));
        r.y = new Array(n);
        if (r.off) {
          let last = 0; while (last + 1 < n && beside[last + 1]) last++;
          for (let i = 0; i < n; i++) r.y[i] = i <= last ? yA[i] : lerp(yA[last], N[r.b].y, sstep(r.S[last], r.len, r.S[i]) * .5 + (r.S[i] - r.S[last]) / (r.len - r.S[last]) * .5);
        } else {
          let first = n - 1; while (first - 1 >= 0 && beside[first - 1]) first--;
          for (let i = 0; i < n; i++) r.y[i] = i >= first ? yA[i] : lerp(N[r.a].y, yA[first], sstep(0, r.S[first], r.S[i]) * .5 + r.S[i] / r.S[first] * .5);
        }
      } else r.y = profile(r, N[r.a].y, N[r.b].y, g, mins);
      // country roads must not dip into the motorway where they pass over it (none cross at grade)
    }
    // ---------------- bridges: spans high above the ground or over the river / motorway
    // only where the road crosses the river or passes over another road: elsewhere a high road stands on
    // an embankment (a deck with parapets on ground level reads as a walled road)
    const BH = new Map(), BC = 20, bk = (x, z) => Math.floor(x / BC) + ',' + Math.floor(z / BC);
    for (const r of R) { if (town(r)) continue; for (let i = 0; i < r.pts.length; i += 2) { const k = bk(r.pts[i][0], r.pts[i][1]); if (!BH.has(k)) BH.set(k, []); BH.get(k).push([r.pts[i][0], r.pts[i][1], r.y[i], r]); } }
    const over = (r, x, z, y) => { const cx = Math.floor(x / BC), cz = Math.floor(z / BC);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = BH.get((cx + a) + ',' + (cz + b)); if (!L) continue;
        for (const q of L) { const o = q[3]; if (o === r || o.a === r.a || o.a === r.b || o.b === r.a || o.b === r.b) continue;
          if (hyp(x - q[0], z - q[1]) < o.half + r.half + 6 && y - q[2] > 4) return true; } } return false; };
    for (const r of R) {
      r.br = [];
      if (town(r)) continue;
      let open = -1; const step = r.len / (r.pts.length - 1);
      const flag = r.pts.map((p, i) => {
        if (r.overpass) { const q = nearestOn(D.AX, p[0], p[1]); return q.d < 26; }
        const q = nearestOn(RIVER, p[0], p[1]); if (q.d < RIVER_W / 2 + 14) return true;
        return over(r, p[0], p[1], r.y[i]);
      });
      for (let i = 0; i <= flag.length; i++) {
        const f = i < flag.length && flag[i];
        if (f && open < 0) open = i;
        if (!f && open >= 0) { const s0 = Math.max(0, r.S[open] - 12), s1 = Math.min(r.len, r.S[i - 1] + 12); if (s1 - s0 > 20) r.br.push([s0, s1]); open = -1; }
      }
      // merge spans closer than 30 m
      r.br = r.br.reduce((acc, b) => { const l = acc[acc.length - 1]; if (l && b[0] - l[1] < 30) l[1] = b[1]; else acc.push(b); return acc; }, []);
    }
    // ---------------- junction radii (edges end at the node boundary)
    const armDir = (r, atA) => { const p = atA ? r.pts : r.pts.slice().reverse(); let k = 1; while (k < p.length - 1 && hyp(p[k][0] - p[0][0], p[k][1] - p[0][1]) < 8) k++; const dx = p[k][0] - p[0][0], dz = p[k][1] - p[0][1], l = hyp(dx, dz) || 1; return [dx / l, dz / l]; };
    for (const n of N) {
      n.armsRaw = [];
      for (const r of R) { if (r.a === n.id) n.armsRaw.push({ r, atA: true }); if (r.b === n.id) n.armsRaw.push({ r, atA: false }); }
      for (const a of n.armsRaw) { a.dir = armDir(a.r, a.atA); a.ang = Math.atan2(a.dir[1], a.dir[0]); }
      n.armsRaw.sort((p, q) => p.ang - q.ang);
      let H = 0;
      if (n.kind === 'j') {
        // big enough that neighbouring arms' kerbs don't overlap at the boundary
        const hs = n.armsRaw.map(a => a.r.half);
        for (let i = 0; i < n.armsRaw.length; i++) {
          const a = n.armsRaw[i], b = n.armsRaw[(i + 1) % n.armsRaw.length];
          let da = b.ang - a.ang; if (da <= 0) da += TAU; if (n.armsRaw.length === 1) da = Math.PI;
          const need = (Math.max(a.r.half, b.r.half) + (n.town ? 1.5 : 3)) / Math.tan(Math.min(da, Math.PI * .95) / 2);
          H = Math.max(H, need);
        }
        H = Math.max(H, n.town ? 10 : Math.max(...hs) + 8);
        H = Math.min(H, 30);
      } else if (n.kind === 'merge' || n.kind === 'diverge') H = 15;
      else if (n.kind === 'end') H = 22;
      else H = 3; // gate
      n.H = H;
    }
    // ---------------- no bridge decks (and their parapets) through junctions or alongside slip roads:
    // there the road stands on an embankment instead (river crossings always stay bridges)
    {
      const ramps = R.filter(r => r.kind === 'ramp'), mws = R.filter(r => r.kind === 'mw');
      for (const r of R) {
        if (!r.br.length) continue;
        const A = N[r.a], B = N[r.b], keep = [];
        const blocked = i => {
          const p = r.pts[i];
          if (nearestOn(RIVER, p[0], p[1]).d < RIVER_W / 2 + 14) return false;
          if (hyp(p[0] - A.x, p[1] - A.z) < A.H + 12 || hyp(p[0] - B.x, p[1] - B.z) < B.H + 12) return true;
          const others = r.kind === 'mw' ? ramps : r.kind === 'ramp' ? mws : [];
          return others.some(o => nearestOn(o.pts, p[0], p[1]).d < o.half + r.half + 6);
        };
        for (const [s0, s1] of r.br) {
          let open = -1;
          for (let i = 0; i <= r.pts.length; i++) {
            const inside = i < r.pts.length && r.S[i] >= s0 && r.S[i] <= s1 && !blocked(i);
            if (inside && open < 0) open = i;
            if (!inside && open >= 0) { if (r.S[i - 1] - r.S[open] > 15) keep.push([r.S[open], r.S[i - 1]]); open = -1; }
          }
        }
        r.br = keep;
      }
    }
    // ---------------- logical edges: road polylines trimmed to the node boundaries
    const edges = [];
    for (const r of R) {
      const A = N[r.a], B = N[r.b];
      let s0 = 0, s1 = r.len;
      const cut = (n, fromStart) => { // first sample index outside radius H
        if (fromStart) { for (let i = 0; i < r.pts.length; i++) if (hyp(r.pts[i][0] - n.x, r.pts[i][1] - n.z) >= n.H) return r.S[i]; return r.len * .45; }
        for (let i = r.pts.length - 1; i >= 0; i--) if (hyp(r.pts[i][0] - n.x, r.pts[i][1] - n.z) >= n.H) return r.S[i]; return r.len * .55;
      };
      // ramps leave the carriageway at its edge, not at the node centre
      s0 = (r.kind === 'ramp' && r.off) ? 0 : cut(A, true);
      s1 = (r.kind === 'ramp' && !r.off) ? r.len : cut(B, false);
      if (s1 - s0 < 4) { const m = (s0 + s1) / 2; s0 = clamp(m - 2.5, 0, r.len - 5); s1 = s0 + 5; }   // junctions almost touching
      const pts = [], ys = [];
      for (let i = 0; i < r.pts.length; i++) if (r.S[i] >= s0 - 1e-6 && r.S[i] <= s1 + 1e-6) { pts.push(r.pts[i]); ys.push(r.y[i]); }
      const e = { id: edges.length, road: r.id, a: r.a, b: r.b, zone: r.zone, lanes: r.lanes, oneway: r.oneway, median: r.median, posted: r.posted, kind: r.kind, half: r.half, pts, ys, s0, br: r.br.map(b => [b[0] - s0, b[1] - s0]).filter(b => b[1] > 0 && b[0] < s1 - s0), cross: [], town: !!(A.town && B.town), avenue: !!r.avenue, boulevard: !!r.boulevard, cw: r.cw, off: r.off };
      e.S = lengths(pts); e.len = e.S[e.S.length - 1];
      r.edge = e.id; edges.push(e);
    }
    // node arms (sorted by angle) and per-arm control; a 'junction' with two arms is just a bend
    for (const n of N) {
      n.arms = n.armsRaw.map(a => ({ e: a.r.edge, end: a.atA ? 0 : 1, ang: a.ang }));
      if (n.kind === 'j' && n.arms.length <= 2) n.kind = 'bend';
    }
    // ---------------- traffic control
    const TD = D.town.def;
    const lights = new Set(N.filter(n => n.town && n.kind === 'j' && !n.rb && TD.lightAt(n)).map(n => n.id));
    const stops = new Set(N.filter(n => n.town && n.kind === 'j' && !n.rb && !lights.has(n.id) && TD.stopAt(n)).map(n => n.id));
    for (const n of N) {
      n.ctl = n.arms.map(() => 'none'); n.phase = n.arms.map(() => 0);
      if (n.kind !== 'j') continue;
      const ER = n.arms.map(a => R[edges[a.e].road]);
      // the main road through the junction: the pair of arms that is straightest and most important
      const imp = r => (r.kind === 'over' ? 3 : r.kind === 'country' ? 4 : r.kind === 'ramp' ? 0 : r.imp || 1);
      let best = null;
      for (let i = 0; i < n.arms.length; i++) for (let j = i + 1; j < n.arms.length; j++) {
        let da = Math.abs(n.arms[i].ang - n.arms[j].ang); if (da > Math.PI) da = TAU - da;
        const sc = imp(ER[i]) + imp(ER[j]) + (da > deg(140) ? 2 : 0);
        if (!best || sc > best.sc) best = { i, j, sc };
      }
      // roundabout: traffic on the ring has priority, entering traffic gives way
      if (n.rb) { n.ctl = n.arms.map((a, k) => ER[k].rb ? 'prio' : 'yield'); continue; }
      if (lights.has(n.id)) { n.ctl = n.arms.map(() => 'light'); n.phase = n.arms.map((a, k) => (k === best.i || k === best.j) ? 0 : 1); continue; }
      const z30 = ER.every(r => r.zone === 'z30');
      if (z30) continue; // right before left
      n.ctl = n.arms.map((a, k) => (k === best.i || k === best.j) ? 'prio' : (stops.has(n.id) || ER[k].kind === 'ramp' ? 'stop' : 'yield'));
    }
    // ---------------- zebra crossings on some town streets
    let zc = 0;
    for (const e of edges) {
      if (!e.town || e.len < 40) continue;
      const r = R[e.road];
      if (r.zebra && !r.rb && !r.link && (zc++ % r.zebra) === 0) e.cross.push(+(e.len / 2).toFixed(1));
    }
    // ---------------- terrain: heightfield with embankments, cuttings and the river channel
    const TER = { x0: -2000, z0: -2000, d: 10, n: 401 };
    const H = new Float32Array(TER.n * TER.n);
    for (let j = 0; j < TER.n; j++) for (let i = 0; i < TER.n; i++) H[j * TER.n + i] = T0(TER.x0 + i * TER.d, TER.z0 + j * TER.d);
    // road influence: nearest road sample within its corridor (spatial hash of samples)
    const cell = 20, hash = new Map(), hkey = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
    for (const r of R) {
      if (town(r)) continue;
      for (let i = 0; i < r.pts.length; i++) {
        const inBr = r.br.some(b => r.S[i] >= b[0] - 4 && r.S[i] <= b[1] + 4);
        const it = { x: r.pts[i][0], z: r.pts[i][1], y: r.y[i], half: r.half + (r.kind === 'mw' ? 3.5 : 1.5), br: inBr };
        const k = hkey(it.x, it.z); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(it);
      }
    }
    // the divided motorway's median also sits on the embankment
    for (let j = 0; j < TER.n; j++) for (let i = 0; i < TER.n; i++) {
      const x = TER.x0 + i * TER.d, z = TER.z0 + j * TER.d, h0 = H[j * TER.n + i];
      let bestW = 0, target = h0, under = 1e9;
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const L = hash.get((cx + dx) + ',' + (cz + dz)); if (!L) continue;
        for (const it of L) {
          const d = hyp(x - it.x, z - it.z);
          if (it.br) { if (d < it.half + 6) under = Math.min(under, it.y - 5.5); continue; }
          const dy = Math.abs(h0 - it.y), reach = it.half + 2 + dy * 1.8 + 6;
          if (d > reach) continue;
          const w = d <= it.half + 1 ? 1 : 1 - sstep(it.half + 1, reach, d);
          if (w > bestW) { bestW = w; target = it.y - .3; }
        }
      }
      let h = lerp(h0, target, bestW);
      if (under < 1e8) h = Math.min(h, under);
      H[j * TER.n + i] = h;
    }
    // ---------------- town blocks: the areas between streets, inset to the kerb line
    const blocks = townBlocks(D, R, edges);
    // ---------------- routes (key nodes) and starts
    const IA = D.ICs[0], IB = D.ICs[1], EX = D.town.EX, RN = [null, null, null, { 0: EX.N, 2: EX.E, 4: EX.S, 6: EX.W }];
    const nid = n => n.id;
    const routes = {
      country: [[RN[3][6], N.find(n => n.x === -1460), N.find(n => n.x === -130), RN[3][0]].map(nid), [RN[3][4], N.find(n => n.x === 60), N.find(n => n.x === -1460), RN[3][6]].map(nid)],
      mw: [
        [RN[3][2], IA.W.id ? IA.W : IA.W, N.find(n => n.kind === 'merge' && n.cw === 'SB' && Math.abs(n.z - IA.z) < 600), N.find(n => n.mwEnd === 'S'), N.find(n => n.x === 60), RN[3][4]].map(nid),
        [RN[3][0], N.find(n => n.x === -130), IB.W, N.find(n => n.kind === 'merge' && n.cw === 'SB' && Math.abs(n.z - IB.z) < 600), N.find(n => n.kind === 'diverge' && n.cw === 'SB' && Math.abs(n.z - IA.z) < 600), IA.W, RN[3][2]].map(nid),
        [RN[3][2], IA.E, N.find(n => n.kind === 'merge' && n.cw === 'NB' && Math.abs(n.z - IA.z) < 600), N.find(n => n.kind === 'diverge' && n.cw === 'NB' && Math.abs(n.z - IB.z) < 600), IB.E, N.find(n => n.x === 1760), IA.E, RN[3][2]].map(nid),
      ],
      full: [[RN[3][6], N.find(n => n.x === -1460), N.find(n => n.x === -130), IB.W, N.find(n => n.kind === 'merge' && n.cw === 'SB' && Math.abs(n.z - IB.z) < 600), N.find(n => n.mwEnd === 'S'), N.find(n => n.x === 60), RN[3][4]].map(nid)],
    };
    let starts = edges.filter(e => e.town && e.len > 45 && !R[e.road].rb && !R[e.road].link && !lights.has(e.a) && !lights.has(e.b)).map(e => e.id);
    if (starts.length < 6) starts = edges.filter(e => e.town && e.len > 45 && !R[e.road].rb && !R[e.road].link).map(e => e.id);
    return { key, D, N, R, edges, TER, H, blocks, routes, starts, lights: [...lights], RIVER, RIVER_W, riverY, terrain0: T0, outline: D.town.outline };
  }

  // town blocks: walk the face loops of the planar town graph and inset them by half + kerb
  function townBlocks(D, R, edges) {
    const N = D.N, townR = R.filter(r => r.kind === 'town' && N[r.a].town && N[r.b].town);
    // directed half-edges with their polylines
    const out = new Map();
    for (const r of townR) for (const fw of [true, false]) {
      const u = fw ? r.a : r.b, v = fw ? r.b : r.a, pts = fw ? r.pts : r.pts.slice().reverse();
      const p1 = pts[Math.min(3, pts.length - 1)], ang = Math.atan2(p1[1] - pts[0][1], p1[0] - pts[0][0]);
      if (!out.has(u)) out.set(u, []); out.get(u).push({ u, v, pts, ang, r, used: false });
    }
    for (const L of out.values()) L.sort((a, b) => a.ang - b.ang);
    const faces = [];
    for (const L of out.values()) for (const h of L) {
      if (h.used) continue;
      const loop = []; let cur = h, guard = 0;
      while (!cur.used && guard++ < 50) {
        cur.used = true; loop.push(cur);
        // next: at v, the outgoing half-edge immediately clockwise from the reverse of cur (keeps the face on the left)
        const Lv = out.get(cur.v); if (!Lv) break;
        const pr = cur.pts[Math.max(0, cur.pts.length - 4)], back = Math.atan2(pr[1] - cur.pts[cur.pts.length - 1][1], pr[0] - cur.pts[cur.pts.length - 1][0]);
        let best = null, bestD = 1e9;
        for (const c of Lv) { let d = back - c.ang; while (d <= 1e-6) d += TAU; while (d > TAU) d -= TAU; if (d < bestD) { bestD = d; best = c; } }
        cur = best; if (!cur) break;
      }
      if (loop.length >= 3) faces.push(loop);
    }
    const blocks = [];
    const area = poly => { let A = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; } return A / 2; };
    const polys = faces.map(f => { const poly = []; for (const h of f) for (let i = 0; i < h.pts.length - 1; i++) poly.push(h.pts[i]); return poly; });
    // the half width of the street along each polygon segment (segment i runs from point i to i + 1)
    const halves = faces.map(f => { const hs = []; for (const h of f) for (let i = 0; i < h.pts.length - 1; i++) hs.push(h.r.half); return hs; });
    let outer = 0; polys.forEach((p, i) => { if (Math.abs(area(p)) > Math.abs(area(polys[outer]))) outer = i; });
    for (let fi = 0; fi < faces.length; fi++) {
      if (fi === outer) continue;    // the town's outer boundary
      const f = faces[fi]; let poly = polys[fi], hs = halves[fi];
      if (area(poly) < 0) {   // positive area: inward normal is (-dz, dx); segment i of the reversed loop is segment n-2-i
        const n = poly.length; poly = poly.slice().reverse(); hs = poly.map((_, i) => halves[fi][((n - 2 - i) % n + n) % n]);
      }
      // kerb line (block edge); a miter inset spikes out at sharp corners: keep only points that lie
      // inside the face and at least a half street width from every street centre line
      const inFace = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const A = poly[i], B = poly[j]; if ((A[1] > z) !== (B[1] > z) && x < (B[0] - A[0]) * (z - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; };
      // clearance: distance to each street centre line minus that street's own half width
      const segD = (x, z) => { let d = 1e9; for (let i = 0; i < poly.length; i++) { const A = poly[i], B = poly[(i + 1) % poly.length], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / l2, 0, 1); d = Math.min(d, hyp(x - A[0] - dx * t, z - A[1] - dz * t) - hs[i]); } return d; };
      const K0 = insetVar(poly, hs);
      const kerb = resample(K0.concat([K0[0]]), 2).slice(0, -1).filter(p => inFace(p[0], p[1]) && segD(p[0], p[1]) >= -.25);
      if (kerb.length < 4) continue;
      let cx = 0, cz = 0; for (const p of kerb) { cx += p[0]; cz += p[1]; } cx /= kerb.length; cz /= kerb.length;
      const cl = D.town.def.classify(cx, cz, kerb);
      blocks.push({ kerb: resample(kerb.concat([kerb[0]]), 4).slice(0, -1), plaza: !!cl.plaza, ring: cl.ring, estate: !!cl.estate, streets: f.map(h => h.r.id) });
    }
    return blocks;
  }
  function insetPoly(poly, d) { // miter inset of a positive-area polygon (x/z), d > 0 moves inwards
    const n = poly.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = poly[(i - 1 + n) % n], c = poly[i], q = poly[(i + 1) % n];
      const n1 = norm([c[0] - p[0], c[1] - p[1]]), n2 = norm([q[0] - c[0], q[1] - c[1]]);
      const a = [-n1[1], n1[0]], b = [-n2[1], n2[0]], m = norm([a[0] + b[0], a[1] + b[1]]), cosv = m[0] * a[0] + m[1] * a[1];
      const k = d / Math.max(.3, cosv);
      out.push([c[0] + m[0] * k, c[1] + m[1] * k]);
    }
    return out;
  }
  function insetVar(poly, hs) { // inset with its own distance per segment: corners where the offset lines meet
    const n = poly.length, out = [];
    for (let i = 0; i < n; i++) {
      const ip = (i - 1 + n) % n, p = poly[ip], c = poly[i], q = poly[(i + 1) % n], d1 = hs[ip], d2 = hs[i];
      const n1 = norm([c[0] - p[0], c[1] - p[1]]), n2 = norm([q[0] - c[0], q[1] - c[1]]);
      const a = [-n1[1], n1[0]], b = [-n2[1], n2[0]];
      const P1 = [c[0] + a[0] * d1, c[1] + a[1] * d1], P2 = [c[0] + b[0] * d2, c[1] + b[1] * d2];
      const cr = n1[0] * n2[1] - n1[1] * n2[0];
      if (Math.abs(cr) < .05) { if (Math.abs(d1 - d2) < .05) out.push(P1); else out.push(P1, P2); continue; }
      // P1 + t n1 = P2 + s n2
      const t = ((P2[0] - P1[0]) * n2[1] - (P2[1] - P1[1]) * n2[0]) / cr;
      const X = [P1[0] + n1[0] * t, P1[1] + n1[1] * t];
      if (hyp(X[0] - c[0], X[1] - c[1]) > 3 * Math.max(d1, d2) + 2) out.push(P1, P2); else out.push(X);
    }
    return out;
  }
  function norm(v) { const l = hyp(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
  function simplify(poly, tol) { // drop nearly collinear points
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[(i - 1 + poly.length) % poly.length], c = poly[i], q = poly[(i + 1) % poly.length];
      const cross = (c[0] - p[0]) * (q[1] - c[1]) - (c[1] - p[1]) * (q[0] - c[0]), l = hyp(q[0] - p[0], q[1] - p[1]) || 1;
      if (Math.abs(cross) / l > tol * .05 || hyp(c[0] - p[0], c[1] - p[1]) > 30) out.push(c);
    }
    return out;
  }

  // the paved town ground: the outline street loop widened to its outer kerb
  function townGround(W) {
    let P = W.outline.slice(); let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } if (A < 0) P.reverse();
    const half = Math.max(...W.R.filter(r => r.kind === 'town').map(r => r.half).filter(h => h < 6), 3.5);
    return insetPoly(P, -(half + .4));
  }

  // ------------------------------------------------------------ network.json for Unity
  function toJSON(W) {
    const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    return {
      v: 1,
      key: W.key,
      nodes: W.N.map(n => ({ id: n.id, x: r2(n.x), z: r2(n.z), y: r2(n.y || 0), kind: n.kind, town: !!n.town, rb: !!n.rb, H: r2(n.H), arms: n.arms.map(a => [a.e, a.end]), ctl: n.ctl, phase: n.phase })),
      edges: W.edges.map(e => ({ id: e.id, a: e.a, b: e.b, zone: e.zone, lanes: e.lanes, oneway: e.oneway, median: e.median, posted: e.posted, half: r2(e.half), kind: e.kind,
        p: e.pts.flatMap((p, i) => [r2(p[0]), r2(p[1]), r2(e.ys[i])]), br: e.br.map(b => [r1(b[0]), r1(b[1])]), cross: e.cross })),
      blocks: W.blocks.map(b => { let P = b.kerb.slice(); let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } if (A < 0) P.reverse();
        const inK = (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const A = P[i], B = P[j]; if ((A[1] > z) !== (B[1] > z) && x < (B[0] - A[0]) * (z - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; };
        const kD = (x, z) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / l2)); d = Math.min(d, Math.hypot(x - A[0] - dx * t, z - A[1] - dz * t)); } return d; };
        const Wl = insetPoly(P, 4.6).filter(p => inK(p[0], p[1]) && kD(p[0], p[1]) >= 4.3);
        return { k: P.flatMap(p => [r1(p[0]), r1(p[1])]), w: Wl.flatMap(p => [r1(p[0]), r1(p[1])]), plaza: !!b.plaza, ring: b.ring, estate: !!b.estate }; }),
      // design roads (centre to centre, not trimmed at junctions) with their shoulders: the drivable surface
      roads: W.R.map(r => { const sh = r.kind === 'mw' ? [.9, 2.6] : r.kind === 'ramp' ? [.7, 1.3] : r.kind === 'town' ? [.1, .1] : [.5, .6];
        return { id: r.id, kind: r.kind, half: r2(r.half), sl: sh[0], sr: sh[1], town: !!(W.N[r.a].town && W.N[r.b].town), p: r.pts.flatMap((p, i) => [r2(p[0]), r2(p[1]), r2(r.y[i])]), br: r.br.map(b => [r1(b[0]), r1(b[1])]) }; }),
      town: townGround(W).flatMap(p => [r1(p[0]), r1(p[1])]),
      terrain: { x0: W.TER.x0, z0: W.TER.z0, d: W.TER.d, n: W.TER.n, h: Array.from(W.H, v => r1(v)) },
      routes: W.routes, starts: W.starts, sidewalk: 4.6,
    };
  }

  const API = { build, toJSON, townGround, LW, terrain0, spline, lengths, offset, nearestOn, WORLDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.LRNET = API;
})(typeof window !== 'undefined' ? window : this);

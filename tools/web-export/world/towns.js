// Licence Run — Apache License 2.0
// Town layouts, one per world: Manhattan's rotated grid with one-way avenues and Broadway cutting across,
// Paris' star of avenues round a roundabout inside polygonal boulevards, Berlin's two Gründerzeit grids
// meeting along a wide Allee with a Platz, and Sofia's yellow-paved central boulevards, small inner ring and
// old-town lanes inside a coarse grid of boulevards around housing estates.
//
// A town is described as street lines (polylines with attributes) inside an outline street loop.
// arrange() turns them into a planar street graph: it clips the lines, finds every crossing, merges
// crossings that are close together into one junction and splits the lines into roads between junctions.
// Coordinates: x east, z south (north is -z).
(function (root) {
  'use strict';
  const hyp = Math.hypot, deg = d => d * Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ------------------------------------------------------------ geometry helpers
  function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const A = P[i], B = P[j]; if ((A[1] > z) !== (B[1] > z) && x < (B[0] - A[0]) * (z - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; }
  function segX(a, b, c, d) { // proper intersection of segments ab and cd: [t, u] or null
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    const qx = c[0] - a[0], qz = c[1] - a[1], t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
  }
  function cum(P) { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return s; }
  // the parts of a polyline inside a polygon (each part keeps its direction); ends are extended by `ext`
  function clipLine(pts, poly, ext) {
    const runs = []; let cur = null;
    const push = p => { if (!cur) { cur = [p]; runs.push(cur); } else cur.push(p); };
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], ts = [0, 1];
      for (let k = 0; k < poly.length; k++) { const x = segX(a, b, poly[k], poly[(k + 1) % poly.length]); if (x) ts.push(x[0]); }
      ts.sort((p, q) => p - q);
      for (let k = 0; k < ts.length - 1; k++) {
        const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-6) continue;
        const tm = (t0 + t1) / 2, mx = a[0] + (b[0] - a[0]) * tm, mz = a[1] + (b[1] - a[1]) * tm;
        if (inPoly(poly, mx, mz)) {
          const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
          if (!cur || hyp(cur[cur.length - 1][0] - p0[0], cur[cur.length - 1][1] - p0[1]) > 1e-3) { cur = null; push(p0); }
          push(p1);
        } else cur = null;
      }
    }
    return runs.filter(r => r.length >= 2).map(r => extend(r, ext));
  }
  function extend(P, d) {
    const a = P[0], a1 = P[1], b = P[P.length - 1], b1 = P[P.length - 2];
    const la = hyp(a[0] - a1[0], a[1] - a1[1]) || 1, lb = hyp(b[0] - b1[0], b[1] - b1[1]) || 1;
    return [[a[0] + (a[0] - a1[0]) / la * d, a[1] + (a[1] - a1[1]) / la * d]].concat(P.slice(1, -1)).concat([[b[0] + (b[0] - b1[0]) / lb * d, b[1] + (b[1] - b1[1]) / lb * d]]);
  }
  // clip a convex polygon by the half-plane on the left of the directed line p->q (Sutherland–Hodgman)
  function halfPlane(poly, p, q, keepLeft) {
    const side = v => { const c = (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]); return keepLeft ? -c : c; };
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length], sa = side(A), sb = side(B);
      if (sa >= 0) out.push(A);
      if ((sa >= 0) !== (sb >= 0)) { const t = sa / (sa - sb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
    }
    return out;
  }
  const rot = (u, v, th) => [u * Math.cos(th) - v * Math.sin(th), u * Math.sin(th) + v * Math.cos(th)];
  const circle = (cx, cz, r, n, a0) => { const P = []; for (let k = 0; k < n; k++) { const a = (a0 || 0) + k / n * TAU; P.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } return P; };
  const polyAt = (cx, cz, radii, angles) => angles.map((a, i) => [cx + radii[i] * Math.cos(a), cz + radii[i] * Math.sin(a)]);

  // ------------------------------------------------------------ arrangement: street lines -> junctions and roads
  // lines: [{pts, a: attrs, clip?: polygon, closed?}]; outline: polygon (its own street, attrs `outlineA`)
  function arrange(lines, outline, outlineA, mergeR) {
    mergeR = mergeR || 12;
    const L = [{ pts: outline.concat([outline[0]]), a: outlineA, closed: true }];
    for (const s of lines) {
      if (s.closed) { L.push({ pts: s.pts.concat([s.pts[0]]), a: s.a, closed: true }); continue; }
      for (const run of clipLine(s.pts, s.clip || outline, 2.5)) L.push({ pts: run, a: s.a, closed: false });
    }
    for (const l of L) l.S = cum(l.pts);
    // every crossing between two lines
    const X = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j];
      for (let p = 0; p < A.pts.length - 1; p++) for (let q = 0; q < B.pts.length - 1; q++) {
        const r = segX(A.pts[p], A.pts[p + 1], B.pts[q], B.pts[q + 1]); if (!r) continue;
        const x = A.pts[p][0] + (A.pts[p + 1][0] - A.pts[p][0]) * r[0], z = A.pts[p][1] + (A.pts[p + 1][1] - A.pts[p][1]) * r[0];
        X.push({ x, z, hits: [[i, A.S[p] + (A.S[p + 1] - A.S[p]) * r[0]], [j, B.S[q] + (B.S[q + 1] - B.S[q]) * r[1]]] });
      }
    }
    // merge crossings closer than mergeR into one junction (union-find), then split lines; very short
    // pieces between two junctions make those junctions one, and the split is redone
    const par = X.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i])), uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
    for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) if (hyp(X[i].x - X[j].x, X[i].z - X[j].z) < mergeR) uni(i, j);
    let pieces = [], nodes = new Map();
    for (let pass = 0; pass < 6; pass++) {
      nodes = new Map();
      for (let i = 0; i < X.length; i++) { const r = find(i); if (!nodes.has(r)) nodes.set(r, { sx: 0, sz: 0, c: 0, lines: new Set() }); const n = nodes.get(r); n.sx += X[i].x; n.sz += X[i].z; n.c++; for (const h of X[i].hits) n.lines.add(h[0]); }
      for (const n of nodes.values()) { n.x = n.sx / n.c; n.z = n.sz / n.c; }
      pieces = [];
      L.forEach((l, li) => {
        const at = [];
        X.forEach((x, xi) => { for (const h of x.hits) if (h[0] === li) at.push({ n: find(xi), s: h[1] }); });
        at.sort((p, q) => p.s - q.s);
        const seq = []; for (const a of at) if (!seq.length || seq[seq.length - 1].n !== a.n) seq.push(a);
        if (l.closed && seq.length > 1 && seq[0].n === seq[seq.length - 1].n) seq.pop();
        const total = l.S[l.S.length - 1];
        const mk = (A, B, wrap) => {
          const ctrl = [[nodes.get(A.n).x, nodes.get(A.n).z]];
          const inside = s => wrap ? (s > A.s || s < B.s) : (s > A.s && s < B.s);
          const idx = []; for (let k = 0; k < l.pts.length - (l.closed ? 1 : 0); k++) if (inside(l.S[k]) && Math.abs(l.S[k] - A.s) > 1 && Math.abs(l.S[k] - B.s) > 1) idx.push(k);
          if (wrap) idx.sort((p, q) => ((l.S[p] - A.s + total) % total) - ((l.S[q] - A.s + total) % total));
          for (const k of idx) ctrl.push(l.pts[k].slice());
          ctrl.push([nodes.get(B.n).x, nodes.get(B.n).z]);
          const len = cum(ctrl); pieces.push({ a: A.n, b: B.n, ctrl, len: len[len.length - 1], attr: l.a, line: li });
        };
        for (let k = 0; k < seq.length - 1; k++) mk(seq[k], seq[k + 1], false);
        if (l.closed && seq.length > 2) mk(seq[seq.length - 1], seq[0], true);
      });
      const short = pieces.filter(p => p.a !== p.b && p.len < (p.attr.rb ? 24 : 40));
      if (!short.length) break;
      // merge the junctions at both ends of each short piece
      const rep = new Map(); for (let i = 0; i < X.length; i++) rep.set(find(i), i);
      for (const p of short) uni(rep.get(p.a), rep.get(p.b));
    }
    pieces = pieces.filter(p => p.a !== p.b);
    // one road per pair of junctions
    const seen = new Set(); pieces = pieces.filter(p => { const k = Math.min(p.a, p.b) + ':' + Math.max(p.a, p.b); if (seen.has(k)) return false; seen.add(k); return true; });
    // drop dead ends left over (junctions with a single road)
    for (let pass = 0; pass < 4; pass++) {
      const deg = new Map(); for (const p of pieces) { deg.set(p.a, (deg.get(p.a) || 0) + 1); deg.set(p.b, (deg.get(p.b) || 0) + 1); }
      const keep = pieces.filter(p => deg.get(p.a) > 1 && deg.get(p.b) > 1); if (keep.length === pieces.length) break; pieces = keep;
    }
    const used = new Set(); for (const p of pieces) { used.add(p.a); used.add(p.b); }
    const out = [];
    for (const k of used) { const n = nodes.get(k); n.key = k; n.tags = new Set(); out.push(n); }
    for (const p of pieces) for (const k of [p.a, p.b]) for (const t of (p.attr.tags || [])) nodes.get(k).tags.add(t);
    return { nodes: out, nodeOf: k => nodes.get(k), pieces };
  }

  // ------------------------------------------------------------ the towns
  // street attributes: zone ('u' 50 / 'z30'), lanes, oneway, median, imp (1-3: who has priority), avenue (wide
  // street: taller buildings), boulevard (Sofia's yellow paving), zebra (a crossing on every n-th piece),
  // tags (for the choice of traffic lights), rb (roundabout)
  const St = (o) => Object.assign({ zone: 'u', lanes: 1, oneway: false, median: 0, imp: 1, tags: [] }, o);

  const TOWNS = {};

  // ---------------- New York: Midtown-style grid, 29° off north; avenues one-way 3 lanes, side streets one-way,
  // two wide two-way crosstown streets, Broadway one-way south cutting diagonally across
  TOWNS.ny = function () {
    const th = deg(29);                                     // the grid's turn from north towards east
    const W = (u, v) => rot(u, v, th);                      // u: crosstown (east +), v: along the avenues (south +)
    const U0 = 255, V0 = 265;
    const outline = [W(-U0, -V0), W(U0, -V0), W(U0, V0), W(-U0, V0)];
    const lines = [];
    const AV = [-200, 0, 200];
    AV.forEach((u, k) => lines.push({ pts: [W(u, -V0 - 60), W(u, V0 + 60)].slice(k % 2 ? 0 : 0), a: St({ lanes: 3, oneway: true, imp: 3, avenue: true, zebra: 2, tags: ['ave'] }), dir: k % 2 ? 1 : -1 }));
    for (const l of lines) if (l.dir < 0) l.pts.reverse();           // alternate directions (northbound / southbound)
    const ST = []; for (let v = -210; v <= 210 + 1e-6; v += 70) ST.push(v);
    ST.forEach((v, k) => {
      const two = k === 1 || k === 4;                                  // the wide two-way crosstown streets
      const pts = [W(-U0 - 60, v), W(U0 + 60, v)]; if (!two && k % 2) pts.reverse();
      lines.push({ pts, a: two ? St({ lanes: 1, imp: 2, zebra: 2, tags: ['st', 'cross'] }) : St({ lanes: 2, oneway: true, imp: 1, zebra: 3, tags: ['st'] }) });
    });
    // Broadway: one-way south (towards -u, +v here goes downtown... in this frame "downtown" is +v)
    lines.push({ pts: [W(200, -V0 - 60), W(200, -210), W(0, 70), W(-200, 350)], a: St({ lanes: 2, oneway: true, imp: 2, avenue: true, zebra: 2, tags: ['bway'] }) });
    const outlineA = St({ lanes: 1, imp: 2, tags: ['edge'] });
    const centre = W(0, 70);
    return {
      lines, outline, outlineA, mergeR: 12,
      lightAt: n => n.tags.has('ave') && n.tags.has('st') && !n.tags.has('bway') || (n.tags.has('ave') && n.tags.has('cross')),
      stopAt: () => false,
      classify: (cx, cz) => {
        const [u, v] = rot(cx, cz, -th);
        if (Math.abs(u - 100) < 80 && Math.abs(v - (-105)) < 25) return { ring: 3 };   // Bryant Park
        return { ring: hyp(cx - centre[0], cz - centre[1]) < 260 ? 1 : 2 };
      },
      grid: true,
    };
  };

  // ---------------- Paris: a star of avenues round a roundabout, inside three polygonal boulevards
  TOWNS.paris = function () {
    const C = [-30, -20];
    const AV = [-100, -58, -12, 28, 70, 116, 160, 212].map(deg);
    const rb = circle(C[0], C[1], 58, 48, 0).reverse();                   // one-way, anticlockwise on the map
    const rA = AV.map((a, i) => 132 + 12 * Math.sin(i * 2.3));
    const rB = AV.map((a, i) => 220 + 15 * Math.sin(i * 1.7 + 1));
    const rC = AV.map((a, i) => 305 + 18 * Math.sin(i * 1.1 + 2));
    const A = polyAt(C[0], C[1], rA, AV), B = polyAt(C[0], C[1], rB, AV), outline = polyAt(C[0], C[1], rC, AV);
    const lines = [];
    lines.push({ pts: rb, closed: true, a: St({ lanes: 2, oneway: true, imp: 3, rb: true, tags: ['etoile'] }) });
    AV.forEach((a, i) => lines.push({ pts: [[C[0] + 50 * Math.cos(a), C[1] + 50 * Math.sin(a)], [C[0] + 420 * Math.cos(a), C[1] + 420 * Math.sin(a)]], a: St({ lanes: 2, imp: 3, avenue: true, zebra: 2, tags: ['avenue'] }) }));
    lines.push({ pts: A, closed: true, a: St({ lanes: 1, imp: 2, avenue: true, zebra: 3, tags: ['boulevard'] }) });
    lines.push({ pts: B, closed: true, a: St({ zone: 'z30', imp: 1, tags: ['rue'] }) });
    // the rues between the avenues, from the inner boulevard outwards
    AV.forEach((a, i) => {
      const b = AV[(i + 1) % AV.length] + (i === AV.length - 1 ? TAU : 0), m = (a + b) / 2;
      lines.push({ pts: [[C[0] + 100 * Math.cos(m), C[1] + 100 * Math.sin(m)], [C[0] + 420 * Math.cos(m), C[1] + 420 * Math.sin(m)]], clip: B, a: St({ zone: 'z30', imp: 1, zebra: 4, tags: ['rue'] }) });
    });
    return {
      lines, outline, outlineA: St({ lanes: 1, imp: 2, avenue: true, tags: ['boulevard'] }), mergeR: 12,
      lightAt: n => n.tags.has('avenue') && n.tags.has('boulevard'),
      stopAt: () => false,
      classify: (cx, cz) => {
        const d = hyp(cx - C[0], cz - C[1]);
        if (d < 60) return { ring: 0, plaza: true };
        const a = Math.atan2(cz - C[1], cx - C[0]);
        if (d > 230 && (Math.abs(((a - deg(185)) + 3 * Math.PI) % TAU - Math.PI) < deg(25) || Math.abs(((a - deg(50)) + 3 * Math.PI) % TAU - Math.PI) < deg(20))) return { ring: 3 };   // parks
        return { ring: d < 140 ? 1 : 2 };
      },
    };
  };

  // ---------------- Berlin: two street grids at an angle, joined along a wide Allee; a Platz and a park
  TOWNS.berlin = function () {
    const outline = [[-300, -270], [30, -330], [320, -225], [335, 110], [180, 315], [-165, 305], [-325, 80]];
    const s0 = [-60, -420], s1 = [120, 420];                             // the Allee
    const west = halfPlane(outline, s0, s1, false), east = halfPlane(outline, s0, s1, true);
    const lines = [];
    lines.push({ pts: [s0, s1], a: St({ lanes: 2, median: 4, imp: 3, avenue: true, zebra: 2, tags: ['allee'] }) });
    // west grid: blocks about 150 x 110 m
    for (let x = -255; x <= 200; x += 150) lines.push({ pts: [[x, -450], [x, 450]], clip: west, a: St({ zone: 'z30', tags: ['w'] }) });
    for (let z = -235; z <= 300; z += 110) {
      const main = Math.abs(z - (-15)) < 1;
      lines.push({ pts: [[-450, z], [450, z]], clip: west, a: main ? St({ imp: 2, zebra: 2, avenue: true, tags: ['main'] }) : St({ zone: 'z30', tags: ['w'] }) });
    }
    // east grid, turned 22°: blocks about 140 x 120 m
    const t = deg(22), E = (u, v) => { const p = rot(u, v, t); return [p[0] + 120, p[1]]; };
    for (let u = -300; u <= 330; u += 140) lines.push({ pts: [E(u, -500), E(u, 500)], clip: east, a: St({ zone: 'z30', tags: ['e'] }) });
    for (let v = -300; v <= 360; v += 120) {
      const main = Math.abs(v - 60) < 1;
      lines.push({ pts: [E(-500, v), E(500, v)], clip: east, a: main ? St({ imp: 2, zebra: 2, avenue: true, tags: ['main'] }) : St({ zone: 'z30', tags: ['e'] }) });
    }
    return {
      lines, outline, outlineA: St({ imp: 2, tags: ['edge'] }), mergeR: 14,
      lightAt: n => n.tags.has('allee') && (n.tags.has('main') || n.tags.has('edge')),
      stopAt: n => n.tags.has('edge') && n.tags.has('main'),
      classify: (cx, cz) => {
        if (hyp(cx - (-180), cz - (-70)) < 60) return { ring: 0, plaza: true };    // the Platz
        if (hyp(cx - 250, cz - 180) < 75) return { ring: 3 };                     // Volkspark
        return { ring: hyp(cx, cz) < 190 ? 1 : 2 };
      },
    };
  };

  // ---------------- Sofia: two yellow-paved boulevards crossing in the centre, a small inner ring with old-town
  // lanes, and wide boulevards round the housing estates further out
  TOWNS.sofia = function () {
    const outline = polyAt(0, 0, [390, 360, 400, 370, 395, 365, 385, 375], [-90, -45, 0, 45, 90, 135, 180, 225].map(a => deg(a + 8)));
    const inner = polyAt(0, 0, [175, 160, 185, 170, 180, 165], [-80, -20, 40, 100, 160, 220].map(deg));
    const lines = [];
    const B1 = [rot(0, -520, deg(9)), rot(0, 520, deg(9))], B2 = [rot(-520, 0, deg(-7)), rot(520, 0, deg(-7))];
    for (const b of [B1, B2]) lines.push({ pts: b, a: St({ lanes: 2, median: 3, imp: 3, avenue: true, boulevard: true, zebra: 2, tags: ['blvd'] }) });
    lines.push({ pts: inner, closed: true, a: St({ imp: 2, avenue: true, zebra: 2, tags: ['ring'] }) });
    // old town lanes inside the ring
    const old = [[[-200, -90], [40, -150], [200, -40]], [[-190, 70], [-20, 40], [210, 120]], [[-90, -200], [-70, 0], [-110, 200]], [[90, -200], [70, -10], [110, 200]]];
    for (const p of old) lines.push({ pts: p, clip: inner, a: St({ zone: 'z30', zebra: 3, tags: ['old'] }) });
    // outer boulevards round the estates
    for (const x of [-280, 280]) lines.push({ pts: [[x, -520], [x, 520]], a: St({ lanes: 1, imp: 2, tags: ['outer'] }) });
    for (const z of [-275, 275]) lines.push({ pts: [[-520, z], [520, z]], a: St({ lanes: 1, imp: 2, tags: ['outer'] }) });
    // estate access streets from the ring outwards
    for (const a of [25, 68, 160, 205, 248, 338].map(deg)) lines.push({ pts: [[140 * Math.cos(a), 140 * Math.sin(a)], [470 * Math.cos(a), 470 * Math.sin(a)]], a: St({ zone: 'z30', zebra: 3, tags: ['estate'] }) });
    return {
      lines, outline, outlineA: St({ imp: 2, tags: ['edge'] }), mergeR: 14,
      lightAt: n => n.tags.has('blvd') && (n.tags.has('ring') || n.tags.has('outer') || n.tags.has('blvd') && n.lines.size > 2),
      stopAt: n => n.tags.has('edge') && n.tags.has('outer'),
      classify: (cx, cz, kerb) => {
        if (kerb.filter(p => inPoly(inner, p[0], p[1])).length > kerb.length / 2) return { ring: 1 };
        if (hyp(cx - 330, cz - 160) < 90 || (cx > 280 && cz > 0 && cz < 275)) return { ring: 3 };   // the big park
        return { ring: 2, estate: true };
      },
    };
  };

  const API = { TOWNS, arrange, inPoly, halfPlane, rot };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.LRTOWNS = API;
})(typeof window !== 'undefined' ? window : this);

// Licence Run — Apache License 2.0
// Builds the 3D world from the generated map (net.js): terrain, road surfaces with markings,
// bridges with parapets and piers, guardrails and the motorway median barrier, the town ground
// and sidewalk blocks, the river, forests and street trees, street lamps, and per-country signs
// and traffic lights. Runs in the browser with three.js r128; reuses the original game's
// materials and tree / lamp models (passed in `ref`).
(function () {
  const T = THREE, hyp = Math.hypot, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

  // ------------------------------------------------------------ mesh builder
  class MB {
    constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
    v(x, y, z, nx, ny, nz, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, w); return this.p.length / 3 - 1; }
    tri(a, b, c) { this.i.push(a, b, c); }
    quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
    geo() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
      g.setIndex(this.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1));
      return g;
    }
    get count() { return this.p.length / 3; }
  }
  // per-sample frame of a polyline: tangent and right vector
  function frames(pts) {
    return pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz) || 1; return { tx: dx / l, tz: dz / l, rx: -dz / l, rz: dx / l }; });
  }
  function cumLen(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; }
  // a strip across [l0, l1] (lateral, + = right) along a polyline with heights ys (+dy); faces up
  function strip(mb, pts, ys, l0, l1, dy, uScale, from, to) {
    const F = frames(pts), S = cumLen(pts); let prev = -1;
    from = from || 0; to = to === undefined ? pts.length - 1 : to;
    for (let i = from; i <= to; i++) {
      const p = pts[i], f = F[i], y = ys[i] + dy;
      const a = mb.v(p[0] + f.rx * l0, y, p[1] + f.rz * l0, 0, 1, 0, l0 / uScale, S[i] / uScale);
      const b = mb.v(p[0] + f.rx * l1, y, p[1] + f.rz * l1, 0, 1, 0, l1 / uScale, S[i] / uScale);
      if (prev >= 0) mb.quad(prev, prev + 1, b, a);
      prev = a;
    }
  }
  // a vertical strip at lateral l from y+dyTop down to y+dyBot, facing +side (1 = right, -1 = left)
  function wall(mb, pts, ys, l, dyTop, dyBot, side, from, to) {
    const F = frames(pts), S = cumLen(pts); let prev = -1;
    from = from || 0; to = to === undefined ? pts.length - 1 : to;
    for (let i = from; i <= to; i++) {
      const p = pts[i], f = F[i], x = p[0] + f.rx * l, z = p[1] + f.rz * l;
      const a = mb.v(x, ys[i] + dyTop, z, f.rx * side, 0, f.rz * side, S[i] / 4, dyTop / 4);
      const b = mb.v(x, ys[i] + dyBot, z, f.rx * side, 0, f.rz * side, S[i] / 4, dyBot / 4);
      if (prev >= 0) { if (side > 0) mb.quad(prev, prev + 1, b, a); else mb.quad(prev, a, b, prev + 1); }
      prev = a;
    }
  }
  function boxAt(mb, cx, cy, cz, yaw, sx, sy, sz) { // oriented box
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c], N = (x, z) => [x * c + z * s, -x * s + z * c];
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const faces = [[[1, 0, 0], [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]], [[-1, 0, 0], [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]],
      [[0, 0, 1], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]], [[0, 0, -1], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]], [[0, 1, 0], [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]]];
    for (const [n, q] of faces) { const nn = N(n[0], n[2]); const k = q.map(v => { const p = P(...v); return mb.v(p[0], p[1], p[2], nn[0], n[1], nn[1], (v[0] + v[2]) / 2, v[1] / 2); }); mb.quad(k[0], k[1], k[2], k[3]); }
  }

  // ------------------------------------------------------------ the world
  window.LRWORLD = { build, buildSigns, townRows, boulevards };

  function build(W, ref) {
    const g = new T.Group(); g.name = 'World';
    const N = W.N, R = W.R, E = W.edges, TER = W.TER, H = W.H;
    const tH = (x, z) => { // terrain height (bilinear)
      const fx = clamp((x - TER.x0) / TER.d, 0, TER.n - 1.001), fz = clamp((z - TER.z0) / TER.d, 0, TER.n - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const h = (a, b) => H[b * TER.n + a]; return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
    };
    const mesh = (mb, mat, name, shadow) => { const m = new T.Mesh(mb.geo(), mat); m.name = name; if (shadow === false) m.userData.noShadow = true; g.add(m); return m; };
    // ---------------- materials
    const grass = ref.grass.clone(); grass.name = 'LR_terrain'; grass.map = ref.grass.map.clone(); grass.map.repeat.set(1, 1); grass.map.needsUpdate = true;
    const asph = ref.asph.clone(); asph.name = 'LR_asphalt'; asph.map = ref.asph.map.clone(); asph.map.repeat.set(1, 1); asph.map.needsUpdate = true;
    const side = ref.side; side.name = 'LR_sidewalk';
    const mark = new T.MeshStandardMaterial({ color: 0xe8e8e4, roughness: .6 }); mark.name = 'LR_marking';
    const concrete = new T.MeshStandardMaterial({ color: 0xa9a59c, roughness: .85 }); concrete.name = 'LR_concrete';
    const steel = new T.MeshStandardMaterial({ color: 0xa8afb6, roughness: .35, metalness: .7 }); steel.name = 'LR_guardrail';
    const water = new T.MeshStandardMaterial({ color: 0x3d5a63, roughness: .08, metalness: .25 }); water.name = 'LR_water';
    // ---------------- terrain
    { const mb = new MB(), n = TER.n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = TER.x0 + i * TER.d, z = TER.z0 + j * TER.d, h = H[j * n + i];
        const hx = H[j * n + Math.min(n - 1, i + 1)] - H[j * n + Math.max(0, i - 1)], hz = H[Math.min(n - 1, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i];
        const nx = -hx / (2 * TER.d), nz = -hz / (2 * TER.d), l = hyp(nx, 1, nz);
        mb.v(x, h, z, nx / l, 1 / l, nz / l, x / 7, z / 7);
      }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; mb.quad(a, a + n, a + n + 1, a + 1); }
      if (!ref.noTerrain) mesh(mb, grass, 'terrain'); }
    // ---------------- town ground: the paved area out to the outer kerb of the edge streets (flat, y = 0)
    const GROUND = LRNET.townGround(W);
    { const mb = new MB(), tri = T.ShapeUtils.triangulateShape(GROUND.map(p => new T.Vector2(p[0], p[1])), []);
      for (const p of GROUND) mb.v(p[0], .01, p[1], 0, 1, 0, p[0] / 7, p[1] / 7);
      for (const t of tri) mb.tri(t[0], t[2], t[1]);
      mesh(mb, asph, 'townGround'); }
    // ---------------- road surfaces (design roads, centre to centre so junctions are covered)
    const SH = r => r.kind === 'mw' ? [.9, 2.6] : r.kind === 'ramp' ? [.7, 1.3] : r.kind === 'town' ? [.1, .1] : [.5, .6]; // left, right shoulders
    { const mb = new MB(), mbs = new MB();
      const inG = (x, z) => inPoly(GROUND, x, z);
      R.forEach((r, ri) => {
        const town = N[r.a].town && N[r.b].town;
        if (town) {
          // town streets are paved by the town ground; pave the ones that leave it (edge streets bending outward)
          const F = frames(r.pts); let out = false;
          for (let i = 0; i < r.pts.length && !out; i++) for (const sd of [1, -1]) { const p = r.pts[i]; if (!inG(p[0] + F[i].rx * sd * (r.half - .3), p[1] + F[i].rz * sd * (r.half - .3))) out = true; }
          if (out) strip(mb, r.pts, r.y, -r.half - .3, r.half + .3, .016 + (ri % 7) * .001, 7);
          return;
        }
        const [sl, sr] = SH(r), dy = .02 + (ri % 7) * .0015;
        strip(mb, r.pts, r.y, -r.half - sl, r.half + sr, dy, 7);
        // embankment / cutting slopes from the road edge down (or up) to the terrain, grassed; none under bridges
        const F = frames(r.pts), S = cumLen(r.pts);
        for (const sd of [1, -1]) {
          const edge = sd > 0 ? r.half + sr : r.half + sl;
          let prev = -1;
          for (let i = 0; i < r.pts.length; i++) {
            if (r.br.some(b => S[i] > b[0] + 2 && S[i] < b[1] - 2)) { prev = -1; continue; }
            const p = r.pts[i], f = F[i], ex = p[0] + f.rx * sd * edge, ez = p[1] + f.rz * sd * edge, ey = r.y[i] + dy - .01;
            const drop = ey - tH(ex + f.rx * sd * 1.5, ez + f.rz * sd * 1.5), out = edge + clamp(Math.abs(drop) * 1.7 + .8, 1, 18);
            const ox = p[0] + f.rx * sd * out, oz = p[1] + f.rz * sd * out, oy = tH(ox, oz) - .15;
            const a = mbs.v(ex, ey, ez, 0, 1, 0, ex / 7, ez / 7), b = mbs.v(ox, oy, oz, 0, 1, 0, ox / 7, oz / 7);
            if (prev >= 0) { if (sd > 0) mbs.quad(prev, prev + 1, b, a); else mbs.quad(prev, a, b, prev + 1); }
            prev = a;
          }
        }
      });
      // rural junction pads
      // the pad follows the roads' own grades (a flat disc would cover sloping roads, and cars on them)
      const padY = (n, x, z) => { let best = null; for (const r of R) { if (r.a !== n.id && r.b !== n.id) continue; const q = LRNET.nearestOn(r.pts, x, z); if (!best || q.d < best.d) best = { d: q.d, y: lerp(r.y[q.i], r.y[Math.min(r.y.length - 1, q.i + 1)], q.t) }; } return best ? best.y : n.y; };
      for (const n of N) if (!n.town && (n.kind === 'j' || n.kind === 'bend' || n.kind === 'gate' || n.kind === 'end')) {
        const K = 24, rr = n.H + 3, rings = [0, .35, .7, 1], base = mb.count;
        mb.v(n.x, n.y + .01, n.z, 0, 1, 0, n.x / 7, n.z / 7);
        for (let j = 1; j < rings.length; j++) for (let k = 0; k < K; k++) {
          const th = k / K * TAU, x = n.x + rr * rings[j] * Math.cos(th), z = n.z + rr * rings[j] * Math.sin(th);
          mb.v(x, padY(n, x, z) + .01, z, 0, 1, 0, x / 7, z / 7);
        }
        const at = (j, k) => base + 1 + (j - 1) * K + (k % K);
        for (let k = 0; k < K; k++) mb.tri(base, at(1, k + 1), at(1, k));
        for (let j = 1; j < rings.length - 1; j++) for (let k = 0; k < K; k++) mb.quad(at(j, k), at(j, k + 1), at(j + 1, k + 1), at(j + 1, k));
      }
      // town exit stubs (between the town ground and the gates)
      R.forEach((r, ri) => { if (!(r.kind === 'town' && !(N[r.a].town && N[r.b].town))) return; strip(mb, r.pts, r.y, -r.half - .4, r.half + .4, .025, 7); });
      const slope = grass.clone(); slope.name = 'LR_slope'; slope.side = T.DoubleSide;
      mesh(mb, asph, 'roads'); mesh(mbs, slope, 'roadSlopes'); }
    // ---------------- markings (on the logical edges, so they stop at the junctions)
    { const mb = new MB();
      const dashes = (pts, ys, l, w, dash, gap, y0) => {
        const S = cumLen(pts), F = frames(pts); let s = 0;
        while (s + dash <= S[S.length - 1]) {
          let i0 = 0; while (i0 < S.length - 2 && S[i0 + 1] < s) i0++;
          let i1 = i0; while (i1 < S.length - 2 && S[i1 + 1] < s + dash) i1++;
          const sub = [], sy = [];
          const at = (ss) => { let i = 0; while (i < S.length - 2 && S[i + 1] < ss) i++; const t = (ss - S[i]) / ((S[i + 1] - S[i]) || 1); return [[lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)], lerp(ys[i], ys[i + 1], t)]; };
          const a = at(s), b = at(s + dash); sub.push(a[0]); sy.push(a[1]); for (let i = i0 + 1; i <= i1; i++) { sub.push(pts[i]); sy.push(ys[i]); } sub.push(b[0]); sy.push(b[1]);
          strip(mb, sub, sy, l - w / 2, l + w / 2, y0, 1);
          s += dash + gap;
        }
      };
      for (const e of E) {
        const ys = e.ys, y0 = e.town ? .035 : .055;
        if (e.oneway) {
          strip(mb, e.pts, ys, e.half - .25, e.half - .1, y0, 1); strip(mb, e.pts, ys, -e.half + .1, -e.half + .25, y0, 1);
          for (let k = 1; k < e.lanes; k++) dashes(e.pts, ys, -e.half + k * 3.5, .15, 6, 12, y0);
        } else {
          if (!e.town) { strip(mb, e.pts, ys, e.half - .25, e.half - .1, y0, 1); strip(mb, e.pts, ys, -e.half + .1, -e.half + .25, y0, 1); }
          if (e.median > 0) { for (const sd of [1, -1]) strip(mb, e.pts, ys, sd * e.median / 2 - .08, sd * e.median / 2 + .08, y0, 1); }
          else if (e.zone !== 'z30' || e.lanes > 1) dashes(e.pts, ys, 0, .12, e.town ? 3 : 4, e.town ? 6 : 8, y0);
          for (let k = 1; k < e.lanes; k++) for (const sd of [1, -1]) dashes(e.pts, ys, sd * (e.median / 2 + k * 3.5), .12, 3, 6, y0);
        }
        // stop lines at controlled approaches (end of the edge, right half)
        for (const [end, nid] of [[0, e.a], [1, e.b]]) {
          const n = N[nid]; if (n.kind !== 'j') continue;
          const arm = n.arms.findIndex(a => a.e === e.id && a.end === end); if (arm < 0) continue;
          const c = n.ctl[arm]; if (c === 'none' || c === 'prio') continue;
          if (e.oneway && end === 0) continue;               // traffic leaves on this arm
          const pts = end === 1 ? e.pts : e.pts.slice().reverse(), yy = end === 1 ? ys : ys.slice().reverse(), m = pts.length - 1;
          const q = pts[m], p = pts[Math.max(0, m - 2)], dx = q[0] - p[0], dz = q[1] - p[1], l = hyp(dx, dz) || 1, tx = dx / l, tz = dz / l, rx = -tz, rz = tx;
          const l0 = e.oneway ? -e.half : 0, l1 = e.half, w = c === 'yield' ? .3 : .45;
          const cx = q[0] - tx * .6, cz = q[1] - tz * .6, Y = yy[m] + y0;
          const A = mb.v(cx + rx * l0 - tx * w / 2, Y, cz + rz * l0 - tz * w / 2, 0, 1, 0, 0, 0), B = mb.v(cx + rx * l1 - tx * w / 2, Y, cz + rz * l1 - tz * w / 2, 0, 1, 0, 1, 0);
          const C = mb.v(cx + rx * l1 + tx * w / 2, Y, cz + rz * l1 + tz * w / 2, 0, 1, 0, 1, 1), Dd = mb.v(cx + rx * l0 + tx * w / 2, Y, cz + rz * l0 + tz * w / 2, 0, 1, 0, 0, 1);
          mb.quad(A, B, C, Dd); // facing up
        }
        // zebra crossings
        for (const s of e.cross) {
          const S = cumLen(e.pts); let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
          const F = frames(e.pts)[i], cx = e.pts[i][0], cz = e.pts[i][1], Y = e.ys[i] + y0 + .002;
          for (let l = -e.half + .4; l < e.half - .3; l += 1.0) {
            const x0 = cx + F.rx * l, z0 = cz + F.rz * l, x1 = cx + F.rx * (l + .5), z1 = cz + F.rz * (l + .5);
            const a = mb.v(x0 - F.tx * 2, Y, z0 - F.tz * 2, 0, 1, 0, 0, 0), b = mb.v(x1 - F.tx * 2, Y, z1 - F.tz * 2, 0, 1, 0, 1, 0), c = mb.v(x1 + F.tx * 2, Y, z1 + F.tz * 2, 0, 1, 0, 1, 1), d = mb.v(x0 + F.tx * 2, Y, z0 + F.tz * 2, 0, 1, 0, 0, 1);
            mb.quad(a, b, c, d); // facing up
          }
        }
      }
      mesh(mb, mark, 'markings', false); }
    // ---------------- sidewalk blocks (kerb 15 cm)
    { const mb = new MB();
      for (const b of W.blocks) {
        const P = b.kerb, n = P.length, base = mb.count;
        const tri = T.ShapeUtils.triangulateShape(P.map(p => new T.Vector2(p[0], p[1])), []);
        for (const p of P) mb.v(p[0], .15, p[1], 0, 1, 0, p[0] / 3, p[1] / 3);
        for (const t of tri) mb.tri(base + t[0], base + t[2], base + t[1]);
        for (let i = 0; i < n; i++) { // kerb faces (outward)
          const p = P[i], q = P[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], l = hyp(dx, dz) || 1, nx = dz / l, nz = -dx / l;
          const a = mb.v(p[0], .15, p[1], nx, 0, nz, 0, .05), bb = mb.v(q[0], .15, q[1], nx, 0, nz, l / 3, .05), c = mb.v(q[0], 0, q[1], nx, 0, nz, l / 3, 0), d = mb.v(p[0], 0, p[1], nx, 0, nz, 0, 0);
          mb.quad(a, bb, c, d);
        }
      }
      // the outer band of blocks is a green belt: parks behind the sidewalk
      const mg = new MB();
      for (const b of W.blocks) {
        if (!(b.ring >= 3)) continue;
        let K = b.kerb.slice(); if (area(K) < 0) K.reverse(); const P = inset(K, 4.6).filter(p => inPoly(K, p[0], p[1]) && distPoly(K, p[0], p[1]) >= 4.3); if (P.length < 4) continue; const base = mg.count;
        const tri = T.ShapeUtils.triangulateShape(P.map(p => new T.Vector2(p[0], p[1])), []);
        for (const p of P) mg.v(p[0], .165, p[1], 0, 1, 0, p[0] / 7, p[1] / 7);
        for (const t of tri) mg.tri(base + t[0], base + t[2], base + t[1]);
        b.park = P;
      }
      for (const b of W.blocks) {
        if (!b.estate) continue;
        let K = b.kerb.slice(); if (area(K) < 0) K.reverse(); const P = inset(K, 4.6 + 16).filter(p => inPoly(K, p[0], p[1]) && distPoly(K, p[0], p[1]) >= 20); if (P.length < 4) continue; const base = mg.count;
        const tri = T.ShapeUtils.triangulateShape(P.map(p => new T.Vector2(p[0], p[1])), []);
        for (const p of P) mg.v(p[0], .17, p[1], 0, 1, 0, p[0] / 7, p[1] / 7);
        for (const t of tri) mg.tri(base + t[0], base + t[2], base + t[1]);
        b.lawn = P;
      }
      mesh(mb, side, 'sidewalks'); mesh(mg, grass, 'parks'); }
    // ---------------- bridges: deck, parapets, piers
    { const mb = new MB(), mr = new MB();
      for (const r of R) {
        if (!r.br.length) continue;
        const [sl, sr] = SH(r), L = -r.half - sl - .6, Rr = r.half + sr + .6;
        for (const [s0, s1] of r.br) {
          let i0 = 0; while (i0 < r.S.length - 1 && r.S[i0] < s0) i0++; let i1 = i0; while (i1 < r.S.length - 1 && r.S[i1] < s1) i1++;
          if (i1 - i0 < 2) continue;
          // deck: underside and the two edges
          const F = frames(r.pts);
          strip(mb, r.pts, r.y, Rr, L, -1.15, 4, i0, i1); // facing down (reversed order)
          wall(mb, r.pts, r.y, Rr, .02, -1.15, 1, i0, i1); wall(mb, r.pts, r.y, L, .02, -1.15, -1, i0, i1);
          // parapets (concrete upstands) with a steel handrail
          for (const [l, sd] of [[Rr, 1], [L, -1]]) {
            wall(mb, r.pts, r.y, l, .85, .02, sd, i0, i1); wall(mb, r.pts, r.y, l - sd * .3, .85, .02, -sd, i0, i1); strip(mb, r.pts, r.y, Math.min(l, l - sd * .3), Math.max(l, l - sd * .3), .85, 4, i0, i1);
            wall(mr, r.pts, r.y, l - sd * .15, 1.15, 1.05, sd, i0, i1); wall(mr, r.pts, r.y, l - sd * .15, 1.15, 1.05, -sd, i0, i1);
          }
          // piers every ~28 m (not in the river channel)
          const spanLen = s1 - s0, np = Math.max(1, Math.round(spanLen / 28));
          for (let k = 1; k < np; k++) {
            const s = s0 + spanLen * k / np; let i = i0; while (i < i1 && r.S[i] < s) i++;
            const p = r.pts[i], f = F[i], top = r.y[i] - 1.15, gnd = tH(p[0], p[1]) - .5;
            const rq = W.RIVER ? LRNET.nearestOn(W.RIVER, p[0], p[1]) : null;
            if (top - gnd < .5 || (rq && rq.d < W.RIVER_W / 2 - 2)) continue;
            const yaw = Math.atan2(f.tx, f.tz);
            boxAt(mb, p[0], (top + gnd) / 2, p[1], yaw, (Rr - L) * .55, top - gnd, 1.1);
            boxAt(mb, p[0], top - .25, p[1], yaw, Rr - L - .4, .5, 1.6);   // pier cap
          }
          // abutments at both ends
          for (const i of [i0, i1]) { const p = r.pts[i], f = F[i]; boxAt(mb, p[0], r.y[i] - 2.2, p[1], Math.atan2(f.tx, f.tz), Rr - L + 1, 2.4, 1.6); }
        }
      }
      mesh(mb, concrete, 'bridges'); mesh(mr, steel, 'bridgeRails', false); }
    // ---------------- motorway: guardrails on the outer edges, concrete barrier in the median
    // (both stop short of the junction pads where the motorway ends in a country road)
    const PADS = N.filter(n => !n.town && (n.kind === 'j' || n.kind === 'bend' || n.kind === 'gate' || n.kind === 'end')).map(n => [n.x, n.z, n.H + 3]);
    const onPad = (x, z, m) => PADS.some(q => hyp(x - q[0], z - q[1]) < q[2] + m);
    { const mb = new MB(), mc = new MB();
      const ramps = R.filter(r => r.kind === 'ramp');
      const nearRamp = (x, z) => ramps.some(r => LRNET.nearestOn(r.pts, x, z).d < 9) || onPad(x, z, 6);
      for (const r of R) {
        if (r.kind !== 'mw') continue;
        const [sl, sr] = SH(r), l = r.half + sr + .4, F = frames(r.pts);
        let run = [];
        const flush = () => { if (run.length > 3) { const P = run.map(i => r.pts[i]), Y = run.map(i => r.y[i]); wall(mb, P, Y, l, .75, .45, -1); wall(mb, P, Y, l, .75, .45, 1); } run = []; };
        for (let i = 0; i < r.pts.length; i++) {
          const p = r.pts[i], f = F[i], x = p[0] + f.rx * l, z = p[1] + f.rz * l;
          const onBr = r.br.some(b => r.S[i] >= b[0] && r.S[i] <= b[1]);
          if (nearRamp(x, z) || onBr) { flush(); continue; }
          run.push(i);
          if (i % 2 === 0) boxAt(mb, x, r.y[i] + .35, z, Math.atan2(f.tx, f.tz), .12, .7, .12);
        }
        flush();
      }
      // median barrier along the axis
      const AX = W.D.AX, AXS = cumLen(AX), ay = AX.map(p => { const a = LRNET.nearestOn(R.find(r => r.kind === 'mw' && r.cw === 'SB').pts, p[0], p[1]); return null; });
      const sb = R.filter(r => r.kind === 'mw' && r.cw === 'SB'), axY = AX.map(p => { let best = null; for (const r of sb) { const q = LRNET.nearestOn(r.pts, p[0], p[1]); if (!best || q.d < best.d) best = { d: q.d, y: lerp(r.y[q.i], r.y[Math.min(r.y.length - 1, q.i + 1)], q.t) }; } return best ? best.y : 0; });
      const barrier = (P, Y) => { if (P.length < 3) return; wall(mc, P, Y, .3, .25, -.3, 1); wall(mc, P, Y, -.3, .25, -.3, -1); wall(mc, P, Y, .12, .85, .25, 1); wall(mc, P, Y, -.12, .85, .25, -1); strip(mc, P, Y, -.12, .12, .85, 2); };
      { let P = [], Y = []; AX.forEach((p, i) => { if (onPad(p[0], p[1], 8)) { barrier(P, Y); P = []; Y = []; } else { P.push(p); Y.push(axY[i]); } }); barrier(P, Y); }
      mesh(mb, steel, 'guardrails', false); mesh(mc, concrete, 'medianBarrier'); }
    // ---------------- river
    { const mb = new MB(), Y = W.RIVER.map((p, i) => W.riverY(cumLen(W.RIVER)[i]));
      strip(mb, W.RIVER, Y, -W.RIVER_W / 2 - 4, W.RIVER_W / 2 + 4, 0, 12);
      mesh(mb, water, 'river', false); }
    // ---------------- trees: forests, roadside rows, town streets; and street lamps
    const trees = [], poles = [], heads = [], glows = [];
    const rnd = (() => { let s = 99; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const roadsHash = new Map(), CELL = 40, hk = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
    const addClear = (x, z, rad, rid) => { const k = hk(x, z); if (!roadsHash.has(k)) roadsHash.set(k, []); roadsHash.get(k).push([x, z, rad, rid]); };
    for (const r of R) for (let i = 0; i < r.pts.length; i += 3) addClear(r.pts[i][0], r.pts[i][1], r.half + (r.kind === 'mw' ? 14 : 7), r.id);
    for (const q of PADS) for (let a = 0; a < 8; a++) addClear(q[0] + Math.cos(a) * q[2] * .5, q[1] + Math.sin(a) * q[2] * .5, q[2] * .5 + 5, -1);
    const clearOfRoads = (x, z, skip) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = roadsHash.get((cx + a) + ',' + (cz + b)); if (L) for (const q of L) if (q[3] !== skip && hyp(x - q[0], z - q[1]) < q[2]) return false; } return true; };
    const fN = (x, z) => { const v = (a, b) => Math.sin(a * 1.7 + Math.cos(b * 1.3)) * .5 + .5; return v(x / 260, z / 260) * .6 + v(x / 90 + 3, z / 90 + 1) * .4; };
    for (let z = -1980; z < 1980; z += 17) for (let x = -1980; x < 1980; x += 17) {
      const jx = x + (rnd() - .5) * 12, jz = z + (rnd() - .5) * 12;
      if (fN(jx, jz) < .66 || hyp(jx, jz) < 470) continue;
      if (LRNET.nearestOn(W.RIVER, jx, jz).d < W.RIVER_W / 2 + 10 || !clearOfRoads(jx, jz)) continue;
      const s = 1 + rnd() * .7; trees.push([jx, tH(jx, jz) - .1, jz, rnd() * TAU, s, s, s]);
    }
    for (const r of R) { // alleys along some country roads
      if (r.kind !== 'country') continue;
      for (let i = 0; i < r.pts.length; i += 6 + Math.floor(rnd() * 4)) {
        if (fN(r.pts[i][0] * 3, r.pts[i][1] * 3) < .55 || r.br.some(b => r.S[i] >= b[0] - 10 && r.S[i] <= b[1] + 10)) continue;
        const F = frames(r.pts)[i];
        for (const sd of [1, -1]) { const l = sd * (r.half + 4.5 + rnd() * 2), x = r.pts[i][0] + F.rx * l, z = r.pts[i][1] + F.rz * l; if (hyp(x, z) < 470 || !clearOfRoads(x, z, r.id)) continue; const s = .9 + rnd() * .5; trees.push([x, tH(x, z) - .1, z, rnd() * TAU, s, s, s]); }
      }
    }
    // town streets: lamps every 28 m on both sides, trees between them; outside the outer ring road
    // there is no pavement, so there they stand on the verge
    const outside = (x, z) => !inPoly(GROUND, x, z) || distPoly(GROUND, x, z) < .8;
    for (const e of E) {
      if (!e.town) continue;
      const F = frames(e.pts), S = cumLen(e.pts);
      for (let s = 6; s < e.len - 4; s += 28) for (const sd of [1, -1]) {
        let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
        if (e.cross.some(c => Math.abs(c - s) < 5)) continue;
        const f = F[i]; let l = sd * (e.half + 1.3), x = e.pts[i][0] + f.rx * l, z = e.pts[i][1] + f.rz * l;
        if (outside(x, z)) { l = sd * (e.half + 2.8); x = e.pts[i][0] + f.rx * l; z = e.pts[i][1] + f.rz * l; }
        poles.push([x, 3.2, z]); const hx = x - f.rx * sd * 1.2, hz = z - f.rz * sd * 1.2; heads.push([hx, 6.4, hz, Math.atan2(f.tx, f.tz)]); glows.push([hx, .2, hz, 0, 16, 1, 16]);
        // a tree half-way to the next lamp
        const s2 = s + 14; if (s2 > e.len - 6 || e.cross.some(c => Math.abs(c - s2) < 6)) continue;
        let i2 = 0; while (i2 < S.length - 2 && S[i2 + 1] < s2) i2++;
        const f2 = F[i2]; let l2 = sd * (e.half + 1.2), tx = e.pts[i2][0] + f2.rx * l2, tz = e.pts[i2][1] + f2.rz * l2;
        if (outside(tx, tz)) { l2 = sd * (e.half + 4.5); tx = e.pts[i2][0] + f2.rx * l2; tz = e.pts[i2][1] + f2.rz * l2; }
        const sc = .75 + rnd() * .3; trees.push([tx, .15, tz, rnd() * TAU, sc, sc, sc]);
      }
    }
    // park trees (loose groups, paths left open)
    for (const b of W.blocks) if (b.park) {
      const P = b.park; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      for (let z = z0 + 6; z < z1 - 6; z += 11) for (let x = x0 + 6; x < x1 - 6; x += 11) {
        const jx = x + (rnd() - .5) * 7, jz = z + (rnd() - .5) * 7;
        if (fN(jx * 4, jz * 4) < .42 || !inPoly(P, jx, jz) || distPoly(P, jx, jz) < 4) continue;
        const sc = .8 + rnd() * .5; trees.push([jx, .15, jz, rnd() * TAU, sc, sc, sc]);
      }
    }
    // the plaza: a ring of trees
    for (const b of W.blocks) if (b.plaza) { let cx = 0, cz = 0; for (const p of b.kerb) { cx += p[0]; cz += p[1]; } cx /= b.kerb.length; cz /= b.kerb.length; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; trees.push([cx + Math.cos(a) * 22, .15, cz + Math.sin(a) * 18, rnd() * TAU, 1, 1, 1]); } }
    const inst = (geo, mat, list, name) => {
      const im = new T.InstancedMesh(geo, mat, list.length); im.name = name;
      const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3();
      list.forEach((it, k) => { p.set(it[0], it[1], it[2]); e.set(0, it[3] || 0, 0, 'YXZ'); q.setFromEuler(e); s.set(it[4] || 1, it[5] || 1, it[6] || 1); m4.compose(p, q, s); im.setMatrixAt(k, m4); });
      im.instanceMatrix.needsUpdate = true; g.add(im); return im;
    };
    for (let v = 0; v < ref.trees.length; v++) { const sub = trees.filter((t, i) => i % ref.trees.length === v); if (!sub.length) continue; inst(ref.trees[v].trunkGeo, ref.trees[v].trunkMat, sub, 'inst_trunk'); inst(ref.trees[v].leafGeo, ref.trees[v].leafMat, sub, 'treeLeaves'); }
    inst(ref.poleGeo, ref.poleMat, poles, 'inst_pole'); inst(ref.headGeo, ref.headMat, heads, 'lampHeads'); inst(ref.glowGeo, ref.glowMat, glows, 'lampGlows');
    g.userData.stats = { trees: trees.length, lamps: poles.length };
    return g;
  }

  // ------------------------------------------------------------ signs and traffic lights for one country
  function buildSigns(W, cc, ref) {
    const S = ref.SIGN, co = ref.CO[cc], N = W.N, E = W.edges, grp = new T.Group(); grp.name = 'Signs_' + cc;
    const planeG = new T.PlaneGeometry(1, 1), poleMat = ref.poleMat;
    const mats = {};
    const signMat = tex => { if (!mats[tex.uuid]) { mats[tex.uuid] = new T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: .1 }); } return mats[tex.uuid]; };
    // a sign on edge e for traffic travelling a->b (dir 1) or b->a (dir -1), at distance s along travel, lateral l (right)
    const at = (e, dir, s, l) => {
      const pts = dir > 0 ? e.pts : e.pts.slice().reverse(), ys = dir > 0 ? e.ys : e.ys.slice().reverse();
      const Sx = cumLen(pts), L = Sx[Sx.length - 1]; s = clamp(s, 1, L - 1);
      let i = 0; while (i < Sx.length - 2 && Sx[i + 1] < s) i++;
      const t = (s - Sx[i]) / ((Sx[i + 1] - Sx[i]) || 1), x = lerp(pts[i][0], pts[i + 1][0], t), z = lerp(pts[i][1], pts[i + 1][1], t), y = lerp(ys[i], ys[i + 1], t);
      const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], dl = hyp(dx, dz) || 1, tx = dx / dl, tz = dz / dl;
      return { x: x - tz * l, y, z: z + tx * l, tx, tz };
    };
    const place = (e, dir, s, l, tex, w, h, ph) => {
      const p = at(e, dir, s, l), g = new T.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = Math.atan2(-p.tx, -p.tz);
      const pole = new T.Mesh(ref.signPoleGeo(ph || 2.4), poleMat); pole.position.y = (ph || 2.4) / 2; g.add(pole);
      const f = new T.Mesh(planeG, signMat(tex)); f.scale.set(w, h, 1); f.position.set(0, (ph || 2.4) + h / 2 - .05, .04); g.add(f);
      if (ref.signBack) { const bk = new T.Mesh(planeG, ref.signBack); bk.scale.set(w * .92, h * .92, 1); bk.rotation.y = Math.PI; bk.position.set(0, (ph || 2.4) + h / 2 - .05, .02); g.add(bk); }
      grp.add(g);
    };
    const side = e => e.half + (e.kind === 'mw' ? 3.4 : e.kind === 'ramp' ? 2 : 1.6);
    // which ways traffic runs on an edge: [1] a->b, [-1] b->a
    const dirs = e => e.oneway ? [1] : [1, -1];
    const endNode = (e, dir) => N[dir > 0 ? e.b : e.a], startNode = (e, dir) => N[dir > 0 ? e.a : e.b];
    // ---------------- junction control: priority / yield / stop signs and traffic lights
    for (const n of N) {
      if (n.kind !== 'j') continue;
      n.arms.forEach((a, k) => {
        const e = E[a.e], dir = a.end === 1 ? 1 : -1;           // traffic on this arm approaching the node
        if (e.oneway && a.end === 0) return;
        const L = e.len, c = n.ctl[k];
        if (c === 'stop') place(e, dir, L - 1.5, side(e), S.stop(), .8, .8);
        else if (c === 'yield') place(e, dir, L - 1.5, side(e), S.yield(), .85, .85);
        else if (c === 'prio') place(e, dir, L - 1.5, side(e), S.prio(), .75, .75);
        else if (c === 'light') {
          const p = at(e, dir, L + .5 > L ? L - .5 : L, e.half + 1.2), g = new T.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = Math.atan2(-p.tx, -p.tz);
          const pole = new T.Mesh(ref.lightPoleGeo, poleMat); pole.position.y = 1.7; g.add(pole);
          const hs = new T.Mesh(ref.lightHeadGeo, ref.darkMat); hs.position.y = 3.9; g.add(hs);
          for (let q = 0; q < 3; q++) { const d = new T.Mesh(ref.discGeo, new T.MeshBasicMaterial({ color: 0x222222 })); d.name = 'LRL_' + n.id + '_' + k + '_' + q; d.position.set(0, 4.3 - q * .4, .16); g.add(d); }
          grp.add(g);
        }
      });
    }
    // ---------------- zones, town gates, motorway, posted limits, crossings, curves
    for (const e of E) for (const dir of dirs(e)) {
      const a = startNode(e, dir), b = endNode(e, dir), L = e.len, l = side(e);
      const others = n => n.arms.map(x => E[x.e]).filter(x => x !== e);
      // 30 zone begins / ends at the junction we leave
      if (e.zone === 'z30' && others(a).some(o => o.zone !== 'z30')) place(e, dir, 4, l, S.zone(30, co.zw, 0), 1, 1);
      if (e.zone === 'u' && others(a).some(o => o.zone === 'z30')) place(e, dir, 4, l, S.zone(30, co.zw, 1), 1, 1);
      // town gates: entering / leaving the built-up area
      if (b.kind === 'gate' && e.zone === 'r') place(e, dir, L - 6, l, S.town(co.town, co.ts, 0), 2, 2);
      if (b.kind === 'gate' && e.zone === 'u') place(e, dir, L - 6, l, S.town(co.town, co.ts, 1), 2, 2);
      // motorway begins / ends
      if (e.kind === 'mw' && a.kind === 'end') place(e, dir, 20, l, S.mw(co.mw, 0), 1.3, 1.3, 2.6);
      if (e.kind === 'mw' && b.kind === 'end') place(e, dir, L - 60, l, S.mw(co.mw, 1), 1.3, 1.3, 2.6);
      if (e.kind === 'ramp' && !e.off) place(e, dir, 12, l, S.mw(co.mw, 0), 1.1, 1.1);
      if (e.kind === 'ramp' && e.off) place(e, dir, L - 40, l, S.mw(co.mw, 1), 1.1, 1.1);
      // posted limits
      if (e.posted) place(e, dir, Math.min(18, L / 3), l, S.speed(e.posted), .9, .9);
      else if (others(a).some(o => o.posted && o.zone === e.zone)) place(e, dir, Math.min(18, L / 3), l, S.end(), .9, .9);
      // pedestrian crossings
      for (const s of e.cross) { const sc = dir > 0 ? s : L - s; if (sc > 8) place(e, dir, sc - 6, l, S.ped(), .8, .8); }
      // sharp curves on country roads: warning sign 70 m ahead of the bend
      if (e.kind === 'country' || e.kind === 'ramp') {
        const pts = dir > 0 ? e.pts : e.pts.slice().reverse(), Sx = cumLen(pts);
        let last = -1e9;
        for (let i = 20; i < pts.length - 20; i += 5) {
          const p0 = pts[i - 20], p1 = pts[i], p2 = pts[i + 20];
          const a1 = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), a2 = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]); let da = a2 - a1; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (Math.abs(da) > .5 && Sx[i] - last > 250 && Sx[i] > 90) {
            // right turn when the heading rotates towards +right: cross > 0
            const cross = Math.cos(a1) * Math.sin(a2) - Math.sin(a1) * Math.cos(a2);
            place(e, dir, Sx[i] - 80, l, S.curve(cross > 0 ? 'R' : 'L'), .95, .95); last = Sx[i];
          }
        }
      }
    }
    return grp;
  }

  // ------------------------------------------------------------ rows of building fronts for the towns
  // Each block's kerb line is inset by the sidewalk width to the building line; nearly straight runs
  // become rows (one straight facade line each). Corners are shared so facades don't intersect.
  function townRows(W, sidewalk, D) {
    const rows = [], R = W.R, N = W.N;
    // street samples hashed by 10 m cells: distance from a point to the nearest street edge
    const SH = new Map(), C = 10, hk = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C);
    for (const r of R) { if (r.kind !== 'town') continue; for (let i = 0; i < r.pts.length; i++) { const k = hk(r.pts[i][0], r.pts[i][1]); if (!SH.has(k)) SH.set(k, []); SH.get(k).push([r.pts[i][0], r.pts[i][1], r.half]); } }
    const edgeDist = (x, z) => { let d = 1e9; const cx = Math.floor(x / C), cz = Math.floor(z / C); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const L = SH.get((cx + a) + ',' + (cz + b)); if (L) for (const q of L) d = Math.min(d, hyp(x - q[0], z - q[1]) - q[2]); } return d; };
    const streetAt = (x, z) => { let best = null; for (const r of R) { if (r.kind !== 'town') continue; const q = LRNET.nearestOn(r.pts, x, z); if (!best || q.d < best.d) best = { d: q.d, r }; } return best ? best.r : null; };
    for (const b of W.blocks) {
      if (b.plaza || b.ring >= 3) continue;
      // building line (positive-area polygon, inset by the sidewalk)
      let P = b.kerb.slice(); let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } if (A < 0) P.reverse();
      P = inset(P, sidewalk);
      // group consecutive segments into straight runs (direction change < 8 deg, length <= 40 m)
      const segs = []; for (let i = 0; i < P.length; i++) segs.push([P[i], P[(i + 1) % P.length]]);
      const dirOf = s => Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]);
      // start at the sharpest corner so runs don't wrap across it
      let start = 0, sharp = -1;
      for (let i = 0; i < segs.length; i++) { let d = Math.abs(dirOf(segs[i]) - dirOf(segs[(i - 1 + segs.length) % segs.length])); if (d > Math.PI) d = TAU - d; if (d > sharp) { sharp = d; start = i; } }
      const runs = []; let cur = null;
      for (let k = 0; k < segs.length; k++) {
        const s = segs[(start + k) % segs.length], d = dirOf(s);
        if (cur) { let dd = Math.abs(d - cur.d0); if (dd > Math.PI) dd = TAU - dd; const len = hyp(s[1][0] - cur.p0[0], s[1][1] - cur.p0[1]); if (dd < .14 && len < 40) { cur.p1 = s[1]; continue; } runs.push(cur); }
        cur = { p0: s[0], p1: s[1], d0: d };
      }
      if (cur) runs.push(cur);
      // corners: turning angle psi between consecutive runs (+ = convex, towards the block)
      const m = runs.length;
      runs.forEach(r => { r.dx = r.p1[0] - r.p0[0]; r.dz = r.p1[1] - r.p0[1]; r.len = hyp(r.dx, r.dz); r.tx = r.dx / r.len; r.tz = r.dz / r.len; r.t0 = 0; r.t1 = 0; r.exp0 = false; r.exp1 = false; });
      for (let k = 0; k < m; k++) {
        const a = runs[k], b2 = runs[(k + 1) % m];
        const cross = a.tx * b2.tz - a.tz * b2.tx, dot = a.tx * b2.tx + a.tz * b2.tz, psi = Math.atan2(cross, dot);
        // positive-area loop: turning left (cross > 0) is a convex corner
        if (psi > .9) { a.exp1 = true; b2.t0 = Math.min(b2.len * .45, D / Math.sin(Math.min(psi, Math.PI * .8)) * (psi < 1.4 ? .6 : 1)); }
        else if (psi > .2) b2.t0 = Math.min(b2.len * .3, .6);
      }
      for (const r of runs) {
        const L = r.len - r.t0 - r.t1; if (L < 5) continue;
        const ax = r.p0[0] + r.tx * r.t0, az = r.p0[1] + r.tz * r.t0, cx = ax + r.tx * L / 2, cz = az + r.tz * L / 2;
        // outward normal (away from the block) for a positive-area loop: (dz, -dx)
        const nx = r.tz, nz = -r.tx, th = Math.atan2(nx, nz);
        // keep only the part of the row whose whole depth stays clear of the streets (junction corners)
        let best = null, run = null;
        for (let u = -L / 2; u <= L / 2 + 1e-6; u += 1) {
          let ok = true;
          for (const dd of [0, 3.5, 7, 10.5, 14]) if (edgeDist(cx - r.tx * u - nx * dd, cz - r.tz * u - nz * dd) < 3.4) { ok = false; break; }
          if (ok) { if (!run) run = [u, u]; else run[1] = u; if (!best || run[1] - run[0] > best[1] - best[0]) best = run.slice(); }
          else run = null;
        }
        if (!best || best[1] - best[0] < 5) continue;
        const Lc = best[1] - best[0], uc = (best[0] + best[1]) / 2;
        const cx2 = cx - r.tx * uc, cz2 = cz - r.tz * uc;
        const trimmed = Lc < L - .5;
        const st = streetAt(cx2 + nx * (sidewalk + 3), cz2 + nz * (sidewalk + 3));
        // the context's u axis runs along U = (cos th, -sin th) = -t: so u = -L/2 is at the run's end
        rows.push({ th, nx, nz, ux: Math.cos(th), uz: -Math.sin(th), x: cx2, z: cz2, L: Lc, ry: th - Math.PI,
          expFirst: r.exp1 && !trimmed, expLast: false, xRow: true, avenue: !!(st && st.avenue), central: b.ring <= 1, ring: b.ring, bi: 0, bj: 0 });
      }
    }
    return rows;
  }
  function area(P) { let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } return A / 2; }
  function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function distPoly(P, x, z) { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1); d = Math.min(d, hyp(x - a[0] - dx * t, z - a[1] - dz * t)); } return d; }
  function inset(poly, d) {
    const n = poly.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = poly[(i - 1 + n) % n], c = poly[i], q = poly[(i + 1) % n];
      const n1 = nrm([c[0] - p[0], c[1] - p[1]]), n2 = nrm([q[0] - c[0], q[1] - c[1]]);
      const a = [-n1[1], n1[0]], b = [-n2[1], n2[0]], m = nrm([a[0] + b[0], a[1] + b[1]]), cs = m[0] * a[0] + m[1] * a[1];
      out.push([c[0] + m[0] * d / Math.max(.35, cs), c[1] + m[1] * d / Math.max(.35, cs)]);
    }
    return out;
  }
  function nrm(v) { const l = hyp(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
  // polylines of the main streets (for Sofia's yellow paving and trolleybus wires)
  function boulevards(W) {
    return W.R.filter(r => r.kind === 'town' && r.boulevard && hyp(W.N[r.a].x, W.N[r.a].z) < 240 && hyp(W.N[r.b].x, W.N[r.b].z) < 240).map(r => ({ pts: r.pts, half: r.half }));
  }
})();

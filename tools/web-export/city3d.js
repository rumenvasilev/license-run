// Licence Run — Apache License 2.0
// 3D street facades for the Unity version: real window recesses, sills, lintels, arches,
// cornices, shopfronts with awnings, stoops with steps and iron railings, iron fences and
// balconies — modelled on the New York reference photos in source-images/facades.
//
// Every repeated part is a prototype mesh placed by InstancedMesh. export.js turns those into
// protogeo.json + instances.json, and Unity rebuilds them (WorldView.BuildInstances), so the
// download stays small. Prototypes whose geometry carries userData.wuv get world-space UVs in
// Unity (wuv = metres per texture tile), so stone and brick tile at true scale however a part
// is stretched.
//
// Building records come from buildCity (window.__cityB): {cx, cz, w, ry, fi, D, y0, shop, h}.
// The street face of every building is its local -z face. Facade coordinates used here:
//   u = along the facade, y = up, d = outward from the wall plane towards the street.
// Prototype (module) space: x = u, y = up, z = outward; instances use yaw = ry + PI.
(function () {
  const T = THREE;

  // ---------------------------------------------------------------- textures and materials
  function stoneTexture() {
    // procedural dressed-stone texture, 2 m per tile: fine grain + faint ashlar joints
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n1 = new Float32Array(64 * 64); for (let i = 0; i < n1.length; i++) n1[i] = rnd();
    const smooth = (x, y) => { // tileable value noise, 64-cell lattice
      const xi = Math.floor(x) & 63, yi = Math.floor(y) & 63, xf = x - Math.floor(x), yf = y - Math.floor(y);
      const a = n1[yi * 64 + xi], b = n1[yi * 64 + ((xi + 1) & 63)], c2 = n1[((yi + 1) & 63) * 64 + xi], e = n1[((yi + 1) & 63) * 64 + ((xi + 1) & 63)];
      const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
      return a + (b - a) * sx + (c2 - a) * sy + (a - b - c2 + e) * sx * sy;
    };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S * 64, v = y / S * 64;
      let n = smooth(u, v) * .45 + smooth(u * 2, v * 2) * .3 + smooth(u * 4, v * 4) * .25;
      n = .82 + (n - .5) * .22 + (rnd() - .5) * .06;
      // courses every 0.5 m (64 px), staggered joints every 1 m
      const row = Math.floor(y / 128), jy = y % 128, jx = (x + (row % 2) * 128) % 256;
      if (jy < 2 || jx < 2) n *= .78;
      const k = i => d[(y * S + x) * 4 + i];
      d[(y * S + x) * 4] = d[(y * S + x) * 4 + 1] = d[(y * S + x) * 4 + 2] = Math.max(0, Math.min(255, n * 255)); d[(y * S + x) * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding;
    return t;
  }

  function materials(brickTex) {
    const stone = stoneTexture();
    const M = (name, o) => { const m = new T.MeshStandardMaterial(Object.assign({ roughness: .85, metalness: 0 }, o)); m.name = name; return m; };
    return {
      brickRed:   M('LR_wBrickRed', { map: brickTex, color: 0xffffff, roughness: .9 }),
      brickTan:   M('LR_wBrickTan', { map: brickTex, color: 0xd8b49a, roughness: .9 }),
      brickPaint: M('LR_wBrickPaint', { map: brickTex, color: 0xf0a089, roughness: .8 }),
      brown:      M('LR_wBrownstone', { map: stone, color: 0x6a4636, roughness: .9 }),
      cream:      M('LR_wCream', { map: stone, color: 0xe9e1cf, roughness: .75 }),
      grey:       M('LR_wGrey', { map: stone, color: 0xb8b4ac, roughness: .8 }),
      stone:      M('LR_wStone', { map: stone, color: 0xd9d2c4, roughness: .8 }),
      white:      M('LR_paintWhite', { color: 0xe8e6e0, roughness: .55 }),
      darkGreen:  M('LR_paintGreen', { color: 0x1f3a2e, roughness: .5 }),
      black:      M('LR_iron', { color: 0x15171a, roughness: .45, metalness: .5, side: T.DoubleSide }),
      doorWood:   M('LR_doorWood', { color: 0x4a2c1c, roughness: .55 }),
      doorBlue:   M('LR_doorBlue', { color: 0x4d5f72, roughness: .5 }),
      glass:      M('LR_glass', { color: 0x1d2730, roughness: .06, metalness: .3 }),
      glassLit:   M('LR_litGlass', { color: 0x1d2730, roughness: .06, metalness: .3, emissive: 0xffc27a, emissiveIntensity: window.LR_NIGHT_PREVIEW === false ? 0 : 1 }),
      shopGlass:  M('LR_litShop', { color: 0x26313a, roughness: .05, metalness: .2, emissive: 0xfff0d6, emissiveIntensity: window.LR_NIGHT_PREVIEW === false ? 0 : 1 }),
      awnRed:     M('LR_awningRed', { color: 0x9e2b25, roughness: .9 , side: T.DoubleSide }),
      awnGreen:   M('LR_awningGreen', { color: 0x2f5d3a, roughness: .9 , side: T.DoubleSide }),
      awnBlue:    M('LR_awningBlue', { color: 0x284a7a, roughness: .9 , side: T.DoubleSide }),
      signA:      M('LR_signRed', { color: 0xb0241e, roughness: .6 }),
      signB:      M('LR_signBlue', { color: 0x1c3f8f, roughness: .6 }),
      signC:      M('LR_signCream', { color: 0xe6d9b8, roughness: .6 }),
      roof:       M('LR_roofTar', { color: 0x2b2d31, roughness: .95 }),
    };
  }
  // world-UV tile size per material (metres per texture repeat); 0 = keep prototype UVs
  const WUV = { LR_wBrickRed: 1.6, LR_wBrickTan: 1.6, LR_wBrickPaint: 1.6, LR_wBrownstone: 2, LR_wCream: 2, LR_wGrey: 2, LR_wStone: 2 };

  // ---------------------------------------------------------------- geometry builder
  class GB {
    constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
    v(x, y, z, nx, ny, nz) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(x + z, y); return this.p.length / 3 - 1; }
    // quad a-b-c-d counter-clockwise when seen from the side the normal points to
    quad(a, b, c, d, nrm) {
      const k = this.v(...a, ...nrm); this.v(...b, ...nrm); this.v(...c, ...nrm); this.v(...d, ...nrm);
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    // axis-aligned box; skip = set of faces to leave out ('nz' = back, 'ny' = bottom, ...)
    box(x0, x1, y0, y1, z0, z1, skip) {
      const s = skip || '';
      if (!s.includes('pz')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      if (!s.includes('nz')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
      if (!s.includes('px')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
      if (!s.includes('nx')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
      if (!s.includes('py')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
      if (!s.includes('ny')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    }
    // box with arbitrary orientation in the x-y plane (rotated by angle a around z) — for arch voussoirs
    boxRotZ(cx, cy, w, h, z0, z1, a) {
      const c = Math.cos(a), s = Math.sin(a), P = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
      const A = P(-w / 2, -h / 2), B = P(w / 2, -h / 2), C = P(w / 2, h / 2), D = P(-w / 2, h / 2);
      this.quad([...A, z1], [...B, z1], [...C, z1], [...D, z1], [0, 0, 1]);
      const side = (p, q) => { const ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey); this.quad([...p, z0], [...q, z0], [...q, z1], [...p, z1], [ey / L, -ex / L, 0]); };
      side(A, B); side(B, C); side(C, D); side(D, A);
    }
    // sloped box: a beam from point a to point b (x fixed) in the y-z plane, cross-section w (x) by t (perp.)
    beamYZ(x, a, b, w, t) {
      const dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz), py = -dz / L * t / 2, pz = dy / L * t / 2;
      const q = (yy, zz) => [yy, zz];
      const c = [q(a[0] + py, a[1] + pz), q(b[0] + py, b[1] + pz), q(b[0] - py, b[1] - pz), q(a[0] - py, a[1] - pz)];
      const x0 = x - w / 2, x1 = x + w / 2;
      const N = [[py / (t / 2), pz / (t / 2)], [-py / (t / 2), -pz / (t / 2)]];
      // top/bottom (perpendicular to slope), and the two x sides
      this.quad([x0, c[0][0], c[0][1]], [x1, c[0][0], c[0][1]], [x1, c[1][0], c[1][1]], [x0, c[1][0], c[1][1]], [0, N[0][0], N[0][1]]);
      this.quad([x0, c[2][0], c[2][1]], [x1, c[2][0], c[2][1]], [x1, c[3][0], c[3][1]], [x0, c[3][0], c[3][1]], [0, N[1][0], N[1][1]]);
      this.quad([x1, c[0][0], c[0][1]], [x1, c[3][0], c[3][1]], [x1, c[2][0], c[2][1]], [x1, c[1][0], c[1][1]], [1, 0, 0]);
      this.quad([x0, c[1][0], c[1][1]], [x0, c[2][0], c[2][1]], [x0, c[3][0], c[3][1]], [x0, c[0][0], c[0][1]], [-1, 0, 0]);
    }
    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
      g.setIndex(this.i);
      return g;
    }
  }

  // ---------------------------------------------------------------- facade styles
  // ref bay width/floor height; window opening (x from bay centre, y from floor); arch rise; materials
  const STYLES = {
    // 0: 229 W 14th St, Chelsea — red brick, stone lintels and sills, stone arched entrance with steps
    chelsea:  { wall: 'brickRed', trim: 'stone', frame: 'white', bayW: 3.2, floorH: 3.3, win: [-.62, .62, .95, 2.75], arch: 0, lintel: .32, sill: 1, ground: 'entrance', cornice: 'bracket', course: 0 },
    // 1: 4-8 W 28th St — tan brick tenement, stone hoods, shopfronts at street level, arched top floor
    tenement: { wall: 'brickTan', trim: 'stone', frame: 'white', bayW: 2.9, floorH: 3.2, win: [-.55, .55, .9, 2.6], arch: 0, lintel: .38, hood: 1, sill: 1, ground: 'shops', cornice: 'bracket', course: 0, topArch: .55 },
    // 2: 13-15 W 9th St — painted brick townhouse, arched ground floor, iron balcony, iron fence and gate
    townhouse:{ wall: 'brickPaint', trim: 'stone', frame: 'darkGreen', bayW: 3.4, floorH: 3.6, win: [-.7, .7, .7, 3.05], arch: 0, lintel: .25, sill: 1, ground: 'fence', cornice: 'simple', course: 0, balcony: 1, groundArch: .7 },
    // 3: 502-504 Broadway, SoHo — cast-iron front: columns, arched windows, string courses, arcade
    castIron: { wall: 'grey', trim: 'cream', frame: 'white', bayW: 2.6, floorH: 3.6, win: [-.78, .78, .75, 3.05], arch: .78, lintel: 0, sill: 1, ground: 'arcade', cornice: 'bracket', course: 1, columns: 1 },
    // 4: 28 Greene St — cream cast iron, wide windows, segmental arches, columns, pediment
    greene:   { wall: 'cream', trim: 'cream', frame: 'white', bayW: 3.0, floorH: 3.8, win: [-1.02, 1.02, .8, 3.2], arch: .38, lintel: 0, sill: 1, ground: 'shops', cornice: 'pediment', course: 1, columns: 1 },
    // 5: Fort Greene, Brooklyn — brownstone, high stoop with iron railings, areaway fence, heavy hoods
    brownstone:{ wall: 'brown', trim: 'brown', frame: 'white', bayW: 3.3, floorH: 3.3, win: [-.55, .55, .8, 2.85], arch: 0, lintel: .3, hood: 1, sill: 1, ground: 'stoop', cornice: 'bracket', course: 0 },
  };
  const STYLE_OF = ['chelsea', 'tenement', 'townhouse', 'castIron', 'greene', 'brownstone'];
  const R_DEPTH = .24; // window recess depth

  // ---------------------------------------------------------------- city builder
  window.LR_buildCity3D = function (B, brickTex, opt) {
    opt = opt || {};
    const MAT = materials(brickTex);
    const protos = {}; // name -> {geo, mat, list:[{p,yaw,s}]}
    const proto = (name, mat, build) => {
      if (!protos[name]) { const gb = new GB(); build(gb); const geo = gb.geometry(); const m = MAT[mat]; if (WUV[m.name]) geo.userData.wuv = WUV[m.name]; protos[name] = { geo, mat: m, list: [] }; }
      return protos[name];
    };
    let seed = opt.seed || 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // unit cube centred on the origin (stretch with scale)
    const cube = mat => proto('cube_' + mat, mat, gb => gb.box(-.5, .5, -.5, .5, -.5, .5));

    // ---- placement helpers in facade space
    let b = null, yawF = 0, cs = 1, sn = 0;
    const setB = bb => { b = bb; yawF = b.ry + Math.PI; cs = Math.cos(b.ry); sn = Math.sin(b.ry); };
    const W = (u, y, d) => { const lx = -u, lz = -b.D / 2 - d; return [b.cx + lx * cs + lz * sn, y, b.cz - lx * sn + lz * cs]; };
    const put = (pr, u, y, d, sx, sy, sz) => pr.list.push({ p: W(u, y, d), yaw: yawF, s: [sx, sy, sz] });
    // box in facade space: u0..u1, y0..y1, d0..d1
    const fbox = (mat, u0, u1, y0, y1, d0, d1) => put(cube(mat), (u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2, Math.abs(u1 - u0), Math.abs(y1 - y0), Math.abs(d1 - d0));

    // ---- window bay: wall panel with a (possibly arched) opening, reveals to R_DEPTH
    function bayProto(st, key, win, arch, wallMat) {
      const S = STYLES[st];
      return proto('bay_' + st + '_' + key, wallMat || S.wall, gb => {
        const hw = S.bayW / 2, H = S.floorH, [x0, x1, y0, y1] = win, r = R_DEPTH;
        const ys = arch ? y1 - arch : y1;
        // piers and spandrels in the wall plane (z = 0)
        gb.quad([-hw, 0, 0], [x0, 0, 0], [x0, H, 0], [-hw, H, 0], [0, 0, 1]);
        gb.quad([x1, 0, 0], [hw, 0, 0], [hw, H, 0], [x1, H, 0], [0, 0, 1]);
        if (y0 > 0) gb.quad([x0, 0, 0], [x1, 0, 0], [x1, y0, 0], [x0, y0, 0], [0, 0, 1]);
        gb.quad([x0, y1, 0], [x1, y1, 0], [x1, H, 0], [x0, H, 0], [0, 0, 1]);
        // reveals
        gb.quad([x0, y0, 0], [x0, y0, -r], [x0, ys, -r], [x0, ys, 0], [1, 0, 0]);
        gb.quad([x1, y0, -r], [x1, y0, 0], [x1, ys, 0], [x1, ys, -r], [-1, 0, 0]);
        if (y0 > 0) gb.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -r], [x0, y0, -r], [0, 1, 0]);
        if (!arch) gb.quad([x0, y1, -r], [x1, y1, -r], [x1, y1, 0], [x0, y1, 0], [0, -1, 0]);
        else {
          const cx = (x0 + x1) / 2, rx = (x1 - x0) / 2, N = 7;
          const P = k => { const t = Math.PI - Math.PI * k / N; return [cx + rx * Math.cos(t), ys + arch * Math.sin(t)]; };
          for (let k = 0; k < N; k++) {
            const a = P(k), c = P(k + 1);
            // spandrel strip between the arc and the top of the opening
            gb.quad([a[0], a[1], 0], [c[0], c[1], 0], [c[0], y1, 0], [a[0], y1, 0], [0, 0, 1]);
            // arc reveal, normal towards the arch centre
            const mx = (a[0] + c[0]) / 2 - cx, my = (a[1] + c[1]) / 2 - ys, L = Math.hypot(mx / rx, my / arch) || 1;
            const nx = -mx / rx / L, ny = -my / arch / L, nl = Math.hypot(nx, ny);
            gb.quad([c[0], c[1], 0], [a[0], a[1], 0], [a[0], a[1], -r], [c[0], c[1], -r], [nx / nl, ny / nl, 0]);
          }
        }
      });
    }
    // glass pane (unit quad, scaled to the opening)
    const glassP = lit => proto(lit ? 'glassLit' : 'glass', lit ? 'glassLit' : 'glass', gb => gb.quad([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0], [0, 0, 1]));
    // sash frame: perimeter, meeting rail, centre mullion (and an arched head bar) — sits just in front of the glass
    function frameProto(st, key, win, arch) {
      const S = STYLES[st];
      return proto('frame_' + st + '_' + key, S.frame, gb => {
        const [x0, x1, y0, y1] = win, z0 = -R_DEPTH + .02, z1 = -R_DEPTH + .1, t = .07, ys = arch ? y1 - arch : y1;
        // faces touching the reveals or the glass are left out
        gb.box(x0, x0 + t, y0, ys, z0, z1, 'nznxpyny'); gb.box(x1 - t, x1, y0, ys, z0, z1, 'nzpxpyny');
        gb.box(x0 + t, x1 - t, y0, y0 + t, z0, z1, 'nznxpxny');
        gb.box(x0 + t, x1 - t, ys - t, ys, z0, z1, 'nznxpxpy');
        const mid = y0 + (ys - y0) * .52; gb.box(x0 + t, x1 - t, mid - .03, mid + .03, z0, z1 + .01, 'nznxpx');
        const cx = (x0 + x1) / 2; gb.box(cx - .025, cx + .025, y0 + t, ys - t, z0, z1, 'nzpyny');
        if (arch) { // radial glazing bars in the fanlight (flat)
          const rx = (x1 - x0) / 2 - t;
          for (const a of [Math.PI * .25, Math.PI * .5, Math.PI * .75]) {
            const ex = rx * Math.cos(a), ey = (arch - t) * Math.sin(a), L = Math.hypot(ex, ey), px = -ey / L * .02, py = ex / L * .02;
            gb.quad([cx + px, ys + py, z1], [cx - px, ys - py, z1], [cx + ex - px, ys + ey - py, z1], [cx + ex + px, ys + ey + py, z1], [0, 0, 1]);
          }
        }
      });
    }
    // stone dressing: sill, lintel or hood, keystone/voussoirs on arches
    function dressProto(st, key, win, arch, o) {
      const S = STYLES[st]; o = o || {};
      return proto('dress_' + st + '_' + key, S.trim, gb => {
        const [x0, x1, y0, y1] = win;
        if (S.sill && y0 > .1) gb.box(x0 - .1, x1 + .1, y0 - .1, y0 + .02, -.02, .1, 'nz');
        if (!arch && S.lintel) {
          if (S.hood || o.hood) { // projecting hood with a cap
            gb.box(x0 - .16, x1 + .16, y1, y1 + S.lintel, -.02, .1, 'nz');
            gb.box(x0 - .24, x1 + .24, y1 + S.lintel, y1 + S.lintel + .1, -.02, .2, 'nz');
          } else gb.box(x0 - .12, x1 + .12, y1, y1 + S.lintel, -.02, .05, 'nz');
        }
        if (arch) { // voussoirs following the arch, keystone at the top
          const ys = y1 - arch, cx = (x0 + x1) / 2, rx = (x1 - x0) / 2, N = 7, bw2 = .2, z1 = .05;
          const ring = (t, o) => [cx + (rx + o) * Math.cos(t), ys + (arch + o) * Math.sin(t)];
          for (let k = 0; k < N; k++) {
            const ta = Math.PI - Math.PI * k / N, tb = Math.PI - Math.PI * (k + 1) / N;
            const ai = ring(ta, 0), bi = ring(tb, 0), ao = ring(ta, bw2), bo = ring(tb, bw2);
            gb.quad([...ai, z1], [...bi, z1], [...bo, z1], [...ao, z1], [0, 0, 1]);           // face
            const mx = (ao[0] + bo[0]) / 2 - cx, my = (ao[1] + bo[1]) / 2 - ys, l = Math.hypot(mx, my) || 1;
            gb.quad([...ao, z1], [...bo, z1], [...bo, -.02], [...ao, -.02], [mx / l, my / l, 0]); // outer edge
          }
          gb.box(cx - .15, cx + .15, ys + arch - .04, ys + arch + .26, -.02, .1, 'nz');         // keystone
        }
      });
    }
    // panelled door leaf with a transom bar (door sits at the back of its opening)
    function doorProto(mat, w, h) {
      return proto('door_' + mat + '_' + w + '_' + h, mat, gb => {
        const z0 = -R_DEPTH, z1 = -R_DEPTH + .06;
        gb.box(-w / 2, w / 2, 0, h, z0, z1, 'nz');
        // raised panels (two columns x two rows), leaving a centre stile
        const pw = w / 2 - .14, ph = h * .36;
        for (const sx of [-1, 1]) for (const yy of [.18, .18 + ph + .14]) {
          const cx = sx * (w / 4);
          gb.box(cx - pw / 2, cx + pw / 2, yy, yy + ph, z1, z1 + .03, 'nz');
        }
        gb.box(-.02, .02, 0, h, z1, z1 + .02, 'nz');
      });
    }
    // iron railing panel, 2 m long, height h (bars 12 cm apart, spear finials); x from -1..1
    function fenceProto(h) {
      return proto('fence_' + h, 'black', gb => {
        const t = .022;
        gb.box(-1, 1, .08, .12, -t, t, 'nxpx'); gb.box(-1, 1, h - .12, h - .08, -t, t, 'nxpx');
        // bars: two crossed flat strips with a spear tip (material is double-sided)
        for (let x = -.94; x < 1; x += .125) {
          const a = .012, y0 = .08, y1 = h + .03, tip = h + .11;
          gb.quad([x - a, y0, 0], [x + a, y0, 0], [x + a, y1, 0], [x - a, y1, 0], [0, 0, 1]);
          gb.quad([x, y0, -a], [x, y0, a], [x, y1, a], [x, y1, -a], [1, 0, 0]);
          const k = gb.v(x - a * 2, y1, 0, 0, 0, 1); gb.v(x + a * 2, y1, 0, 0, 0, 1); gb.v(x, tip, 0, 0, 0, 1); gb.i.push(k, k + 1, k + 2);
          const k2 = gb.v(x, y1, -a * 2, 1, 0, 0); gb.v(x, y1, a * 2, 1, 0, 0); gb.v(x, tip, 0, 1, 0, 0); gb.i.push(k2, k2 + 1, k2 + 2);
        }
        gb.box(-1, -.95, 0, h + .14, -.04, .04, ''); // post
      });
    }
    // sloped stoop railing (one side), built for the standard stoop: landing at y=L, n steps
    const STOOP = { n: 9, rise: 0, tread: .28, landing: 1.0, width: 2.1 };
    function stoopRailProto(H) {
      return proto('stoopRail_' + H.toFixed(2), 'black', gb => {
        const n = STOOP.n, run = n * STOOP.tread, d0 = STOOP.landing, d1 = d0 + run, rh = .95;
        // handrail from the landing edge down to the bottom newel; slope follows the step nosings
        gb.beamYZ(0, [H + rh, 0.05], [H + rh, d0], .05, .05);
        gb.beamYZ(0, [H + rh, d0], [rh, d1], .05, .05);
        gb.beamYZ(0, [H + .1, d0], [.12, d1], .04, .04);
        // balusters
        for (let k = 0; k <= 2 * n; k++) {
          const dd = d0 + run * k / (2 * n), yb = H - (H * k / (2 * n)) + .1, yt = H + rh - (H * k / (2 * n));
          gb.box(-.012, .012, yb, yt, dd - .012, dd + .012, 'pyny');
        }
        for (let dd = .25; dd < d0; dd += .25) gb.box(-.012, .012, H, H + rh, dd - .012, dd + .012, 'pyny');
        // newel post with a cap at the bottom
        gb.box(-.06, .06, 0, rh + .25, d1 - .06, d1 + .06, 'ny'); gb.box(-.09, .09, rh + .25, rh + .32, d1 - .09, d1 + .09, 'ny');
      });
    }
    // canvas awning, 1 m wide unit (scale x): sloping from the wall at y=0 down/out to d=1.4
    const awningP = mat => proto('awning_' + mat, mat, gb => {
      gb.beamYZ(0, [0, 0.02], [-.75, 1.4], 1, .03);
      gb.quad([-.5, -.75, 1.4], [.5, -.75, 1.4], [.5, -1.0, 1.42], [-.5, -1.0, 1.42], [0, 0, 1]); // valance
    });
    // cornice profile per metre (scale x): frieze, bed mould, corona, cymatium
    const corniceP = mat => proto('cornice_' + mat, mat, gb => {
      gb.box(-.5, .5, -.9, -.45, 0, .08, 'nz');
      gb.box(-.5, .5, -.45, -.3, 0, .22, 'nz');
      gb.box(-.5, .5, -.3, -.05, 0, .62, 'nz');
      gb.box(-.5, .5, -.05, .08, 0, .72, 'nz');
    });
    const bracketP = mat => proto('bracket_' + mat, mat, gb => {
      gb.box(-.09, .09, -.85, -.3, .08, .3, 'nz'); gb.box(-.09, .09, -.6, -.3, .3, .58, 'nz');
    });

    // ---------------------------------------------------------- per building
    const counts = { windows: 0, stoops: 0, fences: 0, shops: 0 };
    for (const bb of B) {
      setB(bb);
      const st = STYLE_OF[bb.fi] || 'tenement', S = STYLES[st];
      const w = bb.w, top = bb.y0 + bb.shop + bb.h;
      const wallM = S.wall;
      // body (set back behind the window recesses) and roof
      put(cube(wallM), 0, (bb.y0 + top) / 2, -(bb.D / 2 + .15), w, top - bb.y0, bb.D - .3);
      put(cube('roof'), 0, top + .03, -(bb.D / 2 + .15), w - .02, .06, bb.D - .3);

      let y = bb.y0, groundDone = false;
      const nb = Math.max(1, Math.round(w / S.bayW)), bw = w / nb, sxB = bw / S.bayW;
      const bayU = k => -w / 2 + bw * (k + .5);
      const doorBay = nb >= 3 ? (st === 'chelsea' ? Math.floor(nb / 2) : (rnd() < .5 ? 0 : nb - 1)) : 0;
      // ---- street level
      if (bb.shop) { shopfront(y, bb.shop, w); y += bb.shop; groundDone = true; }
      // ---- upper floors
      let avail = top - y - .9; // keep room for the cornice
      if (!groundDone && S.ground === 'stoop') { // raised basement under the parlour floor
        const H = 1.7; basement(y, H, nb, bw, sxB, bayU(doorBay)); y += H; avail -= H;
      }
      const nf = Math.max(1, Math.round(avail / S.floorH)), fh = (top - y - .9) / nf, syF = fh / S.floorH;
      for (let f = 0; f < nf; f++) {
        const fy = y + f * fh, last = f === nf - 1;
        const isGround = f === 0 && !groundDone;
        if (isGround && (S.ground === 'shops' || S.ground === 'arcade')) { // tenement / cast iron without a separate shop record
          if (S.ground === 'arcade') arcade(fy, fh, nb, bw); else shopfront(fy, fh, w);
          continue;
        }
        for (let k = 0; k < nb; k++) {
          const u = bayU(k);
          let key = 'w', win = S.win, arch = S.arch;
          if (last && S.topArch) { key = 'ta'; arch = S.topArch; }
          if (isGround && S.groundArch) { key = 'ga'; arch = S.groundArch; win = [S.win[0], S.win[1], .55, S.win[3]]; }
          const isDoor = (isGround && (S.ground === 'entrance' || S.ground === 'fence') && k === doorBay) || (S.ground === 'stoop' && f === 0 && !groundDone && k === doorBay);
          if (isDoor) { doorway(st, u, fy, fh, sxB, syF, S); continue; }
          put(bayProto(st, key, win, arch), u, fy, 0, sxB, syF, 1);
          const lit = rnd() < .33;
          const [x0, x1, y0, y1] = win;
          put(glassP(lit), u + (x0 + x1) / 2 * sxB, fy + y0 * syF, -R_DEPTH + .01, (x1 - x0) * sxB, (y1 - y0) * syF, 1);
          put(frameProto(st, key, win, arch), u, fy, 0, sxB, syF, 1);
          put(dressProto(st, key, win, arch), u, fy, 0, sxB, syF, 1);
          counts.windows++;
        }
        if (S.course && f > 0) fbox(S.trim, -w / 2, w / 2, fy - .1, fy + .12, -.02, .14);
        if (S.balcony && f === 1) balcony(fy, w);
      }
      // cast-iron columns between bays, full height of the upper floors
      if (S.columns) for (let k = 0; k <= nb; k++) {
        const u = -w / 2 + bw * k, hw = k === 0 || k === nb ? .22 : .16;
        fbox(S.trim, u - hw, u + hw, y, top - .9, -.02, .16);
        for (let f = 0; f < nf; f++) fbox(S.trim, u - hw - .06, u + hw + .06, y + f * fh + fh - .32, y + f * fh + fh - .12, -.02, .22); // capitals
      }
      // cornice and brackets
      const cm = S.trim === 'brown' ? 'brown' : S.trim === 'cream' ? 'cream' : st === 'townhouse' ? 'white' : 'stone';
      put(corniceP(cm), 0, top, 0, w + .1, 1, 1);
      fbox(wallM, -w / 2, w / 2, top - .9, top + .08, -.02, 0); // frieze backing (covers the band above the top floor)
      if (S.cornice !== 'simple') for (let u = -w / 2 + .45; u < w / 2 - .2; u += (S.cornice === 'pediment' ? 1.2 : .95)) put(bracketP(cm), u, top, 0, 1, 1, 1);
      if (S.cornice === 'pediment') { fbox(cm, -2.2, 2.2, top + .08, top + .9, -.02, .3); fbox(cm, -2.5, 2.5, top + .9, top + 1.05, -.02, .5); }

      // ---- street-level details for houses without shops
      if (!groundDone && S.ground === 'fence') fenceLine(bb.y0, w, 1.5, nb, bw, 1.1, null);
    }

    // ---------------------------------------------------------- pieces
    function doorway(st, u, fy, fh, sxB, syF, S) {
      // all door dimensions in the style's reference units; the whole bay is scaled by (sxB, syF)
      const dw = st === 'chelsea' ? 1.5 : 1.3, dh = Math.min(S.floorH - .5, st === 'chelsea' ? 3.0 : 2.8);
      const arch = st === 'chelsea' || st === 'townhouse' ? dw / 2 : 0;
      const stoopy = st === 'brownstone', nSteps = stoopy ? 0 : st === 'chelsea' ? 3 : 2, riseR = .17;
      const sill = stoopy ? 0 : nSteps * riseR / syF;
      const win = [-dw / 2, dw / 2, sill, dh];
      const wallMat = st === 'chelsea' ? 'stone' : null; // chelsea: a stone entrance bay
      put(bayProto(st, 'door' + nSteps, win, arch, wallMat), u, fy, 0, sxB, syF, 1);
      const leafTop = arch ? dh - arch - .05 : dh - .55;
      const leafH = +(leafTop - sill).toFixed(2);
      put(doorProto(st === 'townhouse' ? 'doorBlue' : 'doorWood', dw, leafH), u, fy + sill * syF, .001, sxB, syF, 1);
      // transom / fanlight glass above the leaf (the arch spandrels hide its corners)
      put(glassP(rnd() < .5), u, fy + leafTop * syF, -R_DEPTH + .01, dw * sxB, (dh - leafTop) * syF, 1);
      fbox(S.trim === 'brown' ? 'white' : S.frame, u - dw / 2 * sxB, u + dw / 2 * sxB, fy + leafTop * syF, fy + leafTop * syF + .08, -R_DEPTH, -R_DEPTH + .1); // transom bar
      // surround: pilasters + entablature (chelsea), a hood (straight-headed doors), voussoirs (arches)
      if (st === 'chelsea') {
        for (const s2 of [-1, 1]) fbox('stone', u + s2 * (dw / 2 + .25) * sxB - .2, u + s2 * (dw / 2 + .25) * sxB + .2, fy, fy + (dh + .2) * syF, -.02, .22);
        fbox('stone', u - (dw / 2 + .6) * sxB, u + (dw / 2 + .6) * sxB, fy + (dh + .2) * syF, fy + (dh + .2) * syF + .35, -.02, .32);
        put(dressProto(st, 'door' + nSteps, win, arch), u, fy, 0, sxB, syF, 1);
      } else if (!arch) {
        fbox(S.trim, u - (dw / 2 + .25) * sxB, u + (dw / 2 + .25) * sxB, fy + dh * syF, fy + dh * syF + .35, -.02, .3);
        for (const s2 of [-1, 1]) fbox(S.trim, u + s2 * (dw / 2 + .12) * sxB - .12, u + s2 * (dw / 2 + .12) * sxB + .12, fy + sill * syF, fy + dh * syF, -.02, .1);
      } else put(dressProto(st, 'door' + nSteps, win, arch), u, fy, 0, sxB, syF, 1);
      // steps out onto the sidewalk
      if (stoopy) stoop(u, fy);
      else {
        const tw = (dw + (st === 'chelsea' ? 1.4 : .5)) * sxB;
        for (let k = 0; k < nSteps; k++) fbox('stone', u - tw / 2 - k * .12, u + tw / 2 + k * .12, b.y0, b.y0 + riseR * (nSteps - k), -R_DEPTH, .36 * (k + 1));
      }
    }
    function stoop(u, fy) {
      const H = fy - b.y0, n = STOOP.n, rise = H / (n + 1), tw = STOOP.width;
      // landing and steps (solid stone), each step a block from the ground up to its tread
      fbox('brown', u - tw / 2, u + tw / 2, b.y0, fy, 0, STOOP.landing);
      for (let k = 0; k < n; k++) {
        const d0 = STOOP.landing + k * STOOP.tread;
        fbox('brown', u - tw / 2, u + tw / 2, b.y0, b.y0 + H - rise * (k + 1), d0, d0 + STOOP.tread + .03);
      }
      // stone cheek walls under the railings
      // iron railings both sides
      const rp = stoopRailProto(H);
      for (const s of [-1, 1]) put(rp, u + s * (tw / 2 - .05), b.y0, 0, 1, 1, 1);
      counts.stoops++;
    }
    function basement(y, H, nb, bw, sxB, stoopU) {
      // rusticated base wall with small windows
      fbox('brown', -b.w / 2, b.w / 2, y, y + H, -.04, .06);
      for (let k = 0; k < nb; k++) {
        const u = -b.w / 2 + bw * (k + .5);
        put(glassP(rnd() < .25), u, y + .45, .065, 1.0 * sxB, .85, 1);
        fbox('white', u - .55 * sxB, u + .55 * sxB, y + .38, y + .45, .06, .1);
        fbox('white', u - .55 * sxB, u + .55 * sxB, y + 1.3, y + 1.37, .06, .1);
      }
      // areaway fence along the sidewalk, leaving a gap for the stoop
      fenceLine(y, b.w, 2.2, nb, bw, 1.05, stoopU);
    }
    // iron fence along the sidewalk at distance d from the wall; a gap for the stoop (gapU) or a gate
    function fenceLine(y, w, d, nb, bw, h, gapU) {
      const fp = fenceProto(h), segs = [];
      const u0 = -w / 2 + .1, u1 = w / 2 - .1;
      if (gapU !== null && gapU !== undefined) {
        const g0 = gapU - STOOP.width / 2 - .08, g1 = gapU + STOOP.width / 2 + .08;
        if (g0 - u0 > .4) segs.push([u0, g0]);
        if (u1 - g1 > .4) segs.push([g1, u1]);
      } else segs.push([u0, u1]);
      for (const [a, c] of segs) {
        const L = c - a, n = Math.max(1, Math.round(L / 2)), sl = L / n;
        for (let i = 0; i < n; i++) put(fp, a + sl * (i + .5), y, d, sl / 2, 1, 1);
        fenceReturn(fp, a, y, d); fenceReturn(fp, c, y, d);
        counts.fences++;
      }
    }
    // a fence run perpendicular to the wall (from the wall out to d) at facade position u
    function fenceReturn(fp, u, y, d) {
      const n = Math.max(1, Math.round(d / 2)), sl = d / n;
      for (let i = 0; i < n; i++) fp.list.push({ p: W(u, y, sl * (i + .5)), yaw: yawF + Math.PI / 2, s: [sl / 2, 1, 1] });
    }
    function balcony(fy, w) {
      const bwid = Math.min(w - 1.2, w * .62), d = .75;
      fbox('stone', -bwid / 2, bwid / 2, fy + .5, fy + .62, -.02, d);
      const fp = fenceProto(.95), n = Math.max(1, Math.round(bwid / 2)), sl = bwid / n;
      for (let i = 0; i < n; i++) put(fp, -bwid / 2 + sl * (i + .5), fy + .62, d - .03, sl / 2, 1, 1);
      for (const s of [-1, 1]) fenceReturn(fp, s * bwid / 2, fy + .62, d - .03);
      // brackets under the slab
      for (let u = -bwid / 2 + .3; u <= bwid / 2 - .2; u += 1.1) fbox('stone', u - .06, u + .06, fy + .2, fy + .5, 0, d - .15);
    }
    function shopfront(y, H, w) {
      counts.shops++;
      const units = Math.max(1, Math.round(w / 7)), uw = w / units;
      const signH = .8, top = y + H, bulk = .55, glassTop = top - signH - .55;
      fbox('darkGreen', -w / 2, w / 2, top - .3, top, -.02, .25);         // shop cornice
      for (let k = 0; k < units; k++) {
        const u0 = -w / 2 + uw * k, u1 = u0 + uw, cu = (u0 + u1) / 2;
        const sm = ['signA', 'signB', 'signC'][Math.floor(rnd() * 3)];
        fbox(sm, u0 + .3, u1 - .3, top - .3 - signH, top - .3, -.02, .14);   // sign band
        fbox('stone', u0, u0 + .3, y, top - .3, -.02, .18);               // pilasters
        fbox('stone', u1 - .3, u1, y, top - .3, -.02, .18);
        // door at one side of the unit, display window across the rest
        const dw = 1.2, side = rnd() < .5 ? -1 : 1, du = side < 0 ? u0 + .3 + dw / 2 + .1 : u1 - .3 - dw / 2 - .1;
        const g0 = side < 0 ? u0 + .3 + dw + .2 : u0 + .3, g1 = side < 0 ? u1 - .3 : u1 - .3 - dw - .2;
        fbox('darkGreen', g0, g1, y, y + bulk, -.02, .06);                   // bulkhead
        put(glassP(false), du, y, -.45, dw, glassTop - y, 1);               // recessed shop door (glazed)
        fbox('darkGreen', du - dw / 2 - .06, du - dw / 2, y, glassTop, -.45, 0);
        fbox('darkGreen', du + dw / 2, du + dw / 2 + .06, y, glassTop, -.45, 0);
        fbox('stone', du - dw / 2, du + dw / 2, y - .01, y + .02, -.45, 0);   // threshold
        put(proto('shopGlass', 'shopGlass', gb => gb.quad([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0], [0, 0, 1])), (g0 + g1) / 2, y + bulk, 0, g1 - g0, glassTop - y - bulk, 1);
        for (let m = g0; m <= g1 + .01; m += Math.max(1.2, (g1 - g0) / Math.max(1, Math.round((g1 - g0) / 1.6)))) fbox('darkGreen', m - .04, m + .04, y + bulk, glassTop, -.02, .06); // mullions
        fbox('darkGreen', u0 + .3, u1 - .3, glassTop, glassTop + .1, -.02, .08);       // transom bar
        put(glassP(false), cu, glassTop + .1, -.03, uw - .6, top - .3 - signH - glassTop - .1, 1); // transom lights
        if (rnd() < .6) put(awningP(['awnRed', 'awnGreen', 'awnBlue'][Math.floor(rnd() * 3)]), cu, glassTop + .05, 0, uw - .7, 1, 1);
        // wall face behind the sign band / transom (closes the gap to the body)
        fbox(b.fi === 4 ? 'cream' : 'stone', u0, u1, glassTop, top, -.3, -.02);
      }
    }
    function arcade(fy, fh, nb, bw) {
      // cast-iron ground floor: tall arched shop openings between columns
      const w = b.w, sxB = bw / STYLES.castIron.bayW;
      for (let k = 0; k < nb; k++) {
        const u = -w / 2 + bw * (k + .5);
        put(bayProto('castIron', 'arc', [-1.05, 1.05, .45, 3.25], .95), u, fy, 0, sxB, fh / STYLES.castIron.floorH, 1);
        put(proto('shopGlass', 'shopGlass', gb => gb.quad([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0], [0, 0, 1])), u, fy + .45 * fh / 3.6, -R_DEPTH + .01, 2.1 * sxB, (3.25 - .45) * fh / 3.6, 1);
        put(frameProto('castIron', 'arc', [-1.05, 1.05, .45, 3.25], .95), u, fy, 0, sxB, fh / STYLES.castIron.floorH, 1);
      }
      counts.shops++;
    }

    // ---------------------------------------------------------- InstancedMeshes
    const group = new T.Group(); group.name = 'city3d';
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pos = new T.Vector3(), sc = new T.Vector3();
    let instances = 0;
    for (const [name, pr] of Object.entries(protos)) {
      if (!pr.list.length) continue;
      const im = new T.InstancedMesh(pr.geo, pr.mat, pr.list.length);
      im.name = 'f_' + name;
      pr.list.forEach((it, i) => { pos.set(...it.p); e.set(0, it.yaw, 0, 'YXZ'); q.setFromEuler(e); sc.set(...it.s); m4.compose(pos, q, sc); im.setMatrixAt(i, m4); });
      im.instanceMatrix.needsUpdate = true;
      group.add(im); instances += pr.list.length;
    }
    group.userData.stats = Object.assign({ protos: Object.keys(protos).length, instances }, counts);
    return group;
  };
})();

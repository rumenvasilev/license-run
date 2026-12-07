// Licence Run — Apache License 2.0
// Building-parts library for the 3D towns (see city3d_cities.js for the four city plans).
//
// Every repeated part is a prototype mesh placed by InstancedMesh; export.js turns them into
// compact placement lists that Unity rebuilds (WorldView). Prototypes whose geometry carries
// userData.wuv get world-space UVs in Unity (wuv = metres per texture tile).
//
// A *face* is a vertical wall plane: base point P0 (x, z) on the wall at ground level and the
// yaw theta of its outward normal N = (sin θ, cos θ). Along the face, u runs along U = (cos θ, -sin θ);
// y is up; d is the distance outward from the wall. Prototype space: x = u, y = up, z = d, and
// instances use yaw = θ (+ an optional extra turn).
(function () {
  const T = THREE;
  const LR3D = window.LR3D = window.LR3D || {};

  // ============================================================== procedural textures
  function canvas(S) { const c = document.createElement('canvas'); c.width = c.height = S; return c; }
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function lattice(rnd, N) { const a = new Float32Array(N * N); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; }
  function vnoise(L, N, x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, m = k => ((k % N) + N) % N;
    const a = L[m(yi) * N + m(xi)], b = L[m(yi) * N + m(xi + 1)], c = L[m(yi + 1) * N + m(xi)], d = L[m(yi + 1) * N + m(xi + 1)];
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function fbm(L, N, x, y) { return vnoise(L, N, x, y) * .5 + vnoise(L, N, x * 2, y * 2) * .3 + vnoise(L, N, x * 4, y * 4) * .2; }
  function tex(c, srgb) { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb !== false) t.encoding = T.sRGBEncoding; return t; }
  // fill a canvas from f(x, y) -> [r, g, b] (0..1)
  function paint(S, f) {
    const c = canvas(S), g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = f(x, y), k = (y * S + x) * 4;
      d[k] = Math.max(0, Math.min(255, v[0] * 255)); d[k + 1] = Math.max(0, Math.min(255, v[1] * 255)); d[k + 2] = Math.max(0, Math.min(255, v[2] * 255)); d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  const TEX = {};
  const TEXGEN = {
    // dressed stone with ashlar joints; 2 m tile, 0.5 m courses
    stone() { const r = rng(7), L = lattice(r, 64); return tex(paint(512, (x, y) => {
      let n = .82 + (fbm(L, 64, x / 8, y / 8) - .5) * .22 + (r() - .5) * .05;
      const row = Math.floor(y / 128), jy = y % 128, jx = (x + (row % 2) * 128) % 256; if (jy < 2 || jx < 2) n *= .8;
      return [n, n, n]; })); },
    // render / stucco: soft mottling and faint weather staining that runs down; 3 m tile
    plaster() { const r = rng(11), L = lattice(r, 64), L2 = lattice(r, 64); return tex(paint(512, (x, y) => {
      const n = .86 + (fbm(L, 64, x / 10, y / 10) - .5) * .14 + (r() - .5) * .035;
      const streak = Math.max(0, fbm(L2, 64, x / 3, y / 60) - .55) * .5;
      const v = n - streak; return [v, v, v]; })); },
    // precast concrete panel surface; 3 m tile
    concrete() { const r = rng(13), L = lattice(r, 64); return tex(paint(512, (x, y) => {
      const n = .8 + (fbm(L, 64, x / 6, y / 6) - .5) * .16 + (r() - .5) * .08 + (r() < .002 ? -.25 : 0); return [n, n, n]; })); },
    // clay roof tiles, 2 m tile: rows of overlapping tiles
    tiles() { const r = rng(17), L = lattice(r, 32); return tex(paint(256, (x, y) => {
      const row = Math.floor(y / 16), yy = y % 16, xx = (x + (row % 2) * 8) % 16;
      let v = .78 + (fbm(L, 32, x / 8, y / 8) - .5) * .25; if (yy > 12) v *= .62; if (xx < 1) v *= .8;
      return [v, v * .97, v * .95]; })); },
    // zinc standing-seam roofing, 2 m tile
    zinc() { const r = rng(19), L = lattice(r, 32); return tex(paint(256, (x, y) => {
      let v = .8 + (fbm(L, 32, x / 10, y / 10) - .5) * .12; if (x % 64 < 3) v *= 1.12; if (x % 64 > 60) v *= .85; return [v, v, v]; })); },
    // --- sidewalk pavings (3 m tile = the sidewalk mesh's own UV scale)
    pave_ny() { const r = rng(23), L = lattice(r, 64); return tex(paint(512, (x, y) => {
      // poured concrete flags, 1.5 m with tooled joints, a little gum and staining
      let v = .74 + (fbm(L, 64, x / 6, y / 6) - .5) * .12 + (r() - .5) * .05;
      if (x % 256 < 3 || y % 256 < 3) v *= .62; if (r() < .0015) v *= .5; return [v, v * .99, v * .97]; })); },
    pave_berlin() { const r = rng(29), L = lattice(r, 64); const cells = []; const C = 24;
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) cells.push([(i + .2 + r() * .6) * 512 / C, (j + .2 + r() * .6) * 512 / C, .6 + r() * .3]);
      return tex(paint(512, (x, y) => {
        // Berlin "Mosaikpflaster": small square granite setts in irregular grey tones
        const ci = Math.floor(x / (512 / C)), cj = Math.floor(y / (512 / C));
        let best = 1e9, second = 1e9, shade = .7;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = (ci + di + C) % C, jj = (cj + dj + C) % C, p = cells[jj * C + ii];
          let dx = Math.abs(x - p[0]); dx = Math.min(dx, 512 - dx); let dy = Math.abs(y - p[1]); dy = Math.min(dy, 512 - dy);
          const dd = Math.max(dx, dy); if (dd < best) { second = best; best = dd; shade = p[2]; } else if (dd < second) second = dd;
        }
        let v = shade + (fbm(L, 64, x / 5, y / 5) - .5) * .1; if (second - best < 2.2) v = .35; return [v, v, v * 1.02];
      })); },
    pave_paris() { const r = rng(31), L = lattice(r, 64); return tex(paint(512, (x, y) => {
      // Paris sidewalks: dark asphalt with fine aggregate
      const v = .36 + (fbm(L, 64, x / 4, y / 4) - .5) * .08 + (r() - .5) * .12; return [v, v, v * 1.03]; })); },
    pave_sofia() { const r = rng(37), L = lattice(r, 64); const pat = []; for (let i = 0; i < 64; i++) pat.push(.72 + r() * .12);
      return tex(paint(512, (x, y) => {
        // 40 cm concrete tiles, some cracked or sunk, uneven tones
        const tx = Math.floor(x / 68.27), ty = Math.floor(y / 68.27); let v = pat[(ty * 8 + tx) % 64] + (fbm(L, 64, x / 6, y / 6) - .5) * .12 + (r() - .5) * .05;
        if (x % 68.27 < 2.5 || y % 68.27 < 2.5) v *= .6; return [v, v * .99, v * .96]; })); },
    // Sofia's yellow paving bricks (ceramic setts 10 x 20 cm, glazed); 2 m tile
    yellow_brick() { const r = rng(41), L = lattice(r, 64); const sh = []; for (let i = 0; i < 400; i++) sh.push(r());
      return tex(paint(512, (x, y) => {
        const row = Math.floor(y / 12.8), yy = y % 12.8, xx = (x + (row % 2) * 12.8) % 25.6, col = Math.floor((x + (row % 2) * 12.8) / 25.6);
        const s = sh[(row * 21 + col) % 400], n = (fbm(L, 64, x / 6, y / 6) - .5) * .1;
        let R = .68 + s * .1 + n, G = .58 + s * .1 + n, B = .34 + s * .07 + n * .5;
        if (yy < 1.4 || xx < 1.4) { R *= .45; G *= .45; B *= .45; }
        return [R, G, B]; })); },
    // glass curtain wall: 1.5 m mullions, 3 m floors with spandrel bands; 24 m tile
    curtain() { const r = rng(43); return tex(paint(512, (x, y) => {
      const fx = x % 32, fy = y % 64; let R = .16, G = .22, B = .28;
      const sky = .1 * (1 - y / 512); R += sky; G += sky; B += sky * 1.3;
      if (fy < 12) { R = .2; G = .22; B = .25; }               // spandrel band
      if (fx < 2 || fy < 2) { R = G = B = .55; }               // mullions / transoms
      return [R, G, B]; })); },
    curtainE() { const r = rng(47); const lit = []; for (let i = 0; i < 16 * 8; i++) lit.push(r() < .35 ? .6 + r() * .4 : 0);
      return tex(paint(512, (x, y) => {
        const fx = x % 32, fy = y % 64, cell = Math.floor(y / 64) * 16 + Math.floor(x / 32); const v = (fy < 12 || fx < 2 || fy < 2) ? 0 : lit[cell];
        return [v, v * .86, v * .62]; })); },
  };
  function getTex(k) { if (!TEX[k]) TEX[k] = TEXGEN[k](); return TEX[k]; }

  // ============================================================== materials
  // def: {c: color, t: texture key, tile: world-UV metres, r: roughness, m: metalness, e: emissive, eT: emissive map, ds: double-sided}
  function makeMaterial(name, def, brickTex) {
    const o = { color: def.c !== undefined ? def.c : 0xffffff, roughness: def.r !== undefined ? def.r : .85, metalness: def.m || 0 };
    if (def.t) o.map = def.t === 'brick' ? brickTex : getTex(def.t);
    if (def.e !== undefined) { o.emissive = def.e; o.emissiveIntensity = 1; }
    if (def.eT) { o.emissiveMap = getTex(def.eT); o.emissive = 0xffffff; o.emissiveIntensity = 1; }
    if (def.ds) o.side = T.DoubleSide;
    const m = new T.MeshStandardMaterial(o); m.name = name; m.userData.wuv = def.tile || 0; return m;
  }

  // ============================================================== geometry builder
  class GB {
    constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
    v(x, y, z, nx, ny, nz) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(x + z, y); return this.p.length / 3 - 1; }
    quad(a, b, c, d, nrm) { const k = this.v(...a, ...nrm); this.v(...b, ...nrm); this.v(...c, ...nrm); this.v(...d, ...nrm); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    tri(a, b, c, nrm) { const k = this.v(...a, ...nrm); this.v(...b, ...nrm); this.v(...c, ...nrm); this.i.push(k, k + 1, k + 2); }
    // axis-aligned box; skip lists faces to leave out: 'pz','nz','px','nx','py','ny'
    box(x0, x1, y0, y1, z0, z1, skip) {
      const s = skip || '';
      if (!s.includes('pz')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      if (!s.includes('nz')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
      if (!s.includes('px')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
      if (!s.includes('nx')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
      if (!s.includes('py')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
      if (!s.includes('ny')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    }
    // sloped beam in the y-z plane from a=[y,z] to b=[y,z], width w along x, thickness t
    beamYZ(x, a, b, w, t) {
      const dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz), ny = -dz / L, nz = dy / L, py = ny * t / 2, pz = nz * t / 2;
      const c = [[a[0] + py, a[1] + pz], [b[0] + py, b[1] + pz], [b[0] - py, b[1] - pz], [a[0] - py, a[1] - pz]], x0 = x - w / 2, x1 = x + w / 2;
      this.quad([x0, c[0][0], c[0][1]], [x1, c[0][0], c[0][1]], [x1, c[1][0], c[1][1]], [x0, c[1][0], c[1][1]], [0, ny, nz]);
      this.quad([x0, c[2][0], c[2][1]], [x1, c[2][0], c[2][1]], [x1, c[3][0], c[3][1]], [x0, c[3][0], c[3][1]], [0, -ny, -nz]);
      this.quad([x1, c[0][0], c[0][1]], [x1, c[3][0], c[3][1]], [x1, c[2][0], c[2][1]], [x1, c[1][0], c[1][1]], [1, 0, 0]);
      this.quad([x0, c[1][0], c[1][1]], [x0, c[2][0], c[2][1]], [x0, c[3][0], c[3][1]], [x0, c[0][0], c[0][1]], [-1, 0, 0]);
    }
    // sloped beam in the x-y plane (z thickness): for stair stringers seen from the front
    beamXY(z, a, b, w, t) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, px = nx * t / 2, py = ny * t / 2;
      const c = [[a[0] + px, a[1] + py], [b[0] + px, b[1] + py], [b[0] - px, b[1] - py], [a[0] - px, a[1] - py]], z0 = z - w / 2, z1 = z + w / 2;
      this.quad([c[3][0], c[3][1], z1], [c[2][0], c[2][1], z1], [c[1][0], c[1][1], z1], [c[0][0], c[0][1], z1], [0, 0, 1]);
      this.quad([c[0][0], c[0][1], z0], [c[1][0], c[1][1], z0], [c[2][0], c[2][1], z0], [c[3][0], c[3][1], z0], [0, 0, -1]);
      this.quad([c[0][0], c[0][1], z1], [c[1][0], c[1][1], z1], [c[1][0], c[1][1], z0], [c[0][0], c[0][1], z0], [nx, ny, 0]);
      this.quad([c[2][0], c[2][1], z1], [c[3][0], c[3][1], z1], [c[3][0], c[3][1], z0], [c[2][0], c[2][1], z0], [-nx, -ny, 0]);
    }
    // vertical cylinder (open or capped), n sides
    cyl(cx, cz, r, y0, y1, n, cap) {
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, b = (k + 1) / n * Math.PI * 2, m = (a + b) / 2;
        const A = [cx + Math.sin(a) * r, cz + Math.cos(a) * r], B = [cx + Math.sin(b) * r, cz + Math.cos(b) * r];
        this.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], [Math.sin(m), 0, Math.cos(m)]);
        if (cap) this.tri([cx, y1, cz], [B[0], y1, B[1]], [A[0], y1, A[1]], [0, 1, 0]);
      }
    }
    // cone from radius r at y0 to a point at y1
    cone(cx, cz, r, y0, y1, n) {
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, b = (k + 1) / n * Math.PI * 2, m = (a + b) / 2, s = r / Math.hypot(r, y1 - y0);
        this.tri([cx + Math.sin(a) * r, y0, cz + Math.cos(a) * r], [cx + Math.sin(b) * r, y0, cz + Math.cos(b) * r], [cx, y1, cz], [Math.sin(m) * (1 - s), s, Math.cos(m) * (1 - s)]);
      }
    }
    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
      g.setIndex(this.i); return g;
    }
  }
  LR3D.GB = GB;
  LR3D.R_DEPTH = .24;

  // ============================================================== context
  LR3D.context = function (city, matDefs, brickTex, seed) {
    const mats = {}, protos = {}, R = LR3D.R_DEPTH;
    const ctx = { city, protos, stats: { windows: 0 } };
    const rnd = ctx.rnd = rng(seed || 4242);
    ctx.pick = arr => arr[Math.floor(rnd() * arr.length)];
    ctx.mat = k => {
      if (!mats[k]) { const d = matDefs[k]; if (!d) throw new Error('no material ' + k + ' in ' + city); mats[k] = makeMaterial('LR_' + (d.lit ? 'lit' : '') + city + '_' + k, d, brickTex); }
      return mats[k];
    };
    ctx.proto = (name, matKey, build) => {
      const key = name + '|' + matKey;
      if (!protos[key]) { const gb = new GB(); build(gb); const geo = gb.geometry(); const m = ctx.mat(matKey); if (m.userData.wuv) geo.userData.wuv = m.userData.wuv; protos[key] = { name: name + '_' + matKey, geo, mat: m, list: [] }; }
      return protos[key];
    };
    // ---- faces
    let F = { x: 0, z: 0, th: 0, ux: 1, uz: 0, nx: 0, nz: 1 };
    ctx.face = (x, z, th) => { F = { x, z, th, ux: Math.cos(th), uz: -Math.sin(th), nx: Math.sin(th), nz: Math.cos(th) }; return F; };
    ctx.getFace = () => F;
    ctx.W = (u, y, d) => [F.x + F.ux * u + F.nx * d, y, F.z + F.uz * u + F.nz * d];
    ctx.put = (pr, u, y, d, sx, sy, sz, turn) => pr.list.push({ p: ctx.W(u, y, d), yaw: F.th + (turn || 0), s: [sx, sy, sz] });
    // world-space placement (yaw about y)
    ctx.putW = (pr, x, y, z, yaw, sx, sy, sz) => pr.list.push({ p: [x, y, z], yaw, s: [sx, sy, sz] });
    const cube = ctx.cube = mat => ctx.proto('cube', mat, gb => gb.box(-.5, .5, -.5, .5, -.5, .5, 'ny'));
    ctx.box = (mat, u0, u1, y0, y1, d0, d1) => { if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3 || Math.abs(d1 - d0) < 1e-3) return; ctx.put(cube(mat), (u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2, u1 - u0, y1 - y0, Math.abs(d1 - d0)); };
    ctx.wbox = (mat, x0, x1, y0, y1, z0, z1) => ctx.putW(cube(mat), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0);
    ctx.flat = (name, mat) => ctx.proto(name, mat, gb => gb.quad([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0], [0, 0, 1]));

    // ============================================================ wall bays
    // spec: {bayW, floorH, win:[x0,x1,y0,y1], arch, wall}
    const sig = o => JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
    ctx.bay = (key, sp) => ctx.proto('bay_' + sig([sp.bayW, sp.floorH, sp.win, sp.arch || 0, sp.recess || 0]), sp.wall, gb => {
      const hw = sp.bayW / 2, H = sp.floorH, [x0, x1, y0, y1] = sp.win, arch = sp.arch || 0, ys = arch ? y1 - arch : y1, r = sp.recess || R;
      gb.quad([-hw, 0, 0], [x0, 0, 0], [x0, H, 0], [-hw, H, 0], [0, 0, 1]);
      gb.quad([x1, 0, 0], [hw, 0, 0], [hw, H, 0], [x1, H, 0], [0, 0, 1]);
      if (y0 > 0) gb.quad([x0, 0, 0], [x1, 0, 0], [x1, y0, 0], [x0, y0, 0], [0, 0, 1]);
      if (y1 < H) gb.quad([x0, y1, 0], [x1, y1, 0], [x1, H, 0], [x0, H, 0], [0, 0, 1]);
      gb.quad([x0, y0, 0], [x0, y0, -r], [x0, ys, -r], [x0, ys, 0], [1, 0, 0]);
      gb.quad([x1, y0, -r], [x1, y0, 0], [x1, ys, 0], [x1, ys, -r], [-1, 0, 0]);
      if (y0 > 0) gb.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -r], [x0, y0, -r], [0, 1, 0]);
      if (!arch) gb.quad([x0, y1, -r], [x1, y1, -r], [x1, y1, 0], [x0, y1, 0], [0, -1, 0]);
      else {
        const cx = (x0 + x1) / 2, rx = (x1 - x0) / 2, N = 7;
        const P = k => { const t = Math.PI - Math.PI * k / N; return [cx + rx * Math.cos(t), ys + arch * Math.sin(t)]; };
        for (let k = 0; k < N; k++) {
          const a = P(k), c = P(k + 1);
          gb.quad([a[0], a[1], 0], [c[0], c[1], 0], [c[0], y1, 0], [a[0], y1, 0], [0, 0, 1]);
          const mx = (a[0] + c[0]) / 2 - cx, my = (a[1] + c[1]) / 2 - ys, nx = -mx / rx, ny = -my / arch, nl = Math.hypot(nx, ny) || 1;
          gb.quad([c[0], c[1], 0], [a[0], a[1], 0], [a[0], a[1], -r], [c[0], c[1], -r], [nx / nl, ny / nl, 0]);
        }
      }
    });
    // window frame. type: 'sash' (US double-hung), 'french' (tall casement pair with transom), 'casement' (two leaves + top light), 'pvc' (modern, single bar)
    ctx.frame = (key, sp, type, mat) => ctx.proto('frame_' + sig([sp.win, sp.arch || 0, sp.recess || 0]) + '_' + type, mat, gb => {
      const [x0, x1, y0, y1] = sp.win, arch = sp.arch || 0, r = sp.recess || R, z0 = -r + .02, z1 = -r + .1, t = .07, ys = arch ? y1 - arch : y1, cx = (x0 + x1) / 2;
      gb.box(x0, x0 + t, y0, ys, z0, z1, 'nznxpyny'); gb.box(x1 - t, x1, y0, ys, z0, z1, 'nzpxpyny');
      gb.box(x0 + t, x1 - t, y0, y0 + t, z0, z1, 'nznxpxny'); gb.box(x0 + t, x1 - t, ys - t, ys, z0, z1, 'nznxpxpy');
      if (type === 'sash') {
        const mid = y0 + (ys - y0) * .52; gb.box(x0 + t, x1 - t, mid - .03, mid + .03, z0, z1 + .01, 'nznxpx');
        gb.box(cx - .025, cx + .025, y0 + t, ys - t, z0, z1, 'nzpyny');
      } else if (type === 'french' || type === 'casement') {
        const tr = type === 'french' ? ys - Math.min(.55, (ys - y0) * .2) : ys - (ys - y0) * .28;
        gb.box(x0 + t, x1 - t, tr - .035, tr + .035, z0, z1, 'nznxpx');
        gb.box(cx - .035, cx + .035, y0 + t, tr, z0, z1 + .01, 'nzpyny');
        if (type === 'french') for (const f of [.36, .68]) { const yy = y0 + (tr - y0) * f; gb.box(x0 + t, x1 - t, yy - .015, yy + .015, z0, z1 - .03, 'nznxpx'); }
      } else if (type === 'pvc') {
        gb.box(cx - .04, cx + .04, y0 + t, ys - t, z0, z1, 'nzpyny');
      }
      if (arch) {
        const rx = (x1 - x0) / 2 - t;
        for (const a of [Math.PI * .25, Math.PI * .5, Math.PI * .75]) {
          const ex = rx * Math.cos(a), ey = (arch - t) * Math.sin(a), L = Math.hypot(ex, ey), px = -ey / L * .02, py = ex / L * .02;
          gb.quad([cx + px, ys + py, z1], [cx - px, ys - py, z1], [cx + ex - px, ys + ey - py, z1], [cx + ex + px, ys + ey + py, z1], [0, 0, 1]);
        }
      }
    });
    // stone/stucco dressing. o: {sill, lintel, hood, pediment:'tri'|'seg', surround, keystone, apron}
    ctx.dress = (key, sp, o, mat) => ctx.proto('dress_' + sig([sp.win, sp.arch || 0, o]), mat, gb => {
      const [x0, x1, y0, y1] = sp.win, arch = sp.arch || 0;
      if (o.sill && y0 > .1) gb.box(x0 - .1, x1 + .1, y0 - .1, y0 + .02, -.02, .1, 'nz');
      if (o.apron && y0 > .4) gb.box(x0, x1, y0 - .5, y0 - .1, -.02, .03, 'nz');
      if (o.surround) { // flat architrave around the opening
        const s = .16; gb.box(x0 - s, x0, y0, y1, -.02, .04, 'nz'); gb.box(x1, x1 + s, y0, y1, -.02, .04, 'nz');
        if (!arch) gb.box(x0 - s, x1 + s, y1, y1 + s, -.02, .04, 'nz');
      }
      if (!arch && o.lintel) gb.box(x0 - .12, x1 + .12, y1 + (o.surround ? .16 : 0), y1 + (o.surround ? .16 : 0) + o.lintel, -.02, .06, 'nz');
      if (!arch && o.hood) { const yh = y1 + (o.surround ? .16 : 0); gb.box(x0 - .18, x1 + .18, yh, yh + .26, -.02, .1, 'nz'); gb.box(x0 - .26, x1 + .26, yh + .26, yh + .36, -.02, .2, 'nz'); }
      if (!arch && o.pediment) {
        const yh = y1 + (o.surround ? .16 : 0) + .08, w0 = x0 - .3, w1 = x1 + .3, cx = (x0 + x1) / 2, ph = o.pediment === 'tri' ? (w1 - w0) * .22 : (w1 - w0) * .14;
        gb.box(w0, w1, yh, yh + .14, -.02, .22, 'nz'); // cornice of the pediment
        if (o.pediment === 'tri') {
          gb.tri([w0, yh + .14, .2], [w1, yh + .14, .2], [cx, yh + .14 + ph, .2], [0, 0, 1]);
          const s1 = Math.hypot(cx - w0, ph); gb.quad([cx, yh + .14 + ph, .2], [w0, yh + .14, .2], [w0, yh + .14, -.02], [cx, yh + .14 + ph, -.02], [-ph / s1, (cx - w0) / s1, 0]);
          gb.quad([w1, yh + .14, .2], [cx, yh + .14 + ph, .2], [cx, yh + .14 + ph, -.02], [w1, yh + .14, -.02], [ph / s1, (w1 - cx) / s1, 0]);
        } else { // segmental: a shallow arc as a fan of quads
          const N = 6, rx = (w1 - w0) / 2;
          for (let k = 0; k < N; k++) {
            const a = Math.PI - Math.PI * k / N, b = Math.PI - Math.PI * (k + 1) / N;
            const A = [cx + rx * Math.cos(a), yh + .14 + ph * Math.sin(a)], B = [cx + rx * Math.cos(b), yh + .14 + ph * Math.sin(b)];
            gb.quad([A[0], yh + .14, .2], [B[0], yh + .14, .2], [B[0], B[1], .2], [A[0], A[1], .2], [0, 0, 1]);
            const mx = (A[0] + B[0]) / 2 - cx, my = ((A[1] + B[1]) / 2 - yh - .14) / ph * rx, l = Math.hypot(mx, my) || 1;
            gb.quad([A[0], A[1], .2], [B[0], B[1], .2], [B[0], B[1], -.02], [A[0], A[1], -.02], [mx / l, my / l, 0]);
          }
        }
      }
      if (arch) { // archivolt + keystone
        const ys = y1 - arch, cx = (x0 + x1) / 2, rx = (x1 - x0) / 2, N = 7, bw2 = .2, z1 = .05;
        const ring = (t, off) => [cx + (rx + off) * Math.cos(t), ys + (arch + off) * Math.sin(t)];
        for (let k = 0; k < N; k++) {
          const ta = Math.PI - Math.PI * k / N, tb = Math.PI - Math.PI * (k + 1) / N, ai = ring(ta, 0), bi = ring(tb, 0), ao = ring(ta, bw2), bo = ring(tb, bw2);
          gb.quad([...ai, z1], [...bi, z1], [...bo, z1], [...ao, z1], [0, 0, 1]);
          const mx = (ao[0] + bo[0]) / 2 - cx, my = (ao[1] + bo[1]) / 2 - ys, l = Math.hypot(mx, my) || 1;
          gb.quad([...ao, z1], [...bo, z1], [...bo, -.02], [...ao, -.02], [mx / l, my / l, 0]);
        }
        if (o.keystone !== false) gb.box(cx - .15, cx + .15, ys + arch - .04, ys + arch + .26, -.02, .1, 'nz');
      } else if (o.keystone) gb.box((x0 + x1) / 2 - .14, (x0 + x1) / 2 + .14, y1 - .04, y1 + .3, -.02, .09, 'nz');
    });
    ctx.grooves = (mat, H, step) => ctx.proto('grooves_' + H.toFixed(2) + '_' + step, mat, gb => { for (let y = step; y < H - .2; y += step) gb.quad([-.5, y - .018, .022], [.5, y - .018, .022], [.5, y + .018, .022], [-.5, y + .018, .022], [0, 0, 1]); });
    ctx.groove = (mat, u0, u1, y, H, step) => { if (u1 - u0 > .05) ctx.put(ctx.grooves(mat, H, step), (u0 + u1) / 2, y, 0, u1 - u0, 1, 1); };
    ctx.glass = lit => ctx.flat(lit ? 'glassLit' : 'glass', lit ? 'glassLit' : 'glass');

    // one complete window: wall bay + glass + frame + dressing
    ctx.window = (key, sp, u, y, sx, sy, o) => {
      ctx.put(ctx.bay(key, sp), u, y, 0, sx, sy, 1);
      const [x0, x1, y0, y1] = sp.win, r = sp.recess || R;
      ctx.put(ctx.glass(o.lit !== undefined ? o.lit : rnd() < .3), u + (x0 + x1) / 2 * sx, y + y0 * sy, -r + .01, (x1 - x0) * sx, (y1 - y0) * sy, 1);
      if (o.frame) ctx.put(ctx.frame(key, sp, o.frame, o.frameMat), u, y, 0, sx, sy, 1);
      if (o.dress) ctx.put(ctx.dress(key, sp, o.dress, o.trim), u, y, 0, sx, sy, 1);
      ctx.stats.windows++;
    };

    // ============================================================ ironwork
    // straight railing panel 2 m long (x -1..1), height h. style 'bars' | 'wrought' (bars + scroll band) | 'panel' (solid sheet)
    ctx.railing = (h, style, mat) => ctx.proto('rail_' + style + '_' + h, mat, gb => {
      const t = .022;
      gb.box(-1, 1, h - .05, h, -t, t, 'nxpxny');
      if (style === 'panel') { gb.quad([-1, .05, 0], [1, .05, 0], [1, h - .05, 0], [-1, h - .05, 0], [0, 0, 1]); return; }
      gb.box(-1, 1, .05, .09, -t, t, 'nxpxny');
      const step = style === 'wrought' ? .11 : .15;
      for (let x = -.95; x < 1; x += step) gb.quad([x - .011, .09, 0], [x + .011, .09, 0], [x + .011, h - .05, 0], [x - .011, h - .05, 0], [0, 0, 1]);
      if (style === 'wrought') { // a band of rings (scrollwork) under the handrail
        const yb = h - .26; gb.quad([-1, yb - .015, 0], [1, yb - .015, 0], [1, yb + .015, 0], [-1, yb + .015, 0], [0, 0, 1]);
        for (let x = -.84; x < 1; x += .28) { const N = 6, cy = yb + .1, r0 = .07, r1 = .09; for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, b = (k + 1) / N * Math.PI * 2;
          gb.quad([x + Math.cos(a) * r0, cy + Math.sin(a) * r0, .002], [x + Math.cos(a) * r1, cy + Math.sin(a) * r1, .002], [x + Math.cos(b) * r1, cy + Math.sin(b) * r1, .002], [x + Math.cos(b) * r0, cy + Math.sin(b) * r0, .002], [0, 0, 1]); } }
      }
    });
    // fence with spear finials along the sidewalk, 2 m panel, post at x=-1
    ctx.fence = (h, mat) => ctx.proto('fence_' + h, mat, gb => {
      const t = .022;
      gb.box(-1, 1, .08, .12, -t, t, 'nxpx'); gb.box(-1, 1, h - .12, h - .08, -t, t, 'nxpx');
      for (let x = -.94; x < 1; x += .125) {
        const a = .012, y0 = .08, y1 = h + .03, tip = h + .11;
        gb.quad([x - a, y0, 0], [x + a, y0, 0], [x + a, y1, 0], [x - a, y1, 0], [0, 0, 1]);
        gb.quad([x, y0, -a], [x, y0, a], [x, y1, a], [x, y1, -a], [1, 0, 0]);
        gb.tri([x - a * 2, y1, 0], [x + a * 2, y1, 0], [x, tip, 0], [0, 0, 1]); gb.tri([x, y1, -a * 2], [x, y1, a * 2], [x, tip, 0], [1, 0, 0]);
      }
      gb.box(-1, -.95, 0, h + .14, -.04, .04, '');
    });
    // run a 2 m panel prototype from u0 to u1 at height y, distance d (turn = PI/2 for returns)
    ctx.run = (pr, u0, u1, y, d) => { const L = u1 - u0; if (L < .3) return; const n = Math.max(1, Math.round(L / 2)), sl = L / n; for (let i = 0; i < n; i++) ctx.put(pr, u0 + sl * (i + .5), y, d, sl / 2, 1, 1); };
    ctx.runOut = (pr, u, d0, d1, y) => { const L = d1 - d0; if (L < .3) return; const n = Math.max(1, Math.round(L / 2)), sl = L / n; for (let i = 0; i < n; i++) ctx.put(pr, u, y, d0 + sl * (i + .5), sl / 2, 1, 1, Math.PI / 2); };

    // continuous balcony: slab on consoles with a railing (and side returns)
    ctx.balcony = (u0, u1, y, depth, slabMat, railStyle, railMat, consoles) => {
      ctx.box(slabMat, u0, u1, y - .14, y, -.02, depth);
      const rp = ctx.railing(1.0, railStyle, railMat);
      ctx.run(rp, u0 + .04, u1 - .04, y, depth - .04);
      ctx.runOut(rp, u0 + .04, 0, depth - .04, y); ctx.runOut(rp, u1 - .04, 0, depth - .04, y);
      if (consoles) for (let u = u0 + .3; u <= u1 - .25; u += consoles) ctx.box(slabMat, u - .07, u + .07, y - .45, y - .14, 0, depth - .1);
    };
    // French balconette across the base of a tall window
    ctx.balconette = (u, y, w, railStyle, railMat) => { const rp = ctx.railing(.9, railStyle, railMat); ctx.put(rp, u, y, .06, w / 2, 1, 1); ctx.box('trim', u - w / 2 - .05, u + w / 2 + .05, y - .08, y, -.02, .12); };

    // ============================================================ cornices, roofs
    // cornice per metre (scale x): frieze, bed mould, corona, cymatium; size scales the projection
    ctx.cornice = (mat, size) => ctx.proto('cornice_' + size, mat, gb => {
      const s = size;
      gb.box(-.5, .5, -.9 * s, -.45 * s, 0, .08 * s, 'nz'); gb.box(-.5, .5, -.45 * s, -.3 * s, 0, .22 * s, 'nz');
      gb.box(-.5, .5, -.3 * s, -.05 * s, 0, .62 * s, 'nz'); gb.box(-.5, .5, -.05 * s, .08 * s, 0, .72 * s, 'nz');
    });
    ctx.bracket = (mat, size) => ctx.proto('bracket_' + size, mat, gb => { const s = size; gb.box(-.09, .09, -.85 * s, -.3 * s, .08 * s, .3 * s, 'nz'); gb.box(-.09, .09, -.6 * s, -.3 * s, .3 * s, .58 * s, 'nz'); });
    ctx.corniceRun = (mat, u0, u1, y, size, bracketStep) => {
      ctx.put(ctx.cornice(mat, size), (u0 + u1) / 2, y, 0, u1 - u0 + .1, 1, 1);
      if (bracketStep) for (let u = u0 + .45; u < u1 - .2; u += bracketStep) ctx.put(ctx.bracket(mat, size), u, y, 0, 1, 1, 1);
    };
    // mansard roof slope along a face (scale x = length): steep lower slope + shallow upper; dormers put separately
    ctx.mansard = (mat, h, depth) => ctx.proto('mansard_' + h + '_' + depth, mat, gb => {
      gb.beamYZ(0, [0, .3], [h * .8, -depth * .35], 1, .05);
      gb.beamYZ(0, [h * .8, -depth * .35], [h, -depth], 1, .05);
    });
    ctx.dormer = (mat, roofMat, frameMat) => {
      const body = ctx.proto('dormer', mat, gb => { gb.box(-.62, .62, 0, 1.7, -1.2, 0, 'nz'); });
      const roof = ctx.proto('dormerRoof', roofMat, gb => { gb.beamYZ(0, [1.7, .12], [2.25, -.6], 1.4, .06); gb.beamYZ(0, [2.25, -.6], [1.7, -1.3], 1.4, .06); });
      return { body, roof };
    };
    ctx.chimney = (mat) => ctx.proto('chimney', mat, gb => { gb.box(-.45, .45, 0, 1.6, -.3, .3, 'ny'); gb.box(-.52, .52, 1.6, 1.72, -.36, .36, 'ny'); for (const x of [-.25, 0, .25]) gb.cyl(x, 0, .07, 1.72, 2.0, 6, false); });
    // pitched tile roof: front slope rising back from the eaves
    ctx.pitched = (mat, h, depth) => ctx.proto('pitched_' + h + '_' + depth, mat, gb => { gb.beamYZ(0, [-.05, .45], [h, -depth], 1, .08); });

    // ============================================================ doors and steps
    ctx.door = (mat, w, h, glazed) => ctx.proto('door_' + w + '_' + h + (glazed ? 'g' : ''), mat, gb => {
      const z0 = -R, z1 = -R + .06; gb.box(-w / 2, w / 2, 0, h, z0, z1, 'nz');
      const pw = w / 2 - .14, ph = h * .36;
      for (const sx of [-1, 1]) for (const yy of glazed ? [.18] : [.18, .18 + ph + .14]) { const cx = sx * (w / 4); gb.box(cx - pw / 2, cx + pw / 2, yy, yy + ph, z1, z1 + .03, 'nz'); }
      gb.box(-.02, .02, 0, h, z1, z1 + .02, 'nz');
    });
    ctx.steps = (mat, u, w, n, rise, tread, y0, d0) => { for (let k = 0; k < n; k++) ctx.box(mat, u - w / 2 - k * .1, u + w / 2 + k * .1, y0, y0 + rise * (n - k), d0 - .1, d0 + tread * (k + 1)); };

    // ============================================================ shopfronts
    // variant: {frame, sign:[mats], awning:[mats]|null, awnChance, bulk, recessDoor}
    ctx.shopfront = (u0, u1, y, H, v) => {
      const w = u1 - u0, units = Math.max(1, Math.round(w / (v.unitW || 7))), uw = w / units, top = y + H, signH = v.signH || .8, bulk = v.bulk || .5;
      const glassTop = top - signH - .5;
      ctx.box(v.frame, u0, u1, top - .3, top, -.02, .25);
      for (let k = 0; k < units; k++) {
        const a = u0 + uw * k, b = a + uw, cu = (a + b) / 2;
        ctx.box(ctx.pick(v.sign), a + .3, b - .3, top - .3 - signH, top - .3, -.02, .14);
        ctx.box(v.pier || 'trim', a, a + .3, y, top - .3, -.02, .18); ctx.box(v.pier || 'trim', b - .3, b, y, top - .3, -.02, .18);
        const dw = 1.2, side = rnd() < .5 ? -1 : 1, du = side < 0 ? a + .3 + dw / 2 + .1 : b - .3 - dw / 2 - .1;
        const g0 = side < 0 ? a + .3 + dw + .2 : a + .3, g1 = side < 0 ? b - .3 : b - .3 - dw - .2;
        ctx.box(v.frame, g0, g1, y, y + bulk, -.02, .06);
        ctx.put(ctx.glass(false), du, y, -.45, dw, glassTop - y, 1);
        ctx.box(v.frame, du - dw / 2 - .06, du - dw / 2, y, glassTop, -.45, 0); ctx.box(v.frame, du + dw / 2, du + dw / 2 + .06, y, glassTop, -.45, 0);
        ctx.box(v.frame, du - dw / 2, du + dw / 2, glassTop - .06, glassTop, -.45, 0);
        ctx.put(ctx.flat('shopGlass', 'shopGlass'), (g0 + g1) / 2, y + bulk, 0, g1 - g0, glassTop - y - bulk, 1);
        const nm = Math.max(1, Math.round((g1 - g0) / 1.6)); for (let m = 0; m <= nm; m++) { const um = g0 + (g1 - g0) * m / nm; ctx.box(v.frame, um - .04, um + .04, y + bulk, glassTop, -.02, .06); }
        ctx.box(v.frame, a + .3, b - .3, glassTop, glassTop + .1, -.02, .08);
        ctx.put(ctx.glass(false), cu, glassTop + .1, -.03, uw - .6, top - .3 - signH - glassTop - .1, 1);
        if (v.awning && rnd() < (v.awnChance || .6)) ctx.put(ctx.awning(ctx.pick(v.awning)), cu, glassTop + .05, 0, uw - .7, 1, 1);
        ctx.box(v.back || 'trim', a, b, glassTop, top, -.3, -.02);
        if (v.after) v.after(a, b, cu, y);
      }
    };
    ctx.awning = mat => ctx.proto('awning', mat, gb => { gb.beamYZ(0, [0, .02], [-.75, 1.4], 1, .03); gb.quad([-.5, -.75, 1.4], [.5, -.75, 1.4], [.5, -1.0, 1.42], [-.5, -1.0, 1.42], [0, 0, 1]); gb.quad([.5, -.75, 1.4], [-.5, -.75, 1.4], [-.5, -1.0, 1.42], [.5, -1.0, 1.42], [0, 0, -1]); });

    // ============================================================ building shell
    // body box behind the facade (front set back so window recesses read), roof slab
    ctx.body = (mat, w, D, y0, y1, roofMat) => {
      ctx.put(cube(mat), 0, (y0 + y1) / 2, -(D + .3) / 2, w, y1 - y0, D - .3);
      if (roofMat) ctx.put(cube(roofMat), 0, y1 + .03, -(D + .3) / 2, w - .02, .06, D - .3);
    };

    // ============================================================ finish: InstancedMeshes
    ctx.finish = () => {
      const group = new T.Group(); group.name = 'city_' + city;
      const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pos = new T.Vector3(), sc = new T.Vector3();
      let instances = 0, tris = 0, nameN = 0; const byKind = {};
      for (const pr of Object.values(protos)) {
        if (!pr.list.length) continue;
        const im = new T.InstancedMesh(pr.geo, pr.mat, pr.list.length);
        im.name = 'c_' + city + '_' + pr.name.split('_')[0] + '_' + (nameN++);
        pr.list.forEach((it, i) => { pos.set(...it.p); e.set(0, it.yaw, 0, 'YXZ'); q.setFromEuler(e); sc.set(...it.s); m4.compose(pos, q, sc); im.setMatrixAt(i, m4); });
        im.instanceMatrix.needsUpdate = true; group.add(im);
        instances += pr.list.length; tris += pr.list.length * pr.geo.index.count / 3;
        const kind = pr.name.split('_')[0]; byKind[kind] = (byKind[kind] || 0) + pr.list.length * pr.geo.index.count / 3;
      }
      for (const k in byKind) byKind[k] = Math.round(byKind[k] / 1000);
      group.userData.stats = Object.assign({ city, protos: Object.keys(protos).length, instances, tris, kTrisByKind: byKind }, ctx.stats);
      return group;
    };
    return ctx;
  };
})();

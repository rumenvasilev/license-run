// Licence Run — Apache License 2.0
// The four towns: New York (Manhattan), Berlin, Paris and Sofia. Each one re-plans the same street
// grid (the building rows that buildCity records in window.__cityB) with its own lots, building
// types, sidewalk paving and street furniture. Built with the parts in city3d_core.js.
(function () {
  const LR3D = window.LR3D;
  const PI = Math.PI;

  // ============================================================== street rows from the web layout
  // A row is one side of a block: building fronts along a straight line. x-rows (ry 0 / PI) run to
  // the block corners, so their end buildings have an exposed side wall on the cross street.
  function rowsFrom(B) {
    const rows = {};
    for (const b of B) {
      const th = b.ry + PI, nx = Math.sin(th), nz = Math.cos(th), ux = Math.cos(th), uz = -Math.sin(th);
      const fx = b.cx + nx * b.D / 2, fz = b.cz + nz * b.D / 2;
      const key = Math.floor(b.cx / 100) + ',' + Math.floor(b.cz / 100) + ',' + Math.round(b.ry * 100);
      const r = rows[key] || (rows[key] = { th, nx, nz, ux, uz, pts: [], ry: b.ry, bi: Math.floor(b.cx / 100), bj: Math.floor(b.cz / 100) });
      r.pts.push([fx, fz, b.w]);
    }
    const out = [];
    for (const r of Object.values(rows)) {
      const o = r.pts[0];
      let lo = 1e9, hi = -1e9;
      for (const [x, z, w] of r.pts) { const u = (x - o[0]) * r.ux + (z - o[1]) * r.uz; lo = Math.min(lo, u - w / 2); hi = Math.max(hi, u + w / 2); }
      const mid = (lo + hi) / 2;
      r.x = o[0] + r.ux * mid; r.z = o[1] + r.uz * mid; r.L = hi - lo;
      r.xRow = Math.abs(Math.sin(r.ry)) < .5;           // runs to the block corners
      r.avenue = !r.xRow;                               // NY: the N-S rows face the avenues
      r.central = r.bi >= 1 && r.bi <= 2 && r.bj >= 1 && r.bj <= 2;
      out.push(r);
    }
    return out;
  }
  // split a row into lots with widths from widthFn(); returns [{u0,u1,w,first,last}]
  function lots(row, widthFn) {
    const res = []; let u = -row.L / 2;
    while (row.L / 2 - u > 1) {
      let w = widthFn(res.length);
      if (row.L / 2 - u - w < Math.max(4, w * .45)) w = row.L / 2 - u;
      res.push({ u0: u, u1: u + w, w }); u += w;
    }
    if (res.length) { res[0].first = true; res[res.length - 1].last = true; }
    return res;
  }
  // put the context on a lot's front face (P0 = centre of the lot at the wall, ground level)
  function onLot(ctx, row, lot) {
    const c = (lot.u0 + lot.u1) / 2; return ctx.face(row.x + row.ux * c, row.z + row.uz * c, row.th);
  }
  // the exposed side wall of a corner lot: s = -1 (start) or +1 (end)
  function onSide(ctx, row, lot, s, D) {
    const c = s < 0 ? lot.u0 : lot.u1, bx = row.x + row.ux * c - row.nx * D / 2, bz = row.z + row.uz * c - row.nz * D / 2;
    const nx = row.ux * s, nz = row.uz * s; return ctx.face(bx, bz, Math.atan2(nx, nz));
  }
  const near = (obst, x, z, r) => obst.some(p => (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z) < r * r);
  // street furniture slots along a row: every ~step metres at distance d, clear of trees/lamps and corners
  function slots(ctx, row, step, d, obst, clear) {
    const out = [], end = row.L / 2 - 3;
    for (let u = -end + ctx.rnd() * step; u < end; u += step * (.7 + ctx.rnd() * .6)) {
      const x = row.x + row.ux * u + row.nx * d, z = row.z + row.uz * u + row.nz * d;
      if (near(obst, x, z, clear || 1.6)) continue;
      out.push({ u, x, z }); obst.push([x, z]);
    }
    return out;
  }

  // ============================================================== classic facade generator
  // Builds a multi-storey masonry facade on the current face, w wide, starting at y0.
  // spec: { bayW, wall, trim, frameMat, frame, floors:[{h, win, arch, dress, bal, frame?}], ground, cornice, string, side }
  // floor.bal: 'run' continuous balcony, 'ette' balconettes, 'some' balconies on some bays
  function classic(ctx, w, y0, sp, side) {
    const nb = Math.max(1, Math.round(w / sp.bayW)), bw = w / nb, sx = bw / sp.bayW, bayU = k => -w / 2 + bw * (k + .5);
    let y = y0; const R = LR3D.R_DEPTH;
    const doorBay = sp.doorBay !== undefined ? Math.min(nb - 1, sp.doorBay(nb, ctx.rnd)) : (nb >= 3 ? Math.floor(nb / 2) : 0);
    sp.floors.forEach((fl, fi) => {
      const key = sp.name + '_' + fi + '_' + fl.h, bsp = { bayW: sp.bayW, floorH: fl.h, win: fl.win, arch: fl.arch, wall: fl.wall || sp.wall };
      if (fi === 0 && sp.ground && !(side && sp.ground.noSide)) { sp.ground.build(ctx, w, y, fl.h, nb, bw, bayU, doorBay, side); y += fl.h; return; }
      for (let k = 0; k < nb; k++) {
        const u = bayU(k);
        if (fl.skip && fl.skip(k, nb)) { ctx.box(bsp.wall, u - bw / 2, u + bw / 2, y, y + fl.h, -.02, 0); continue; }
        ctx.window(key, bsp, u, y, sx, 1, { frame: fl.frame || sp.frame, frameMat: sp.frameMat, dress: fl.dress, trim: sp.trim, lit: fl.lit });
        if (fl.bal === 'ette') ctx.balconette(u, y + fl.win[2], (fl.win[1] - fl.win[0]) * sx + .1, 'bars', 'iron');
        if (fl.bal === 'some' && sp.balBays && sp.balBays(k, nb)) ctx.balcony(u - bw * .42, u + bw * .42, y + fl.win[2] + .02, sp.balDepth || .9, sp.balSlab || sp.trim, 'bars', 'iron', 0);
        if (sp.perWindow) sp.perWindow(ctx, u, y, fl, sx, k, nb, fi);
      }
      if (fl.bal === 'run') ctx.balcony(-w / 2 + .15, w / 2 - .15, y + fl.win[2] + .02, sp.balDepth || .85, sp.balSlab || sp.trim, fi <= 1 ? (sp.rail || 'wrought') : 'bars', 'iron', .9);
      if (sp.string && sp.string.includes(fi)) ctx.box(sp.trim, -w / 2, w / 2, y + fl.h - .12, y + fl.h + .1, -.02, .16);
      y += fl.h;
    });
    if (sp.cornice) { ctx.box(sp.wall, -w / 2, w / 2, y, y + sp.cornice.frieze, -.02, 0); y += sp.cornice.frieze; ctx.corniceRun(sp.cornice.mat || sp.trim, -w / 2, w / 2, y, sp.cornice.size, sp.cornice.brackets); }
    return y;
  }
  const height = sp => sp.floors.reduce((a, f) => a + f.h, 0) + (sp.cornice ? sp.cornice.frieze : 0);

  // roof on the lot's front face: mansard with dormers / pitched tiles; chimneys at the party walls
  function roof(ctx, w, D, y, kind, o) {
    if (kind === 'mansard') {
      const h = o.h || 3.2, dep = Math.min(D * .45, 5.5);
      ctx.put(ctx.mansard(o.mat, h, dep), 0, y, 0, w, 1, 1);
      // close the gables and the top
      ctx.box(o.mat, -w / 2, w / 2, y + h - .05, y + h + .05, -dep, -(D - .4));
      const nd = Math.max(1, Math.round(w / (o.bayW || 3.2)));
      if (o.dormers !== false) { const dm = ctx.dormer(o.dormerMat || o.wallMat, o.mat); for (let k = 0; k < nd; k++) { const u = -w / 2 + w / nd * (k + .5); ctx.put(dm.body, u, y + .25, -.35, 1, 1, 1); ctx.put(dm.roof, u, y + .25, -.35, 1, 1, 1); ctx.put(ctx.glass(ctx.rnd() < .25), u, y + .5, -.36, .9, 1.05, 1); } }
      if (o.chimneys) for (const s of [-1, 1]) ctx.put(ctx.chimney(o.chimneyMat || 'brickC'), s * (w / 2 - .6), y + h - .2, -dep - .8, 1, 1, 1);
      ctx.box(o.wallMat, -w / 2, -w / 2 + .3, y, y + h, -(D - .4), 0); ctx.box(o.wallMat, w / 2 - .3, w / 2, y, y + h, -(D - .4), 0);
    } else if (kind === 'pitched') {
      const h = o.h || 2.8, dep = D / 2;
      ctx.put(ctx.pitched(o.mat, h, dep), 0, y, 0, w + .4, 1, 1);
      if (o.dormers) { const dm = ctx.dormer(o.wallMat, o.mat); for (let k = 0; k < Math.max(1, Math.round(w / 6)); k++) { const u = -w / 2 + w / Math.max(1, Math.round(w / 6)) * (k + .5); if (ctx.rnd() < .5) { ctx.put(dm.body, u, y + .2, -1.4, 1, 1, 1); ctx.put(dm.roof, u, y + .2, -1.4, 1, 1, 1); ctx.put(ctx.glass(ctx.rnd() < .25), u, y + .45, -1.41, .9, 1.05, 1); } } }
      if (o.chimneys) ctx.put(ctx.chimney(o.chimneyMat || 'brickC'), (ctx.rnd() - .5) * w * .6, y + h * .6, -dep * .7, 1, 1, 1);
    }
  }

  // ============================================================== street furniture prototypes
  function furniture(ctx) {
    const GBk = (name, mat, f) => ctx.proto(name, mat, f);
    return {
      hydrant: () => [GBk('hydrant', 'hydrant', g => { g.cyl(0, 0, .13, 0, .55, 8, false); g.cyl(0, 0, .16, .55, .62, 8, true); g.cone(0, 0, .12, .62, .78, 8); g.box(-.24, .24, .32, .42, -.06, .06, ''); g.box(-.06, .06, .32, .42, .1, .2, ''); g.box(-.2, .2, 0, .05, -.2, .2, 'ny'); })],
      newsbox: (mat) => [GBk('newsbox', mat, g => { g.box(-.25, .25, .25, 1.15, -.22, .22, ''); g.box(-.2, .2, 0, .25, -.18, .18, 'ny'); })],
      trashNY: () => [GBk('trashNY', 'darkGreen', g => { g.cyl(0, 0, .3, 0, .85, 10, false); g.cyl(0, 0, .31, .82, .88, 10, true); })],
      litfass: () => [GBk('litfass', 'poster', g => { g.cyl(0, 0, .62, .3, 2.9, 14, false); }), GBk('litfassCap', 'darkGreen', g => { g.cyl(0, 0, .66, 0, .3, 14, false); g.cyl(0, 0, .7, 2.9, 3.05, 14, false); g.cone(0, 0, .72, 3.05, 3.55, 14); g.cyl(0, 0, .05, 3.5, 3.85, 6, true); })],
      bollard: (mat) => [GBk('bollard', mat, g => { g.cyl(0, 0, .055, 0, .9, 8, false); g.cone(0, 0, .065, .9, 1.0, 8); g.cyl(0, 0, .065, .72, .76, 8, false); })],
      bikeRack: () => [GBk('bikeRack', 'steel', g => { g.box(-.38, -.33, 0, .78, -.025, .025, 'ny'); g.box(.33, .38, 0, .78, -.025, .025, 'ny'); g.box(-.38, .38, .73, .78, -.025, .025, ''); })],
      uSign: () => [GBk('uPole', 'steel', g => g.cyl(0, 0, .05, 0, 3.4, 6, false)), GBk('uSign', 'uSign', g => { g.box(-.35, .35, 3.0, 3.7, -.03, .03, ''); })],
      morris: () => [GBk('morris', 'poster', g => g.cyl(0, 0, .65, .45, 2.9, 14, false)), GBk('morrisGreen', 'parisGreen', g => { g.cyl(0, 0, .72, 0, .45, 14, false); g.cyl(0, 0, .74, 2.9, 3.15, 14, false); g.cone(0, 0, .76, 3.15, 3.75, 14); g.cyl(0, 0, .12, 3.7, 4.0, 8, true); })],
      potelet: () => [GBk('potelet', 'parisBrown', g => { g.cyl(0, 0, .055, 0, .78, 8, false); g.cone(0, 0, .065, .78, .92, 8); g.cyl(0, 0, .07, .6, .64, 8, false); })],
      cafeTable: () => [GBk('cafeTable', 'steel', g => { g.cyl(0, 0, .025, 0, .72, 4, false); g.cyl(0, 0, .32, .72, .75, 8, true); g.cyl(0, 0, .18, 0, .02, 6, true); })],
      cafeChair: () => [GBk('cafeChair', 'rattan', g => { g.box(-.21, .21, .44, .48, -.2, .2, 'ny'); g.box(-.21, .21, .48, .9, -.22, -.18, 'ny'); for (const x of [-.19, .19]) for (const z of [-.18, .18]) g.quad([x - .015, 0, z], [x + .015, 0, z], [x + .015, .44, z], [x - .015, .44, z], [0, 0, 1]); })],
      metroSign: () => [GBk('mPole', 'parisGreen', g => g.cyl(0, 0, .06, 0, 3.6, 6, false)), GBk('mSign', 'metroSign', g => { g.cyl(0, 0, .42, 3.1, 3.12, 16, true); g.box(-.42, .42, 3.12, 3.94, -.025, .025, ''); })],
      kiosk: (mat) => [GBk('kiosk', mat, g => { g.box(-1.1, 1.1, 0, 2.5, -1, 1, 'ny'); g.box(-1.25, 1.25, 2.5, 2.65, -1.15, 1.15, ''); }), GBk('kioskGlass', 'shopGlass', g => g.quad([-.9, .9, 1.01], [.9, .9, 1.01], [.9, 2.1, 1.01], [-.9, 2.1, 1.01], [0, 0, 1]))],
      container: () => [GBk('container', 'binGreen', g => { g.box(-.9, .9, .15, 1.3, -.6, .6, ''); g.box(-.95, .95, 1.3, 1.42, -.65, .65, ''); for (const x of [-.75, .75]) for (const z of [-.45, .45]) g.cyl(x, z, .08, 0, .15, 6, false); })],
      pole: (mat, h) => [GBk('pole_' + h, mat, g => g.cyl(0, 0, .11, 0, h, 8, true))],
    };
  }
  const putF = (ctx, parts, x, z, yaw, s) => { for (const p of parts) ctx.putW(p, x, .15, z, yaw, s || 1, s || 1, s || 1); };

  // ============================================================== NEW YORK
  const NY = {
    mats: {
      brickRed: { t: 'brick', c: 0xffffff, tile: 1.6, r: .9 }, brickTan: { t: 'brick', c: 0xd8b49a, tile: 1.6, r: .9 }, brickBrown: { t: 'brick', c: 0xb88a78, tile: 1.6, r: .9 },
      brickDark: { t: 'brick', c: 0x8d6a5e, tile: 1.6, r: .9 }, brickC: { t: 'brick', c: 0xc09080, tile: 1.6 },
      brownstone: { t: 'stone', c: 0x6a4636, tile: 2, r: .9 }, limestone: { t: 'stone', c: 0xd9d0bc, tile: 2, r: .8 }, castIron: { t: 'stone', c: 0xbdb7aa, tile: 2, r: .7 },
      deco: { t: 'stone', c: 0xb8ab92, tile: 2, r: .75 }, decoDark: { t: 'stone', c: 0x7d7566, tile: 2 },
      trim: { t: 'stone', c: 0xd9d2c4, tile: 2, r: .8 }, white: { c: 0xe8e6e0, r: .55 }, darkGreen: { c: 0x1f3a2e, r: .5 }, black: { c: 0x1c1d20, r: .5 },
      iron: { c: 0x17181b, r: .45, m: .5, ds: true }, steel: { c: 0x5b6066, r: .4, m: .6 }, doorWood: { c: 0x4a2c1c, r: .55 },
      glass: { c: 0x1d2730, r: .06, m: .3 }, glassLit: { lit: true, c: 0x1d2730, r: .06, m: .3, e: 0xffc27a }, shopGlass: { lit: true, c: 0x26313a, r: .05, m: .2, e: 0xfff0d6 },
      curtain: { lit: true, t: 'curtain', eT: 'curtainE', tile: 24, r: .08, m: .4 }, roof: { c: 0x2b2d31, r: .95 }, tankWood: { c: 0x6b4a32, r: .9 },
      awnRed: { c: 0x9e2b25, r: .9, ds: true }, awnGreen: { c: 0x2f5d3a, r: .9, ds: true }, awnBlue: { c: 0x284a7a, r: .9, ds: true }, awnBlack: { c: 0x202224, r: .9, ds: true },
      signRed: { c: 0xb0241e, r: .6 }, signBlue: { c: 0x1c3f8f, r: .6 }, signCream: { c: 0xe6d9b8, r: .6 }, signBlack: { c: 0x18191b, r: .5 }, signYellow: { c: 0xe8b81e, r: .6 },
      hydrant: { c: 0xb51f1a, r: .5 }, newsBlue: { c: 0x2a58a8, r: .5 }, newsRed: { c: 0xb8302a, r: .5 }, subwayGreen: { c: 0x22513b, r: .5 }, globe: { lit: true, c: 0x5aa86a, e: 0x7ee08e, r: .3 },
      pave: { t: 'pave_ny', c: 0x9e9c98, r: .9 }, darkHole: { c: 0x0c0d0e, r: 1 },
    },
    plan(ctx, rows, obst) {
      const F = furniture(ctx), signs = ['signRed', 'signBlue', 'signCream', 'signBlack', 'signYellow'], awn = ['awnRed', 'awnGreen', 'awnBlue', 'awnBlack'];
      const shopV = { frame: 'black', sign: signs, awning: awn, awnChance: .55, pier: 'trim', back: 'trim' };
      const shopGround = { build: (c, w, y, H) => c.shopfront(-w / 2, w / 2, y, H, shopV) };
      // ---- side-street types
      const brownstone = (row, lot, D) => {
        const sp = { name: 'bst', bayW: 2.3, wall: 'brownstone', trim: 'brownstone', frameMat: 'white', frame: 'sash',
          doorBay: (nb, r) => r() < .5 ? 0 : nb - 1,
          floors: [{ h: 3.3, win: [-.5, .5, .75, 2.75], dress: { sill: 1, hood: 1 } }, { h: 3.2, win: [-.5, .5, .8, 2.7], dress: { sill: 1, hood: 1 } }, { h: 3.0, win: [-.48, .48, .8, 2.55], dress: { sill: 1, lintel: .3 } }],
          cornice: { frieze: .5, size: 1, brackets: .7, mat: 'brownstone' } };
        const nb = Math.max(1, Math.round(lot.w / sp.bayW)), bw = lot.w / nb, door = ctx.rnd() < .5 ? 0 : nb - 1, du = -lot.w / 2 + bw * (door + .5);
        // raised basement with small windows and the stoop to the parlour floor
        const H = 1.7, top = H + height(sp); ctx.body('brownstone', lot.w, D, 0, top, 'roof');
        ctx.box('brownstone', -lot.w / 2, lot.w / 2, 0, H, -.04, .06);
        for (let k = 0; k < nb; k++) if (k !== door) { const u = -lot.w / 2 + bw * (k + .5); ctx.put(ctx.glass(ctx.rnd() < .25), u, .45, .065, .95, .85, 1); ctx.box('white', u - .52, u + .52, .38, .45, .06, .1); }
        // parlour floor: the door bay is a doorway with a hood
        sp.floors[0].skip = (k) => k === door;
        classic(ctx, lot.w, H, sp, false);
        const dw = 1.25, dh = 2.75; ctx.put(ctx.bay('bstDoor', { bayW: sp.bayW, floorH: 3.3, win: [-dw / 2, dw / 2, 0, dh], wall: 'brownstone' }), du, H, 0, bw / sp.bayW, 1, 1);
        ctx.put(ctx.door('doorWood', dw, 2.2), du, H, .001, bw / sp.bayW, 1, 1); ctx.put(ctx.glass(ctx.rnd() < .4), du, H + 2.2, -.23, dw, dh - 2.2, 1);
        ctx.box('brownstone', du - dw / 2 - .3, du + dw / 2 + .3, H + dh, H + dh + .4, -.02, .32);
        // stoop: 9 steps, landing, iron railings with newel posts
        const n = 9, rise = H / (n + 1), tread = .28, land = 1, sw = 1.9;
        ctx.box('brownstone', du - sw / 2, du + sw / 2, 0, H, 0, land);
        for (let k = 0; k < n; k++) ctx.box('brownstone', du - sw / 2, du + sw / 2, 0, H - rise * (k + 1), land + k * tread, land + (k + 1) * tread + .03);
        const rail = ctx.proto('stoopRail_' + H, 'iron', g => {
          const d0 = land, d1 = land + n * tread, rh = .95;
          g.beamYZ(0, [H + rh, .05], [H + rh, d0], .05, .05); g.beamYZ(0, [H + rh, d0], [rh, d1], .05, .05); g.beamYZ(0, [H + .1, d0], [.12, d1], .04, .04);
          for (let k = 0; k <= 2 * n; k++) { const dd = d0 + (d1 - d0) * k / (2 * n), yb = H - H * k / (2 * n) + .1, yt = H + rh - H * k / (2 * n); g.quad([-.012, yb, dd], [.012, yb, dd], [.012, yt, dd], [-.012, yt, dd], [0, 0, 1]); }
          g.box(-.06, .06, 0, rh + .25, d1 - .06, d1 + .06, 'ny'); g.box(-.09, .09, rh + .25, rh + .32, d1 - .09, d1 + .09, 'ny');
        });
        for (const s of [-1, 1]) ctx.put(rail, du + s * (sw / 2 - .05), 0, 0, 1, 1, 1);
        // areaway fence, open at the stoop
        const fp = ctx.fence(1.05, 'iron'), g0 = du - sw / 2 - .08, g1 = du + sw / 2 + .08;
        if (g0 - (-lot.w / 2 + .1) > .4) { ctx.run(fp, -lot.w / 2 + .1, g0, 0, 2.2); ctx.runOut(fp, -lot.w / 2 + .1, 0, 2.2, 0); ctx.runOut(fp, g0, 0, 2.2, 0); }
        if (lot.w / 2 - .1 - g1 > .4) { ctx.run(fp, g1, lot.w / 2 - .1, 0, 2.2); ctx.runOut(fp, g1, 0, 2.2, 0); ctx.runOut(fp, lot.w / 2 - .1, 0, 2.2, 0); }
      };
      const walkup = (row, lot, D, sideFaces) => {
        const brick = ctx.pick(['brickRed', 'brickTan', 'brickBrown', 'brickDark']), floors = 4 + Math.floor(ctx.rnd() * 3), shop = ctx.rnd() < .65;
        const fl = []; fl.push({ h: shop ? 4.2 : 3.4, win: [-.55, .55, .9, 2.65], dress: { sill: 1, lintel: .32 } });
        for (let i = 1; i < floors; i++) fl.push({ h: 3.1, win: [-.52, .52, .9, 2.55], dress: ctx.rnd() < .5 ? { sill: 1, hood: 1 } : { sill: 1, lintel: .3, keystone: ctx.rnd() < .4 }, arch: i === floors - 1 && ctx.rnd() < .3 ? .5 : 0 });
        const sp = { name: 'wu_' + brick + floors + shop, bayW: 2.6, wall: brick, trim: 'trim', frameMat: ctx.pick(['white', 'black', 'darkGreen']), frame: 'sash', floors: fl, cornice: { frieze: .5, size: 1.05, brackets: .9, mat: ctx.pick(['trim', 'black', 'darkGreen']) } };
        if (shop) sp.ground = shopGround;
        else sp.ground = { build: (c, w, y, H, nb, bw, bayU, door) => {
          for (let k = 0; k < nb; k++) { const u = bayU(k); if (k === door) { c.put(c.bay('wuDoor', { bayW: 2.6, floorH: H, win: [-.65, .65, .34, 2.9], wall: brick }), u, y, 0, bw / 2.6, 1, 1); c.put(c.door('doorWood', 1.3, 2.1), u, y + .34, .001, bw / 2.6, 1, 1); c.put(c.glass(false), u, y + 2.44, -.23, 1.3, .46, 1); c.steps('trim', u, 1.6, 2, .17, .34, 0, 0); c.box('trim', u - .9, u + .9, y + 2.9, y + 3.2, -.02, .25); }
            else c.window('wuG_' + brick, { bayW: 2.6, floorH: H, win: [-.55, .55, .9, 2.65], wall: brick }, u, y, bw / 2.6, 1, { frame: 'sash', frameMat: 'white', dress: { sill: 1, lintel: .3 }, trim: 'trim' }); } } };
        const top = height(sp); ctx.body(brick, lot.w, D, 0, top, 'roof');
        classic(ctx, lot.w, 0, sp, false);
        // fire escape across the middle two bays, from the 2nd floor up
        const nb = Math.max(1, Math.round(lot.w / 2.6));
        if (nb >= 3) {
          const feW = Math.min(lot.w - .6, 5.0), u = (nb % 2 ? 0 : 0);
          let y = fl[0].h;
          for (let i = 1; i < floors; i++) { ctx.put(fireEscape(ctx, fl[i].h, i === floors - 1), u, y + .02, 0, feW / 5, 1, 1); y += fl[i].h; }
          ctx.put(dropLadder(ctx), u + feW / 2 - .6, fl[0].h + .02, 0, 1, 1, 1);
        }
        if (floors >= 6 && ctx.rnd() < .5) ctx.put(waterTower(ctx), (ctx.rnd() - .5) * lot.w * .5, top + .06, -D * .5, 1, 1, 1);
        return { sp, top };
      };
      const castIron = (row, lot, D) => {
        const fl = [{ h: 4.6 }]; const nfl = 5 + Math.floor(ctx.rnd() * 2);
        for (let i = 1; i < nfl; i++) fl.push({ h: 3.8, win: [-.75, .75, .7, 3.2], arch: .75, dress: { sill: 1 } });
        const sp = { name: 'ci' + nfl, bayW: 2.6, wall: 'castIron', trim: 'castIron', frameMat: 'white', frame: 'casement', floors: fl, string: [1, 2, 3, 4, 5], cornice: { frieze: .7, size: 1.3, brackets: .95 },
          ground: { build: (c, w, y, H, nb, bw, bayU) => { for (let k = 0; k < nb; k++) { const u = bayU(k), s = { bayW: 2.6, floorH: H, win: [-1.0, 1.0, .45, 4.0], arch: .9, wall: 'castIron' }; c.put(c.bay('ciArc', s), u, y, 0, bw / 2.6, 1, 1); c.put(c.flat('shopGlass', 'shopGlass'), u, y + .45, -.23, 2.0 * bw / 2.6, 3.55, 1); c.put(c.frame('ciArc', s, 'casement', 'white'), u, y, 0, bw / 2.6, 1, 1); } } } };
        const top = height(sp); ctx.body('castIron', lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        const nb = Math.max(1, Math.round(lot.w / 2.6)), bw = lot.w / nb;
        for (let k = 0; k <= nb; k++) { const u = -lot.w / 2 + bw * k; ctx.box('castIron', u - .17, u + .17, fl[0].h, top - .7, -.02, .17); }
      };
      // ---- avenue types
      const prewar = (row, lot, D, sideFaces) => {
        const brick = ctx.pick(['brickTan', 'brickBrown', 'brickRed']), nfl = 11 + Math.floor(ctx.rnd() * 6);
        const fl = [{ h: 4.4 }, { h: 3.3, win: [-.55, .55, .85, 2.6], dress: { sill: 1, surround: 1, keystone: 1 }, wall: 'limestone' }];
        for (let i = 2; i < nfl; i++) fl.push({ h: 3.0, win: [-.5, .5, .85, 2.45], dress: i === nfl - 1 ? { sill: 1, surround: 1 } : { sill: 1 } });
        const sp = { name: 'pw' + brick + nfl, bayW: 2.4, wall: brick, trim: 'limestone', frameMat: 'white', frame: 'sash', floors: fl, string: [1, nfl - 2], cornice: { frieze: .6, size: 1.1, brackets: 1.1, mat: 'limestone' }, ground: shopGround };
        const top = height(sp); ctx.body(brick, lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        for (const s of sideFaces) { onSide(ctx, row, lot, s, D); classic(ctx, D - .6, 0, sp, true); onLot(ctx, row, lot); }
        ctx.put(waterTower(ctx), (ctx.rnd() - .5) * lot.w * .4, top + .06, -D * .45, 1, 1, 1);
        if (ctx.rnd() < .6) ctx.put(waterTower(ctx), (ctx.rnd() - .5) * lot.w * .4, top + .06, -D * .75, 1.1, 1.1, 1.1);
      };
      const tower = (row, lot, D, glass) => {
        // stepped tower; each section is a glass core with stone piers and spandrels (deco) or a plain curtain wall (glass)
        const fH = glass ? 3.0 : 3.6, n0 = glass ? 30 + Math.floor(ctx.rnd() * 25) : 26 + Math.floor(ctx.rnd() * 18);
        const sections = glass ? [[0, 0, n0]] : [[0, 0, Math.round(n0 * .45)], [2.5, 2, Math.round(n0 * .35)], [5, 4, Math.round(n0 * .2)]];
        let y = 0; const base = 5.5;
        // lobby: tall glass base with a canopy
        ctx.box('steel', -lot.w / 2, lot.w / 2, 0, .4, -.02, .05);
        ctx.put(ctx.flat('shopGlass', 'shopGlass'), 0, .4, -.6, lot.w - .4, base - .9, 1);
        ctx.box(glass ? 'steel' : 'decoDark', -lot.w / 2, lot.w / 2, base - .5, base, -.02, .1);
        ctx.box('steel', -3, 3, 3.6, 3.8, 0, 2.2);
        for (const s of [-1, 1]) ctx.box(glass ? 'steel' : 'deco', s * lot.w / 2 - (s > 0 ? .5 : 0), s * lot.w / 2 + (s < 0 ? .5 : 0), 0, base, -.02, .2);
        ctx.body(glass ? 'curtain' : 'deco', lot.w, D, 0, base, null);
        y = base;
        for (const [inset, insD, n] of sections) {
          const w = lot.w - 2 * inset, dFront = -insD, dep = D - insD - (glass ? 0 : insD), h = n * fH, cz = dFront - dep / 2;
          ctx.put(ctx.cube('curtain'), 0, y + h / 2, cz, w - .6, h, dep - .6);   // glass core (0.3 m behind the piers)
          ctx.put(ctx.cube('roof'), 0, y + h + .02, cz, w, .04, dep);
          if (!glass) {
            // piers on all four faces and spandrel bands at every floor
            const pier = 1.7, np = Math.max(2, Math.round(w / pier)), npD = Math.max(2, Math.round(dep / pier));
            for (let k = 0; k <= np; k++) { const u = -w / 2 + w * k / np; ctx.box('deco', u - .22, u + .22, y, y + h + .8, dFront - .3, dFront); ctx.box('deco', u - .22, u + .22, y, y + h + .8, dFront - dep, dFront - dep + .3); }
            for (let k = 0; k <= npD; k++) { const dd = dFront - dep * k / npD; ctx.put(ctx.cube('deco'), -w / 2 + .15, y + (h + .8) / 2, dd, .3, h + .8, .44); ctx.put(ctx.cube('deco'), w / 2 - .15, y + (h + .8) / 2, dd, .3, h + .8, .44); }
            for (let f = 0; f < n; f++) { const yy = y + f * fH; ctx.box('decoDark', -w / 2 + .3, w / 2 - .3, yy, yy + 1.0, dFront - .4, dFront - .26); ctx.box('decoDark', -w / 2 + .3, w / 2 - .3, yy, yy + 1.0, dFront - dep + .26, dFront - dep + .4);
              ctx.put(ctx.cube('decoDark'), -w / 2 + .33, yy + .5, cz, .14, 1.0, dep - .8); ctx.put(ctx.cube('decoDark'), w / 2 - .33, yy + .5, cz, .14, 1.0, dep - .8); }
            ctx.box('deco', -w / 2, w / 2, y + h, y + h + .8, dFront - dep, dFront);        // parapet
          } else {
            ctx.box('steel', -w / 2, w / 2, y + h, y + h + 1.6, dFront - .35, dFront - .25);   // top fin / parapet
            for (let k = 0; k <= Math.round(w / 3); k++) { const u = -w / 2 + w * k / Math.round(w / 3); ctx.box('steel', u - .05, u + .05, y, y + h, dFront - .3, dFront - .05); }
          }
          y += h + (glass ? 0 : .8);
        }
        if (!glass) { // crown and spire
          const cw = Math.max(4, lot.w - 12), cd = Math.max(4, D - 10);
          ctx.box('deco', -cw / 2, cw / 2, y, y + 7, -5 - cd, -5); ctx.box('decoDark', -cw / 2 + 1, cw / 2 - 1, y + 7, y + 11, -6 - cd + 1, -6);
          const spire = ctx.proto('spire', 'steel', g => { g.cone(0, 0, .9, 0, 18, 8); }); ctx.put(spire, 0, y + 11, -5 - cd / 2, 1, 1, 1);
        }
      };
      // ---- plan the rows
      for (const row of rows) {
        const D = 14;
        if (row.avenue) {
          const L = lots(row, i => ctx.pick([22, 28, 34, 40]));
          for (const lot of L) {
            onLot(ctx, row, lot);
            const r = ctx.rnd(), deep = Math.min(26, 14 + lot.w * .3);
            if (lot.w >= 26 && r < .22) tower(row, lot, deep, false);
            else if (lot.w >= 26 && r < .4) tower(row, lot, deep, true);
            else prewar(row, lot, D, []);
          }
        } else {
          const L = lots(row, i => { const r = ctx.rnd(); return r < .35 ? 6 + ctx.rnd() * 1.5 : r < .85 ? 8 + ctx.rnd() * 5 : 16 + ctx.rnd() * 8; });
          for (const lot of L) {
            onLot(ctx, row, lot);
            if (lot.w < 7.6) brownstone(row, lot, D);
            else if (lot.w > 15) castIron(row, lot, D);
            else {
              const res = walkup(row, lot, D, []);
              // corner lots: windows on the cross street too
              if ((lot.first && row.expFirst) || (lot.last && row.expLast)) { const s = lot.first ? -1 : 1; onSide(ctx, row, lot, s, D); const sp2 = Object.assign({}, res.sp, { ground: res.sp.ground === shopGround ? shopGround : null }); if (!sp2.ground) sp2.floors = [{ h: res.sp.floors[0].h, win: [-.55, .55, .9, 2.65], dress: { sill: 1 } }].concat(res.sp.floors.slice(1)); classic(ctx, D - .6, 0, sp2, true); onLot(ctx, row, lot); }
            }
          }
        }
        // street furniture
        for (const s of slots(ctx, row, 26, 4.45, obst)) { const yaw = row.th; const k = ctx.rnd(); if (k < .4) putF(ctx, F.hydrant(), s.x, s.z, yaw); else if (k < .7) putF(ctx, F.newsbox(ctx.pick(['newsBlue', 'newsRed'])), s.x, s.z, yaw); else putF(ctx, F.trashNY(), s.x, s.z, yaw); }
      }
      // two subway entrances on avenue corners
      let sub = 0;
      for (const row of rows) {
        if (!row.avenue || sub >= 2 || ctx.rnd() < .5) continue;
        const u = row.L / 2 - 6, x = row.x + row.ux * u + row.nx * 3.6, z = row.z + row.uz * u + row.nz * 3.6;
        if (near(obst, x, z, 2.5)) continue; obst.push([x, z]); sub++;
        ctx.face(x, z, row.th);
        ctx.box('darkHole', -1.0, 1.0, .151, .16, -2.4, 0);
        const rp = ctx.railing(1.0, 'bars', 'subwayGreen'); ctx.run(rp, -1.05, 1.05, .15, -2.45); ctx.runOut(rp, -1.05, -2.45, 0, .15); ctx.runOut(rp, 1.05, -2.45, 0, .15);
        for (const s of [-1, 1]) { ctx.box('subwayGreen', s * 1.05 - .05, s * 1.05 + .05, .15, 2.4, -.05, .05); ctx.put(ctx.proto('globe', 'globe', g => { g.cyl(0, 0, .2, 0, .4, 8, true); }), s * 1.05, 2.4, 0, 1, 1, 1); }
      }
    },
  };
  // NY roof water tower and fire escapes
  function waterTower(ctx) {
    return ctx.proto('waterTower', 'tankWood', g => {
      for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) g.box(x - .1, x + .1, 0, 3.2, z - .1, z + .1, 'pyny');
      g.box(-1.7, 1.7, 3.0, 3.2, -1.7, 1.7, '');
      g.cyl(0, 0, 1.7, 3.2, 7.0, 12, false); g.cone(0, 0, 1.85, 7.0, 8.2, 12);
      for (const y of [3.9, 4.9, 5.9]) g.cyl(0, 0, 1.73, y, y + .06, 12, false);
    });
  }
  function fireEscape(ctx, h, top) {
    return ctx.proto('fireEsc_' + h + (top ? 't' : ''), 'iron', g => {
      const W = 2.5, dep = 1.0, rh = .95;
      g.box(-W, W, -.06, 0, .05, dep, '');                                  // grating platform
      for (const [a, b] of [[-W, W]]) { g.box(a, b, rh - .04, rh, dep - .03, dep, 'nxpx'); for (let x = a + .1; x < b; x += .15) g.quad([x - .008, 0, dep - .015], [x + .008, 0, dep - .015], [x + .008, rh, dep - .015], [x - .008, rh, dep - .015], [0, 0, 1]); }
      for (const s of [-1, 1]) { g.box(s * W - .02, s * W + .02, 0, rh, .05, dep, 'py'); }
      if (!top) { // stair to the next platform, along the facade
        const x0 = -1.6, x1 = 1.4, z = .55;
        g.beamXY(z - .32, [x0, 0], [x1, h], .04, .12); g.beamXY(z + .32, [x0, 0], [x1, h], .04, .12);
        const n = 11; for (let k = 1; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = h * k / n; g.box(x - .1, x + .1, y - .02, y, z - .3, z + .3, ''); }
        g.beamXY(z + .36, [x0, rh], [x1, h + rh], .03, .04);
      }
    });
  }
  function dropLadder(ctx) { return ctx.proto('dropLadder', 'iron', g => { for (const x of [-.22, .22]) g.box(x - .02, x + .02, -2.2, 0, .75, .79, ''); for (let y = -2.1; y < 0; y += .3) g.box(-.22, .22, y, y + .03, .75, .79, ''); }); }

  // ============================================================== BERLIN
  const BERLIN = {
    mats: {
      wallA: { t: 'plaster', c: 0xe8dcc0, tile: 3 }, wallB: { t: 'plaster', c: 0xd9b878, tile: 3 }, wallC: { t: 'plaster', c: 0xd4bfb4, tile: 3 }, wallD: { t: 'plaster', c: 0xc9d2bd, tile: 3 }, wallE: { t: 'plaster', c: 0xcfcfca, tile: 3 },
      fifA: { t: 'plaster', c: 0xddd3bd, tile: 3 }, fifB: { t: 'plaster', c: 0xb9b8b0, tile: 3 }, fifC: { t: 'plaster', c: 0xe0cf98, tile: 3 },
      trim: { t: 'plaster', c: 0xf2ece0, tile: 3 }, trimGrey: { t: 'plaster', c: 0xd8d6d0, tile: 3 }, base: { t: 'stone', c: 0xb9b2a4, tile: 2 },
      panel: { t: 'concrete', c: 0xd6cfc0, tile: 3 }, panelAccent: { t: 'concrete', c: 0x7f9bb0, tile: 3 }, panelAccent2: { t: 'concrete', c: 0xc98b5e, tile: 3 },
      white: { c: 0xebe8e2, r: .5 }, alu: { c: 0x9aa0a5, r: .4, m: .6 }, darkFrame: { c: 0x2c2f33, r: .5 }, iron: { c: 0x1d1f22, r: .45, m: .5, ds: true }, steel: { c: 0x60666c, r: .4, m: .6 },
      doorWood: { c: 0x5a3622, r: .55 }, doorGreen: { c: 0x2b4636, r: .5 }, roofZinc: { t: 'zinc', c: 0x7b8288, tile: 2, r: .5, m: .3, ds: true }, roofTile: { t: 'tiles', c: 0x8a4a35, tile: 2, r: .8, ds: true },
      brickC: { t: 'brick', c: 0xc09080, tile: 1.6 }, roof: { c: 0x2e3034, r: .95 },
      glass: { c: 0x1d2730, r: .06, m: .3 }, glassLit: { lit: true, c: 0x1d2730, r: .06, m: .3, e: 0xffc27a }, shopGlass: { lit: true, c: 0x26313a, r: .05, m: .2, e: 0xfff0d6 },
      awnRed: { c: 0x8e2a22, r: .9, ds: true }, awnGrey: { c: 0x4a4f55, r: .9, ds: true }, awnGreen: { c: 0x2f5d3a, r: .9, ds: true },
      signA: { c: 0x262a2f, r: .5 }, signB: { c: 0xe9e3d3, r: .6 }, signC: { c: 0xa8322a, r: .6 }, signD: { c: 0x2b5f8a, r: .6 },
      poster: { c: 0xd9cfb8, r: .8 }, darkGreen: { c: 0x23402f, r: .5 }, anthracite: { c: 0x34373b, r: .5 }, uSign: { c: 0x1f4fa8, r: .5 },
      pave: { t: 'pave_berlin', c: 0x9a9a9a, r: .9 }, granite: { t: 'stone', c: 0x9b9a98, tile: 2, r: .7 },
    },
    plan(ctx, rows, obst) {
      const F = furniture(ctx), walls = ['wallA', 'wallB', 'wallC', 'wallD', 'wallE'];
      const shopV = { frame: 'darkFrame', sign: ['signA', 'signB', 'signC', 'signD'], awning: ['awnRed', 'awnGrey', 'awnGreen'], awnChance: .35, pier: 'base', back: 'base', unitW: 6 };
      const altbau = (row, lot, D, sides) => {
        const wall = ctx.pick(walls), shop = ctx.rnd() < .55, erker = lot.w > 12 && ctx.rnd() < .45;
        const fl = [{ h: 4.0 },
          { h: 3.7, win: [-.62, .62, .55, 3.0], dress: { sill: 1, surround: 1, pediment: 'tri', apron: 1 }, bal: 'some', frame: 'casement' },
          { h: 3.5, win: [-.6, .6, .55, 2.85], dress: { sill: 1, surround: 1, pediment: 'seg' }, bal: 'some', frame: 'casement' },
          { h: 3.3, win: [-.58, .58, .55, 2.7], dress: { sill: 1, surround: 1, keystone: 1 }, bal: 'some', frame: 'casement' },
          { h: 3.1, win: [-.56, .56, .55, 2.5], dress: { sill: 1, surround: 1 }, frame: 'casement' }];
        const sp = { name: 'ab_' + wall + shop, bayW: 2.5, wall, trim: 'trim', frameMat: 'white', frame: 'casement', floors: fl, string: [0, 1], rail: 'wrought',
          balBays: (k, nb) => nb >= 5 && (k === 1 || k === nb - 2), balDepth: 1.0, balSlab: 'trim', cornice: { frieze: .7, size: 1.15, brackets: .8 },
          ground: shop ? { build: (c, w, y, H) => c.shopfront(-w / 2, w / 2, y, H, shopV) }
            : { build: (c, w, y, H, nb, bw, bayU, door) => {
              for (let k = 0; k < nb; k++) { const u = bayU(k);
                if (k === door) { const s = { bayW: 2.5, floorH: H, win: [-1.0, 1.0, .3, 3.6], arch: 1.0, wall: 'base' }; c.put(c.bay('abDoor', s), u, y, 0, bw / 2.5, 1, 1); c.put(c.door(ctx.pick(['doorWood', 'doorGreen']), 2.0, 2.5), u, y + .3, .001, bw / 2.5, 1, 1); c.put(c.glass(false), u, y + 2.8, -.23, 2.0 * bw / 2.5, .8, 1); c.put(c.dress('abDoor', s, { keystone: 1 }, 'trim'), u, y, 0, bw / 2.5, 1, 1); c.steps('base', u, 2.4, 2, .15, .3, 0, 0); }
                else c.window('abG' + wall, { bayW: 2.5, floorH: H, win: [-.6, .6, 1.1, 3.2], wall: 'base' }, u, y, bw / 2.5, 1, { frame: 'casement', frameMat: 'white', dress: { sill: 1 }, trim: 'trim' }); }
              // rusticated base: horizontal grooves on the piers between the openings
              for (let k = 0; k < nb; k++) { const u = bayU(k), half = (k === door ? 1.0 : .6) * bw / 2.5; for (const [a, b] of [[u - bw / 2, u - half], [u + half, u + bw / 2]]) c.groove('roof', a, b, y, H, .5); }
            } } };
        const top = height(sp); ctx.body(wall, lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        if (erker) { // two-storey-plus bay window in one bay, floors 1..3
          const nb = Math.max(1, Math.round(lot.w / 2.5)), bw = lot.w / nb, k = Math.floor(nb / 2) + (nb % 2 ? 0 : -1), u = -lot.w / 2 + bw * (k + .5), y0 = fl[0].h, y1 = y0 + fl[1].h + fl[2].h + fl[3].h, ew = Math.min(bw * 1.2, 3.2);
          ctx.box(wall, u - ew / 2, u + ew / 2, y0 - .3, y1, 0, .85); ctx.box('trim', u - ew / 2 - .08, u + ew / 2 + .08, y1, y1 + .25, -.02, .95);
          let y = y0; for (let i = 1; i <= 3; i++) { ctx.put(ctx.glass(ctx.rnd() < .3), u, y + .7, .851, ew * .6, fl[i].h - 1.3, 1); ctx.box('white', u - ew * .3, u + ew * .3, y + .62, y + .7, .85, .9); ctx.box('trim', u - ew / 2 - .05, u + ew / 2 + .05, y + fl[i].h - .15, y + fl[i].h, .85, .95); y += fl[i].h; }
        }
        roof(ctx, lot.w, D, top, 'mansard', { mat: ctx.rnd() < .5 ? 'roofZinc' : 'roofTile', wallMat: wall, h: 3.0, chimneys: true, bayW: 3.4 });
        for (const s of sides) { onSide(ctx, row, lot, s, D); classic(ctx, D - .6, 0, Object.assign({}, sp, { ground: shop ? sp.ground : { build: (c, w, y, H) => c.box('base', -w / 2, w / 2, y, y + H, -.02, .05) } }), true); onLot(ctx, row, lot); }
      };
      const fifties = (row, lot, D) => {
        const wall = ctx.pick(['fifA', 'fifB', 'fifC']), nfl = 5 + Math.floor(ctx.rnd() * 2);
        const fl = [{ h: 3.8 }]; for (let i = 1; i < nfl; i++) fl.push({ h: 2.9, win: [-.65, .65, .85, 2.25], dress: { sill: 1 }, frame: 'pvc' });
        const sp = { name: 'ff' + wall + nfl, bayW: 2.6, wall, trim: 'trimGrey', frameMat: 'darkFrame', frame: 'pvc', floors: fl, ground: { build: (c, w, y, H) => c.shopfront(-w / 2, w / 2, y, H, Object.assign({}, shopV, { pier: wall, back: wall })) } };
        const top = height(sp); ctx.body(wall, lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        ctx.box('trimGrey', -lot.w / 2, lot.w / 2, top, top + .25, -.02, .35);
      };
      for (const row of rows) {
        const D = 14, L = lots(row, i => 16 + ctx.rnd() * 9);
        for (const lot of L) {
          onLot(ctx, row, lot);
          const sides = []; if (row.expFirst && lot.first) sides.push(-1); if (row.expLast && lot.last) sides.push(1);
          if (!row.central && lot.w > 20 && ctx.rnd() < .12) panelBlock(ctx, row, lot, D, 'berlin');
          else if (ctx.rnd() < .2 && !sides.length) fifties(row, lot, D);
          else altbau(row, lot, D, sides);
        }
        // granite slab strip down the middle of the sidewalk ("Berliner Gehweg")
        ctx.face(row.x, row.z, row.th); ctx.box('granite', -row.L / 2 + .5, row.L / 2 - .5, .14, .156, 1.6, 3.4);
        for (const s of slots(ctx, row, 34, 4.4, obst)) { const k = ctx.rnd(); if (k < .3) putF(ctx, F.litfass(), s.x, s.z, row.th); else if (k < .75) { const bx = s.x, bz = s.z; for (let i = -1; i <= 1; i++) putF(ctx, F.bikeRack(), bx + row.ux * i * .9, bz + row.uz * i * .9, row.th + PI / 2); } else putF(ctx, F.uSign(), s.x, s.z, row.th); }
        for (const s of slots(ctx, row, 9, 4.8, obst, 1.0)) if (ctx.rnd() < .5) putF(ctx, F.bollard('anthracite'), s.x, s.z, 0);
      }
    },
  };

  // ============================================================== PARIS
  const PARIS = {
    mats: {
      stone: { t: 'stone', c: 0xd9ccb0, tile: 2, r: .8 }, stoneB: { t: 'stone', c: 0xcfc1a4, tile: 2, r: .8 }, trim: { t: 'stone', c: 0xe4d9c2, tile: 2, r: .75 },
      plasterA: { t: 'plaster', c: 0xeae3d4, tile: 3 }, plasterB: { t: 'plaster', c: 0xd9d4ca, tile: 3 }, plasterC: { t: 'plaster', c: 0xe8d7bd, tile: 3 },
      white: { c: 0xebe8e2, r: .5 }, iron: { c: 0x17191c, r: .45, m: .5, ds: true }, steel: { c: 0x5f656b, r: .4, m: .6 },
      zinc: { t: 'zinc', c: 0x86909a, tile: 2, r: .45, m: .35, ds: true }, brickC: { t: 'brick', c: 0xb06a50, tile: 1.6 }, roof: { c: 0x2e3034, r: .95 },
      shutterGrey: { c: 0x8f989c, r: .6 }, shutterBlue: { c: 0x5d7489, r: .6 }, shutterWhite: { c: 0xe3e0d6, r: .6 },
      doorGreen: { c: 0x1f3d33, r: .5 }, doorBlue: { c: 0x1f2f4a, r: .5 }, doorWood: { c: 0x5a3622, r: .55 },
      glass: { c: 0x1d2730, r: .06, m: .3 }, glassLit: { lit: true, c: 0x1d2730, r: .06, m: .3, e: 0xffc27a }, shopGlass: { lit: true, c: 0x26313a, r: .05, m: .2, e: 0xfff0d6 },
      awnRed: { c: 0x9b1f24, r: .9, ds: true }, awnGreen: { c: 0x1f4d37, r: .9, ds: true }, awnNavy: { c: 0x1c2a4a, r: .9, ds: true }, awnBordeaux: { c: 0x5e1a24, r: .9, ds: true },
      signGold: { c: 0x8a6b2a, r: .4, m: .5 }, signBlack: { c: 0x17181a, r: .5 }, signGreen: { c: 0x1f4a3a, r: .5 }, signRed: { c: 0x7a1d20, r: .5 },
      parisGreen: { c: 0x23463a, r: .5 }, parisBrown: { c: 0x3a2c25, r: .5 }, poster: { c: 0xe4d9bf, r: .8 }, rattan: { c: 0x9a6b3c, r: .8 }, metroSign: { c: 0xd8b21e, r: .5 },
      pave: { t: 'pave_paris', r: .95 },
    },
    plan(ctx, rows, obst) {
      const F = furniture(ctx);
      const cafe = { frame: 'signBlack', sign: ['signGold', 'signBlack', 'signGreen', 'signRed'], awning: ['awnRed', 'awnGreen', 'awnNavy', 'awnBordeaux'], awnChance: .85, pier: 'stone', back: 'stone', unitW: 7, signH: .7 };
      const haussmann = (row, lot, D, sides) => {
        const st = ctx.rnd() < .6 ? 'stone' : 'stoneB';
        const fl = [{ h: 6.6 },
          { h: 3.4, win: [-.6, .6, .1, 2.85], dress: { surround: 1, pediment: ctx.rnd() < .5 ? 'tri' : 'seg' }, bal: 'run', frame: 'french' },
          { h: 3.1, win: [-.58, .58, .1, 2.65], dress: { surround: 1, keystone: 1 }, bal: 'ette', frame: 'french' },
          { h: 3.0, win: [-.58, .58, .1, 2.55], dress: { surround: 1 }, bal: 'ette', frame: 'french' },
          { h: 2.9, win: [-.56, .56, .1, 2.45], dress: { surround: 1 }, bal: 'run', frame: 'french' }];
        const sp = { name: 'hm' + st, bayW: 2.6, wall: st, trim: 'trim', frameMat: 'white', frame: 'french', floors: fl, string: [0], rail: 'wrought', balDepth: .8, balSlab: 'trim',
          cornice: { frieze: .45, size: 1.0, brackets: 0 },
          ground: { build: (c, w, y, H, nb, bw, bayU, door) => {
            // rusticated ground floor + entresol: deep horizontal grooves, tall arched openings
            const isCafe = c.rnd() < .7;
            for (let k = 0; k < nb; k++) { const u = bayU(k);
              if (k === door) { // porte-cochère
                const s = { bayW: 2.6, floorH: H, win: [-1.25, 1.25, 0, 4.9], arch: 1.25, wall: st, recess: .5 }; c.put(c.bay('pcDoor', s), u, y, 0, bw / 2.6, 1, 1);
                c.put(c.door(c.pick(['doorGreen', 'doorBlue']), 2.5, 3.6), u, y, -.26, bw / 2.6, 1, 1); c.put(c.glass(false), u, y + 3.6, -.49, 2.5 * bw / 2.6, 1.3, 1);
                c.put(c.dress('pcDoor', s, { keystone: 1 }, 'trim'), u, y, 0, bw / 2.6, 1, 1);
              } else {
                const s = { bayW: 2.6, floorH: H, win: [-1.05, 1.05, 0, 4.4], arch: .55, wall: st, recess: .45 }; c.put(c.bay('hmShop', s), u, y, 0, bw / 2.6, 1, 1);
                c.put(c.flat('shopGlass', 'shopGlass'), u, y + .45, -.38, 2.1 * bw / 2.6, 3.95, 1); c.box('signBlack', u - 1.05 * bw / 2.6, u + 1.05 * bw / 2.6, y, y + .45, -.38, -.32);
                c.box(c.pick(cafe.sign), u - 1.05 * bw / 2.6, u + 1.05 * bw / 2.6, y + 2.9, y + 3.4, -.38, -.3);
                if (isCafe || c.rnd() < .5) c.put(c.awning(c.pick(cafe.awning)), u, y + 3.0, 0, 2.2 * bw / 2.6, 1, 1);
                const half = 1.05 * bw / 2.6; for (const [a, b] of [[u - bw / 2, u - half], [u + half, u + bw / 2]]) c.groove('roof', a, b, y, H, .45);
                if (isCafe && k % 2 === 0) { c.put(F.cafeTable()[0], u, .15, 1.1, 1, 1, 1); c.put(F.cafeChair()[0], u - .48, .15, 1.1, 1, 1, 1, PI / 2); c.put(F.cafeChair()[0], u + .48, .15, 1.1, 1, 1, 1, -PI / 2); }
              } }
          } } };
        const top = height(sp); ctx.body(st, lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        roof(ctx, lot.w, D, top, 'mansard', { mat: 'zinc', wallMat: st, dormerMat: st, h: 3.6, chimneys: true, bayW: 2.6 });
        for (const s of sides) { onSide(ctx, row, lot, s, D); classic(ctx, D - .6, 0, sp, true); onLot(ctx, row, lot); }
      };
      const faubourg = (row, lot, D) => {
        const wall = ctx.pick(['plasterA', 'plasterB', 'plasterC']), sh = ctx.pick(['shutterGrey', 'shutterBlue', 'shutterWhite']);
        const fl = [{ h: 4.0 }]; for (let i = 1; i < 5; i++) fl.push({ h: 2.9, win: [-.5, .5, .25, 2.35], dress: { sill: 1 }, bal: 'ette', frame: 'french' });
        const shutter = ctx.proto('shutter', sh, g => { g.quad([-.27, 0, .005], [.27, 0, .005], [.27, 2.15, .005], [-.27, 2.15, .005], [0, 0, 1]); for (let y = .08; y < 2.1; y += .12) g.quad([-.25, y, .045], [.25, y, .045], [.25, y + .1, .012], [-.25, y + .1, .012], [0, .3, .95]); g.box(-.27, -.24, 0, 2.15, 0, .05, 'nznx'); g.box(.24, .27, 0, 2.15, 0, .05, 'nzpx'); });
        const sp = { name: 'fb' + wall, bayW: 2.3, wall, trim: 'trim', frameMat: 'white', frame: 'french', floors: fl, rail: 'bars', cornice: { frieze: .3, size: .7, brackets: 0 },
          perWindow: (c, u, y, f, sx) => { c.put(shutter, u - (.5 * sx + .3), y + .22, 0, 1, 1, 1); c.put(shutter, u + (.5 * sx + .3), y + .22, 0, 1, 1, 1); },
          ground: { build: (c, w, y, H) => c.shopfront(-w / 2, w / 2, y, H, Object.assign({}, cafe, { pier: wall, back: wall, awnChance: .5 })) } };
        const top = height(sp); ctx.body(wall, lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        roof(ctx, lot.w, D, top, 'mansard', { mat: 'zinc', wallMat: wall, h: 2.6, chimneys: true, bayW: 2.3 });
      };
      for (const row of rows) {
        const D = 14, L = lots(row, i => 13 + ctx.rnd() * 10);
        for (const lot of L) {
          onLot(ctx, row, lot);
          const sides = []; if (row.expFirst && lot.first) sides.push(-1); if (row.expLast && lot.last) sides.push(1);
          if (!sides.length && lot.w < 17 && ctx.rnd() < .25) faubourg(row, lot, D); else haussmann(row, lot, D, sides);
        }
        // potelets along the kerb, the odd Morris column, a Métro sign
        for (const s of slots(ctx, row, 1.6, 4.75, obst, .9)) putF(ctx, F.potelet(), s.x, s.z, 0);
        for (const s of slots(ctx, row, 45, 4.2, obst, 2.0)) { if (ctx.rnd() < .7) putF(ctx, F.morris(), s.x, s.z, 0); else putF(ctx, F.metroSign(), s.x, s.z, row.th); }
      }
    },
  };

  // ============================================================== SOFIA
  const SOFIA = {
    mats: {
      ochre: { t: 'plaster', c: 0xd8b980, tile: 3 }, yellow: { t: 'plaster', c: 0xe3d3a0, tile: 3 }, pink: { t: 'plaster', c: 0xd6ae9e, tile: 3 }, grey: { t: 'plaster', c: 0xb7b2a8, tile: 3 }, cream: { t: 'plaster', c: 0xe0d4bc, tile: 3 }, dirty: { t: 'plaster', c: 0xa79c8a, tile: 3 },
      trim: { t: 'plaster', c: 0xeae3d3, tile: 3 }, base: { t: 'stone', c: 0x9f988b, tile: 2 },
      panel: { t: 'plaster', c: 0xaea594, tile: 3 }, panelB: { t: 'plaster', c: 0x9d978c, tile: 3 }, panelC: { t: 'plaster', c: 0xb59e8c, tile: 3 }, joint: { c: 0x4a463f, r: .9 },
      white: { c: 0xebe8e2, r: .45 }, pvcBrown: { c: 0x5b3b28, r: .5 }, alu: { c: 0x9aa0a5, r: .4, m: .6 }, woodOld: { c: 0x6e5a44, r: .7 },
      iron: { c: 0x2a2b2d, r: .5, m: .4, ds: true }, steel: { c: 0x6a7076, r: .4, m: .6 }, roof: { c: 0x3a3c40, r: .95 }, roofTile: { t: 'tiles', c: 0x96513a, tile: 2, r: .8, ds: true }, brickC: { t: 'brick', c: 0xb07a60, tile: 1.6 },
      glass: { c: 0x1d2730, r: .06, m: .3 }, glassLit: { lit: true, c: 0x1d2730, r: .06, m: .3, e: 0xffc27a }, shopGlass: { lit: true, c: 0x26313a, r: .05, m: .2, e: 0xfff0d6 },
      glassG: { c: 0x2a3a34, r: .08, m: .3 },
      ac: { c: 0xe6e6e2, r: .5 }, dish: { c: 0xdedcd6, r: .4, ds: true },
      awnRed: { c: 0x9a2a24, r: .9, ds: true }, awnBlue: { c: 0x234a80, r: .9, ds: true }, awnYellow: { c: 0xd8a21c, r: .9, ds: true },
      signA: { c: 0xc0241e, r: .6 }, signB: { c: 0x1d55a0, r: .6 }, signC: { c: 0xe6e0d0, r: .6 }, signD: { c: 0x2c8a4a, r: .6 }, signE: { c: 0xe0a020, r: .6 },
      kioskA: { c: 0xd7d3c8, r: .5 }, kioskB: { c: 0x2b5e9c, r: .5 }, binGreen: { c: 0x2d5a2e, r: .6 }, concretePole: { c: 0x9c9a94, r: .8 }, wire: { c: 0x151515, r: .6 },
      pave: { t: 'pave_sofia', c: 0xa8a6a0, r: .9 }, yellowBrick: { t: 'yellow_brick', tile: 2, r: .35, m: .05 },
    },
    plan(ctx, rows, obst, extra) {
      const F = furniture(ctx), walls = ['ochre', 'yellow', 'pink', 'grey', 'cream', 'dirty'];
      const shopV = { frame: 'alu', sign: ['signA', 'signB', 'signC', 'signD', 'signE'], awning: ['awnRed', 'awnBlue', 'awnYellow'], awnChance: .35, pier: 'base', back: 'base', unitW: 5.5 };
      const centre = (row, lot, D, sides) => {
        const wall = ctx.pick(walls), nfl = 4 + Math.floor(ctx.rnd() * 3), tiled = ctx.rnd() < .5;
        const fl = [{ h: 4.0 }];
        for (let i = 1; i < nfl; i++) fl.push({ h: 3.2, win: [-.58, .58, .9, 2.55], dress: i === 1 ? { sill: 1, surround: 1, lintel: .2 } : { sill: 1, surround: ctx.rnd() < .5 }, bal: 'some', frame: 'casement' });
        const frames = ['white', 'white', 'pvcBrown', 'woodOld', 'white'];
        const sp = { name: 'sc' + wall + nfl, bayW: 2.7, wall, trim: 'trim', frameMat: ctx.pick(frames), frame: 'casement', floors: fl, string: [0], rail: 'bars', balDepth: 1.1, balSlab: 'trim',
          balBays: (k, nb) => (k % 3) === 1, cornice: { frieze: .4, size: .9, brackets: ctx.rnd() < .4 ? .9 : 0 },
          perWindow: (c, u, y, f, sx, k) => { const r = c.rnd(); if (r < .28) c.put(acUnit(c), u + (c.rnd() - .5) * .8, y + .15, 0, 1, 1, 1); else if (r < .34) c.put(dish(c), u + .9, y + 2.3, 0, 1, 1, 1); },
          ground: { build: (c, w, y, H) => c.shopfront(-w / 2, w / 2, y, H, shopV) } };
        const top = height(sp); ctx.body(wall, lot.w, D, 0, top, 'roof'); classic(ctx, lot.w, 0, sp, false);
        if (tiled) roof(ctx, lot.w, D, top, 'pitched', { mat: 'roofTile', wallMat: wall, h: 3.0, dormers: true, chimneys: true });
        for (const s of sides) { onSide(ctx, row, lot, s, D); classic(ctx, D - .6, 0, sp, true); onLot(ctx, row, lot); }
      };
      for (const row of rows) {
        const D = 14;
        if (!row.central && ctx.rnd() < .7) {
          // panel-block district: one or two long blocks per row
          const L = lots(row, i => 36 + ctx.rnd() * 20);
          for (const lot of L) { onLot(ctx, row, lot); panelBlock(ctx, row, lot, D, 'sofia'); }
        } else {
          const L = lots(row, i => 12 + ctx.rnd() * 9);
          for (const lot of L) { onLot(ctx, row, lot); const sides = []; if (row.expFirst && lot.first) sides.push(-1); if (row.expLast && lot.last) sides.push(1); centre(row, lot, D, sides); }
        }
        for (const s of slots(ctx, row, 40, 4.0, obst, 2.2)) { const k = ctx.rnd(); if (k < .45) putF(ctx, F.kiosk(ctx.pick(['kioskA', 'kioskB'])), s.x, s.z, row.th); else putF(ctx, F.container(), s.x, s.z, row.th); }
      }
      // the yellow-paved boulevards through the centre, with trolleybus wires (polylines from the street network)
      for (const bv of (extra.boulevards || [])) {
        const P = bv.pts, half = bv.half;
        for (let i = 0; i < P.length - 1; i++) {
          const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < .01) continue;
          const yaw = Math.atan2(dx, dz), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
          ctx.putW(ctx.cube('yellowBrick'), mx, .028, mz, yaw, 2 * half - .2, .02, l + .3);
          for (const lat of [-2.05, -1.45, 1.45, 2.05]) ctx.putW(ctx.cube('wire'), mx + dz / l * -lat, 6.6, mz + dx / l * lat, yaw, .016, .02, l + .05);
        }
        let acc = 0;
        for (let i = 0; i < P.length - 1; i++) {
          const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); acc += l; if (acc < 32 || l < .01) continue; acc = 0;
          const rx = -dz / l, rz = dx / l;
          for (const sd of [-1, 1]) { const px = a[0] + rx * sd * (half + .8), pz = a[1] + rz * sd * (half + .8); if (!near(obst, px, pz, 1.2)) putF(ctx, F.pole('concretePole', 7.6), px, pz, 0); }
          ctx.putW(ctx.cube('wire'), a[0], 7.0, a[1], Math.atan2(rx, rz), .03, .03, 2 * (half + .8));
        }
      }
    },
  };
  function acUnit(ctx) { return ctx.proto('acUnit', 'ac', g => { g.box(-.4, .4, 0, .55, .02, .3, ''); g.box(-.42, .42, -.03, 0, 0, .3, 'py'); }); }
  function dish(ctx) { return ctx.proto('dish', 'dish', g => { const N = 8; for (let k = 0; k < N; k++) { const a = k / N * PI * 2, b = (k + 1) / N * PI * 2; g.tri([0, 0, .25], [Math.cos(a) * .32, Math.sin(a) * .32, .35], [Math.cos(b) * .32, Math.sin(b) * .32, .35], [0, 0, 1]); } g.box(-.02, .02, -.02, .02, 0, .5, ''); }); }

  // ============================================================== panel blocks (Sofia, East Berlin)
  // prefabricated slabs: 3.6 m panels, 2.8 m floors, every cell a window or a loggia (open or glazed in
  // by the residents, frames in mixed colours), air conditioners and satellite dishes, flat roof with
  // the lift motor room. Gable ends are blank panels.
  function panelBlock(ctx, row, lot, D, flavour) {
    const sof = flavour === 'sofia', pW = 3.6, fH = 2.8, nfl = sof ? 8 + Math.floor(ctx.rnd() * 7) : 10, wall = sof ? ctx.pick(['panel', 'panelB', 'panelC']) : 'panel';
    const w = lot.w, nb = Math.max(2, Math.round(w / pW)), bw = w / nb, sx = bw / pW, top = 3.4 + nfl * fH;
    ctx.body(wall, w, D, 0, top, 'roof');
    // ground floor: shops / entrances under a canopy
    ctx.box(sof ? 'base' : 'panel', -w / 2, w / 2, 0, 3.4, -.02, .04);
    const ent = []; for (let k = 1; k < nb; k += 4) ent.push(k);
    for (let k = 0; k < nb; k++) { const u = -w / 2 + bw * (k + .5);
      if (ent.includes(k)) { ctx.put(ctx.flat('glassE', 'glass'), u, .15, .05, 1.8, 2.4, 1); ctx.box('alu', u - .95, u + .95, 2.55, 2.65, .05, .1); ctx.box(wall, u - 1.6, u + 1.6, 2.8, 3.0, -.02, 1.6); ctx.steps(wall, u, 2.2, 1, .15, .4, 0, 0); }
      else if (ctx.rnd() < (sof ? .6 : .3)) { ctx.put(ctx.flat('shopGlass', 'shopGlass'), u, .4, .05, bw - .5, 2.4, 1); ctx.box(sof ? ctx.pick(['signA', 'signB', 'signC', 'signD', 'signE']) : 'panelAccent', u - bw / 2 + .2, u + bw / 2 - .2, 2.85, 3.3, .04, .14); }
      else ctx.put(ctx.glass(false), u, 1.2, .05, 1.4, 1.3, 1); }
    const winSp = { bayW: pW, floorH: fH, win: [-.75, .75, .85, 2.35], wall, recess: .14 };
    const loggiaSp = { bayW: pW, floorH: fH, win: [-1.55, 1.55, 0, 2.6], wall, recess: 1.2 };
    const frames = sof ? ['white', 'white', 'pvcBrown', 'alu', 'woodOld'] : ['white'];
    for (let f = 0; f < nfl; f++) {
      const y = 3.4 + f * fH;
      for (let k = 0; k < nb; k++) {
        const u = -w / 2 + bw * (k + .5), loggiaCol = (k % 3) === 1;
        if (loggiaCol) {
          ctx.put(ctx.bay('pLog' + wall, loggiaSp), u, y, 0, sx, 1, 1);
          // back wall of the loggia: balcony door + window
          ctx.put(ctx.flat('pLogBack', wall), u, y, -1.19, 3.1 * sx, 2.6, 1);
          ctx.put(ctx.glass(ctx.rnd() < .3), u - .6 * sx, y + .05, -1.18, .8, 2.1, 1); ctx.put(ctx.glass(ctx.rnd() < .3), u + .45 * sx, y + .9, -1.18, 1.2, 1.2, 1);
          const glazed = sof ? ctx.rnd() < .55 : ctx.rnd() < .15;
          ctx.box(sof ? wall : (ctx.rnd() < .5 ? 'panelAccent' : 'panelAccent2'), u - 1.55 * sx, u + 1.55 * sx, y, y + 1.05, -.02, .1);   // parapet panel
          if (glazed) { const fm = ctx.pick(frames); ctx.put(ctx.glass(ctx.rnd() < .25), u, y + 1.05, .02, 3.1 * sx, 1.45, 1); for (let m = -2; m <= 2; m++) ctx.box(fm, u + m * .77 * sx - .03, u + m * .77 * sx + .03, y + 1.05, y + 2.55, .02, .08); ctx.box(fm, u - 1.55 * sx, u + 1.55 * sx, y + 2.5, y + 2.6, .02, .08); }
        } else {
          const fm = ctx.pick(frames);
          ctx.window('pW' + wall, winSp, u, y, sx, 1, { frame: 'pvc', frameMat: fm, dress: { sill: 1 }, trim: 'steel' });
          if (sof && ctx.rnd() < .3) ctx.put(acUnit(ctx), u + (ctx.rnd() - .5) * 1.2, y + .2, 0, 1, 1, 1);
          if (sof && ctx.rnd() < .06) ctx.put(dish(ctx), u + 1.1, y + 2.0, 0, 1, 1, 1);
        }
      }
      ctx.box(sof ? 'joint' : 'panel', -w / 2, w / 2, y - .02, y + .02, -.02, .015);   // horizontal panel joint
    }
    for (let k = 0; k <= nb; k++) { const u = -w / 2 + bw * k; ctx.box(sof ? 'joint' : 'panel', u - .02, u + .02, 3.4, top, -.02, .015); }
    ctx.box(wall, -w / 2, w / 2, top, top + .7, -.02, .05);   // parapet
    ctx.box(wall, -3, 3, top, top + 3.2, -D / 2 - 2, -D / 2 + 2); // lift motor room
  }

  LR3D.CITIES = { ny: NY, berlin: BERLIN, paris: PARIS, sofia: SOFIA };
  // build one city: returns a THREE.Group (InstancedMeshes) plus a 'LR_paving' quad carrying the sidewalk material
  // rows: building-front runs from the town blocks (LRWORLD.townRows); extra: {boulevards}
  LR3D.buildCity = function (key, rows, brickTex, obstacles, extra) {
    const C = LR3D.CITIES[key], ctx = LR3D.context(key, C.mats, brickTex, 1000 + key.length * 77);
    const obst = (obstacles || []).slice();
    C.plan(ctx, rows, obst, extra || {});
    const g = ctx.finish();
    const pv = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ctx.mat('pave')); pv.name = 'LR_paving'; pv.position.set(0, -50, 0); g.add(pv);
    return g;
  };
})();

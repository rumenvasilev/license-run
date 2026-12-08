"""Render previews of the generated world (world/net.js + world/world3d.js + a town) in headless Chrome.

usage: python preview_world.py OUTDIR [city]     (city: berlin | paris | sofia | ny; same setup as run_export.py)
"""
import asyncio, base64, json, os, shutil, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
THREE = os.path.join(HERE, 'package')
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '/tmp/world_preview')
CITY = sys.argv[2] if len(sys.argv) > 2 else 'berlin'
read = lambda p: open(os.path.join(THREE, p), encoding='utf-8').read()

SETUP = r'''
(city) => {
  const L = window.__lr, scene = L.scene, T = THREE;
  const world = scene.children.find(o => o.isGroup && o.children.some(c => c.name === 'city'));
  world.visible = false;
  scene.traverse(o => { if (o.isMesh && o.parent === scene) o.visible = false; });
  const kids = world.children, ims = kids.filter(o => o.isInstancedMesh);
  const ground = kids.find(o => o.isMesh && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width === 5000);
  const townPlane = kids.find(o => o.isMesh && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width === 407);
  const block = kids.find(o => o.isMesh && o.geometry.type === 'ExtrudeGeometry');
  const poleIM = ims.find(o => o.geometry.type === 'CylinderGeometry'), headIM = ims.find(o => o.geometry.type === 'BoxGeometry' && o.geometry.parameters.width === .6);
  const glowIM = ims.find(o => o.geometry.type === 'PlaneGeometry' && o.material.map);
  const treeIMs = ims.filter(o => o.geometry.type === 'BufferGeometry'), trees = [];
  for (let i = 0; i + 1 < treeIMs.length && trees.length < 3; i += 2) { const a = treeIMs[i], b = treeIMs[i + 1]; const leaf = b.material.alphaTest > 0 ? b : a, trunk = leaf === a ? b : a; trees.push({ trunkGeo: trunk.geometry, trunkMat: trunk.material, leafGeo: leaf.geometry, leafMat: leaf.material }); }
  const ref = { grass: ground.material, asph: townPlane.material, side: block.material, poleGeo: poleIM.geometry, poleMat: poleIM.material, headGeo: headIM.geometry, headMat: headIM.material,
    glowGeo: glowIM.geometry, glowMat: glowIM.material, trees, SIGN: L.SIGN, CO: L.data.CO, darkMat: L.MAT.dark, signBack: L.MAT.signBack,
    signPoleGeo: h => new T.CylinderGeometry(.05, .05, h, 6), lightPoleGeo: new T.CylinderGeometry(.08, .08, 3.4, 6), lightHeadGeo: new T.BoxGeometry(.42, 1.2, .3), discGeo: new T.CircleGeometry(.14, 14) };
  const t0 = performance.now();
  const W = window.LRNET.build(city); window.__W = W;
  const t1 = performance.now();
  const wg = window.LRWORLD.build(W, ref); scene.add(wg);
  const t2 = performance.now();
  scene.add(window.LRWORLD.buildSigns(W, 'de', ref));
  // town (with world-space UVs baked like Unity does)
  const obst = []; { const m4 = new T.Matrix4(), p = new T.Vector3(); wg.children.forEach(o => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); if (Math.hypot(p.x, p.z) < 460) obst.push([p.x, p.z]); } }); }
  const rows = window.LRWORLD.townRows(W, 4.6, 14);
  const g = window.LR3D.buildCity(city, rows, kids.find(o => o.name === 'city').material[kids.find(o => o.name === 'city').material.length - 2].map, obst, { boulevards: window.LRWORLD.boulevards(W) });
  const holder = new T.Group(), m4 = new T.Matrix4(), nm = new T.Matrix3();
  for (const im of g.children.slice()) {
    if (!im.isInstancedMesh) continue;
    const wuv = im.material.userData.wuv; if (!wuv) { holder.add(im); continue; }
    const G = im.geometry, P = G.attributes.position, Nn = G.attributes.normal, I = G.index.array, n = P.count;
    const pos = new Float32Array(n * im.count * 3), nor = new Float32Array(n * im.count * 3), uv = new Float32Array(n * im.count * 2), idx = new Uint32Array(I.length * im.count), v = new T.Vector3(), w = new T.Vector3();
    for (let k = 0; k < im.count; k++) { im.getMatrixAt(k, m4); nm.getNormalMatrix(m4);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m4); w.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); const o = k * n + i; pos.set([v.x, v.y, v.z], o * 3); nor.set([w.x, w.y, w.z], o * 3);
        const ax = Math.abs(w.x), ay = Math.abs(w.y), az = Math.abs(w.z); uv.set(ay > .7 ? [v.x / wuv, v.z / wuv] : ax > az ? [v.z / wuv, v.y / wuv] : [v.x / wuv, v.y / wuv], o * 2); }
      for (let i = 0; i < I.length; i++) idx[k * I.length + i] = I[i] + k * n; }
    const BG = new T.BufferGeometry(); BG.setAttribute('position', new T.BufferAttribute(pos, 3)); BG.setAttribute('normal', new T.BufferAttribute(nor, 3)); BG.setAttribute('uv', new T.BufferAttribute(uv, 2)); BG.setIndex(new T.BufferAttribute(idx, 1));
    holder.add(new T.Mesh(BG, im.material));
  }
  holder.traverse(o => { if (o.material && o.material.name && o.material.name.startsWith('LR_lit')) o.material.emissiveIntensity = 0; });
  scene.add(holder);
  // views from the network
  const R = W.R, N = W.N, along = (r, s, back, up, side) => { const S = r.S; let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const p = r.pts[i], q = r.pts[Math.min(r.pts.length - 1, i + 5)], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l;
    const sx = -tz * (side || 0), sz = tx * (side || 0); return [p[0] - tx * back + sx, r.y[i] + up, p[1] - tz * back + sz, p[0] + tx * 60 + sx, r.y[Math.min(r.y.length - 1, i + 15)] + up * .6, p[1] + tz * 60 + sz]; };
  const tR = R.filter(r => r.kind === 'town' && N[r.a].town && N[r.b].town && r.len > 60);
  const rad = tR.filter(r => r.avenue).sort((a, b) => b.len - a.len)[0] || tR[0];
  const ring = tR.filter(r => !r.avenue && !r.rb).sort((a, b) => Math.hypot(N[a.a].x, N[a.a].z) - Math.hypot(N[b.a].x, N[b.a].z))[0] || tR[1];
  const country = R.filter(r => r.kind === 'country').sort((a, b) => b.len - a.len)[0];
  const bridgeR = R.find(r => r.kind === 'country' && r.br.length);
  const sb = R.filter(r => r.kind === 'mw' && r.cw === 'SB').sort((a, b) => b.len - a.len)[0];
  const ic = W.D.ICs[0];
  const br = bridgeR.br[0], bs = (br[0] + br[1]) / 2; let bi = 0; while (bi < bridgeR.S.length - 1 && bridgeR.S[bi] < bs) bi++;
  const bp = bridgeR.pts[bi], bq = bridgeR.pts[Math.min(bridgeR.pts.length - 1, bi + 3)], btx = bq[0] - bp[0], btz = bq[1] - bp[1], bl = Math.hypot(btx, btz);
  const jv = []; for (const n of N) { if (n.town || n.kind !== 'j' || !n.arms.some(a => W.edges[a.e].kind === 'over')) continue;
    for (const a of n.arms) { const e = W.edges[a.e]; if (e.kind === 'over') continue; const i = a.end === 0 ? Math.min(25, e.pts.length - 1) : Math.max(0, e.pts.length - 26); const p = e.pts[i];
      jv.push([p[0], e.ys[i] + 2.2, p[1], n.x, n.y + 1, n.z]); } }
  window.__views = [...jv.slice(0, 4), 
    along(rad, 30, 0, 1.6, 1.75),                              // town: driving out on a radial street
    along(rad, Math.max(0, rad.len - 45), 0, 1.6, 1.75),
    along(ring, ring.len * .4, 0, 1.6, 1.75),                  // town: ring street
    along(tR.filter(r => r.tags && r.tags.includes('edge')).concat(tR)[0], 40, 0, 1.6, 1.75),   // the town's edge street
    [0, 260, 520, 0, 0, 0],                                     // town from above
    [ic.x - 260, ic.ym + 90, ic.z + 260, ic.x, ic.ym, ic.z],    // interchange from above
    [bp[0] - btz / bl * 90, bridgeR.y[bi] + 6, bp[1] + btx / bl * 90, bp[0], bridgeR.y[bi] - 6, bp[1]],   // a bridge, side view
    along(country, country.len * .35, 0, 1.6, 1.75),           // country road
    along(sb, sb.len * .5, 0, 1.6, 1.75),                      // motorway
  ];
  return { netMs: Math.round(t1 - t0), worldMs: Math.round(t2 - t1), world: wg.userData.stats, town: g.userData.stats.tris, rows: rows.length };
}
'''

RENDER = r'''
(v) => {
  const scene = window.__lr.scene;
  const r = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  r.setSize(1280, 720); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = false;
  const cam = new THREE.PerspectiveCamera(62, 1280 / 720, .3, 6000); cam.position.set(v[0], v[1], v[2]); cam.lookAt(v[3], v[4], v[5]);
  scene.fog = null;
  r.render(scene, cam); const url = r.domElement.toDataURL('image/png'); r.dispose(); return url;
}
'''

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        exe = shutil.which('google-chrome')
        b = await p.chromium.launch(executable_path=exe, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']) if exe else await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 800, 'height': 600})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        async def route(r):
            u = r.request.url
            if 'three.min.js' in u: await r.fulfill(body=read('build/three.min.js'), content_type='application/javascript')
            elif 'RGBELoader' in u: await r.fulfill(body=read('examples/js/loaders/RGBELoader.js'), content_type='application/javascript')
            elif 'fonts.g' in u: await r.abort()
            else: await r.continue_()
        await pg.route('**/*', route)
        await pg.add_init_script("localStorage.setItem('lr-set',JSON.stringify({cc:'de',lang:'en',cls:'B',mode:'exam',time:'day',route:'mix'}))")
        await pg.goto('file://' + os.path.join(HERE, 'web', 'index.html'))
        await pg.wait_for_timeout(5000)
        await pg.evaluate("() => { for (const a of window.__lr.AI) { if (a.mesh) a.mesh.visible = false; } window.__lr.scene.traverse(o => { if (o.name && /veh|car|bus|truck|van|moto/i.test(o.name)) o.visible = false; }); }")
        for f in ['world/towns.js', 'world/net.js', 'world/world3d.js', 'city3d_core.js', 'city3d_cities.js']:
            await pg.add_script_tag(path=os.path.join(HERE, f))
        stats = await pg.evaluate(SETUP, CITY)
        print('stats', json.dumps(stats))
        views = await pg.evaluate('() => window.__views')
        if os.environ.get('LR_VIEWS'): views = json.loads(os.environ['LR_VIEWS'])   # custom cameras [x,y,z, tx,ty,tz]
        for i, v in enumerate(views):
            data = await pg.evaluate(RENDER, v)
            open(os.path.join(OUT, f'w_{i}.png'), 'wb').write(base64.b64decode(data.split(',')[1]))
        print('page errors:', errs[:5])
        await b.close()

asyncio.run(main())

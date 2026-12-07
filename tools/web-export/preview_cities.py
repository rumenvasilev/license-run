"""Render street-level previews of the 3D towns (city3d_core.js + city3d_cities.js) in headless Chrome.

usage: python preview_cities.py OUTDIR [ny berlin paris sofia]   (same setup as run_export.py)
Writes OUTDIR/<city>_<n>.png and prints each city's stats. Instanced parts with world-space UVs are
baked here the same way Unity's WorldView does it, so brick and stone tile at their real size.
"""
import asyncio, base64, json, os, shutil, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
THREE = os.path.join(HERE, 'package')
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '/tmp/cities_preview')
CITIES = sys.argv[2:] or ['ny', 'berlin', 'paris', 'sofia']
read = lambda p: open(os.path.join(THREE, p), encoding='utf-8').read()

VIEWS = [  # eye x,y,z, target x,y,z (roads on multiples of 100; buildings start 8.6 m from the road centre)
    [100, 1.6, 30, 100, 3, 70],        # driving north up an avenue
    [140, 1.6, 100, 180, 3, 100],      # driving east along a street
    [96, 1.8, 140, 111, 4, 150],       # across the avenue at a facade
    [126, 1.7, 103.5, 135, 2.6, 109],  # on the sidewalk, close to the fronts
    [200, 1.6, 160, 200, 2.5, 230],    # the centre boulevard (Sofia: yellow paving, trolley wires)
    [60, 40, -40, 200, 10, 150],       # high view over the town
]

JS = r'''
(key) => {
  const L = window.__lr, scene = L.scene, T = THREE;
  const world = scene.children.find(o => o.isGroup && o.children.some(c => c.name === 'city'));
  const city = world.getObjectByName('city'); city.visible = false;
  const old = world.getObjectByName('LR_preview'); if (old) world.remove(old);
  const brick = city.material[city.material.length - 2].map;
  const obst = []; const m4 = new T.Matrix4(), p = new T.Vector3();
  world.children.forEach(o => { if (o.isInstancedMesh && o !== city) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); if (p.x > -20 && p.x < 420 && p.z > -20 && p.z < 420) obst.push([p.x, p.z]); } });
  const g = window.LR3D.buildCity(key, window.__cityB, brick, obst);
  // sidewalk paving
  const pave = g.getObjectByName('LR_paving').material;
  window.__sideMats = window.__sideMats || [];
  world.traverse(o => { if (o.isMesh && o.geometry && o.geometry.type === 'ExtrudeGeometry') { if (!o.userData.orig) o.userData.orig = o.material; o.material = pave; } });
  // bake world-space UVs for wuv prototypes (as Unity does)
  const holder = new T.Group(); holder.name = 'LR_preview';
  const q = new T.Quaternion(), s = new T.Vector3(), nm = new T.Matrix3();
  for (const im of g.children.slice()) {
    if (!im.isInstancedMesh) continue;
    const wuv = im.material.userData.wuv;
    if (!wuv) { holder.add(im); continue; }
    const G = im.geometry, P = G.attributes.position, N = G.attributes.normal, I = G.index.array, n = P.count;
    const pos = new Float32Array(n * im.count * 3), nor = new Float32Array(n * im.count * 3), uv = new Float32Array(n * im.count * 2), idx = new Uint32Array(I.length * im.count);
    const v = new T.Vector3(), w = new T.Vector3();
    for (let k = 0; k < im.count; k++) {
      im.getMatrixAt(k, m4); nm.getNormalMatrix(m4);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m4); w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        const o = (k * n + i); pos.set([v.x, v.y, v.z], o * 3); nor.set([w.x, w.y, w.z], o * 3);
        const ax = Math.abs(w.x), ay = Math.abs(w.y), az = Math.abs(w.z);
        uv.set(ay > .7 ? [v.x / wuv, v.z / wuv] : ax > az ? [v.z / wuv, v.y / wuv] : [v.x / wuv, v.y / wuv], o * 2);
      }
      for (let i = 0; i < I.length; i++) idx[k * I.length + i] = I[i] + k * n;
    }
    const BG = new T.BufferGeometry(); BG.setAttribute('position', new T.BufferAttribute(pos, 3)); BG.setAttribute('normal', new T.BufferAttribute(nor, 3)); BG.setAttribute('uv', new T.BufferAttribute(uv, 2)); BG.setIndex(new T.BufferAttribute(idx, 1));
    holder.add(new T.Mesh(BG, im.material));
  }
  // day preview: night glow off
  holder.traverse(o => { if (o.material && o.material.name && o.material.name.startsWith('LR_lit')) o.material.emissiveIntensity = 0; });
  world.add(holder);
  return g.userData.stats;
}
'''

RENDER = r'''
(v) => {
  const scene = window.__lr.scene;
  const r = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  r.setSize(1280, 720); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true;
  const cam = new THREE.PerspectiveCamera(62, 1280 / 720, .1, 2500); cam.position.set(v[0], v[1], v[2]); cam.lookAt(v[3], v[4], v[5]);
  // keep AI cars out of the shot
  scene.traverse(o => { if (o.userData && o.userData.isVeh) o.visible = false; });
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
        # park the AI traffic far away so it doesn't block the views
        await pg.evaluate("() => { for (const a of window.__lr.AI) { if (a.mesh) a.mesh.visible = false; if (a.g) a.g.visible = false; } window.__lr.scene.traverse(o => { if (o.name && /veh|car|bus|truck|van|moto/i.test(o.name)) o.visible = false; }); }")
        await pg.add_script_tag(path=os.path.join(HERE, 'city3d_core.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'city3d_cities.js'))
        for key in CITIES:
            stats = await pg.evaluate(JS, key)
            print(key, json.dumps(stats))
            for i, v in enumerate(VIEWS):
                data = await pg.evaluate(RENDER, v)
                open(os.path.join(OUT, f'{key}_{i}.png'), 'wb').write(base64.b64decode(data.split(',')[1]))
        print('page errors:', errs[:5])
        await b.close()

asyncio.run(main())

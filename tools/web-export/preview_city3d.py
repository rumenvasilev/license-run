"""Render street-level previews of the 3D facades (city3d.js) in headless Chrome.

usage: python preview_city3d.py OUTDIR      (needs the same setup as run_export.py)
Writes OUTDIR/view_<n>.png and prints the generator's stats.
"""
import asyncio, base64, json, os, shutil, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
THREE = os.path.join(HERE, 'package')
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '/tmp/city3d_preview')
read = lambda p: open(os.path.join(THREE, p), encoding='utf-8').read()

# camera views: [eye x,y,z, target x,y,z] in web coordinates (blocks span 0..400, roads on multiples of 100)
VIEWS = json.loads(os.environ.get('LR_VIEWS', 'null') or 'null') or [
    [100, 1.6, 40, 100, 1.6, 75],     # driver's view down a street
    [96, 2.0, 50, 112, 4, 50],         # across the street at a facade
    [103, 1.7, 30, 109.4, 2.5, 35],    # close to the building line
]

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
        await pg.evaluate('() => { window.LR_NIGHT_PREVIEW = false; }')
        await pg.add_script_tag(path=os.path.join(HERE, 'city3d.js'))
        stats = await pg.evaluate('''() => {
          const scene = window.__lr.scene; const world = scene.children.find(o => o.isGroup && o.children.some(c => c.name === 'city'));
          const city = world.getObjectByName('city');
          const brick = city.material[7].map;
          city.visible = false;
          const g = window.LR_buildCity3D(window.__cityB, brick);
          world.add(g);
          window.__g = g;
          let verts = 0, tris = 0; g.children.forEach(m => { verts += m.geometry.attributes.position.count * m.count; tris += m.geometry.index.count / 3 * m.count; });
          // views in front of the first brownstone and townhouse without shops
          const views = [];
          for (const fi of [5, 2, 0]) { const bb = window.__cityB.find(x => x.fi === fi && !x.shop); if (!bb) continue;
            const c = Math.cos(bb.ry), s = Math.sin(bb.ry), W = (u, y, d) => { const lx = -u, lz = -bb.D / 2 - d; return [bb.cx + lx * c + lz * s, y, bb.cz - lx * s + lz * c]; };
            const e = W(-6, 1.7, 9), t = W(0, 2.5, 0); views.push([...e, ...t]); }
          window.__views = views;
          return Object.assign({ verts, tris }, g.userData.stats);
        }''')
        print('stats', json.dumps(stats))
        VIEWS[:] = VIEWS + await pg.evaluate('() => window.__views')
        if os.environ.get('LR_NIGHT'): await pg.evaluate('() => { const L = window.__lr; L.S.time = "night"; }')
        for i, v in enumerate(VIEWS):
            data = await pg.evaluate('''(v) => {
              const r = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
              r.setSize(1280, 720); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1;
              const scene = window.__lr.scene; r.shadowMap.enabled = true;
              const cam = new THREE.PerspectiveCamera(62, 1280 / 720, .1, 2500);
              cam.position.set(v[0], v[1], v[2]); cam.lookAt(v[3], v[4], v[5]);
              document.querySelectorAll('.hud,#hud,#menu,.menu').forEach(e => e.style.display = 'none');
              r.render(scene, cam);
              const url = r.domElement.toDataURL('image/png'); r.dispose(); return url;
            }''', v)
            open(os.path.join(OUT, f'view_{i}.png'), 'wb').write(base64.b64decode(data.split(',')[1]))
        print('page errors:', errs[:5])
        await b.close()

asyncio.run(main())

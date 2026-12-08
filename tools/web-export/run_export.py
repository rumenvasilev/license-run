"""Re-export the Unity assets from the original web version of Licence Run.

Loads web/index.html in headless Chrome, then writes glTF models, instance lists,
prototype geometry and the rules data into the Unity project's Resources folder.

Requirements: Python 3, `pip install playwright`, Google Chrome (or `playwright install chromium`),
and the three.js r128 npm package unpacked next to this script:  npm pack three@0.128.0 && tar xzf three-0.128.0.tgz
Usage:  python run_export.py [output_dir]   (default: ../../Assets/Resources)
"""
import asyncio, base64, json, os, shutil, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
THREE = os.path.join(HERE, 'package')
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'Assets', 'Resources'))

def read(p):
    return open(os.path.join(THREE, p), encoding='utf-8').read()

async def main():
    three = read('build/three.min.js')
    rgbe = read('examples/js/loaders/RGBELoader.js')
    async with async_playwright() as p:
        exe = shutil.which('google-chrome')
        b = await p.chromium.launch(executable_path=exe, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']) if exe else await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 800, 'height': 600})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        async def route(r):
            u = r.request.url
            if 'three.min.js' in u: await r.fulfill(body=three, content_type='application/javascript')
            elif 'RGBELoader' in u: await r.fulfill(body=rgbe, content_type='application/javascript')
            elif 'fonts.g' in u: await r.abort()
            else: await r.continue_()
        await pg.route('**/*', route)
        await pg.add_init_script("localStorage.setItem('lr-set',JSON.stringify({cc:'de',lang:'en',cls:'B',mode:'exam',time:'day',route:'mix'}))")
        await pg.goto('file://' + os.path.join(HERE, 'web', 'index.html'))
        await pg.wait_for_timeout(5000)
        await pg.add_script_tag(content=read('examples/js/exporters/GLTFExporter.js'))
        await pg.add_script_tag(content=read('examples/js/utils/BufferGeometryUtils.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'world', 'towns.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'world', 'net.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'world', 'world3d.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'city3d_core.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'city3d_cities.js'))
        await pg.add_script_tag(path=os.path.join(HERE, 'export.js'))
        res = await pg.evaluate('() => window.__export()')
        await b.close()
    models, data, ui = os.path.join(OUT, 'Models'), os.path.join(OUT, 'Data'), os.path.join(OUT, 'UI')
    for d in (models, data, ui): os.makedirs(d, exist_ok=True)
    for k, v in res.items():
        if k.startswith('network_'): json.dump(v, open(os.path.join(data, k + '.json'), 'w'), separators=(',', ':')); continue
        if k.startswith('instances_'): json.dump(v, open(os.path.join(data, k + '.json'), 'w'), separators=(',', ':')); continue
        if k.startswith('protoGeo_'): json.dump(v, open(os.path.join(data, 'protogeo_' + k[9:] + '.json'), 'w'), separators=(',', ':')); continue
        if k == 'worldStats': print('world:', v); continue
        if k == 'cityStats':
            for ck, cv in v.items(): print('town', ck, {x: cv[x] for x in ('protos', 'instances', 'tris', 'windows')})
            continue
        if k.startswith('cityData_'): json.dump(v, open(os.path.join(data, 'city_' + k[9:] + '.json'), 'w'), separators=(',', ':')); continue
        if k == 'vehMeta': json.dump(v, open(os.path.join(data, 'vehicles.json'), 'w'), indent=1)
        elif k == 'instances': json.dump(v, open(os.path.join(data, 'instances.json'), 'w'), separators=(',', ':'))
        elif k == 'protoGeo': json.dump(v, open(os.path.join(data, 'protogeo.json'), 'w'), separators=(',', ':'))
        elif k == 'data': json.dump(v, open(os.path.join(data, 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        elif k == 'glowTex': open(os.path.join(ui, 'glow.png'), 'wb').write(base64.b64decode(v.split(',')[1]))
        else: open(os.path.join(models, k + '.glb'), 'wb').write(base64.b64decode(v))
    print('exported to', OUT, '| page errors:', errs)

asyncio.run(main())

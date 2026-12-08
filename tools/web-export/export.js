// Runs inside the web game page (Licence Run) to export meshes for Unity.
window.__export = async function(){
  const L = window.__lr, THREE = window.THREE;
  const scene = L.scene;
  const out = {};
  const exp = new THREE.GLTFExporter();
  // GLTFExporter (r128) ignores group ranges on non-indexed geometry: every material would get the whole mesh.
  // Give such geometry a trivial index so each group becomes its own primitive.
  const indexGroups = obj => obj.traverse(o => { const g = o.isMesh && o.geometry; if (g && !g.index && g.groups && g.groups.length > 1) {
    const n = g.attributes.position.count, a = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); } });
  const toGLB = obj => { indexGroups(obj); return new Promise(res => exp.parse(obj, r => res(r), {binary:true, embedImages:true, maxTextureSize:2048, onlyVisible:false})); };
  const b64 = buf => { let s=''; const u=new Uint8Array(buf); for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); };
  const merge = gs => THREE.BufferGeometryUtils.mergeBufferGeometries(gs);
  // bake instanced meshes into plain meshes
  function bakeInstanced(root){
    const list=[]; root.traverse(o=>{ if(o.isInstancedMesh) list.push(o); });
    for(const im of list){
      const geos=[]; const m=new THREE.Matrix4();
      for(let i=0;i<im.count;i++){ im.getMatrixAt(i,m); const g=im.geometry.clone(); g.applyMatrix4(m); geos.push(g); }
      const CH=4000; const parent=im.parent; let k=0;
      for(let s=0;s<geos.length;s+=CH){
        const g=merge(geos.slice(s,s+CH)); if(!g) continue;
        const mesh=new THREE.Mesh(g, im.material); mesh.name=(im.name||'inst')+'_'+(k++); parent.add(mesh);
      }
      parent.remove(im);
    }
  }
  function spritesToPlaceholders(root, nameOf){
    const list=[]; root.traverse(o=>{ if(o.isSprite) list.push(o); });
    for(const sp of list){ const p=new THREE.Object3D(); p.name=nameOf(sp); p.position.copy(sp.position); p.scale.copy(sp.scale); sp.parent.add(p); sp.parent.remove(sp); }
  }
  // ---------- world: generated map (world/net.js) built with world/world3d.js ----------
  const world = scene.children.find(o=>o.isGroup && o.children.some(c=>c.name==='city'));
  const city = world.getObjectByName('city');
  const brickTex = city.material[city.material.length - 2].map;
  // borrow the original game's materials and models
  const kids = world.children;
  const ground = kids.find(o=>o.isMesh && o.geometry.type==='PlaneGeometry' && o.geometry.parameters.width===5000);
  const townPlane = kids.find(o=>o.isMesh && o.geometry.type==='PlaneGeometry' && o.geometry.parameters.width===407);
  const block = kids.find(o=>o.isMesh && o.geometry.type==='ExtrudeGeometry');
  const ims = kids.filter(o=>o.isInstancedMesh);
  const poleIM = ims.find(o=>o.geometry.type==='CylinderGeometry'), headIM = ims.find(o=>o.geometry.type==='BoxGeometry' && o.geometry.parameters.width===.6);
  const glowIM = ims.find(o=>o.geometry.type==='PlaneGeometry' && o.material.map);
  headIM.material.name='LR_lampHead'; glowIM.material.name='LR_glow';
  const treeIMs = ims.filter(o=>o.geometry.type==='BufferGeometry');
  const trees = []; for(let i=0;i+1<treeIMs.length && trees.length<3;i+=2){ const a=treeIMs[i], b2=treeIMs[i+1]; const leaf=b2.material.alphaTest>0?b2:a, trunk=leaf===a?b2:a; trees.push({trunkGeo:trunk.geometry, trunkMat:trunk.material, leafGeo:leaf.geometry, leafMat:leaf.material}); }
  const ref = { grass: ground.material, asph: townPlane.material, side: block.material, poleGeo: poleIM.geometry, poleMat: poleIM.material, headGeo: headIM.geometry, headMat: headIM.material,
    glowGeo: glowIM.geometry, glowMat: glowIM.material, trees, SIGN: L.SIGN, CO: L.data.CO, darkMat: L.MAT.dark, signBack: L.MAT.signBack,
    signPoleGeo: h => new THREE.CylinderGeometry(.05,.05,h,6), lightPoleGeo: new THREE.CylinderGeometry(.08,.08,3.4,6), lightHeadGeo: new THREE.BoxGeometry(.42,1.2,.3), discGeo: new THREE.CircleGeometry(.14,14) };
  // instanced meshes -> one prototype mesh + transform list (rebuilt in Unity)
  let pk=0;
  const toProtos = root => {
    const inst={}, protoGeo={}; const list=[]; root.traverse(o=>{ if(o.isInstancedMesh) list.push(o); });
    const m4=new THREE.Matrix4(), p=new THREE.Vector3(), q=new THREE.Quaternion(), sc=new THREE.Vector3(), eu=new THREE.Euler();
    for(const im of list){
      const name='proto_'+(im.name||'inst')+'_'+(pk++);
      const lst=[];
      for(let i=0;i<im.count;i++){ im.getMatrixAt(i,m4); m4.decompose(p,q,sc); eu.setFromQuaternion(q,'YXZ'); lst.push([+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3),+eu.y.toFixed(4),+sc.x.toFixed(3),+sc.y.toFixed(3),+sc.z.toFixed(3)]); }
      inst[name]=lst;
      { const g=im.geometry; const P=g.attributes.position, N=g.attributes.normal, UV=g.attributes.uv;
        const r=(v,k)=>Math.round(v*k)/k; const geo={p:[],n:[],uv:[],i:[]};
        for(let i=0;i<P.count;i++){ geo.p.push(r(P.getX(i),1e4),r(P.getY(i),1e4),r(P.getZ(i),1e4)); if(N) geo.n.push(r(N.getX(i),1e3),r(N.getY(i),1e3),r(N.getZ(i),1e3)); if(UV) geo.uv.push(r(UV.getX(i),1e4),r(UV.getY(i),1e4)); }
        if(g.index){ for(let i=0;i<g.index.count;i++) geo.i.push(g.index.getX(i)); } else { for(let i=0;i<P.count;i++) geo.i.push(i); }
        const grp = g.groups && g.groups.length ? g.groups.map(x=>[x.start,x.count,x.materialIndex]) : null; if(grp) geo.groups=grp;
        if(g.userData && g.userData.wuv) geo.wuv=g.userData.wuv;
        protoGeo[name]=geo; }
      const mesh=new THREE.Mesh(im.geometry, im.material); mesh.name=name; im.parent.add(mesh); im.parent.remove(im);
    }
    return {inst, protoGeo};
  };
  // ---------- one world per town: road network, landscape, buildings, signs ----------
  // the Netherlands (not in the web game): place-name sign H1 is blue with white letters (RVV 1990 / H01)
  ref.CO.nl = {i:3, town:'Kleinwaarde', ts:{bg:'#0e4c92', fg:'#ffffff', bd:'#ffffff'}, mw:'#1c5bb0', ra:false, zw:'ZONE'};
  ref.noTerrain = true;          // Unity builds the terrain from the heightfield in network_<town>.json
  out.cityStats = {}; out.worldStats = {};
  for(const key of ['ny','berlin','paris','sofia']){
    const W = window.LRNET.build(key);
    out['network_'+key] = window.LRNET.toJSON(W);
    const wc = window.LRWORLD.build(W, ref);
    out.worldStats[key] = wc.userData.stats;
    // trees and lamps in town are obstacles for street furniture
    const obst=[]; { const m4o=new THREE.Matrix4(), po=new THREE.Vector3(); wc.children.forEach(o=>{ if(o.isInstancedMesh) for(let i=0;i<o.count;i++){ o.getMatrixAt(i,m4o); po.setFromMatrixPosition(m4o); if(Math.hypot(po.x,po.z)<520) obst.push([po.x,po.z]); } }); }
    const wp = toProtos(wc);
    out['instances_'+key] = wp.inst; out['protoGeo_'+key] = wp.protoGeo;
    out['world_'+key] = b64(await toGLB(wc));
    const rows = window.LRWORLD.townRows(W, 4.6, 14), extra = { boulevards: window.LRWORLD.boulevards(W) };
    const g = window.LR3D.buildCity(key, rows, brickTex, obst, extra);
    out.cityStats[key] = g.userData.stats;
    const r = toProtos(g);
    out['city_'+key] = b64(await toGLB(g));
    out['cityData_'+key] = {geo: r.protoGeo, inst: r.inst};
    for(const cc of ['de','fr','bg','nl']){
      const sg = window.LRWORLD.buildSigns(W, cc, ref);
      L.linearize(sg);
      out['signs_'+key+'_'+cc] = b64(await toGLB(sg));
    }
  }
  // ---------- vehicles ----------
  const meta={};
  for(const type of ['car','van','truck','bus','moto']){
    const m=L.vehMesh(type,0xff00ff);
    m.tail.name='LR_tail'; m.iL.name='LR_indL'; m.iR.name='LR_indR';
    m.g.traverse(o=>{ if(o.isMesh){ const ms=Array.isArray(o.material)?o.material:[o.material]; for(const mt of ms){ if(mt.color && mt.color.r===1 && mt.color.g===0 && mt.color.b===1){ mt.name='LR_paint'; } } } });
    spritesToPlaceholders(m.g, sp=> sp.material===m.tailGlow ? 'LRG_tail' : 'LRG_head');
    m.g.traverse(o=>{ o.visible=true; });
    meta[type]={L:m.L,W:m.W};
    out['veh_'+type]=b64(await toGLB(m.g));
  }
  out.vehMeta = meta;
  // ---------- pedestrian ----------
  const pedG = scene.children.find(o=>o.isGroup && o.children.length===20 && o.children[0].children.length===3);
  const ped = pedG.children[0].clone(true); ped.visible=true; ped.position.set(0,0,0); ped.rotation.set(0,0,0);
  ped.children[0].material = ped.children[0].material.clone(); ped.children[0].material.name='LR_pedShirt';
  out.ped = b64(await toGLB(ped));
  // ---------- textures ----------
  out.glowTex = glowIM.material.map.image.toDataURL('image/png');
  out.data = L.data;
  return out;
};

// Licence Run — Apache License 2.0
// Loads the town (glTF models in Resources/Models), rebuilds instanced props, country signs and traffic lights.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace LicenceRun
{
    public class WorldView
    {
        GameObject worldRoot, signsRoot;
        readonly Dictionary<string, GameObject> vehPrefabs = new Dictionary<string, GameObject>();
        GameObject pedPrefab;
        public Texture2D glowTex;
        Material lampMat, glowMat;
        readonly List<Material> photoMats = new List<Material>();
        // window glass and shop interiors that glow at night (materials named LR_lit*), with their night colour
        readonly Dictionary<Material, Color> litMats = new Dictionary<Material, Color>();
        // the town (buildings + street furniture) is loaded per city: Models/city_<key> + Data/city_<key>
        GameObject cityRoot;
        string cityKey;
        readonly List<Mesh> cityMeshes = new List<Mesh>();
        readonly List<Material> cityLit = new List<Material>();
        readonly List<KeyValuePair<Renderer, int>> sidewalks = new List<KeyValuePair<Renderer, int>>();
        Material sidewalkOrig;
        bool nightNow;
        readonly List<GameObject> lampGlows = new List<GameObject>();
        readonly Dictionary<int, Material[]> discs = new Dictionary<int, Material[]>();
        readonly List<KeyValuePair<Node, int>> lightHeads = new List<KeyValuePair<Node, int>>();
        static readonly Color[] pedColors = { GameData.Hex(0x3355aa), GameData.Hex(0xaa3344), GameData.Hex(0x338855), GameData.Hex(0xccaa33), GameData.Hex(0x885599), GameData.Hex(0xdddddd) };

        public List<KeyValuePair<Node, int>> LightHeads { get { return lightHeads; } }

        public void Build()
        {
            glowTex = Resources.Load<Texture2D>("UI/glow");
            lampMat = MatUtil.Unlit(GameData.Hex(0xffd7a0));
            glowMat = MatUtil.Additive(glowTex, new Color(1f, .78f, .5f, 1f));
            foreach (var t in new[] { "car", "van", "truck", "bus", "moto" }) vehPrefabs[t] = Resources.Load<GameObject>("Models/veh_" + t);
            pedPrefab = Resources.Load<GameObject>("Models/ped");
        }

        // ---------- the world of one town: roads, landscape, trees and lamps (Models/world_<key>) ----------
        string worldKey;
        GameObject terrainRoot;
        readonly List<Mesh> worldMeshes = new List<Mesh>();
        public string WorldKey { get { return worldKey; } }

        public void LoadWorld(string key)
        {
            if (key == worldKey && worldRoot != null) return;
            // clear the previous world
            if (worldRoot != null) Object.Destroy(worldRoot);
            if (terrainRoot != null) Object.Destroy(terrainRoot);
            if (signsRoot != null) { Object.Destroy(signsRoot); signsRoot = null; signsKey = null; }
            if (cityRoot != null) { Object.Destroy(cityRoot); cityRoot = null; }
            cityKey = null;
            foreach (var m in worldMeshes) if (m != null) Object.Destroy(m);
            worldMeshes.Clear();
            foreach (var m in cityMeshes) if (m != null) Object.Destroy(m);
            cityMeshes.Clear();
            foreach (var ts in treeSets) if (ts.mesh != null) Object.Destroy(ts.mesh);
            treeSets.Clear(); treeTiles.Clear();
            litMats.Clear(); cityLit.Clear(); photoMats.Clear(); sidewalks.Clear(); lampGlows.Clear();
            discs.Clear(); lightHeads.Clear();
            worldKey = key;
            var prefab = Resources.Load<GameObject>("Models/world_" + key);
            if (prefab == null) { Debug.LogWarning("Licence Run: no world for " + key); prefab = Resources.Load<GameObject>("Models/world_berlin"); }
            worldRoot = Object.Instantiate(prefab);
            worldRoot.name = "World_" + key;
            MatUtil.ConvertTree(worldRoot);
            Material terrainMat = null;
            // material swaps for things that change between day and night
            foreach (var r in worldRoot.GetComponentsInChildren<Renderer>(true))
            {
                var ms = r.sharedMaterials;
                bool changed = false;
                for (int i = 0; i < ms.Length; i++)
                {
                    var m = ms[i];
                    if (terrainMat == null && MatUtil.Named(m, "LR_terrain")) terrainMat = m;
                    if (MatUtil.Named(m, "LR_lampHead")) { ms[i] = lampMat; changed = true; }
                    else if (MatUtil.Named(m, "LR_glow")) { ms[i] = glowMat; changed = true; }
                    else if (MatUtil.Named(m, "LR_sidewalk")) { sidewalks.Add(new KeyValuePair<Renderer, int>(r, i)); sidewalkOrig = m; }
                    else if (MatUtil.Named(m, "LR_lit"))
                    {
                        if (!litMats.ContainsKey(m)) litMats[m] = m.HasProperty("_EmissionColor") ? m.GetColor("_EmissionColor") : Color.white;
                    }
                    else if (MatUtil.Named(m, "LR_photo"))
                    {
                        var inst = new Material(m);
                        // the exporter wrote clamp-to-edge samplers for the facade photos, but their UVs tile (0..7)
                        foreach (var tp in new[] { "_BaseMap", "_EmissionMap" })
                        {
                            var tx = inst.HasProperty(tp) ? inst.GetTexture(tp) : null;
                            if (tx != null) tx.wrapMode = TextureWrapMode.Repeat;
                        }
                        photoMats.Add(inst);
                        ms[i] = inst; changed = true;
                    }
                }
                if (changed) r.sharedMaterials = ms;
            }
            BuildInstances(worldRoot, MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/protogeo_" + key).text)),
                MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/instances_" + key).text)), worldMeshes);
            BuildTerrain(terrainMat);
            SetNight(nightNow);
            Resources.UnloadUnusedAssets();
        }

        /// <summary>The landscape from the heightfield in the network data (10 m grid), in four strips.</summary>
        void BuildTerrain(Material mat)
        {
            terrainRoot = new GameObject("Terrain");
            if (Road.th == null || Road.tn < 2) return;
            if (mat == null) mat = MatUtil.Lit(GameData.Hex(0x6f7a3c));
            int n = Road.tn;
            float d = Road.td;
            System.Func<int, int, float> H = (i, j) => Road.th[Mathf.Clamp(j, 0, n - 1) * n + Mathf.Clamp(i, 0, n - 1)];
            int strips = 4, rowsPer = (n - 1 + strips - 1) / strips;
            for (int st = 0; st < strips; st++)
            {
                int j0 = st * rowsPer, j1 = Mathf.Min(n - 1, j0 + rowsPer);
                if (j1 <= j0) break;
                int rows = j1 - j0 + 1, nv = rows * n;
                var V = new Vector3[nv]; var N = new Vector3[nv]; var UV = new Vector2[nv];
                for (int j = j0; j <= j1; j++)
                    for (int i = 0; i < n; i++)
                    {
                        int k = (j - j0) * n + i;
                        float x = Road.tx0 + i * d, z = Road.tz0 + j * d;
                        V[k] = U.W(x, H(i, j), z);
                        float hx = (H(i + 1, j) - H(i - 1, j)) / (2 * d), hz = (H(i, j + 1) - H(i, j - 1)) / (2 * d);
                        // game normal (-hx, 1, -hz), mirrored into Unity space
                        N[k] = new Vector3(hx, 1, -hz).normalized;
                        UV[k] = new Vector2(x / 7f, z / 7f);
                    }
                var T = new int[(rows - 1) * (n - 1) * 6];
                int t = 0;
                for (int j = 0; j < rows - 1; j++)
                    for (int i = 0; i < n - 1; i++)
                    {
                        int a = j * n + i;
                        // the web quad (a, a+n, a+n+1, a+1), with the winding reversed for the mirror
                        T[t++] = a; T[t++] = a + n + 1; T[t++] = a + n;
                        T[t++] = a; T[t++] = a + 1; T[t++] = a + n + 1;
                    }
                var mesh = new Mesh { indexFormat = IndexFormat.UInt32, name = "Terrain" + st };
                mesh.vertices = V; mesh.normals = N; mesh.uv = UV; mesh.triangles = T;
                mesh.RecalculateBounds();
                mesh.UploadMeshData(true);
                worldMeshes.Add(mesh);
                var go = new GameObject("Terrain" + st);
                go.transform.SetParent(terrainRoot.transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = mesh;
                var mr = go.AddComponent<MeshRenderer>();
                mr.sharedMaterial = mat;
                mr.shadowCastingMode = ShadowCastingMode.Off;
            }
        }

        // ---------- town: buildings and street furniture for one city ----------
        public string CityKey { get { return cityKey; } }

        public void BuildCity(string key)
        {
            if (key == cityKey && cityRoot != null) return;
            if (cityRoot != null) Object.Destroy(cityRoot);
            foreach (var m in cityMeshes) if (m != null) Object.Destroy(m);
            cityMeshes.Clear();
            foreach (var m in cityLit) litMats.Remove(m);
            cityLit.Clear();
            cityKey = key;
            var prefab = Resources.Load<GameObject>("Models/city_" + key);
            var dataAsset = Resources.Load<TextAsset>("Data/city_" + key);
            if (prefab == null || dataAsset == null) { Debug.LogWarning("Licence Run: no town data for " + key); cityRoot = null; return; }
            cityRoot = Object.Instantiate(prefab);
            cityRoot.name = "Town_" + key;
            MatUtil.ConvertTree(cityRoot);
            Material paving = null;
            foreach (var r in cityRoot.GetComponentsInChildren<Renderer>(true))
            {
                if (r.gameObject.name.StartsWith("LR_paving", System.StringComparison.Ordinal) || (r.transform.parent != null && r.transform.parent.name.StartsWith("LR_paving", System.StringComparison.Ordinal)))
                { paving = r.sharedMaterial; r.gameObject.SetActive(false); continue; }
                foreach (var m in r.sharedMaterials)
                    if (MatUtil.Named(m, "LR_lit") && !litMats.ContainsKey(m))
                    {
                        litMats[m] = m.HasProperty("_EmissionColor") ? m.GetColor("_EmissionColor") : Color.white;
                        cityLit.Add(m);
                    }
            }
            // each town has its own sidewalk paving
            foreach (var kv in sidewalks)
            {
                var ms = kv.Key.sharedMaterials;
                ms[kv.Value] = paving != null ? paving : sidewalkOrig;
                kv.Key.sharedMaterials = ms;
            }
            var data = MiniJson.Obj(MiniJson.Parse(dataAsset.text));
            BuildInstances(cityRoot, MiniJson.Obj(data["geo"]), MiniJson.Obj(data["inst"]), cityMeshes);
            SetNight(nightNow);
            Resources.UnloadUnusedAssets();
        }

        // ---------- instanced props (road markings, lamps, trees, facade parts) ----------
        void BuildInstances(GameObject root, Dictionary<string, object> geo, Dictionary<string, object> inst, List<Mesh> made)
        {
            var protos = new List<Transform>();
            foreach (var t in root.GetComponentsInChildren<Transform>(true))
                if (t.name.StartsWith("proto_", System.StringComparison.Ordinal)) protos.Add(t);
            foreach (var pt in protos)
            {
                string key = pt.name;
                // glTFast may append a suffix to duplicate names; match the longest known key that prefixes the node name
                string match = null;
                foreach (var k in geo.Keys) if (key.StartsWith(k, System.StringComparison.Ordinal) && (match == null || k.Length > match.Length)) match = k;
                var rend = pt.GetComponentInChildren<Renderer>(true);
                if (match == null || rend == null || !inst.ContainsKey(match)) { pt.gameObject.SetActive(false); continue; }
                var mats = rend.sharedMaterials;
                var g = MiniJson.Obj(geo[match]);
                var list = MiniJson.Arr(inst[match]);
                var parent = new GameObject(match).transform;
                parent.SetParent(root.transform, false);
                bool isGlow = mats.Length > 0 && mats[0] == glowMat;
                bool tree = match.Contains("treeLeaves") || match.Contains("inst_trunk");
                if (tree) { BuildTrees(parent, g, list, mats[0], match.Contains("treeLeaves"), made); Object.Destroy(pt.gameObject); continue; }
                foreach (var mesh in Combine(g, list))
                {
                    var go = new GameObject("chunk");
                    go.transform.SetParent(parent, false);
                    go.AddComponent<MeshFilter>().sharedMesh = mesh;
                    var mr = go.AddComponent<MeshRenderer>();
                    mr.sharedMaterial = mats[0];
                    if (isGlow || mats[0] == lampMat) { mr.shadowCastingMode = ShadowCastingMode.Off; mr.receiveShadows = false; }
                    // facade trim, glass and doors are too small to need shadows of their own
                    else if (NoShadow(match)) mr.shadowCastingMode = ShadowCastingMode.Off;
                    mesh.UploadMeshData(true); // GPU copy only: the facades are large
                    if (made != null) made.Add(mesh);
                }
                if (isGlow) lampGlows.Add(parent.gameObject);
                Object.Destroy(pt.gameObject);
            }
        }

        // ---------- trees: drawn instanced in 250 m tiles near the camera, simple stand-ins further away ----------
        static Material farLeaf, farTrunk;
        const float TILE = 250f, NEAR = 430f;

        class TreeSet { public Mesh mesh; public Material mat; public bool shadows; }
        class TreeTile
        {
            public Vector3 c;
            public Bounds b;
            public bool near, init;
            public readonly List<int> set = new List<int>();
            public readonly List<Matrix4x4[]> mats = new List<Matrix4x4[]>();
            public readonly List<Renderer> far = new List<Renderer>();
        }
        readonly List<TreeSet> treeSets = new List<TreeSet>();
        readonly Dictionary<long, TreeTile> treeTiles = new Dictionary<long, TreeTile>();

        /// <summary>A prototype mesh from exported geometry, mirrored into Unity space.</summary>
        static Mesh ProtoMesh(Dictionary<string, object> g)
        {
            var P = MiniJson.Arr(g["p"]); var N = MiniJson.Arr(g["n"]); var UV = MiniJson.Arr(g["uv"]); var I = MiniJson.Arr(g["i"]);
            int nv = P.Count / 3;
            var v = new Vector3[nv]; var n = new Vector3[nv]; var uv = new Vector2[nv];
            for (int i = 0; i < nv; i++)
            {
                v[i] = new Vector3(-MiniJson.F(P[i * 3]), MiniJson.F(P[i * 3 + 1]), MiniJson.F(P[i * 3 + 2]));
                n[i] = N.Count > 0 ? new Vector3(-MiniJson.F(N[i * 3]), MiniJson.F(N[i * 3 + 1]), MiniJson.F(N[i * 3 + 2])) : Vector3.up;
                uv[i] = UV.Count > 0 ? new Vector2(MiniJson.F(UV[i * 2]), 1f - MiniJson.F(UV[i * 2 + 1])) : Vector2.zero;
            }
            var t = new int[I.Count];
            for (int i = 0; i + 2 < I.Count; i += 3)
            {
                t[i] = (int)MiniJson.F(I[i]); t[i + 1] = (int)MiniJson.F(I[i + 2]); t[i + 2] = (int)MiniJson.F(I[i + 1]);
            }
            var m = new Mesh();
            if (nv > 65000) m.indexFormat = IndexFormat.UInt32;
            m.vertices = v; m.normals = n; m.uv = uv; m.triangles = t;
            m.RecalculateBounds();
            return m;
        }

        void BuildTrees(Transform parent, Dictionary<string, object> g, List<object> list, Material mat, bool leaves, List<Mesh> made)
        {
            int si = treeSets.Count;
            var im = new Material(mat) { enableInstancing = true };
            treeSets.Add(new TreeSet { mesh = ProtoMesh(g), mat = im, shadows = leaves });
            var groups = new Dictionary<long, List<object>>();
            foreach (var o in list)
            {
                var it = MiniJson.Arr(o);
                long k = ((long)Mathf.FloorToInt(MiniJson.F(it[0]) / TILE) << 32) ^ (uint)Mathf.FloorToInt(MiniJson.F(it[2]) / TILE);
                List<object> l;
                if (!groups.TryGetValue(k, out l)) { l = new List<object>(); groups[k] = l; }
                l.Add(o);
            }
            // the simple stand-in: a six-sided double cone over the crown's bounds (or a thin trunk)
            var P = MiniJson.Arr(g["p"]);
            float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f, z0 = 1e9f, z1 = -1e9f;
            for (int i = 0; i < P.Count; i += 3)
            {
                float x = MiniJson.F(P[i]), y = MiniJson.F(P[i + 1]), z = MiniJson.F(P[i + 2]);
                x0 = Mathf.Min(x0, x); x1 = Mathf.Max(x1, x); y0 = Mathf.Min(y0, y); y1 = Mathf.Max(y1, y); z0 = Mathf.Min(z0, z); z1 = Mathf.Max(z1, z);
            }
            var low = LowTree(leaves, (x0 + x1) / 2, (z0 + z1) / 2, Mathf.Max(x1 - x0, z1 - z0) / 2 * (leaves ? .85f : 1f), y0, y1);
            var lowGeo = new Dictionary<string, object> { { "p", low[0] }, { "n", low[1] }, { "uv", new List<object>() }, { "i", low[2] } };
            if (farLeaf == null)
            {
                farLeaf = MatUtil.Lit(GameData.Hex(0x34502a));
                farTrunk = MatUtil.Lit(GameData.Hex(0x4a3b2c));
            }
            foreach (var kv in groups)
            {
                TreeTile tile;
                if (!treeTiles.TryGetValue(kv.Key, out tile)) { tile = new TreeTile(); treeTiles[kv.Key] = tile; }
                // instance matrices (game space -> Unity: mirror x, so the yaw turns the other way)
                var all = new List<Matrix4x4>();
                Vector3 mn = new Vector3(1e9f, 1e9f, 1e9f), mx = new Vector3(-1e9f, -1e9f, -1e9f);
                foreach (var o in kv.Value)
                {
                    var it = MiniJson.Arr(o);
                    var pos = U.W(MiniJson.F(it[0]), MiniJson.F(it[1]), MiniJson.F(it[2]));
                    all.Add(Matrix4x4.TRS(pos, Quaternion.Euler(0, -MiniJson.F(it[3]) * Mathf.Rad2Deg, 0), new Vector3(MiniJson.F(it[4]), MiniJson.F(it[5]), MiniJson.F(it[6]))));
                    mn = Vector3.Min(mn, pos); mx = Vector3.Max(mx, pos);
                }
                for (int s0 = 0; s0 < all.Count; s0 += 1000)
                {
                    tile.set.Add(si);
                    tile.mats.Add(all.GetRange(s0, Mathf.Min(1000, all.Count - s0)).ToArray());
                }
                var b = new Bounds((mn + mx) / 2, mx - mn + new Vector3(16, 40, 16));
                if (!tile.init) { tile.b = b; tile.init = true; } else tile.b.Encapsulate(b);
                tile.c = tile.b.center;
                // far stand-ins: static meshes, switched off while the tile is drawn in full
                foreach (var mesh in Combine(lowGeo, kv.Value))
                {
                    var go = new GameObject("trees_far");
                    go.transform.SetParent(parent, false);
                    go.AddComponent<MeshFilter>().sharedMesh = mesh;
                    var mr = go.AddComponent<MeshRenderer>();
                    mr.sharedMaterial = leaves ? farLeaf : farTrunk;
                    mr.shadowCastingMode = ShadowCastingMode.Off;
                    mesh.UploadMeshData(true);
                    if (made != null) made.Add(mesh);
                    tile.far.Add(mr);
                }
            }
        }

        /// <summary>Every frame: full trees (instanced) on the tiles near the camera, stand-ins elsewhere.</summary>
        public void DrawTrees(Vector3 cam)
        {
            foreach (var tile in treeTiles.Values)
            {
                float dx = tile.c.x - cam.x, dz = tile.c.z - cam.z;
                bool near = dx * dx + dz * dz < NEAR * NEAR;
                if (near != tile.near)
                {
                    tile.near = near;
                    foreach (var r in tile.far) if (r != null) r.enabled = !near;
                }
                if (!near) continue;
                for (int i = 0; i < tile.mats.Count; i++)
                {
                    var ts = treeSets[tile.set[i]];
                    var rp = new RenderParams(ts.mat)
                    {
                        worldBounds = tile.b,
                        shadowCastingMode = ts.shadows ? ShadowCastingMode.On : ShadowCastingMode.Off,
                        receiveShadows = true,
                        layer = 0
                    };
                    Graphics.RenderMeshInstanced(rp, ts.mesh, 0, tile.mats[i]);
                }
            }
        }

        /// <summary>Geometry lists (p, n, i) of a stand-in tree: a crown of two six-sided cones, or a thin trunk.</summary>
        static List<object>[] LowTree(bool crown, float cx, float cz, float r, float y0, float y1)
        {
            var p = new List<object>(); var n = new List<object>(); var idx = new List<object>();
            const int K = 6;
            float yMid = crown ? y0 + (y1 - y0) * .45f : y0, yTop = y1, yBot = crown ? y0 : y0;
            if (!crown) r = Mathf.Max(.12f, r * .25f);
            // ring + apex (+ bottom apex for the crown)
            for (int k = 0; k < K; k++)
            {
                float a = k * Mathf.PI * 2 / K, ca = Mathf.Cos(a), sa = Mathf.Sin(a);
                p.Add((double)(cx + ca * r)); p.Add((double)yMid); p.Add((double)(cz + sa * r));
                n.Add((double)ca); n.Add(0.0); n.Add((double)sa);
            }
            p.Add((double)cx); p.Add((double)yTop); p.Add((double)cz); n.Add(0.0); n.Add(1.0); n.Add(0.0);
            int top = K;
            int bot = -1;
            if (crown) { p.Add((double)cx); p.Add((double)yBot + (y1 - y0) * .1f); p.Add((double)cz); n.Add(0.0); n.Add(-1.0); n.Add(0.0); bot = K + 1; }
            for (int k = 0; k < K; k++)
            {
                int a = k, b = (k + 1) % K;
                idx.Add((double)a); idx.Add((double)top); idx.Add((double)b);
                if (bot >= 0) { idx.Add((double)a); idx.Add((double)b); idx.Add((double)bot); }
            }
            return new[] { p, n, idx };
        }

        // small facade and street parts: no shadows of their own (names: proto_c_<city>_<kind>_...)
        static readonly string[] noShadowKinds = { "frame", "glass", "glassLit", "glassE", "shopGlass", "dress", "door", "bracket", "rail", "grooves", "shutter", "acUnit", "dish", "potelet", "bollard", "globe", "pLogBack", "cafeChair", "cafeTable" };
        static bool NoShadow(string proto)
        {
            if (!proto.StartsWith("proto_c_", System.StringComparison.Ordinal)) return false;
            var parts = proto.Split('_');
            return parts.Length > 3 && System.Array.IndexOf(noShadowKinds, parts[3]) >= 0;
        }

        static IEnumerable<Mesh> Combine(Dictionary<string, object> g, List<object> list)
        {
            var P = MiniJson.Arr(g["p"]); var N = MiniJson.Arr(g["n"]); var UV = MiniJson.Arr(g["uv"]); var I = MiniJson.Arr(g["i"]);
            int nv = P.Count / 3;
            var pv = new Vector3[nv]; var pn = new Vector3[nv]; var pu = new Vector2[nv];
            for (int i = 0; i < nv; i++)
            {
                pv[i] = new Vector3(MiniJson.F(P[i * 3]), MiniJson.F(P[i * 3 + 1]), MiniJson.F(P[i * 3 + 2]));
                pn[i] = N.Count > 0 ? new Vector3(MiniJson.F(N[i * 3]), MiniJson.F(N[i * 3 + 1]), MiniJson.F(N[i * 3 + 2])) : Vector3.up;
                pu[i] = UV.Count > 0 ? new Vector2(MiniJson.F(UV[i * 2]), 1f - MiniJson.F(UV[i * 2 + 1])) : Vector2.zero;
            }
            var idx = new int[I.Count];
            for (int i = 0; i < I.Count; i++) idx[i] = (int)MiniJson.F(I[i]);
            // wuv > 0: texture coordinates from world position (metres per tile), so brick and stone keep
            // their true scale however far a facade part is stretched
            float wuv = g.ContainsKey("wuv") ? MiniJson.F(g["wuv"]) : 0f;
            int per = Mathf.Max(1, 120000 / Mathf.Max(1, nv));
            for (int start = 0; start < list.Count; start += per)
            {
                int cnt = Mathf.Min(per, list.Count - start);
                var V = new Vector3[nv * cnt]; var Nn = new Vector3[nv * cnt]; var Uv = new Vector2[nv * cnt]; var T = new int[idx.Length * cnt];
                for (int k = 0; k < cnt; k++)
                {
                    var it = MiniJson.Arr(list[start + k]);
                    float tx = MiniJson.F(it[0]), ty = MiniJson.F(it[1]), tz = MiniJson.F(it[2]), ry = MiniJson.F(it[3]);
                    float sx = MiniJson.F(it[4]), sy = MiniJson.F(it[5]), sz = MiniJson.F(it[6]);
                    float c = Mathf.Cos(ry), s = Mathf.Sin(ry);
                    int vo = k * nv;
                    for (int i = 0; i < nv; i++)
                    {
                        float x = pv[i].x * sx, y = pv[i].y * sy, z = pv[i].z * sz;
                        float rx = x * c + z * s, rz = -x * s + z * c;
                        V[vo + i] = new Vector3(-(rx + tx), y + ty, rz + tz);
                        float nx = pn[i].x * c + pn[i].z * s, nz = -pn[i].x * s + pn[i].z * c;
                        Nn[vo + i] = new Vector3(-nx, pn[i].y, nz);
                        if (wuv > 0)
                        {
                            float wx = rx + tx, wy = y + ty, wz = rz + tz;
                            float ax = Mathf.Abs(nx), ay = Mathf.Abs(pn[i].y), az = Mathf.Abs(nz);
                            Uv[vo + i] = ay > .7f ? new Vector2(wx, wz) / wuv : ax > az ? new Vector2(wz, wy) / wuv : new Vector2(wx, wy) / wuv;
                        }
                        else Uv[vo + i] = pu[i];
                    }
                    int to = k * idx.Length;
                    for (int i = 0; i < idx.Length; i += 3)
                    {
                        // mirrored into Unity's left-handed space: reverse the winding
                        T[to + i] = vo + idx[i];
                        T[to + i + 1] = vo + idx[i + 2];
                        T[to + i + 2] = vo + idx[i + 1];
                    }
                }
                var mesh = new Mesh { indexFormat = IndexFormat.UInt32 };
                mesh.vertices = V; mesh.normals = Nn; mesh.uv = Uv; mesh.triangles = T;
                mesh.RecalculateBounds();
                yield return mesh;
            }
        }

        // ---------- country signs and traffic lights ----------
        string signsKey;

        public void BuildSigns(string cc)
        {
            string sk = worldKey + "_" + cc;
            if (sk == signsKey && signsRoot != null) return;
            if (signsRoot != null) Object.Destroy(signsRoot);
            discs.Clear();
            lightHeads.Clear();
            var prefab = Resources.Load<GameObject>("Models/signs_" + sk);
            signsKey = sk;
            if (prefab == null) { Debug.LogWarning("Licence Run: no signs for " + sk); signsRoot = null; return; }
            signsRoot = Object.Instantiate(prefab);
            signsRoot.name = "Signs_" + sk;
            MatUtil.ConvertTree(signsRoot);
            foreach (var r in signsRoot.GetComponentsInChildren<Renderer>(true))
            {
                string nm = r.gameObject.name;
                if (!nm.StartsWith("LRL_", System.StringComparison.Ordinal) && r.transform.parent != null) nm = r.transform.parent.name;
                if (!nm.StartsWith("LRL_", System.StringComparison.Ordinal)) continue;
                var parts = nm.Split('_');
                if (parts.Length < 4) continue;
                int nid = int.Parse(parts[1]), d = int.Parse(parts[2]), k = int.Parse(parts[3]);
                int key = nid * 8 + d;
                Material[] arr;
                if (!discs.TryGetValue(key, out arr))
                {
                    arr = new Material[3];
                    discs[key] = arr;
                    lightHeads.Add(new KeyValuePair<Node, int>(Road.nodes[nid], d));
                }
                var m = MatUtil.Unlit(Color.black);
                arr[k] = m;
                r.sharedMaterial = m;
                r.shadowCastingMode = ShadowCastingMode.Off;
            }
        }

        public void UpdateLights(float simT)
        {
            foreach (var kv in discs)
            {
                var n = Road.nodes[kv.Key / 8];
                int d = kv.Key % 8;
                string st = Road.LightState(n, d, simT).st;
                var lm = kv.Value;
                if (lm[0] != null) lm[0].SetColor("_Color", st == "R" || st == "RY" ? GameData.Hex(0xff2a2a) : GameData.Hex(0x2a1010));
                if (lm[1] != null) lm[1].SetColor("_Color", st == "Y" || st == "RY" ? GameData.Hex(0xffb000) : GameData.Hex(0x2a2210));
                if (lm[2] != null) lm[2].SetColor("_Color", st == "G" ? GameData.Hex(0x2bff7a) : GameData.Hex(0x10241a));
            }
        }

        // ---------- day / night ----------
        public void SetNight(bool n)
        {
            foreach (var g in lampGlows) if (g != null) g.SetActive(n);
            lampMat.SetColor("_Color", n ? GameData.Hex(0xffd7a0) : GameData.Hex(0x9a9a9a));
            nightNow = n;
            foreach (var kv in litMats) MatUtil.SetEmission(kv.Key, n ? kv.Value : Color.black);
            foreach (var m in photoMats)
            {
                MatUtil.SetBase(m, n ? new Color(.3f, .3f, .3f, 1f) : Color.white);
                MatUtil.SetEmission(m, n ? Color.white : Color.black);
            }
            VehicleView.SetNightAll(n);
        }

        // ---------- vehicles and pedestrians ----------
        public VehicleView CreateVehicle(string type, Color paint)
        {
            GameObject prefab;
            if (!vehPrefabs.TryGetValue(type, out prefab) || prefab == null) prefab = vehPrefabs["car"];
            return new VehicleView(prefab, paint, glowTex);
        }

        public GameObject CreatePed()
        {
            var g = Object.Instantiate(pedPrefab);
            g.name = "Pedestrian";
            MatUtil.ConvertTree(g);
            var col = pedColors[Random.Range(0, pedColors.Length)];
            foreach (var r in g.GetComponentsInChildren<Renderer>(true))
            {
                var ms = r.sharedMaterials;
                for (int i = 0; i < ms.Length; i++)
                    if (MatUtil.Named(ms[i], "LR_pedShirt")) { ms[i] = new Material(ms[i]); MatUtil.SetBase(ms[i], col); }
                r.sharedMaterials = ms;
            }
            return g;
        }
    }
}

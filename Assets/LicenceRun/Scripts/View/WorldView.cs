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
            worldRoot = Object.Instantiate(Resources.Load<GameObject>("Models/world"));
            worldRoot.name = "World";
            MatUtil.ConvertTree(worldRoot);
            // material swaps for things that change between day and night
            foreach (var r in worldRoot.GetComponentsInChildren<Renderer>(true))
            {
                var ms = r.sharedMaterials;
                bool changed = false;
                for (int i = 0; i < ms.Length; i++)
                {
                    var m = ms[i];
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
            BuildInstances(worldRoot, MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/protogeo").text)),
                MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/instances").text)), null);
            foreach (var t in new[] { "car", "van", "truck", "bus", "moto" }) vehPrefabs[t] = Resources.Load<GameObject>("Models/veh_" + t);
            pedPrefab = Resources.Load<GameObject>("Models/ped");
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
        public void BuildSigns(string cc)
        {
            if (signsRoot != null) Object.Destroy(signsRoot);
            discs.Clear();
            lightHeads.Clear();
            signsRoot = Object.Instantiate(Resources.Load<GameObject>("Models/signs_" + cc));
            signsRoot.name = "Signs_" + cc;
            MatUtil.ConvertTree(signsRoot);
            foreach (var r in signsRoot.GetComponentsInChildren<Renderer>(true))
            {
                string nm = r.gameObject.name;
                if (!nm.StartsWith("LRL_", System.StringComparison.Ordinal) && r.transform.parent != null) nm = r.transform.parent.name;
                if (!nm.StartsWith("LRL_", System.StringComparison.Ordinal)) continue;
                var parts = nm.Split('_');
                if (parts.Length < 4) continue;
                int nid = int.Parse(parts[1]), d = int.Parse(parts[2]), k = int.Parse(parts[3]);
                int key = nid * 4 + d;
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
                var n = Road.nodes[kv.Key / 4];
                int d = kv.Key % 4;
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
            foreach (var g in lampGlows) g.SetActive(n);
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

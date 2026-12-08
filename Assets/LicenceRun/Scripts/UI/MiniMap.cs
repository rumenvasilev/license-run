// Licence Run — Apache License 2.0
// Top-down map drawn by a second orthographic camera into a render texture (layer 4 only).
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public class MiniMap
    {
        public const int Layer = 4;
        Camera cam;
        public RenderTexture rt;
        Transform root;
        Mesh routeMesh, dotMesh, arrowMesh;
        GameObject roadsNear, roadsFar;
        Transform arrow;
        Material routeMat, carMat, arrowMat, redM, ambM, grnM;
        readonly List<Transform> aiDots = new List<Transform>();
        readonly List<KeyValuePair<Transform, KeyValuePair<Node, int>>> lightDots = new List<KeyValuePair<Transform, KeyValuePair<Node, int>>>();
        public bool big;

        public void Build()
        {
            rt = new RenderTexture(512, 512, 16) { name = "MiniMapRT" };
            var go = new GameObject("MapCamera");
            cam = go.AddComponent<Camera>();
            cam.orthographic = true;
            cam.cullingMask = 1 << Layer;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(6 / 255f, 10 / 255f, 24 / 255f, 1f);
            cam.targetTexture = rt;
            cam.nearClipPlane = 1;
            cam.farClipPlane = 600;
            cam.transform.rotation = Quaternion.LookRotation(Vector3.down, new Vector3(0, 0, -1));
            root = new GameObject("MapGeometry").transform;
            BuildRoads();
            routeMat = MatUtil.MapColor(GameData.Hex(0xffb627));
            routeMesh = new Mesh { name = "Route" };
            Add("route", routeMesh, routeMat, 1);
            carMat = MatUtil.MapColor(GameData.Hex(0xc9d3f5));
            arrowMat = MatUtil.MapColor(GameData.Hex(0x4fd8ff));
            redM = MatUtil.MapColor(GameData.Hex(0xff3030));
            ambM = MatUtil.MapColor(GameData.Hex(0xffb000));
            grnM = MatUtil.MapColor(GameData.Hex(0x2bff7a));
            dotMesh = Disc(12);
            arrowMesh = new Mesh();
            arrowMesh.vertices = new[] { new Vector3(0, 0, -1.4f), new Vector3(-.9f, 0, 1), new Vector3(.9f, 0, 1) };
            arrowMesh.triangles = new[] { 0, 1, 2 };
            arrowMesh.RecalculateBounds();
            arrow = Add("you", arrowMesh, arrowMat, 3).transform;
        }

        GameObject townGo;

        /// <summary>The town and the roads of the current world (again after a change of town).</summary>
        public void Rebuild()
        {
            if (townGo != null) Object.Destroy(townGo);
            if (roadsNear != null) Object.Destroy(roadsNear);
            if (roadsFar != null) Object.Destroy(roadsFar);
            BuildRoads();
        }

        void BuildRoads()
        {
            var roadMat = MatUtil.MapColor(GameData.Hex(0x3b4670));
            var townMat = MatUtil.MapColor(GameData.Hex(0x1c2440));
            // the built-up area, then the roads (true width close up, widened on the whole-map view)
            var town = new List<Vector3>(); var tt = new List<int>();
            float cx = 0, cz = 0;
            for (int i = 0; i < Road.townX.Length; i++) { cx += Road.townX[i]; cz += Road.townZ[i]; }
            cx /= Mathf.Max(1, Road.townX.Length); cz /= Mathf.Max(1, Road.townX.Length);
            town.Add(U.W(cx, 0, cz));
            for (int i = 0; i < Road.townX.Length; i++) town.Add(U.W(Road.townX[i], 0, Road.townZ[i]));
            for (int i = 0; i < Road.townX.Length; i++) { tt.Add(0); tt.Add(1 + (i + 1) % Road.townX.Length); tt.Add(1 + i); }
            var tm = new Mesh(); tm.SetVertices(town); tm.SetTriangles(tt, 0); tm.RecalculateBounds();
            townGo = Add("town", tm, townMat, -1);
            roadsNear = new GameObject("roadsNear"); roadsNear.layer = Layer; roadsNear.transform.SetParent(root, false);
            roadsFar = new GameObject("roadsFar"); roadsFar.layer = Layer; roadsFar.transform.SetParent(root, false);
            foreach (var r in Road.roads)
            {
                var pts = new Vector2[r.px.Length];
                for (int i = 0; i < pts.Length; i++) pts[i] = new Vector2(r.px[i], r.pz[i]);
                float w = r.half * 2 + (r.kind == "mw" ? 1.5f : 0);
                Add("road", Strip(pts, w, true), roadMat, 0).transform.SetParent(roadsNear.transform, false);
                Add("road", Strip(pts, Mathf.Max(w, r.kind == "mw" ? 16 : r.kind == "town" ? 10 : 12), true), roadMat, 0).transform.SetParent(roadsFar.transform, false);
            }
            roadsFar.SetActive(big);
            roadsNear.SetActive(!big);
        }

        GameObject Add(string name, Mesh m, Material mat, int order)
        {
            var go = new GameObject(name);
            go.layer = Layer;
            go.transform.SetParent(root, false);
            go.AddComponent<MeshFilter>().sharedMesh = m;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.sortingOrder = order;
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            return go;
        }

        static Mesh Disc(int seg)
        {
            var m = new Mesh();
            var v = new Vector3[seg + 1];
            var t = new int[seg * 3];
            for (int i = 0; i < seg; i++)
            {
                float a = i * Mathf.PI * 2 / seg;
                v[i + 1] = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                t[i * 3] = 0; t[i * 3 + 1] = i + 1; t[i * 3 + 2] = (i + 1) % seg + 1;
            }
            m.vertices = v; m.triangles = t; m.RecalculateBounds();
            return m;
        }

        /// <summary>Thick polyline in game coordinates, with round-ish caps.</summary>
        static Mesh Strip(Vector2[] pts, float w, bool caps, Mesh into = null)
        {
            var m = into ?? new Mesh();
            m.Clear();
            var V = new List<Vector3>(); var T = new List<int>();
            float hw = w / 2;
            for (int i = 0; i < pts.Length - 1; i++)
            {
                var a = pts[i]; var b = pts[i + 1];
                var d = b - a; float l = d.magnitude; if (l < .001f) continue;
                d /= l;
                var n = new Vector2(-d.y, d.x) * hw;
                var ea = caps ? a - d * hw : a; var eb = caps ? b + d * hw : b;
                int o = V.Count;
                V.Add(U.W(ea.x + n.x, 0, ea.y + n.y)); V.Add(U.W(ea.x - n.x, 0, ea.y - n.y));
                V.Add(U.W(eb.x + n.x, 0, eb.y + n.y)); V.Add(U.W(eb.x - n.x, 0, eb.y - n.y));
                T.AddRange(new[] { o, o + 2, o + 1, o + 1, o + 2, o + 3 });
                // joint disc approximation: small square at the vertex
                if (!caps && i > 0)
                {
                    int q = V.Count;
                    V.Add(U.W(a.x - hw, 0, a.y - hw)); V.Add(U.W(a.x + hw, 0, a.y - hw)); V.Add(U.W(a.x - hw, 0, a.y + hw)); V.Add(U.W(a.x + hw, 0, a.y + hw));
                    T.AddRange(new[] { q, q + 1, q + 2, q + 1, q + 3, q + 2 });
                }
            }
            m.SetVertices(V); m.SetTriangles(T, 0); m.RecalculateBounds();
            return m;
        }

        public void SetLights(List<KeyValuePair<Node, int>> heads)
        {
            foreach (var d in lightDots) Object.Destroy(d.Key.gameObject);
            lightDots.Clear();
            foreach (var h in heads)
            {
                var go = Add("light", dotMesh, redM, 2);
                var n = h.Key; int d = h.Value;
                go.transform.position = U.W(n.x + n.adx[d] * (n.H + 2), 1, n.z + n.adz[d] * (n.H + 2));
                lightDots.Add(new KeyValuePair<Transform, KeyValuePair<Node, int>>(go.transform, h));
            }
        }

        public void Update(PlayerCar P, List<AICar> AI, Route route, float simT)
        {
            if (big) cam.transform.position = U.W(0, 200, 0);
            else cam.transform.position = U.W(P.x, 200, P.z);
            cam.orthographicSize = big ? 2080 : 210;
            if (roadsFar.activeSelf != big) { roadsFar.SetActive(big); roadsNear.SetActive(!big); }
            // route
            if (route != null && route.path.Count > 0)
            {
                Strip(RoutePoints(P, route), big ? 26 : 4.5f, false, routeMesh);
            }
            else routeMesh.Clear();
            // lights
            foreach (var d in lightDots)
            {
                string st = Road.LightState(d.Value.Key, d.Value.Value, simT).st;
                d.Key.GetComponent<MeshRenderer>().sharedMaterial = st == "G" ? grnM : st == "Y" ? ambM : redM;
                float r = big ? 16 : 2.4f;
                d.Key.localScale = new Vector3(r, 1, r);
            }
            // traffic
            while (aiDots.Count < AI.Count)
            {
                var go = Add("ai", MatUtil.Quad(), carMat, 2);
                go.transform.rotation = Quaternion.Euler(90, 0, 0);
                aiDots.Add(go.transform);
            }
            for (int i = 0; i < aiDots.Count; i++)
            {
                bool on = i < AI.Count;
                aiDots[i].gameObject.SetActive(on);
                if (!on) continue;
                float s = big ? 26 : 4;
                aiDots[i].position = U.W(AI[i].x, 2, AI[i].z);
                aiDots[i].localScale = new Vector3(s, s, 1);
            }
            float k = big ? 40 : 6;
            arrow.position = U.W(P.x, 3, P.z);
            arrow.rotation = U.Yaw(P.h + Mathf.PI);
            arrow.localScale = new Vector3(k, 1, k);
        }

        static readonly List<Vector2> rp = new List<Vector2>();

        static void AddEdge(Edge e, bool fwd, float s0, float s1)
        {
            // points of e from s0 to s1 (distances from e.a), every ~6 m
            int n = e.px.Length;
            if (fwd) { for (int i = 0; i < n; i += 3) if (e.S[i] > s0 && e.S[i] < s1) rp.Add(new Vector2(e.px[i], e.pz[i])); }
            else { for (int i = n - 1; i >= 0; i -= 3) if (e.S[i] > s0 && e.S[i] < s1) rp.Add(new Vector2(e.px[i], e.pz[i])); }
        }

        /// <summary>The route ahead along the roads: from the car to the destination.</summary>
        static Vector2[] RoutePoints(PlayerCar P, Route route)
        {
            rp.Clear();
            rp.Add(new Vector2(P.x, P.z));
            var path = route.path;
            if (P.e != null && P.inNode == null && path.Count > 0 && path[0] == P.headNode)
            {
                bool fwd = P.headNode == P.e.b;
                if (fwd) AddEdge(P.e, true, P.al, 1e9f); else AddEdge(P.e, false, -1, P.al);
            }
            for (int i = 0; i < path.Count; i++)
            {
                rp.Add(new Vector2(path[i].x, path[i].z));
                if (i + 1 >= path.Count) break;
                var e = Road.EdgeBetween(path[i], path[i + 1]);
                if (e != null) AddEdge(e, e.a == path[i], -1, 1e9f);
            }
            return rp.ToArray();
        }

        public void SetActive(bool on) { if (cam != null) cam.enabled = on; }
    }
}

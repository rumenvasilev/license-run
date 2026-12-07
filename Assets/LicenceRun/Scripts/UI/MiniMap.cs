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
            cam.farClipPlane = 400;
            cam.transform.rotation = Quaternion.LookRotation(Vector3.down, new Vector3(0, 0, -1));
            root = new GameObject("MapGeometry").transform;
            var roadMat = MatUtil.MapColor(GameData.Hex(0x3b4670));
            foreach (var e in Road.edges)
            {
                float w = e.half * 2;
                var q = Strip(new[] { new Vector2(e.a.x, e.a.z), new Vector2(e.b.x, e.b.z) }, w, true);
                Add("road", q, roadMat, 0);
            }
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
                go.transform.position = U.W(h.Key.x + Road.AV[h.Value, 0] * 10, 1, h.Key.z + Road.AV[h.Value, 1] * 10);
                lightDots.Add(new KeyValuePair<Transform, KeyValuePair<Node, int>>(go.transform, h));
            }
        }

        public void Update(PlayerCar P, List<AICar> AI, Route route, float simT)
        {
            float scale = big ? 1400f / 420f : 1f;
            if (big) cam.transform.position = U.W(200, 200, 200);
            else cam.transform.position = U.W(P.x, 200, P.z);
            cam.orthographicSize = big ? 700 : 210;
            // route
            if (route != null && route.path.Count > 0)
            {
                var pts = new Vector2[route.path.Count + 1];
                pts[0] = new Vector2(P.x, P.z);
                for (int i = 0; i < route.path.Count; i++) pts[i + 1] = new Vector2(route.path[i].x, route.path[i].z);
                Strip(pts, big ? 10 : 4.5f, false, routeMesh);
            }
            else routeMesh.Clear();
            // lights
            foreach (var d in lightDots)
            {
                string st = Road.LightState(d.Value.Key, d.Value.Value, simT).st;
                d.Key.GetComponent<MeshRenderer>().sharedMaterial = st == "G" ? grnM : st == "Y" ? ambM : redM;
                float r = big ? 6 : 2.4f;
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
                float s = big ? 9 : 4;
                aiDots[i].position = U.W(AI[i].x, 2, AI[i].z);
                aiDots[i].localScale = new Vector3(s, s, 1);
            }
            float k = big ? 14 : 6;
            arrow.position = U.W(P.x, 3, P.z);
            arrow.rotation = U.Yaw(P.h + Mathf.PI);
            arrow.localScale = new Vector3(k, 1, k);
        }

        public void SetActive(bool on) { if (cam != null) cam.enabled = on; }
    }
}

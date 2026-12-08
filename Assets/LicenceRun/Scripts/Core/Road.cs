// Licence Run — Apache License 2.0
// Road network (loaded from Resources/Data/network.json, made by tools/web-export/world/net.js),
// traffic-light timing, junction paths, right of way, the drivable surface and the terrain height.
// Game coordinates follow the original web game: x to the right, z "down" on the map, y up.
// The right of a heading (fx, fz) is (-fz, fx); lateral offsets are positive to the right.
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public class Node
    {
        public int id;
        public float x, z, y;
        public string kind;            // j (junction), bend, gate (town sign), merge, diverge, end (motorway begins)
        public bool town;
        public Edge[] arms;            // sorted by angle
        public int[] armEnd;           // 0: the edge starts here, 1: the edge ends here
        public float[] adx, adz;       // direction of each arm, pointing away from the node
        public string[] ctl;           // none, prio, yield, stop, light
        public int[] phase;            // traffic-light phase group of each arm
        public float H;                // radius of the junction area (edges start at this distance)
        public bool junction;
        public bool rb;                // on a roundabout (ring arms have ctl "prio")
        public int deg;
        public float lo;
    }

    public class Crossing
    {
        public Edge e;
        public float s, x, z, y, rx, rz, L, next;
        public List<Ped> peds = new List<Ped>();
    }

    public class Edge
    {
        public int id;
        public Node a, b;
        public float len, half, median;
        public string zone, kind;      // kind: town, country, over, mw, ramp
        public int lanes, posted;
        public bool oneway;
        public float[] px, pz, py, S;
        public readonly List<Vector2> br = new List<Vector2>();
        public List<Crossing> cross = new List<Crossing>();

        /// <summary>May traffic leave node n along this edge?</summary>
        public bool CanLeave(Node n) { return !oneway || a == n; }

        int Seg(float s)
        {
            int lo = 0, hi = S.Length - 2;
            if (s <= 0) return 0;
            if (s >= len) return hi;
            while (lo < hi)
            {
                int m = (lo + hi + 1) / 2;
                if (S[m] <= s) lo = m; else hi = m - 1;
            }
            return lo;
        }

        /// <summary>Point, height and unit tangent (a to b) at distance s from a.</summary>
        public void At(float s, out float x, out float z, out float y, out float tx, out float tz)
        {
            int i = Seg(s);
            float l = S[i + 1] - S[i];
            float t = l > 1e-5f ? U.Clamp((s - S[i]) / l, 0, 1) : 0;
            x = px[i] + (px[i + 1] - px[i]) * t;
            z = pz[i] + (pz[i + 1] - pz[i]) * t;
            y = py[i] + (py[i + 1] - py[i]) * t;
            float dx = px[i + 1] - px[i], dz = pz[i + 1] - pz[i], dl = U.Hypot(dx, dz);
            if (dl < 1e-5f) { tx = 0; tz = 1; } else { tx = dx / dl; tz = dz / dl; }
        }

        public float YAt(float s)
        {
            int i = Seg(s);
            float l = S[i + 1] - S[i];
            float t = l > 1e-5f ? U.Clamp((s - S[i]) / l, 0, 1) : 0;
            return py[i] + (py[i + 1] - py[i]) * t;
        }
    }

    /// <summary>A whole road from node centre to node centre, with its shoulders: the paved surface.</summary>
    public class RoadPoly
    {
        public int id;
        public string kind;
        public float half, sl, sr;
        public bool town;
        public float[] px, pz, py, S;
        public readonly List<Vector2> br = new List<Vector2>();
    }

    public class Block
    {
        public float[] kx, kz, wx, wz;
        public float x0, x1, z0, z1;
        public bool plaza;
        public int ring;
    }

    public struct LightSt { public string st; public float age; }

    public struct BPt { public float x, z, y, dx, dz; }

    public class Bez
    {
        public BPt p0, p2;
        public float cx, cz, len;
    }

    public struct EdgeHit { public Edge e; public float s, lat, y, d; }

    public static class Road
    {
        public const float LW = 3.5f;

        public static readonly List<Node> nodes = new List<Node>();
        public static readonly List<Edge> edges = new List<Edge>();
        public static readonly List<RoadPoly> roads = new List<RoadPoly>();
        public static readonly List<Block> blocks = new List<Block>();
        public static readonly List<Crossing> crossings = new List<Crossing>();
        public static readonly HashSet<int> LIGHTS = new HashSet<int>(), STOPS = new HashSet<int>();
        public static readonly Dictionary<string, List<List<int>>> routes = new Dictionary<string, List<List<int>>>();
        public static readonly List<int> starts = new List<int>();
        public static float[] townX, townZ;
        static float townR2;
        // terrain heightfield
        public static float tx0, tz0, td;
        public static int tn;
        public static float[] th;
        public static string key;
        // spatial hashes of polyline segments: code = index * 8192 + segment
        const float CELL = 16f;
        static readonly Dictionary<long, List<int>> edgeHash = new Dictionary<long, List<int>>(), roadHash = new Dictionary<long, List<int>>();


        // ---------------------------------------------------------------- loading
        static float[] Floats(object o)
        {
            var l = MiniJson.Arr(o);
            var r = new float[l.Count];
            for (int i = 0; i < l.Count; i++) r[i] = MiniJson.F(l[i]);
            return r;
        }

        static float[] Lengths(float[] px, float[] pz)
        {
            var S = new float[px.Length];
            for (int i = 1; i < px.Length; i++) S[i] = S[i - 1] + U.Hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]);
            return S;
        }

        static long Key(int cx, int cz) { return ((long)cx << 32) ^ (uint)cz; }

        static void HashSeg(Dictionary<long, List<int>> hash, int code, float ax, float az, float bx, float bz, float margin)
        {
            int cx0 = Mathf.FloorToInt((Mathf.Min(ax, bx) - margin) / CELL), cx1 = Mathf.FloorToInt((Mathf.Max(ax, bx) + margin) / CELL);
            int cz0 = Mathf.FloorToInt((Mathf.Min(az, bz) - margin) / CELL), cz1 = Mathf.FloorToInt((Mathf.Max(az, bz) + margin) / CELL);
            for (int i = cx0; i <= cx1; i++)
                for (int j = cz0; j <= cz1; j++)
                {
                    long k = Key(i, j);
                    List<int> l;
                    if (!hash.TryGetValue(k, out l)) { l = new List<int>(); hash[k] = l; }
                    l.Add(code);
                }
        }

        static List<int> Cell(Dictionary<long, List<int>> hash, float x, float z)
        {
            List<int> l;
            hash.TryGetValue(Key(Mathf.FloorToInt(x / CELL), Mathf.FloorToInt(z / CELL)), out l);
            return l;
        }

        /// <summary>Loads the road network of one town's world (Resources/Data/network_<key>).</summary>
        public static void Build(string townKey)
        {
            if (key == townKey && nodes.Count > 0) return;
            key = townKey;
            nodes.Clear(); edges.Clear(); roads.Clear(); blocks.Clear(); crossings.Clear();
            LIGHTS.Clear(); STOPS.Clear(); routes.Clear(); starts.Clear();
            edgeHash.Clear(); roadHash.Clear(); conflictCache.Clear();
            var asset = Resources.Load<TextAsset>("Data/network_" + townKey);
            if (asset == null) { Debug.LogWarning("Licence Run: no road network for " + townKey); asset = Resources.Load<TextAsset>("Data/network_berlin"); }
            var J = MiniJson.Obj(MiniJson.Parse(asset.text));
            foreach (var o in MiniJson.Arr(J["nodes"]))
            {
                var d = MiniJson.Obj(o);
                var n = new Node
                {
                    id = (int)MiniJson.F(d["id"]), x = MiniJson.F(d["x"]), z = MiniJson.F(d["z"]), y = MiniJson.F(d["y"]),
                    kind = MiniJson.S(d["kind"]), town = d["town"] is bool && (bool)d["town"], rb = d.ContainsKey("rb") && d["rb"] is bool && (bool)d["rb"],
                    H = MiniJson.F(d["H"]), lo = Random.value * 40f
                };
                n.junction = n.kind == "j";
                nodes.Add(n);
            }
            foreach (var o in MiniJson.Arr(J["edges"]))
            {
                var d = MiniJson.Obj(o);
                var e = new Edge
                {
                    id = (int)MiniJson.F(d["id"]), a = nodes[(int)MiniJson.F(d["a"])], b = nodes[(int)MiniJson.F(d["b"])],
                    zone = MiniJson.S(d["zone"]), kind = MiniJson.S(d["kind"]), lanes = (int)MiniJson.F(d["lanes"]),
                    oneway = d["oneway"] is bool && (bool)d["oneway"], median = MiniJson.F(d["median"]), posted = (int)MiniJson.F(d["posted"]), half = MiniJson.F(d["half"])
                };
                var p = Floats(d["p"]);
                int m = p.Length / 3;
                e.px = new float[m]; e.pz = new float[m]; e.py = new float[m];
                for (int i = 0; i < m; i++) { e.px[i] = p[i * 3]; e.pz[i] = p[i * 3 + 1]; e.py[i] = p[i * 3 + 2]; }
                e.S = Lengths(e.px, e.pz);
                e.len = e.S[m - 1];
                foreach (var bo in MiniJson.Arr(d["br"])) { var bb = MiniJson.Arr(bo); e.br.Add(new Vector2(MiniJson.F(bb[0]), MiniJson.F(bb[1]))); }
                foreach (var co in MiniJson.Arr(d["cross"]))
                {
                    float s = MiniJson.F(co), cx, cz, cy, ctx, ctz;
                    e.At(s, out cx, out cz, out cy, out ctx, out ctz);
                    var c = new Crossing { e = e, s = s, x = cx, z = cz, y = cy, rx = -ctz, rz = ctx, L = e.half + 1.8f, next = U.Rnd(1, 6) };
                    e.cross.Add(c);
                    crossings.Add(c);
                }
                for (int i = 0; i < m - 1; i++) HashSeg(edgeHash, e.id * 8192 + i, e.px[i], e.pz[i], e.px[i + 1], e.pz[i + 1], e.half + 9);
                edges.Add(e);
            }
            int ni = 0;
            foreach (var o in MiniJson.Arr(J["nodes"]))
            {
                var d = MiniJson.Obj(o);
                var n = nodes[ni++];
                var arms = MiniJson.Arr(d["arms"]);
                int k = arms.Count;
                n.deg = k;
                n.arms = new Edge[k]; n.armEnd = new int[k]; n.adx = new float[k]; n.adz = new float[k]; n.ctl = new string[k]; n.phase = new int[k];
                var ctl = MiniJson.Arr(d["ctl"]); var ph = MiniJson.Arr(d["phase"]);
                for (int i = 0; i < k; i++)
                {
                    var ar = MiniJson.Arr(arms[i]);
                    var e = edges[(int)MiniJson.F(ar[0])];
                    int end = (int)MiniJson.F(ar[1]);
                    n.arms[i] = e; n.armEnd[i] = end;
                    // direction away from the node: along the edge at its start, backwards at its end
                    float bx, bz, by, tx, tz;
                    if (end == 0) { e.At(0, out bx, out bz, out by, out tx, out tz); n.adx[i] = tx; n.adz[i] = tz; }
                    else { e.At(e.len, out bx, out bz, out by, out tx, out tz); n.adx[i] = -tx; n.adz[i] = -tz; }
                    n.ctl[i] = i < ctl.Count ? MiniJson.S(ctl[i]) : "none";
                    n.phase[i] = i < ph.Count ? (int)MiniJson.F(ph[i]) : 0;
                    if (n.ctl[i] == "light") LIGHTS.Add(n.id);
                    if (n.ctl[i] == "stop") STOPS.Add(n.id);
                }
            }
            foreach (var o in MiniJson.Arr(J["roads"]))
            {
                var d = MiniJson.Obj(o);
                var r = new RoadPoly { id = (int)MiniJson.F(d["id"]), kind = MiniJson.S(d["kind"]), half = MiniJson.F(d["half"]), sl = MiniJson.F(d["sl"]), sr = MiniJson.F(d["sr"]), town = d["town"] is bool && (bool)d["town"] };
                var p = Floats(d["p"]);
                int m = p.Length / 3;
                r.px = new float[m]; r.pz = new float[m]; r.py = new float[m];
                for (int i = 0; i < m; i++) { r.px[i] = p[i * 3]; r.pz[i] = p[i * 3 + 1]; r.py[i] = p[i * 3 + 2]; }
                r.S = Lengths(r.px, r.pz);
                foreach (var bo in MiniJson.Arr(d["br"])) { var bb = MiniJson.Arr(bo); r.br.Add(new Vector2(MiniJson.F(bb[0]), MiniJson.F(bb[1]))); }
                int idx = roads.Count;
                roads.Add(r);
                if (r.town) continue; // the town ground is paved anyway
                float mg = r.half + Mathf.Max(r.sl, r.sr) + 10;
                for (int i = 0; i < m - 1; i++) HashSeg(roadHash, idx * 8192 + i, r.px[i], r.pz[i], r.px[i + 1], r.pz[i + 1], mg);
            }
            foreach (var o in MiniJson.Arr(J["blocks"]))
            {
                var d = MiniJson.Obj(o);
                var bl = new Block { plaza = d["plaza"] is bool && (bool)d["plaza"], ring = d.ContainsKey("ring") && d["ring"] != null ? (int)MiniJson.F(d["ring"]) : 1 };
                var k = Floats(d["k"]); var w = Floats(d["w"]);
                bl.kx = new float[k.Length / 2]; bl.kz = new float[k.Length / 2];
                bl.x0 = bl.z0 = 1e9f; bl.x1 = bl.z1 = -1e9f;
                for (int i = 0; i < bl.kx.Length; i++)
                {
                    bl.kx[i] = k[i * 2]; bl.kz[i] = k[i * 2 + 1];
                    bl.x0 = Mathf.Min(bl.x0, bl.kx[i]); bl.x1 = Mathf.Max(bl.x1, bl.kx[i]); bl.z0 = Mathf.Min(bl.z0, bl.kz[i]); bl.z1 = Mathf.Max(bl.z1, bl.kz[i]);
                }
                bl.wx = new float[w.Length / 2]; bl.wz = new float[w.Length / 2];
                for (int i = 0; i < bl.wx.Length; i++) { bl.wx[i] = w[i * 2]; bl.wz[i] = w[i * 2 + 1]; }
                blocks.Add(bl);
            }
            var tw = Floats(J["town"]);
            townX = new float[tw.Length / 2]; townZ = new float[tw.Length / 2];
            float mr = 0;
            for (int i = 0; i < townX.Length; i++) { townX[i] = tw[i * 2]; townZ[i] = tw[i * 2 + 1]; mr = Mathf.Max(mr, townX[i] * townX[i] + townZ[i] * townZ[i]); }
            townR2 = mr;
            var T = MiniJson.Obj(J["terrain"]);
            tx0 = MiniJson.F(T["x0"]); tz0 = MiniJson.F(T["z0"]); td = MiniJson.F(T["d"]); tn = (int)MiniJson.F(T["n"]);
            th = Floats(T["h"]);
            var R = MiniJson.Obj(J["routes"]);
            foreach (var kv in R)
            {
                var list = new List<List<int>>();
                foreach (var ro in MiniJson.Arr(kv.Value)) { var ids = new List<int>(); foreach (var v in MiniJson.Arr(ro)) ids.Add((int)MiniJson.F(v)); list.Add(ids); }
                routes[kv.Key] = list;
            }
            foreach (var v in MiniJson.Arr(J["starts"])) starts.Add((int)MiniJson.F(v));
        }

        // ---------------------------------------------------------------- topology
        public static Node Other(Edge e, Node n) { return e.a == n ? e.b : e.a; }

        /// <summary>Arm of n carrying edge e (-1 if e does not touch n).</summary>
        public static int ArmOfEdge(Node n, Edge e)
        {
            for (int d = 0; d < n.deg; d++) if (n.arms[d] == e) return d;
            return -1;
        }

        /// <summary>Arm of n leading to (or coming from) neighbour m; prefers an arm that may be used in that direction.</summary>
        public static int ArmOf(Node n, Node m) { return ArmTo(n, m); }

        public static int ArmTo(Node n, Node m)
        {
            int any = -1;
            for (int d = 0; d < n.deg; d++)
            {
                var e = n.arms[d];
                if (Other(e, n) != m) continue;
                if (e.CanLeave(n)) return d;
                if (any < 0) any = d;
            }
            return any;
        }

        public static int ArmFrom(Node n, Node m)
        {
            int any = -1;
            for (int d = 0; d < n.deg; d++)
            {
                var e = n.arms[d];
                if (Other(e, n) != m) continue;
                if (e.CanLeave(m)) return d;
                if (any < 0) any = d;
            }
            return any;
        }

        public static Edge EdgeBetween(Node n, Node m)
        {
            int d = ArmTo(n, m);
            return d < 0 ? null : n.arms[d];
        }

        /// <summary>Signed turn angle (radians, + = right) from entering on arm a to leaving on arm b.</summary>
        public static float TurnAngle(Node n, int a, int b)
        {
            float ix = -n.adx[a], iz = -n.adz[a], ox = n.adx[b], oz = n.adz[b];
            float cross = ix * oz - iz * ox, dot = ix * ox + iz * oz;
            return Mathf.Atan2(cross, dot);
        }

        /// <summary>S straight, R right, L left, U u-turn.</summary>
        public static string TurnOf(Node n, int a, int b)
        {
            if (a < 0 || b < 0) return "S";
            if (a == b) return "U";
            // roundabout: entering and going round need no indicator; leaving it is a right turn
            if (n.rb) return n.ctl[b] == "prio" ? "S" : "R";
            float t = TurnAngle(n, a, b);
            float at = Mathf.Abs(t);
            if (at < .5f) return "S";
            if (at > 2.7f) return "U";
            return t > 0 ? "R" : "L";
        }

        /// <summary>Is arm o on the right of a driver approaching on arm a?</summary>
        public static bool IsRightOf(Node n, int a, int o)
        {
            if (a == o) return false;
            float ix = -n.adx[a], iz = -n.adz[a];
            float cross = ix * n.adz[o] - iz * n.adx[o];
            return cross > .5f;
        }

        public static bool IsOpp(Node n, int a, int o)
        {
            if (a == o) return false;
            return n.adx[a] * n.adx[o] + n.adz[a] * n.adz[o] < -.8f;
        }

        /// <summary>The arm a driver on arm a leaves by when going straight on (or the gentlest turn).</summary>
        public static int StraightOut(Node n, int a)
        {
            int best = -1; float ba = 9;
            for (int d = 0; d < n.deg; d++)
            {
                if (d == a || !n.arms[d].CanLeave(n)) continue;
                float t = Mathf.Abs(TurnAngle(n, a, d));
                if (t < ba) { ba = t; best = d; }
            }
            return best;
        }

        /// <summary>The exit matching an indicator (L / R), or straight on.</summary>
        public static int OutFor(Node n, int a, string ind)
        {
            if (ind == "L" || ind == "R")
            {
                int best = -1; float ba = 9;
                for (int d = 0; d < n.deg; d++)
                {
                    if (d == a || !n.arms[d].CanLeave(n)) continue;
                    if (TurnOf(n, a, d) != ind) continue;
                    float t = Mathf.Abs(Mathf.Abs(TurnAngle(n, a, d)) - Mathf.PI / 2);
                    if (t < ba) { ba = t; best = d; }
                }
                if (best >= 0) return best;
            }
            return StraightOut(n, a);
        }

        /// <summary>Speed limit in km/h for a class on an edge; null = no limit.</summary>
        public static int? LimitFor(Edge e, string cls)
        {
            var L = S.Co.lim[cls];
            int? b = e.zone == "u" ? L.u : e.zone == "z30" ? Mathf.Min(30, L.u) : e.zone == "r" ? L.r : GameData.MotorwayLimit(S.Co, cls, S.Night);
            if (e.posted > 0) b = b == null ? e.posted : Mathf.Min(b.Value, e.posted);
            return b;
        }

        public static LightSt LightState(Node n, int arm, float tm)
        {
            float ra = S.Co.ra ? 1.2f : 0f, Gt = 12, Y = 3, AR = 2, half = ra + Gt + Y + AR, cyc = 2 * half;
            float t0 = Mod(tm + n.lo, cyc);
            int ph = n.phase != null && arm >= 0 && arm < n.phase.Length ? n.phase[arm] : arm % 2;
            float l = ph == 0 ? t0 : Mod(t0 + half, cyc);
            if (l < ra) return new LightSt { st = "RY", age = l };
            l -= ra;
            if (l < Gt) return new LightSt { st = "G", age = l };
            l -= Gt;
            if (l < Y) return new LightSt { st = "Y", age = l };
            return new LightSt { st = "R", age = l - Y };
        }

        static float Mod(float a, float m) { float r = a % m; return r < 0 ? r + m : r; }

        // Lane 0 is the right-hand (driving) lane, lane 1 the next one to the left (overtaking lane on the
        // motorway). Lateral offsets grow to the right of the direction of travel. A one-way carriageway is
        // centred on its polyline; a two-way road has its lanes to the right of the centre line.
        public static float LaneLat(Edge e, int lane)
        {
            if (e.oneway) return ((e.lanes - 1) * .5f - lane) * LW;
            return e.median / 2 + (e.lanes - 1 - lane + .5f) * LW;
        }

        public static int LaneAt(Edge e, float lat)
        {
            int l = e.oneway ? Mathf.RoundToInt((e.lanes - 1) * .5f - lat / LW) : Mathf.RoundToInt(e.lanes - .5f - (lat - e.median / 2) / LW);
            return Mathf.Clamp(l, 0, Mathf.Max(0, e.lanes - 1));
        }

        /// <summary>Point at the node boundary on an arm, on the incoming (outg=false) or outgoing lane.</summary>
        public static BPt Bnd(Node n, int arm, bool outg, int lane)
        {
            var e = n.arms[arm];
            float x, z, y, tx, tz;
            e.At(n.armEnd[arm] == 0 ? 0 : e.len, out x, out z, out y, out tx, out tz);
            float vx = n.adx[arm], vz = n.adz[arm];
            float dx = outg ? vx : -vx, dz = outg ? vz : -vz;
            float L = LaneLat(e, Mathf.Clamp(lane, 0, Mathf.Max(0, e.lanes - 1)));
            float rx = -dz, rz = dx;
            return new BPt { x = x + rx * L, z = z + rz * L, y = y, dx = dx, dz = dz };
        }

        public static Bez MakeBez(Node n, int inA, int outA, int laneIn, int laneOut)
        {
            var p0 = Bnd(n, inA, false, laneIn);
            var p2 = Bnd(n, outA, true, laneOut);
            float cx, cz;
            // control point: where the two tangents meet (if they meet ahead of both ends), else the midpoint
            float det = p0.dx * p2.dz - p0.dz * p2.dx;
            float qx = p2.x - p0.x, qz = p2.z - p0.z;
            if (Mathf.Abs(det) > .08f)
            {
                float t = (qx * p2.dz - qz * p2.dx) / det, u = (qx * p0.dz - qz * p0.dx) / det;
                if (t > 0 && u < 0) { cx = p0.x + p0.dx * t; cz = p0.z + p0.dz * t; }
                else { cx = (p0.x + p2.x) / 2; cz = (p0.z + p2.z) / 2; }
            }
            else { cx = (p0.x + p2.x) / 2; cz = (p0.z + p2.z) / 2; }
            float len = 0, px = p0.x, pz = p0.z;
            for (int i = 1; i <= 12; i++)
            {
                float uu = i / 12f, a = (1 - uu) * (1 - uu), b = 2 * uu * (1 - uu), cc = uu * uu;
                float x = a * p0.x + b * cx + cc * p2.x, z = a * p0.z + b * cz + cc * p2.z;
                len += U.Hypot(x - px, z - pz);
                px = x; pz = z;
            }
            return new Bez { p0 = p0, p2 = p2, cx = cx, cz = cz, len = Mathf.Max(len, .5f) };
        }

        public static BPt BezAt(Bez B, float u)
        {
            float a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
            float x = a * B.p0.x + b * B.cx + c * B.p2.x, z = a * B.p0.z + b * B.cz + c * B.p2.z;
            float dx = 2 * (1 - u) * (B.cx - B.p0.x) + 2 * u * (B.p2.x - B.cx), dz = 2 * (1 - u) * (B.cz - B.p0.z) + 2 * u * (B.p2.z - B.cz);
            float l = U.Hypot(dx, dz);
            if (l < 1e-5f) { dx = B.p2.x - B.p0.x; dz = B.p2.z - B.p0.z; l = U.Hypot(dx, dz); if (l < 1e-5f) l = 1; }
            return new BPt { x = x, z = z, y = B.p0.y + (B.p2.y - B.p0.y) * u, dx = dx / l, dz = dz / l };
        }

        public static readonly Dictionary<string, bool> conflictCache = new Dictionary<string, bool>();

        public static int FixOut(Node n, int a, int o)
        {
            if (o >= 0 && o < n.deg && o != a) return o;
            int s = StraightOut(n, a);
            return s >= 0 ? s : a;
        }

        public static bool Conflict(Node n, int a1, int o1, int a2, int o2)
        {
            if (a1 < 0 || a2 < 0 || a1 >= n.deg || a2 >= n.deg) return false;
            o1 = FixOut(n, a1, o1);
            o2 = FixOut(n, a2, o2);
            if (a1 == a2) return false;
            if (o1 == o2) return true;
            string k = n.id + ":" + a1 + "," + o1 + "," + a2 + "," + o2;
            bool hit;
            if (conflictCache.TryGetValue(k, out hit)) return hit;
            var B1 = MakeBez(n, a1, o1, 0, 0);
            var B2 = MakeBez(n, a2, o2, 0, 0);
            hit = false;
            for (int i = 0; i <= 14 && !hit; i++)
            {
                var p = BezAt(B1, i / 14f);
                for (int j = 0; j <= 14; j++)
                {
                    var q = BezAt(B2, j / 14f);
                    if (U.Hypot(p.x - q.x, p.z - q.z) < 2.6f) { hit = true; break; }
                }
            }
            conflictCache[k] = hit;
            return hit;
        }

        static int Rank(string c) { return c == "prio" ? 2 : (c == "yield" || c == "stop") ? 0 : 1; }

        public static bool MustYield(Node n, int myA, int myO, int oA, int oO)
        {
            if (oA == myA || oA < 0 || myA < 0 || oA >= n.deg || myA >= n.deg) return false;
            if (n.kind == "merge")
                return n.arms[myA].kind == "ramp" && n.arms[oA].kind != "ramp" && Conflict(n, myA, myO, oA, oO);
            if (!n.junction) return false;
            oO = FixOut(n, oA, oO);
            myO = FixOut(n, myA, myO);
            if (!Conflict(n, myA, myO, oA, oO)) return false;
            string myT = TurnOf(n, myA, myO), oT = TurnOf(n, oA, oO);
            bool opp = IsOpp(n, myA, oA);
            if (n.ctl[myA] == "light") return myT == "L" && opp && oT != "L";
            int rm = Rank(n.ctl[myA]), ro = Rank(n.ctl[oA]);
            if (rm < ro) return true;
            if (rm > ro) return false;
            if (IsRightOf(n, myA, oA)) return true;
            if (opp && myT == "L" && oT != "L") return true;
            return false;
        }

        // ---------------------------------------------------------------- geometry queries
        /// <summary>Terrain height (bilinear).</summary>
        public static float Terrain(float x, float z)
        {
            if (th == null) return 0;
            float fx = U.Clamp((x - tx0) / td, 0, tn - 1.001f), fz = U.Clamp((z - tz0) / td, 0, tn - 1.001f);
            int i = (int)fx, j = (int)fz;
            float u = fx - i, v = fz - j;
            float h00 = th[j * tn + i], h10 = th[j * tn + i + 1], h01 = th[(j + 1) * tn + i], h11 = th[(j + 1) * tn + i + 1];
            return Mathf.Lerp(Mathf.Lerp(h00, h10, u), Mathf.Lerp(h01, h11, u), v);
        }

        static bool InPoly(float[] X, float[] Z, float x, float z)
        {
            bool c = false;
            for (int i = 0, j = X.Length - 1; i < X.Length; j = i++)
            {
                if ((Z[i] > z) != (Z[j] > z) && x < (X[j] - X[i]) * (z - Z[i]) / (Z[j] - Z[i]) + X[i]) c = !c;
            }
            return c;
        }

        public static bool InTown(float x, float z)
        {
            if (townX == null || x * x + z * z > townR2) return false;
            return InPoly(townX, townZ, x, z);
        }

        /// <summary>Nearest logical edge to (x, z) at about height y (within the edge's half width + 9 m).</summary>
        public static bool NearestEdge(float x, float z, float y, Edge prefer, out EdgeHit hit)
        {
            hit = new EdgeHit { d = 1e9f };
            EdgeHit pref = new EdgeHit { d = 1e9f };
            var l = Cell(edgeHash, x, z);
            if (l == null) return false;
            foreach (int code in l)
            {
                var e = edges[code / 8192];
                int i = code % 8192;
                float ax = e.px[i], az = e.pz[i], dx = e.px[i + 1] - ax, dz = e.pz[i + 1] - az, sl = U.Hypot(dx, dz);
                if (sl < 1e-4f) continue;
                float ux = dx / sl, uz = dz / sl, rx = x - ax, rz = z - az;
                float al = rx * ux + rz * uz;
                if ((i == 0 && al < 0) || (i == e.px.Length - 2 && al > sl)) continue;
                float t = U.Clamp(al, 0, sl);
                float lat = -rx * uz + rz * ux;
                float qx = ax + ux * t, qz = az + uz * t, d = U.Hypot(x - qx, z - qz);
                if (d > e.half + 8) continue;
                float ey = e.py[i] + (e.py[i + 1] - e.py[i]) * (t / sl);
                if (Mathf.Abs(ey - y) > 4) continue;
                if (d < hit.d) hit = new EdgeHit { e = e, s = e.S[i] + t, lat = lat, y = ey, d = d };
                if (e == prefer && d < pref.d) pref = new EdgeHit { e = e, s = e.S[i] + t, lat = lat, y = ey, d = d };
            }
            // stay on the current edge while still on its pavement (no flicker between overlapping lanes)
            if (pref.e != null && pref.d <= pref.e.half + 1f) hit = pref;
            return hit.e != null;
        }

        static bool InBridge(RoadPoly r, float s)
        {
            foreach (var b in r.br) if (s >= b.x && s <= b.y) return true;
            return false;
        }

        /// <summary>The surface at (x, z) for something at about height yRef: road, side (pavement, kerb),
        /// grass or wall (buildings, bridge parapets, guardrails, the motorway median); y is its height.</summary>
        public static string Surface(float x, float z, float yRef, out float y)
        {
            if (InTown(x, z) && yRef < 6)
            {
                y = 0;
                foreach (var b in blocks)
                {
                    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
                    if (!InPoly(b.kx, b.kz, x, z)) continue;
                    y = .15f;
                    if (b.plaza) return "side";
                    bool inner = InPoly(b.wx, b.wz, x, z);
                    if (b.ring >= 3) return inner ? "grass" : "side";
                    return inner ? "wall" : "side";
                }
                return "road";
            }
            var l = Cell(roadHash, x, z);
            bool road = false, wall = false, rail = false, nearRamp = false;
            float bestDy = 1e9f, ry = 0, nearLat = 1e9f, nearY = 0;
            if (l != null)
            {
                foreach (int code in l)
                {
                    var r = roads[code / 8192];
                    int i = code % 8192;
                    float ax = r.px[i], az = r.pz[i], dx = r.px[i + 1] - ax, dz = r.pz[i + 1] - az, sl = U.Hypot(dx, dz);
                    if (sl < 1e-4f) continue;
                    float ux = dx / sl, uz = dz / sl, rx = x - ax, rz = z - az;
                    float al = rx * ux + rz * uz;
                    if (al < -1f || al > sl + 1f) continue; // beyond this segment: a neighbouring one covers it
                    float t = U.Clamp(al, 0, sl);
                    float lat = -rx * uz + rz * ux;
                    float sy = r.py[i] + (r.py[i + 1] - r.py[i]) * (t / sl);
                    float dy = Mathf.Abs(sy - yRef);
                    if (r.kind == "ramp" && Mathf.Abs(lat) < r.half + 9 && dy < 4) nearRamp = true;
                    if (dy > 3.5f) continue;
                    if (Mathf.Abs(lat) < nearLat) { nearLat = Mathf.Abs(lat); nearY = sy; }
                    float L = -r.half - r.sl, R = r.half + r.sr;
                    if (lat >= L && lat <= R)
                    {
                        road = true;
                        if (dy < bestDy) { bestDy = dy; ry = sy; }
                        continue;
                    }
                    bool br = InBridge(r, r.S[i] + t);
                    if (br && ((lat > R && lat < R + 1.4f) || (lat < L && lat > L - 1.4f))) wall = true;
                    else if (r.kind == "mw" && lat < L && lat > L - 2.2f) wall = true;              // median barrier
                    else if (r.kind == "mw" && lat > R && lat < R + 1.3f) rail = true;              // guardrail
                }
            }
            if (road) { y = ry; return "road"; }
            foreach (var n in nodes)
            {
                if (n.town || !(n.kind == "j" || n.kind == "bend" || n.kind == "gate" || n.kind == "end")) continue;
                float dx = x - n.x, dz = z - n.z, rr = n.H + 3;
                // the junction paving follows the nearest road's grade
                if (dx * dx + dz * dz <= rr * rr && Mathf.Abs(n.y - yRef) < 3.5f) { y = nearLat < 1e8f ? nearY : n.y; return "road"; }
            }
            if (wall || (rail && !nearRamp)) { y = yRef; return "wall"; }
            y = Terrain(x, z);
            return "grass";
        }

        // ---------------------------------------------------------------- helpers for routes
        public static List<Node> TownJunctions()
        {
            var l = new List<Node>();
            foreach (var n in nodes) if (n.town && n.junction) l.Add(n);
            return l;
        }
    }
}

// Licence Run — Apache License 2.0
// Road network, traffic-light timing, junction paths, right of way and drivable surface.
// Game coordinates follow the original web game: x to the right, z "down" on the map, arms E,S,W,N.
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public struct CurvePt { public float x, z, h; }

    public class Node
    {
        public int id;
        public float x, z;
        public bool town;
        public Edge[] arms = new Edge[4];
        public string[] ctl = { "none", "none", "none", "none" };
        public float H;
        public bool junction;
        public int deg;
        public bool perp;
        public float lo;
        public List<CurvePt> curve;
    }

    public class Crossing
    {
        public Edge e;
        public float s, x, z, rx, rz, L, next;
        public List<Ped> peds = new List<Ped>();
    }

    public class Edge
    {
        public int id;
        public Node a, b;
        public float len, ux, uz, half, median;
        public string zone;
        public int lanes, posted;
        public List<Crossing> cross = new List<Crossing>();
    }

    public struct LightSt { public string st; public float age; }

    public struct BPt { public float x, z, dx, dz; }

    public class Bez
    {
        public BPt p0, p2;
        public float cx, cz, len;
    }

    public static class Road
    {
        public const float LW = 3.5f, SP = 100f;
        public static readonly int[,] AV = { { 1, 0 }, { 0, 1 }, { -1, 0 }, { 0, -1 } };

        public static readonly List<Node> nodes = new List<Node>();
        public static readonly List<Edge> edges = new List<Edge>();
        public static readonly List<Crossing> crossings = new List<Crossing>();
        public static readonly Node[,] G = new Node[5, 5];
        public static Node N1, M1, Ma, Mb, M2, S1, W1, W2;
        public static readonly HashSet<int> LIGHTS = new HashSet<int>(), STOPS = new HashSet<int>();
        static bool built;

        static Node AddNode(float x, float z, bool town)
        {
            var n = new Node { id = nodes.Count, x = x, z = z, town = town };
            nodes.Add(n);
            return n;
        }

        static int DirIdx(float ux, float uz)
        {
            return Mathf.Abs(ux) > Mathf.Abs(uz) ? (ux > 0 ? 0 : 2) : (uz > 0 ? 1 : 3);
        }

        static Edge AddEdge(Node a, Node b, string zone = "u", int lanes = 1, float median = 0, int posted = 0)
        {
            float dx = b.x - a.x, dz = b.z - a.z, len = U.Hypot(dx, dz);
            var e = new Edge { id = edges.Count, a = a, b = b, len = len, ux = dx / len, uz = dz / len, zone = zone, lanes = lanes, median = median, posted = posted };
            e.half = e.median / 2 + e.lanes * LW;
            int d = DirIdx(e.ux, e.uz);
            a.arms[d] = e;
            b.arms[(d + 2) % 4] = e;
            edges.Add(e);
            return e;
        }

        static bool Z30(int i, int j) { return (i <= 1 && j <= 1) || (i <= 1 && j >= 3); }

        public static void Build()
        {
            if (built) return;
            built = true;
            for (int i = 0; i < 5; i++) for (int j = 0; j < 5; j++) G[i, j] = AddNode(i * SP, j * SP, true);
            N1 = AddNode(200, -400, false); M1 = AddNode(800, -400, false); Ma = AddNode(800, 0, false);
            Mb = AddNode(800, 400, false); M2 = AddNode(800, 800, false); S1 = AddNode(200, 800, false);
            for (int i = 0; i < 5; i++)
                for (int j = 0; j < 5; j++)
                {
                    if (i < 4) AddEdge(G[i, j], G[i + 1, j], Z30(i, j) && Z30(i + 1, j) && j != 2 ? "z30" : "u");
                    if (j < 4) AddEdge(G[i, j], G[i, j + 1], Z30(i, j) && Z30(i, j + 1) ? "z30" : "u");
                }
            AddEdge(G[2, 0], N1, "r");
            AddEdge(N1, M1, "r", posted: 70);
            AddEdge(M1, Ma, "m", 2, 3);
            AddEdge(Ma, Mb, "m", 2, 3, 120);
            AddEdge(Mb, M2, "m", 2, 3);
            AddEdge(M2, S1, "r");
            AddEdge(S1, G[2, 4], "r");
            W1 = AddNode(-400, 200, false); W2 = AddNode(-400, -400, false);
            AddEdge(G[0, 2], W1, "r");
            AddEdge(W1, W2, "r");
            AddEdge(W2, N1, "r", posted: 80);
            LIGHTS.Add(G[2, 2].id); LIGHTS.Add(G[3, 1].id);
            STOPS.Add(G[1, 2].id); STOPS.Add(G[2, 1].id);
            foreach (var n in nodes)
            {
                int deg = 0; float mh = 0;
                for (int d = 0; d < 4; d++) if (n.arms[d] != null) { deg++; mh = Mathf.Max(mh, n.arms[d].half); }
                n.deg = deg;
                n.junction = deg >= 3;
                bool perp = deg == 2 && !((n.arms[0] != null && n.arms[2] != null) || (n.arms[1] != null && n.arms[3] != null));
                n.H = n.town ? 11 : mh + (perp ? 28 : deg >= 3 ? 10 : 0);
                n.perp = perp;
                n.lo = Random.value * 40f;
                if (perp && !n.town)
                {
                    int d1 = -1, d2 = -1;
                    for (int d = 0; d < 4; d++) if (n.arms[d] != null) { if (d1 < 0) d1 = d; else d2 = d; }
                    n.curve = new List<CurvePt>();
                    for (int i = 0; i <= 24; i++)
                    {
                        float u = i / 24f, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
                        float x0 = n.x + AV[d1, 0] * n.H, z0 = n.z + AV[d1, 1] * n.H, x2 = n.x + AV[d2, 0] * n.H, z2 = n.z + AV[d2, 1] * n.H;
                        n.curve.Add(new CurvePt { x = a * x0 + b * n.x + c * x2, z = a * z0 + b * n.z + c * z2, h = n.arms[d1].half * (1 - u) + n.arms[d2].half * u });
                    }
                }
                if (n.junction)
                {
                    bool pr = n.z == 200, pc = n.x == 200;
                    for (int d = 0; d < 4; d++)
                    {
                        if (n.arms[d] == null) continue;
                        if (LIGHTS.Contains(n.id)) n.ctl[d] = "light";
                        else if (pr || pc)
                        {
                            bool along = (d % 2 == 0 && pr) || (d % 2 == 1 && pc);
                            n.ctl[d] = along ? "prio" : (STOPS.Contains(n.id) ? "stop" : "yield");
                        }
                        else n.ctl[d] = "none";
                    }
                }
            }
            Node[,] cr = { { G[0, 2], G[1, 2] }, { G[2, 1], G[2, 2] }, { G[3, 2], G[4, 2] }, { G[2, 3], G[2, 4] }, { G[1, 0], G[1, 1] }, { G[3, 3], G[4, 3] }, { G[3, 0], G[4, 0] }, { G[0, 3], G[1, 3] } };
            for (int k = 0; k < cr.GetLength(0); k++)
            {
                var e = EdgeBetween(cr[k, 0], cr[k, 1]);
                float s = e.len / 2;
                var c = new Crossing { e = e, s = s, x = e.a.x + e.ux * s, z = e.a.z + e.uz * s, rx = -e.uz, rz = e.ux, L = e.half + 1.8f, next = U.Rnd(1, 6) };
                e.cross.Add(c);
                crossings.Add(c);
            }
        }

        public static Node Other(Edge e, Node n) { return e.a == n ? e.b : e.a; }

        public static int ArmOf(Node n, Node m)
        {
            for (int d = 0; d < 4; d++) { var e = n.arms[d]; if (e != null && Other(e, n) == m) return d; }
            return -1;
        }

        public static Edge EdgeBetween(Node n, Node m)
        {
            int d = ArmOf(n, m);
            return d < 0 ? null : n.arms[d];
        }

        /// <summary>S straight, R right, L left, U u-turn.</summary>
        public static string TurnOf(int a, int b)
        {
            return b == (a + 2) % 4 ? "S" : b == (a + 3) % 4 ? "R" : b == (a + 1) % 4 ? "L" : "U";
        }

        /// <summary>Speed limit in km/h for a class on an edge; null = no limit.</summary>
        public static int? LimitFor(Edge e, string cls)
        {
            var L = S.Co.lim[cls];
            int? b = e.zone == "u" ? L.u : e.zone == "z30" ? Mathf.Min(30, L.u) : e.zone == "r" ? L.r : L.m;
            if (e.posted > 0) b = b == null ? e.posted : Mathf.Min(b.Value, e.posted);
            return b;
        }

        public static LightSt LightState(Node n, int arm, float tm)
        {
            float ra = S.Co.ra ? 1.2f : 0f, Gt = 12, Y = 3, AR = 2, half = ra + Gt + Y + AR, cyc = 2 * half;
            float t0 = Mod(tm + n.lo, cyc);
            float l = arm % 2 == 0 ? t0 : Mod(t0 + half, cyc);
            if (l < ra) return new LightSt { st = "RY", age = l };
            l -= ra;
            if (l < Gt) return new LightSt { st = "G", age = l };
            l -= Gt;
            if (l < Y) return new LightSt { st = "Y", age = l };
            return new LightSt { st = "R", age = l - Y };
        }

        static float Mod(float a, float m) { float r = a % m; return r < 0 ? r + m : r; }

        // Lane 0 is the right-hand (driving) lane, lane 1 the next one to the left (overtaking lane on the
        // motorway). Lateral offsets grow to the right of the direction of travel, so on a road with a
        // median the right-hand lane is the one farthest from it.
        public static float LaneLat(Edge e, int lane) { return e.median / 2 + (e.lanes - 1 - lane + .5f) * LW; }
        public static int LaneAt(Edge e, float lat) { return Mathf.Clamp(Mathf.RoundToInt(e.lanes - .5f - (lat - e.median / 2) / LW), 0, Mathf.Max(0, e.lanes - 1)); }

        /// <summary>Point at the node boundary on an arm, on the incoming (out=false) or outgoing lane.</summary>
        public static BPt Bnd(Node n, int arm, bool outg, int lane)
        {
            var e = n.arms[arm];
            float vx = AV[arm, 0], vz = AV[arm, 1];
            float L = LaneLat(e, lane);
            float dx = outg ? vx : -vx, dz = outg ? vz : -vz;
            float rx = -dz, rz = dx;
            return new BPt { x = n.x + vx * n.H + rx * L, z = n.z + vz * n.H + rz * L, dx = dx, dz = dz };
        }

        public static Bez MakeBez(Node n, int inA, int outA, int laneIn, int laneOut)
        {
            var p0 = Bnd(n, inA, false, laneIn);
            var p2 = Bnd(n, outA, true, laneOut);
            float cx, cz;
            if (TurnOf(inA, outA) == "S" || inA == outA) { cx = (p0.x + p2.x) / 2; cz = (p0.z + p2.z) / 2; }
            else
            {
                float k = (p2.x - p0.x) * p0.dx + (p2.z - p0.z) * p0.dz;
                cx = p0.x + p0.dx * k; cz = p0.z + p0.dz * k;
            }
            float len = 0, px = p0.x, pz = p0.z;
            for (int i = 1; i <= 12; i++)
            {
                float u = i / 12f, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), cc = u * u;
                float x = a * p0.x + b * cx + cc * p2.x, z = a * p0.z + b * cz + cc * p2.z;
                len += U.Hypot(x - px, z - pz);
                px = x; pz = z;
            }
            return new Bez { p0 = p0, p2 = p2, cx = cx, cz = cz, len = len };
        }

        public static BPt BezAt(Bez B, float u)
        {
            float a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
            float x = a * B.p0.x + b * B.cx + c * B.p2.x, z = a * B.p0.z + b * B.cz + c * B.p2.z;
            float dx = 2 * (1 - u) * (B.cx - B.p0.x) + 2 * u * (B.p2.x - B.cx), dz = 2 * (1 - u) * (B.cz - B.p0.z) + 2 * u * (B.p2.z - B.cz);
            float l = U.Hypot(dx, dz); if (l == 0) l = 1;
            return new BPt { x = x, z = z, dx = dx / l, dz = dz / l };
        }

        public static readonly Dictionary<string, bool> conflictCache = new Dictionary<string, bool>();

        public static int FixOut(Node n, int a, int o)
        {
            if (o >= 0 && n.arms[o] != null) return o;
            int[] tries = { (a + 2) % 4, (a + 3) % 4, (a + 1) % 4, a };
            foreach (int d in tries) if (n.arms[d] != null) return d;
            return a;
        }

        public static bool Conflict(Node n, int a1, int o1, int a2, int o2)
        {
            if (a1 < 0 || a2 < 0 || n.arms[a1] == null || n.arms[a2] == null) return false;
            o1 = FixOut(n, a1, o1);
            o2 = FixOut(n, a2, o2);
            if (a1 == a2) return false;
            if (o1 == o2) return true;
            string k = n.id + ":" + a1 + o1 + a2 + o2;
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
            if (!n.junction || oA == myA || oA < 0 || myA < 0) return false;
            oO = FixOut(n, oA, oO);
            myO = FixOut(n, myA, myO);
            if (!Conflict(n, myA, myO, oA, oO)) return false;
            string myT = TurnOf(myA, myO), oT = TurnOf(oA, oO);
            bool opp = oA == (myA + 2) % 4;
            if (n.ctl[myA] == "light") return myT == "L" && opp && oT != "L";
            int rm = Rank(n.ctl[myA]), ro = Rank(n.ctl[oA]);
            if (rm < ro) return true;
            if (rm > ro) return false;
            if (oA == (myA + 3) % 4) return true;
            if (opp && myT == "L" && oT != "L") return true;
            return false;
        }

        static float MaxHalf(Node n)
        {
            float m = 0;
            for (int d = 0; d < 4; d++) if (n.arms[d] != null) m = Mathf.Max(m, n.arms[d].half);
            return m;
        }

        /// <summary>road, side (pavement/kerb), grass or wall.</summary>
        public static string Classify(float x, float z)
        {
            foreach (var n in nodes)
            {
                float dx = x - n.x, dz = z - n.z;
                if (Mathf.Abs(dx) <= n.H && Mathf.Abs(dz) <= n.H)
                {
                    if (n.curve != null)
                    {
                        var C = n.curve;
                        for (int i = 0; i < C.Count - 1; i++)
                        {
                            var A = C[i]; var B = C[i + 1];
                            float vx = B.x - A.x, vz = B.z - A.z, l2 = vx * vx + vz * vz;
                            float u = U.Clamp(((x - A.x) * vx + (z - A.z) * vz) / l2, 0, 1);
                            if (U.Hypot(x - A.x - vx * u, z - A.z - vz * u) <= A.h + 1.2f) return "road";
                        }
                        continue;
                    }
                    if (!n.town && n.junction)
                    {
                        float ah2 = MaxHalf(n) + 1, ax2 = Mathf.Abs(dx), az2 = Mathf.Abs(dz);
                        var aX2 = n.arms[dx >= 0 ? 0 : 2]; var aZ2 = n.arms[dz >= 0 ? 1 : 3];
                        if (ax2 <= ah2 && az2 <= ah2) return "road";
                        if (az2 <= ah2 && aX2 != null) return "road";
                        if (ax2 <= ah2 && aZ2 != null) return "road";
                        if (aX2 != null && aZ2 != null && U.Hypot(ax2 - n.H, az2 - n.H) > n.H - ah2) return "road";
                        continue;
                    }
                    if (!n.town)
                    {
                        for (int d = 0; d < 4; d++)
                        {
                            var e = n.arms[d];
                            if (e == null) continue;
                            float al = dx * AV[d, 0] + dz * AV[d, 1], pp = Mathf.Abs(dx * AV[d, 1] - dz * AV[d, 0]);
                            if (al >= -e.half - 2 && pp <= e.half + 2.5f) return "road";
                        }
                        continue;
                    }
                    float ah = LW, ax = Mathf.Abs(dx), az = Mathf.Abs(dz);
                    var aX = n.arms[dx >= 0 ? 0 : 2]; var aZ = n.arms[dz >= 0 ? 1 : 3];
                    if (ax <= ah && az <= ah) return "road";
                    if (az <= ah) return aX != null ? "road" : "side";
                    if (ax <= ah) return aZ != null ? "road" : "side";
                    return (aX != null && aZ != null && U.Hypot(ax - n.H, az - n.H) > n.H - ah) ? "road" : "side";
                }
            }
            foreach (var e in edges)
            {
                float px = x - e.a.x, pz = z - e.a.z, al = px * e.ux + pz * e.uz;
                if (al < -1 || al > e.len + 1) continue;
                float pp = Mathf.Abs(-px * e.uz + pz * e.ux);
                if (e.median > 0 && pp < e.median / 2 - .4f) return "wall";
                if (pp <= e.half + .15f) return "road";
                if (e.zone == "m" && pp <= e.half + 2.5f) return "wall";
            }
            if (x > -9.5f && x < 409.5f && z > -9.5f && z < 409.5f)
            {
                int bi = Mathf.FloorToInt(x / SP), bj = Mathf.FloorToInt(z / SP);
                if (bi >= 0 && bi < 4 && bj >= 0 && bj < 4)
                {
                    float lx = x - bi * SP, lz = z - bj * SP;
                    if (lx > 8 && lx < 92 && lz > 8 && lz < 92) return "wall";
                }
                return "side";
            }
            return "grass";
        }

        public static List<Node> TownNodes()
        {
            var l = new List<Node>();
            for (int i = 0; i < 5; i++) for (int j = 0; j < 5; j++) l.Add(G[i, j]);
            return l;
        }
    }
}

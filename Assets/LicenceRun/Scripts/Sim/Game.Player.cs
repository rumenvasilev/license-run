// Licence Run — Apache License 2.0
// Player vehicle: physics, road tracking, the examiner's rule monitor, collisions and routing.
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public class LogItem { public string code, sev; public float t; }

    public class Route
    {
        public string kind;
        public List<Node> keys = new List<Node>();
        public int ki;
        public List<Node> path = new List<Node>();
        public bool pull;
    }

    public struct Instr { public string type; public float d; }

    public partial class Game
    {
        public readonly PlayerCar P = new PlayerCar();
        public ScoreModel model;
        public readonly List<LogItem> log = new List<LogItem>();
        public Route route;
        readonly Dictionary<string, float> cool = new Dictionary<string, float>();
        float tmrSH, tmrS;

        // ---------- setup ----------
        void PickStart()
        {
            var pool = Road.edges.FindAll(e => e.a.town && e.b.town && !Road.LIGHTS.Contains(e.a.id) && !Road.LIGHTS.Contains(e.b.id));
            var ed = U.Pick(pool);
            if (Random.value < .5f) { P.startFrom = ed.a; P.startTo = ed.b; } else { P.startFrom = ed.b; P.startTo = ed.a; }
        }

        void ResetPlayer()
        {
            var sp = GameData.SPEC[S.cls];
            if (P.view != null) P.view.Destroy();
            P.view = world.CreateVehicle(sp.mesh, S.cls == "C" ? GameData.Hex(0x2f6fd6) : S.cls == "D" ? GameData.Hex(0xf2c12e) : GameData.Hex(0xff6a1a));
            P.ok = true; P.lim = 50; P.limPrev = null; P.limPrevSet = false; P.zone = "u"; P.sp = sp; P.len = sp.len; P.wid = sp.wid;
            P.v = 0; P.steer = 0; P.belt = S.cls == "A"; P.ind = null; P.indH = null; P.e = null; P.dirS = 1;
            P.inNode = null; P.inArm = -1; P.outArm = -1; P.headNode = null; P.fromNode = null; P.prevAl = null; P.lane = 0; P.laneE = null;
            P.onLeft = 0; P.keepT = 0; P.slowT = 0; P.tailT = 0; P.harshT = 0; P.app = null; P.entry = null; P.overT.Clear(); P.stopT = 0; P.beltDone = false;
            var from = P.startFrom ?? Road.G[3, 4]; var to = P.startTo ?? Road.G[3, 3];
            var e = Road.EdgeBetween(from, to);
            P.startE = e;
            float dx = (to.x - from.x) / e.len, dz = (to.z - from.z) / e.len, s = 30;
            P.x = from.x + dx * s - dz * 1.75f;
            P.z = from.z + dz * s + dx * 1.75f;
            P.h = Mathf.Atan2(dx, dz);
            P.fx = dx; P.fz = dz;
        }

        // ---------- faults ----------
        public string SevName(string s)
        {
            return s == "m" ? S.t("minor") : s == "M" ? S.t("major") : s == "S" ? S.t("serious") : S.t("info");
        }

        public void Fault(string code, float cd = 8)
        {
            string sev = GameData.Sev(code, S.Co.i);
            if (sev == null) return;
            float last;
            if (cool.TryGetValue(code, out last) && simT - last < cd) return;
            cool[code] = simT;
            var tx = GameData.Fault(code, S.lang);
            log.Add(new LogItem { code = code, sev = sev, t = simT });
            bool wasFailed = model.failed;
            model.Add(code, sev, simT);
            ui.Toast(sev, SevName(sev), tx[0], tx[1]);
            audioFx.Beep(sev == "S" ? 220 : sev == "M" ? 330 : 520, sev == "S" ? .5f : .18f);
            ui.RenderScore(model.Hud());
            if (model.failed && !wasFailed)
            {
                if (S.mode == "exam")
                {
                    examEnd = true;
                    endAt = Time.unscaledTime + 1.4f;
                    ui.Flash(S.t("stopped"), 2.2f);
                }
                else
                {
                    ui.Toast("S", "", S.t("wouldFail"), "");
                    model = ScoreModel.Make(S.cc);
                    ui.RenderScore(model.Hud());
                }
            }
        }

        // ---------- routing ----------
        List<Node> Shortest(Node src, Node prev, Node dst)
        {
            var dist = new Dictionary<Node, float> { { src, 0 } };
            var par = new Dictionary<Node, Node>();
            var Q = new List<Node> { src };
            var done = new HashSet<Node>();
            while (Q.Count > 0)
            {
                Q.Sort((a, b) => dist[a].CompareTo(dist[b]));
                var u = Q[0]; Q.RemoveAt(0);
                if (done.Contains(u)) continue;
                done.Add(u);
                if (u == dst) break;
                foreach (var e in u.arms)
                {
                    if (e == null) continue;
                    var w = Road.Other(e, u);
                    if (u == src && w == prev && src != dst) continue;
                    float nd = dist[u] + e.len, cur;
                    if (!dist.TryGetValue(w, out cur)) cur = 1e9f;
                    if (nd < cur) { dist[w] = nd; par[w] = u; Q.Add(w); }
                }
            }
            if (!dist.ContainsKey(dst)) return null;
            var p = new List<Node> { dst };
            var c = dst;
            while (c != src) { c = par[c]; p.Insert(0, c); }
            return p;
        }

        void BuildPath(Node from, Node prev)
        {
            route.path.Clear();
            Node cur = from, pv = prev;
            for (int k = route.ki; k < route.keys.Count; k++)
            {
                var seg = Shortest(cur, pv, route.keys[k]);
                if (seg == null) break;
                for (int i = route.path.Count > 0 ? 1 : 0; i < seg.Count; i++) route.path.Add(seg[i]);
                if (seg.Count > 1) pv = seg[seg.Count - 2];
                cur = route.keys[k];
            }
        }

        List<Node> RouteKeys(string kind)
        {
            var G = Road.G; var town = Road.TownNodes();
            var keys = new List<Node>();
            bool a = Random.value < .5f;
            switch (kind)
            {
                case "town":
                    {
                        var tw = town.FindAll(n => n.junction);
                        U.Shuffle(tw);
                        var lights = new List<Node>(); foreach (int id in Road.LIGHTS) lights.Add(Road.nodes[id]);
                        var stops = new List<Node>(); foreach (int id in Road.STOPS) stops.Add(Road.nodes[id]);
                        keys.AddRange(tw.GetRange(0, 3));
                        keys.Add(U.Pick(lights)); keys.Add(U.Pick(stops));
                        keys.AddRange(tw.GetRange(3, 2));
                        U.Shuffle(keys);
                        break;
                    }
                case "country":
                    if (a) keys.AddRange(new[] { G[0, 2], Road.W1, Road.W2, Road.N1, G[2, 0] });
                    else keys.AddRange(new[] { G[2, 0], Road.N1, Road.W2, Road.W1, G[0, 2] });
                    keys.Add(U.Pick(town));
                    break;
                case "mw":
                    if (a) keys.AddRange(new[] { G[2, 0], Road.N1, Road.M1, Road.M2, Road.S1, G[2, 4] });
                    else keys.AddRange(new[] { G[2, 4], Road.S1, Road.M2, Road.M1, Road.N1, G[2, 0] });
                    keys.Add(U.Pick(town));
                    break;
                default:
                    keys.Add(U.Pick(town));
                    if (a) keys.AddRange(new[] { G[0, 2], Road.W1, Road.W2, Road.N1, Road.M1, Road.M2, Road.S1, G[2, 4] });
                    else keys.AddRange(new[] { G[2, 4], Road.S1, Road.M2, Road.M1, Road.N1, Road.W2, Road.W1, G[0, 2] });
                    keys.Add(U.Pick(town)); keys.Add(U.Pick(town));
                    break;
            }
            return keys;
        }

        void NewRoute(Node fromNode, Node prevNode)
        {
            string kind = S.route == "mix" ? U.Pick(new[] { "town", "country", "mw", "full" }) : S.route;
            var raw = RouteKeys(kind);
            var keys = new List<Node>();
            for (int k = 0; k < raw.Count; k++) if (raw[k] != (k > 0 ? raw[k - 1] : fromNode)) keys.Add(raw[k]);
            route = new Route { kind = kind, keys = keys };
            BuildPath(fromNode, prevNode);
            if (state != "menu")
            {
                string lab = kind == "town" ? "rTown" : kind == "country" ? "rCountry" : kind == "mw" ? "rMw" : "rFull";
                ui.Flash(S.t("route") + ": " + S.t(lab), 2.2f);
            }
        }

        public Instr? NextInstr()
        {
            if (route == null) return null;
            if (route.pull) return new Instr { type = "dest", d = 0 };
            var p = route.path;
            if (p.Count == 0) return new Instr { type = "dest", d = 0 };
            float d = U.Hypot(p[0].x - P.x, p[0].z - P.z);
            for (int k = 0; k < p.Count; k++)
            {
                var n = p[k];
                var inc = k == 0 ? (P.inNode ?? P.fromNode) : p[k - 1];
                if (k == p.Count - 1) return new Instr { type = "dest", d = d };
                var outN = p[k + 1];
                if (n.junction && inc != null)
                {
                    string tt = Road.TurnOf(Road.ArmOf(n, inc), Road.ArmOf(n, outN));
                    return new Instr { type = tt, d = Mathf.Max(0, d - n.H) };
                }
                var e = Road.EdgeBetween(n, outN);
                d += e != null ? e.len : 0;
            }
            return new Instr { type = "follow", d = d };
        }

        // ---------- road state & examiner ----------
        void OnEnterNode(Node n)
        {
            P.inNode = n;
            if (route != null && route.path.Count > 0 && route.path[0] == n)
            {
                route.path.RemoveAt(0);
                while (route.ki < route.keys.Count && route.keys[route.ki] == n) route.ki++;
                if (route.ki >= route.keys.Count && !route.pull) route.pull = true;
            }
            if (!n.junction || P.app == null || P.app.n != n) { P.entry = null; return; }
            int arm = P.app.arm;
            string c = n.ctl[arm];
            P.inArm = arm;
            if (c == "stop" && (P.app.crossed ? P.app.mv : P.app.minV) * 3.6f > 2) Fault("STOP", 3);
            if (c == "light")
            {
                var L = P.app.crossed ? P.app.ls : Road.LightState(n, arm, simT);
                if (L.st == "R" || L.st == "RY") Fault("RED_LIGHT", 3);
                else if (L.st == "Y" && L.age > 1.2f) Fault("AMBER", 3);
            }
            var en = new Entry { n = n, arm = arm, ind = P.ind ?? P.app.ind };
            foreach (var a in AI)
            {
                if (a.inNode == n) en.snap.Add(new SnapItem { arm = a.inArm, outA = a.outArm, inN = true, dl = 0, v = a.v });
                else if (a.headNode == n && a.edgeMode)
                    en.snap.Add(new SnapItem { arm = Road.ArmOf(n, a.from), outA = a.outArm, inN = false, dl = a.distLine, v = a.v });
            }
            P.entry = en;
        }

        void OnExitNode(Node n, Edge e)
        {
            int outA = Road.ArmOf(n, Road.Other(e, n));
            var en = P.entry;
            if (en != null && en.n == n)
            {
                string tt = Road.TurnOf(en.arm, outA);
                if ((tt == "L" || tt == "R") && en.ind != tt) Fault("NO_IND", 2);
                else if (tt == "S" && en.ind != null && n.deg >= 3) Fault("WRONG_IND", 2);
                if (tt == P.ind) P.ind = null;
                foreach (var s in en.snap)
                {
                    if (s.arm == en.arm) continue;
                    if (Road.MustYield(n, en.arm, outA, s.arm, s.outA) && (s.inN || (s.dl < 28 && s.v > 1.5f && s.dl / s.v < 3.2f)))
                    {
                        Fault("YIELD", 3);
                        break;
                    }
                }
            }
            P.entry = null;
            P.inNode = null;
            P.inArm = -1;
            P.outArm = -1;
            if (route != null && !route.pull)
            {
                var nh = Road.Other(e, n);
                if (route.path.Count == 0 || route.path[0] != nh)
                {
                    BuildPath(nh, n);
                    ui.Flash(S.t("reroute"), 2.6f);
                }
            }
        }

        void RoadState(float dt)
        {
            Node inN = null;
            foreach (var n in Road.nodes)
                if (Mathf.Abs(P.x - n.x) <= n.H && Mathf.Abs(P.z - n.z) <= n.H) { inN = n; break; }
            Edge bestE = null; float bestAl = 0, bestPp = 0, bp = 1e9f;
            foreach (var e in Road.edges)
            {
                float px = P.x - e.a.x, pz = P.z - e.a.z, al = px * e.ux + pz * e.uz;
                if (al < 0 || al > e.len) continue;
                float pp = -px * e.uz + pz * e.ux;
                if (Mathf.Abs(pp) < bp && Mathf.Abs(pp) < e.half + 8) { bp = Mathf.Abs(pp); bestE = e; bestAl = al; bestPp = pp; }
            }
            if (inN != null && P.inNode == null) OnEnterNode(inN);
            if (inN == null && P.inNode != null)
            {
                if (bestE != null) OnExitNode(P.inNode, bestE);
                else { P.inNode = null; P.entry = null; }
            }
            if (inN == null && bestE != null)
            {
                var e = bestE;
                float dot = P.fx * e.ux + P.fz * e.uz;
                int dirS = P.e == e ? P.dirS : (dot >= 0 ? 1 : -1);
                if (Mathf.Abs(dot) > .3f) dirS = dot > 0 ? 1 : -1;
                if (P.e != e) { P.e = e; P.prevAl = null; P.limPrev = P.lim; P.limPrevSet = true; }
                var headN = dirS > 0 ? e.b : e.a; var fromN = dirS > 0 ? e.a : e.b;
                if (P.dirS != dirS && P.headNode != null && P.headNode != headN && route != null && !route.pull && P.e == e) BuildPath(headN, fromN);
                P.dirS = dirS;
                P.headNode = headN;
                P.fromNode = fromN;
                P.lat = bestPp * dirS;
                P.al = bestAl;
                float toN = dirS > 0 ? e.len - bestAl : bestAl;
                P.distLine = toN - headN.H - P.len / 2;
                if (headN.junction)
                {
                    int arm = Road.ArmOf(headN, fromN);
                    if (P.app == null || P.app.n != headN) P.app = new Approach { n = headN, arm = arm, minV = 99 };
                    P.inArm = arm;
                    if (P.distLine < 16 && P.distLine > -3) P.app.minV = Mathf.Min(P.app.minV, Mathf.Abs(P.v));
                    if (!P.app.crossed && P.distLine <= 0 && P.app.pdl > 0)
                    {
                        P.app.crossed = true;
                        P.app.ls = Road.LightState(headN, arm, simT);
                        P.app.mv = P.app.minV;
                    }
                    if (P.app.crossed && Mathf.Abs(P.v) < .5f) P.app.crossed = false;
                    P.app.pdl = P.distLine;
                    if (P.distLine < 45 && P.ind != null) P.app.ind = P.ind;
                    int g = P.ind == "L" ? (arm + 1) % 4 : P.ind == "R" ? (arm + 3) % 4 : (arm + 2) % 4;
                    P.outArm = headN.arms[g] != null ? g : -1;
                }
                else { P.app = null; P.inArm = -1; }
                var nl = Road.LimitFor(e, S.cls);
                float trav = dirS > 0 ? bestAl : e.len - bestAl;
                if (trav < fromN.H + 22 && P.limPrevSet)
                    P.lim = (nl == null || P.limPrev == null) ? (int?)null : Mathf.Max(nl.Value, P.limPrev.Value);
                else P.lim = nl;
                if (trav >= fromN.H + 22) { P.limPrevSet = false; P.limPrev = null; }
                P.zone = e.zone;
            }
            else if (inN != null)
            {
                P.headNode = null;
                P.inNode = inN;
                P.distLine = 0;
            }
        }

        void Monitor(float dt)
        {
            if (P.e == null) return;
            var e = P.e;
            float kmh = Mathf.Abs(P.v) * 3.6f;
            var lim = P.lim;
            if (!P.belt && kmh > 5 && !P.beltDone) { P.beltDone = true; Fault("SEATBELT"); }
            if (lim != null)
            {
                float over = kmh - lim.Value;
                tmrSH = over > 10 ? tmrSH + dt : 0;
                tmrS = over > 3 ? tmrS + dt : 0;
                if (tmrSH > 1) Fault("SPEED_HIGH", 6);
                else if (tmrS > 2.5f) Fault("SPEED", 10);
            }
            if (P.inNode != null) return;
            float lat = P.lat;
            if (e.median > 0)
            {
                if (lat < 0) Fault("WRONG_WAY", 5);
                int lane = Road.LaneAt(e, lat);
                // joining a carriageway (from a slip road or a bend) is not a lane change: start from where we are
                if (P.laneE != e) { P.laneE = e; P.lane = lane; }
                if (lane != P.lane)
                {
                    if ((lane == 1 && P.ind != "L") || (lane == 0 && P.ind != "R")) Fault("LANE_NO_IND", 6);
                    else P.ind = null;
                    P.lane = lane;
                }
                if (P.v < -1 && P.revIn) Fault("REVERSE_MW", 4);
                if (lane == 1 && P.v > 15)
                {
                    bool free = true;
                    foreach (var a in AI)
                    {
                        float r = (a.x - P.x) * P.fx + (a.z - P.z) * P.fz;
                        if (a.e == e && a.to == P.headNode && a.lane == 0 && r > -5 && r < 160) { free = false; break; }
                    }
                    P.keepT = free ? P.keepT + dt : 0;
                    if (P.keepT > 10) { Fault("KEEP_RIGHT", 20); P.keepT = 0; }
                }
                else P.keepT = 0;
                foreach (var a in AI)
                {
                    if (a.e != e || a.to != P.headNode) continue;
                    float rel = (a.x - P.x) * P.fx + (a.z - P.z) * P.fz;
                    float pr;
                    if (P.overT.TryGetValue(a, out pr) && pr > 0 && rel <= 0 && lane == 0 && a.lane == 1 && Mathf.Abs(a.lat - Road.LaneLat(e, 1)) < .5f) Fault("OVERTAKE_RIGHT", 8);
                    P.overT[a] = rel;
                }
            }
            else
            {
                if (lat < -.35f)
                {
                    P.onLeft += dt;
                    AICar ahead = null;
                    foreach (var a in AI)
                    {
                        float r = (a.x - P.x) * P.fx + (a.z - P.z) * P.fz;
                        if (a.e == e && a.to == P.fromNode && a.edgeMode && r > 0 && r < (e.zone == "r" ? 130 : 50)) { ahead = a; break; }
                    }
                    if (ahead != null && P.v > 2) Fault("ONCOMING", 5);
                    else if (P.onLeft > (e.zone == "r" ? 14 : 2.5f)) { Fault("LEFT_LANE", 10); P.onLeft = 0; }
                }
                else P.onLeft = 0;
            }
            foreach (var c in e.cross)
            {
                if (P.prevAl.HasValue && (P.prevAl.Value - c.s) * (P.al - c.s) <= 0 && P.prevAl.Value != P.al && Mathf.Abs(P.lat) < e.half + .5f)
                    if (CBlocked(c)) Fault("PED", 4);
            }
            P.prevAl = P.al;
            float gap, lv;
            LeaderGap(P, 60, false, out gap, out lv);
            if (P.v > 8 && gap < P.v * 1.0f && gap > 0)
            {
                P.tailT += dt;
                if (P.tailT > 2.5f) { Fault("DISTANCE", 12); P.tailT = 0; }
            }
            else P.tailT = 0;
            if ((e.zone == "r" || e.zone == "m") && P.distLine > 60 && gap > 80 && !route.pull)
            {
                float rf = lim == null ? 130 : lim.Value;
                if (kmh < rf * .45f) P.slowT += dt; else P.slowT = 0;
                if (P.slowT > 12) { Fault("TOO_SLOW", 20); P.slowT = 0; }
            }
            else P.slowT = 0;
        }

        // ---------- collisions ----------
        static bool Obb(Mover a, Mover b, out float mo, out float mvx, out float mvz)
        {
            float[,] ax = { { a.fx, a.fz }, { -a.fz, a.fx }, { b.fx, b.fz }, { -b.fz, b.fx } };
            float dx = b.x - a.x, dz = b.z - a.z;
            mo = 1e9f; mvx = 0; mvz = 0;
            for (int i = 0; i < 4; i++)
            {
                float vx = ax[i, 0], vz = ax[i, 1];
                float ra = Mathf.Abs(a.fx * vx + a.fz * vz) * a.len / 2 + Mathf.Abs(-a.fz * vx + a.fx * vz) * a.wid / 2;
                float rb = Mathf.Abs(b.fx * vx + b.fz * vz) * b.len / 2 + Mathf.Abs(-b.fz * vx + b.fx * vz) * b.wid / 2;
                float d = dx * vx + dz * vz;
                float o = ra + rb - Mathf.Abs(d);
                if (o <= 0) return false;
                if (o < mo)
                {
                    mo = o;
                    float sg = d == 0 ? 1 : Mathf.Sign(d);
                    mvx = vx * sg; mvz = vz * sg;
                }
            }
            return true;
        }

        void Collide()
        {
            foreach (var a in AI)
            {
                if (Mathf.Abs(a.x - P.x) > 16 || Mathf.Abs(a.z - P.z) > 16) continue;
                float o, vx, vz;
                if (Obb(P, a, out o, out vx, out vz))
                {
                    bool ahead = (a.x - P.x) * P.fx + (a.z - P.z) * P.fz > 0;
                    bool myFault = Mathf.Abs(P.v) > 1 && (ahead == (P.v > 0));
                    P.x -= vx * o;
                    P.z -= vz * o;
                    P.v *= -.2f;
                    a.v = 0;
                    if (myFault) Fault("COLLISION", 4);
                }
            }
            foreach (var c in Road.crossings)
                foreach (var p in c.peds)
                {
                    if (!p.hasPos) continue;
                    float rx = p.x - P.x, rz = p.z - P.z;
                    float al = rx * P.fx + rz * P.fz, la = -rx * P.fz + rz * P.fx;
                    if (Mathf.Abs(al) < P.len / 2 + .3f && Mathf.Abs(la) < P.wid / 2 + .3f) { P.v = 0; Fault("HIT_PED", 4); }
                }
        }

        // ---------- physics ----------
        void Drive(float dt)
        {
            var sp = P.sp;
            float th = input.Throttle, br = input.Brake, st = input.Steer;
            if (P.auto)
            {
                st = P.autoSt;
                th = Mathf.Max(0, P.autoT);
                br = P.v > .05f ? Mathf.Max(0, -P.autoT) : 0;
            }
            float rate = st == 0 ? 3.2f : 2.2f;
            P.steer += U.Clamp(st - P.steer, -rate * dt, rate * dt);
            float a = 0;
            if (input.HardBrake) a = -U.Sgn(P.v) * sp.brake;
            else if (br > 0 && P.v > .3f) a = -sp.brake * br;
            else if (br > 0 && sp.aRev > 0) a = P.v > -sp.vRev ? -sp.aRev * br : 0;
            else if (th > 0) a = P.v < -.3f ? sp.brake * th : sp.acc * th * (1 - Mathf.Max(0, P.v) / sp.vmax);
            a -= .0006f * P.v * Mathf.Abs(P.v);
            if (th == 0 && br == 0) a -= .35f * U.Sgn(P.v);
            string surf = Road.Classify(P.x + P.fx * P.len * .45f, P.z + P.fz * P.len * .45f);
            if (surf == "grass" || surf == "side") a -= 1.5f * U.Sgn(P.v);
            P.revIn = br > 0 && P.v < .5f;
            float pv = P.v;
            P.v += a * dt;
            if (th == 0 && br == 0 && U.Sgn(P.v) != U.Sgn(pv) && pv != 0) P.v = 0;
            if (br > 0 && pv > 0 && P.v < 0) P.v = 0;
            if (Mathf.Abs(P.v) < .05f && th == 0 && br == 0) P.v = 0;
            if (P.v > 8 && a < -.82f * sp.brake)
            {
                P.harshT += dt;
                if (P.harshT > .4f) { Fault("HARSH", 10); P.harshT = 0; }
            }
            else P.harshT = 0;
            if (P.ind != null && P.indH.HasValue)
            {
                float dh = Mathf.Abs(P.h - P.indH.Value) % (2 * Mathf.PI);
                if (dh > Mathf.PI) dh = 2 * Mathf.PI - dh;
                if (dh > 1.1f && Mathf.Abs(P.steer) < .15f) { P.ind = null; P.indH = null; }
            }
            float q = Mathf.Abs(P.v) / sp.vk;
            float del = P.steer * sp.steer / (1 + q * q);
            P.h -= P.v * Mathf.Tan(del) / sp.wb * dt;
            P.fx = Mathf.Sin(P.h);
            P.fz = Mathf.Cos(P.h);
            float ox = P.x, oz = P.z;
            P.x += P.fx * P.v * dt;
            P.z += P.fz * P.v * dt;
            bool hit = false, kerb = false;
            float[,] pts = { { P.len / 2, P.wid / 2 }, { P.len / 2, -P.wid / 2 }, { -P.len / 2, P.wid / 2 }, { -P.len / 2, -P.wid / 2 } };
            for (int i = 0; i < 4; i++)
            {
                float l = pts[i, 0], w = pts[i, 1];
                float x = P.x + P.fx * l - P.fz * w, z = P.z + P.fz * l + P.fx * w;
                string c = Road.Classify(x, z);
                if (c == "wall") hit = true;
                else if (c == "side") kerb = true;
            }
            if (hit)
            {
                P.x = ox; P.z = oz;
                if (Mathf.Abs(P.v) > 2.5f) Fault("CRASH_OBJ", 4);
                P.v *= -.15f;
            }
            string cc = Road.Classify(P.x, P.z);
            if (cc == "side" || (kerb && Mathf.Abs(P.v) > 1)) Fault("CURB", 6);
            if (cc == "grass") Fault("OFFROAD", 8);
        }
    }
}

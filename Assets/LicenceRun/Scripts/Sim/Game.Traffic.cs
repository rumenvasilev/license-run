// Licence Run — Apache License 2.0
// AI traffic (IDM car-following, junction rules) and pedestrians.
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public partial class Game
    {
        public readonly List<AICar> AI = new List<AICar>();
        readonly List<Mover> movers = new List<Mover>();
        readonly List<PedSlot> pedPool = new List<PedSlot>();

        static readonly Dictionary<string, string> clsOf = new Dictionary<string, string>
        {
            { "car", "B" }, { "van", "B" }, { "moto", "A" }, { "truck", "C" }, { "bus", "D" }
        };

        List<Mover> Vehicles()
        {
            movers.Clear();
            foreach (var a in AI) movers.Add(a);
            if (P.ok) movers.Add(P);
            return movers;
        }

        void SpawnAI()
        {
            foreach (var a in AI) if (a.view != null) a.view.Destroy();
            AI.Clear();
            var plan = new List<KeyValuePair<string, string>>();
            for (int k = 0; k < 18; k++) plan.Add(new KeyValuePair<string, string>("town", k < 12 ? "car" : k < 14 ? "van" : k < 15 ? "bus" : k < 16 ? "truck" : "moto"));
            for (int k = 0; k < 6; k++) plan.Add(new KeyValuePair<string, string>("r", k < 4 ? "car" : k < 5 ? "truck" : "van"));
            for (int k = 0; k < 10; k++) plan.Add(new KeyValuePair<string, string>("m", k < 7 ? "car" : k < 9 ? "truck" : "van"));
            foreach (var pz in plan)
            {
                string zone = pz.Key, type = pz.Value;
                var pool = Road.edges.FindAll(e => e.len > 40 && (zone == "town" ? e.kind == "town" : zone == "m" ? e.kind == "mw" : (e.kind == "country" || e.kind == "over")));
                if (pool.Count == 0) continue;
                for (int tries = 0; tries < 30; tries++)
                {
                    var e = U.Pick(pool);
                    int dir = e.oneway || Random.value < .5f ? 1 : -1;
                    int lane = e.lanes > 1 ? (Random.value < .35f ? 1 : 0) : 0;
                    float s = U.Rnd(10, e.len - 10);
                    var from = dir > 0 ? e.a : e.b; var to = dir > 0 ? e.b : e.a;
                    bool clash = false;
                    foreach (var o in AI) if (o.e == e && o.from == from && Mathf.Abs(o.s - s) < 18) { clash = true; break; }
                    if (clash) continue;
                    if (P.ok && (P.e == e || P.startE == e)) continue;
                    var view = world.CreateVehicle(type, U.Pick(GameData.PAL));
                    string cls = clsOf[type];
                    var sz = GameData.VehSize[type];
                    var a = new AICar
                    {
                        type = type, cls = cls, view = view, len = sz.x, wid = sz.y, e = e, from = from, to = to, s = s, lane = lane,
                        lat = Road.LaneLat(e, lane), vf = U.Rnd(.86f, 1.02f), fast = lane == 1, patience = U.Rnd(3, 6), headNode = to,
                        inArm = Road.ArmOfEdge(to, e)
                    };
                    var lim = Road.LimitFor(e, cls);
                    a.v = Mathf.Min(10, (lim.HasValue ? lim.Value : 100) / 3.6f * .7f);
                    AI.Add(a);
                    break;
                }
            }
        }

        /// <summary>Point, height and travel direction at distance s along the edge from node 'from'.</summary>
        static void Along(Edge e, Node from, float s, out float x, out float z, out float y, out float dx, out float dz)
        {
            float tx, tz;
            bool fwd = from == e.a;
            e.At(fwd ? s : e.len - s, out x, out z, out y, out tx, out tz);
            dx = fwd ? tx : -tx; dz = fwd ? tz : -tz;
        }

        void AiPos(AICar a)
        {
            if (a.edgeMode)
            {
                float x, z, y, dx, dz;
                Along(a.e, a.from, a.s, out x, out z, out y, out dx, out dz);
                a.fx = dx; a.fz = dz;
                a.x = x - dz * a.lat;
                a.z = z + dx * a.lat;
                a.y = y;
                float y2, x2, z2, d2x, d2z;
                Along(a.e, a.from, Mathf.Min(a.e.len, a.s + 4), out x2, out z2, out y2, out d2x, out d2z);
                float yb, xb, zb, dbx, dbz;
                Along(a.e, a.from, Mathf.Max(0, a.s - 4), out xb, out zb, out yb, out dbx, out dbz);
                a.pitch = Mathf.Atan2(y2 - yb, Mathf.Max(1f, U.Hypot(x2 - xb, z2 - zb)));
            }
            else
            {
                var p = Road.BezAt(a.B, a.u);
                a.x = p.x; a.z = p.z; a.fx = p.dx; a.fz = p.dz; a.y = p.y;
                a.pitch = Mathf.Atan2(a.B.p2.y - a.B.p0.y, Mathf.Max(1f, a.B.len));
            }
        }

        /// <summary>Sharpest heading change on the next 'look' metres (radians), for slowing into curves.</summary>
        static float CurveAhead(AICar a, float look)
        {
            float x, z, y, d0x, d0z, d1x, d1z;
            Along(a.e, a.from, a.s, out x, out z, out y, out d0x, out d0z);
            float best = 0;
            for (float k = 10; k <= look; k += 10)
            {
                if (a.s + k > a.e.len) break;
                Along(a.e, a.from, a.s + k, out x, out z, out y, out d1x, out d1z);
                float c = Mathf.Acos(U.Clamp(d0x * d1x + d0z * d1z, -1, 1)) / k;
                if (c > best) best = c;
            }
            return best; // curvature, 1/m
        }

        void ChooseNext(AICar a)
        {
            var n = a.to;
            int inA = Road.ArmOfEdge(n, a.e);
            var opts = new List<int>();
            for (int d = 0; d < n.deg; d++) if (d != inA && n.arms[d].CanLeave(n)) opts.Add(d);
            int dd;
            if (opts.Count == 0) dd = inA; // dead end: turn round
            else
            {
                dd = U.Pick(opts);
                int st = Road.StraightOut(n, inA);
                float keep = n.junction ? .45f : n.kind == "diverge" ? .75f : 0f;
                if (st >= 0 && Random.value < keep) dd = st;
            }
            a.inArm = inA;
            a.outArm = dd;
            a.next = dd >= 0 ? n.arms[dd] : null;
        }

        static float Idm(float v, float v0, float gap, float dv, float acc, float s0)
        {
            const float b = 3, T = 1.2f;
            float ss = s0 + Mathf.Max(0, v * T + v * dv / (2 * Mathf.Sqrt(acc * b)));
            float r = acc * (1 - Mathf.Pow(Mathf.Max(v, 0) / Mathf.Max(v0, .1f), 4));
            if (gap < 1e8f) { float q = ss / Mathf.Max(gap, .1f); r -= acc * q * q; }
            return U.Clamp(r, -9, acc);
        }

        void LeaderGap(Mover a, float range, bool same, out float gap, out float lv)
        {
            gap = 1e9f; lv = 0;
            foreach (var o in Vehicles())
            {
                if (o == a) continue;
                if (same && o.fx * a.fx + o.fz * a.fz < .7f) continue;
                if (Mathf.Abs(o.y - a.y) > 3) continue; // on a bridge above or a road below
                float rx = o.x - a.x, rz = o.z - a.z, al = rx * a.fx + rz * a.fz;
                if (al <= 0 || al > range) continue;
                float la = Mathf.Abs(-rx * a.fz + rz * a.fx);
                if (la > (a.wid + o.wid) / 2 + .4f) continue;
                float g = al - (a.len + o.len) / 2;
                if (g < gap) { gap = g; lv = o.v * (o.fx * a.fx + o.fz * a.fz); }
            }
        }

        bool BlockedAt(AICar a, Node n)
        {
            foreach (var o in Vehicles())
            {
                if (o == a) continue;
                if (Waiting(o)) continue;
                if (o.inNode == n)
                {
                    if (o.inArm != a.inArm && Road.Conflict(n, a.inArm, a.outArm, o.inArm, o.outArm)) return true;
                    continue;
                }
                if (o.headNode == n && o.inArm >= 0 && o.distLine < 38 && Mathf.Abs(o.y - a.y) < 4)
                {
                    if (Road.MustYield(n, a.inArm, a.outArm, o.inArm, o.outArm))
                    {
                        float eta = o.distLine / Mathf.Max(o.v, .6f);
                        if (eta < 4.5f) return true;
                    }
                }
            }
            return false;
        }

        /// <summary>The player standing still at (or just inside) a junction is giving way: traffic with
        /// right of way must not wait for them, or both wait for ever.</summary>
        bool Waiting(Mover o)
        {
            return o == P && P.stillT > 1.2f;
        }

        bool ExitBlocked(AICar a)
        {
            var n = a.to;
            if (a.next == null || a.outArm < 0) return false;
            var b = Road.Bnd(n, a.outArm, true, 0);
            float X = b.x + b.dx * (a.len / 2 + 1.5f), Z = b.z + b.dz * (a.len / 2 + 1.5f);
            foreach (var o in Vehicles())
            {
                if (o == a || o.inNode == n) continue;
                if (U.Hypot(o.x - X, o.z - Z) < (o.len + a.len) / 2 + 1 && o.v < 2 && o.fx * b.dx + o.fz * b.dz > .5f) return true;
            }
            return false;
        }

        bool LineStop(AICar a, float dist, float dt)
        {
            var n = a.to;
            if (a.inArm < 0) return false;
            if (n.kind == "merge")
            {
                // from the slip road: give way to traffic on the carriageway
                if (a.e.kind != "ramp" || dist > 30) return false;
                return BlockedAt(a, n);
            }
            if (!n.junction) return false;
            string c = n.ctl[a.inArm];
            if (dist < 12 && ExitBlocked(a)) return true;
            if (c == "light")
            {
                var L = Road.LightState(n, a.inArm, simT);
                if (L.st == "R" || L.st == "RY") return true;
                if (L.st == "Y" && dist > a.v * 1.4f + 1) return true;
            }
            if (c == "stop" && !a.stopped)
            {
                if (dist < 2 && a.v < .3f) a.stopped = true;
                else return true;
            }
            if (dist < 24)
            {
                if (BlockedAt(a, n))
                {
                    if (a.v < .3f) a.waitT += dt;
                    if (a.waitT > a.patience)
                    {
                        bool any = false;
                        foreach (var o in Vehicles()) if (o != a && o.inNode == n && !Waiting(o)) { any = true; break; }
                        if (!any) return false;
                    }
                    return true;
                }
                a.waitT = 0;
            }
            return false;
        }

        void UpdAI(AICar a, float dt)
        {
            var e = a.e;
            if (a.edgeMode)
            {
                if (a.next == null) ChooseNext(a);
                var lm = Road.LimitFor(e, a.cls);
                float lim = (lm.HasValue ? lm.Value : (a.fast ? 150 : 125)) / 3.6f * a.vf * (a.fast && e.zone == "m" ? 1.12f : 1f);
                float front = a.s + a.len / 2, endS = e.len;
                a.distLine = endS - .4f - front;
                a.headNode = a.to;
                a.inNode = null;
                float gap, lv;
                LeaderGap(a, 70, false, out gap, out lv);
                float s0 = 2.2f;
                string nT = a.to.junction ? Road.TurnOf(a.to, a.inArm, a.outArm) : "S";
                float v0 = lim;
                if (a.distLine < 45 && a.to.junction && nT != "S")
                    v0 = Mathf.Min(v0, Mathf.Max(nT == "R" ? 5 : 7, Mathf.Sqrt(2 * 2.2f * Mathf.Max(a.distLine, 0) + (nT == "R" ? 25 : 49))));
                if (!a.to.junction && a.distLine < 70 && a.inArm >= 0 && a.outArm >= 0)
                {
                    bool sharp = Mathf.Abs(Road.TurnAngle(a.to, a.inArm, a.outArm)) > 1f;
                    if (sharp) v0 = Mathf.Min(v0, Mathf.Sqrt(2 * 2.5f * Mathf.Max(a.distLine, 0) + (a.to.town ? 49 : 225)));
                }
                // bends along the road: lateral acceleration at most ~2.5 m/s²
                float curv = CurveAhead(a, 50);
                if (curv > .002f) v0 = Mathf.Min(v0, Mathf.Max(6f, Mathf.Sqrt(2.5f / curv)));
                // grades: heavy vehicles slow down uphill
                if ((a.cls == "C" || a.cls == "D") && a.pitch > .03f) v0 *= Mathf.Max(.6f, 1 - (a.pitch - .03f) * 6);
                if (a.distLine < 55 && LineStop(a, a.distLine, dt))
                {
                    if (a.distLine < gap) { gap = a.distLine; lv = 0; s0 = .3f; }
                }
                foreach (var c in e.cross)
                {
                    float cs = a.from == e.a ? c.s : e.len - c.s, d = cs - 3.2f - front;
                    if (d > -1.5f && d < 40 && CBlocked(c))
                    {
                        if (d < gap) { gap = Mathf.Max(d, 0); lv = 0; s0 = .3f; }
                    }
                }
                if (e.kind == "mw" && e.lanes > 1)
                {
                    float remain = e.len - a.s;
                    bool exiting = a.next != null && a.next.kind == "ramp";
                    bool ends = a.to.kind == "end" || a.to.junction;
                    int want = a.fast && !(exiting && remain < 700) && !(ends && remain < 300) ? 1 : 0;
                    if (want != a.lane) { a.lane = want; a.blink = want == 1 ? "L" : "R"; a.blinkT = 3; }
                }
                float tl = Road.LaneLat(e, a.lane);
                a.lat += U.Clamp(tl - a.lat, -1.6f * dt, 1.6f * dt);
                if (Mathf.Abs(tl - a.lat) < .05f && !(a.blinkT > 0)) a.blink = null;
                float acc = Idm(a.v, v0, gap, a.v - lv, a.cls == "C" || a.cls == "D" ? 1.2f : 2.2f, s0);
                a.v = Mathf.Max(0, a.v + acc * dt);
                a.braking = acc < -1;
                a.s += a.v * dt;
                if (a.distLine < 40 && a.to.junction)
                {
                    string tt = Road.TurnOf(a.to, a.inArm, a.outArm);
                    a.blink = tt == "L" ? "L" : tt == "R" ? "R" : a.blink;
                }
                else if (a.distLine < 120 && a.next != null && a.to.kind == "diverge" && a.next.kind == "ramp") a.blink = "R";
                else if (a.distLine < 80 && a.to.kind == "merge" && e.kind == "ramp") a.blink = "L";
                if (a.s >= e.len && a.next == null) ChooseNext(a);
                if (a.s >= e.len && a.next == null) { a.s = e.len; a.v = 0; } // nowhere to go
                else if (a.s >= e.len)
                {
                    var n = a.to;
                    int laneIn = Road.LaneAt(e, a.lat);
                    if (a.inArm < 0) a.inArm = Road.ArmOfEdge(n, e);
                    if (a.outArm < 0 || a.next == null) ChooseNext(a);
                    // through a merge / diverge the lane is kept; elsewhere traffic leaves in the right lane
                    a.laneOut = !n.junction && a.next != null && a.next.lanes > laneIn ? laneIn : 0;
                    a.B = Road.MakeBez(n, a.inArm, a.outArm, Mathf.Max(0, laneIn), a.laneOut);
                    a.edgeMode = false;
                    a.u = 0;
                    a.inNode = n;
                    a.headNode = null;
                    a.stopped = false;
                    a.waitT = 0;
                }
            }
            else
            {
                var n = a.to;
                a.nw = a.v < .2f ? a.nw + dt : 0;
                float gap, lv;
                LeaderGap(a, 30, a.nw > 1.5f, out gap, out lv);
                string tt = Road.TurnOf(n, a.inArm, a.outArm);
                var lm = Road.LimitFor(a.next ?? e, a.cls);
                float vl = (lm.HasValue ? lm.Value : 125) / 3.6f;
                float turn = Mathf.Abs(Road.TurnAngle(n, a.inArm, a.outArm));
                float v0 = !n.junction ? (turn > 1f ? (n.town ? 7 : 15) : vl)
                    : tt == "R" ? 5.5f : tt == "L" ? 7.5f : Mathf.Min(vl, 110 / 3.6f);
                float acc = Idm(a.v, v0, gap, a.v - lv, 2, 1.5f);
                a.v = Mathf.Max(0, a.v + acc * dt);
                a.braking = acc < -1;
                a.u += a.v * dt / a.B.len;
                if (a.u >= 1)
                {
                    var ne = a.next;
                    a.from = n;
                    a.to = Road.Other(ne, n);
                    a.e = ne;
                    a.s = 0;
                    a.lane = Mathf.Min(a.laneOut, Mathf.Max(0, ne.lanes - 1));
                    a.lat = Road.LaneLat(ne, a.lane);
                    a.edgeMode = true;
                    a.next = null;
                    a.inNode = null;
                    a.inArm = -1;
                    a.outArm = -1;
                    a.blink = null;
                    a.blinkT = 0;
                    if (ne.kind == "mw" && !(e.kind == "mw")) a.fast = Random.value < .35f;
                    ChooseNext(a);
                }
            }
            if (a.blinkT > 0) a.blinkT -= dt;
            AiPos(a);
            bool on = Mathf.FloorToInt(simT * 2.5f) % 2 == 0;
            if (a.view != null)
            {
                a.view.SetPose(a.x, a.y, a.z, Mathf.Atan2(a.fx, a.fz), 0, a.pitch);
                a.view.SetBrake(a.braking || a.v < .2f);
                a.view.SetIndicators(a.blink == "L" && on, a.blink == "R" && on);
            }
        }

        // ---------- pedestrians ----------
        void BuildPeds()
        {
            for (int k = 0; k < 20; k++)
            {
                var g = world.CreatePed();
                g.SetActive(false);
                pedPool.Add(new PedSlot { g = g });
            }
        }

        bool OnCrossing(Crossing c, float margin)
        {
            foreach (var o in Vehicles())
            {
                // along the road = across the crossing's own direction (rx, rz)
                float px = o.x - c.x, pz = o.z - c.z, al = px * c.rz - pz * c.rx, pp = Mathf.Abs(px * c.rx + pz * c.rz);
                if (pp < c.e.half + 1 && Mathf.Abs(al) < o.len / 2 + margin && Mathf.Abs(o.y - c.y) < 3) return true;
            }
            return false;
        }

        bool CBlocked(Crossing c)
        {
            foreach (var p in c.peds) if (p.st == "cross" || (p.st == "wait" && p.t > .6f)) return true;
            return false;
        }

        void UpdPeds(float dt)
        {
            foreach (var c in Road.crossings)
            {
                c.next -= dt;
                if (c.next < 0 && c.peds.Count < 2)
                {
                    c.next = U.Rnd(6, 16);
                    var pl = pedPool.Find(p => !p.busy);
                    if (pl != null && !OnCrossing(c, 40))
                    {
                        pl.busy = true;
                        pl.g.SetActive(true);
                        int side = Random.value < .5f ? 1 : -1;
                        c.peds.Add(new Ped { pl = pl, lat = side * c.L, dir = -side, st = "wait", t = 0 });
                    }
                }
                foreach (var p in c.peds)
                {
                    p.t += dt;
                    if (p.st == "wait" && p.t > 1.3f && !OnCrossing(c, 2.5f)) p.st = "cross";
                    if (p.st == "cross") p.lat += p.dir * 1.35f * dt;
                    p.x = c.x + c.rx * p.lat;
                    p.z = c.z + c.rz * p.lat;
                    p.hasPos = true;
                    float bob = p.st == "cross" ? Mathf.Abs(Mathf.Sin(p.t * 7)) * .05f : 0;
                    p.pl.g.transform.position = U.W(p.x, c.y + .15f + bob, p.z);
                    p.pl.g.transform.rotation = U.Yaw(Mathf.Atan2(c.rx * p.dir, c.rz * p.dir));
                    if (p.st == "cross" && p.lat * p.dir >= c.L)
                    {
                        p.st = "done";
                        p.pl.busy = false;
                        p.pl.g.SetActive(false);
                    }
                }
                c.peds.RemoveAll(p => p.st == "done");
            }
        }
    }
}

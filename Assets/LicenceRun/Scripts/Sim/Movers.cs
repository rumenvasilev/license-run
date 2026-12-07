// Licence Run — Apache License 2.0
using System.Collections.Generic;

namespace LicenceRun
{
    /// <summary>Anything that drives: AI traffic and the player.</summary>
    public class Mover
    {
        public float x, z, y, pitch, fx = 0, fz = 1, v, len = 4.3f, wid = 1.8f;
        public Node inNode, headNode;
        public int inArm = -1, outArm = -1;
        public float distLine = 99;
        public VehicleView view;
    }

    public class AICar : Mover
    {
        public string type, cls;
        public Edge e, next;
        public Node from, to;
        public float s, lat, vf, blinkT, patience, waitT, u, nw;
        public int lane, laneOut;
        public bool edgeMode = true, fast, stopped, braking;
        public string blink;
        public Bez B;
    }

    public class Approach
    {
        public Node n;
        public int arm;
        public float minV = 99, mv, pdl;
        public string ind;
        public bool crossed;
        public LightSt ls;
    }

    public class SnapItem { public int arm, outA; public bool inN; public float dl, v; }

    public class Entry
    {
        public Node n;
        public int arm;
        public string ind;
        public List<SnapItem> snap = new List<SnapItem>();
    }

    public class PlayerCar : Mover
    {
        public bool ok;
        public float h, steer;
        public int? lim = 50;
        public int? limPrev;
        public bool limPrevSet;
        public string zone = "u";
        public VehicleSpec sp;
        public bool belt, beltDone, revIn;
        public string ind;
        public float? indH;
        public Edge e;
        public int dirS = 1;
        public Node fromNode;
        public float? prevAl;
        public float al, lat;
        public int lane;
        public Edge laneE;
        public bool justExited;
        public float stillT;   // seconds standing still
        public float onLeft, keepT, slowT, tailT, harshT, stopT;
        public Approach app;
        public Entry entry;
        public Dictionary<AICar, float> overT = new Dictionary<AICar, float>();
        public Node startFrom, startTo;
        public Edge startE;
        // autopilot / test hook: steering -1..1, throttle -1..1
        public bool auto;
        public float autoSt, autoT;
    }

    public class PedSlot
    {
        public UnityEngine.GameObject g;
        public bool busy;
    }

    public class Ped
    {
        public PedSlot pl;
        public float lat, t, x, z;
        public int dir;
        public string st;
        public bool hasPos;
    }
}

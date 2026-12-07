// Licence Run — Apache License 2.0
// Scoring per country: Germany (fault points, simplified), France (31-point grid), Bulgaria (IAAA points).
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public struct ScoreHud
    {
        public string label, big, of, extra;
        public float frac;
        public Color bar;
    }

    public abstract class ScoreModel
    {
        public bool failed;
        public string reason;
        public abstract void Add(string code, string sev, float simT);
        public abstract bool Pass();
        public abstract ScoreHud Hud();

        public static readonly Color Amb = GameData.Hex(0xffb627), Red = GameData.Hex(0xff4d5e), Grn = GameData.Hex(0x4be38a);

        public static ScoreModel Make(string cc)
        {
            if (cc == "de") return new ScoreDE();
            if (cc == "fr") return new ScoreFR();
            if (cc == "nl") return new ScoreNL();
            return new ScoreBG();
        }
    }

    public class ScoreDE : ScoreModel
    {
        public int minor;
        readonly Dictionary<string, int> cnt = new Dictionary<string, int>();

        public override void Add(string c, string s, float simT)
        {
            if (s == "S") { failed = true; reason = "S:" + c; }
            else if (s != "i")
            {
                minor += s == "M" ? 2 : 1;
                int n; cnt.TryGetValue(c, out n); cnt[c] = n + 1;
                if (minor >= 6 || cnt[c] >= 3) { failed = true; reason = "accum"; }
            }
        }

        public override bool Pass() { return !failed; }

        public override ScoreHud Hud()
        {
            return new ScoreHud { label = S.t("deMinor"), big = minor.ToString(), of = " / 6", frac = Mathf.Min(1, minor / 6f), bar = minor >= 4 ? Red : Amb };
        }
    }

    public class ScoreFR : ScoreModel
    {
        public readonly Dictionary<string, int> pts = new Dictionary<string, int>();
        public bool elim;
        float lastBonus = -99;

        public ScoreFR() { foreach (var kv in GameData.CATS) pts[kv.Key] = kv.Value; }

        public override void Add(string c, string s, float simT)
        {
            if (s == "S") { elim = true; failed = true; reason = "S:" + c; return; }
            string k = GameData.FrCat(c);
            if (s == "i")
            {
                if (simT - lastBonus < 8) return;
                lastBonus = simT;
            }
            int cur; pts.TryGetValue(k, out cur);
            pts[k] = Mathf.Max(0, cur - (s == "M" ? 2 : 1));
            if (Total() < 20) { failed = true; reason = "low"; }
        }

        public int Total() { int t = 0; foreach (var v in pts.Values) t += v; return t; }
        public override bool Pass() { return !elim && Total() >= 20; }

        public override ScoreHud Hud()
        {
            int tt = Total();
            return new ScoreHud { label = S.t("frScore"), big = tt.ToString(), of = " / 31", frac = tt / 31f, bar = tt < 23 ? Red : Grn };
        }
    }

    /// <summary>The Netherlands (CBR): no points; the examiner judges the whole drive and may stop the test for
    /// dangerous driving. Game rule: a dangerous fault ends the test, the same mistake a third time fails it.</summary>
    public class ScoreNL : ScoreModel
    {
        public int notes, worst;
        readonly Dictionary<string, int> cnt = new Dictionary<string, int>();

        public override void Add(string c, string s, float simT)
        {
            if (s == null || s == "i") return;
            if (s == "S") { failed = true; reason = "S:" + c; return; }
            notes++;
            int n; cnt.TryGetValue(c, out n); cnt[c] = n + 1;
            worst = Mathf.Max(worst, n + 1);
            if (cnt[c] >= 3 && !failed) { failed = true; reason = "repeat"; }
        }

        public override bool Pass() { return !failed; }

        public override ScoreHud Hud()
        {
            return new ScoreHud { label = S.t("nlNotes"), big = notes.ToString(), of = "", frac = Mathf.Min(1, worst / 3f), bar = worst >= 2 ? Red : Amb, extra = worst + "/3 " + S.t("nlRepeat") };
        }
    }

    public class ScoreBG : ScoreModel
    {
        public int pts, maj;

        public override void Add(string c, string s, float simT)
        {
            if (s == "i") return;
            if (s == "m") pts += 1;
            else if (s == "M") { pts += 3; maj += 3; }
            else pts += 10;
            if (pts >= 10) { failed = true; reason = s == "S" ? "S:" + c : "pts"; }
            else if (maj > 6) { failed = true; reason = "pts"; }
        }

        public override bool Pass() { return !failed; }

        public override ScoreHud Hud()
        {
            return new ScoreHud { label = S.t("bgPts"), big = pts.ToString(), of = " / 10", frac = Mathf.Min(1, pts / 10f), bar = pts >= 6 ? Red : Amb, extra = maj + "/6 " + S.t("bgMajor") };
        }
    }
}

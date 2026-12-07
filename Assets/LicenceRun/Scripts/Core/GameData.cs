// Licence Run — Apache License 2.0
// Rule tables and texts (exported from the original web game into Resources/Data/data.json).
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public class SpeedLimits
    {
        public int u, r;
        public int? m; // null = no general motorway limit
    }

    public class Country
    {
        public string id;
        public int i;
        public Dictionary<string, SpeedLimits> lim = new Dictionary<string, SpeedLimits>();
        public string town, tsBg, tsFg, tsBd, mw, zw;
        public bool ra;
    }

    public class VehicleSpec
    {
        public float acc, brake, vmax, wb, steer, vk, len, wid, aRev, vRev, cd, ch;
        public string mesh;
    }

    public static class GameData
    {
        static bool loaded;
        static Dictionary<string, object> T, F, SEVd, FRCATd, CATNd, SCOREd;
        public static readonly Dictionary<string, Country> CO = new Dictionary<string, Country>();
        public static readonly Dictionary<string, VehicleSpec> SPEC = new Dictionary<string, VehicleSpec>();
        public static readonly List<KeyValuePair<string, int>> CATS = new List<KeyValuePair<string, int>>();
        public static readonly List<Color> PAL = new List<Color>();
        public static readonly Dictionary<string, Vector2> VehSize = new Dictionary<string, Vector2>();

        public static void Load()
        {
            if (loaded) return;
            loaded = true;
            var root = MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/data").text));
            T = MiniJson.Obj(root["T"]);
            F = MiniJson.Obj(root["F"]);
            SEVd = MiniJson.Obj(root["SEV"]);
            FRCATd = MiniJson.Obj(root["FRCAT"]);
            CATNd = MiniJson.Obj(root["CATN"]);
            SCOREd = MiniJson.Obj(root["SCORE"]);
            foreach (var kv in MiniJson.Obj(root["CO"]))
            {
                var o = MiniJson.Obj(kv.Value);
                var c = new Country { id = kv.Key, i = (int)MiniJson.F(o["i"]) };
                foreach (var lk in MiniJson.Obj(o["lim"]))
                {
                    var l = MiniJson.Obj(lk.Value);
                    var sl = new SpeedLimits { u = (int)MiniJson.F(l["u"]), r = (int)MiniJson.F(l["r"]) };
                    if (l["m"] != null) sl.m = (int)MiniJson.F(l["m"]);
                    c.lim[lk.Key] = sl;
                }
                c.town = MiniJson.S(o["town"]);
                var ts = MiniJson.Obj(o["ts"]);
                c.tsBg = MiniJson.S(ts["bg"]); c.tsFg = MiniJson.S(ts["fg"]); c.tsBd = MiniJson.S(ts["bd"]);
                c.mw = MiniJson.S(o["mw"]);
                c.ra = (bool)o["ra"];
                c.zw = MiniJson.S(o["zw"]);
                CO[kv.Key] = c;
            }
            foreach (var kv in MiniJson.Obj(root["SPEC"]))
            {
                var o = MiniJson.Obj(kv.Value);
                SPEC[kv.Key] = new VehicleSpec
                {
                    acc = MiniJson.F(o["acc"]), brake = MiniJson.F(o["brake"]), vmax = MiniJson.F(o["vmax"]),
                    wb = MiniJson.F(o["wb"]), steer = MiniJson.F(o["steer"]), vk = MiniJson.F(o["vk"]),
                    len = MiniJson.F(o["len"]), wid = MiniJson.F(o["wid"]), aRev = MiniJson.F(o["aRev"]),
                    vRev = MiniJson.F(o["vRev"]), cd = MiniJson.F(o["cd"]), ch = MiniJson.F(o["ch"]),
                    mesh = MiniJson.S(o["mesh"])
                };
            }
            foreach (var c in MiniJson.Arr(root["CATS"]))
            {
                var a = MiniJson.Arr(c);
                CATS.Add(new KeyValuePair<string, int>(MiniJson.S(a[0]), (int)MiniJson.F(a[1])));
            }
            foreach (var p in MiniJson.Arr(root["PAL"])) PAL.Add(Hex((int)MiniJson.F(p)));
            var vs = MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/vehicles").text));
            foreach (var kv in vs)
            {
                var o = MiniJson.Obj(kv.Value);
                VehSize[kv.Key] = new Vector2(MiniJson.F(o["L"]), MiniJson.F(o["W"]));
            }
        }

        public static Color Hex(int rgb)
        {
            return new Color(((rgb >> 16) & 255) / 255f, ((rgb >> 8) & 255) / 255f, (rgb & 255) / 255f, 1f);
        }

        public static Color Html(string s)
        {
            Color c;
            return ColorUtility.TryParseHtmlString(s, out c) ? c : Color.white;
        }

        // menu texts added with the per-country towns (not in the web version's data.json)
        static readonly Dictionary<string, string[]> extraText = new Dictionary<string, string[]>
        {   //                 en            de            fr            bg
            { "townStyle", new[] { "Town",     "Stadt",    "Ville",    "Град" } },
            { "auto",      new[] { "Auto",     "Auto",     "Auto",     "Авто" } },
            { "ny",        new[] { "New York", "New York", "New York", "Ню Йорк" } },
            { "berlin",    new[] { "Berlin",   "Berlin",   "Berlin",   "Берлин" } },
            { "paris",     new[] { "Paris",    "Paris",    "Paris",    "Париж" } },
            { "sofia",     new[] { "Sofia",    "Sofia",    "Sofia",    "София" } },
        };

        public static string Text(string lang, string key)
        {
            object o;
            string[] ex;
            if (extraText.TryGetValue(key, out ex)) return ex[lang == "de" ? 1 : lang == "fr" ? 2 : lang == "bg" ? 3 : 0];
            var tl = MiniJson.Obj(T.TryGetValue(lang, out o) ? o : null);
            if (tl != null && tl.TryGetValue(key, out o) && o != null) return (string)o;
            var en = MiniJson.Obj(T["en"]);
            if (en.TryGetValue(key, out o) && o != null) return (string)o;
            return key;
        }

        public static string[] Fault(string code, string lang)
        {
            var f = MiniJson.Obj(F[code]);
            object o;
            var a = MiniJson.Arr(f.TryGetValue(lang, out o) ? o : f["en"]);
            return new[] { (string)a[0], (string)a[1] };
        }

        /// <summary>Severity of a fault for a country index: m, M, S, i or null.</summary>
        public static string Sev(string code, int countryIndex)
        {
            object o;
            if (!SEVd.TryGetValue(code, out o)) return null;
            return MiniJson.Arr(o)[countryIndex] as string;
        }

        public static string FrCat(string code)
        {
            object o;
            return FRCATd.TryGetValue(code, out o) ? (string)o : "risk";
        }

        public static string CatName(string cat, string lang)
        {
            var d = MiniJson.Obj(CATNd[cat]);
            object o;
            return d.TryGetValue(lang, out o) ? (string)o : (string)d["en"];
        }

        public static string Score(string cc, string lang)
        {
            var d = MiniJson.Obj(SCOREd[cc]);
            object o;
            return d.TryGetValue(lang, out o) ? (string)o : (string)d["en"];
        }
    }
}

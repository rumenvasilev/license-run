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
            AddNetherlands();
            var vs = MiniJson.Obj(MiniJson.Parse(Resources.Load<TextAsset>("Data/vehicles").text));
            foreach (var kv in vs)
            {
                var o = MiniJson.Obj(kv.Value);
                VehSize[kv.Key] = new Vector2(MiniJson.F(o["L"]), MiniJson.F(o["W"]));
            }
        }

        // ---------------- the Netherlands (not in the web version's data.json)
        // Limits: RVV 1990 art. 20 (built-up areas: 50 for motor vehicles), art. 21 (outside: 80; autosnelweg 130),
        // art. 22 (lorries and buses 80, T100 buses 100). On most motorways a 100 km/h limit applies 06:00–19:00
        // (Rijkswaterstaat): see MotorwayLimit. Place-name sign H1: blue with white letters. Traffic lights go
        // green, yellow, red (no red + yellow phase).
        static void AddNetherlands()
        {
            var c = new Country { id = "nl", i = 3, town = "Kleinwaarde", tsBg = "#0e4c92", tsFg = "#ffffff", tsBd = "#ffffff", mw = "#1c5bb0", ra = false, zw = "ZONE" };
            c.lim["A"] = new SpeedLimits { u = 50, r = 80, m = 130 };
            c.lim["B"] = new SpeedLimits { u = 50, r = 80, m = 130 };
            c.lim["C"] = new SpeedLimits { u = 50, r = 80, m = 80 };
            c.lim["D"] = new SpeedLimits { u = 50, r = 80, m = 80 };
            CO["nl"] = c;
        }

        /// <summary>Motorway limit for a class: the Netherlands lowers 130 to 100 from 06:00 to 19:00 on most motorways.</summary>
        public static int? MotorwayLimit(Country c, string cls, bool night)
        {
            var m = c.lim[cls].m;
            if (c.id == "nl" && !night && m.HasValue && m.Value > 100) return 100;
            return m;
        }

        // severities for the Netherlands: S = dangerous (the examiner may stop the test), M / m = noted mistakes
        static readonly Dictionary<string, string> sevNL = new Dictionary<string, string>
        {
            { "SPEED", "m" }, { "SPEED_HIGH", "S" }, { "TOO_SLOW", "m" }, { "RED_LIGHT", "S" }, { "AMBER", "m" }, { "STOP", "S" },
            { "YIELD", "S" }, { "PED", "S" }, { "NO_IND", "m" }, { "WRONG_IND", "m" }, { "LANE_NO_IND", "m" }, { "LEFT_LANE", "m" },
            { "ONCOMING", "S" }, { "WRONG_WAY", "S" }, { "KEEP_RIGHT", "m" }, { "OVERTAKE_RIGHT", "M" }, { "DISTANCE", "m" },
            { "SEATBELT", "m" }, { "CURB", "m" }, { "OFFROAD", "M" }, { "COLLISION", "S" }, { "HIT_PED", "S" }, { "CRASH_OBJ", "S" },
            { "REVERSE_MW", "S" },
        };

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
            { "nl",        new[] { "Netherlands", "Niederlande", "Pays-Bas", "Нидерландия" } },
            { "tag",       new[] {
                "A night-time driving exam in your browser. Drive a car, motorcycle, truck or bus through town, along country roads and onto the motorway — the examiner marks every move by the real rules of Germany, France, Bulgaria or the Netherlands.",
                "Eine nächtliche Fahrprüfung im Browser. Fahre Pkw, Motorrad, Lkw oder Bus durch die Stadt, über Landstraßen und auf die Autobahn — der Prüfer bewertet jeden Handgriff nach den echten Regeln von Deutschland, Frankreich, Bulgarien oder den Niederlanden.",
                "Un examen de conduite de nuit dans votre navigateur. Conduisez une voiture, une moto, un poids lourd ou un autocar en ville, sur route et sur autoroute — l’inspecteur note chaque geste selon les vraies règles de l’Allemagne, de la France, de la Bulgarie ou des Pays-Bas.",
                "Нощен шофьорски изпит в браузъра. Карайте кола, мотоциклет, камион или автобус през града, по извънградски пътища и по магистралата — изпитващият оценява всяко действие по реалните правила на Германия, Франция, България или Нидерландия." } },
            { "scoreNL",   new[] {
                "Dutch practical test (CBR, simplified): there are no fault points. The examiner judges the whole drive — whether you drive safely and independently — and may stop the test for dangerous driving such as a red light, ignoring right of way or endangering others. In this game a dangerous fault ends the test; other mistakes are noted, and the same mistake a third time fails you (a game rule: the CBR sets no fixed number).",
                "Niederländische Praxisprüfung (CBR, vereinfacht): Es gibt keine Fehlerpunkte. Der Prüfer beurteilt die ganze Fahrt — ob du sicher und selbstständig fährst — und kann die Prüfung bei gefährlichem Fahren abbrechen, etwa bei Rotlicht, missachteter Vorfahrt oder Gefährdung. Im Spiel beendet ein gefährlicher Fehler die Prüfung; andere Fehler werden notiert, und derselbe Fehler zum dritten Mal bedeutet Nichtbestehen (Spielregel: das CBR nennt keine feste Zahl).",
                "Examen pratique néerlandais (CBR, simplifié) : pas de points de faute. L’examinateur juge l’ensemble de la conduite — sûre et autonome ou non — et peut arrêter l’examen en cas de conduite dangereuse : feu rouge, refus de priorité, mise en danger. Dans le jeu, une faute dangereuse arrête l’examen ; les autres erreurs sont notées, et la même erreur une troisième fois entraîne l’échec (règle du jeu : le CBR ne fixe aucun nombre).",
                "Нидерландски практически изпит (CBR, опростено): няма наказателни точки. Изпитващият оценява цялото каране — дали карате безопасно и самостоятелно — и може да прекрати изпита при опасно каране: червен светофар, непропускане, създаване на опасност. В играта опасна грешка прекратява изпита; другите грешки се отбелязват, а една и съща грешка за трети път означава неиздържан изпит (правило на играта: CBR не определя точен брой)." } },
            { "nlNote",    new[] {
                "Netherlands: 130 km/h is the legal motorway limit, but most motorways have 100 km/h from 06:00 to 19:00. Here the motorway limit is 100 by day and 130 at night.",
                "Niederlande: Gesetzlich gelten 130 km/h auf Autobahnen, auf den meisten aber 100 km/h von 6 bis 19 Uhr. Im Spiel: 100 am Tag, 130 in der Nacht.",
                "Pays-Bas : la limite légale sur autoroute est de 130 km/h, mais la plupart des autoroutes sont limitées à 100 km/h de 6 h à 19 h. Ici : 100 le jour, 130 la nuit.",
                "Нидерландия: законовото ограничение по магистралите е 130 км/ч, но на повечето от 06:00 до 19:00 важи 100 км/ч. В играта: 100 през деня, 130 през нощта." } },
            { "nlHeavy",   new[] {
                "Netherlands: lorries and buses 80 km/h outside built-up areas and on motorways (buses approved as T100: 100).",
                "Niederlande: Lkw und Busse außerorts und auf Autobahnen 80 km/h (als T100 zugelassene Busse: 100).",
                "Pays-Bas : poids lourds et autocars 80 km/h hors agglomération et sur autoroute (autocars homologués T100 : 100).",
                "Нидерландия: камиони и автобуси 80 км/ч извън населено място и по магистрала (автобуси с одобрение T100: 100)." } },
            { "nlNotes",   new[] { "Mistakes noted", "Notierte Fehler", "Erreurs notées", "Отбелязани грешки" } },
            { "nlRepeat",  new[] { "same mistake", "gleicher Fehler", "même erreur", "еднаква грешка" } },
            { "rRepeat",   new[] { "The same mistake kept recurring.", "Derselbe Fehler kam immer wieder.", "La même erreur s’est répétée.", "Една и съща грешка се повтаряше." } },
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
            if (countryIndex == 3) { string s; return sevNL.TryGetValue(code, out s) ? s : null; }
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
            if (cc == "nl") return Text(lang, "scoreNL");
            var d = MiniJson.Obj(SCOREd[cc]);
            object o;
            return d.TryGetValue(lang, out o) ? (string)o : (string)d["en"];
        }
    }
}

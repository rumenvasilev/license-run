// Licence Run — Apache License 2.0
using UnityEngine;

namespace LicenceRun
{
    /// <summary>Menu choices, saved between sessions.</summary>
    public static class S
    {
        public static string cc = "de", lang = "en", cls = "B", mode = "exam", time = "night", route = "mix", town = "auto";

        public static void Load()
        {
            if (PlayerPrefs.HasKey("lr.cc"))
            {
                cc = PlayerPrefs.GetString("lr.cc", cc);
                lang = PlayerPrefs.GetString("lr.lang", lang);
                cls = PlayerPrefs.GetString("lr.cls", cls);
                mode = PlayerPrefs.GetString("lr.mode", mode);
                time = PlayerPrefs.GetString("lr.time", time);
                route = PlayerPrefs.GetString("lr.route", route);
                town = PlayerPrefs.GetString("lr.town", town);
            }
            else
            {
                switch (Application.systemLanguage)
                {
                    case SystemLanguage.German: lang = "de"; break;
                    case SystemLanguage.French: lang = "fr"; break;
                    case SystemLanguage.Bulgarian: lang = "bg"; break;
                }
            }
        }

        public static void Save()
        {
            PlayerPrefs.SetString("lr.cc", cc);
            PlayerPrefs.SetString("lr.lang", lang);
            PlayerPrefs.SetString("lr.cls", cls);
            PlayerPrefs.SetString("lr.mode", mode);
            PlayerPrefs.SetString("lr.time", time);
            PlayerPrefs.SetString("lr.route", route);
            PlayerPrefs.SetString("lr.town", town);
            PlayerPrefs.Save();
        }

        public static string Get(string key)
        {
            switch (key)
            {
                case "cc": return cc;
                case "lang": return lang;
                case "cls": return cls;
                case "mode": return mode;
                case "time": return time;
                case "town": return town;
                default: return route;
            }
        }

        public static void Set(string key, string v)
        {
            switch (key)
            {
                case "cc": cc = v; break;
                case "lang": lang = v; break;
                case "cls": cls = v; break;
                case "mode": mode = v; break;
                case "time": time = v; break;
                case "town": town = v; break;
                default: route = v; break;
            }
            Save();
        }

        public static bool Night { get { return time == "night"; } }
        /// <summary>The town to drive in: chosen in the menu, or by the country rules (auto).</summary>
        public static string CityKey { get { return town != "auto" ? town : cc == "fr" ? "paris" : cc == "bg" ? "sofia" : "berlin"; } }
        public static Country Co { get { return GameData.CO[cc]; } }

        public static string t(string key) { return GameData.Text(lang, key); }
    }
}

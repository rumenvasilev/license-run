// Licence Run — Apache License 2.0
// Menu, HUD, toasts and dialogs, built with UGUI at runtime.
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace LicenceRun
{
    public class GameUI
    {
        readonly Game game;
        RectTransform canvasRt, menu, hud, pauseDlg, resultDlg, touchRoot, credits;
        readonly List<KeyValuePair<Text, string>> bound = new List<KeyValuePair<Text, string>>();
        readonly Dictionary<string, List<KeyValuePair<Button, string>>> segs = new Dictionary<string, List<KeyValuePair<Button, string>>>();
        Text rulesText, startText, simNote, keysText;
        RectTransform rulesLimits;
        // hud
        Text whoText, scoreLabel, scoreBig, scoreExtra, iLabel, iDist, limText, zoneText, spdText, beltText, msgText, hintText;
        Image scoreBar, limImg, indLImg, indRImg, beltBox, iArrow;
        RectTransform scoreBarFill, toastRoot, whoFlagSlot;
        RawImage mapImage;
        RectTransform mapRt;
        Image mapMask;
        float msgUntil, hintUntil;
        readonly List<KeyValuePair<GameObject, float>> toasts = new List<KeyValuePair<GameObject, float>>();
        readonly Dictionary<string, Texture2D> arrows = new Dictionary<string, Texture2D>();
        string lastIns = "";
        Button resumeBtn;

        public GameUI(Game g) { game = g; }

        public static bool Touch { get { return Application.isMobilePlatform || Input.touchSupported && Input.mousePresent == false; } }

        public void Build()
        {
            UIKit.Init();
            foreach (var k in new[] { "L", "R", "S", "U", "follow", "dest", "indL", "indR" }) arrows[k] = Resources.Load<Texture2D>("UI/arrow_" + k);
            var cgo = new GameObject("UI", typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            var canvas = cgo.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 10;
            var sc = cgo.GetComponent<CanvasScaler>();
            sc.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            sc.referenceResolution = new Vector2(1280, 720);
            sc.matchWidthOrHeight = .5f;
            canvasRt = (RectTransform)cgo.transform;
            if (UnityEngine.Object.FindAnyObjectByType<EventSystem>() == null)
                new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
            BuildHud();
            BuildMenu();
            BuildPause();
            BuildResult();
            ApplyText();
        }

        Text Bind(Text t, string key) { bound.Add(new KeyValuePair<Text, string>(t, key)); t.text = S.t(key); return t; }

        // ================= menu =================
        void BuildMenu()
        {
            menu = UIKit.Stretch(UIKit.Rect("Menu", canvasRt));
            var bg = UIKit.Img(menu, "Shade", new Color(5 / 255f, 8 / 255f, 20 / 255f, .94f), null);
            UIKit.Stretch(bg.rectTransform);
            var grad = Resources.Load<Texture2D>("UI/hgrad");
            if (grad != null)
            {
                bg.color = new Color(0, 0, 0, 0);
                var ri = UIKit.Rect("Grad", menu).gameObject.AddComponent<RawImage>();
                ri.texture = grad;
                ri.color = new Color(5 / 255f, 8 / 255f, 20 / 255f, .96f);
                ri.raycastTarget = false;
                UIKit.Stretch(ri.rectTransform);
            }
            // left column (scrollable)
            var left = UIKit.Rect("Left", menu);
            left.anchorMin = new Vector2(0, 0); left.anchorMax = new Vector2(0, 1); left.pivot = new Vector2(0, 1);
            left.offsetMin = new Vector2(48, 24); left.offsetMax = new Vector2(48 + 580, -28);
            left.gameObject.AddComponent<Image>().color = new Color(0, 0, 0, 0);
            var col = UIKit.Scroll(left, 10, new RectOffset(0, 16, 0, 20));

            var logo = UIKit.Label(col, "LICENCE\n<color=#ffb627>RUN</color>", 70, UIKit.Ink, UIKit.fontBoldItalic);
            logo.lineSpacing = .82f;
            UIKit.LE(logo, -1, 132);
            var tag = Bind(UIKit.Label(col, "", 16, UIKit.Mut), "tag");
            UIKit.LE(tag, -1, -1, -1, -1);

            Seg(col, "country", "cc", new[] { "de", "fr", "bg", "nl" }, null, true, () => game.OnCountryChanged());
            Seg(col, "language", "lang", new[] { "en", "de", "fr", "bg" }, new[] { "English", "Deutsch", "Français", "Български" }, false, null);
            Seg(col, "vehicle", "cls", new[] { "B", "A", "C", "D" }, null, false, null);
            var row = UIKit.Rect("Row", col);
            UIKit.HLayout(row.gameObject, 40);
            Seg(row, "mode", "mode", new[] { "exam", "practice" }, null, false, null);
            Seg(row, "time", "time", new[] { "night", "day" }, null, false, () => game.SetTime());
            Seg(col, "route", "route", new[] { "mix", "town", "country", "mw", "full" }, null, false, null, true);
            Seg(col, "townStyle", "town", new[] { "auto", "ny", "berlin", "paris", "sofia" }, null, false, () => game.OnTownChanged(), true);

            var go = UIKit.Btn(col, "", UIKit.Amb, GameData.Hex(0x1a0d00), 24, () => game.StartGame(), UIKit.fontBoldItalic);
            UIKit.LE(go, 260, 58, -1, 58, 0);
            startText = UIKit.BtnText(go);
            keysText = Bind(UIKit.Label(col, "", 13, UIKit.Mut), "keys");

            var cb = UIKit.Btn(col, "Photo credits", new Color(1, 1, 1, .06f), UIKit.Mut, 12, () => credits.gameObject.SetActive(!credits.gameObject.activeSelf), UIKit.fontMed);
            UIKit.LE(cb, 150, 30, 150, 30, 0);
            credits = UIKit.Rect("Credits", col);
            var ct = UIKit.Label(credits, CreditsText(), 11, UIKit.Mut);
            UIKit.VLayout(credits.gameObject, 0);
            credits.gameObject.SetActive(false);

            // rules card
            var card = UIKit.PanelImg(menu, "Rules", UIKit.Panel);
            var crt = card.rectTransform;
            crt.anchorMin = crt.anchorMax = new Vector2(0, 1); crt.pivot = new Vector2(0, 1);
            crt.anchoredPosition = new Vector2(690, -48);
            crt.sizeDelta = new Vector2(420, 0);
            UIKit.VLayout(card.gameObject, 8, new RectOffset(22, 22, 20, 22));
            UIKit.Fit(card.gameObject, false, true);
            rulesText = UIKit.Label(crt, "", 14, GameData.Hex(0xcfd6ee));
            rulesLimits = UIKit.Rect("Limits", crt);
            UIKit.HLayout(rulesLimits.gameObject, 8);
            UIKit.LE(rulesLimits, -1, 84, -1, 84);
            rulesLimits.SetSiblingIndex(0);
            simNote = Bind(UIKit.Label(menu, "", 12, UIKit.Mut, null, TextAnchor.LowerRight), "simNote");
            UIKit.Place(simNote.rectTransform, new Vector2(1, 0), new Vector2(1, 0), new Vector2(-16, 12), new Vector2(420, 40));
        }

        static string CreditsText()
        {
            return "Towns: modelled in code. The New York streets follow photos from\n" +
                   "Wikimedia Commons by James Russiello (public domain), Beyond My Ken (CC BY-SA 4.0),\n" +
                   "Spencer Means (CC BY-SA 2.0), Frank Schulenburg (CC BY-SA 4.0) and Tomwsulcer (CC0)\n" +
                   "Textures, skies, bark and leaf scans — Poly Haven (CC0)\n" +
                   "Exo 2 font — SIL Open Font License 1.1\n" +
                   "Full list with links: NOTICE file in the repository.";
        }

        void Seg(Transform parent, string labelKey, string key, string[] vals, string[] names, bool flags, Action cb, bool small = false)
        {
            var box = UIKit.Rect("Field_" + key, parent);
            UIKit.VLayout(box.gameObject, 6, null, false);
            Bind(UIKit.Label(box, "", 13, UIKit.Mut, UIKit.fontBold), labelKey);
            var row = UIKit.Rect("Seg", box);
            UIKit.HLayout(row.gameObject, 6);
            var list = new List<KeyValuePair<Button, string>>();
            for (int i = 0; i < vals.Length; i++)
            {
                string v = vals[i];
                var b = UIKit.Btn(row, names != null ? names[i] : "", UIKit.BtnBg, UIKit.Ink, small ? 14 : 15, null, UIKit.fontBold);
                b.onClick.AddListener(() => { S.Set(key, v); RefreshSegs(); ApplyText(); if (cb != null) cb(); });
                var txt = UIKit.BtnText(b);
                if (names == null)
                {
                    string tk = v == "mix" ? "rMix" : v == "town" ? "rTown" : v == "country" ? "rCountry" : v == "mw" ? "rMw" : v == "full" ? "rFull" : v;
                    Bind(txt, tk);
                }
                if (flags)
                {
                    UIKit.Stretch(txt.rectTransform, 40, 4, 12, 4);
                    var f = UIKit.Flag(b.transform, v);
                    UIKit.Place(f, new Vector2(0, .5f), new Vector2(0, .5f), new Vector2(12, 0), new Vector2(22, 15));
                }
                var le = UIKit.LE(b, -1, small ? 38 : 44, -1, small ? 38 : 44);
                b.gameObject.AddComponent<SegWidth>().Init(txt, flags ? 52 : 28);
                list.Add(new KeyValuePair<Button, string>(b, v));
            }
            segs[key] = list;
        }

        void RefreshSegs()
        {
            foreach (var kv in segs)
            {
                string cur = S.Get(kv.Key);
                foreach (var bv in kv.Value)
                {
                    bool on = bv.Value == cur;
                    bv.Key.GetComponent<Image>().color = on ? UIKit.Amb : UIKit.BtnBg;
                    UIKit.BtnText(bv.Key).color = on ? GameData.Hex(0x160d00) : UIKit.Ink;
                }
            }
        }

        public void ApplyText()
        {
            foreach (var kv in bound) kv.Key.text = S.t(kv.Value);
            if (startText != null) startText.text = S.t(S.mode == "exam" ? "start" : "startP").ToUpperInvariant();
            RefreshSegs();
            RenderRules();
            if (resumeBtn != null) UIKit.BtnText(resumeBtn).text = S.t("resume");
        }

        void RenderRules()
        {
            if (rulesText == null) return;
            var L = S.Co.lim[S.cls];
            foreach (Transform c in rulesLimits) UnityEngine.Object.Destroy(c.gameObject);
            LimitIcon(rulesLimits, L.u.ToString(), S.t("urban"), false);
            LimitIcon(rulesLimits, "30", S.t("z30"), false);
            LimitIcon(rulesLimits, L.r.ToString(), S.t("rural"), false);
            var mwl = GameData.MotorwayLimit(S.Co, S.cls, S.Night);
            LimitIcon(rulesLimits, mwl.HasValue ? mwl.Value.ToString() : "130", S.t("motorway") + (mwl.HasValue ? "" : " · " + S.t("noLimit")), !mwl.HasValue);
            string amb = UIKit.Hex(UIKit.Amb);
            var sb = new System.Text.StringBuilder();
            string notes = "";
            if (S.cc == "fr" && (S.cls == "A" || S.cls == "B")) notes += "<size=12><color=#9ba7c9>" + S.t("probNote") + "</color></size>\n";
            if (S.cc == "de" && (S.cls == "A" || S.cls == "B")) notes += "<size=12><color=#9ba7c9>" + S.t("deNote") + "</color></size>\n";
            if (S.cc == "nl") notes += "<size=12><color=#9ba7c9>" + S.t(S.cls == "A" || S.cls == "B" ? "nlNote" : "nlHeavy") + "</color></size>\n";
            sb.Append(notes);
            sb.Append("<size=12><color=#9ba7c9>" + S.t("postNote") + "</color></size>\n\n");
            sb.Append("<b><color=" + amb + ">" + S.t("scoring") + "</color></b>\n");
            sb.Append(GameData.Score(S.cc, S.lang) + "\n\n");
            sb.Append("<b><color=" + amb + ">" + S.t("priority") + "</color></b>\n");
            sb.Append(S.t("prioText"));
            rulesText.text = "<size=24><b><i>" + S.t(S.cc) + " · " + S.t(S.cls) + "</i></b></size>\n<b><color=" + amb + ">" + S.t("limits") + "</color></b>";
            if (rulesDetail == null)
            {
                rulesDetail = UIKit.Label(rulesText.transform.parent, "", 14, GameData.Hex(0xcfd6ee));
            }
            rulesText.transform.SetSiblingIndex(0);
            rulesLimits.SetSiblingIndex(1);
            rulesDetail.text = sb.ToString();
        }
        Text rulesDetail;

        void LimitIcon(Transform parent, string num, string label, bool adv)
        {
            var box = UIKit.Rect("Lim", parent);
            UIKit.LE(box, 86, 84, 86, 84);
            var im = UIKit.Img(box, "Sign", Color.white, adv ? UIKit.LimitAdvSprite : UIKit.LimitSprite);
            UIKit.Place(im.rectTransform, new Vector2(.5f, 1), new Vector2(.5f, 1), Vector2.zero, new Vector2(52, 52));
            var n = UIKit.Label(im.transform, num, 18, adv ? Color.white : GameData.Hex(0x111111), UIKit.fontBold, TextAnchor.MiddleCenter);
            UIKit.Stretch(n.rectTransform);
            var l = UIKit.Label(box, label, 11, UIKit.Mut, null, TextAnchor.UpperCenter);
            UIKit.Place(l.rectTransform, new Vector2(.5f, 1), new Vector2(.5f, 1), new Vector2(0, -56), new Vector2(90, 30));
        }

        public void ShowMenu(bool on)
        {
            menu.gameObject.SetActive(on);
            hud.gameObject.SetActive(!on);
            if (on) { pauseDlg.gameObject.SetActive(false); resultDlg.gameObject.SetActive(false); ApplyText(); }
        }

        // ================= HUD =================
        void BuildHud()
        {
            hud = UIKit.Stretch(UIKit.Rect("HUD", canvasRt));
            // top-left: who + score
            var tl = UIKit.PanelImg(hud, "Score", UIKit.Panel);
            UIKit.Place(tl.rectTransform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(14, -14), new Vector2(270, 0));
            UIKit.VLayout(tl.gameObject, 4, new RectOffset(14, 14, 10, 12));
            UIKit.Fit(tl.gameObject, false, true);
            var whoRow = UIKit.Rect("Who", tl.transform);
            UIKit.HLayout(whoRow.gameObject, 8);
            whoFlagSlot = UIKit.Rect("FlagSlot", whoRow);
            UIKit.HLayout(whoFlagSlot.gameObject, 0);
            whoText = UIKit.Label(whoRow, "", 14, UIKit.Ink, UIKit.fontBold);
            scoreLabel = UIKit.Label(tl.transform, "", 13, UIKit.Mut);
            scoreBig = UIKit.Label(tl.transform, "", 30, UIKit.Ink, UIKit.fontBoldItalic);
            var barBg = UIKit.Img(tl.transform, "Bar", new Color(1, 1, 1, .1f), UIKit.Round6, true);
            UIKit.LE(barBg, -1, 6, -1, 6);
            scoreBarFill = UIKit.Rect("Fill", barBg.transform);
            scoreBar = scoreBarFill.gameObject.AddComponent<Image>();
            scoreBar.sprite = UIKit.Round6; scoreBar.type = Image.Type.Sliced; scoreBar.color = UIKit.Amb; scoreBar.raycastTarget = false;
            scoreBarFill.anchorMin = Vector2.zero; scoreBarFill.anchorMax = new Vector2(0, 1); scoreBarFill.offsetMin = scoreBarFill.offsetMax = Vector2.zero;
            scoreExtra = UIKit.Label(tl.transform, "", 13, UIKit.Mut);

            // instruction
            var ins = UIKit.PanelImg(hud, "Instr", UIKit.Panel);
            UIKit.Place(ins.rectTransform, new Vector2(.5f, 1), new Vector2(.5f, 1), new Vector2(0, -14), new Vector2(0, 66));
            UIKit.HLayout(ins.gameObject, 12, new RectOffset(10, 18, 8, 8));
            UIKit.Fit(ins.gameObject, true, false);
            iArrow = UIKit.Img(ins.transform, "Arrow", Color.white);
            UIKit.LE(iArrow, 46, 46, 46, 46);
            var col = UIKit.Rect("Txt", ins.transform);
            UIKit.VLayout(col.gameObject, 0);
            iLabel = UIKit.Label(col, "", 20, UIKit.Ink, UIKit.fontBoldItalic);
            iLabel.horizontalOverflow = HorizontalWrapMode.Overflow;
            iDist = UIKit.Label(col, "", 14, UIKit.Amb, UIKit.fontBold);

            // limit sign
            limImg = UIKit.Img(hud, "Limit", Color.white, UIKit.LimitSprite);
            UIKit.Place(limImg.rectTransform, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-14, -14), new Vector2(64, 64));
            limText = UIKit.Label(limImg.transform, "50", 22, GameData.Hex(0x111111), UIKit.fontBold, TextAnchor.MiddleCenter);
            UIKit.Stretch(limText.rectTransform);
            var zb = UIKit.PanelImg(hud, "Zone", UIKit.Panel);
            // right-aligned to the screen edge so long zone names (e.g. "Извънградски път") grow leftwards
            UIKit.Place(zb.rectTransform, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-14, -84), new Vector2(0, 20));
            UIKit.HLayout(zb.gameObject, 0, new RectOffset(8, 8, 1, 1));
            UIKit.Fit(zb.gameObject, true, false);
            zoneText = UIKit.Label(zb.transform, "", 12, UIKit.Mut, UIKit.fontBold);
            zoneText.horizontalOverflow = HorizontalWrapMode.Overflow;

            // speedo
            var sp = UIKit.PanelImg(hud, "Speedo", UIKit.Panel);
            UIKit.Place(sp.rectTransform, new Vector2(1, 0), new Vector2(1, 0), new Vector2(-18, 18), new Vector2(0, 112));
            var h = UIKit.HLayout(sp.gameObject, 12, new RectOffset(16, 16, 10, 10));
            h.childAlignment = TextAnchor.LowerCenter;
            UIKit.Fit(sp.gameObject, true, false);
            indLImg = UIKit.Img(sp.transform, "IndL", Color.white);
            indLImg.sprite = SpriteOf(arrows["indL"]);
            UIKit.LE(indLImg, 30, 30, 30, 30);
            var mid = UIKit.Rect("Mid", sp.transform);
            var mv = UIKit.VLayout(mid.gameObject, 0, null, false);
            mv.childAlignment = TextAnchor.LowerRight;
            beltBox = UIKit.Img(mid, "Belt", UIKit.Red, UIKit.Round6, true);
            UIKit.LE(beltBox, 48, 20, 48, 20);
            beltText = UIKit.Label(beltBox.transform, "BELT", 11, GameData.Hex(0x0b0f14), UIKit.fontBold, TextAnchor.MiddleCenter);
            UIKit.Stretch(beltText.rectTransform);
            spdText = UIKit.Label(mid, "0", 64, UIKit.Cy, UIKit.fontBoldItalic, TextAnchor.LowerRight);
            spdText.horizontalOverflow = HorizontalWrapMode.Overflow;
            UIKit.LE(spdText, 110, 62, 110, 62);
            var unit = UIKit.Label(mid, "km/h", 13, UIKit.Mut, UIKit.fontBold, TextAnchor.LowerRight);
            indRImg = UIKit.Img(sp.transform, "IndR", Color.white);
            indRImg.sprite = SpriteOf(arrows["indR"]);
            UIKit.LE(indRImg, 30, 30, 30, 30);

            // minimap
            mapMask = UIKit.Img(hud, "MiniMap", new Color(6 / 255f, 10 / 255f, 24 / 255f, .8f), UIKit.CircleSprite);
            mapRt = mapMask.rectTransform;
            UIKit.Place(mapRt, Vector2.zero, Vector2.zero, new Vector2(14, 14), new Vector2(190, 190));
            mapMask.gameObject.AddComponent<Mask>().showMaskGraphic = true;
            mapImage = UIKit.Rect("Map", mapRt).gameObject.AddComponent<RawImage>();
            mapImage.raycastTarget = false;
            UIKit.Stretch(mapImage.rectTransform);

            // toasts
            toastRoot = UIKit.Rect("Toasts", hud);
            UIKit.Place(toastRoot, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-16, -120), new Vector2(330, 400));
            var tv = UIKit.VLayout(toastRoot.gameObject, 8);
            tv.childAlignment = TextAnchor.UpperRight;

            msgText = UIKit.Label(hud, "", 40, UIKit.Ink, UIKit.fontBoldItalic, TextAnchor.MiddleCenter);
            UIKit.Place(msgText.rectTransform, new Vector2(.5f, .62f), new Vector2(.5f, .5f), Vector2.zero, new Vector2(1000, 120));
            msgText.gameObject.AddComponent<Shadow>().effectDistance = new Vector2(0, -4);
            hintText = UIKit.Label(hud, "", 13, UIKit.Mut, null, TextAnchor.MiddleCenter);
            UIKit.Place(hintText.rectTransform, new Vector2(.5f, 0), new Vector2(.5f, 0), new Vector2(0, 22), new Vector2(900, 30));

            BuildTouch();
        }

        static Sprite SpriteOf(Texture2D t)
        {
            return t == null ? null : Sprite.Create(t, new Rect(0, 0, t.width, t.height), new Vector2(.5f, .5f));
        }

        void BuildTouch()
        {
            touchRoot = UIKit.Stretch(UIKit.Rect("Touch", hud));
            var inp = game.input;
            TB("◀", new Vector2(0, 0), new Vector2(16, 24), new Vector2(64, 64), () => inp.touchLeft = true, () => inp.touchLeft = false);
            TB("▶", new Vector2(0, 0), new Vector2(92, 24), new Vector2(64, 64), () => inp.touchRight = true, () => inp.touchRight = false);
            TB("BRK", new Vector2(1, 0), new Vector2(-96, 24), new Vector2(64, 64), () => inp.touchDown = true, () => inp.touchDown = false);
            TB("GAS", new Vector2(1, 0), new Vector2(-16, 60), new Vector2(72, 96), () => inp.touchUp = true, () => inp.touchUp = false);
            TB("⇦", new Vector2(0, 0), new Vector2(16, 104), new Vector2(52, 52), () => game.Action("indL"), null);
            TB("⇨", new Vector2(0, 0), new Vector2(104, 104), new Vector2(52, 52), () => game.Action("indR"), null);
            TB("BELT", new Vector2(0, 0), new Vector2(16, 168), new Vector2(52, 52), () => game.Action("belt"), null);
            TB("CAM", new Vector2(1, 0), new Vector2(-16, 168), new Vector2(52, 52), () => game.Action("cam"), null);
            TB("II", new Vector2(1, 1), new Vector2(-14, -206), new Vector2(44, 44), () => game.Action("pause"), null);
            touchRoot.gameObject.SetActive(Touch);
            if (Touch)
            {
                // keep the minimap and speedo clear of the touch buttons
                UIKit.Place(mapRt, new Vector2(0, 1), new Vector2(0, 1), new Vector2(14, -150), new Vector2(150, 150));
            }
        }

        void TB(string label, Vector2 anchor, Vector2 pos, Vector2 size, Action down, Action up)
        {
            var b = UIKit.Btn(touchRoot, label, new Color(10 / 255f, 16 / 255f, 36 / 255f, .6f), UIKit.Ink, 14, null, UIKit.fontBold);
            var pivot = new Vector2(anchor.x, anchor.y);
            UIKit.Place((RectTransform)b.transform, anchor, pivot, pos, size);
            if (up != null) UIKit.Hold(b.gameObject, down, up);
            else b.onClick.AddListener(() => down());
        }

        public void SetMapTexture(Texture t) { mapImage.texture = t; }

        public void SetBigMap(bool big)
        {
            if (big)
            {
                UIKit.Place(mapRt, new Vector2(.5f, .5f), new Vector2(.5f, .5f), Vector2.zero, new Vector2(620, 620));
                mapMask.sprite = UIKit.PanelSprite; mapMask.type = Image.Type.Sliced;
            }
            else
            {
                if (Touch) UIKit.Place(mapRt, new Vector2(0, 1), new Vector2(0, 1), new Vector2(14, -150), new Vector2(150, 150));
                else UIKit.Place(mapRt, Vector2.zero, Vector2.zero, new Vector2(14, 14), new Vector2(190, 190));
                mapMask.sprite = UIKit.CircleSprite; mapMask.type = Image.Type.Simple;
            }
        }

        public void SetWho()
        {
            foreach (Transform c in whoFlagSlot) UnityEngine.Object.Destroy(c.gameObject);
            UIKit.Flag(whoFlagSlot, S.cc);
            whoText.text = S.t(S.cls) + " <color=#9ba7c9><size=12>· " + S.t(S.mode) + "</size></color>";
        }

        public void RenderScore(ScoreHud h)
        {
            scoreLabel.text = h.label;
            scoreBig.text = h.big + "<size=16><color=#9ba7c9>" + h.of + "</color></size>";
            scoreBar.color = h.bar;
            scoreBarFill.anchorMax = new Vector2(Mathf.Clamp01(h.frac), 1);
            scoreExtra.text = h.extra ?? "";
            scoreExtra.gameObject.SetActive(!string.IsNullOrEmpty(h.extra));
        }

        public void UpdateHud(PlayerCar P, Instr? ins, bool pull, float simT)
        {
            int kmh = Mathf.RoundToInt(Mathf.Abs(P.v) * 3.6f);
            spdText.text = kmh.ToString();
            bool over = P.lim.HasValue && kmh > P.lim.Value + 3;
            spdText.color = over ? UIKit.Red : UIKit.Cy;
            if (!P.lim.HasValue) { limImg.sprite = UIKit.LimitAdvSprite; limText.text = "130"; limText.color = Color.white; }
            else { limImg.sprite = UIKit.LimitSprite; limText.text = P.lim.Value.ToString(); limText.color = GameData.Hex(0x111111); }
            zoneText.text = P.zone == "m" ? (P.lim.HasValue ? S.t("zMotorway") : S.t("advisory")) : P.zone == "r" ? S.t("zRural") : P.zone == "z30" ? S.t("zZ30") : S.t("zTown");
            bool on = Mathf.FloorToInt(simT * 2.5f) % 2 == 0;
            indLImg.color = new Color(1, 1, 1, P.ind == "L" && on ? 1 : .18f);
            indRImg.color = new Color(1, 1, 1, P.ind == "R" && on ? 1 : .18f);
            beltBox.gameObject.SetActive(S.cls != "A");
            beltBox.color = P.belt ? UIKit.Grn : UIKit.Red;
            if (ins.HasValue)
            {
                var i = ins.Value;
                if (i.d > 600 && i.type != "dest") i = new Instr { type = "follow", d = i.d };
                string k = i.type + Mathf.RoundToInt(i.d / (i.d > 400 ? 100 : 10));
                if (k != lastIns)
                {
                    lastIns = k;
                    Texture2D tex;
                    if (!arrows.TryGetValue(i.type, out tex)) tex = arrows["S"];
                    iArrow.sprite = SpriteOf(tex);
                    string lab = i.type == "L" ? S.t("turnL") : i.type == "R" ? S.t("turnR") : i.type == "S" ? S.t("straight") : i.type == "dest" ? S.t("dest") : S.t("follow");
                    iLabel.text = lab;
                    iDist.text = i.type == "dest" && pull ? "" : S.t("inM").Replace("{d}", (Mathf.RoundToInt(i.d / 10) * 10).ToString());
                }
            }
        }

        public void ResetInstr() { lastIns = ""; }

        public void Tick(float dt)
        {
            float now = Time.unscaledTime;
            var a = msgText.color; a.a = Mathf.MoveTowards(a.a, now < msgUntil ? 1 : 0, dt / .4f); msgText.color = a;
            var b = hintText.color; b.a = Mathf.MoveTowards(b.a, now < hintUntil ? 1 : 0, dt / 1f); hintText.color = b;
            for (int i = toasts.Count - 1; i >= 0; i--)
                if (now > toasts[i].Value) { UnityEngine.Object.Destroy(toasts[i].Key); toasts.RemoveAt(i); }
        }

        public void Flash(string s, float sec)
        {
            msgText.text = s;
            msgUntil = Time.unscaledTime + sec;
            var c = msgText.color; c.a = 1; msgText.color = c;
        }

        public void Hint(string s, float sec)
        {
            hintText.text = s;
            hintUntil = Time.unscaledTime + sec;
            var c = hintText.color; c.a = 1; hintText.color = c;
            hintText.gameObject.SetActive(!Touch);
        }

        public void Toast(string sev, string sevName, string title, string text)
        {
            var bgc = sev == "S" ? new Color(60 / 255f, 8 / 255f, 18 / 255f, .9f) : UIKit.Panel;
            var border = sev == "S" ? UIKit.Red : sev == "M" ? UIKit.Org : sev == "i" ? UIKit.Cy : UIKit.Amb;
            var t = UIKit.PanelImg(toastRoot, "Toast", bgc);
            UIKit.VLayout(t.gameObject, 2, new RectOffset(16, 12, 8, 10));
            UIKit.LE(t, 330, -1, 330, -1);
            var bar = UIKit.Img(t.transform, "Edge", border);
            bar.gameObject.AddComponent<LayoutElement>().ignoreLayout = true;
            UIKit.Place(bar.rectTransform, new Vector2(0, .5f), new Vector2(0, .5f), Vector2.zero, new Vector2(5, 0));
            bar.rectTransform.anchorMin = new Vector2(0, 0); bar.rectTransform.anchorMax = new Vector2(0, 1); bar.rectTransform.sizeDelta = new Vector2(5, 0);
            if (!string.IsNullOrEmpty(sevName)) UIKit.Label(t.transform, sevName.ToUpperInvariant(), 11, new Color(1, 1, 1, .8f), UIKit.fontBold);
            UIKit.Label(t.transform, title, 15, UIKit.Ink, UIKit.fontBold);
            if (!string.IsNullOrEmpty(text)) UIKit.Label(t.transform, text, 13, GameData.Hex(0xcfd6ee));
            t.transform.SetSiblingIndex(0);
            toasts.Add(new KeyValuePair<GameObject, float>(t.gameObject, Time.unscaledTime + 5.2f));
            while (toastRoot.childCount > 4)
            {
                var last = toastRoot.GetChild(toastRoot.childCount - 1).gameObject;
                toasts.RemoveAll(x => x.Key == last);
                UnityEngine.Object.Destroy(last);
                last.transform.SetParent(null);
            }
        }

        public void ClearToasts()
        {
            foreach (var t in toasts) UnityEngine.Object.Destroy(t.Key);
            toasts.Clear();
        }

        // ================= dialogs =================
        RectTransform Dialog(string name, out RectTransform content)
        {
            var d = UIKit.Stretch(UIKit.Rect(name, canvasRt));
            var shade = UIKit.Img(d, "Shade", new Color(4 / 255f, 7 / 255f, 18 / 255f, .86f));
            shade.raycastTarget = true;
            UIKit.Stretch(shade.rectTransform);
            var card = UIKit.PanelImg(d, "Card", GameData.Hex(0x0c1430));
            var crt = card.rectTransform;
            UIKit.Place(crt, new Vector2(.5f, .5f), new Vector2(.5f, .5f), Vector2.zero, new Vector2(720, 600));
            card.raycastTarget = true;
            var vp = UIKit.Rect("Viewport", crt);
            UIKit.Stretch(vp, 0, 0, 0, 0);
            vp.gameObject.AddComponent<Image>().color = new Color(0, 0, 0, 0);
            content = UIKit.Scroll(vp, 10, new RectOffset(32, 32, 28, 28));
            d.gameObject.SetActive(false);
            return d;
        }

        void BuildPause()
        {
            RectTransform c;
            pauseDlg = Dialog("Pause", out c);
            ((RectTransform)pauseDlg.Find("Card")).sizeDelta = new Vector2(620, 300);
            Bind(UIKit.Label(c, "", 44, UIKit.Ink, UIKit.fontBoldItalic), "paused");
            Bind(UIKit.Label(c, "", 14, UIKit.Mut), "keys");
            var row = UIKit.Rect("Buttons", c);
            UIKit.HLayout(row.gameObject, 10);
            resumeBtn = UIKit.Btn(row, "", UIKit.Amb, GameData.Hex(0x1a0d00), 16, () => game.SetPause(false));
            UIKit.LE(resumeBtn, 150, 46, -1, 46);
            var rb = UIKit.Btn(row, "", GameData.Hex(0x16214a), UIKit.Ink, 16, () => game.StartGame());
            Bind(UIKit.BtnText(rb), "retry"); UIKit.LE(rb, 130, 46, -1, 46);
            var mb = UIKit.Btn(row, "", GameData.Hex(0x16214a), UIKit.Ink, 16, () => game.ToMenu());
            Bind(UIKit.BtnText(mb), "menu"); UIKit.LE(mb, 130, 46, -1, 46);
        }

        public void ShowPause(bool on) { pauseDlg.gameObject.SetActive(on); }

        RectTransform resultContent;
        void BuildResult()
        {
            resultDlg = Dialog("Result", out resultContent);
        }

        public void ShowResult(bool passed, bool completed, string reason, ScoreModel model, List<LogItem> log)
        {
            foreach (Transform ch in resultContent) UnityEngine.Object.Destroy(ch.gameObject);
            var c = resultContent;
            UIKit.Label(c, (passed ? S.t("pass") : S.t("fail")).ToUpperInvariant(), 46, passed ? UIKit.Grn : UIKit.Red, UIKit.fontBoldItalic);
            UIKit.Label(c, (completed ? S.t("complete") : S.t("stopped")) + (string.IsNullOrEmpty(reason) ? "" : " — " + reason), 15, UIKit.Mut);
            var fr = model as ScoreFR;
            if (fr != null)
            {
                Row(c, "<color=#9ba7c9>" + S.t("skill") + "</color>", "<color=#9ba7c9>" + S.t("pts") + "</color>", null, 12);
                foreach (var kv in GameData.CATS) Row(c, GameData.CatName(kv.Key, S.lang), fr.pts[kv.Key] + " / " + kv.Value, null, 14);
                Row(c, "<b>Total</b>", "<b>" + fr.Total() + " / 31</b>" + (fr.elim ? " · E" : ""), null, 14);
            }
            else
            {
                var h = model.Hud();
                UIKit.Label(c, h.label + "\n<size=30><b><i>" + h.big + "</i></b></size><size=16><color=#9ba7c9>" + h.of + "</color></size>" + (string.IsNullOrEmpty(h.extra) ? "" : "\n" + h.extra), 13, UIKit.Mut);
            }
            UIKit.Label(c, S.t("faults"), 18, UIKit.Ink, UIKit.fontBold);
            if (log.Count == 0) UIKit.Label(c, S.t("noFaults"), 15, UIKit.Mut);
            else
            {
                Row(c, "<color=#9ba7c9>" + S.t("fault") + "</color>", "<color=#9ba7c9>" + S.t("sev") + "</color>", "<color=#9ba7c9>" + S.t("when") + "</color>", 12);
                foreach (var l in log)
                {
                    var tx = GameData.Fault(l.code, S.lang);
                    int mm = Mathf.FloorToInt(l.t / 60), ss = Mathf.FloorToInt(l.t % 60);
                    var col = l.sev == "S" ? UIKit.Red : l.sev == "M" ? UIKit.Org : l.sev == "i" ? UIKit.Cy : UIKit.Amb;
                    Row(c, tx[0] + "\n<size=12><color=#9ba7c9>" + tx[1] + "</color></size>", "<b><color=" + UIKit.Hex(col) + ">" + game.SevName(l.sev) + "</color></b>", mm + ":" + ss.ToString("00"), 14);
                }
            }
            var row = UIKit.Rect("Buttons", c);
            UIKit.HLayout(row.gameObject, 10);
            var rb = UIKit.Btn(row, S.t("retry"), UIKit.Amb, GameData.Hex(0x1a0d00), 16, () => game.StartGame());
            UIKit.LE(rb, 140, 46, -1, 46);
            var kb = UIKit.Btn(row, S.t("keep"), GameData.Hex(0x16214a), UIKit.Ink, 16, () => game.KeepDriving());
            UIKit.LE(kb, 160, 46, -1, 46);
            var mb = UIKit.Btn(row, S.t("menu"), GameData.Hex(0x16214a), UIKit.Ink, 16, () => game.ToMenu());
            UIKit.LE(mb, 120, 46, -1, 46);
            resultDlg.gameObject.SetActive(true);
        }

        void Row(Transform parent, string a, string b, string c, int size)
        {
            var r = UIKit.Rect("Row", parent);
            var h = UIKit.HLayout(r.gameObject, 10);
            h.childAlignment = TextAnchor.UpperLeft;
            if (c != null) { var t0 = UIKit.Label(r, c, size, UIKit.Mut); UIKit.LE(t0, 46, -1, 46); }
            var t1 = UIKit.Label(r, a, size, UIKit.Ink);
            UIKit.LE(t1, 200, -1, 420, -1, 1);
            var t2 = UIKit.Label(r, b, size, UIKit.Ink, null, TextAnchor.UpperRight);
            UIKit.LE(t2, 90, -1, 120);
            var line = UIKit.Img(parent, "Line", UIKit.Line);
            UIKit.LE(line, -1, 1, -1, 1);
        }

        public void HideResult() { resultDlg.gameObject.SetActive(false); }
    }

    /// <summary>Sizes a segmented button to its label.</summary>
    public class SegWidth : MonoBehaviour
    {
        Text txt; float pad; LayoutElement le;
        public void Init(Text t, float p) { txt = t; pad = p; le = GetComponent<LayoutElement>(); }
        void LateUpdate()
        {
            if (txt == null || le == null) return;
            float w = txt.preferredWidth + pad;
            if (Mathf.Abs(le.preferredWidth - w) > .5f) { le.preferredWidth = w; le.minWidth = w; }
        }
    }
}

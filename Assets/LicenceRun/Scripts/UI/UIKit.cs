// Licence Run — Apache License 2.0
// Tiny helpers for building UGUI from code.
using System;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace LicenceRun
{
    public static class UIKit
    {
        public static Font fontMed, fontBold, fontBoldItalic;
        static Sprite panel, button, circle, round6, limit, limitAdv;

        public static readonly Color Bg = GameData.Hex(0x070b18), Ink = GameData.Hex(0xeef2ff), Mut = GameData.Hex(0x9ba7c9);
        public static readonly Color Amb = GameData.Hex(0xffb627), Cy = GameData.Hex(0x4fd8ff), Red = GameData.Hex(0xff4d5e);
        public static readonly Color Org = GameData.Hex(0xff8a3d), Grn = GameData.Hex(0x4be38a);
        public static readonly Color Panel = new Color(8 / 255f, 13 / 255f, 30 / 255f, .84f);
        public static readonly Color Line = new Color(160 / 255f, 180 / 255f, 1f, .16f);
        public static readonly Color BtnBg = new Color(20 / 255f, 28 / 255f, 58 / 255f, .85f);

        public static void Init()
        {
            fontMed = Resources.Load<Font>("Fonts/Exo2-Medium");
            fontBold = Resources.Load<Font>("Fonts/Exo2-ExtraBold");
            fontBoldItalic = Resources.Load<Font>("Fonts/Exo2-ExtraBoldItalic");
            if (fontMed == null) fontMed = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (fontBold == null) fontBold = fontMed;
            if (fontBoldItalic == null) fontBoldItalic = fontBold;
            panel = Spr("UI/panel", 16);
            button = Spr("UI/button", 12);
            round6 = Spr("UI/round6", 8);
            circle = Spr("UI/circle", 0);
            limit = Spr("UI/limit", 0);
            limitAdv = Spr("UI/limit_adv", 0);
        }

        static Sprite Spr(string path, int border)
        {
            var t = Resources.Load<Texture2D>(path);
            if (t == null) return null;
            return Sprite.Create(t, new Rect(0, 0, t.width, t.height), new Vector2(.5f, .5f), 100, 0, SpriteMeshType.FullRect, new Vector4(border, border, border, border));
        }

        public static Sprite PanelSprite { get { return panel; } }
        public static Sprite CircleSprite { get { return circle; } }
        public static Sprite LimitSprite { get { return limit; } }
        public static Sprite LimitAdvSprite { get { return limitAdv; } }
        public static Sprite Round6 { get { return round6; } }

        public static RectTransform Rect(string name, Transform parent)
        {
            var go = new GameObject(name, typeof(RectTransform));
            go.layer = 5;
            var rt = (RectTransform)go.transform;
            rt.SetParent(parent, false);
            return rt;
        }

        /// <summary>Place a rect by anchor (0..1) and pivot, offset in reference pixels.</summary>
        public static RectTransform Place(RectTransform rt, Vector2 anchor, Vector2 pivot, Vector2 pos, Vector2 size)
        {
            rt.anchorMin = rt.anchorMax = anchor;
            rt.pivot = pivot;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            return rt;
        }

        public static RectTransform Stretch(RectTransform rt, float l = 0, float t = 0, float r = 0, float b = 0)
        {
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = new Vector2(l, b);
            rt.offsetMax = new Vector2(-r, -t);
            return rt;
        }

        public static Image Img(Transform parent, string name, Color c, Sprite s = null, bool sliced = false)
        {
            var rt = Rect(name, parent);
            var im = rt.gameObject.AddComponent<Image>();
            im.sprite = s;
            im.color = c;
            im.type = sliced ? Image.Type.Sliced : Image.Type.Simple;
            im.raycastTarget = false;
            return im;
        }

        public static Image PanelImg(Transform parent, string name, Color c)
        {
            return Img(parent, name, c, panel, true);
        }

        public static Text Label(Transform parent, string text, int size, Color c, Font f = null, TextAnchor align = TextAnchor.UpperLeft)
        {
            var rt = Rect("Text", parent);
            var t = rt.gameObject.AddComponent<Text>();
            t.font = f ?? fontMed;
            t.fontSize = size;
            t.color = c;
            t.alignment = align;
            t.text = text;
            t.supportRichText = true;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            t.lineSpacing = 1.05f;
            return t;
        }

        public static Button Btn(Transform parent, string label, Color bg, Color fg, int size, UnityAction onClick, Font f = null)
        {
            var rt = Rect("Button", parent);
            var im = rt.gameObject.AddComponent<Image>();
            im.sprite = button;
            im.type = Image.Type.Sliced;
            im.color = bg;
            var b = rt.gameObject.AddComponent<Button>();
            b.targetGraphic = im;
            var cb = b.colors;
            cb.highlightedColor = new Color(1.12f, 1.12f, 1.12f, 1);
            cb.pressedColor = new Color(.85f, .85f, .85f, 1);
            b.colors = cb;
            if (onClick != null) b.onClick.AddListener(onClick);
            var t = Label(rt, label, size, fg, f ?? fontBold, TextAnchor.MiddleCenter);
            Stretch(t.rectTransform, 12, 4, 12, 4);
            t.horizontalOverflow = HorizontalWrapMode.Overflow;
            return b;
        }

        public static Text BtnText(Button b) { return b.GetComponentInChildren<Text>(); }

        public static VerticalLayoutGroup VLayout(GameObject go, float spacing, RectOffset pad = null, bool expandWidth = true)
        {
            var v = go.AddComponent<VerticalLayoutGroup>();
            v.spacing = spacing;
            v.padding = pad ?? new RectOffset(0, 0, 0, 0);
            v.childControlWidth = true;
            v.childControlHeight = true;
            v.childForceExpandWidth = expandWidth;
            v.childForceExpandHeight = false;
            return v;
        }

        public static HorizontalLayoutGroup HLayout(GameObject go, float spacing, RectOffset pad = null)
        {
            var h = go.AddComponent<HorizontalLayoutGroup>();
            h.spacing = spacing;
            h.padding = pad ?? new RectOffset(0, 0, 0, 0);
            h.childControlWidth = true;
            h.childControlHeight = true;
            h.childForceExpandWidth = false;
            h.childForceExpandHeight = false;
            h.childAlignment = TextAnchor.MiddleLeft;
            return h;
        }

        public static LayoutElement LE(Component c, float minW = -1, float minH = -1, float prefW = -1, float prefH = -1, float flexW = -1)
        {
            var le = c.gameObject.GetComponent<LayoutElement>();
            if (le == null) le = c.gameObject.AddComponent<LayoutElement>();
            le.minWidth = minW; le.minHeight = minH; le.preferredWidth = prefW; le.preferredHeight = prefH; le.flexibleWidth = flexW;
            return le;
        }

        public static void Fit(GameObject go, bool h = true, bool v = true)
        {
            var f = go.AddComponent<ContentSizeFitter>();
            f.horizontalFit = h ? ContentSizeFitter.FitMode.PreferredSize : ContentSizeFitter.FitMode.Unconstrained;
            f.verticalFit = v ? ContentSizeFitter.FitMode.PreferredSize : ContentSizeFitter.FitMode.Unconstrained;
        }

        /// <summary>Calls the handlers while an on-screen button is held.</summary>
        public static void Hold(GameObject go, Action down, Action up)
        {
            var et = go.AddComponent<EventTrigger>();
            var d = new EventTrigger.Entry { eventID = EventTriggerType.PointerDown };
            d.callback.AddListener(_ => down());
            var u = new EventTrigger.Entry { eventID = EventTriggerType.PointerUp };
            u.callback.AddListener(_ => up());
            var x = new EventTrigger.Entry { eventID = EventTriggerType.PointerExit };
            x.callback.AddListener(_ => up());
            et.triggers.Add(d); et.triggers.Add(u); et.triggers.Add(x);
        }

        /// <summary>Scrollable vertical content area; returns the content transform.</summary>
        public static RectTransform Scroll(RectTransform viewport, float spacing, RectOffset pad)
        {
            var sr = viewport.gameObject.AddComponent<ScrollRect>();
            var mask = viewport.gameObject.AddComponent<RectMask2D>();
            mask.enabled = true;
            var content = Rect("Content", viewport);
            content.anchorMin = new Vector2(0, 1);
            content.anchorMax = new Vector2(1, 1);
            content.pivot = new Vector2(.5f, 1);
            content.anchoredPosition = Vector2.zero;
            content.sizeDelta = Vector2.zero;
            VLayout(content.gameObject, spacing, pad);
            var f = content.gameObject.AddComponent<ContentSizeFitter>();
            f.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            sr.content = content;
            sr.horizontal = false;
            sr.vertical = true;
            sr.movementType = ScrollRect.MovementType.Clamped;
            sr.scrollSensitivity = 30;
            sr.viewport = viewport;
            return content;
        }

        /// <summary>Three horizontal or vertical stripes, as a small flag.</summary>
        public static RectTransform Flag(Transform parent, string cc)
        {
            var rt = Rect("Flag", parent);
            Color[] c;
            bool horiz;
            if (cc == "de") { c = new[] { GameData.Hex(0x111111), GameData.Hex(0xdd0000), GameData.Hex(0xffce00) }; horiz = true; }
            else if (cc == "fr") { c = new[] { GameData.Hex(0x0055a4), Color.white, GameData.Hex(0xef4135) }; horiz = false; }
            else if (cc == "nl") { c = new[] { GameData.Hex(0xae1c28), Color.white, GameData.Hex(0x21468b) }; horiz = true; }
            else { c = new[] { Color.white, GameData.Hex(0x00966e), GameData.Hex(0xd62612) }; horiz = true; }
            for (int i = 0; i < 3; i++)
            {
                var s = Img(rt, "s", c[i]);
                var r = s.rectTransform;
                if (horiz) { r.anchorMin = new Vector2(0, 1 - (i + 1) / 3f); r.anchorMax = new Vector2(1, 1 - i / 3f); }
                else { r.anchorMin = new Vector2(i / 3f, 0); r.anchorMax = new Vector2((i + 1) / 3f, 1); }
                r.offsetMin = r.offsetMax = Vector2.zero;
            }
            LE(rt, 22, 15, 22, 15);
            return rt;
        }

        public static string Hex(Color c) { return "#" + ColorUtility.ToHtmlStringRGB(c); }
    }
}

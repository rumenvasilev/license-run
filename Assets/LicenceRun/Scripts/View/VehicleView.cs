// Licence Run — Apache License 2.0
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    /// <summary>One vehicle model in the scene: pose, brake lights, indicators and night glows.</summary>
    public class VehicleView
    {
        public GameObject root;
        Material tailM, indLM, indRM, tailGlowM;
        readonly List<GameObject> glows = new List<GameObject>();
        bool brakeOn = true, lOn = true, rOn = true;

        public static readonly List<VehicleView> all = new List<VehicleView>();
        public static bool night;

        static readonly Color TailOff = GameData.Hex(0x6a0000), TailOn = GameData.Hex(0xff1a1a);
        static readonly Color IndOff = GameData.Hex(0x3a2600), IndOn = GameData.Hex(0xffa000);
        static Material headGlowShared;

        public VehicleView(GameObject prefab, Color paint, Texture glowTex)
        {
            root = Object.Instantiate(prefab);
            root.name = prefab.name;
            MatUtil.ConvertTree(root);
            tailM = MatUtil.Unlit(TailOff);
            indLM = MatUtil.Unlit(IndOff);
            indRM = MatUtil.Unlit(IndOff);
            Material paintM = null;
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                var ms = r.sharedMaterials;
                bool changed = false;
                for (int i = 0; i < ms.Length; i++)
                {
                    var m = ms[i];
                    if (MatUtil.Named(m, "LR_tail")) { ms[i] = tailM; changed = true; }
                    else if (MatUtil.Named(m, "LR_indL")) { ms[i] = indLM; changed = true; }
                    else if (MatUtil.Named(m, "LR_indR")) { ms[i] = indRM; changed = true; }
                    else if (MatUtil.Named(m, "LR_paint"))
                    {
                        if (paintM == null) { paintM = new Material(m); MatUtil.SetBase(paintM, paint); }
                        ms[i] = paintM; changed = true;
                    }
                }
                if (changed) r.sharedMaterials = ms;
            }
            if (headGlowShared == null) headGlowShared = MatUtil.Glow(glowTex, new Color(.91f, .94f, 1f, .9f));
            tailGlowM = MatUtil.Glow(glowTex, new Color(1f, .125f, .125f, .45f));
            var marks = new List<Transform>();
            foreach (var t in root.GetComponentsInChildren<Transform>(true))
                if (t.name.StartsWith("LRG_", System.StringComparison.Ordinal)) marks.Add(t);
            foreach (var t in marks)
            {
                var q = new GameObject("glow");
                q.transform.SetParent(t, false);
                q.AddComponent<MeshFilter>().sharedMesh = MatUtil.Quad();
                var mr = q.AddComponent<MeshRenderer>();
                mr.sharedMaterial = t.name.StartsWith("LRG_tail", System.StringComparison.Ordinal) ? tailGlowM : headGlowShared;
                mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                mr.receiveShadows = false;
                glows.Add(q);
            }
            SetNight(night);
            SetBrake(false);
            SetIndicators(false, false);
            all.Add(this);
        }

        /// <summary>Position, heading, lean (motorcycles) and pitch (radians, + = nose up).</summary>
        public void SetPose(float x, float y, float z, float h, float lean, float pitch)
        {
            root.transform.SetPositionAndRotation(U.W(x, y, z), Quaternion.Euler(-pitch * Mathf.Rad2Deg, -h * Mathf.Rad2Deg, -lean * Mathf.Rad2Deg));
        }

        public void SetBrake(bool on)
        {
            if (on == brakeOn) return;
            brakeOn = on;
            tailM.SetColor("_Color", on ? TailOn : TailOff);
            tailGlowM.SetColor("_Color", new Color(1f, .125f, .125f, on ? 1f : .4f));
        }

        public void SetIndicators(bool l, bool r)
        {
            if (l != lOn) { lOn = l; indLM.SetColor("_Color", l ? IndOn : IndOff); }
            if (r != rOn) { rOn = r; indRM.SetColor("_Color", r ? IndOn : IndOff); }
        }

        public void SetNight(bool n)
        {
            foreach (var g in glows) g.SetActive(n);
        }

        public void SetVisible(bool v)
        {
            if (root.activeSelf != v) root.SetActive(v);
        }

        public void Destroy()
        {
            all.Remove(this);
            Object.Destroy(root);
        }

        public static void SetNightAll(bool n)
        {
            night = n;
            foreach (var v in all) v.SetNight(n);
        }
    }
}

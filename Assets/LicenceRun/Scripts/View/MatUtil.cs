// Licence Run — Apache License 2.0
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    /// <summary>Helpers for the custom shaders and for glTFast-imported materials.</summary>
    public static class MatUtil
    {
        static readonly string[] baseNames = { "baseColorFactor", "_BaseColor", "_Color" };
        static readonly string[] emisNames = { "emissiveFactor", "_EmissionColor" };

        public static Material Unlit(Color c)
        {
            var m = new Material(Shader.Find("LicenceRun/UnlitColor"));
            m.SetColor("_Color", c);
            return m;
        }

        /// <summary>A plain URP Lit material of one colour (from the LR_Lit template).</summary>
        public static Material Lit(Color c)
        {
            var t = Template("LR_Lit");
            var m = t != null ? new Material(t) : new Material(Shader.Find("Universal Render Pipeline/Lit"));
            if (m.HasProperty("_BaseMap")) m.SetTexture("_BaseMap", null);
            SetBase(m, c);
            if (m.HasProperty("_Smoothness")) m.SetFloat("_Smoothness", .1f);
            return m;
        }

        public static Material MapColor(Color c)
        {
            var m = new Material(Shader.Find("LicenceRun/MapColor"));
            m.SetColor("_Color", c);
            return m;
        }

        public static Material Additive(Texture tex, Color c)
        {
            var m = new Material(Shader.Find("LicenceRun/Additive"));
            m.SetTexture("_MainTex", tex);
            m.SetColor("_Color", c);
            return m;
        }

        public static Material Glow(Texture tex, Color c)
        {
            var m = new Material(Shader.Find("LicenceRun/GlowBillboard"));
            m.SetTexture("_MainTex", tex);
            m.SetColor("_Color", c);
            return m;
        }

        public static void SetBase(Material m, Color c)
        {
            foreach (var n in baseNames) if (m.HasProperty(n)) m.SetColor(n, c);
        }

        public static Color GetBase(Material m)
        {
            foreach (var n in baseNames) if (m.HasProperty(n)) return m.GetColor(n);
            return Color.white;
        }

        public static void SetEmission(Material m, Color c)
        {
            foreach (var n in emisNames) if (m.HasProperty(n)) m.SetColor(n, c);
            if (c.maxColorComponent > 0) m.EnableKeyword("_EMISSION");
        }

        // ---------- glTF -> URP ----------
        // glTFast picks its shaders for whichever render pipeline was active when the GLBs were imported.
        // In a fresh CI checkout that is the built-in pipeline (URP is switched on in the same editor session),
        // and URP release builds silently skip renderers whose shader has no URP pass. So every glTF material
        // is rebuilt here from URP template materials (Resources/Materials, created by ProjectSetup), which
        // also pins the shader variants that make it into the build.
        static readonly Dictionary<Material, Material> urpCache = new Dictionary<Material, Material>();
        static readonly Dictionary<string, Material> templates = new Dictionary<string, Material>();

        static Material Template(string n)
        {
            Material t;
            if (!templates.TryGetValue(n, out t)) { t = Resources.Load<Material>("Materials/" + n); templates[n] = t; }
            return t;
        }

        static string FirstProp(Material m, params string[] names)
        {
            foreach (var n in names) if (m.HasProperty(n)) return n;
            return null;
        }

        static bool IsUrp(Material m)
        {
            var s = m.shader.name;
            return s.StartsWith("Universal Render Pipeline/", System.StringComparison.Ordinal) || s.StartsWith("LicenceRun/", System.StringComparison.Ordinal);
        }

        /// <summary>The URP equivalent of a glTFast material (cached, so shared materials stay shared).</summary>
        public static Material ToUrp(Material src)
        {
            if (src == null || IsUrp(src)) return src;
            Material dst;
            if (urpCache.TryGetValue(src, out dst)) return dst;

            string tag = src.GetTag("RenderType", false, "");
            bool unlit = src.shader.name.IndexOf("nlit", System.StringComparison.OrdinalIgnoreCase) >= 0;
            bool blend = src.renderQueue >= 2900 || src.IsKeywordEnabled("_ALPHABLEND_ON") || src.IsKeywordEnabled("_SURFACE_TYPE_TRANSPARENT") || tag == "Transparent";
            bool clip = !blend && (src.IsKeywordEnabled("_ALPHATEST_ON") || tag == "TransparentCutout" || (src.renderQueue >= 2400 && src.renderQueue < 2900));
            string texP = FirstProp(src, "baseColorTexture", "_BaseMap", "_MainTex");
            string colP = FirstProp(src, "baseColorFactor", "_BaseColor", "_Color");
            string nrmP = FirstProp(src, "normalTexture", "_BumpMap");
            string emTexP = FirstProp(src, "emissiveTexture", "_EmissionMap");
            string emColP = FirstProp(src, "emissiveFactor", "_EmissionColor");
            Texture tex = texP != null ? src.GetTexture(texP) : null;
            Texture nrm = nrmP != null ? src.GetTexture(nrmP) : null;
            Texture emTex = emTexP != null ? src.GetTexture(emTexP) : null;
            Color emCol = emColP != null ? src.GetColor(emColP) : Color.black;
            bool emis = emTex != null || emCol.maxColorComponent > 0;

            string tn = unlit ? (blend ? "LR_UnlitTransparent" : "LR_Unlit")
                      : blend ? "LR_LitTransparent"
                      : clip ? "LR_LitClip"
                      : emis ? "LR_LitEmission"
                      : nrm != null ? "LR_LitNormal" : "LR_Lit";
            var t = Template(tn);
            if (t == null) { Debug.LogWarning("Licence Run: missing URP template " + tn); urpCache[src] = src; return src; }
            dst = new Material(t) { name = src.name };

            dst.SetColor("_BaseColor", colP != null ? src.GetColor(colP) : Color.white);
            if (tex != null)
            {
                dst.SetTexture("_BaseMap", tex);
                dst.SetTextureScale("_BaseMap", src.GetTextureScale(texP));
                dst.SetTextureOffset("_BaseMap", src.GetTextureOffset(texP));
            }
            string cullP = FirstProp(src, "_CullMode", "_Cull");
            if (cullP != null && dst.HasProperty("_Cull")) dst.SetFloat("_Cull", src.GetFloat(cullP));
            if (clip)
            {
                string cutP = FirstProp(src, "alphaCutoff", "_Cutoff");
                dst.SetFloat("_Cutoff", cutP != null ? src.GetFloat(cutP) : .5f);
            }
            if (!unlit)
            {
                string metP = FirstProp(src, "metallicFactor", "_Metallic");
                string rghP = FirstProp(src, "roughnessFactor");
                string smP = FirstProp(src, "_Smoothness", "_Glossiness");
                dst.SetFloat("_Metallic", metP != null ? src.GetFloat(metP) : 0f);
                dst.SetFloat("_Smoothness", rghP != null ? 1f - src.GetFloat(rghP) : smP != null ? src.GetFloat(smP) : .3f);
                if (nrm != null && dst.IsKeywordEnabled("_NORMALMAP"))
                {
                    dst.SetTexture("_BumpMap", nrm);
                    string bsP = FirstProp(src, "normalTexture_scale", "_BumpScale");
                    dst.SetFloat("_BumpScale", bsP != null ? src.GetFloat(bsP) : 1f);
                }
                if (dst.IsKeywordEnabled("_EMISSION"))
                {
                    dst.SetColor("_EmissionColor", emTex != null && emCol.maxColorComponent <= 0 ? Color.white : emCol);
                    if (emTex != null)
                    {
                        dst.SetTexture("_EmissionMap", emTex);
                        dst.SetTextureScale("_EmissionMap", src.GetTextureScale(emTexP));
                        dst.SetTextureOffset("_EmissionMap", src.GetTextureOffset(emTexP));
                    }
                }
            }
            urpCache[src] = dst;
            return dst;
        }

        /// <summary>Swap every material under root for its URP equivalent.</summary>
        public static void ConvertTree(GameObject root)
        {
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                var ms = r.sharedMaterials;
                bool changed = false;
                for (int i = 0; i < ms.Length; i++)
                {
                    var u = ToUrp(ms[i]);
                    if (u != ms[i]) { ms[i] = u; changed = true; }
                }
                if (changed) r.sharedMaterials = ms;
            }
        }

        public static bool Named(Material m, string prefix)
        {
            return m != null && m.name.StartsWith(prefix, System.StringComparison.Ordinal);
        }

        static Mesh quad;
        /// <summary>A 1×1 quad centred on the origin, facing -Z.</summary>
        public static Mesh Quad()
        {
            if (quad != null) return quad;
            quad = new Mesh { name = "LR_Quad" };
            quad.vertices = new[] { new Vector3(-.5f, -.5f, 0), new Vector3(.5f, -.5f, 0), new Vector3(.5f, .5f, 0), new Vector3(-.5f, .5f, 0) };
            quad.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(1, 1), new Vector2(0, 1) };
            quad.triangles = new[] { 0, 2, 1, 0, 3, 2 };
            quad.RecalculateNormals();
            quad.RecalculateBounds();
            return quad;
        }
    }
}

// Licence Run — Apache License 2.0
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

// Licence Run — Apache License 2.0
// Creates the URP pipeline asset, the main scene and import settings the first time the project opens
// (and before every CI build), so the repository only has to hold code and source assets.
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LicenceRun.EditorTools
{
    [InitializeOnLoad]
    public static class ProjectSetup
    {
        public const string ScenePath = "Assets/Scenes/Main.unity";
        const string UrpPath = "Assets/Settings/LR_URP.asset";
        const string RendererPath = "Assets/Settings/LR_URP_Renderer.asset";

        static ProjectSetup()
        {
            EditorApplication.delayCall += () =>
            {
                if (!Application.isBatchMode) Run();
            };
        }

        [MenuItem("Licence Run/Run project setup")]
        public static void Run()
        {
            Directory.CreateDirectory("Assets/Settings");
            Directory.CreateDirectory("Assets/Scenes");
            bool pipelineChanged = EnsureUrp();
            EnsureImports();
            EnsureMaterials();
            EnsurePlayer();
            EnsureScene();
            if (pipelineChanged)
            {
                // glTF materials are generated for the active render pipeline: re-import them for URP
                AssetDatabase.ImportAsset("Assets/Resources/Models", ImportAssetOptions.ImportRecursive | ImportAssetOptions.ForceUpdate);
            }
            AssetDatabase.SaveAssets();
        }

        static bool EnsureUrp()
        {
            var urp = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(UrpPath);
            if (urp == null)
            {
                var rd = ScriptableObject.CreateInstance<UniversalRendererData>();
                AssetDatabase.CreateAsset(rd, RendererPath);
                if (rd.postProcessData == null)
                    rd.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>("Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset");
                EditorUtility.SetDirty(rd);
                urp = UniversalRenderPipelineAsset.Create(rd);
                urp.supportsHDR = true;
                urp.msaaSampleCount = 1;
                urp.shadowDistance = 180;
                urp.renderScale = 1;
                AssetDatabase.CreateAsset(urp, UrpPath);
                EditorUtility.SetDirty(urp);
                AssetDatabase.SaveAssets();
            }
            bool changed = GraphicsSettings.defaultRenderPipeline != urp;
            GraphicsSettings.defaultRenderPipeline = urp;
            int cur = QualitySettings.GetQualityLevel();
            for (int i = 0; i < QualitySettings.names.Length; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                if (QualitySettings.renderPipeline != urp) { QualitySettings.renderPipeline = urp; changed = true; }
            }
            QualitySettings.SetQualityLevel(cur, false);
            return changed;
        }

        static void EnsureImports()
        {
            foreach (var path in Directory.GetFiles("Assets/Resources/UI", "*.png"))
            {
                var ti = AssetImporter.GetAtPath(path.Replace('\\', '/')) as TextureImporter;
                if (ti == null) continue;
                if (!ti.mipmapEnabled && ti.textureCompression == TextureImporterCompression.Uncompressed && ti.wrapMode == TextureWrapMode.Clamp) continue;
                ti.textureType = TextureImporterType.Default;
                ti.mipmapEnabled = false;
                ti.alphaIsTransparency = true;
                ti.wrapMode = TextureWrapMode.Clamp;
                ti.textureCompression = TextureImporterCompression.Uncompressed;
                ti.SaveAndReimport();
            }
            // 8-bit sRGB panoramas, pre-exposed by tools/web-export/sky_ldr.py (HDR textures sampled wrongly in WebGL)
            foreach (var path in Directory.GetFiles("Assets/Resources/Sky", "*.png"))
            {
                var ti = AssetImporter.GetAtPath(path.Replace('\\', '/')) as TextureImporter;
                if (ti == null) continue;
                if (!ti.mipmapEnabled && ti.sRGBTexture && ti.wrapModeV == TextureWrapMode.Clamp && ti.textureCompression == TextureImporterCompression.Uncompressed) continue;
                ti.textureType = TextureImporterType.Default;
                ti.sRGBTexture = true;
                ti.alphaSource = TextureImporterAlphaSource.None;
                ti.npotScale = TextureImporterNPOTScale.None;
                ti.mipmapEnabled = false;
                ti.wrapModeU = TextureWrapMode.Repeat;
                ti.wrapModeV = TextureWrapMode.Clamp;
                ti.textureCompression = TextureImporterCompression.Uncompressed;
                ti.maxTextureSize = 2048;
                ti.SaveAndReimport();
            }
        }

        // ---------- URP template materials (see MatUtil.ToUrp) ----------
        const string MatDir = "Assets/Resources/Materials";

        static void EnsureMaterials()
        {
            Directory.CreateDirectory(MatDir);
            string flatPath = MatDir + "/LR_FlatNormal.png";
            if (!File.Exists(flatPath))
            {
                var t = new Texture2D(4, 4, TextureFormat.RGBA32, false);
                var px = new Color32[16];
                for (int i = 0; i < 16; i++) px[i] = new Color32(128, 128, 255, 255);
                t.SetPixels32(px);
                File.WriteAllBytes(flatPath, t.EncodeToPNG());
                Object.DestroyImmediate(t);
                AssetDatabase.ImportAsset(flatPath);
                var ti = (TextureImporter)AssetImporter.GetAtPath(flatPath);
                ti.textureType = TextureImporterType.NormalMap;
                ti.mipmapEnabled = false;
                ti.SaveAndReimport();
            }
            var flat = AssetDatabase.LoadAssetAtPath<Texture2D>(flatPath);
            var lit = Shader.Find("Universal Render Pipeline/Lit");
            var unlit = Shader.Find("Universal Render Pipeline/Unlit");
            MakeMat("LR_Lit", lit, m => { });
            MakeMat("LR_LitNormal", lit, m => { m.SetTexture("_BumpMap", flat); m.EnableKeyword("_NORMALMAP"); });
            MakeMat("LR_LitEmission", lit, m =>
            {
                m.SetColor("_EmissionColor", Color.white);
                m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
                m.EnableKeyword("_EMISSION");
            });
            MakeMat("LR_LitClip", lit, Clip);
            MakeMat("LR_LitTransparent", lit, Transparent);
            MakeMat("LR_Unlit", unlit, m => { });
            MakeMat("LR_UnlitTransparent", unlit, Transparent);
            // trees are drawn with GPU instancing: keep the instancing variants of these two in the build
            foreach (var n in new[] { "LR_Lit", "LR_LitClip" })
            {
                var m = AssetDatabase.LoadAssetAtPath<Material>(MatDir + "/" + n + ".mat");
                if (m != null && !m.enableInstancing) { m.enableInstancing = true; EditorUtility.SetDirty(m); }
            }
        }

        static void Clip(Material m)
        {
            m.SetFloat("_AlphaClip", 1);
            m.SetFloat("_Cutoff", .5f);
            m.SetFloat("_Cull", 0);
            m.EnableKeyword("_ALPHATEST_ON");
            m.SetOverrideTag("RenderType", "TransparentCutout");
            m.renderQueue = (int)RenderQueue.AlphaTest;
        }

        static void Transparent(Material m)
        {
            m.SetFloat("_Surface", 1);
            m.SetFloat("_Blend", 0);
            if (m.HasProperty("_BlendModePreserveSpecular")) m.SetFloat("_BlendModePreserveSpecular", 0);
            m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
            m.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
            if (m.HasProperty("_SrcBlendAlpha")) m.SetFloat("_SrcBlendAlpha", (float)BlendMode.One);
            if (m.HasProperty("_DstBlendAlpha")) m.SetFloat("_DstBlendAlpha", (float)BlendMode.OneMinusSrcAlpha);
            m.SetFloat("_ZWrite", 0);
            m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            m.SetOverrideTag("RenderType", "Transparent");
            m.renderQueue = (int)RenderQueue.Transparent;
        }

        static void MakeMat(string name, Shader sh, System.Action<Material> setup)
        {
            string path = MatDir + "/" + name + ".mat";
            if (File.Exists(path)) return;
            if (sh == null) { Debug.LogError("Licence Run: URP shader not found for " + name); return; }
            var m = new Material(sh) { name = name };
            m.SetColor("_BaseColor", Color.white);
            setup(m);
            AssetDatabase.CreateAsset(m, path);
        }

        static void EnsurePlayer()
        {
            PlayerSettings.companyName = "Licence Run";
            PlayerSettings.productName = "Licence Run";
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.dataCaching = true;
            // no "Made with Unity" splash before the game (optional for every licence tier since Unity 6)
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.SplashScreen.showUnityLogo = false;
            PlayerSettings.runInBackground = false;
            // The game reads input through UnityEngine.Input (no Input System package).
            var ps = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset").FirstOrDefault();
            if (ps != null)
            {
                var so = new SerializedObject(ps);
                var p = so.FindProperty("activeInputHandler");
                if (p != null && p.intValue == 1) { p.intValue = 0; so.ApplyModifiedPropertiesWithoutUndo(); }
            }
        }

        static void EnsureScene()
        {
            if (!File.Exists(ScenePath))
            {
                var prev = SceneManagementState();
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                var cam = new GameObject("Main Camera");
                cam.tag = "MainCamera";
                cam.AddComponent<Camera>();
                cam.AddComponent<AudioListener>();
                // fog on in the scene keeps the fog shader variants in the build
                RenderSettings.fog = true;
                RenderSettings.fogMode = FogMode.Linear;
                RenderSettings.fogStartDistance = 60;
                RenderSettings.fogEndDistance = 620;
                EditorSceneManager.SaveScene(scene, ScenePath);
                if (!string.IsNullOrEmpty(prev) && File.Exists(prev)) EditorSceneManager.OpenScene(prev);
            }
            var scenes = EditorBuildSettings.scenes;
            if (scenes.Length != 1 || scenes[0].path != ScenePath)
                EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        }

        static string SceneManagementState()
        {
            var s = EditorSceneManager.GetActiveScene();
            return s.IsValid() ? s.path : null;
        }
    }
}

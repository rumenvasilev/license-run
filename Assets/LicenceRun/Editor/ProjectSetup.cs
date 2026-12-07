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
            foreach (var path in Directory.GetFiles("Assets/Resources/Sky", "*.hdr"))
            {
                var ti = AssetImporter.GetAtPath(path.Replace('\\', '/')) as TextureImporter;
                if (ti == null) continue;
                if (!ti.mipmapEnabled && ti.wrapModeV == TextureWrapMode.Clamp && ti.textureCompression == TextureImporterCompression.Uncompressed) continue;
                ti.mipmapEnabled = false;
                ti.wrapModeU = TextureWrapMode.Repeat;
                ti.wrapModeV = TextureWrapMode.Clamp;
                ti.textureCompression = TextureImporterCompression.Uncompressed;
                ti.maxTextureSize = 2048;
                ti.SaveAndReimport();
            }
        }

        static void EnsurePlayer()
        {
            PlayerSettings.companyName = "Licence Run";
            PlayerSettings.productName = "Licence Run";
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.dataCaching = true;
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

// Licence Run — Apache License 2.0
// Command-line WebGL build (used by GameCI: buildMethod LicenceRun.EditorTools.BuildScript.BuildWebGL).
using System;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace LicenceRun.EditorTools
{
    public static class BuildScript
    {
        [MenuItem("Licence Run/Build WebGL")]
        public static void BuildWebGL()
        {
            ProjectSetup.Run();
            string path = Arg("-customBuildPath") ?? "Builds/WebGL";
            var opts = new BuildPlayerOptions
            {
                scenes = new[] { ProjectSetup.ScenePath },
                locationPathName = path,
                target = BuildTarget.WebGL,
                options = BuildOptions.None
            };
            var report = BuildPipeline.BuildPlayer(opts);
            Debug.Log("Licence Run build: " + report.summary.result + " -> " + path + " (" + report.summary.totalSize / (1024 * 1024) + " MB)");
            if (Application.isBatchMode) EditorApplication.Exit(report.summary.result == BuildResult.Succeeded ? 0 : 1);
        }

        static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length - 1; i++) if (a[i] == name) return a[i + 1];
            return null;
        }
    }
}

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
            var sum = report.summary;
            Debug.Log("Licence Run build: " + sum.result + " -> " + path + " (" + sum.totalSize / (1024 * 1024) + " MB)");
            // GameCI checks the log for this block (or for "Build succeeded!") to decide whether the build passed.
            Console.WriteLine(
                "###########################" + Environment.NewLine +
                "#      Build results      #" + Environment.NewLine +
                "###########################" + Environment.NewLine +
                "Duration: " + sum.totalTime + Environment.NewLine +
                "Warnings: " + sum.totalWarnings + Environment.NewLine +
                "Errors: " + (sum.result == BuildResult.Succeeded ? 0 : Math.Max(1, sum.totalErrors)) + Environment.NewLine +
                "Size: " + sum.totalSize + " bytes" + Environment.NewLine);
            if (sum.result == BuildResult.Succeeded) Console.WriteLine("Build succeeded!");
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

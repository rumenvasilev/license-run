// Licence Run — Apache License 2.0
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    /// <summary>Small math helpers matching the original JavaScript semantics.</summary>
    public static class U
    {
        public static float Clamp(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
        public static float Rnd(float a, float b) { return a + Random.value * (b - a); }
        public static T Pick<T>(IList<T> a) { return a[Mathf.Min(a.Count - 1, (int)(Random.value * a.Count))]; }
        public static float Hypot(float x, float z) { return Mathf.Sqrt(x * x + z * z); }
        /// <summary>Math.sign: returns 0 for 0.</summary>
        public static float Sgn(float v) { return v > 0 ? 1f : v < 0 ? -1f : 0f; }

        /// <summary>Game coordinates (original x right, z down on the map) to Unity world space.</summary>
        public static Vector3 W(float x, float y, float z) { return new Vector3(-x, y, z); }
        /// <summary>Yaw (original heading, radians) to a Unity rotation.</summary>
        public static Quaternion Yaw(float h) { return Quaternion.Euler(0f, -h * Mathf.Rad2Deg, 0f); }

        public static void Shuffle<T>(List<T> l)
        {
            for (int i = l.Count - 1; i > 0; i--)
            {
                int j = Random.Range(0, i + 1);
                T t = l[i]; l[i] = l[j]; l[j] = t;
            }
        }
    }
}

// Licence Run — Apache License 2.0
// Engine drone and UI beeps, generated in code (works in WebGL: no OnAudioFilterRead).
using System.Collections.Generic;
using UnityEngine;

namespace LicenceRun
{
    public class AudioFx
    {
        AudioSource engine;
        readonly List<AudioSource> beeps = new List<AudioSource>();
        readonly Dictionary<int, AudioClip> beepClips = new Dictionary<int, AudioClip>();
        const int Rate = 22050;
        const float BaseHz = 55f;
        public bool muted;

        public void Build(GameObject host)
        {
            // one cycle-aligned second of a low-passed sawtooth at 55 Hz; pitch shifts it to the engine note
            int n = Rate;
            var data = new float[n];
            float lp = 0;
            for (int pass = 0; pass < 2; pass++)
                for (int i = 0; i < n; i++)
                {
                    float ph = (i * BaseHz / Rate) % 1f;
                    float saw = ph * 2 - 1;
                    lp += (saw - lp) * .16f;
                    data[i] = lp * .9f;
                }
            var clip = AudioClip.Create("engine", n, 1, Rate, false);
            clip.SetData(data, 0);
            engine = host.AddComponent<AudioSource>();
            engine.clip = clip;
            engine.loop = true;
            engine.volume = 0;
            engine.playOnAwake = false;
            Flat(engine);
            for (int i = 0; i < 4; i++) { var s = host.AddComponent<AudioSource>(); s.playOnAwake = false; Flat(s); beeps.Add(s); }
        }

        /// <summary>Non-positional, and no distance roll-off even where the platform ignores spatialBlend (WebGL).</summary>
        static void Flat(AudioSource s)
        {
            s.spatialBlend = 0;
            s.dopplerLevel = 0;
            s.rolloffMode = AudioRolloffMode.Linear;
            s.minDistance = 10000;
            s.maxDistance = 10001;
        }

        public void Tick(bool live, float v, string cls, float dt)
        {
            if (engine == null) return;
            if (live && !engine.isPlaying) engine.Play();
            float bas = cls == "C" || cls == "D" ? 32 : cls == "A" ? 70 : 45;
            float gear = Mathf.Abs(v) % 12;
            float f = bas + gear * 9 + Mathf.Abs(v) * 1.2f;
            engine.pitch = Mathf.Lerp(engine.pitch, f / BaseHz, 1 - Mathf.Exp(-dt / .05f));
            float target = live && !muted ? .28f : 0f;
            engine.volume = Mathf.MoveTowards(engine.volume, target, dt * (live ? 1.2f : 6f));
            if (!live && engine.volume <= 0 && engine.isPlaying) engine.Pause();
        }

        public void Beep(float hz, float dur)
        {
            if (muted || beeps.Count == 0) return;
            int key = Mathf.RoundToInt(hz) * 1000 + Mathf.RoundToInt(dur * 100);
            AudioClip c;
            if (!beepClips.TryGetValue(key, out c))
            {
                int n = Mathf.Max(1, (int)(Rate * dur));
                var d = new float[n];
                for (int i = 0; i < n; i++)
                {
                    float t = (float)i / Rate;
                    float sq = ((t * hz) % 1f) < .5f ? 1 : -1;
                    float env = Mathf.Exp(-t / dur * 6.9f);
                    d[i] = sq * .25f * env;
                }
                c = AudioClip.Create("beep", n, 1, Rate, false);
                c.SetData(d, 0);
                beepClips[key] = c;
            }
            foreach (var s in beeps) if (!s.isPlaying) { s.PlayOneShot(c); return; }
            beeps[0].PlayOneShot(c);
        }
    }
}

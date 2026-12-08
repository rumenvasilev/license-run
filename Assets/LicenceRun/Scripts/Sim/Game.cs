// Licence Run — Apache License 2.0
// Main game: scene setup, loop, camera, day/night and game flow.
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LicenceRun
{
    public partial class Game : MonoBehaviour
    {
        public static Game Instance;

        public WorldView world;
        public GameUI ui;
        public AudioFx audioFx;
        public readonly InputState input = new InputState();
        MiniMap map;

        public string state = "menu";
        public float simT;
        bool paused, examEnd, bigMap;
        float endAt = -1;
        int camMode;
        float ang;
        float hintEnd;

        Camera cam;
        Light sun, headL;
        Vector3 camPos, camLook;
        ReflectionProbe probe;
        Material skyDay, skyNight;
        ColorAdjustments colorAdj;
        Bloom bloom;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (Instance != null) return;
            var go = new GameObject("LicenceRun");
            go.AddComponent<Game>();
        }

        void Awake()
        {
            Instance = this;
            DontDestroyOnLoad(gameObject);
#if UNITY_WEBGL && !UNITY_EDITOR
            Application.targetFrameRate = -1;
#else
            Application.targetFrameRate = 60;
#endif
            GameData.Load();
            S.Load();
            Road.Build(S.CityKey);
            SetupRendering();
            world = new WorldView();
            world.Build();
            world.LoadWorld(S.CityKey);
            BuildPeds();
            audioFx = new AudioFx();
            // on the listener's object: the WebGL player applies distance roll-off even to 2D sources,
            // and the game object sits at the world origin, hundreds of metres from the camera
            audioFx.Build(cam.gameObject);
            ui = new GameUI(this);
            ui.Build();
            map = new MiniMap();
            map.Build();
            ui.SetMapTexture(map.rt);
            world.BuildSigns(S.cc);
            map.SetLights(world.LightHeads);
            world.BuildCity(S.CityKey);
            SetTime();
            SpawnAI();
            ui.ShowMenu(true);
        }

        // ---------- rendering setup ----------
        void SetupRendering()
        {
            var existing = Camera.main;
            if (existing != null) cam = existing;
            else
            {
                var cgo = new GameObject("Main Camera");
                cgo.tag = "MainCamera";
                cam = cgo.AddComponent<Camera>();
                cgo.AddComponent<AudioListener>();
            }
            cam.fieldOfView = 62;
            cam.nearClipPlane = .3f;
            cam.farClipPlane = 2500;
            cam.cullingMask = ~(1 << MiniMap.Layer);
            cam.clearFlags = CameraClearFlags.Skybox;
            var camData = cam.GetUniversalAdditionalCameraData();
            camData.renderPostProcessing = true;
            camData.antialiasing = AntialiasingMode.FastApproximateAntialiasing;

            var sgo = new GameObject("Sun");
            sun = sgo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = .8f;
            sgo.transform.rotation = Quaternion.LookRotation(-U.W(-300, 500, 200).normalized);

            var hgo = new GameObject("Headlights");
            headL = hgo.AddComponent<Light>();
            headL.type = LightType.Spot;
            headL.color = GameData.Hex(0xfff0d0);
            headL.range = 70;
            headL.spotAngle = 63;
            headL.innerSpotAngle = 32;
            headL.intensity = 0;
            headL.shadows = LightShadows.None;

            var vgo = new GameObject("PostFX");
            var vol = vgo.AddComponent<Volume>();
            vol.isGlobal = true;
            var prof = ScriptableObject.CreateInstance<VolumeProfile>();
            var tm = prof.Add<Tonemapping>(true);
            tm.mode.Override(TonemappingMode.Neutral); // keeps the photo textures' hues (ACES pushes bright blues to purple)
            bloom = prof.Add<Bloom>(true);
            bloom.threshold.Override(1.1f);
            bloom.intensity.Override(.5f);
            colorAdj = prof.Add<ColorAdjustments>(true);
            colorAdj.postExposure.Override(.2f);
            vol.sharedProfile = prof;

            var pgo = new GameObject("SkyProbe");
            probe = pgo.AddComponent<ReflectionProbe>();
            probe.mode = ReflectionProbeMode.Realtime;
            probe.refreshMode = ReflectionProbeRefreshMode.ViaScripting;
            probe.timeSlicingMode = ReflectionProbeTimeSlicingMode.NoTimeSlicing;
            probe.cullingMask = 0;
            probe.size = new Vector3(5000, 2000, 5000);
            probe.resolution = 128;
            probe.hdr = true;
            pgo.transform.position = new Vector3(-200, 50, 200);

            var sh = Shader.Find("LicenceRun/SkyPanorama");
            skyDay = new Material(sh);
            skyDay.SetTexture("_MainTex", Resources.Load<Texture2D>("Sky/day"));
            skyDay.SetFloat("_Exposure", 1f);
            skyNight = new Material(sh);
            skyNight.SetTexture("_MainTex", Resources.Load<Texture2D>("Sky/night"));
            skyNight.SetFloat("_Exposure", 1f);

            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.ambientMode = AmbientMode.Trilight;
        }

        public void SetTime()
        {
            bool n = S.Night;
            RenderSettings.skybox = n ? skyNight : skyDay;
            RenderSettings.fogColor = GameData.Hex(n ? 0x2a2633 : 0xc4c9cc);
            RenderSettings.fogStartDistance = n ? 60 : 150;
            RenderSettings.fogEndDistance = n ? 620 : 1100;
            RenderSettings.ambientSkyColor = GameData.Hex(n ? 0x7f92d0 : 0xdde8ff) * (n ? .45f : 1f);
            RenderSettings.ambientEquatorColor = GameData.Hex(n ? 0x4a4a66 : 0xb8c0cc) * (n ? .45f : 1f);
            RenderSettings.ambientGroundColor = GameData.Hex(n ? 0x2a2018 : 0x3a3228) * (n ? .45f : 1f);
            RenderSettings.defaultReflectionMode = DefaultReflectionMode.Skybox;
            sun.intensity = n ? .35f : 1.6f;
            sun.color = GameData.Hex(n ? 0x9fb2ee : 0xfff4e0);
            headL.intensity = n ? 40f : 0f;
            colorAdj.postExposure.Override(n ? .15f : 0f);
            world.SetNight(n);
            DynamicGI.UpdateEnvironment();
            probe.RenderProbe();
        }

        public void OnCountryChanged()
        {
            if (!SyncWorld())
            {
                world.BuildSigns(S.cc);
                map.SetLights(world.LightHeads);
                world.BuildCity(S.CityKey);
            }
        }

        public void OnTownChanged() { SyncWorld(); }

        /// <summary>Each town has its own world (streets, landscape, motorway surroundings): switch to the
        /// chosen town's world if another one is loaded. Returns true when it switched.</summary>
        bool SyncWorld()
        {
            string key = S.CityKey;
            if (world.WorldKey == key) return false;
            foreach (var a in AI) if (a.view != null) a.view.Destroy();
            AI.Clear();
            foreach (var c in Road.crossings) c.peds.Clear();
            foreach (var sl in pedPool) { sl.busy = false; if (sl.g != null) sl.g.SetActive(false); }
            Road.Build(key);
            world.LoadWorld(key);
            world.BuildCity(key);
            world.BuildSigns(S.cc);
            map.Rebuild();
            map.SetLights(world.LightHeads);
            P.e = null; P.inNode = null; P.headNode = null; P.fromNode = null; P.app = null; P.entry = null; P.laneE = null;
            P.startFrom = null; P.startTo = null;
            route = null;
            SetTime();
            SpawnAI();
            return true;
        }

        // ---------- game flow ----------
        public void StartGame()
        {
            ui.ShowMenu(false);
            ui.HideResult();
            ui.ShowPause(false);
            ui.ClearToasts();
            Road.conflictCache.Clear();
            SyncWorld();
            world.BuildSigns(S.cc);
            map.SetLights(world.LightHeads);
            world.BuildCity(S.CityKey);
            SetTime();
            P.ok = false;
            PickStart();
            ResetPlayer();
            SpawnAI();
            simT = 0;
            log.Clear();
            cool.Clear();
            tmrS = tmrSH = 0;
            examEnd = false;
            endAt = -1;
            paused = false;
            model = ScoreModel.Make(S.cc);
            NewRoute(P.startTo, P.startFrom);
            state = "drive";
            UpdCam(0, true);
            ui.RenderScore(model.Hud());
            ui.ResetInstr();
            ui.SetWho();
            ui.Hint(S.cls == "A" ? S.t("keys") : S.t("belt"), 9);
            if (S.cls != "A") ui.Flash(S.t("belt"), 3);
            map.SetActive(true);
        }

        void EndExam(bool ok)
        {
            if (state != "drive") return;
            state = "result";
            bool passed = ok && model.Pass();
            string reason = "";
            if (model.reason != null)
            {
                if (model.reason.StartsWith("S:")) reason = S.t("rSerious") + GameData.Fault(model.reason.Substring(2), S.lang)[0];
                else reason = model.reason == "accum" ? S.t("rAccum") : model.reason == "repeat" ? S.t("rRepeat") : model.reason == "low" ? S.t("rLow") : S.t("rPts");
            }
            ui.ShowResult(passed, ok, reason, model, log);
        }

        public void KeepDriving()
        {
            ui.HideResult();
            S.mode = "practice";
            model = ScoreModel.Make(S.cc);
            ui.RenderScore(model.Hud());
            state = "drive";
            examEnd = false;
            endAt = -1;
            NewRoute(P.headNode ?? P.inNode ?? U.Pick(Road.TownJunctions()), P.fromNode);
            ui.SetWho();
        }

        public void ToMenu()
        {
            state = "menu";
            paused = false;
            ui.ShowMenu(true);
            P.ok = false;
            if (P.view != null) P.view.SetVisible(false);
            map.SetActive(false);
        }

        public void SetPause(bool p)
        {
            if (state != "drive") return;
            paused = p;
            ui.ShowPause(p);
        }

        public void Action(string k)
        {
            if (state != "drive") return;
            if (k == "indL") { P.ind = P.ind == "L" ? null : "L"; P.indH = P.h; }
            else if (k == "indR") { P.ind = P.ind == "R" ? null : "R"; P.indH = P.h; }
            else if (k == "belt") { if (S.cls != "A") { P.belt = !P.belt; audioFx.Beep(P.belt ? 900 : 500, .06f); } }
            else if (k == "cam") { camMode = (camMode + 1) % 3; UpdCam(0, true); }
            else if (k == "pause") SetPause(!paused);
            else if (k == "map") { bigMap = !bigMap; map.big = bigMap; ui.SetBigMap(bigMap); }
            else if (k == "mute") { audioFx.muted = !audioFx.muted; ui.Flash(audioFx.muted ? S.t("mute") : S.t("unmute"), .9f); }
        }

        // ---------- loop ----------
        void Step(float dt)
        {
            simT += dt;
            UpdPeds(dt);
            foreach (var a in AI) UpdAI(a, dt);
            if (state == "drive" && !examEnd)
            {
                P.stillT = Mathf.Abs(P.v) < .3f ? P.stillT + dt : 0;
                Drive(dt);
                RoadState(dt);
                Collide();
                Monitor(dt);
                if (route != null && route.pull && P.inNode == null && P.e != null && Mathf.Abs(P.v) < .3f && P.lat > 0)
                {
                    P.stopT += dt;
                    if (P.stopT > 1)
                    {
                        if (S.mode == "exam") EndExam(true);
                        else { ui.Flash(S.t("newRoute"), 2.2f); NewRoute(P.headNode, P.fromNode); }
                        P.stopT = 0;
                    }
                }
                else P.stopT = 0;
            }
            else if (state == "drive") P.v *= .95f;
        }

        void Update()
        {
            float dt = Mathf.Min(.05f, Time.unscaledDeltaTime);
            input.Poll(Action);
            if (endAt > 0 && Time.unscaledTime >= endAt) { endAt = -1; EndExam(false); }
            if (state == "menu")
            {
                Step(dt);
                ang += dt * .05f;
                float cx = Mathf.Cos(ang) * 420, cz = Mathf.Sin(ang) * 420;
                cam.transform.position = U.W(cx, 130, cz);
                cam.transform.LookAt(U.W(0, 0, 0), Vector3.up);
            }
            else if (state == "drive" && !paused)
            {
                int n = Mathf.CeilToInt(dt / (1f / 60f));
                for (int i = 0; i < n; i++) Step(dt / n);
                float lean = S.cls == "A" ? -P.steer * Mathf.Min(1, Mathf.Abs(P.v) / 12) * .35f : 0;
                P.view.SetPose(P.x, P.y, P.z, P.h, lean, P.pitch);
                bool on = Mathf.FloorToInt(simT * 2.5f) % 2 == 0;
                P.view.SetIndicators(P.ind == "L" && on, P.ind == "R" && on);
                P.view.SetBrake(input.Brake > 0 || (P.auto && P.autoT < 0));
                float pt = Mathf.Tan(P.pitch);
                headL.transform.position = U.W(P.x + P.fx * P.len / 2, P.y + 1.2f, P.z + P.fz * P.len / 2);
                headL.transform.LookAt(U.W(P.x + P.fx * 30, P.y + pt * 30, P.z + P.fz * 30));
                UpdCam(dt, false);
                ui.UpdateHud(P, NextInstr(), route != null && route.pull, simT);
                map.Update(P, AI, route, simT);
                if (P.ind != null)
                {
                    if (on != tickPrev) audioFx.Beep(on ? 1800 : 1400, .02f);
                    tickPrev = on;
                }
            }
            bool live = state == "drive" && !paused && !examEnd && P.ok;
            audioFx.Tick(live, P.v, S.cls, dt);
            world.UpdateLights(simT);
            world.DrawTrees(cam.transform.position);
            ui.Tick(dt);
        }
        bool tickPrev;

        void UpdCam(float dt, bool snap)
        {
            var sp = P.sp;
            float px, py, pz, lx, ly, lz;
            float pt = Mathf.Tan(P.pitch);
            if (camMode == 0)
            {
                px = P.x - P.fx * sp.cd; pz = P.z - P.fz * sp.cd; py = P.y + sp.ch - pt * sp.cd * .6f;
                // never below the road surface behind the vehicle (cresting a hill, leaving a bridge)
                float gy; Road.Surface(px, pz, P.y, out gy); py = Mathf.Max(py, gy + 1.2f);
                lx = P.x + P.fx * 6; lz = P.z + P.fz * 6; ly = P.y + 1.3f + pt * 6;
            }
            else if (camMode == 1)
            {
                float eh = S.cls == "C" || S.cls == "D" ? 2.6f : S.cls == "A" ? 1.5f : 1.2f;
                float fw = S.cls == "D" ? sp.len / 2 - 1 : S.cls == "C" ? sp.len / 2 - 1.2f : .2f;
                px = P.x + P.fx * fw; pz = P.z + P.fz * fw; py = P.y + eh + pt * fw;
                lx = P.x + P.fx * 40; lz = P.z + P.fz * 40; ly = P.y + eh - .6f + pt * 40;
            }
            else
            {
                px = P.x + .01f; pz = P.z + .01f; py = P.y + 75;
                lx = P.x; lz = P.z; ly = P.y;
            }
            var tp = U.W(px, py, pz); var tl = U.W(lx, ly, lz);
            float k = snap || camMode != 0 ? 1 : 1 - Mathf.Exp(-dt * 7);
            camPos = snap ? tp : Vector3.Lerp(camPos, tp, k);
            camLook = Vector3.Lerp(camLook, tl, snap ? 1 : 1 - Mathf.Exp(-dt * 10));
            cam.transform.position = camPos;
            cam.transform.LookAt(camLook, camMode == 2 ? new Vector3(0, 0, -1) : Vector3.up);
            P.view.SetVisible(!(camMode == 1 && S.cls != "A"));
        }

        void OnApplicationPause(bool p)
        {
            if (p && state == "drive" && !paused) SetPause(true);
        }
    }
}

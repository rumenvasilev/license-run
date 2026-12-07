// Licence Run — Apache License 2.0
// Keyboard, gamepad and on-screen touch input.
using System;
using UnityEngine;

namespace LicenceRun
{
    public class InputState
    {
        public float Throttle, Brake, Steer;
        public bool HardBrake;
        // held on-screen buttons
        public bool touchUp, touchDown, touchLeft, touchRight;

        static readonly KeyCode[] padIndL = { KeyCode.JoystickButton4 }, padIndR = { KeyCode.JoystickButton5 };

        public void Poll(Action<string> action)
        {
            bool up = Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow) || touchUp || Input.GetKey(KeyCode.JoystickButton7);
            bool down = Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow) || touchDown || Input.GetKey(KeyCode.JoystickButton6);
            Throttle = up ? 1 : 0;
            Brake = down ? 1 : 0;
            float st = ((Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow) || touchRight) ? 1 : 0) - ((Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow) || touchLeft) ? 1 : 0);
            float pad = 0;
            try { pad = Input.GetAxisRaw("Horizontal"); } catch (Exception) { pad = 0; }
            if (st == 0 && Mathf.Abs(pad) > .12f) st = pad;
            Steer = st;
            HardBrake = Input.GetKey(KeyCode.Space);

            if (Input.GetKeyDown(KeyCode.Q) || Down(padIndL)) action("indL");
            if (Input.GetKeyDown(KeyCode.E) || Down(padIndR)) action("indR");
            if (Input.GetKeyDown(KeyCode.B) || Input.GetKeyDown(KeyCode.JoystickButton2)) action("belt");
            if (Input.GetKeyDown(KeyCode.C) || Input.GetKeyDown(KeyCode.JoystickButton3)) action("cam");
            if (Input.GetKeyDown(KeyCode.M)) action("map");
            if (Input.GetKeyDown(KeyCode.N)) action("mute");
            if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P) || Input.GetKeyDown(KeyCode.JoystickButton9)) action("pause");
        }

        static bool Down(KeyCode[] ks)
        {
            foreach (var k in ks) if (Input.GetKeyDown(k)) return true;
            return false;
        }

        public void Clear()
        {
            touchUp = touchDown = touchLeft = touchRight = false;
        }
    }
}

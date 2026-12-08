# Licence Run

A driving-exam game built in **Unity 6.3 LTS (URP)** for the web. Drive a car, motorcycle, truck or bus through Berlin, Paris, Sofia or New York, out on country roads and onto the motorway. An examiner marks every move by the practical-exam rules of **Germany, France or Bulgaria**.

**▶ Play it: https://rumenvasilev.github.io/license-run/** (once the first CI build has deployed)

![Driving through town by day](docs/screenshots/city-day.jpg)

| | |
|---|---|
| ![Main menu](docs/screenshots/menu.jpg) | ![Town at night](docs/screenshots/city-night.jpg) |
| ![Truck on a country road](docs/screenshots/country-road.jpg) | ![Motorway at night](docs/screenshots/motorway-night.jpg) |

*Screenshots are from the original browser version. The Unity version uses the same road network, vehicles and rules, with 3D towns.*

> Training game, not an official exam. The rules are simplified, so check your official handbook.

## Features

- **Three rule sets:** Germany, France and Bulgaria. Each has its own speed limits, fault severities and pass/fail scoring:
  - Germany: fault points (simplified)
  - France: the 31-point grid
  - Bulgaria: the 1 / 3 / 10-point method
- **Four UI languages:** English, Deutsch, Français and Български. The language is chosen separately from the country.
- **Four licence classes:** motorcycle (A), car (B), truck (C) and bus (D), each with its own handling and limits.
- **Exam and Practice modes.** Exam ends the test on a fail. Practice shows each fault and keeps going.
- **Routes:** City (traffic lights and STOP junctions), Country (curves and a T-junction), Motorway, Full exam, or Surprise. Every drive starts on a random street.
- **What the examiner checks:** lights and amber, STOP and give-way, right-before-left, left turns against oncoming traffic, indicators, lane discipline, following distance, speed limits and zones, pedestrian crossings, kerbs, seat belt and collisions.
- **Living traffic:** AI cars, vans, trucks, buses and motorbikes with car-following and junction rules, plus pedestrians.
- **Day and night** with HDR skies, photo-textured roads, and trees made from scanned bark and leaves.
- **Four 3D towns** on the same street grid, each with its own buildings, paving and street furniture: **Berlin** (Altbau with stucco, balconies, oriels and mansard roofs), **Paris** (Haussmann limestone, wrought-iron balconies, cafés, potelets), **Sofia** (plastered centre with the yellow-paved boulevard and trolleybus wires, panel-block districts) and **New York** (brownstones with stoops, walk-ups with fire escapes, pre-war blocks with water towers, Art Deco and glass towers). The town follows the country rules, or pick one under *Town* in the menu.
- **Controls:** keyboard, gamepad and on-screen touch buttons.

## Controls

| Key | Gamepad | Action |
|---|---|---|
| W / ↑ | RT | Throttle |
| S / ↓ | LT | Brake, then reverse when stopped |
| A / D, ← / → | Left stick | Steer |
| Space | | Hard brake |
| Q / E | LB / RB | Left / right indicator |
| B | X | Seat belt |
| C | Y | Change camera |
| M | | Full map |
| N | | Sound on/off |
| Esc / P | Start | Pause |

## Open the project

1. Install **Unity 6000.3.30f1** (Unity 6.3 LTS) with **WebGL Build Support** from Unity Hub.
2. Open this folder as a project. Packages (URP, UGUI, glTFast) resolve automatically.
3. On first open, `Assets/LicenceRun/Editor/ProjectSetup.cs` creates the URP pipeline asset (`Assets/Settings`), the main scene (`Assets/Scenes/Main.unity`) and import settings, then re-imports the glTF models for URP. You can run it again from **Licence Run → Run project setup**.
4. Open `Assets/Scenes/Main.unity` and press Play. The game builds its whole world, UI and lighting from code at start-up.

Build locally with **Licence Run → Build WebGL** (output in `Builds/WebGL`).

## CI and GitHub Pages

`.github/workflows/build-deploy.yml` builds the WebGL player with [GameCI](https://game.ci) on every push to `main` and deploys it to GitHub Pages. All actions are pinned to commit SHAs.

One-time setup:

1. **Unity licence secrets** (Settings → Secrets and variables → Actions): `UNITY_EMAIL`, `UNITY_PASSWORD` and `UNITY_LICENSE` (the contents of your `.ulf` licence file). See GameCI's [activation guide](https://game.ci/docs/github/activation).
2. **Pages:** Settings → Pages → Build and deployment → Source → **GitHub Actions**.

## Project layout

```
Assets/LicenceRun/Scripts/   game code (C#)
  Core/    rules data, settings, road network, right-of-way, drivable surface
  Sim/     game loop, AI traffic, pedestrians, player physics, examiner, scoring, audio, input
  View/    world loading, vehicles, signs, traffic lights, day/night
  UI/      menu, HUD, minimap, dialogs (UGUI built in code)
Assets/LicenceRun/Editor/    project setup and the WebGL build method
Assets/Resources/            models (glTF), data (JSON), shaders, fonts, UI sprites, HDR skies
tools/web-export/            the original web version and the scripts that exported the models and data
docs/screenshots/            images for this README
```

## Re-exporting the models

The town, signs and vehicles were modelled in the original three.js version (`tools/web-export/web`). To regenerate the files in `Assets/Resources`:

```sh
cd tools/web-export
npm pack three@0.128.0 && tar xzf three-0.128.0.tgz   # creates ./package
pip install playwright pillow
python run_export.py        # models, instance lists, the four towns, rules data
python ui_sprites.py        # UI sprites and arrows
python preview_cities.py /tmp/towns   # optional: street-level renders of each town
```

The towns are generated by `city3d_core.js` (building parts: windows, balconies, stoops, roofs, shopfronts, street furniture) and `city3d_cities.js` (one plan per city). Each town is written as `Models/city_<key>.glb` plus `Data/city_<key>.json`; Unity loads only the town in use.

Trees and the building rows are randomised, so a new export changes the layout. Each town (`ny`, `berlin`, `paris`, `sofia`) has its own world: street plan, road rules (one-way grids, roundabouts, boulevards) and landscape. Models and the `network_*` / `instances_*` / `protogeo_*` / `city_*` files must come from the same export run.

## Licence

The code is licensed under the [Apache License 2.0](LICENSE).

The images, models' textures and font keep their own licences. The textures, skies and tree scans are CC0 from [Poly Haven](https://polyhaven.com). The buildings are modelled in code; the New York street photos in `tools/web-export/source-images/facades` (Wikimedia Commons: public domain, CC0 or CC BY-SA) served as references and are not shipped in the game. The Exo 2 font is under the SIL Open Font License. [NOTICE](NOTICE) lists every author, licence and source link, and the game menu has a *Photo credits* section.

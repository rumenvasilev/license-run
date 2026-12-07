# Licence Run

A driving-exam game that runs in your browser. Drive a car, motorcycle, truck or bus through a photo-textured New York–style town, out on country roads and onto the motorway. An examiner marks every move by the practical-exam rules of **Germany, France or Bulgaria**.

**▶ Play it now: https://rumenvasilev.github.io/license-run/**

![Driving through town by day](docs/screenshots/city-day.jpg)

| | |
|---|---|
| ![Main menu](docs/screenshots/menu.jpg) | ![Town at night](docs/screenshots/city-night.jpg) |
| ![Truck on a country road](docs/screenshots/country-road.jpg) | ![Motorway at night](docs/screenshots/motorway-night.jpg) |

> Training game, not an official exam. The rules are simplified, so check your official handbook.

## Features

- **Three rule sets:** Germany, France and Bulgaria. Each has its own speed limits, fault severities and pass/fail scoring:
  - Germany: fault points
  - France: the 31-point grid
  - Bulgaria: the 1 / 3 / 10-point method
- **Four UI languages:** English, Deutsch, Français and Български. The language is chosen separately from the country.
- **Four licence classes:** motorcycle (A), car (B), truck (C) and bus (D). Each has its own handling and limits.
- **Exam and Practice modes.** Exam ends the test on a fail. Practice shows each fault and keeps going.
- **Route choice:**
  - City, with traffic lights and STOP junctions
  - Country, a loop with curves and a T-junction
  - Motorway
  - Full exam (all of the above)
  - Surprise
  Every drive starts on a random street.
- **What the examiner checks:**
  - traffic lights and amber
  - STOP and give-way signs
  - right-before-left
  - turning left against oncoming traffic
  - indicators
  - lane discipline
  - following distance
  - speed limits and speed zones
  - pedestrian crossings
  - kerbs
  - seat belt
  - collisions
- **Living traffic:** AI cars, vans, trucks, buses and motorbikes, plus pedestrians.
- **Day and night,** with real HDR skies, photo-textured roads and pavements, building fronts from New York street photos, and trees made from scanned bark and leaves.
- **Controls:** keyboard, gamepad and touch.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Throttle |
| S / ↓ | Brake, then reverse when stopped |
| A / D, ← / → | Steer |
| Space | Hard brake |
| Q / E | Left / right indicator |
| B | Seat belt |
| C | Change camera |
| M | Full map |
| N | Sound on/off |
| Esc / P | Pause |

## Run locally

It's a static site with no build step. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

three.js r128 and the Exo 2 font load from public CDNs, so the first load needs an internet connection.

## Project layout

```
index.html               page, styles and menu markup
js/game.js               game code: rules engine, traffic, physics, rendering
js/assets.js             embedded textures, HDR skies and facade photos (generated, about 7.8 MB)
assets/                  source images used to generate js/assets.js
docs/screenshots/        images for this README
.github/workflows/       GitHub Pages deployment
```

## Deployment

Every push to `main` deploys the site to GitHub Pages using `.github/workflows/pages.yml`. To turn it on for a new repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.

## Licence

The code is licensed under the [Apache License 2.0](LICENSE).

The images have their own licences. The textures, skies and tree scans are CC0 from [Poly Haven](https://polyhaven.com). The building fronts are cropped from Wikimedia Commons photos that are public domain, CC0 or CC BY-SA. [NOTICE](NOTICE) lists every author, licence and source link, and the game menu has a *Photo credits* section with the same credits.

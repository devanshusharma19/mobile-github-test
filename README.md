# Incredible India Travel Atlas 🇮🇳

An interactive, mobile/tablet/laptop travel guide covering **8 top Indian tourist states** — **124 iconic destinations**, **64 road-trip & public-bus itineraries**, **229 food spots (146 verified Google-rated)**, **329 day-by-day Veg & Non-Veg food stops**, **dynamic per-state color themes**, **real OSRM highway routing with rotating Car/Bus animations**, **`Hide Map` / `Show Map` reading mode**, **`Export PDF`**, and an **automated 20-test Playwright E2E suite**.

![Kerala Backwaters](assets/backwaters.jpg)

## Live Website Links (Direct State Deep Links)

- **Main Site (Kerala default):** [https://devanshusharma19.github.io/mobile-github-test/](https://devanshusharma19.github.io/mobile-github-test/)

| State | Direct Link | Theme | Destinations | Itineraries (Road + Bus) | Food Spots (Rated) | Transit |
| --- | --- | --- | :---: | :---: | :---: | :---: |
| **Kerala** | [`#kerala`](https://devanshusharma19.github.io/mobile-github-test/#kerala) | Emerald & Gold | 16 | 9 (6 Road, 3 Bus) | 33 (28) | KSRTC |
| **Rajasthan** | [`#rajasthan`](https://devanshusharma19.github.io/mobile-github-test/#rajasthan) | Royal Maroon & Gold | 16 | 8 (6 Road, 2 Bus) | 26 (12) | RSRTC |
| **Goa** | [`#goa`](https://devanshusharma19.github.io/mobile-github-test/#goa) | Coastal Azure & Coral | 14 | 7 (5 Road, 2 Bus) | 27 (21) | KTC |
| **Himachal Pradesh** | [`#himachal`](https://devanshusharma19.github.io/mobile-github-test/#himachal) | Alpine Slate & Cedar | 15 | 8 (6 Road, 2 Bus) | 35 (25) | HRTC |
| **Tamil Nadu** | [`#tamilnadu`](https://devanshusharma19.github.io/mobile-github-test/#tamilnadu) | Temple Crimson & Bronze | 16 | 8 (6 Road, 2 Bus) | 31 (20) | TNSTC |
| **Uttarakhand** | [`#uttarakhand`](https://devanshusharma19.github.io/mobile-github-test/#uttarakhand) | Ganga Teal & Saffron | 15 | 8 (6 Road, 2 Bus) | 27 (17) | UTC |
| **Karnataka** | [`#karnataka`](https://devanshusharma19.github.io/mobile-github-test/#karnataka) | Silk Burgundy & Sandal | 16 | 8 (6 Road, 2 Bus) | 19 (4) | KSRTC |
| **Maharashtra** | [`#maharashtra`](https://devanshusharma19.github.io/mobile-github-test/#maharashtra) | Sahyadri Slate & Saffron | 16 | 8 (6 Road, 2 Bus) | 31 (19) | MSRTC |
| **Total** | — | 8 Themes | **124** | **64 (47 Road, 17 Bus)** | **229 (146)** | — |

> Every push to `main` automatically updates the live GitHub Pages site.

## Key Features

- **Dynamic Per-State Themes:** Switching states via the header dropdown updates CSS variables, header gradient, `<meta name="theme-color">`, browser title, Food hero photo, state boundary polygon, vehicle marker colors, PDF accent colors, URL hash (`#rajasthan`, `#goa`, etc.), and `localStorage` preference.
- **Real Road Routing & Animated Vehicle Icons:** Uses the free **OSRM** routing API (cached in memory with smooth offline fallback) to draw actual highways & ghat hairpin roads, while a **rotating directional Car or Bus SVG** drives smoothly along the route (`Play / Pause`).
- **64 Itineraries — Road Trips & Public Bus Routes:** Filter by **Travel Mode** (`All Modes`, `Road Trip`, `By Bus`) and **Duration** (`3–4 Days`, `5–6 Days`, `7+ Days`) across all 8 states with color-coded day-by-day map routes (`← Prev`, `All Days`, `Next →`).
- **Veg & Non-Veg Food Stops + Google Ratings:** Every single one of the **329 itinerary days** across all 8 states includes a curated **Food Stop** with both green **VEG** and red **NON-VEG** options plus direct **Maps ↗** links. **146 verified Google Maps rating snapshots** are shown where available, with honest **`Live Score`** links to Google Maps everywhere else.
- **Hide Map / Itinerary-Only Mode:** One-tap **`Hide Map` / `Show Map`** button toggles a clean, full-width, multi-column reading view with full mobile scrolling and day/place interactivity.
- **Export PDF & Open in Google Maps:** One-tap **`Export PDF`** generates a print-ready, state-themed A4 PDF report alongside direct **`Google Maps Route ↗`** links.
- **26 Optimized Local Photos:** Dedicated regional scenery, heritage, and culinary imagery stored cleanly inside `assets/`.

## Automated End-to-End Testing (`TC-01` – `TC-20`)

See [`TEST_CASES.md`](TEST_CASES.md) for the complete matrix and mandatory test-first workflow rule.

```bash
python3 tests/test_e2e.py
```

## Project Files

- `index.html` — Semantic 4-tab layout, `#stateSelect` switcher, Hide/Show Map toggle & print-ready PDF container
- `styles.css` — Dynamic CSS-variable theming system, responsive Laptop/Tablet/Mobile layout & `@media print`
- `data.js` — Kerala dataset (16 places, 9 itineraries, 48 food-stop days) & shared category metadata
- `data/*.js` — Modular datasets for Rajasthan (16/8), Goa (14/7), Himachal (15/8), Tamil Nadu (16/8), Uttarakhand (15/8), Karnataka (16/8), Maharashtra (16/8) & `states-index.js` master registry
- `app.js` — State switching, dynamic themes, OSRM routing, rotating Car/Bus animation, day stepper & PDF export
- `tests/test_e2e.py` — Automated Playwright end-to-end test suite (`TC-01`–`TC-20`)
- `TEST_CASES.md` & `AGENTS.md` — Test case matrix & mandatory test-first workflow
- `assets/` — 26 optimized scenic, heritage & food JPEG images
- `.nojekyll` — Clean static serving on GitHub Pages
# Kerala Travel Atlas 🌴

An interactive, mobile/tablet/laptop travel guide for **16 iconic Kerala destinations** featuring **9 road-trip & KSRTC bus itineraries**, **real OSRM highway routing with rotating Car/Bus animations**, **Veg & Non-Veg food stops**, **Google Maps ratings & review links**, **`Hide Map` / `Show Map` reading mode**, **`Export PDF`**, and an **automated 15-test Playwright E2E suite**.

![Kerala Backwaters](assets/backwaters.jpg)

## Live Website Link

- **Open Live Site:** [https://devanshusharma19.github.io/mobile-github-test/](https://devanshusharma19.github.io/mobile-github-test/)

> Every push to `main` automatically updates the live GitHub Pages site.

## Key Features

- **Real Road Routing & Animated Vehicle Icons:** Uses the free **OSRM** routing API (cached in memory with smooth offline fallback) to draw actual Kerala highways & Western Ghats hairpin roads, while a **rotating directional Car or KSRTC Bus SVG** drives smoothly along the route at steady speed (`Play / Pause`).
- **9 Itineraries — Road Trips & By Bus (3 to 10 Days):**
  - Filter by **Travel Mode** (`All Modes`, `Road Trip`, `By Bus`) and **Duration** (`3–4 Days`, `5–6 Days`, `7–10 Days`)
  - Includes **6 Car Road Trips** and **3 KSRTC Public Bus Itineraries** with realistic boarding & driving tips
  - Color-coded day-by-day map routes with `← Prev`, `All Days`, and `Next →` stepping
- **Veg & Non-Veg Food Stops + Google Ratings:**
  - Every single day across all **48 itinerary days** includes a curated **Food Stop** showing **both** green **VEG** and red **NON-VEG** options with a one-tap **Maps ↗** link
  - Dedicated **Food** tab with Kerala Sadya hero banner and **Google Maps rating snapshots** for iconic Kerala eateries (plus direct live **Reviews ↗** links)
- **Hide Map / Itinerary-Only Mode:** One-tap **`Hide Map` / `Show Map`** button toggles a clean, full-width, multi-column reading view and restores the default split map view smoothly.
- **Export PDF & Open in Google Maps:** One-tap **`Export PDF`** generates a clean print-ready A4 PDF itinerary report (trip summary, transport tip, all days, Veg/Non-Veg stops, and full route URL), alongside direct **`Google Maps Route ↗`** links.
- **12 Custom Place & Food Photos:** Distinct imagery across Bekal Fort, Wayanad, Jatayu Earth's Center, Thiruvananthapuram, Kovalam Lighthouse, Kerala Sadya, Backwaters, Munnar, Beaches, Waterfalls, Heritage, and Wildlife.

## Automated End-to-End Testing (`TC-01` – `TC-15`)

See [`TEST_CASES.md`](TEST_CASES.md) for the full test case matrix and test-first workflow rule.

Run all 15 E2E tests (covers Laptop `1280×720`, Tablet `768×1024`, and Mobile `390×844`):

```bash
python3 tests/test_e2e.py
```

## Project Files

- `index.html` — Semantic 4-tab layout, Hide/Show Map toggle & print-ready PDF container
- `styles.css` — Responsive styles, full-width reading mode, Car/Bus marker, Veg/Non-Veg boxes & `@media print`
- `data.js` — 16 destinations, 9 road/bus itineraries & 48 days of Veg/Non-Veg food stops
- `app.js` — OSRM real road routing, rotating Car/Bus animation, day stepper, filters & PDF export
- `tests/test_e2e.py` — Automated Playwright end-to-end test suite (`TC-01`–`TC-15`)
- `TEST_CASES.md` & `AGENTS.md` — Test case matrix & mandatory test-first workflow
- `assets/` — 12 optimized scenic & food JPEG images
- `.nojekyll` — Clean static serving on GitHub Pages
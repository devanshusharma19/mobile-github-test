# Kerala Travel Atlas — Test Cases & E2E Workflow

> **Test-First Workflow Rule:**
> 1. For every **new feature or bug fix**, add or update a test case (`TC-XX`) in this file **and** in [`tests/test_e2e.py`](tests/test_e2e.py) **before** implementing the change.
> 2. After **every code change**, run the full end-to-end suite (`python3 tests/test_e2e.py`) and verify **100% PASS** with **0 console errors** before pushing to GitHub.

## Test Case Matrix

| ID | Category | Scenario Verified | Viewports |
| :--- | :--- | :--- | :--- |
| **TC-01** | Core Load & Assets | Page returns HTTP 200, proper title & favicon, 0 console errors, all 12 `assets/*.jpg` images exist & load cleanly | Laptop |
| **TC-02** | Explore & Search | All 16 Kerala destinations render, category filter chips narrow results, search filters text, empty state escapes HTML safely (no XSS) | Laptop |
| **TC-03** | Guide View | Clicking a place opens Guide tab with hero image, "What You'll See", "About", **Veg & Non-Veg** food picks, "How to Reach" (Air/Rail/Road), and Google Maps link | Laptop |
| **TC-04** | Itinerary Filters | All **9 itineraries** load (6 Road Trips + 3 By Bus). Travel Mode chips (`Road Trip`, `By Bus`, `All Modes`) and Duration chips (`3–4 Days`, `5–6 Days`, `7–10 Days`) filter accurately | Laptop |
| **TC-05** | Road Trip & Real Road Car | Selecting a Road Trip itinerary fetches real **OSRM road geometry** (or graceful fallback), updates banner to `Live Road`/`Road Est.`, draws color-coded day polylines, renders Day 1–N legend, and animates a **directional rotating Car SVG** (`#activeVehicleRotator`) with Play/Pause toggle | Laptop |
| **TC-06** | Bus Itinerary & Bus Icon | Selecting a **By Bus** itinerary displays the KSRTC/bus travel tip box, `Bus Road`/`Bus Est.` badge, and **directional rotating Bus SVG** marker | Laptop |
| **TC-07** | Day-by-Day Stepper | Clicking `Day 2`, `Next →`, `← Prev`, and `All Days` isolates each day's route, updates banner label (`Day X / N`), and displays **only that day's numbered pins** with muted unnumbered dots for other places (zero duplicate pin numbers) | Laptop |
| **TC-08** | Veg & Non-Veg Day Food | Every day across **all 9 itineraries** includes a `Food Stop` box with **both** green **Veg** and red **Non-Veg** dishes plus a working Google Maps review link | Data + DOM |
| **TC-09** | Food Tab & Google Ratings | Food tab loads Kerala Sadya hero (`assets/food.jpg`), displays verified Google rating badges sorted highest-first, location filter narrows cards, `Locate` opens Guide tab, and every card has `Reviews ↗` | Laptop |
| **TC-10** | Custom Route Planner | Expanding `Build Custom From → To Route`, swapping `From`/`To`, and clicking `Show Real Road` plots a route with updated banner stats & Google Maps link | Laptop |
| **TC-11** | Hide Map / Show Map Mode | Clicking `Hide Map` hides `.map-stage`, applies `.map-hidden` full-width reading grid, changes label to `Show Map`; clicking `Show Map` restores split view & map cleanly | Laptop + Mobile |
| **TC-12** | Export PDF Report | Clicking `Export PDF` populates `#printReport` with title, travel mode, transport tip, all days, Morning/Afternoon/Evening, Stay, `[VEG]` & `[NON-VEG]` stops, Google Maps route link, and invokes `window.print()` | Laptop |
| **TC-13** | Multi-Viewport Responsive | No horizontal overflow across Laptop (`1280×720`), Tablet (`768×1024`), and Mobile (`390×844`). Mobile zoom controls do **not** overlap the route banner; bottom-sheet handle is **not** occluded by attribution and cycles half → expanded → collapsed → half; single-row 4-tab bar fits cleanly | Laptop, Tablet, Mobile |
| **TC-14** | Map Tiles & Layer Switch | Default basemap uses free no-key **Esri World Topo Map** (no `"API KEY REQUIRED"` URLs/CARTO dependency), and layer switcher cycles `Map → Satellite → Street → Map` | Laptop |
| **TC-15** | Static Pages Readiness | `.nojekyll` exists, `README.md` includes live GitHub Pages URL, all local image/CSS/JS paths resolve with exact casing, and zero hardcoded `localhost` URLs in production files | Static |
| **TC-16** | Hide Map Mode Interactivity | With `Hide Map` active, `#sidePanel` stays inside `.workspace` right below `#topBar`, tabs & cards are visible and clickable, `#panelScroll` scrolls cleanly, clicking a place card opens Guide, clicking a Day card selects that day, and `Start Route Here` / `Show Real Road` automatically reveals the map | Laptop + Mobile |
| **TC-17** | Multi-State Registry & Data Depth | All 8 states (`Kerala`, `Rajasthan`, `Goa`, `Himachal Pradesh`, `Tamil Nadu`, `Uttarakhand`, `Karnataka`, `Maharashtra`) are selectable in `#stateSelect`, each with >= 14 destinations, >= 7 itineraries (both Road Trip & Bus, >= 2 duration tiers), >= 18 food spots (>= 4 Google-rated), and Veg & Non-Veg stops on **every single day** | Static + DOM |
| **TC-18** | Dynamic State Theme & Branding | Switching states updates CSS custom properties (`--emerald-900`), `<meta name="theme-color">`, `document.title`, header `<h1>` (`Rajasthan Atlas`, `Goa Atlas`, etc.), subtitle, URL hash (`#rajasthan`), and Food hero image | Laptop |
| **TC-19** | Cross-State Isolation & PDF | Switching states resets active route/search/filters, repopulates Explore cards (Rajasthan = 16 places incl. Jaipur, Chittorgarh & Bundi), Trip cards, Food tab spots, Custom Route dropdowns, plots route inside the new state, and exports a state-accurate PDF report | Laptop |
| **TC-20** | Multi-State Responsive Header | State selector fits cleanly inside `#topBar` without horizontal overflow or overlapping `Hide Map` / `Full Map` / `Map` buttons across Laptop (`1280×720`), Tablet (`768×1024`), and Mobile (`390×844`) | Laptop, Tablet, Mobile |
| **TC-21** | Stays Tab & Tier Filters | `Stays` tab loads state-themed hero, verified Google-rated stays across **all 8 states** (>= 4 verified rated stays per state), `Budget` / `Mid-Range` / `Luxury` tier filter chips narrow results, `#stayPlaceFilter` filters by destination, `Locate` opens Guide tab, and every card has `Hotels ↗` Google Maps link | Laptop + Data |
| **TC-22** | Guide Stays, Trip Stay Links & 5-Tab Fit | Every Destination Guide renders a **"Where to Stay"** section with best area & Google Maps links; every Itinerary Day card includes a `Stays ↗` link; Export PDF includes stay details; single-row 5-tab bar (`Explore`, `Trips`, `Food`, `Stays`, `Guide`) fits cleanly with zero horizontal overflow on Laptop, Tablet, and Mobile | Laptop, Tablet, Mobile |
| **TC-23** | Multi-Photo City Gallery & Lightbox | Opening any city Guide displays an interactive multi-photo gallery (`>= 4` distinct images with clickable thumbnail strip, `‹`/`›` arrows, counter `1 / N`, and caption); clicking a thumbnail or Next swaps the hero photo; opening fullscreen lightbox previews the photo and closes via `Esc` or close button | Laptop + Mobile |
| **TC-24** | Expanded Sights & Choose-Places Checklist | Every flagship destination renders `>= 6` detailed sights (photo thumbnail, type badge, duration/best moment, description, insider tip, and direct `Map ↗` link) plus city `Getting Around` & `Insider Tips`; users can toggle **`Add` / `Chosen`** checkboxes on individual sights, persist selection, see live chosen count, and generate a multi-stop `Map Chosen ↗` Google Maps link | Laptop + Data |

## How to Run Locally

```bash
python3 tests/test_e2e.py
```

The script automatically starts a local static server on an available port, runs all 24 end-to-end checks in headless Chromium, prints a PASS/FAIL summary for each test case, and exits with code `0` only if every single test passes.

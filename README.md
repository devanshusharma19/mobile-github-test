# Kerala Travel Atlas 🌴

An interactive, responsive travel guide for **16 iconic Kerala destinations** featuring **7 day-by-day color-coded map itineraries**, **animated routes**, and a **location-wise food guide with Google Maps ratings & live review links** — hosted free on **GitHub Pages**.

![Kerala Backwaters](assets/backwaters.jpg)

## Live Website Link

- **Open Live Site:** [https://devanshusharma19.github.io/mobile-github-test/](https://devanshusharma19.github.io/mobile-github-test/)

> Every push to `main` automatically updates the live GitHub Pages site.

## Key Features

- **7 Multi-Day Kerala Itineraries (3 to 10 Days):**
  - *Kochi & Backwaters Weekend* (3 Days)
  - *Misty Hills, Waterfalls & Wildlife* (4 Days)
  - *Classic South Kerala Highlights* (5 Days)
  - *Malabar Forts, Peaks & Spice Coast* (5 Days — North Kerala)
  - *Hills, Backwaters & Cliff Beaches* (6 Days)
  - *Complete Central & South Kerala* (7 Days)
  - *Grand North-to-South Expedition* (10 Days)
- **Day-by-Day Interactive Map Routes:**
  - Filter by trip length (`All`, `3–4 Days`, `5–6 Days`, `7–10 Days`)
  - Color-coded legs for every day when viewing the full trip
  - Tap any day (`Day 1`, `Day 2`, ...) or use `← Prev` / `All Days` / `Next →` in the map bar to zoom into that exact day's route, Morning/Afternoon/Evening plan, photo strip, stay area, and recommended food spot
  - Animated flowing dashed lines + moving traveler marker (`Play / Pause`) + direct **Google Maps** directions
- **Best Food & Google Maps Ratings:**
  - Dedicated **Food** tab with Kerala Sadya hero banner, filterable by location or sorted highest-rated first
  - Features **Google Maps rating snapshots** gathered for iconic Kerala eateries (e.g., Spice Village, Wilton, The Leela Kovalam, Villa Maya, Paragon Kozhikode, Hotel Odhen's, Kashi Art Café, Halais, Cafe Trip is Life)
  - One-tap **Reviews ↗** link on every spot to view live Google Maps ratings, photos, and latest diner reviews
- **12 Custom Place & Food Photos:** Distinct editorial imagery for Bekal Fort, Wayanad, Jatayu Earth's Center, Thiruvananthapuram, Kovalam Lighthouse, Kerala Sadya, Backwaters, Munnar, Beaches, Waterfalls, Heritage, and Wildlife.
- **Tested Across Mobile, Tablet & Laptop:**
  - **Mobile (`390×844`):** Smooth 3-state collapsible bottom sheet, single-row 4-tab bar, non-overlapping bottom-left zoom controls & floating day-stepper banner
  - **Tablet (`768×1024`):** Clean side-by-side split layout with wrapped stats & legend
  - **Laptop (`1280×720`+):** Spacious editorial split view with full multi-day color legend

## Project Files

- `index.html` — Semantic layout, 4-tab workspace & day-stepper map banner
- `styles.css` — Mobile, tablet & laptop responsive styles, bottom sheet & animations
- `data.js` — 16 destinations, 7 multi-day itineraries, sightseeing lists & Google-rated food spots
- `app.js` — Leaflet map, color-coded day routing, traveler animation, filters & food guide
- `assets/` — 12 optimized scenic & food JPEG assets
- `.nojekyll` — Clean static serving on GitHub Pages
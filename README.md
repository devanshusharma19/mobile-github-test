# Kerala Travel Atlas 🌴

An interactive, mobile-first static travel guide and route explorer for **16 iconic tourist destinations across Kerala** (*God's Own Country*).

![Kerala Backwaters](assets/backwaters.jpg)

## Live Website Link

- **GitHub Pages (Live Render Link):** [https://devanshusharma19.github.io/mobile-github-test/](https://devanshusharma19.github.io/mobile-github-test/)

> **Note:** GitHub itself displays `.html` files as source code when clicked directly in the repository viewer. To open this as a clickable live website on GitHub Pages, make sure this repository is **Public** (or on GitHub Pro) and GitHub Pages is enabled from branch **`main` → `/ (root)`**. After that, every `git push` updates the live site automatically!

## Features

- **Interactive Map of Kerala:** Explore 16 destinations from Bekal Fort in the north to Kovalam & Poovar in the south, with **Map (Topo)**, **Satellite**, and **Street** basemap switching.
- **Animated Scenic Routes:** Choose from **4 curated Kerala circuits** or plot any custom **From → To** route with a flowing dashed path, moving traveler marker (`Play / Pause`), approximate road distance & drive time, and a direct **Google Maps** directions link.
- **Rich Destination Guides:** Tap any pin or card to see **About the place**, **What it's famous for**, **Best time to visit**, **Ideal stay**, and **How to reach** (By Air, By Rail, By Road).
- **Search & Category Filters:** Filter instantly across Backwaters, Hill Stations, Beaches, Wildlife, Heritage, and Waterfalls.
- **Mobile-First Design:** Collapsible bottom sheet on phones, split sidebar on desktop, smooth animations, and **zero build step** (pure HTML, CSS, JS).

## Free Hosting Options (Connected to GitHub)

| Platform | Works with Private Repo? | Auto-deploy on Push | Best For |
| :--- | :--- | :--- | :--- |
| **GitHub Pages** | Public repo on free plan | Yes | Simplest native GitHub hosting (Antigravity can enable it via `gh`) |
| **Cloudflare Pages** | Yes (free) | Yes | Fast global CDN & unlimited bandwidth even for private repos |
| **Netlify** | Yes (free) | Yes | Easy one-click GitHub import & mobile preview links |
| **Vercel** | Yes (free) | Yes | Great if you later add frameworks or serverless APIs |

## Project Files

- `index.html` — Semantic page layout and Leaflet map container
- `styles.css` — Responsive emerald/gold editorial theme, bottom sheet & animations
- `data.js` — 16 Kerala tourist destinations, 4 curated routes & boundary outline
- `app.js` — Interactive map, filters, animated routing & traveler playback
- `assets/` — Optimized scenic destination images
- `.nojekyll` — Ensures fast, clean static serving on GitHub Pages
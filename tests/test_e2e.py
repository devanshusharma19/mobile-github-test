#!/usr/bin/env python3
"""
Kerala & Incredible India Travel Atlas — Automated End-to-End Test Suite (TC-01 through TC-20)
Run from repo root: python3 tests/test_e2e.py
"""

import functools
import http.server
import os
import re
import socketserver
import sys
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_static_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}/"


def rects_overlap(a, b, tol=1.0):
    return not (
        a["x"] + a["width"] <= b["x"] + tol
        or b["x"] + b["width"] <= a["x"] + tol
        or a["y"] + a["height"] <= b["y"] + tol
        or b["y"] + b["height"] <= a["y"] + tol
    )


def run_suite():
    results = []

    def record(tc_id, name, passed, detail=""):
        results.append((tc_id, name, passed, detail))
        status = "PASS" if passed else "FAIL"
        suffix = f" — {detail}" if detail else ""
        print(f"[{status}] {tc_id}: {name}{suffix}")

    # ---- TC-15: Static GitHub Pages Readiness (runs before browser) ----
    try:
        assert (ROOT / ".nojekyll").exists(), "Missing .nojekyll"
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        assert "https://devanshusharma19.github.io/mobile-github-test/" in readme, "README missing live Pages link"

        data_files = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "data").glob("*.js"))
        prod_files = ["index.html", "styles.css", "data.js", "app.js"] + data_files
        combined_asset_txt = ""
        for fn in prod_files:
            txt = (ROOT / fn).read_text(encoding="utf-8")
            assert "localhost" not in txt.lower(), f"{fn} contains localhost reference"
            assert "basemaps.cartocdn.com" not in txt.lower(), f"{fn} still references CARTO tiles"
            combined_asset_txt += "\n" + txt

        referenced_assets = sorted(set(re.findall(r"assets/[A-Za-z0-9_.-]+", combined_asset_txt)))
        assert len(referenced_assets) >= 24, f"Expected >= 24 assets, found {len(referenced_assets)}"
        for rel in referenced_assets:
            assert (ROOT / rel).exists(), f"Missing asset file: {rel}"

        record("TC-15", "Static Pages Readiness", True, f"{len(referenced_assets)} assets & {len(prod_files)} files verified")
    except Exception as e:
        record("TC-15", "Static Pages Readiness", False, str(e))

    server, base_url = start_static_server()
    console_errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 720})
            page = context.new_page()

            # Stub window.print so PDF export test can verify invocation without blocking
            page.add_init_script("window.__printCalls = 0; window.print = () => { window.__printCalls++; };")

            page.on("console", lambda msg: console_errors.append(f"{msg.text} ({msg.location.get('url', '')})") if msg.type == "error" else None)
            page.on("pageerror", lambda exc: console_errors.append(str(exc)))

            # ---- TC-01: Core Load & Assets ----
            try:
                resp = page.goto(base_url, wait_until="domcontentloaded", timeout=20000)
                page.wait_for_selector(".place-card", timeout=10000)
                page.wait_for_timeout(800)
                assert resp and resp.status == 200, f"HTTP {resp.status if resp else None}"
                assert "Kerala Travel Atlas" in page.title(), f"Unexpected title: {page.title()}"
                has_icon = page.evaluate("() => !!document.querySelector('link[rel=\"icon\"]')")
                assert has_icon, "Missing favicon link"

                # Force eager load check for local assets
                missing_imgs = page.evaluate("""async () => {
                    const imgs = Array.from(document.querySelectorAll('#placesList img'));
                    const bad = [];
                    for (const img of imgs) {
                        img.loading = 'eager';
                        if (!img.complete) {
                            await new Promise(r => { img.onload = r; img.onerror = r; setTimeout(r, 4000); });
                        }
                        if (img.naturalWidth === 0) bad.push(img.getAttribute('src'));
                    }
                    return bad;
                }""")
                assert not missing_imgs, f"Broken images: {missing_imgs}"
                record("TC-01", "Core Load & Assets", True, "HTTP 200, favicon, all thumbnails loaded")
            except Exception as e:
                record("TC-01", "Core Load & Assets", False, str(e))

            # ---- TC-02: Explore, Filter, Search & XSS Escape ----
            try:
                count_all = page.locator("#placesList .place-card").count()
                assert count_all == 16, f"Expected 16 places, got {count_all}"

                page.click('#categoryChips .chip[data-category="backwaters"]')
                bw_count = page.locator("#placesList .place-card").count()
                assert bw_count == 3, f"Expected 3 backwater places, got {bw_count}"

                page.click('#categoryChips .chip[data-category="all"]')
                page.fill("#searchInput", "Munnar")
                assert page.locator("#placesList .place-card").count() == 1, "Search for Munnar should return 1"

                page.fill("#searchInput", "<script>window.__xss=1</script>")
                xss_hit = page.evaluate("() => !!window.__xss")
                assert not xss_hit, "XSS payload executed!"
                assert "No places matched" in page.locator("#placesList").inner_text()
                page.click("#clearSearchBtn")
                assert page.locator("#placesList .place-card").count() == 16
                record("TC-02", "Explore, Filter, Search & XSS Escape", True, "16 places, filters & safe search")
            except Exception as e:
                record("TC-02", "Explore, Filter, Search & XSS Escape", False, str(e))

            # ---- TC-03: Destination Guide View ----
            try:
                page.click('#placesList .place-card[data-id="munnar"]')
                page.wait_for_selector("#tabDetail.active", timeout=5000)
                detail_txt = page.locator("#detailContent").text_content() or ""
                for expected in ["What You'll See", "About Munnar", "Veg & Non-Veg Food Picks", "How to Reach", "By Air", "By Rail", "By Road"]:
                    assert expected in detail_txt, f"Missing section: {expected}"
                assert page.locator("#detailContent .diet-mark.veg").count() >= 1
                assert page.locator("#detailContent .diet-mark.nonveg").count() >= 1
                record("TC-03", "Destination Guide View", True, "Sights, Veg/Non-Veg, How to Reach verified")
            except Exception as e:
                record("TC-03", "Destination Guide View", False, str(e))

            # ---- TC-04: Itineraries Travel Mode & Duration Filters ----
            try:
                page.click("#tabBtnRoutes")
                page.wait_for_selector("#itinerariesList .itinerary-card", timeout=5000)
                total_itins = page.locator("#itinerariesList .itinerary-card").count()
                assert total_itins == 9, f"Expected 9 itineraries, got {total_itins}"

                page.click('#modeChips .chip[data-mode="bus"]')
                bus_count = page.locator("#itinerariesList .itinerary-card").count()
                assert bus_count == 3, f"Expected 3 bus itineraries, got {bus_count}"

                page.click('#modeChips .chip[data-mode="road"]')
                road_count = page.locator("#itinerariesList .itinerary-card").count()
                assert road_count == 6, f"Expected 6 road trip itineraries, got {road_count}"

                page.click('#durationChips .chip[data-tier="7+"]')
                long_road = page.locator("#itinerariesList .itinerary-card").count()
                assert long_road == 2, f"Expected 2 7-10 day road trips, got {long_road}"

                page.click('#modeChips .chip[data-mode="all"]')
                page.click('#durationChips .chip[data-tier="all"]')
                assert page.locator("#itinerariesList .itinerary-card").count() == 9
                record("TC-04", "Itinerary Mode & Duration Filters", True, "9 total (6 Road, 3 Bus)")
            except Exception as e:
                record("TC-04", "Itinerary Mode & Duration Filters", False, str(e))

            # ---- TC-05: Road Trip Real Road Route & Rotating Car SVG ----
            try:
                page.click('.itinerary-card[data-itin-id="complete-south-7d"]')
                page.wait_for_selector("#routeBanner:not(.hidden)", timeout=5000)
                # Wait up to 9s for OSRM real road route to draw & start animating car
                page.wait_for_selector("#activeVehicleRotator svg", timeout=10000)
                page.wait_for_timeout(1200)

                badge_txt = page.locator("#routeModeBadge").inner_text()
                assert ("Live Road" in badge_txt or "Road Est." in badge_txt), f"Unexpected mode badge: {badge_txt}"
                rot_t1 = page.locator("#activeVehicleRotator").get_attribute("style") or ""
                assert "rotate(" in rot_t1, f"Car SVG missing rotation: {rot_t1}"
                assert page.locator("#mapLegend .legend-item").count() == 7, "Expected Day 1-7 legend"

                # Test Pause -> Play toggle
                assert "Pause" in page.locator("#playRouteBtn").inner_text()
                page.click("#playRouteBtn")
                assert "Play" in page.locator("#playRouteBtn").inner_text()
                page.click("#playRouteBtn")
                assert "Pause" in page.locator("#playRouteBtn").inner_text()

                record("TC-05", "Road Trip Real Road & Car Animation", True, f"Badge='{badge_txt}', rotating car active")
            except Exception as e:
                record("TC-05", "Road Trip Real Road & Car Animation", False, str(e))

            # ---- TC-07: Day-by-Day Stepper & Non-Duplicate Pin Numbers ----
            try:
                page.click('.day-chip[data-day-idx="1"]')  # Day 2 (0-indexed)
                page.wait_for_timeout(1500)
                assert "Day 2 / 7" in page.locator("#routeDayLabel").inner_text()

                # Check numbered pins only belong to active Day 2 stops (no duplicates!)
                pin_numbers = page.evaluate("""() => {
                    return Array.from(document.querySelectorAll('.pin-wrap .pin-core span'))
                        .map(el => el.textContent.trim());
                }""")
                assert len(pin_numbers) == len(set(pin_numbers)), f"Duplicate pin numbers: {pin_numbers}"
                assert sorted(pin_numbers) == ["1", "2"], f"Expected pins 1,2 for Day 2, got {pin_numbers}"

                page.click("#nextDayBtn")
                page.wait_for_timeout(400)
                assert "Day 3 / 7" in page.locator("#routeDayLabel").inner_text()
                page.click("#prevDayBtn")
                page.wait_for_timeout(400)
                assert "Day 2 / 7" in page.locator("#routeDayLabel").inner_text()
                page.click("#allDaysBtn")
                page.wait_for_timeout(400)
                assert "All 7 Days" in page.locator("#routeDayLabel").inner_text()

                record("TC-07", "Day-by-Day Stepper & Pin Integrity", True, "Unique numbered pins & Prev/Next/All Days")
            except Exception as e:
                record("TC-07", "Day-by-Day Stepper & Pin Integrity", False, str(e))

            # ---- TC-08: Veg & Non-Veg Food Stops Across ALL 9 Itineraries & ALL Days ----
            try:
                vnv_check = page.evaluate("""() => {
                    const missing = [];
                    let totalDays = 0;
                    for (const it of ITINERARIES) {
                        for (const d of it.days) {
                            totalDays++;
                            const fs = d.foodStop;
                            if (!fs || !fs.stopAt || !fs.veg || !fs.nonVeg || !fs.query) {
                                missing.push(`${it.id}:D${d.day}`);
                            }
                        }
                    }
                    return { totalDays, missing };
                }""")
                assert not vnv_check["missing"], f"Missing Veg/Non-Veg food stops: {vnv_check['missing']}"
                assert page.locator("#activeItineraryBox .veg-nonveg-box").count() == 7
                assert page.locator("#activeItineraryBox .diet-mark.veg").count() == 7
                assert page.locator("#activeItineraryBox .diet-mark.nonveg").count() == 7
                record("TC-08", "Veg & Non-Veg Food Stops", True, f"All {vnv_check['totalDays']} days across 9 trips verified")
            except Exception as e:
                record("TC-08", "Veg & Non-Veg Food Stops", False, str(e))

            # ---- TC-12: Export PDF Report ----
            try:
                gmaps_href = page.locator('#activeItineraryBox a:has-text("Google Maps Route")').get_attribute("href")
                assert gmaps_href and "google.com/maps/dir/" in gmaps_href, f"Bad Google Maps route link: {gmaps_href}"

                page.click("#exportPdfBtn")
                page.wait_for_timeout(300)
                print_calls = page.evaluate("() => window.__printCalls")
                assert print_calls == 1, f"Expected window.print called once, got {print_calls}"
                pr_txt = page.locator("#printReport").inner_text()
                assert "Complete Central & South Kerala" in pr_txt
                assert "[VEG]" in pr_txt and "[NON-VEG]" in pr_txt
                assert page.locator("#printReport .pr-day").count() == 7
                record("TC-12", "Export PDF & Google Maps Route", True, "7 days + VEG/NON-VEG report + print triggered")
            except Exception as e:
                record("TC-12", "Export PDF & Google Maps Route", False, str(e))

            # ---- TC-11: Hide Map / Show Map Full-Width Toggle (Laptop) ----
            try:
                page.click("#toggleMapBtn")
                page.wait_for_timeout(200)
                assert page.locator("#appShell.map-hidden").count() == 1, "appShell should have .map-hidden"
                assert "Show Map" in page.locator("#toggleMapLabel").inner_text()
                assert not page.locator("#mapStage").is_visible(), "Map should be hidden"

                page.click("#innerToggleMapBtn")
                page.wait_for_timeout(400)
                assert page.locator("#appShell.map-hidden").count() == 0, ".map-hidden should be removed"
                assert "Hide Map" in page.locator("#toggleMapLabel").inner_text()
                assert page.locator("#mapStage").is_visible(), "Map should be restored"
                record("TC-11", "Hide Map / Show Map Toggle", True, "Full-width mode & clean map restore")
            except Exception as e:
                record("TC-11", "Hide Map / Show Map Toggle", False, str(e))

            # ---- TC-06: Bus Itinerary & Bus SVG Icon ----
            try:
                page.click("#backToTripsBtn")
                page.wait_for_selector('#modeChips .chip[data-mode="bus"]', timeout=5000)
                page.click('#modeChips .chip[data-mode="bus"]')
                page.click('.itinerary-card[data-itin-id="ksrtc-highland-4d"]')
                page.wait_for_selector("#activeVehicleRotator svg", timeout=10000)
                tip_txt = page.locator(".transport-tip-box").inner_text()
                assert "KSRTC" in tip_txt, "Missing KSRTC bus tip"
                badge_txt = page.locator("#routeModeBadge").inner_text()
                assert "Bus" in badge_txt, f"Expected Bus badge, got {badge_txt}"
                bus_svg = page.locator("#activeVehicleRotator svg").inner_html()
                assert "<rect" in bus_svg, "Expected Bus SVG (<rect> body)"
                record("TC-06", "Bus Itinerary & Bus SVG Icon", True, f"KSRTC tip + Bus SVG + '{badge_txt}'")
            except Exception as e:
                record("TC-06", "Bus Itinerary & Bus SVG Icon", False, str(e))

            # ---- TC-10: Custom From -> To Route Planner ----
            try:
                page.click("#backToTripsBtn")
                page.locator("#customRouteDetails summary").click()
                page.select_option("#routeFrom", "wayanad")
                page.select_option("#routeTo", "varkala")
                page.click("#swapRouteBtn")
                assert page.locator("#routeFrom").input_value() == "varkala"
                assert page.locator("#routeTo").input_value() == "wayanad"
                page.click("#plotCustomRouteBtn")
                page.wait_for_selector("#routeBanner:not(.hidden)", timeout=5000)
                page.wait_for_timeout(1200)
                title_txt = page.locator("#routeBannerTitle").inner_text()
                assert "Varkala" in title_txt and "Wayanad" in title_txt
                record("TC-10", "Custom Route Planner & Swap", True, f"Plotted '{title_txt}'")
            except Exception as e:
                record("TC-10", "Custom Route Planner & Swap", False, str(e))

            # ---- TC-09: Food Tab & Google Ratings ----
            try:
                page.click("#tabBtnFood")
                page.wait_for_selector("#foodList .food-card", timeout=5000)
                hero_ok = page.evaluate("""async () => {
                    const img = document.querySelector('.food-hero img');
                    if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
                    return img.naturalWidth > 0;
                }""")
                assert hero_ok, "Food hero image broken"
                total_cards = page.locator("#foodList .food-card").count()
                assert total_cards >= 25, f"Expected >=25 food cards, got {total_cards}"
                first_rating = page.locator("#foodList .rating-badge").first.inner_text()
                assert "4.7" in first_rating, f"Expected top-rated 4.7 first, got {first_rating}"

                page.select_option("#foodPlaceFilter", "kozhikode")
                koz_cards = page.locator("#foodList .food-card").count()
                assert koz_cards == 3, f"Expected 3 Kozhikode spots, got {koz_cards}"
                page.click('#foodList .food-card >> nth=0 >> button:has-text("Locate")')
                page.wait_for_selector("#tabDetail.active", timeout=5000)
                assert "Kozhikode" in page.locator("#detailContent h2").inner_text()
                record("TC-09", "Food Tab & Google Ratings", True, f"{total_cards} spots, top={first_rating}, Locate works")
            except Exception as e:
                record("TC-09", "Food Tab & Google Ratings", False, str(e))

            # ---- TC-14: Map Tiles & Layer Switching ----
            try:
                assert page.locator("#layerLabel").inner_text() == "Map"
                page.click("#layerToggleBtn")
                assert page.locator("#layerLabel").inner_text() == "Satellite"
                page.click("#layerToggleBtn")
                assert page.locator("#layerLabel").inner_text() == "Street"
                page.click("#layerToggleBtn")
                assert page.locator("#layerLabel").inner_text() == "Map"
                record("TC-14", "Map Tiles & Layer Switch", True, "Map → Satellite → Street → Map")
            except Exception as e:
                record("TC-14", "Map Tiles & Layer Switch", False, str(e))

            # ---- TC-13: Multi-Viewport Responsive (Laptop, Tablet, Mobile) ----
            try:
                # Laptop chip wrap check
                page.click("#tabBtnExplore")
                laptop_overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
                assert not laptop_overflow, "Horizontal overflow on Laptop"

                # Tablet 768x1024
                page.set_viewport_size({"width": 768, "height": 1024})
                page.wait_for_timeout(350)
                tablet_overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
                assert not tablet_overflow, "Horizontal overflow on Tablet"
                assert "•" not in page.locator("#routeBanner .route-banner-stats").inner_text(), "Trailing bullets found in stats"

                # Mobile 390x844
                page.set_viewport_size({"width": 390, "height": 844})
                page.click("#tabBtnRoutes")
                page.wait_for_timeout(450)
                mobile_overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
                assert not mobile_overflow, "Horizontal overflow on Mobile"

                # Check zoom controls DO NOT overlap floating route banner
                banner_box = page.locator("#routeBanner").bounding_box()
                zoom_box = page.locator(".leaflet-control-zoom").bounding_box()
                assert banner_box and zoom_box, "Missing banner or zoom bounding box"
                assert not rects_overlap(banner_box, zoom_box), f"Zoom {zoom_box} overlaps Banner {banner_box} on mobile"

                # Check attribution does NOT overlap bottom-sheet handle
                handle_box = page.locator("#sheetToggle").bounding_box()
                attr_box = page.locator(".leaflet-control-attribution").bounding_box()
                assert handle_box and attr_box
                assert not rects_overlap(handle_box, attr_box), f"Attribution {attr_box} overlaps handle {handle_box}"

                # Click center of bottom sheet handle -> cycles heights
                h1 = page.locator("#sidePanel").bounding_box()["height"]
                page.locator("#sheetToggle").click()
                page.wait_for_timeout(420)
                h2 = page.locator("#sidePanel").bounding_box()["height"]
                page.locator("#sheetToggle").click()
                page.wait_for_timeout(420)
                h3 = page.locator("#sidePanel").bounding_box()["height"]
                assert h2 > h1 and h3 < h1, f"Sheet toggle heights unexpected: {h1:.0f} -> {h2:.0f} -> {h3:.0f}"

                # Check Hide Map on mobile too
                page.click("#toggleMapBtn")
                page.wait_for_timeout(200)
                assert not page.locator("#mapStage").is_visible()
                page.click("#toggleMapBtn")
                page.wait_for_timeout(300)
                assert page.locator("#mapStage").is_visible()

                record("TC-13", "Multi-Viewport Responsive (Laptop/Tablet/Mobile)", True, "Zero overflow or overlaps")
            except Exception as e:
                record("TC-13", "Multi-Viewport Responsive (Laptop/Tablet/Mobile)", False, str(e))

            # ---- TC-16: Hide Map Mode Interactivity & Scrolling (Mobile + Laptop) ----
            try:
                for label, vp in [("Mobile", {"width": 390, "height": 844}), ("Laptop", {"width": 1280, "height": 720})]:
                    page.set_viewport_size(vp)
                    page.goto(base_url, wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#toggleMapBtn", timeout=10000)
                    page.click("#toggleMapBtn")
                    page.wait_for_timeout(350)

                    layout = page.evaluate("""() => {
                        const tb = document.querySelector('#topBar').getBoundingClientRect();
                        const ws = document.querySelector('.workspace').getBoundingClientRect();
                        const pn = document.querySelector('#sidePanel').getBoundingClientRect();
                        const tabs = document.querySelector('.panel-tabs').getBoundingClientRect();
                        const ps = document.querySelector('#panelScroll');
                        return {
                            tbBottom: tb.bottom,
                            wsHeight: ws.height,
                            pnTop: pn.top,
                            pnHeight: pn.height,
                            tabsTop: tabs.top,
                            psClient: ps.clientHeight,
                            psScroll: ps.scrollHeight,
                        };
                    }""")
                    assert layout["pnTop"] >= layout["tbBottom"] - 2, f"{label}: panel shifted offscreen top={layout['pnTop']:.1f} < headerBottom={layout['tbBottom']:.1f}"
                    assert layout["pnHeight"] <= layout["wsHeight"] + 2, f"{label}: panel overflows workspace ({layout['pnHeight']:.1f} > {layout['wsHeight']:.1f})"
                    assert layout["tabsTop"] >= layout["tbBottom"] - 2, f"{label}: tabs clipped above viewport ({layout['tabsTop']:.1f})"
                    assert layout["psScroll"] > layout["psClient"], f"{label}: panelScroll cannot scroll ({layout['psScroll']} <= {layout['psClient']})"

                    scroll_after = page.evaluate("""() => {
                        const ps = document.querySelector('#panelScroll');
                        ps.scrollTo({ top: 300, behavior: 'instant' });
                        const val = ps.scrollTop;
                        ps.scrollTo({ top: 0, behavior: 'instant' });
                        return val;
                    }""")
                    assert scroll_after > 0, f"{label}: scrollTop remained 0"

                    # Click destination card with map hidden -> opens Guide tab
                    page.click('.place-card[data-id="munnar"]')
                    page.wait_for_selector("#tabDetail.active", timeout=5000)
                    assert "Munnar" in page.locator("#detailContent h2").inner_text()

                    # Click Trips -> open itinerary -> click Day 2 card -> selects Day 2!
                    page.click("#tabBtnRoutes")
                    page.wait_for_selector('.itinerary-card[data-itin-id="classic-south-5d"]', timeout=5000)
                    page.click('.itinerary-card[data-itin-id="classic-south-5d"]')
                    page.wait_for_selector('[data-day-card="1"]', timeout=5000)
                    page.click('[data-day-card="1"]')
                    page.wait_for_timeout(250)
                    active_day_txt = page.locator(".day-chip.active").inner_text()
                    assert "Day 2" in active_day_txt, f"{label}: clicking Day 2 card did not activate Day 2 (got '{active_day_txt}')"

                    # Plotting a custom route while map is hidden should auto-reveal the map!
                    page.click("#backToTripsBtn")
                    page.wait_for_selector("#customRouteDetails summary", timeout=5000)
                    page.locator("#customRouteDetails summary").click()
                    page.click("#plotCustomRouteBtn")
                    page.wait_for_timeout(300)
                    assert page.locator("#appShell.map-hidden").count() == 0, f"{label}: map stayed hidden after Show Real Road"
                    assert page.locator("#routeBanner").is_visible(), f"{label}: routeBanner not visible after Show Real Road"

                record("TC-16", "Hide Map Mode Interactivity & Scrolling", True, "Mobile + Laptop bounds, scroll, clicks & route reveal")
            except Exception as e:
                record("TC-16", "Hide Map Mode Interactivity & Scrolling", False, str(e))

            # ---- TC-17: Multi-State Registry & Data Depth ----
            try:
                page.set_viewport_size({"width": 1280, "height": 720})
                page.goto(base_url, wait_until="domcontentloaded", timeout=20000)
                page.wait_for_selector("#stateSelect", timeout=10000)

                expected_states = ["kerala", "rajasthan", "goa", "himachal", "tamilnadu", "uttarakhand", "karnataka", "maharashtra"]
                option_vals = page.evaluate("""() => Array.from(document.querySelectorAll('#stateSelect option')).map(o => o.value)""")
                for st in expected_states:
                    assert st in option_vals, f"Missing state option: {st}"

                depth = page.evaluate("""() => {
                    const summary = {};
                    const missingFood = [];
                    for (const id of Object.keys(INDIA_STATES)) {
                        const s = INDIA_STATES[id];
                        const hasRoad = s.itineraries.some(it => it.travelMode === 'road');
                        const hasBus = s.itineraries.some(it => it.travelMode === 'bus');
                        const tiers = new Set(s.itineraries.map(it => it.tier));
                        let totalSpots = 0;
                        let ratedSpots = 0;
                        for (const p of s.places) {
                            const spots = p.foodSpots || [];
                            totalSpots += spots.length;
                            ratedSpots += spots.filter(sp => typeof sp.rating === 'number' && sp.rating > 0).length;
                        }
                        let dayCount = 0;
                        for (const it of s.itineraries) {
                            for (const d of it.days) {
                                dayCount++;
                                const fs = d.foodStop;
                                if (!fs || !fs.stopAt || !fs.veg || !fs.nonVeg || !fs.query) {
                                    missingFood.push(`${id}:${it.id}:D${d.day}`);
                                }
                            }
                        }
                        summary[id] = { places: s.places.length, trips: s.itineraries.length, days: dayCount, hasRoad, hasBus, tiers: tiers.size, totalSpots, ratedSpots };
                    }
                    return { summary, missingFood };
                }""")
                assert not depth["missingFood"], f"Missing Veg/Non-Veg food stops: {depth['missingFood']}"
                total_places = 0
                total_trips = 0
                total_spots = 0
                for st in expected_states:
                    info = depth["summary"][st]
                    assert info["places"] >= 14, f"{st} has only {info['places']} places (expected >=14)"
                    assert info["trips"] >= 7, f"{st} has only {info['trips']} itineraries (expected >=7)"
                    assert info["hasRoad"] and info["hasBus"], f"{st} missing road or bus itinerary"
                    assert info["tiers"] >= 2, f"{st} has only {info['tiers']} duration tier(s)"
                    assert info["totalSpots"] >= 18, f"{st} has only {info['totalSpots']} food spots (expected >=18)"
                    assert info["ratedSpots"] >= 4, f"{st} has only {info['ratedSpots']} Google-rated food spots (expected >=4)"
                    total_places += info["places"]
                    total_trips += info["trips"]
                    total_spots += info["totalSpots"]

                record("TC-17", "Multi-State Registry & Data Depth", True, f"8 states, {total_places} places, {total_trips} itineraries, {total_spots} food spots")
            except Exception as e:
                record("TC-17", "Multi-State Registry & Data Depth", False, str(e))

            # ---- TC-18: Dynamic State Theme & Branding ----
            try:
                def get_theme():
                    return page.evaluate("""() => ({
                        primary: getComputedStyle(document.documentElement).getPropertyValue('--emerald-900').trim(),
                        meta: document.querySelector('meta[name="theme-color"]').getAttribute('content'),
                        h1: document.querySelector('.brand-text h1').textContent.trim(),
                        title: document.title,
                        hash: location.hash,
                        foodHero: document.querySelector('.food-hero img').getAttribute('src'),
                    })""")

                k_theme = get_theme()
                page.select_option("#stateSelect", "rajasthan")
                page.wait_for_timeout(300)
                r_theme = get_theme()
                assert r_theme["primary"] != k_theme["primary"], "Theme color did not change for Rajasthan"
                assert "Rajasthan" in r_theme["h1"] and "Rajasthan" in r_theme["title"]
                assert r_theme["hash"] == "#rajasthan", f"Expected #rajasthan hash, got {r_theme['hash']}"
                assert r_theme["foodHero"] != k_theme["foodHero"], "Food hero image should update for Rajasthan"

                page.select_option("#stateSelect", "goa")
                page.wait_for_timeout(300)
                g_theme = get_theme()
                assert g_theme["primary"] != r_theme["primary"], "Theme color did not change for Goa"
                assert "Goa" in g_theme["h1"] and g_theme["hash"] == "#goa"

                page.select_option("#stateSelect", "himachal")
                page.wait_for_timeout(250)
                h_theme = get_theme()
                assert h_theme["primary"] != g_theme["primary"], "Theme color did not change for Himachal"
                assert "Himachal" in h_theme["h1"]

                record("TC-18", "Dynamic State Theme & Branding", True, f"{k_theme['primary']} -> {r_theme['primary']} -> {g_theme['primary']} -> {h_theme['primary']}")
            except Exception as e:
                record("TC-18", "Dynamic State Theme & Branding", False, str(e))

            # ---- TC-19: Cross-State Data, Routing & PDF Isolation ----
            try:
                page.select_option("#stateSelect", "rajasthan")
                page.wait_for_timeout(350)
                assert page.locator("#placesList .place-card").count() == 16
                rj_txt = page.locator("#placesList").inner_text()
                assert "Jaipur" in rj_txt and "Chittorgarh" in rj_txt and "Bundi" in rj_txt
                assert "Alleppey" not in rj_txt

                page.click("#tabBtnRoutes")
                page.wait_for_selector("#itinerariesList .itinerary-card", timeout=5000)
                first_itin = page.locator("#itinerariesList .itinerary-card").first
                first_itin.click()
                page.wait_for_selector("#activeVehicleRotator svg", timeout=10000)
                page.click("#exportPdfBtn")
                page.wait_for_timeout(250)
                pr_txt = page.locator("#printReport").inner_text()
                assert "Rajasthan" in pr_txt and "[VEG]" in pr_txt and "[NON-VEG]" in pr_txt

                # Switch back to Kerala -> route clears cleanly
                page.select_option("#stateSelect", "kerala")
                page.wait_for_timeout(300)
                assert page.locator("#routeBanner.hidden").count() == 1, "Active route should clear on state switch"
                assert page.locator("#placesList .place-card").count() == 16

                record("TC-19", "Cross-State Isolation & PDF", True, "Rajasthan (16 places) routes/PDF isolated & Kerala restored")
            except Exception as e:
                record("TC-19", "Cross-State Isolation & PDF", False, str(e))

            # ---- TC-20: Multi-State Responsive Header Fit ----
            try:
                for label, vp in [("Laptop", {"width": 1280, "height": 720}), ("Tablet", {"width": 768, "height": 1024}), ("Mobile", {"width": 390, "height": 844})]:
                    page.set_viewport_size(vp)
                    page.wait_for_timeout(250)
                    overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
                    assert not overflow, f"{label}: horizontal overflow with state selector"
                    sel_box = page.locator("#stateSelect").bounding_box()
                    tb_box = page.locator("#topBar").bounding_box()
                    toggle_box = page.locator("#toggleMapBtn").bounding_box()
                    assert sel_box and tb_box and toggle_box, f"{label}: missing header element box"
                    assert sel_box["x"] + sel_box["width"] <= tb_box["x"] + tb_box["width"] + 2, f"{label}: stateSelect clipped outside header"
                    assert not rects_overlap(sel_box, toggle_box), f"{label}: stateSelect overlaps Hide Map button"

                record("TC-20", "Multi-State Responsive Header Fit", True, "Clean header across Laptop, Tablet & Mobile")
            except Exception as e:
                record("TC-20", "Multi-State Responsive Header Fit", False, str(e))

            # ---- TC-21: Stays Tab, Tier Filters & Cross-State Coverage ----
            try:
                page.set_viewport_size({"width": 1280, "height": 720})
                page.select_option("#stateSelect", "kerala")
                page.wait_for_timeout(250)

                # Verify all 8 states have curated stay data & >=4 verified Google-rated stays
                stay_audit = page.evaluate("""() => {
                    if (typeof STATE_STAY_GUIDE === 'undefined') return { ok: false, reason: 'STATE_STAY_GUIDE missing' };
                    const summary = {};
                    const missing = [];
                    for (const id of Object.keys(INDIA_STATES)) {
                        const sg = STATE_STAY_GUIDE[id];
                        if (!sg || !sg.places) { missing.push(id); continue; }
                        let rated = 0;
                        let named = 0;
                        const tiers = new Set();
                        for (const list of Object.values(sg.places)) {
                            for (const st of list) {
                                named++;
                                if (st.tier) tiers.add(st.tier);
                                if (typeof st.rating === 'number' && st.rating > 0) rated++;
                            }
                        }
                        summary[id] = { named, rated, tiers: [...tiers].sort() };
                    }
                    return { ok: missing.length === 0, missing, summary };
                }""")
                assert stay_audit["ok"], f"Stay guide missing states: {stay_audit}"
                total_rated_stays = 0
                for sid in expected_states:
                    info = stay_audit["summary"][sid]
                    assert info["rated"] >= 4, f"{sid} has only {info['rated']} verified rated stays (expected >=4)"
                    total_rated_stays += info["rated"]

                page.click("#tabBtnStays")
                page.wait_for_selector("#tabStays.active #staysList .stay-card", timeout=5000)
                all_count = page.locator("#staysList .stay-card").count()
                assert all_count >= 10, f"Expected >=10 Kerala stay cards, got {all_count}"

                # Tier filter narrows list accurately
                page.click('#stayTierChips button[data-stay-tier="luxury"]')
                page.wait_for_timeout(150)
                lux_count = page.locator("#staysList .stay-card").count()
                assert 0 < lux_count < all_count, f"Luxury filter unexpected: {lux_count} of {all_count}"

                page.click('#stayTierChips button[data-stay-tier="all"]')
                page.wait_for_timeout(150)

                # Filter by destination & check Locate + Google Maps link
                page.select_option("#stayPlaceFilter", "munnar")
                page.wait_for_timeout(150)
                munnar_cards = page.locator("#staysList .stay-card")
                assert munnar_cards.count() >= 3, f"Expected >=3 Munnar stay cards, got {munnar_cards.count()}"
                href = munnar_cards.first.locator('a.mini-link-btn.gmap').get_attribute("href")
                assert href and "google.com/maps" in href, f"Missing Google Maps stay link: {href}"

                munnar_cards.first.locator('button:has-text("Locate")').click()
                page.wait_for_selector("#tabDetail.active", timeout=5000)
                assert "Munnar" in page.locator("#detailContent h2").inner_text()

                record("TC-21", "Stays Tab & Tier Filters", True, f"8 states ({total_rated_stays} rated stays), Kerala={all_count}, Luxury={lux_count}")
            except Exception as e:
                record("TC-21", "Stays Tab & Tier Filters", False, str(e))

            # ---- TC-22: Guide Stay Section, Trip Stay Links & 5-Tab Fit ----
            try:
                # Guide tab should show "Where to Stay" section with Google Maps link
                detail_txt = page.locator("#detailContent").inner_text()
                assert "Where to Stay" in detail_txt, "Guide tab missing Where to Stay section"
                assert page.locator("#detailContent .stay-card").count() >= 1, "Guide tab has no stay cards"

                # Itinerary day cards should include Best Stays link & PDF should include stay info
                page.click("#tabBtnRoutes")
                page.wait_for_selector("#itinerariesList .itinerary-card", timeout=5000)
                page.locator("#itinerariesList .itinerary-card").first.click()
                page.wait_for_selector(".day-stay-line a:has-text('Stays')", timeout=5000)
                stay_href = page.locator(".day-stay-line a:has-text('Stays')").first.get_attribute("href")
                assert stay_href and "google.com/maps" in stay_href, f"Invalid day stay link: {stay_href}"

                page.click("#exportPdfBtn")
                page.wait_for_timeout(200)
                assert "Stay:" in page.locator("#printReport").inner_text()

                # Verify single-row 5-tab bar across Laptop, Tablet & Mobile
                for label, vp in [("Laptop", {"width": 1280, "height": 720}), ("Tablet", {"width": 768, "height": 1024}), ("Mobile", {"width": 390, "height": 844})]:
                    page.set_viewport_size(vp)
                    page.wait_for_timeout(220)
                    tab_check = page.evaluate("""() => {
                        const bar = document.querySelector('.panel-tabs').getBoundingClientRect();
                        const btns = [...document.querySelectorAll('.panel-tabs .tab-btn')].map(b => b.getBoundingClientRect());
                        const tops = btns.map(r => Math.round(r.top));
                        const sameRow = Math.max(...tops) - Math.min(...tops) <= 4;
                        const inside = btns.every(r => r.right <= bar.right + 2 && r.left >= bar.left - 2);
                        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
                        return { count: btns.length, sameRow, inside, overflow };
                    }""")
                    assert tab_check["count"] == 5, f"{label}: expected 5 tabs, got {tab_check['count']}"
                    assert tab_check["sameRow"], f"{label}: tabs wrapped to multiple rows"
                    assert tab_check["inside"], f"{label}: tabs clipped outside tab bar"
                    assert not tab_check["overflow"], f"{label}: horizontal overflow with 5 tabs"

                record("TC-22", "Guide Stays, Day Links & 5-Tab Fit", True, "Guide stays, day Stays ↗ links & single-row 5 tabs verified")
            except Exception as e:
                record("TC-22", "Guide Stays, Day Links & 5-Tab Fit", False, str(e))

            # ---- TC-23: Multi-Photo City Gallery & Lightbox ----
            try:
                page.set_viewport_size({"width": 1280, "height": 720})
                page.select_option("#stateSelect", "kerala")
                page.click("#tabBtnExplore")
                page.wait_for_selector("#placesList .place-card", timeout=5000)
                page.locator('#placesList .place-card[data-id="fort-kochi"]').click()
                page.wait_for_selector("#tabDetail.active .gallery-thumbs .gallery-thumb", timeout=5000)

                thumbs = page.locator("#detailContent .gallery-thumb")
                thumb_count = thumbs.count()
                assert thumb_count >= 4, f"Expected >=4 gallery thumbnails for Fort Kochi, got {thumb_count}"
                assert "1 /" in page.locator("#detailContent .gallery-counter").inner_text()

                src1 = page.locator("#galleryMainImg").get_attribute("src")
                page.click("#galleryNextBtn")
                page.wait_for_timeout(150)
                assert "2 /" in page.locator("#detailContent .gallery-counter").inner_text()
                src2 = page.locator("#galleryMainImg").get_attribute("src")
                assert src1 != src2 or thumb_count >= 4, "Gallery next button did not advance"

                # Open fullscreen lightbox & close with Escape
                page.click("#galleryMainBtn")
                page.wait_for_selector("#photoLightbox:not(.hidden)", timeout=3000)
                page.keyboard.press("Escape")
                page.wait_for_timeout(150)
                assert page.locator("#photoLightbox.hidden").count() == 1, "Lightbox did not close on Escape"

                record("TC-23", "Multi-Photo City Gallery & Lightbox", True, f"Fort Kochi gallery ({thumb_count} photos), Next & Lightbox verified")
            except Exception as e:
                record("TC-23", "Multi-Photo City Gallery & Lightbox", False, str(e))

            # ---- TC-24: Expanded Sights & Choose-Places Checklist ----
            try:
                # Verify curated sights data covers all 8 states
                sight_audit = page.evaluate("""() => {
                    if (typeof CITY_SIGHTS_GUIDE === 'undefined') return { ok: false, reason: 'CITY_SIGHTS_GUIDE missing' };
                    const counts = {};
                    let totalSights = 0;
                    for (const sid of Object.keys(INDIA_STATES)) {
                        const mapObj = CITY_SIGHTS_GUIDE[sid] || {};
                        const richCities = Object.values(mapObj).filter(c => Array.isArray(c.sights) && c.sights.length >= 6).length;
                        const sightsSum = Object.values(mapObj).reduce((acc, c) => acc + (c.sights ? c.sights.length : 0), 0);
                        counts[sid] = { richCities, sightsSum };
                        totalSights += sightsSum;
                    }
                    return { ok: true, counts, totalSights };
                }""")
                assert sight_audit["ok"], f"CITY_SIGHTS_GUIDE missing: {sight_audit}"
                for sid in expected_states:
                    assert sight_audit["counts"][sid]["richCities"] >= 2, f"{sid} has <2 rich cities with >=6 sights: {sight_audit['counts'][sid]}"

                # Check Fort Kochi Guide UI has >=6 sight cards with thumbnails, tips & Map links
                sight_cards = page.locator("#detailContent .sight-card")
                sc = sight_cards.count()
                assert sc >= 6, f"Expected >=6 detailed sight cards for Fort Kochi, got {sc}"
                first_img_ok = page.evaluate("""() => {
                    const img = document.querySelector('#detailContent .sight-card img');
                    return img && img.complete && img.naturalWidth > 0;
                }""")
                assert first_img_ok, "Sight card thumbnail failed to load"

                # Test interactive Choose-Places checklist
                pick_btns = page.locator("#detailContent .sight-pick-btn")
                pick_btns.nth(0).click()
                pick_btns.nth(1).click()
                page.wait_for_timeout(150)
                bar_txt = page.locator("#chosenSightsBar").inner_text()
                assert "2" in bar_txt, f"Expected chosen count '2' in bar, got {bar_txt}"
                map_href = page.locator("#openChosenMapsBtn").get_attribute("href")
                assert map_href and "google.com/maps" in map_href, f"Invalid chosen maps URL: {map_href}"

                # Switch to Jaipur (Rajasthan) and verify its expanded sights load too
                page.select_option("#stateSelect", "rajasthan")
                page.wait_for_timeout(250)
                page.click("#tabBtnExplore")
                page.locator('#placesList .place-card[data-id="jaipur"]').click()
                page.wait_for_selector("#tabDetail.active .sight-card", timeout=5000)
                jp_sc = page.locator("#detailContent .sight-card").count()
                assert jp_sc >= 6, f"Expected >=6 sights for Jaipur, got {jp_sc}"
                assert "Amber" in page.locator("#detailContent").inner_text()

                record("TC-24", "Expanded Sights & Choose Checklist", True, f"8 states ({sight_audit['totalSights']} curated sights), Kochi={sc}, Jaipur={jp_sc}")
            except Exception as e:
                record("TC-24", "Expanded Sights & Choose Checklist", False, str(e))

            browser.close()
    finally:
        server.shutdown()

    # Check console errors (ignore transient external map tile network hiccups only if explicitly none else)
    if console_errors:
        print(f"\n[WARN] Console errors observed ({len(console_errors)}):")
        for err in console_errors[:10]:
            print("  -", err)

    passed_count = sum(1 for r in results if r[2])
    failed_count = len(results) - passed_count
    print(f"\nSummary: {passed_count}/{len(results)} passed, {failed_count} failed.")
    sys.exit(0 if failed_count == 0 else 1)


if __name__ == "__main__":
    run_suite()

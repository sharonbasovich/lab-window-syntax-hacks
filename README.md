# Lab Window

When a shared lab bench closes, who can still finish their session? Lab Window compares three schedules for the same five sample requests. The app runs entirely in your browser, with no sign-in or installation for visitors to a hosted copy.

Try the [current verified Lab Window demo](https://sharonbasovich.github.io/lab-window-syntax-hacks/) without signing in. The previously verified two-scenario release was pinned on the `pages-verified` branch at commit `0df0f37ceb0fcc483f00cc6b61fb16e3b755056d`; all five runtime files were independently verified byte-for-byte at that revision. Source on `main` may advance independently. This is synthetic and makes no real bookings.

The [prior working v1 demo](https://lab-window-syntax-hacks.sirtow.chatgpt.site/) remains available. It was checked for the normal-day, closure, and restore behavior below; that check did not establish byte-for-byte parity with the repository.

## Run locally

From this directory, start a static server with Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in a browser with JavaScript enabled. Use HTTP rather than opening `index.html` directly so the browser can load the JavaScript modules. No package installation, API key, or backend is needed. For static hosting, keep `index.html`, `styles.css`, the runtime `.mjs` files (`app`, `engine`, `fixtures`, `search`, `stage`, `map`, `scene`, `instruments`) and the `vendor` folder together.

Run the built-in Node.js tests:

```sh
node --test
```

## The first screen

The three stations are drawn as 3D benches. One step along a bench is 15 minutes, and each tray is one request, as long as its booking. The day plays once by itself: five requests land, the fixed bench closes, and the planner's new placements happen in front of you. After that:

- **Tap a bench** (or focus its switch and press Enter) to close it for the whole sample day, and tap it again to open it. Any mix of benches can be closed at once.
- **Drag a bench's round handle** to choose when it closes. The bars at the top show how many requests fit for every quarter hour that bench could close, so the earliest time that still fits everyone is visible before you move anything. The bars can be dragged too, and work with the arrow keys.
- **Tap a booking** to see every slot it could take right now, which of those are taken, and why it ended up where it is. The round accessibility mark is on the requests that need an accessible bench.
- **Open "All 2,197 closings"** for a map of every closing time on all three benches: 13 plates of 13 by 13 squares, coloured by how many requests fit. Pointing at a square shows it on the benches, and picking it keeps it. It works by mouse, by touch, and with the arrow keys and Page Up and Page Down.

The count follows what has landed on a bench, so it climbs as the day fills in.

All of it runs the same planner, with the closed benches passed in as closures. A later closing time is a timing option to compare, not advice to delay required maintenance. **Full plan** scrolls to the written schedule; the reasons for every request and the rules the planner follows unfold there.

If WebGL does not start, the same plan is shown as flat lanes. With reduced motion on, the finished plan is shown without movement.

Choosing **Delay closure 45 min** in the full plan shows that comparison on the benches too: the fixed bench stays up, and the part of its morning that is closed is walled off in red.

`closures.test.mjs` checks the planner against a separate search (`search.mjs`) for all 2,197 combinations of closing times on the three benches. **Check all 2,197** on the map runs that same search in the browser, a few combinations per screen refresh, and ticks each square that agrees. A square that didn't agree would turn white with a cross, and the first one would be named.

## Try the three scenes

1. **Normal day:** All **5 of 5** requests fit, including **both** requests flagged as needing an accessible station. The continuity check and firmware verification use the fixed electronics bench. Sensor calibration and power-board inspection use the adjustable bench.
2. **One bench closes:** The fixed bench is closed for the whole sample day. **4 of 5** requests still fit, including **both** requests needing an accessible station. Firmware verification moves to the adjustable bench at **9:45–10:30**, and the power-board inspection on that bench shifts from **10:00–10:30** to **10:30–11:00**. The continuity check is left unassigned: its one remaining valid slot overlaps the sensor calibration at **9:00–9:45**. Leaving a request unassigned is not the same thing as finding zero eligible slots.

3. **Delay closure 45 min:** If maintenance can safely wait until 9:45 AM, the fixed bench stays open until then and closes for the rest of the sample day. In this fictional comparison, **5 of 5** requests fit, including **both** needing an accessible station. This is not advice to delay required maintenance.

Switch back to **Normal day** to restore the original view. The three scenes are independent plans for the same fictional inputs. Changing scenes proposes a different allocation on screen; it does not move an existing reservation or notify anyone.

## How the planner decides

`engine.mjs` generates candidate starts on a 15-minute grid anchored to the start of the sample day. It rejects candidates outside the request's time window, on an incompatible station, or overlapping a closure. An accessible station is a hard requirement for any request that specifies one. A booking can start exactly when another booking or closure ends.

The solver considers compatible combinations of candidates. It maximizes the total placed requests first; among those plans, it maximizes placements for requests that need an accessible station. It then minimizes the sum of start times and breaks remaining ties deterministically by request ID, station ID, and start time. A candidate slot can be valid by itself without fitting alongside the chosen placements. The exact search is bounded for the demo and stops with an error rather than returning a partial plan as optimal.

## Scope and AI disclosure

This is a fictional demonstration. The stations, requests, accessibility flags, and closure are illustrative; they are not campus data, real availability, booking confirmations, or determinations of a person's eligibility or access needs. The app does not make bookings, check certifications, or represent an institutional policy.

OpenAI ChatGPT assisted with the concept, code and UI, synthetic fixtures, testing, and documentation. Terry Wang contributed the redesigned first screen, interactive closing-time comparison and booking explanations, with code written using Claude. The demo uses no external datasets and does not call an AI model at runtime.

## Third-party files

Everything is served from this repository. `vendor/three.min.mjs` is a minified subset of [three.js](https://threejs.org/) 0.188.0 (MIT, `vendor/three.LICENSE.txt`), bundled once with esbuild from the npm package. The typeface is Barlow Semi Condensed (SIL Open Font License, `vendor/barlow.LICENSE.txt`). The instruments are built from simple shapes in `instruments.mjs`.

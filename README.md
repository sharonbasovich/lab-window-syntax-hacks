# Lab Window

When a shared lab bench closes, who can still finish their session? Lab Window compares three schedules for the same five sample requests. The app runs entirely in your browser, with no sign-in or installation for visitors to a hosted copy.

Try the [current verified Lab Window demo](https://sharonbasovich.github.io/lab-window-syntax-hacks/) without signing in. The previously verified two-scenario release was pinned on the `pages-verified` branch at commit `0df0f37ceb0fcc483f00cc6b61fb16e3b755056d`; all five runtime files were independently verified byte-for-byte at that revision. Source on `main` may advance independently. This is synthetic and makes no real bookings.

The [prior working v1 demo](https://lab-window-syntax-hacks.sirtow.chatgpt.site/) remains available. It was checked for the normal-day, closure, and restore behavior below; that check did not establish byte-for-byte parity with the repository.

## Run locally

From this directory, start a static server with Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in a browser with JavaScript enabled. Use HTTP rather than opening `index.html` directly so the browser can load the JavaScript modules. No package installation, API key, or backend is needed. For static hosting, keep `index.html`, `styles.css`, and the three runtime `.mjs` files in the same directory.

Run the built-in Node.js tests:

```sh
node --test engine.test.mjs fixtures.test.mjs
```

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

OpenAI ChatGPT assisted with the concept, code and UI, synthetic fixtures, testing, and documentation. The demo uses no external datasets or assets and does not call an AI model at runtime.

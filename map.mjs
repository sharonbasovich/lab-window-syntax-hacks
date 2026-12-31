// Every closing time for all three benches at once: 13 x 13 x 13 squares on 13 plates, one plate per optics closing time.
// Colour is how many requests the planner fits. The check runs the separate search in search.mjs against that same planner.
import {compare, starts} from './search.mjs';

const N = starts.length, ALL = N ** 3, CELL = 36, AXES = ['bench-a', 'bench-b', 'optics'];
export const RAMP = ['#421a1c', '#6d2422', '#983427', '#c05a30', '#dd9350', '#ffdca6'];
const timesOf = ([a, b, c]) => ({'bench-a': starts[a], 'bench-b': starts[b], optics: starts[c]});
const indexOf = ([a, b, c]) => (c * N + b) * N + a, cellOf = i => [i % N, Math.floor(i / N) % N, Math.floor(i / N / N)];

export function createMap({rack, depth, button, said, readouts, key, clock, solve, show, picked: closedNow}) {
  const end = starts.at(-1), fits = new Int8Array(ALL).fill(-1), marks = new Uint8Array(ALL); // marks: 1 matches, 2 doesn't
  const bare = cell => Object.fromEntries(Object.entries(timesOf(cell)).filter(([, start]) => start < end));
  const from = closed => AXES.map(id => starts.indexOf(closed[id] ?? end));
  let picked = from(closedNow()), seen = picked, pointing = false, filled = 0, run = null, facing = picked[2];

  const plates = starts.map(() => {
    const plate = document.createElement('div'), canvas = document.createElement('canvas');
    plate.className = 'plate';
    canvas.width = canvas.height = N * CELL;
    plate.append(canvas);
    rack.append(plate);
    return {plate, g: canvas.getContext('2d')};
  });
  const here = document.createElement('div');
  here.className = 'here';
  RAMP.forEach((color, i) => { const chip = document.createElement('span'); chip.style.setProperty('--chip', color); chip.textContent = i; key.append(chip); });

  // A square is small until it has been checked, then fills its place and gets a tick. A mismatch turns white with a cross.
  // On a plate seen edge-on the squares run together sideways, because gaps and ticks that thin would only shimmer.
  function paint(i) {
    const [a, b, c] = cellOf(i), g = plates[c].g, x = a * CELL, y = (N - 1 - b) * CELL, mark = marks[i], gap = mark ? 1.5 : 8, side = CELL - 2 * gap, flat = c !== picked[2];
    g.clearRect(x, y, CELL, CELL);
    g.fillStyle = mark === 2 ? '#ffffff' : RAMP[fits[i]];
    if (flat) { g.fillRect(x, y + gap, CELL, side); return; }
    g.beginPath(); g.roundRect(x + gap, y + gap, side, side, 5); g.fill();
    if (!mark) return;
    g.strokeStyle = mark === 2 ? '#c40d0d' : fits[i] > 3 ? '#1d1306' : '#ffffffd0';
    g.lineWidth = mark === 2 ? 6 : 3; g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (mark === 2) { g.moveTo(x + 9, y + 9); g.lineTo(x + 27, y + 27); g.moveTo(x + 27, y + 9); g.lineTo(x + 9, y + 27); }
    else { g.moveTo(x + 11.5, y + 18.5); g.lineTo(x + 16, y + 23); g.lineTo(x + 24.5, y + 13.5); }
    g.stroke();
  }
  // Work is cut into short pieces, one per screen refresh, so the page keeps answering. `pace` is how many to do in a
  // sixtieth of a second: enough to finish in a moment, slow enough to watch. A slow device does fewer.
  function pieces(each, pace, done) {
    let i = 0, last = null;
    requestAnimationFrame(function piece(ms) {
      const until = performance.now() + 8, most = Math.ceil(pace * Math.min(12, Math.max(1, last === null ? 1 : (ms - last) / 16.7)));
      last = ms;
      for (let n = 0; n < most && i < ALL && (n === 0 || performance.now() < until); n++) each(i++);
      done(i);
      if (i < ALL) requestAnimationFrame(piece);
    });
  }
  function fill() {
    if (filled) return;
    filled = 1;
    pieces(i => { fits[i] = solve(bare(cellOf(i))).metrics.scheduled; paint(i); }, 169, () => {});
  }

  const number = n => n.toLocaleString('en-US');
  const say = cell => AXES.map((id, k) => `${readouts[id].name} ${starts[cell[k]] === end ? 'open' : clock(starts[cell[k]])}`).join(', ');
  function check() {
    if (run) return;
    run = {match: 0, tried: 0, wrong: []};
    marks.fill(0);
    for (let i = 0; i < ALL; i++) if (fits[i] >= 0) paint(i);
    button.setAttribute('aria-disabled', 'true');
    said.setAttribute('aria-live', 'off');
    said.classList.remove('bad');
    pieces(i => {
      const cell = cellOf(i);
      let answer = {agrees: false, planned: [0], found: [0], tried: 0};
      try { const result = solve(bare(cell)); fits[i] = result.metrics.scheduled; answer = compare(result, timesOf(cell)); } catch { fits[i] = Math.max(fits[i], 0); }
      run.tried += answer.tried;
      if (answer.agrees) run.match++; else run.wrong.push({cell, ...answer});
      marks[i] = answer.agrees ? 1 : 2;
      paint(i);
    }, 16, done => {
      const {match, tried, wrong} = run;
      if (done < ALL) { said.textContent = `${number(match)} match${wrong.length ? `, ${number(wrong.length)} don't` : ''}. ${number(tried)} schedules tried.`; return; }
      said.setAttribute('aria-live', 'polite');
      said.classList.toggle('bad', wrong.length > 0);
      if (wrong.length) {
        const {cell, planned, found} = wrong[0];
        said.textContent = `${number(wrong.length)} of ${number(ALL)} don't match. First: ${say(cell)}. ${planned[0] === found[0] ? `Both fit ${found[0]}, but not the same way.` : `The planner fits ${planned[0]}, the search ${found[0]}.`}`;
        pick(cell);
      } else said.textContent = `All ${number(ALL)} match. The search tried ${number(tried)} schedules.`;
      button.textContent = 'Check again';
      button.removeAttribute('aria-disabled');
      run = null;
    });
  }

  // The plate for the chosen optics time faces you. The rest stand edge-on, in order, so all of them stay in sight.
  function layout() {
    const size = plates[0].plate.offsetWidth, front = picked[2], thin = (rack.clientWidth - size - 12) / (N - 1), turn = Math.acos(Math.min(1, thin * .86 / size)) * 180 / Math.PI;
    plates.forEach(({plate}, i) => {
      const x = i < front ? (i + .5) * thin : i > front ? 12 + size + (i - .5) * thin : 6 + i * thin + size / 2;
      plate.style.transform = `translateX(${(x - size / 2).toFixed(1)}px) perspective(1700px) rotateY(${i === front ? 0 : i < front ? turn : -turn}deg)`;
      plate.classList.toggle('front', i === front);
    });
    if (facing === front) return;
    for (const c of [facing, front]) for (let i = c * N * N; i < (c + 1) * N * N; i++) if (fits[i] >= 0) paint(i);
    facing = front;
  }
  function draw() {
    const [a, b, c] = seen;
    plates[c].plate.append(here);
    here.style.left = `${a / N * 100}%`; here.style.top = `${(N - 1 - b) / N * 100}%`;
    AXES.forEach((id, k) => { readouts[id].node.textContent = starts[seen[k]] === end ? 'stays open' : clock(starts[seen[k]]); });
    if (Number(depth.value) !== picked[2]) depth.value = picked[2];
    depth.setAttribute('aria-valuetext', starts[picked[2]] === end ? 'stays open' : `closes at ${clock(starts[picked[2]])}`);
    layout();
  }
  const same = (p, q) => p.every((value, k) => value === q[k]);
  // Pointing shows a square on the benches. Picking keeps it.
  function point(cell) { if (same(cell, seen)) return; pointing = true; show(bare(cell), false); pointing = false; }
  function pick(cell, announce = true) { picked = cell; seen = cell; show(bare(cell), announce); }
  function moved(closed) { seen = from(closed); if (!pointing) picked = seen; draw(); }

  const cellAt = event => {
    const c = plates.findIndex(({plate}) => plate === event.target);
    if (c < 0) return null;
    const {plate} = plates[c], at = (offset, size) => Math.min(N - 1, Math.max(0, Math.floor(offset / size * N)));
    return [at(event.offsetX, plate.offsetWidth), N - 1 - at(event.offsetY, plate.offsetHeight), c];
  };
  let held = null;
  rack.addEventListener('pointerdown', event => {
    const cell = cellAt(event);
    if (!cell || event.button) return;
    held = event.target.classList.contains('front') ? event.target : 'side';
    if (held !== 'side') held.setPointerCapture(event.pointerId);
    pick(cell, false);
  });
  rack.addEventListener('pointermove', event => {
    const cell = cellAt(event);
    if (!cell || held === 'side') return;
    if (held) { if (!same(cell, picked)) pick(cell, false); } else if (event.pointerType === 'mouse') point(cell);
  });
  const letGo = () => { if (held) { held = null; show(bare(picked)); } };
  rack.addEventListener('pointerup', letGo); rack.addEventListener('pointercancel', letGo);
  rack.addEventListener('pointerleave', () => { if (!held) point(picked); });
  rack.addEventListener('keydown', event => {
    const [k, by] = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowDown: [1, -1], ArrowUp: [1, 1], PageDown: [2, -1], PageUp: [2, 1], Home: [0, -N], End: [0, N]}[event.key] ?? [];
    if (k === undefined) return;
    event.preventDefault();
    const next = [...picked];
    next[k] = Math.min(N - 1, Math.max(0, next[k] + by));
    if (!same(next, picked)) pick(next);
  });
  depth.addEventListener('input', () => pick([picked[0], picked[1], Number(depth.value)], false));
  depth.addEventListener('change', () => show(bare(picked)));
  button.addEventListener('click', check);
  addEventListener('resize', () => { if (rack.clientWidth) layout(); });
  return {open() { fill(); moved(closedNow()); }, moved};
}

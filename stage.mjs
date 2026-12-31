// First screen: the lab day as three real benches. All placements come from the planner through app.mjs.
import {problem} from './fixtures.mjs';
import {solve, show, explain, outcomes, starts, currentClosures, closuresFor, onChange, NORMAL, SAMPLE, benchClosureWord} from './app.mjs';
import {createMap} from './map.mjs';

const $ = id => document.getElementById(id);
const stage = $('stage'), tags = $('tags'), count = $('count'), countNow = $('count-now');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const {start: OPENING, end: CLOSING} = problem.day;
const clock = minute => `${Math.floor(minute / 60) % 12 || 12}:${String(minute % 60).padStart(2, '0')}`;
const short = label => label.replace(' electronics', '');
const HUES = {sensor: '#2fe3c0', continuity: '#ffce2e', firmware: '#4f8dff', power: '#ff8736', lens: '#cfe0ff'};

function make(tag, className, parent = tags) {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

// Marks a request that needs an accessible bench.
function accessMark() {
  const mark = document.createElement('span');
  mark.className = 'access';
  mark.title = 'Needs an accessible bench';
  mark.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="2.9" r="2"/><path d="M8 6.4v5.4h5l2.6 5M8 8.7h4M5.9 9.3a4.6 4.6 0 1 0 6.3 5.6"/></svg><span class="sr-only">Needs an accessible bench. </span>';
  return mark;
}

// What the picture needs to know about one plan. `attempt` is the valid slot a left-out request loses, and who holds it.
function dayFor(state) {
  const result = solve(state), usual = solve(NORMAL), closures = new Map(closuresFor(state).map(closure => [closure.resourceId, closure.start]));
  const at = plan => new Map(plan.selected.map(slot => [slot.requestId, slot]));
  const now = at(result), before = at(usual);
  const requests = problem.requests.map(request => {
    const slot = now.get(request.id) ?? null;
    let attempt = null;
    if (!slot) for (const option of result.slots.filter(candidate => candidate.requestId === request.id)) {
      const holder = result.selected.find(other => other.resourceId === option.resourceId && other.start < option.end && option.start < other.end);
      if (holder) { attempt = {...option, holder: holder.requestId}; break; }
    }
    return {id: request.id, slot, before: before.get(request.id), attempt};
  });
  return {closures, requests, scheduled: result.metrics.scheduled, requested: result.metrics.requested};
}

const benchTags = new Map(), requestTags = new Map();
for (const resource of problem.resources) {
  const node = make('button', 'bench');
  node.type = 'button';
  node.textContent = short(resource.label);
  node.addEventListener('click', () => toggle(resource.id));
  benchTags.set(resource.id, node);
}
for (const request of problem.requests) {
  const node = make('button', 'tag');
  node.type = 'button';
  node.style.setProperty('--hue', HUES[request.id]);
  node.addEventListener('click', () => ask(request.id));
  if (request.requiresAccessible) node.append(accessMark());
  node.append(request.label, document.createElement('small'));
  requestTags.set(request.id, node);
}
const hourTags = [];
for (let minute = problem.day.start; minute <= problem.day.end; minute += 60) {
  const node = make('div', 'hour');
  node.textContent = clock(minute);
  hourTags.push({minute, node});
}
$('count-all').textContent = problem.requests.length;

function setCount(value) {
  const old = Number(countNow.textContent);
  if (old === value) return;
  countNow.textContent = value;
  count.classList.remove('drop', 'rise');
  void count.offsetWidth;
  count.classList.add(value < old ? 'drop' : 'rise');
}
function markOut(id) {
  requestTags.get(id).classList.add('out');
  requestTags.get(id).lastChild.textContent = 'No free slot';
}
function label(day) {
  for (const {id, slot} of day.requests) {
    const node = requestTags.get(id);
    if (!slot) continue; // Marked when it is seen to miss out.
    node.classList.remove('out');
    node.lastChild.textContent = `${clock(slot.start)}–${clock(slot.end)}`;
  }
  for (const {id, label: name} of problem.resources) {
    const node = benchTags.get(id), start = day.closures.get(id), later = start > OPENING, word = benchClosureWord(start);
    node.setAttribute('aria-pressed', later ? 'mixed' : String(start !== undefined));
    node.textContent = short(name);
    if (start !== undefined) { const span = document.createElement('span'); span.textContent = word; node.append(span); }
    node.setAttribute('aria-label', `${name}, ${word}`);
    knobs.get(id).classList.toggle('open', start === undefined);
  }
}

// Closing time. Each bench has a handle on its closing edge, and the bars show the answer for every time it could be.
const gate = $('gate'), bars = $('bars'), knobs = new Map();
let active = null, asked = null;
for (const start of starts) {
  const bar = make('span', 'bar', bars);
  make('i', '', bar);
  make('b', '', bar);
  make('em', '', bar).textContent = (start - OPENING) % 60 === 0 ? clock(start) : '';
}
function closeAt(bench, start) {
  const next = {...currentClosures()};
  if (start >= CLOSING) delete next[bench]; else next[bench] = start;
  active = bench;
  if (JSON.stringify(closuresFor(next)) !== JSON.stringify(closuresFor(currentClosures()))) show(next);
  else drawGate(dayFor(next));
}
function drag(node, minuteAt, bench) {
  node.addEventListener('pointerdown', event => {
    if (event.button) return;
    event.preventDefault();
    use();
    node.setPointerCapture(event.pointerId);
    const id = bench(), move = e => { const minute = minuteAt(id, e.clientX, e.clientY); if (minute !== null) closeAt(id, Math.min(CLOSING, Math.max(OPENING, Math.round((minute - OPENING) / problem.step) * problem.step + OPENING))); };
    const stop = () => { stage.classList.remove('dragging'); node.removeEventListener('pointermove', move); };
    stage.classList.add('dragging');
    active = id;
    if (node === bars) move(event);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', stop, {once: true});
    node.addEventListener('pointercancel', stop, {once: true});
  });
}
for (const {id} of problem.resources) {
  const node = make('div', 'knob open');
  node.setAttribute('aria-hidden', 'true');
  knobs.set(id, node);
  drag(node, (bench, x, y) => view.minuteAt(bench, x, y), () => id);
}
drag(bars, (bench, x) => { const r = bars.getBoundingClientRect(); return OPENING + (Math.floor((x - r.left) / r.width * starts.length)) * problem.step; }, () => active);
bars.addEventListener('keydown', event => {
  const now = currentClosures()[active] ?? CLOSING, to = {ArrowLeft: now - problem.step, ArrowDown: now - problem.step, ArrowRight: now + problem.step, ArrowUp: now + problem.step, Home: OPENING, End: CLOSING}[event.key];
  if (to === undefined) return;
  event.preventDefault();
  use();
  closeAt(active, Math.max(OPENING, Math.min(CLOSING, to)));
});
function drawGate(day) {
  if (active === null || (!day.closures.has(active) && !stage.classList.contains('dragging') && document.activeElement !== bars)) active = [...day.closures.keys()].at(-1) ?? null;
  gate.hidden = active === null;
  if (active === null) return;
  const start = day.closures.get(active) ?? CLOSING, name = short(problem.resources.find(({id}) => id === active).label);
  $('gate-name').textContent = `${name} ${start === CLOSING ? 'stays open' : 'closes at'} `;
  $('gate-time').textContent = start === CLOSING ? '' : clock(start);
  $('gate-note').hidden = start === CLOSING || start === OPENING;
  outcomes(active, currentClosures()).forEach(({start: at, scheduled}, i) => {
    const bar = bars.children[i];
    bar.className = `bar${scheduled === day.requested ? ' all' : ''}${at === start ? ' on' : ''}`;
    bar.firstChild.style.height = `${14 + 86 * scheduled / day.requested}%`;
    bar.children[1].textContent = scheduled;
  });
  const said = {label: `${name} closing time`, valuemin: OPENING, valuemax: CLOSING, valuenow: start, valuetext: `${start === CLOSING ? 'Stays open' : clock(start)}, ${day.scheduled} of ${day.requested} fit`};
  for (const key in said) bars.setAttribute(`aria-${key}`, said[key]);
}

// Ask a booking why it is where it is: its reason, and every slot it could take right now.
function ask(id) {
  use();
  asked = asked === id ? null : id;
  drawWhy();
}
// On a phone the explanation covers the map and most of the booking that opened it, so it carries its own way out.
const whyClose = document.createElement('button');
whyClose.type = 'button';
whyClose.className = 'map-close why-close';
whyClose.setAttribute('aria-label', 'Close the explanation');
whyClose.addEventListener('click', () => {
  const from = requestTags.get(asked);
  asked = null;
  drawWhy();
  (mapBox.hidden ? from : $('rack')).focus({preventScroll: true});
});
function drawWhy() {
  const box = $('why');
  box.hidden = asked === null;
  stage.classList.toggle('asking', asked !== null);
  for (const [id, node] of requestTags) node.setAttribute('aria-pressed', String(id === asked));
  if (asked === null) { view?.reveal(null, []); return; }
  const {label: name, options, limits, reason} = explain(currentClosures(), asked), line = (tag, text) => { const node = document.createElement(tag); node.textContent = text; return node; };
  box.style.setProperty('--hue', HUES[asked]);
  const holders = solve(currentClosures()).selected;
  const slots = options.map(slot => ({...slot, taken: holders.some(other => other.requestId !== asked && other.resourceId === slot.resourceId && other.start < slot.end && slot.start < other.end)}));
  const taken = slots.filter(slot => slot.taken).length;
  const needs = line('span', limits);
  if (problem.requests.find(({id}) => id === asked).requiresAccessible) needs.append(' ', accessMark());
  box.replaceChildren(whyClose, line('strong', name), line('b', `${slots.length} possible ${slots.length === 1 ? 'slot' : 'slots'}, ${taken} taken`), line('p', reason), needs);
  view?.reveal(asked, slots);
}

// All three benches at once, folded away until someone asks for it.
const mapBox = $('map'), mapOpen = $('map-open');
const map = createMap({
  rack: $('rack'), depth: $('depth'), button: $('check'), said: $('check-said'), key: $('map-key'), clock, solve, show, picked: currentClosures,
  readouts: Object.fromEntries(problem.resources.map(({id, label: name}) => [id, {name: short(name).replace(/ (bench|station)/, '').toLowerCase(), node: $(`at-${id}`)}])),
});
// A phone has room for the map or an explanation, not both.
const covered = () => asked !== null && stage.classList.contains('tall');
function openMap(open) {
  use();
  if (open && covered()) { asked = null; drawWhy(); }
  mapBox.hidden = !open;
  mapOpen.setAttribute('aria-expanded', String(open));
  stage.classList.toggle('mapping', open);
  if (open) { map.open(); $('rack').focus({preventScroll: true}); } else mapOpen.focus({preventScroll: true});
  view?.frame();
}
mapOpen.addEventListener('click', () => openMap(mapBox.hidden || covered()));
$('map-close').addEventListener('click', () => openMap(false));
mapBox.addEventListener('keydown', event => { if (event.key === 'Escape') openMap(false); });
// The part of the first screen the map leaves for the benches, as shares of its width and height.
function room() {
  if (mapBox.hidden) return null;
  const all = stage.getBoundingClientRect(), box = mapBox.getBoundingClientRect();
  return stage.classList.contains('tall') ? {l: .02, r: .98, t: .11, b: (box.top - all.top) / all.height - .01} : {l: (box.right - all.left) / all.width + .015, r: .985, t: .2, b: .95};
}

let view = null, auto = 0;
const place = (node, x, y, extra = '') => { node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)${extra}`; };

// The 2D view, for browsers where WebGL does not start.
function flatView() {
  stage.classList.add('flat');
  const lanes = new Map(problem.resources.map(resource => [resource.id, make('div', 'lane')]));
  for (const lane of lanes.values()) make('div', 'shut', lane);
  const slots = Array.from({length: 9}, () => make('div', 'slot-ghost'));
  let day = null, shown = [];
  const span = CLOSING - OPENING, left = minute => (minute - OPENING) / span * tags.clientWidth;
  function draw() {
    stage.classList.toggle('tall', stage.clientWidth / stage.clientHeight < .8);
    const width = tags.clientWidth, row = tags.clientHeight / (problem.resources.length + 1), out = day.requests.filter(({slot}) => !slot);
    const rowOf = bench => problem.resources.findIndex(({id}) => id === bench);
    problem.resources.forEach(({id}, i) => {
      const lane = lanes.get(id), start = day.closures.get(id), knob = knobs.get(id);
      Object.assign(lane.style, {top: `${i * row + row * .3}px`, height: `${row * .62}px`});
      lane.classList.toggle('closed', start === OPENING);
      lane.firstChild.hidden = !(start > OPENING);
      if (start > OPENING) Object.assign(lane.firstChild.style, {left: `${left(start)}px`, width: `${width - left(start)}px`});
      knob.style.transform = `translate(${left(start ?? CLOSING)}px,${i * row + row * .61}px) translate(-50%,-50%)`;
      benchTags.get(id).style.transform = `translate(0,${i * row - 8}px)`;
    });
    day.requests.forEach(({id, slot, before}) => {
      const at = slot ?? before, i = slot ? rowOf(slot.resourceId) : problem.resources.length, k = out.findIndex(other => other.id === id);
      const node = requestTags.get(id), room = width / Math.max(out.length, 1);
      Object.assign(node.style, {width: `${slot ? left(OPENING + at.end - at.start) - 6 : Math.min(room - 6, left(OPENING + 60))}px`, height: `${row * .56}px`, transform: `translate(${slot ? left(at.start) + 3 : k * room + 3}px,${i * row + row * .32}px)`});
    });
    slots.forEach((node, i) => {
      const slot = shown[i];
      node.hidden = !slot;
      if (slot) { node.classList.toggle('taken', slot.taken); node.style.setProperty('--hue', HUES[slot.requestId]); Object.assign(node.style, {width: `${left(OPENING + slot.end - slot.start) - 4}px`, height: '4px', transform: `translate(${left(slot.start) + 2}px,${rowOf(slot.resourceId) * row + row * .3 + 3 + (i % 5) * 7}px)`}); }
    });
    for (const {minute, node} of hourTags) node.style.transform = `translate(${Math.min(left(minute), width - 34)}px,${-24}px)`;
  }
  for (const [id, lane] of lanes) { lane.style.pointerEvents = 'auto'; lane.addEventListener('click', () => toggle(id)); tags.prepend(lane); }
  addEventListener('resize', () => day && draw());
  return {
    set(next) { day = next; draw(); setCount(next.scheduled); next.requests.forEach(({id, slot}) => slot || markOut(id)); },
    reveal(id, options) { shown = options; if (day) draw(); },
    frame() { if (day) draw(); },
    minuteAt: (bench, x) => { const r = tags.getBoundingClientRect(); return OPENING + (x - r.left) / r.width * span; },
  };
}

function use() {
  stopAuto();
  stage.classList.add('used');
}
function toggle(bench) {
  use();
  asked = null;
  closeAt(bench, currentClosures()[bench] === undefined ? OPENING : CLOSING);
}
function stopAuto() {
  clearTimeout(auto);
  auto = 0;
  stage.classList.add('ready');
}

onChange(state => {
  const day = dayFor(state);
  label(day);
  view?.set(day, auto ? 'auto' : stage.classList.contains('dragging') ? 'drag' : 'tap');
  drawGate(day);
  drawWhy();
  if (!mapBox.hidden) map.moved(state);
});

async function start() {
  label(dayFor(NORMAL));
  try {
    const {createView} = await import('./scene.mjs');
    view = createView({stage, canvas: $('view'), problem, hues: HUES, still, benchTags, requestTags, hourTags, place, setCount, markOut, toggle, ask, knobs, room});
  } catch (error) {
    console.info('3D view unavailable, using the flat view.', error?.message ?? error);
    view = flatView();
  }
  if (still) {
    // Finished state, no movement.
    show(SAMPLE, false);
    stage.classList.add('ready');
    return;
  }
  view.set(dayFor(NORMAL), 'intro');
  // One automatic run, then the benches belong to the viewer. Any touch cancels it.
  auto = setTimeout(() => {
    show(SAMPLE, false);
    auto = setTimeout(stopAuto, 3000);
  }, 1900);
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(type, stopAuto, {once: true, passive: true, capture: true});
}
start();

import {plan} from './engine.mjs';
import {problem} from './fixtures.mjs';

const normal = document.querySelector('#scenario-normal');
const disruption = document.querySelector('#scenario-disruption');
const mitigated = document.querySelector('#scenario-mitigated');
const metrics = document.querySelector('#metrics');
const planner = document.querySelector('#planner');
const status = document.querySelector('#scenario-status');
const resources = new Map(problem.resources.map(resource => [resource.id, resource.label]));
const requests = new Map(problem.requests.map(request => [request.id, request.label]));

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function time(minute) {
  const hours = Math.floor(minute / 60);
  return hours === 24 ? 'Midnight' : `${hours % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}
const windowLabel = ({start, end}) => `${time(start)}–${time(end)}`;

// What is closed, as {bench: minute it closes}. A closed bench stays closed until the end of the sample day.
// The planner is unchanged: these are passed to it as the 'disruption' closures.
const {day, step} = problem;
export function benchClosureWord(start) {
  if (start === undefined) return 'open';
  return start > day.start ? `closed from ${time(start).replace(/ [AP]M$/, '')}` : 'closed';
}
const sampleClosure = problem.closures.disruption[0];
export const NORMAL = {};
export const SAMPLE = {[sampleClosure.resourceId]: sampleClosure.start};
// Hypothetical: the fixed bench is available for just the first 45 minutes.
export const DELAYED = {[sampleClosure.resourceId]: sampleClosure.start + 45};
export const starts = Array.from({length: (day.end - day.start) / step + 1}, (_, i) => day.start + i * step);
export const closuresFor = closed => problem.resources.filter(({id}) => closed[id] < day.end)
  .map(({id}) => ({resourceId: id, start: closed[id], end: day.end}));

const solved = new Map();
export function solve(closed) {
  const closures = closuresFor(closed), key = JSON.stringify(closures);
  if (!solved.has(key)) solved.set(key, plan({...problem, closures: {...problem.closures, disruption: closures}}, closures.length ? 'disruption' : 'baseline'));
  return solved.get(key);
}
// How many requests fit for every time this bench could close, with the other benches left as they are.
export const outcomes = (bench, closed) => starts.map(start => ({start, scheduled: solve({...closed, [bench]: start}).metrics.scheduled}));

const same = (a, b) => JSON.stringify(closuresFor(a)) === JSON.stringify(closuresFor(b));
const viewers = new Set();
let current = NORMAL;
export const currentClosures = () => current;
export const onChange = viewer => viewers.add(viewer);
export function show(closed, announce = true) {
  current = closed;
  render(closed, announce);
  for (const viewer of viewers) viewer(closed);
}

// Where a request went, and why.
export function explain(closed, id) {
  const result = solve(closed), request = problem.requests.find(candidate => candidate.id === id);
  const slot = result.selected.find(candidate => candidate.requestId === id);
  const prior = closuresFor(closed).length ? solve(NORMAL).selected.find(candidate => candidate.requestId === id) : null;
  const moved = Boolean(slot && prior && (slot.resourceId !== prior.resourceId || slot.start !== prior.start || slot.end !== prior.end));
  const options = result.slots.filter(candidate => candidate.requestId === id);
  const only = options.length === 1 ? options[0] : null;
  const conflicts = !slot && only ? result.selected.filter(candidate => candidate.resourceId === only.resourceId
    && candidate.start < only.end && only.start < candidate.end) : [];
  const blocker = conflicts.length === 1 ? conflicts[0] : null;
  return {
    label: request.label, options,
    status: slot ? (moved ? 'Moved' : 'Scheduled') : 'Unassigned',
    limits: `${request.duration} min · available ${windowLabel({start:request.earliest, end:request.latest})}${request.requiresAccessible ? ' · accessible bench required' : ''}`,
    reason: slot
      ? moved
        ? `${windowLabel(slot)} at ${resources.get(slot.resourceId)}. Normal day: ${windowLabel(prior)} at ${resources.get(prior.resourceId)}.`
        : `${windowLabel(slot)} at ${resources.get(slot.resourceId)}.`
      : options.length === 0
        ? 'No compatible bench time fits this request in this scenario.'
        : blocker
          ? `The only compatible slot is ${windowLabel(only)} at ${resources.get(only.resourceId)}. It overlaps ${requests.get(blocker.requestId)} (${windowLabel(blocker)}) in this plan.`
          : 'Compatible times exist, but this request was left open in the selected plan to avoid conflicts.',
  };
}

// Folded parts of the written plan stay as the reader left them.
const unfolded = new Set();
function fold(title, ...content) {
  const box = element('details', null, 'fold');
  box.open = unfolded.has(title);
  box.addEventListener('toggle', () => { if (box.open) unfolded.add(title); else unfolded.delete(title); });
  box.append(element('summary', title), ...content);
  return box;
}

function nameOf(closed) {
  if (same(closed, NORMAL)) return 'Normal day';
  if (same(closed, SAMPLE)) return 'One bench closes';
  if (same(closed, DELAYED)) return 'Closure delayed 45 minutes';
  return closuresFor(closed).map(({resourceId, start}) => `${resources.get(resourceId)} closes${start === day.start ? '' : ` at ${time(start)}`}`).join(', ');
}

function render(closed, announce) {
  normal.setAttribute('aria-pressed', String(same(closed, NORMAL)));
  disruption.setAttribute('aria-pressed', String(same(closed, SAMPLE)));
  mitigated.setAttribute('aria-pressed', String(same(closed, DELAYED)));
  const name = nameOf(closed);
  try {
    const result = solve(closed);
    const {scheduled, requested, accessScheduled} = result.metrics;
    const accessTotal = problem.requests.filter(request => request.requiresAccessible).length;
    const metricsRow = element('div', null, 'metrics-grid');
    for (const [label, value] of [
      ['Requests scheduled', `${scheduled} / ${requested}`],
      ['Accessible bench requests scheduled', `${accessScheduled} / ${accessTotal}`],
      ['Unassigned requests', requested - scheduled],
    ]) {
      const card = element('div', null, 'metric');
      card.append(element('span', label), element('strong', value, 'metric-value'));
      metricsRow.append(card);
    }

    const details = document.createDocumentFragment();
    const closures = closuresFor(closed);
    details.append(element('h3', name));
    if (closures.length) {
      const cap = element('ul');
      for (const closure of closures) cap.append(element('li', `${resources.get(closure.resourceId)} is unavailable ${windowLabel(closure)}.`));
      details.append(cap);
    } else {
      details.append(element('p', 'No equipment closures in this scenario.'));
    }
    const later = closures.filter(closure => closure.start > day.start);
    if (later.length) {
      const allDay = solve(Object.fromEntries(closures.map(({resourceId}) => [resourceId, day.start]))).metrics;
      const until = [...new Set(later.map(({start}) => time(start)))].join(' and ');
      details.append(element('p', `What if maintenance can safely wait until ${until}? The same requests now fit ${scheduled} / ${requested}, instead of ${allDay.scheduled} / ${requested} with a full-day closure. This is a timing option to compare, not advice to delay required maintenance.`));
    }
    const priority = element('p', 'Plan priority: fit as many requests as possible. For ties, fit more accessibility-required requests, then minimize the sum of start times. Simulated plan only. No equipment is reserved.');
    const slots = element('ol', null, 'slot-list');
    const ordered = [...result.selected].sort((a,b) => a.start-b.start || a.end-b.end || a.resourceId.localeCompare(b.resourceId) || a.requestId.localeCompare(b.requestId));
    for (const slot of ordered) {
      const li = element('li', null, 'slot');
      li.append(element('strong', requests.get(slot.requestId)), ' ', element('span', `${windowLabel(slot)} · ${resources.get(slot.resourceId)}`));
      slots.append(li);
    }
    const requestList = element('ul', null, 'request-list');
    for (const request of problem.requests) {
      const {status, limits, reason} = explain(closed, request.id), card = element('li', null, 'request-card');
      card.append(element('strong', request.label), ' ', element('span', status, 'pill'), element('p', limits), element('p', reason));
      requestList.append(card);
    }
    details.append(fold('All requests, and why', requestList),
      fold('Proposed schedule', ordered.length ? slots : element('p', 'There are no scheduled requests in this scenario.')),
      fold('How the plan is chosen',
        element('p', 'Compare how the same five requests fit on a normal day, after a bench closure, or if the closure can start 45 minutes later. See which requests fit around existing constraints and why others can’t be placed.'),
        priority));
    metrics.replaceChildren(metricsRow);
    planner.replaceChildren(details);
    if (announce) status.textContent = `${name}. ${scheduled} of ${requested} requests scheduled, including ${accessScheduled} of ${accessTotal} requests for accessible benches.`;
  } catch {
    metrics.replaceChildren();
    planner.replaceChildren(element('h3', 'Schedule unavailable'), element('p', 'This sample could not be planned. Try selecting the other scenario.'));
    status.textContent = `${name}: the sample could not be planned.`;
  }
}

normal.addEventListener('click', () => show(NORMAL));
disruption.addEventListener('click', () => show(SAMPLE));
mitigated.addEventListener('click', () => show(DELAYED));
render(NORMAL, false);
normal.disabled = disruption.disabled = mitigated.disabled = false;

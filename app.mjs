import {plan} from './engine.mjs';
import {problem} from './fixtures.mjs';

const normal = document.querySelector('#scenario-normal');
const disruption = document.querySelector('#scenario-disruption');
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

function render(scenario, announce) {
  const isNormal = scenario === 'baseline';
  normal.setAttribute('aria-pressed', String(isNormal));
  disruption.setAttribute('aria-pressed', String(!isNormal));
  const name = isNormal ? 'Normal day' : 'One bench closes';
  try {
    const result = plan(problem, scenario);
    const {scheduled, requested, accessScheduled} = result.metrics;
    const baselineSlots = isNormal ? new Map() : new Map(plan(problem).selected.map(slot => [slot.requestId, slot]));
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
    const closures = problem.closures[scenario];
    details.append(element('h2', name));
    if (closures.length) {
      const cap = element('ul');
      for (const closure of closures) cap.append(element('li', `${resources.get(closure.resourceId)} is unavailable ${windowLabel(closure)}.`));
      details.append(cap);
    } else {
      details.append(element('p', 'No equipment closures in this scenario.'));
    }
    details.append(element('p', 'Plan priority: fit as many requests as possible. For ties, fit more accessibility-required requests, then minimize the sum of start times. Simulated plan only. No equipment is reserved.'));
    details.append(element('h3', 'Proposed schedule'));
    const slots = element('ol', null, 'slot-list');
    const ordered = [...result.selected].sort((a,b) => a.start-b.start || a.end-b.end || a.resourceId.localeCompare(b.resourceId) || a.requestId.localeCompare(b.requestId));
    for (const slot of ordered) {
      const li = element('li', null, 'slot');
      li.append(element('strong', requests.get(slot.requestId)), ' ', element('span', `${windowLabel(slot)} · ${resources.get(slot.resourceId)}`));
      slots.append(li);
    }
    details.append(ordered.length ? slots : element('p', 'There are no scheduled requests in this scenario.'));

    details.append(element('h3', 'All requests'));
    const requestList = element('ul', null, 'request-list');
    const selected = new Map(ordered.map(slot => [slot.requestId, slot]));
    for (const request of problem.requests) {
      const card = element('li', null, 'request-card');
      const slot = selected.get(request.id);
      const count = result.byRequest[request.id].validSlots;
      const prior = baselineSlots.get(request.id);
      const moved = slot && prior && (slot.resourceId !== prior.resourceId || slot.start !== prior.start || slot.end !== prior.end);
      const available = new Map(result.slots.filter(candidate => candidate.requestId === request.id).map(candidate =>
        [JSON.stringify([candidate.resourceId, candidate.start, candidate.end]), candidate]));
      const only = available.size === 1 ? available.values().next().value : null;
      const conflicts = !slot && only ? ordered.filter(candidate => candidate.resourceId === only.resourceId
        && candidate.start < only.end && only.start < candidate.end) : [];
      const blocker = conflicts.length === 1 ? conflicts[0] : null;
      card.append(element('strong', request.label), ' ', element('span', slot ? (moved ? 'Moved' : 'Scheduled') : 'Unassigned', 'pill'));
      card.append(element('p', `${request.duration} min · available ${windowLabel({start:request.earliest, end:request.latest})}${request.requiresAccessible ? ' · accessible bench required' : ''}`));
      card.append(element('p', slot
        ? moved
          ? `${windowLabel(slot)} at ${resources.get(slot.resourceId)}. Normal day: ${windowLabel(prior)} at ${resources.get(prior.resourceId)}.`
          : `${windowLabel(slot)} at ${resources.get(slot.resourceId)}.`
        : count === 0
          ? 'No compatible bench time fits this request in this scenario.'
          : blocker
            ? `The only compatible slot is ${windowLabel(only)} at ${resources.get(only.resourceId)}. It overlaps ${requests.get(blocker.requestId)} (${windowLabel(blocker)}) in this plan.`
            : 'Compatible times exist, but this request was left open in the selected plan to avoid conflicts.'));
      requestList.append(card);
    }
    details.append(requestList);
    metrics.replaceChildren(metricsRow);
    planner.replaceChildren(details);
    if (announce) status.textContent = `${name}. ${scheduled} of ${requested} requests scheduled, including ${accessScheduled} of ${accessTotal} requests for accessible benches.`;
  } catch {
    metrics.replaceChildren();
    planner.replaceChildren(element('h2', 'Schedule unavailable'), element('p', 'This sample could not be planned. Try selecting the other scenario.'));
    status.textContent = `${name}: the sample could not be planned.`;
  }
}

normal.addEventListener('click', () => render('baseline', true));
disruption.addEventListener('click', () => render('disruption', true));
render('baseline', false);
normal.disabled = disruption.disabled = false;

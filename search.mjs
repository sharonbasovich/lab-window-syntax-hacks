// A separate way to find the best plan, used to check the planner. It knows nothing about engine.mjs: it tries every way
// of placing or leaving out each request and keeps the best. The test and the page's own check both run this copy.
import {problem} from './fixtures.mjs';

const {day, step, resources, requests} = problem;
export const starts = Array.from({length: (day.end - day.start) / step + 1}, (_, i) => day.start + i * step);

// `closed` is {bench: minute it closes}. A bench that isn't named stays open until the end of the day.
export function search(closed) {
  const options = requests.map(request => {
    const list = [null];
    for (let start = request.earliest; start + request.duration <= request.latest; start += step) for (const bench of resources) {
      if (!request.resourceIds.includes(bench.id) || (request.requiresAccessible && !bench.accessible)) continue;
      if (start + request.duration <= (closed[bench.id] ?? day.end)) list.push({bench: bench.id, start, end: start + request.duration, access: request.requiresAccessible});
    }
    return list;
  });
  let top = [-1, -1, 0], tried = 0;
  (function place(i, chosen) {
    if (i === options.length) {
      tried++;
      const score = [chosen.length, chosen.filter(slot => slot.access).length, chosen.reduce((sum, slot) => sum + slot.start, 0)];
      if (score[0] - top[0] || score[1] - top[1] ? score[0] > top[0] || (score[0] === top[0] && score[1] > top[1]) : score[2] < top[2]) top = score;
      return;
    }
    for (const slot of options[i]) {
      if (!slot) place(i + 1, chosen);
      else if (!chosen.some(other => other.bench === slot.bench && other.start < slot.end && slot.start < other.end)) place(i + 1, [...chosen, slot]);
    }
  })(0, []);
  return {score: top, tried};
}
export const best = closed => search(closed).score;

// Does a plan do as well as the search, without using a bench after it closes?
// Scores are [requests placed, accessible requests placed, total of the start times].
export function compare(result, closed) {
  const {score: found, tried} = search(closed), {metrics, selected} = result;
  const planned = [metrics.scheduled, metrics.accessScheduled, selected.reduce((sum, slot) => sum + slot.start, 0)];
  return {agrees: planned.every((value, i) => value === found[i]) && selected.every(slot => slot.end <= (closed[slot.resourceId] ?? day.end)), planned, found, tried};
}

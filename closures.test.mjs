import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from './engine.mjs';
import {problem} from './fixtures.mjs';

// The first screen lets every bench close at any quarter hour. This checks the planner against a separate
// search that tries every way of placing or leaving out each request, for every one of those combinations.
const {day, step, resources, requests} = problem;
const starts = Array.from({length: (day.end - day.start) / step + 1}, (_, i) => day.start + i * step);

function best(closed) {
  const options = requests.map(request => {
    const list = [null];
    for (let start = request.earliest; start + request.duration <= request.latest; start += step) for (const bench of resources) {
      if (!request.resourceIds.includes(bench.id) || (request.requiresAccessible && !bench.accessible)) continue;
      if (start + request.duration <= closed[bench.id]) list.push({bench: bench.id, start, end: start + request.duration, access: request.requiresAccessible});
    }
    return list;
  });
  let top = [-1, -1, 0];
  (function place(i, chosen) {
    if (i === options.length) {
      const score = [chosen.length, chosen.filter(slot => slot.access).length, chosen.reduce((sum, slot) => sum + slot.start, 0)];
      if (score[0] - top[0] || score[1] - top[1] ? score[0] > top[0] || (score[0] === top[0] && score[1] > top[1]) : score[2] < top[2]) top = score;
      return;
    }
    for (const slot of options[i]) {
      if (!slot) place(i + 1, chosen);
      else if (!chosen.some(other => other.bench === slot.bench && other.start < slot.end && slot.start < other.end)) place(i + 1, [...chosen, slot]);
    }
  })(0, []);
  return top;
}

test('every closing time on every bench gives the best plan there is', () => {
  const before = JSON.stringify(problem);
  let checked = 0;
  for (const a of starts) for (const b of starts) for (const c of starts) {
    const closed = {'bench-a': a, 'bench-b': b, optics: c};
    const disruption = resources.filter(({id}) => closed[id] < day.end).map(({id}) => ({resourceId: id, start: closed[id], end: day.end}));
    const {selected, metrics} = plan({...problem, closures: {...problem.closures, disruption}}, 'disruption');
    assert.deepEqual([metrics.scheduled, metrics.accessScheduled, selected.reduce((sum, slot) => sum + slot.start, 0)], best(closed), JSON.stringify(closed));
    assert.ok(selected.every(slot => slot.end <= closed[slot.resourceId]));
    checked++;
  }
  assert.equal(checked, 2197);
  assert.equal(JSON.stringify(problem), before);
});

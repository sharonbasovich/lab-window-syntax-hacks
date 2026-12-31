import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from './engine.mjs';
import {problem} from './fixtures.mjs';
import {best, compare, starts} from './search.mjs';

// The first screen lets every bench close at any quarter hour. This checks the planner against a separate
// search that tries every way of placing or leaving out each request, for every one of those combinations.
// The page runs the same search when someone presses "Check all 2,197".
const {day, resources} = problem;
const planFor = closed => {
  const disruption = resources.filter(({id}) => closed[id] < day.end).map(({id}) => ({resourceId: id, start: closed[id], end: day.end}));
  return plan({...problem, closures: {...problem.closures, disruption}}, 'disruption');
};

test('every closing time on every bench gives the best plan there is', () => {
  const before = JSON.stringify(problem);
  let checked = 0;
  for (const a of starts) for (const b of starts) for (const c of starts) {
    const closed = {'bench-a': a, 'bench-b': b, optics: c};
    const result = planFor(closed), {selected, metrics} = result;
    assert.deepEqual([metrics.scheduled, metrics.accessScheduled, selected.reduce((sum, slot) => sum + slot.start, 0)], best(closed), JSON.stringify(closed));
    assert.ok(selected.every(slot => slot.end <= closed[slot.resourceId]));
    assert.equal(compare(result, closed).agrees, true);
    checked++;
  }
  assert.equal(checked, 2197);
  assert.equal(JSON.stringify(problem), before);
});

test('the check says so when a plan is not the best one', () => {
  const closed = {'bench-b': 585}, good = planFor({'bench-a': 720, 'bench-b': 585, optics: 720});
  assert.equal(compare(good, closed).agrees, true);
  const fewer = {selected: good.selected.slice(1), metrics: {...good.metrics, scheduled: good.metrics.scheduled - 1}};
  assert.equal(compare(fewer, closed).agrees, false);
  const lessAccess = {...good, metrics: {...good.metrics, accessScheduled: 1}};
  assert.equal(compare(lessAccess, closed).agrees, false);
  const [first, ...rest] = good.selected;
  assert.equal(compare({...good, selected: [{...first, start: first.start + 15, end: first.end + 15}, ...rest]}, closed).agrees, false);
  // Same score, but one booking has been put on the fixed bench after it closes.
  const moved = {...good, selected: good.selected.map(slot => slot.requestId === 'firmware' ? {...slot, resourceId: 'bench-b'} : slot)};
  assert.equal(compare(moved, closed).agrees, false);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { problem } from './fixtures.mjs';
import { plan as solve } from './engine.mjs';

// Independent fixture oracle: discretize into occupied cells, then enumerate both placement and omission.
function exhaustive(scenario, input = problem) {
  const { day, step, requests, resources, closures } = input;
  function ticks(start, end) {
    assert.equal(start % step, 0);
    assert.equal(end % step, 0);
    return Array.from({length: (end - start) / step}, (_, i) => start + i * step);
  }
  const blocked = new Set(closures[scenario].flatMap(
    ({resourceId, start, end}) => ticks(start, end).map(t => resourceId + ':' + t)
  ));
  const positions = requests.map(q => {
    const candidates = [];
    for (const start of ticks(day.start, day.end)) {
      if (start < q.earliest || start + q.duration > Math.min(q.latest, day.end)) continue;
      for (const r of resources) {
        if (!q.resourceIds.includes(r.id) || (q.requiresAccessible && !r.accessible)) continue;
        const cells = ticks(start, start + q.duration).map(t => r.id + ':' + t);
        if (!cells.some(c => blocked.has(c))) candidates.push({id:q.id, r:r.id, start, cells, access:q.requiresAccessible});
      }
    }
    return candidates;
  });
  const finals = [];
  function enumerate(i, plan, busy) {
    if (i === positions.length) {
      finals.push({ plan, count: plan.length, access: plan.filter(x => x.access).length, sum: plan.reduce((n,x)=>n+x.start,0) });
      return;
    }
    enumerate(i+1, plan, busy);
    for (const s of positions[i]) {
      if (!s.cells.some(c=>busy.has(c))) enumerate(i+1,[...plan,s],new Set([...busy,...s.cells]));
    }
  }
  enumerate(0,[],new Set());
  finals.sort((a,b) => b.count-a.count || b.access-a.access || a.sum-b.sum);
  return { finals, positions };
}

test('normal day fits all five with both access-dependent requests', () => {
  const {finals} = exhaustive('baseline');
  assert.equal(finals[0].count, 5);
  assert.equal(finals[0].access, 2);
});

test('bench closure creates a real bottleneck and still allows four requests', () => {
  const {finals, positions} = exhaustive('disruption');
  assert.equal(finals[0].count, 4);
  assert.equal(finals[0].access, 2);
  assert.deepEqual(positions[0][0].cells, positions[1][0].cells);
  assert.equal(positions[0].length, 1);
  assert.equal(positions[1].length, 1);
  const optimum = finals.filter(x=>x.count === 4 && x.access === 2);
  assert.ok(optimum.every(x=>!x.plan.some(s=>s.id === 'continuity')));
  assert.ok(finals.some(x=>x.count === 4 && x.access === 1 && x.plan.some(s=>s.id === 'continuity')));
  assert.deepEqual(finals[0].plan.map(({id,start}) => [id,start]), [
    ['sensor',540], ['firmware',585], ['power',630], ['lens',555]
  ]);
});

test('hypothetical delay preserves accessibility and only restores continuity after 45 minutes', () => {
  const original = JSON.stringify(problem);
  for (const delay of [0, 15, 30, 45]) {
    const input = structuredClone(problem);
    input.closures.disruption = input.closures.disruption.map(c => ({...c, start:c.start + delay}));
    const {finals} = exhaustive('disruption', input);
    const result = solve(input, 'disruption');
    const expected = delay === 45 ? 5 : 4;
    assert.equal(finals[0].count, expected);
    assert.equal(finals[0].access, 2);
    assert.equal(result.metrics.scheduled, expected);
    assert.equal(result.metrics.accessScheduled, 2);
    assert.equal(result.selected.reduce((n, s) => n + s.start, 0), finals[0].sum);
    const continuity = result.selected.find(s => s.requestId === 'continuity');
    if (delay === 45) assert.deepEqual(continuity, {requestId:'continuity', resourceId:'bench-b', start:540, end:585});
    else assert.equal(continuity, undefined);
  }
  assert.equal(JSON.stringify(problem), original);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from './engine.mjs';
import {problem} from './fixtures.mjs';

// Source-level listener regression; intentionally not a rendered-browser or screen-reader test.
class TestNode {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.text = '';
    this.attributes = {};
    this.listeners = {};
  }
  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() {
    return this.text + this.children.map(child =>
      typeof child === 'string' ? child : child.textContent).join('');
  }
  append(...nodes) {
    this.children.push(...nodes.flatMap(node =>
      node instanceof TestNode && node.tag === 'fragment' ? node.children : [node]));
  }
  replaceChildren(...nodes) { this.text = ''; this.children = []; this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  click() {
    assert.notEqual(this.disabled, true, 'Scenario control must be enabled');
    assert.equal(typeof this.listeners.click, 'function');
    this.listeners.click();
  }
}

test('repeated closures and restores keep the whole explanation and schedule deterministic', async () => {
  const ids = ['#scenario-normal', '#scenario-disruption', '#scenario-mitigated', '#metrics', '#planner', '#scenario-status'];
  const nodes = Object.fromEntries(ids.map(id => [id, new TestNode(id)]));
  const previousDocument = globalThis.document;
  globalThis.document = {
    querySelector: selector => nodes[selector],
    createElement: tag => new TestNode(tag),
    createDocumentFragment: () => new TestNode('fragment'),
  };
  try {
    const originalFixture = JSON.stringify(problem);
    const {benchClosureWord} = await import('./app.mjs');
    assert.equal(benchClosureWord(undefined), 'open', 'An available bench must not be labelled closed');
    assert.equal(benchClosureWord(problem.day.start), 'closed');
    assert.equal(benchClosureWord(problem.day.start + 45), 'closed from 9:45');
    const [normal, disruption, mitigated, metrics, planner, status] = ids.map(id => nodes[id]);
    const modes = ['disruption', 'disruption', 'baseline', 'baseline', 'disruption',
      'baseline', 'mitigated', 'disruption', 'mitigated', 'baseline', 'baseline', 'disruption', 'disruption', 'baseline'];
    const seen = new Map();
    for (const mode of modes) {
      const baseline = mode === 'baseline';
      (baseline ? normal : mode === 'mitigated' ? mitigated : disruption).click();
      const state = {
        metrics: metrics.textContent, planner: planner.textContent, status: status.textContent,
        pressed: [normal.attributes['aria-pressed'], disruption.attributes['aria-pressed'], mitigated.attributes['aria-pressed']],
      };
      const expected = mode === 'disruption' ? 4 : 5;
      assert.deepEqual(state.pressed, [String(baseline), String(mode === 'disruption'), String(mode === 'mitigated')]);
      assert.ok(state.metrics.includes('Requests scheduled' + expected + ' / 5'));
      assert.ok(state.metrics.includes('Accessible bench requests scheduled2 / 2'));
      assert.ok(state.metrics.includes('Unassigned requests' + (5 - expected)));
      assert.ok(state.status.includes(expected + ' of 5 requests'));
      const input = mode === 'mitigated' ? {...problem, closures:{...problem.closures, disruption:problem.closures.disruption.map(c=>({...c,start:c.start+45}))}} : problem;
      const result = plan(input, baseline ? 'baseline' : 'disruption');
      assert.equal(result.selected.length, expected);
      assert.ok(!result.selected.some((slot, i) => result.selected.slice(i + 1).some(other =>
        slot.resourceId === other.resourceId && slot.start < other.end && other.start < slot.end)));
      if (baseline) {
        assert.ok(state.planner.includes('Continuity check Scheduled'));
        assert.doesNotMatch(state.planner, /Unassigned|Moved|unavailable/);
      } else if (mode === 'mitigated') {
        assert.match(state.planner, /Fixed electronics bench is unavailable 9:45 AM/);
        assert.match(state.planner, /not advice to delay required maintenance/);
        assert.deepEqual(result.selected.find(slot => slot.requestId === 'continuity'), {requestId:'continuity', resourceId:'bench-b', start:540, end:585});
      } else {
        assert.ok(!result.selected.some(slot => slot.resourceId === 'bench-b'));
        assert.ok(state.planner.includes('The only compatible slot is 9:00 AM–9:45 AM at Adjustable electronics bench. It overlaps Sensor calibration (9:00 AM–9:45 AM) in this plan.'));
        assert.ok(state.planner.includes('Normal day: 9:45 AM–10:30 AM at Fixed electronics bench.'));
        assert.ok(state.planner.includes('Normal day: 10:00 AM–10:30 AM at Adjustable electronics bench.'));
      }
      if (seen.has(mode)) assert.deepEqual(state, seen.get(mode));
      else seen.set(mode, state);
      assert.equal(JSON.stringify(problem), originalFixture);
    }
    assert.equal(normal.attributes['aria-pressed'], 'true');
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

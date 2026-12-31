import test from 'node:test';
import assert from 'node:assert/strict';

// Runs the real first screen on a small stand-in for the page, 390 wide, where it falls back to the flat view.
// It checks which panels are open, not how they are drawn.
class Node {
  constructor(tag) { Object.assign(this, {tag, children: [], text: '', attributes: {}, listeners: {}, hidden: false, clientWidth: 390, clientHeight: 844, offsetWidth: 100, width: 0, height: 0, value: ''}); this.names = new Set(); this.style = {setProperty() {}}; }
  get className() { return [...this.names].join(' '); }
  set className(value) { this.names = new Set(value.split(' ').filter(Boolean)); }
  get classList() {
    const names = this.names;
    return {add: (...all) => all.forEach(name => names.add(name)), remove: (...all) => all.forEach(name => names.delete(name)), contains: name => names.has(name),
      toggle: (name, on = !names.has(name)) => { if (on) names.add(name); else names.delete(name); return on; }};
  }
  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() { return this.text + this.children.map(child => child.textContent ?? child).join(''); }
  set innerHTML(value) {}
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.text = ''; this.children = nodes; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(name, listener) { (this.listeners[name] ??= []).push(listener); }
  getBoundingClientRect() { return {left: 0, top: 0, right: 390, width: 390, height: 844}; }
  getContext(kind) { return kind === '2d' ? new Proxy({}, {get: () => () => {}, set: () => true}) : null; }
  focus() { document.activeElement = this; }
  click() { for (const listener of this.listeners.click ?? []) listener({}); }
}
const nodes = {}, byId = id => nodes[id] ??= new Node(id), quiet = () => {};
Object.assign(globalThis, {
  document: {getElementById: byId, querySelector: selector => byId(selector.slice(1)), createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag), createDocumentFragment: () => new Node('fragment'), activeElement: null},
  matchMedia: () => ({matches: true}), addEventListener: quiet, requestAnimationFrame: quiet,
});
for (const id of ['map', 'why', 'gate']) byId(id).hidden = true;
console.info = console.error = quiet;
await import('./stage.mjs');
const stage = byId('stage'), map = byId('map'), why = byId('why'), opener = byId('map-open');
for (let i = 0; i < 100 && !stage.classList.contains('ready'); i++) await new Promise(done => setTimeout(done, 10));
const booking = name => byId('tags').children.find(node => node.names.has('tag') && node.textContent.includes(name));
const seen = () => ({map: !map.hidden && !stage.classList.contains('asking'), why: !why.hidden});

test('on a wide screen the map and an explanation stay open side by side', () => {
  stage.clientWidth = 1440;
  booking('Continuity check').click();
  assert.equal(stage.classList.contains('tall'), false);
  opener.click();
  assert.equal(map.hidden, false);
  assert.equal(why.hidden, false);
  booking('Continuity check').click();
  byId('map-close').click();
  stage.clientWidth = 390;
});

test('on a phone, the map shows even when an explanation was open', () => {
  booking('Continuity check').click();
  assert.ok(stage.classList.contains('tall'));
  assert.deepEqual(seen(), {map: false, why: true});
  opener.click();
  assert.deepEqual(seen(), {map: true, why: false});
  byId('map-close').click();
  assert.deepEqual(seen(), {map: false, why: false});
  assert.equal(stage.classList.contains('mapping'), false);
});

test('on a phone, a booking asked about from the map can be closed, and the map comes back', () => {
  opener.click();
  booking('Sensor calibration').click();
  assert.deepEqual(seen(), {map: false, why: true});
  opener.click();
  assert.deepEqual(seen(), {map: true, why: false}, 'the map button brings the map back instead of closing it unseen');
  booking('Sensor calibration').click();
  const close = why.children.find(node => node.attributes?.['aria-label'] === 'Close the explanation');
  assert.ok(close, 'the explanation has a close button');
  close.click();
  assert.deepEqual(seen(), {map: true, why: false});
  byId('map-close').click();
});

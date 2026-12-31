// Draws the day in 3D. One bench is one resource, one unit along it is one planner step (15 minutes).
import * as T from './vendor/three.min.mjs';
import {instrument} from './instruments.mjs';

const PITCH = 2.75, DEPTH = 1.98, TOP = 1.5, TRAY = {h: .5, d: 1.62}, SINK = 1.0;
// Caps mirror-like highlights so a tumbling tray never whites out the picture.
T.ShaderChunk.opaque_fragment += '\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(1.9));';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, u) => a + (b - a) * u;
const outCubic = u => 1 - (1 - u) ** 3, inCubic = u => u ** 3, inOut = u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
const outBack = u => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;

export function createView({stage, canvas, problem, hues, still, benchTags, requestTags, hourTags, place, setCount, markOut, toggle, ask, knobs, room}) {
  const renderer = new T.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(27, 1, 1, 90);
  scene.background = new T.Color('#0a0c0e');
  scene.fog = new T.FogExp2('#0a0c0e', .012);

  // Reflections: a dark studio with a few soft panels.
  {
    const studio = new T.Scene(), pmrem = new T.PMREMGenerator(renderer);
    studio.add(new T.Mesh(new T.BoxGeometry(30, 16, 30), new T.MeshBasicMaterial({color: '#0b0e11', side: T.BackSide})));
    const panel = (color, power, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
    panel('#ffe2b8', 9, 9, 3, -7, 7, -8); panel('#cfe2ff', 3.2, 14, 2, 4, 5, 13); panel('#ffffff', 5, 2, 7, 13, 4, -3); panel('#ffd9a0', 3, 16, 1, 0, 7.5, 0);
    scene.environment = pmrem.fromScene(studio, .03).texture;
    scene.environmentIntensity = .55;
  }
  const key = new T.SpotLight('#fff0dc', 1350, 60, .5, .95, 1.75);
  key.position.set(-7, 17, -7.5); key.target.position.set(.6, 0, .2);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 6; key.shadow.camera.far = 42; key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 1.6;
  scene.add(key, key.target);
  const alarm = new T.PointLight('#ff2f28', 0, 9, 1.6);
  scene.add(alarm);

  const floor = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshStandardMaterial({color: '#14181c', roughness: .72, metalness: .3, envMapIntensity: .28}));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);

  const glowMap = softSquare();
  const glow = (color, w, d, opacity) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({map: glowMap, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false}));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
    return m;
  };

  // Benches
  const steps = (problem.day.end - problem.day.start) / problem.step, half = steps / 2;
  const topMap = benchTop(steps);
  topMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const alloy = new T.MeshStandardMaterial({color: '#8d949b', roughness: .33, metalness: 1}), frame = new T.MeshStandardMaterial({color: '#22272c', roughness: .45, metalness: .75});
  const warm = new T.Color('#ffc87a'), red = new T.Color('#ff2a22');
  const benches = new Map();
  problem.resources.forEach((resource, i) => {
    const group = new T.Group(), z = (1 - i) * PITCH;
    const surface = new T.MeshStandardMaterial({map: topMap, roughness: .46, metalness: .55, color: '#ffffff'});
    const part = (geometry, material, x, y, zz) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, zz); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
    const W = steps + .5;
    part(new T.RoundedBoxGeometry(W, .2, DEPTH, 3, .05), frame, 0, -.1, 0);
    const top = part(new T.PlaneGeometry(steps + .3, DEPTH - .08), surface, 0, .004, 0); top.rotation.x = -Math.PI / 2; top.castShadow = false;
    part(new T.BoxGeometry(W, .07, .05), alloy, 0, -.05, DEPTH / 2 + .02);
    part(new T.BoxGeometry(W, .16, .1), frame, 0, .09, -DEPTH / 2 + .06);
    const strip = new T.MeshStandardMaterial({color: '#000', emissive: warm.clone(), emissiveIntensity: 3});
    const bar = part(new T.BoxGeometry(W - .1, .03, .03), strip, 0, .12, -DEPTH / 2 + .125); bar.castShadow = false;
    const front = part(new T.BoxGeometry(W - .1, .035, .02), strip, 0, -.14, DEPTH / 2 + .035); front.castShadow = false;
    const wash = glow(warm.clone(), W + .6, 1.5, .12); wash.position.set(0, .012, -DEPTH / 2 + .35); group.add(wash);
    const under = glow(warm.clone(), W + 3, 3.6, .16); under.position.set(0, -TOP + .02, .5); group.add(under);
    // Legs tell the benches apart: lift columns, a fixed frame, a heavy optical table.
    if (i === 0) for (const x of [-half + 1.4, half - 1.4]) { part(new T.BoxGeometry(.5, 1.0, .36), frame, x, -.7, 0); part(new T.BoxGeometry(.34, 2.4, .24), alloy, x, -1.4, 0); part(new T.BoxGeometry(.7, .09, 1.8), frame, x, -TOP + .05, 0); }
    else if (i === 1) { for (const x of [-half + .1, half - .1]) for (const zz of [-.85, .85]) part(new T.BoxGeometry(.16, 2.6, .16), alloy, x, -1.45, zz); part(new T.BoxGeometry(W - .4, .08, 1.7), frame, 0, -1.0, 0); }
    else for (const x of [-half + .9, half - .9]) part(new T.CylinderGeometry(.42, .5, 2.6, 28), frame, x, -1.45, 0);
    group.position.set(0, TOP, z);
    scene.add(group);
    const hit = new T.Mesh(new T.BoxGeometry(W, 1.7, DEPTH), new T.MeshBasicMaterial({visible: false}));
    hit.position.y = -.15; hit.userData.bench = resource.id; group.add(hit);
    // Stands on the part of the day that is closed, when the rest of it stays open.
    const wall = new T.Group(), slab = new T.Mesh(new T.BoxGeometry(1, .62, DEPTH - .1), new T.MeshBasicMaterial({map: stripes(), color: red, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false})), blade = new T.Mesh(new T.BoxGeometry(.06, .74, DEPTH - .04), new T.MeshBasicMaterial({color: red, transparent: true, opacity: 0}));
    slab.position.y = .32; blade.position.y = .37; wall.visible = false; wall.add(slab, blade); group.add(wall);
    benches.set(resource.id, {id: resource.id, wall, slab, blade, edge: half, want: half, fade: 0, slide: null, z, group, strip, wash, under, surface, hit, level: 1, lamp: 1, move: null, hover: 0});
  });

  // Trays: one per request, as long as the request
  const trays = new Map();
  for (const request of problem.requests) {
    const length = request.duration / problem.step - .1, group = new T.Group(), hue = new T.Color(hues[request.id]);
    const body = new T.MeshStandardMaterial({color: hue.clone().multiplyScalar(.16), roughness: .27, metalness: .2, emissive: hue.clone(), emissiveIntensity: .05, envMapIntensity: 1.5});
    const slab = new T.Mesh(new T.RoundedBoxGeometry(length, TRAY.h, TRAY.d, 4, .09), body);
    slab.position.y = TRAY.h / 2; slab.castShadow = slab.receiveShadow = true;
    const edge = new T.MeshBasicMaterial({color: hue.clone()});
    const rims = [TRAY.h - .035, .035].map((y, i) => { const m = new T.Mesh(rim(length + .03, TRAY.d + .03, .1, i ? .03 : .045), edge); m.rotation.x = -Math.PI / 2; m.position.y = y - .02; return m; });
    const tool = instrument(request.id);
    tool.group.position.y = TRAY.h;
    const spill = glow(hue.clone(), length + 2, TRAY.d + 1.7, .5); spill.position.y = .02;
    const hit = new T.Mesh(new T.BoxGeometry(length, 1.15, TRAY.d), new T.MeshBasicMaterial({visible: false}));
    hit.position.y = .57; hit.userData.request = request.id;
    group.add(slab, ...rims, tool.group, spill, hit);
    scene.add(group);
    const ghosts = Array.from({length: 9}, (_, i) => { const m = new T.Mesh(slab.geometry, new T.MeshBasicMaterial({color: hue, transparent: true, opacity: .13 * (1 - i / 9), blending: T.AdditiveBlending, depthWrite: false})); m.visible = false; scene.add(m); return m; });
    // The empty place left behind on the closed bench, and the line to where the request went.
    const outline = new T.Mesh(rim(length, TRAY.d, .08, .02), new T.MeshBasicMaterial({color: hue, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false})); outline.rotation.x = -Math.PI / 2; scene.add(outline);
    const line = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {color: {value: hue.clone()}, time: {value: 0}, head: {value: 0}, fade: {value: 0}},
      vertexShader: 'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float u;uniform vec3 color;uniform float time,head,fade;void main(){if(u>head)discard;float p=fract(u*3.-time*.7);float g=.42+1.5*smoothstep(.72,1.,p);gl_FragColor=vec4(color*g,fade*smoothstep(0.,.06,u));}'}));
    line.frustumCulled = false; scene.add(line);
    trays.set(request.id, {id: request.id, request, length, group, hit, size: 1, wantSize: 1, dim: 0, key: '', pending: false, body, edge, tool, spill, hue, ghosts, outline, line, track: null, pose: null, flash: 0, out: 0, isOut: false, lineFade: 0, lineWant: 0, counted: false});
  }

  // Every slot the chosen booking could take, stacked so that overlapping ones can be told apart.
  let asked = null;
  const slots = Array.from({length: 12}, () => {
    const light = () => new T.MeshBasicMaterial({transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, depthTest: false});
    const g = new T.Group(), plate = new T.Mesh(new T.BoxGeometry(1, .05, TRAY.d), light()), edge = new T.Mesh(undefined, light());
    edge.rotation.x = -Math.PI / 2; g.visible = false; g.add(plate, edge); scene.add(g);
    return {g, plate, edge, seen: 0};
  });
  function reveal(id, options) {
    const fresh = id !== asked;
    asked = id;
    slots.forEach((m, i) => {
      const slot = options[i];
      m.g.visible = Boolean(slot);
      if (!slot) return;
      const tray = trays.get(id), mine = day.requests.find(r => r.id === id).slot, level = options.slice(0, i).filter(other => other.resourceId === slot.resourceId).length;
      m.edge.geometry = tray.outline.geometry; m.plate.scale.x = tray.length;
      Object.assign(m, {bench: slot.resourceId, x: xOf(slot), lift: TRAY.h + .25 + level * .3, on: mine?.resourceId === slot.resourceId && mine.start === slot.start, at: fresh ? now + i * .06 : -9});
      for (const part of [m.plate, m.edge]) part.material.color.copy(slot.taken ? red : tray.hue);
      if (fresh) m.seen = 0;
    });
    if (still && day) { tick(1.2); render(); }
  }

  // Sparks and dust
  const SPARKS = 220, spark = {p: new Float32Array(SPARKS * 3), v: new Float32Array(SPARKS * 3), c: new Float32Array(SPARKS * 3), life: new Float32Array(SPARKS), next: 0};
  const sparkGeometry = new T.BufferGeometry();
  sparkGeometry.setAttribute('position', new T.BufferAttribute(spark.p, 3)); sparkGeometry.setAttribute('color', new T.BufferAttribute(spark.c, 3));
  const sparks = new T.Points(sparkGeometry, new T.PointsMaterial({size: .13, map: glowMap, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false})); sparks.frustumCulled = false; scene.add(sparks);
  function burst(x, y, z, color, n, speed) {
    for (let k = 0; k < n; k++) {
      const i = spark.next = (spark.next + 1) % SPARKS, a = Math.random() * 6.283, up = Math.random(), s = speed * (.35 + Math.random());
      spark.p.set([x, y, z], i * 3); spark.v.set([Math.cos(a) * s, up * s * 1.3, Math.sin(a) * s], i * 3); spark.c.set([color.r * 2, color.g * 2, color.b * 2], i * 3); spark.life[i] = .45 + Math.random() * .5;
    }
  }
  const waves = Array.from({length: 4}, () => { const m = new T.Mesh(new T.RingGeometry(.93, 1, 72), new T.MeshBasicMaterial({transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false})); m.rotation.x = -Math.PI / 2; m.userData.age = 9; scene.add(m); return m; });
  let nextWave = 0, shake = 0;
  function wave(x, y, z, color, size) { const m = waves[nextWave++ % 4]; m.position.set(x, y, z); m.material.color.copy(color); m.userData.age = 0; m.userData.size = size; }

  // Poses
  let tall = false, width = 1, height = 1, now = 0, day = null, last = null;
  const xOf = slot => ((slot.start + slot.end) / 2 - problem.day.start) / problem.step - half;
  const onBench = slot => ({x: xOf(slot), y: TOP + .01, z: benches.get(slot.resourceId).z, rx: 0, ry: 0, rz: 0, yaw: tall && !along(slot.requestId) ? -Math.PI / 2 : 0});
  const along = id => trays.get(id).length > 3.5; // A long rail keeps its direction on a phone.
  // Requests left out lie on the floor in the order of the day, side by side.
  function floorPlan(out) {
    const list = out.map(r => ({r, tray: trays.get(r.id)})).sort((p, q) => p.r.before.start - q.r.before.start || (p.r.id < q.r.id ? 1 : -1)), gap = .3;
    const total = list.reduce((sum, {tray}) => sum + tray.length + gap, -gap), size = Math.min(1, (tall ? 8.4 : 2 * half + .4) / total), poses = new Map();
    let edge = tall ? -total * size / 2 : -Infinity;
    for (const item of list) {
      const L = item.tray.length * size;
      item.from = tall ? edge : Math.max(xOf(item.r.before) - L / 2, edge, -half + .2);
      edge = item.from + L + gap * size;
    }
    if (!tall) { let limit = half + .2; for (const item of [...list].reverse()) { const L = item.tray.length * size; item.from = Math.min(item.from, limit - L); limit = item.from - gap * size; } }
    for (const {r, tray, from} of list) {
      const mid = from + tray.length * size / 2;
      tray.floorSize = size;
      poses.set(r.id, tall ? {x: -half - 1.75, y: .05, z: list.length > 1 ? mid : benches.get(tray.request.resourceIds[0]).z * .55, rx: 0, ry: -Math.PI / 2 + .1, rz: .05, yaw: 0}
        : {x: mid, y: .05, z: PITCH + DEPTH / 2 + 1.35, rx: .05, ry: list.length > 2 ? .05 : .13, rz: list.length > 2 ? 0 : -.05, yaw: 0});
    }
    return poses;
  }
  const lerpPose = (a, b, u) => { const o = {}; for (const k in a) o[k] = mix(a[k], b[k], u); return o; };
  const arc = (a, b, lift, lean) => u => { const p = lerpPose(a, b, u); p.y += lift * 4 * u * (1 - u); p.rz += lean * Math.sin(u * Math.PI); return p; };
  const tumble = (a, b, turns) => u => {
    const v = clamp(u / .7), w = clamp((u - .7) / .3), p = lerpPose(a, b, v);
    p.y = mix(a.y, b.y, v * v) + .9 * 4 * v * (1 - v) * .5 + .4 * 4 * w * (1 - w);
    if (tall) p.rz += turns * Math.PI * 2 * v; else p.rx += turns * Math.PI * 2 * v;
    p.rz += .12 * Math.sin(w * Math.PI);
    return p;
  };
  function sample(track, t) {
    let k = 0;
    while (k < track.length - 1 && t >= track[k + 1].at) k++;
    const s = track[k];
    return s.path(s.ease(clamp((t - s.at) / s.for)));
  }
  const settle = pose => [{at: -1, for: 1, ease: u => u, path: () => pose, done: true}];

  // The count follows what has landed: a request counts once it is on a bench, until it is seen to miss out.
  const recount = () => setCount([...trays.values()].filter(tray => tray.counted).length);
  function count(tray, yes) { tray.counted = yes; recount(); }

  function land(tray, pose, hard) {
    tray.flash = hard ? 1 : .7;
    burst(pose.x, pose.y + .1, pose.z + (tall ? 0 : TRAY.d / 2), tray.isOut ? red : tray.hue, hard ? 34 : 12, hard ? 3.4 : 2);
    if (hard) shake = Math.max(shake, .5);
  }

  const edgeOf = start => (start - problem.day.start) / problem.step - half;
  // Moves a bench's closing edge. Set by a drag it follows the hand; otherwise it closes in once the bookings have landed.
  function wallOff(bench, start, mode) {
    const want = start === undefined ? half : edgeOf(start);
    if (want === bench.want) return;
    const late = mode !== 'drag' && want > -half && want < half && (bench.want === -half || bench.want === half);
    bench.want = want;
    bench.slide = null;
    if (late) { bench.edge = half; bench.slide = {at: now + .5, for: .4}; }
  }

  function set(next, mode = 'tap') {
    const previous = day;
    day = next;
    const quick = mode === 'tap' ? 1 : 1.75, t = now;
    const out = next.requests.filter(r => !r.slot), floor = floorPlan(out);
    const keyOf = (r, pose) => r.slot ? `${r.slot.resourceId} ${r.slot.start}` : `out ${pose.x.toFixed(2)} ${pose.z.toFixed(2)}`;
    next.requests.forEach(r => { trays.get(r.id).home = r.before; });
    if (!previous || still) {
      for (const r of next.requests) {
        const tray = trays.get(r.id), pose = r.slot ? onBench(r.slot) : floor.get(r.id);
        tray.key = keyOf(r, pose); tray.pending = false; tray.wantSize = r.slot ? 1 : tray.floorSize;
        tray.isOut = !r.slot; tray.out = tray.isOut ? 1 : 0; tray.tool.state?.(tray.isOut); if (tray.isOut) markOut(r.id);
        tray.counted = Boolean(r.slot);
        tray.track = settle(pose);
        if (mode === 'intro') {
          tray.counted = false;
          const order = [...next.requests].sort((a, b) => a.slot.start - b.slot.start).indexOf(r), at = t + .1 + order * .17, high = {...pose, y: pose.y + 7.5, rz: .25};
          tray.track = [{at, for: .5, ease: inCubic, path: u => lerpPose(high, pose, u), end: () => { land(tray, pose); count(tray, true); wave(pose.x, pose.y + .03, pose.z, tray.hue, 2.4); }}, {at: at + .5, for: .22, ease: u => u, path: u => ({...pose, y: pose.y + .14 * 4 * u * (1 - u)})}];
        }
        drawLine(tray, r, t, 0);
      }
      for (const bench of benches.values()) { const start = next.closures.get(bench.id); bench.level = bench.lamp = start === problem.day.start ? 0 : 1; bench.move = null; bench.slide = null; bench.edge = bench.want = start === undefined ? half : edgeOf(start); bench.fade = bench.edge > -half && bench.edge < half ? 1 : 0; }
      recount();
      if (still) { tick(1.2); render(); }
      return;
    }
    for (const bench of benches.values()) wallOff(bench, next.closures.get(bench.id), mode);
    // Benches: the closed one drops like a lift, an opened one rises back.
    let slam = 0;
    for (const bench of benches.values()) {
      const to = next.closures.get(bench.id) === problem.day.start ? 0 : 1;
      if (bench.level === to && !bench.move) continue;
      if (to === 0) slam = mode === 'auto' ? .32 : 0;
      bench.move = {from: bench.level, to, at: t + (to ? 0 : slam), for: to ? .34 : .15 * quick, hit: false};
    }
    let order = 0;
    const base = t + slam + .09 * quick, late = base + .3 * quick;
    const queue = [...next.requests].sort((a, b) => (a.slot ? 0 : 1) - (b.slot ? 0 : 1) || (b.slot?.start ?? 0) - (a.slot?.start ?? 0));
    for (const r of queue) {
      const tray = trays.get(r.id), from = tray.pose ?? onBench(r.before), wasOut = tray.isOut, key = keyOf(r, floor.get(r.id));
      tray.wantSize = r.slot ? 1 : tray.floorSize;
      if (tray.key === key) continue; // Already there, or on its way.
      tray.key = key; tray.pending = false;
      tray.isOut = !r.slot;
      if (r.slot) {
        const to = onBench(r.slot);
        const far = Math.hypot(from.x - to.x, from.z - to.z, from.y - to.y);
        if (far < .02) { tray.track = settle(to); tray.counted = true; drawLine(tray, r, t, 0); continue; }
        const hop = Math.abs(from.z - to.z) > .5 || from.y < 1, at = base + order++ * .055 * quick, time = (hop ? .36 : .27) * quick;
        if (wasOut) { from.rx %= Math.PI * 2; tray.tool.state?.(false); }
        tray.track = [{at, for: time, ease: inOut, path: arc(from, to, hop ? 2.1 : .22, hop ? -.22 : 0), end: () => { land(tray, to); count(tray, true); wave(to.x, to.y + .03, to.z, tray.hue, 2.2); }}, {at: at + time, for: .2, ease: u => u, path: u => ({...to, y: to.y + (hop ? .1 : 0) * 4 * u * (1 - u)})}];
        drawLine(tray, r, at, time);
      } else {
        const rest = floor.get(r.id);
        if (wasOut) { markOut(r.id); tray.counted = false; tray.track = [{at: base, for: .3, ease: inOut, path: arc(from, rest, .4, 0)}]; continue; }
        const drop = () => { land(tray, rest, true); wave(rest.x, .05, rest.z, red, 3.4); };
        if (r.attempt) {
          // It tries its one valid time, hits the request already there, and falls.
          const wall = onBench(r.attempt), holder = trays.get(r.attempt.holder);
          wall.y += TRAY.h + .95; wall.rz = .1; wall.rx = tall ? 0 : .12;
          const at = base + .05 * quick, time = .27 * quick;
          tray.pending = true;
          tray.track = [{at, for: time, ease: inCubic, path: arc(from, wall, tall ? 1.7 : .9, .2), end: () => { burst(wall.x, wall.y, wall.z + .3, red, 60, 5); burst(wall.x, wall.y, wall.z + .3, warm, 26, 6); wave(wall.x, wall.y, wall.z, red, 2.8); holder.flash = 1.6; shake = 1; tray.hitAt = now; tray.tool.state?.(true); markOut(r.id); tray.pending = false; count(tray, false); }},
            {at: at + time, for: .62 * Math.sqrt(quick), ease: u => u, path: tumble(wall, rest, 1), endAt: .7, end: drop}];
        } else {
          const at = base + .05;
          tray.track = [{at, for: .8 * Math.sqrt(quick), ease: u => u, path: tumble(from, rest, 1), endAt: .7, end: drop}];
          tray.tool.state?.(true); markOut(r.id); tray.counted = false;
        }
        drawLine(tray, r, late, .5);
      }
    }
    recount();
  }
  // Leaves the story on the bench: old place, and an arc to the new one.
  function drawLine(tray, r, at, time) {
    const moved = r.slot && (r.slot.resourceId !== r.before.resourceId || r.slot.start !== r.before.start);
    tray.lineWant = moved ? 1 : 0; tray.outlineWant = moved || !r.slot ? 1 : 0;
    tray.outlineAt = r.before;
    if (!moved) return;
    const a = onBench(r.before), b = onBench(r.slot), hop = r.slot.resourceId !== r.before.resourceId, points = [];
    if (day.closures.get(r.before.resourceId) === problem.day.start) a.y -= SINK;
    for (let i = 0; i <= 24; i++) { const u = i / 24; points.push(new T.Vector3(mix(a.x, b.x, u), mix(a.y, b.y, u) + (hop ? 2.5 : 1.35) * 4 * u * (1 - u) + mix(.05, TRAY.h, u), mix(a.z, b.z, u) - (tall ? 0 : .72))); }
    tray.line.geometry.dispose();
    tray.line.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(points), 60, .028, 8);
    tray.lineAt = at; tray.lineFor = Math.max(time, .01); tray.lineFade = still ? 1 : 0;
  }

  // Camera
  const bounds = [], aim = new T.Vector3(), base = new T.Vector3(), probe = new T.Vector3(), shot = {eye: new T.Vector3(), x: 0, y: 0}, rest = {x: 0, y: 0}, sway = {x: 0, y: 0, tx: 0, ty: 0};
  let glide = null;
  // The map takes part of the screen, so the benches move over.
  function reframe() {
    const old = {eye: shot.eye.clone(), x: shot.x, y: shot.y, at: now}, turned = turn();
    frameShot();
    glide = still || turned ? null : old;
    if (still && day) { tick(1.2); render(); }
  }
  function frameShot() {
    bounds.length = 0;
    const w = half + .35, front = PITCH + DEPTH / 2, back = -PITCH - DEPTH / 2;
    for (const x of [-w, w]) { bounds.push([x, TOP + .5, back], [x, TOP, front]); if (!tall) bounds.push([x * .9, 0, front + 1.95]); }
    if (tall) bounds.push([-w - 2.7, 0, front - .6], [-w - 2.7, 0, back + .6]);
    const dir = tall ? new T.Vector3(-1, 1.28, 0) : new T.Vector3(-.17, .6, 1);
    dir.normalize();
    aim.set(tall ? -1 : 0, .6, tall ? 0 : 1.2);
    const rect = room() ?? (tall ? {l: .035, r: .965, t: Math.max(214 / height, .25), b: 1 - 158 / height} : {l: .015, r: .985, t: width / height > 1.45 ? .215 : .3, b: .965});
    camera.aspect = width / height; camera.clearViewOffset(); camera.fov = tall ? 30 : 27; camera.updateProjectionMatrix();
    const extent = d => {
      camera.position.copy(aim).addScaledVector(dir, d); camera.lookAt(aim); camera.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of bounds) { probe.set(...p).project(camera); x0 = Math.min(x0, probe.x); x1 = Math.max(x1, probe.x); y0 = Math.min(y0, probe.y); y1 = Math.max(y1, probe.y); }
      return {x0, x1, y0, y1};
    };
    let near = 8, far = 80;
    for (let i = 0; i < 26; i++) { const d = (near + far) / 2, e = extent(d); if ((e.x1 - e.x0) / 2 > rect.r - rect.l || (e.y1 - e.y0) / 2 > rect.b - rect.t) near = d; else far = d; }
    const e = extent(far);
    base.copy(camera.position);
    const cx = (e.x0 + e.x1) / 4 + .5, cy = .5 - (e.y0 + e.y1) / 4;
    glide = null;
    rest.x = (cx - (rect.l + rect.r) / 2) * width; rest.y = (cy - (rect.t + rect.b) / 2) * height;
    shot.eye.copy(base); Object.assign(shot, rest);
    camera.setViewOffset(width, height, shot.x, shot.y, width, height);
    camera.updateProjectionMatrix();
  }

  // Rendering, with quality that steps down on slow machines
  const target = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType, samples: 4});
  const composer = new T.EffectComposer(renderer, target), bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), .42, .42, .9);
  composer.addPass(new T.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new T.OutputPass());
  let quality = 0;
  // On a phone the benches stand on end, unless the map has left them a wide strip at the top.
  function turn() {
    const was = tall;
    tall = width / height < .8 && !room();
    for (const tray of trays.values()) { tray.tool.group.scale.setScalar(!tall ? 1 : along(tray.id) ? .7 : tray.length < 2 ? .88 : .63); }
    if (day && was !== tall) { const again = day; day = null; set(again, 'jump'); }
    return was !== tall;
  }
  function resize() {
    width = stage.clientWidth; height = stage.clientHeight;
    stage.classList.toggle('tall', width / height < .8);
    const ratio = Math.min(devicePixelRatio, 2) * [1, .75, .5][quality];
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio); composer.setSize(width, height);
    turn();
    frameShot();
    if (still && day) { tick(1.2); render(); }
  }
  const render = () => composer.render();

  const P = new T.Vector3();
  function project(x, y, z) { P.set(x, y, z).project(camera); return [(P.x + 1) / 2 * width, (1 - P.y) / 2 * height]; }
  function layoutTags() {
    for (const tray of trays.values()) {
      const p = tray.pose, side = tall && !tray.isOut;
      P.set(side ? -tray.length / 2 + .62 : 0, side ? TRAY.h + .1 : TRAY.h * .54, side ? 0 : TRAY.d / 2 + .03).applyMatrix4(tray.group.matrixWorld);
      place(requestTags.get(tray.id), ...project(P.x, P.y, P.z));
    }
    for (const bench of benches.values()) {
      const node = benchTags.get(bench.id), y = bench.group.position.y;
      if (tall) { const [x, yy] = project(half + .3, TOP, bench.z); place(node, x, yy - 30); }
      else { place(node, ...project(half - 1.75, TOP - (TOP - y) * .7, bench.z + .1)); }
    }
    for (const [id, node] of knobs) {
      const b = benches.get(id), y = b.group.position.y;
      place(node, ...(tall ? project(b.edge - (b.want === half ? .8 : 0), y + .4, b.z) : project(b.edge + (b.want === half ? .3 : 0), y + (b.want === half || b.want === -half ? .1 : .74), b.z + (b.want === -half ? 0 : DEPTH / 2 - .1))));
    }
    for (const {minute, node} of hourTags) {
      const x = (minute - problem.day.start) / problem.step - half, last = minute === problem.day.end;
      if (tall) { const [xx, y] = project(x, TOP, -PITCH - DEPTH / 2 - .1); place(node, Math.max(16, xx - 10), y); }
      else { const [xx, y] = project(x, benches.get(problem.resources[0].id).group.position.y - .2, PITCH + DEPTH / 2); node.hidden = minute === problem.day.start; place(node, xx - (last ? 18 : 0), y + 17); }
    }
  }

  const tint = new T.Color();
  function tick(dt) {
    for (const bench of benches.values()) {
      const m = bench.move;
      if (m) {
        const u = clamp((now - m.at) / m.for);
        bench.level = mix(m.from, m.to, m.to ? outBack(u) : u * u);
        if (now < m.at) bench.lamp = Math.sin(now * 95) > 0 ? .25 : 1; else bench.lamp = m.to ? u : 0;
        if (u >= 1) {
          bench.level = m.to; bench.move = null;
          if (!m.to) { shake = Math.max(shake, .8); wave(0, .06, bench.z, red, 9); for (const x of [-5, -2, 2, 5]) burst(x, .5, bench.z + 1, red, 9, 3); }
        }
      }
      const y = bench.group.position.y = TOP - SINK * (1 - bench.level) + bench.hover * .07;
      tint.copy(red).lerp(warm, bench.lamp);
      bench.strip.emissive.copy(tint); bench.strip.emissiveIntensity = mix(.7, 1.5, bench.lamp) + bench.hover * .9;
      bench.wash.material.color.copy(tint); bench.wash.material.opacity = mix(.16, .15, bench.lamp) + bench.hover * .16;
      bench.under.material.color.copy(tint); bench.under.material.opacity = .07 + bench.hover * .12; bench.under.position.y = .02 - y;
      bench.surface.color.setScalar(mix(.22, .8, bench.lamp));
      if (bench.slide && now >= bench.slide.at) {
        const u = clamp((now - bench.slide.at) / bench.slide.for);
        bench.edge = mix(half, bench.want, inCubic(u));
        if (u === 1) { bench.slide = null; shake = Math.max(shake, .4); for (const z of [-.7, 0, .7]) burst(bench.edge, TOP + .5, bench.z + z, red, 8, 2.6); }
      } else if (!bench.slide) bench.edge = still ? bench.want : bench.edge + (bench.want - bench.edge) * (1 - Math.exp(-dt * 20));
      const walled = bench.want > -half && (bench.want < half || bench.edge < half - .05);
      bench.fade = still ? Number(walled) : bench.fade + (Number(walled) - bench.fade) * (1 - Math.exp(-dt * 18));
      bench.wall.visible = bench.fade > .02;
      if (bench.wall.visible) {
        const length = Math.max(half - bench.edge, .01);
        bench.slab.scale.x = length; bench.slab.position.x = half - length / 2; bench.blade.position.x = half - length;
        bench.slab.material.map.repeat.set(length / 1.4, .5); bench.slab.material.opacity = .26 * bench.fade; bench.blade.material.opacity = bench.fade;
      }
      bench.hover += ((bench.id === over ? 1 : 0) - bench.hover) * (1 - Math.exp(-dt * 16));
    }
    let alarmed = null;
    for (const tray of trays.values()) {
      for (const s of tray.track) if (s.end && now >= s.at + s.for * (s.endAt ?? 1)) { const f = s.end; s.end = null; f(); }
      const p = tray.pose = sample(tray.track, now), g = tray.group;
      let lift = 0;
      if (!tray.isOut) for (const r of day.requests) if (r.id === tray.id && r.slot) lift = benches.get(r.slot.resourceId).hover * .07;
      if (tray.id === asked || tray.id === overTray) lift += .1;
      g.position.set(p.x, p.y + lift, p.z); g.rotation.set(p.rx, p.ry, p.rz);
      tray.size += (tray.wantSize - tray.size) * (still ? 1 : 1 - Math.exp(-dt * 10)); g.scale.setScalar(tray.size);
      tray.dim += ((asked !== null && tray.id !== asked ? 1 : 0) - tray.dim) * (still ? 1 : 1 - Math.exp(-dt * 10));
      if (Math.abs(p.rx) > .2 || Math.abs(p.rz) > .5) { const c = TRAY.h * .9, a = tall ? p.rz : p.rx; g.position.y += c * (1 - Math.cos(a)); }
      tray.tool.group.rotation.y = p.yaw; tray.tool.group.position.x = tall && !tray.isOut ? (along(tray.id) ? .62 : tray.length < 2 ? .42 : .6) : 0;
      tray.tool.tick(still ? 1.1 : now);
      tray.flash *= Math.exp(-dt * 5);
      const wantOut = tray.isOut && (tray.hitAt === undefined || now >= tray.hitAt || !tray.track.some(s => s.end)) && !(tray.track[0].end) ? 1 : 0;
      tray.out = still ? (tray.isOut ? 1 : 0) : tray.out + (wantOut - tray.out) * (1 - Math.exp(-dt * 18));
      tint.copy(tray.hue).lerp(red, tray.out);
      const beat = tray.out * (still ? .5 : .5 + .5 * Math.sin(now * 5));
      tray.edge.color.copy(tint).multiplyScalar((1.25 + tray.flash * 2.4 + beat * .8 + (tray.id === overTray ? .6 : 0)) * (1 - .72 * tray.dim));
      tray.body.color.copy(tint).multiplyScalar(.16); tray.body.emissive.copy(tint); tray.body.emissiveIntensity = .07 + tray.flash * .8 + beat * .06;
      tray.spill.material.color.copy(tint);
      const height = tray.isOut && tray.out > .5 ? p.y : p.y - TOP;
      tray.spill.material.opacity = clamp(.5 + tray.flash * .5 + tray.out * .35) * clamp(1 - height * .8);
      if (tray.isOut && tray.out > .3) alarmed = p;
      tray.ghosts.forEach((m, i) => {
        const q = sample(tray.track, now - (i + 1) * .02);
        m.visible = !still && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > .12;
        if (m.visible) { m.position.set(q.x, q.y + TRAY.h / 2, q.z); m.rotation.set(q.rx, q.ry, q.rz); m.material.color.copy(tint); }
      });
      const o = tray.outline.material, home = tray.outlineAt;
      o.opacity += ((tray.outlineWant ? .5 : 0) - o.opacity) * (still ? 1 : 1 - Math.exp(-dt * 7));
      if (home) { const b = benches.get(home.resourceId); tray.outline.position.set(xOf(home), b.group.position.y + .02, b.z); o.color.copy(tint); }
      const l = tray.line.material.uniforms;
      if (tray.lineWant) { tray.lineFade += (1 - tray.lineFade) * (1 - Math.exp(-dt * 8)); l.head.value = still ? 1 : clamp((now - tray.lineAt) / tray.lineFor); }
      else tray.lineFade *= Math.exp(-dt * 14);
      l.fade.value = tray.lineFade * .9; l.time.value = still ? .3 : now;
      tray.line.visible = tray.lineFade > .01 && !!tray.line.geometry.attributes.position;
    }
    for (const m of slots) if (m.g.visible) {
      const b = benches.get(m.bench);
      m.seen += ((now >= m.at ? 1 : 0) - m.seen) * (still ? 1 : 1 - Math.exp(-dt * 14));
      m.g.position.set(m.x, b.group.position.y + m.lift - .5 * (1 - m.seen), b.z);
      m.plate.material.opacity = (m.on ? .3 : .1) * m.seen; m.edge.material.opacity = (m.on ? 1 : .6) * m.seen;
    }
    alarm.intensity = alarmed ? 13 : alarm.intensity * Math.exp(-dt * 8);
    if (alarmed) alarm.position.set(alarmed.x, alarmed.y + 1.3, alarmed.z + (tall ? 0 : .9));
    for (let i = 0; i < SPARKS; i++) {
      if (spark.life[i] <= 0) { spark.p[i * 3 + 1] = -50; continue; }
      spark.life[i] -= dt; spark.v[i * 3 + 1] -= 9 * dt;
      for (let k = 0; k < 3; k++) { spark.p[i * 3 + k] += spark.v[i * 3 + k] * dt; spark.c[i * 3 + k] *= Math.exp(-dt * 2.2); }
      if (spark.p[i * 3 + 1] < .05) { spark.p[i * 3 + 1] = .05; spark.v[i * 3 + 1] *= -.4; }
    }
    sparkGeometry.attributes.position.needsUpdate = sparkGeometry.attributes.color.needsUpdate = true;
    for (const m of waves) { const u = (m.userData.age += dt) / .6; m.visible = u < 1; if (m.visible) { m.scale.setScalar(m.userData.size * outCubic(u) + .01); m.material.opacity = .7 * (1 - u) ** 2; } }
    // Slow push in, a little parallax, and a knock when something lands.
    shake *= Math.exp(-dt * 7);
    const ease = 1 - Math.exp(-dt * 3), intro = still ? 0 : (1 - outCubic(clamp(now / 5.5)));
    sway.x += (sway.tx - sway.x) * ease; sway.y += (sway.ty - sway.y) * ease;
    const idle = still ? 0 : Math.sin(now * .35) * .16;
    if (glide) {
      const u = inOut(clamp((now - glide.at) / .55));
      shot.eye.lerpVectors(glide.eye, base, u); shot.x = mix(glide.x, rest.x, u); shot.y = mix(glide.y, rest.y, u);
      camera.setViewOffset(width, height, shot.x, shot.y, width, height);
      if (u === 1) glide = null;
    }
    camera.position.copy(shot.eye);
    if (tall) { camera.position.z += sway.x * .5 + idle * .6; camera.position.y += intro * 1.6 + sway.y * .3; }
    else { camera.position.x += sway.x * 1.1 + idle - intro * 2.6; camera.position.y += sway.y * .5 + intro * 1.3; }
    camera.position.y += shake * .13 * Math.sin(now * 58); camera.position.x += shake * .07 * Math.sin(now * 47);
    camera.lookAt(aim); camera.updateMatrixWorld(); scene.updateMatrixWorld();
    layoutTags();
  }

  // Touch
  let over = null, overTray = null;
  const ray = new T.Raycaster(), mouse = new T.Vector2();
  function pick(event) {
    const r = canvas.getBoundingClientRect();
    mouse.set((event.clientX - r.left) / r.width * 2 - 1, 1 - (event.clientY - r.top) / r.height * 2);
    ray.setFromCamera(mouse, camera);
    const booking = ray.intersectObjects([...trays.values()].map(tray => tray.hit))[0]?.object.userData.request;
    return booking ? {booking} : {bench: ray.intersectObjects([...benches.values()].map(b => b.hit))[0]?.object.userData.bench};
  }
  const hover = (id, booking = null) => { over = id ?? null; overTray = booking; stage.classList.toggle('over-bench', !!id || !!booking); };
  // Where along the day a point on the screen is, measured on that bench's top.
  function minuteAt(bench, x, y) {
    // Follows the bench's long edge on screen, so the hand can wander off the bench.
    const r = canvas.getBoundingClientRect(), {z} = benches.get(bench), depth = X => -P.set(X, TOP + .5, z).applyMatrix4(camera.matrixWorldInverse).z;
    const [ax, ay] = project(-half, TOP + .5, z), [bx, by] = project(half, TOP + .5, z), dx = bx - ax, dy = by - ay;
    const u = ((x - r.left - ax) * dx + (y - r.top - ay) * dy) / (dx * dx + dy * dy), near = depth(-half), far = depth(half);
    const along = u * near / (far + u * (near - far)); // Equal steps on the screen are not equal steps along the bench.
    return problem.day.start + along * steps * problem.step;
  }
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') { const {bench, booking} = pick(event); hover(bench, booking); sway.tx = event.clientX / width - .5; sway.ty = .5 - event.clientY / height; }
  });
  canvas.addEventListener('pointerleave', () => hover(null));
  canvas.addEventListener('click', event => { const {bench, booking} = pick(event); if (booking) ask(booking); else if (bench) toggle(bench); });
  for (const [id, node] of benchTags) {
    node.addEventListener('focus', () => { if (node.matches(':focus-visible')) hover(id); }); node.addEventListener('blur', () => hover(null));
    node.addEventListener('pointerenter', () => hover(id)); node.addEventListener('pointerleave', () => hover(null));
  }

  for (const [id, node] of requestTags) {
    node.addEventListener('pointerenter', () => hover(null, id)); node.addEventListener('pointerleave', () => hover(null));
  }

  resize();
  addEventListener('resize', resize);
  canvas.addEventListener('webglcontextlost', () => location.reload(), {once: true});
  let slow = 0, frames = 0, visible = true;
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }).observe(stage);
  function loop(ms) {
    requestAnimationFrame(loop);
    const seconds = ms / 1000, dt = last === null ? 0 : seconds - last;
    last = seconds;
    if (!day) return;
    now += dt;
    if (!visible) return;
    tick(Math.min(dt, .1));
    render();
    if (++frames > 3 && dt < 1) { slow = mix(slow, dt, .2); if (slow > .045 && quality < 2) { quality++; slow = 0; frames = 0; resize(); } }
  }
  if (!still) requestAnimationFrame(loop);
  return {set, reveal, minuteAt, frame: reframe};
}

function softSquare() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), image = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const a = Math.sin((x + .5) / 128 * Math.PI) ** 1.6 * Math.sin((y + .5) / 128 * Math.PI) ** 1.6;
    image.data.set([a * 255, a * 255, a * 255, 255], (y * 128 + x) * 4);
  }
  g.putImageData(image, 0, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
function stripes() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#4a4a4a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffffff';
  for (const x of [-128, 0, 128]) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 128, 0); g.lineTo(x + 176, 0); g.lineTo(x + 48, 128); g.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = 1000; // three.js RepeatWrapping, which the vendored subset doesn't export.
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
// Black breadboard top: tapped holes, a fine line per 15 minutes, a bright one per hour.
function benchTop(steps) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 330;
  const g = c.getContext('2d'), u = 2048 / (steps + .3), x0 = .15 * u;
  g.fillStyle = '#23282d'; g.fillRect(0, 0, 2048, 330);
  for (let i = 0; i <= steps; i++) { const hour = i % 4 === 0; g.fillStyle = hour ? '#e9dcc4' : '#59626b'; g.fillRect(x0 + i * u - (hour ? 2.5 : 1), 0, hour ? 5 : 2, 330); }
  for (let i = 0; i < steps * 4; i++) for (let j = 0; j < 8; j++) {
    const x = x0 + (i + .5) * u / 4, y = (j + .5) * 330 / 8;
    g.fillStyle = '#4a525a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
    g.fillStyle = '#050607'; g.beginPath(); g.arc(x, y + .8, 5, 0, 7); g.fill();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
function rim(w, d, r, depth) {
  const path = (P, w, d, r) => { const p = new P(), x = w / 2, y = d / 2; p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.quadraticCurveTo(x, -y, x, -y + r); p.lineTo(x, y - r); p.quadraticCurveTo(x, y, x - r, y); p.lineTo(-x + r, y); p.quadraticCurveTo(-x, y, -x, y - r); p.lineTo(-x, -y + r); p.quadraticCurveTo(-x, -y, -x + r, -y); return p; };
  const shape = path(T.Shape, w, d, r);
  shape.holes.push(path(T.Path, w - .05, d - .05, r * .8));
  return new T.ExtrudeGeometry(shape, {depth, bevelEnabled: false, curveSegments: 6});
}

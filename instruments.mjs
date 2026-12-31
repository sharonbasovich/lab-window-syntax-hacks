// The five things being booked, modelled from simple shapes. No outside assets.
import * as T from './vendor/three.min.mjs';

const std = (color, roughness = .5, metalness = 0, extra = {}) => new T.MeshStandardMaterial({color, roughness, metalness, ...extra});
const lit = (color, power = 2) => new T.MeshStandardMaterial({color: '#000', emissive: color, emissiveIntensity: power, roughness: .4});
const steel = std('#c9cdd2', .28, 1), dark = std('#15181b', .5, .4), gold = std('#ffc25a', .3, 1), black = std('#0c0d0f', .35, .1);

function add(parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const round = (w, h, d, r = .05) => new T.RoundedBoxGeometry(w, h, d, 3, r);
const tube = (r, h, r2 = r, n = 28) => new T.CylinderGeometry(r, r2, h, n);
const cable = (points, r, material) => {
  const mesh = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), 40, r, 8), material);
  mesh.castShadow = true;
  return mesh;
};
function board(group, w, d, color) {
  add(group, round(w, .07, d, .03), std(color, .42, .15), 0, .14);
  for (const x of [-w / 2 + .1, w / 2 - .1]) for (const z of [-d / 2 + .1, d / 2 - .1]) add(group, tube(.045, .22), steel, x, .11, z);
}
function pins(group, n, x, z, along = 'x') {
  const mesh = new T.InstancedMesh(box(.045, .17, .045), gold, n), dummy = new T.Object3D();
  for (let i = 0; i < n; i++) {
    dummy.position.set(x + (along === 'x' ? i * .1 : 0), .25, z + (along === 'z' ? i * .1 : 0));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.castShadow = true;
  group.add(mesh);
}
function screen(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = Math.round(256 * h / w);
  const texture = new T.CanvasTexture(canvas), g = canvas.getContext('2d');
  texture.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({map: texture});
  const paint = (...args) => { draw(g, canvas.width, canvas.height, ...args); texture.needsUpdate = true; };
  paint(false);
  return {mesh: new T.Mesh(new T.PlaneGeometry(w, h), material), paint};
}

const makers = {
  // A sensor under a sweeping calibration ring.
  sensor() {
    const g = new T.Group();
    board(g, 2.3, 1.05, '#0b5a4c');
    add(g, tube(.4, .18), steel, 0, .26);
    const dome = add(g, new T.SphereGeometry(.31, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lit('#2fe3c0', .8), 0, .35);
    add(g, round(.4, .1, .4), black, -.78, .22);
    add(g, round(.26, .1, .5), black, .8, .22);
    pins(g, 9, -1.02, .43); pins(g, 9, .22, -.43);
    const ring = add(g, new T.TorusGeometry(.56, .032, 10, 56), lit('#8dffe6', 1.7), 0, .7, 0, Math.PI / 2);
    const ring2 = add(g, new T.TorusGeometry(.46, .016, 8, 48), lit('#2fe3c0', 1.2), 0, .7, 0, Math.PI / 2);
    ring.castShadow = ring2.castShadow = false;
    return {group: g, tick(t) {
      ring.position.y = .66 + .24 * Math.sin(t * 2.1); ring2.position.y = .66 + .24 * Math.sin(t * 2.1 - .5);
      dome.material.emissiveIntensity = .75 + .4 * Math.sin(t * 2.1 + 2);
    }};
  },
  // A yellow multimeter with its two probes.
  continuity() {
    const g = new T.Group(), body = new T.Group();
    body.position.set(-.45, .5, -.05); body.rotation.x = .82;
    add(body, round(.98, .28, 1.42, .11), std('#f5b800', .42), 0, 0);
    add(body, round(.8, .06, 1.24, .05), black, 0, .135);
    const lcd = screen(.66, .34, (c, w, h, out) => {
      c.fillStyle = out ? '#ff3a33' : '#d6f5a8'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#10150a'; c.font = `700 ${h * .74}px ui-monospace, monospace`; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillText(out ? 'OL' : '0.02', w * .93, h * .55);
    });
    lcd.mesh.rotation.x = -Math.PI / 2; lcd.mesh.position.set(0, .169, -.36); body.add(lcd.mesh);
    add(body, tube(.24, .09), dark, 0, .19, .18);
    add(body, box(.05, .03, .36), std('#fff', .4), 0, .245, .18);
    for (const x of [-.2, 0, .2]) add(body, tube(.055, .06, .055, 14), x > 0 ? std('#d8241f', .4) : dark, x, .18, .52);
    g.add(body);
    add(g, box(.7, .06, .5), dark, -.45, .24, -.42, -.9);
    const red = std('#e02a22', .45), ink = std('#17191b', .5);
    g.add(cable([[-.25, .28, .42], [.05, .12, .62], [.42, .06, .3], [.62, .08, -.1], [.9, .12, -.2]], .028, red));
    g.add(cable([[-.45, .28, .42], [-.1, .06, .66], [.5, .05, .56], [.7, .08, .3], [.9, .12, .2]], .028, ink));
    for (const [z, m] of [[-.24, red], [.24, ink]]) { add(g, tube(.055, .5, .04), m, 1.05, .12, z, 0, 0, Math.PI / 2); add(g, tube(.008, .22, .018), steel, 1.38, .12, z, 0, 0, -Math.PI / 2); }
    return {group: g, tick() {}, state: out => lcd.paint(out)};
  },
  // A development board, LEDs running while it is verified.
  firmware() {
    const g = new T.Group();
    board(g, 2.35, 1.1, '#12399a');
    add(g, round(.62, .12, .62, .03), black, -.18, .24);
    add(g, box(.42, .02, .42), steel, -.18, .31);
    add(g, round(.3, .14, .36, .03), steel, -1.08, .25, 0);
    add(g, round(.34, .16, .24, .05), dark, -1.36, .25, 0);
    pins(g, 14, -.7, -.44); pins(g, 14, -.7, .44);
    const oled = screen(.62, .4, (c, w, h) => {
      c.fillStyle = '#040810'; c.fillRect(0, 0, w, h); c.fillStyle = '#8fb8ff';
      for (let i = 0; i < 5; i++) c.fillRect(w * .08, h * (.14 + i * .16), w * [.7, .5, .8, .36, .6][i], h * .07);
    });
    const mount = new T.Group(); mount.position.set(.75, .4, -.02); mount.rotation.x = -.75;
    add(mount, round(.72, .5, .05, .02), dark, 0, 0, -.03); oled.mesh.position.z = .002; mount.add(oled.mesh); g.add(mount);
    const leds = Array.from({length: 7}, (_, i) => add(g, box(.075, .05, .075), lit('#6fa4ff', 0), -.62 + i * .15, .2, .27));
    return {group: g, tick(t) { leds.forEach((led, i) => { led.material.emissiveIntensity = Math.max(.15, 4.5 * (1 - Math.abs(((t * 5) % 9) - i) / 1.6)); }); }};
  },
  // Copper coil, capacitors and a heat sink.
  power() {
    const g = new T.Group();
    board(g, 1.62, 1.08, '#23262a');
    const copper = std('#e8803a', .26, 1);
    const coil = new T.InstancedMesh(new T.TorusGeometry(.125, .033, 8, 18), copper, 20), dummy = new T.Object3D();
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; dummy.position.set(Math.cos(a) * .27, 0, Math.sin(a) * .27); dummy.rotation.set(0, -a, 0); dummy.updateMatrix(); coil.setMatrixAt(i, dummy.matrix); }
    coil.position.set(-.38, .33, .14); coil.castShadow = true; g.add(coil);
    add(g, new T.TorusGeometry(.27, .1, 12, 36), dark, -.38, .33, .14, Math.PI / 2);
    for (const [x, z, h] of [[.2, .28, .46], [.5, .28, .46], [.5, -.02, .34]]) { add(g, tube(.125, h), std('#1d2f66', .35, .2), x, .18 + h / 2, z); add(g, tube(.108, .012), steel, x, .19 + h, z); }
    for (let i = 0; i < 6; i++) add(g, box(.9, .44, .035), std('#8d939a', .35, .9), .05, .38, -.24 - i * .055);
    const lamp = add(g, new T.SphereGeometry(.05, 12, 10), lit('#ff8736', 3), -.68, .22, .43);
    return {group: g, tick(t) { lamp.material.emissiveIntensity = 2.6 + 2 * Math.sin(t * 4); }};
  },
  // A laser, two lenses sliding on a rail, and the spot they focus.
  lens() {
    const g = new T.Group();
    add(g, box(3.55, .1, .3), steel, 0, .07);
    add(g, box(3.55, .03, .1), dark, 0, .13);
    add(g, tube(.17, .8), dark, -1.38, .55, 0, 0, 0, Math.PI / 2);
    add(g, tube(.18, .07), steel, -1.0, .55, 0, 0, 0, Math.PI / 2);
    for (const x of [-1.6, -1.18]) add(g, tube(.04, .34), steel, x, .27);
    const glass = new T.MeshStandardMaterial({color: '#dff3ff', roughness: .04, metalness: .1, transparent: true, opacity: .34, envMapIntensity: 2.4});
    const holders = [-.35, .55].map((x, i) => {
      const h = new T.Group(); h.position.x = x;
      add(h, box(.24, .1, .4), dark, 0, .17); add(h, tube(.04, .22), steel, 0, .24);
      add(h, new T.TorusGeometry(.33 - i * .05, .05, 12, 40), black, 0, .62, 0, 0, Math.PI / 2);
      const l = add(h, new T.SphereGeometry(.31 - i * .05, 28, 18), glass, 0, .62); l.scale.x = .28; l.castShadow = false;
      g.add(h); return h;
    });
    add(g, box(.05, .72, .72), std('#77746c', .9), 1.62, .5);
    const ray = new T.MeshBasicMaterial({color: '#4dff9a', transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false});
    const beams = [0, 1, 2].map(() => { const m = add(g, tube(1, 1, 1, 14), ray, 0, .6, 0, 0, 0, -Math.PI / 2); m.castShadow = m.receiveShadow = false; return m; });
    const spot = add(g, new T.SphereGeometry(.055, 14, 10), new T.MeshBasicMaterial({color: '#c9ffe0'}), 1.58, .6); spot.castShadow = false;
    const shape = (m, a, b, ra, rb) => { m.geometry.dispose(); m.geometry = new T.CylinderGeometry(rb, ra, b - a, 14, 1, true); m.position.x = (a + b) / 2; };
    let last = -1;
    return {group: g, tick(t) {
      const a = -.35 + .16 * Math.sin(t * .8), b = .55 + .16 * Math.sin(t * .8 + 1.6);
      holders[0].position.x = a; holders[1].position.x = b;
      if (Math.abs(t - last) < .03) return;
      last = t;
      shape(beams[0], -.96, a, .022, .03); shape(beams[1], a, b, .03, .11); shape(beams[2], b, 1.59, .11, .01);
    }};
  },
};
export const instrument = id => makers[id]();

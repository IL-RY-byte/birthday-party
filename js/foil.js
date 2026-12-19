// Слово из надутых фольгированных букв: пружины, ветер от курсора, лопаются и надуваются снова.
import * as THREE from '../vendor/three.js';
import { makeFoilGlyph } from './inflate.js';
import { clamp, damp, rand, easeOut, touch } from './util.js';

const cache = new Map(), V = new THREE.Vector3();
const KNOTS = 22; // узлов в ленточке

export class FoilWord {
  constructor(text, colors, font, { strings = false } = {}) {
    this.group = new THREE.Group();
    this.letters = [];
    [...text].forEach((ch, i) => {
      if (ch === ' ') { this.letters.push({ space: true }); return; }
      if (!cache.has(ch)) cache.set(ch, makeFoilGlyph(ch, font));
      const geo = cache.get(ch);
      const m = new THREE.Mesh(geo, new (touch ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({
        color: colors[i % colors.length], metalness: 1, roughness: .15, envMapIntensity: 1.15, ...(touch ? {} : { clearcoat: .6, clearcoatRoughness: .06 }),
      }));
      this.group.add(m);
      const v3 = () => new THREE.Vector3();
      const L = { m, w: geo.userData.w, h: geo.userData.h, home: v3(), p: v3(), v: v3(), r: v3(), rv: v3(), air: 0, s: 1, tilt: 0, seed: rand(0, 99), delay: 0, dead: 0 };
      m.userData.letter = L; m.userData.word = this;
      if (strings) {
        const g = new THREE.BufferGeometry(), ix = [];
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(KNOTS * 6), 3).setUsage(THREE.DynamicDrawUsage));
        for (let k = 0; k < KNOTS - 1; k++) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        g.setIndex(ix);
        L.str = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffe9cf', side: THREE.DoubleSide }));
        L.str.frustumCulled = false; L.anchor = v3();
        this.group.add(L.str);
      }
      this.letters.push(L);
    });
  }

  get solid() { return this.letters.filter((l) => !l.space); }

  // Разложить по дуге в заданную ширину; длинные имена на узком экране — в две строки
  layout(w, h, cy, arc = .25, split = false) {
    const all = this.letters, sp = all.findIndex((l) => l.space);
    let rows = [all];
    if (split && sp > 0) rows = [all.slice(0, sp), all.slice(sp + 1)];
    else if (split && all.length > 5) { const k = Math.ceil(all.length / 2); rows = [all.slice(0, k), all.slice(k)]; }
    const gap = .03, wid = (r) => r.reduce((s, l) => s + (l.space ? .4 : l.w + gap), -gap);
    const S = Math.min(w / Math.max(...rows.map(wid)), h / (rows.length * 1.28 + .05));
    rows.forEach((r, ri) => {
      const W = wid(r) * S, y = cy + ((rows.length - 1) / 2 - ri) * S * 1.28;
      let x = -W / 2;
      r.forEach((l, i) => {
        if (l.space) { x += .4 * S; return; }
        const c = x + l.w * S / 2, u = c / (W / 2 + .01), odd = i % 2 ? 1 : -1;
        x += (l.w + gap) * S;
        l.home.set(c, y + arc * (.5 - u * u) + odd * .05 * S, odd * .12 * S);
        l.tilt = -u * arc * .28 + odd * .035;
        l.s = S;
      });
    });
  }

  launch(from, stagger = .09) {
    const a = this.solid;
    a.forEach((l, i) => {
      l.p.copy(l.home); l.p.y = from; l.p.x *= .35;
      l.v.set(0, 0, 0); l.rv.set(0, 0, 0); l.r.set(rand(-1, 1), rand(-1, 1), rand(-1.2, 1.2));
      l.air = 0; l.dead = 0; l.delay = Math.abs(i - (a.length - 1) / 2) * stagger;
    });
    this.live = true;
  }
  hide(l) { l.m.visible = false; if (l.str) l.str.visible = false; }
  reset() { this.live = false; this.solid.forEach((l) => this.hide(l)); }

  // Хлопок: буква исчезает, соседей отбрасывает, через секунду надувается новая
  pop(L) {
    L.dead = 1.1;
    for (const k of this.solid) {
      if (k === L) continue;
      const dx = k.p.x - L.p.x;
      k.v.x += Math.sign(dx) * 3 / (1 + Math.abs(dx)); k.rv.z -= Math.sign(dx) * 2 / (1 + Math.abs(dx));
    }
  }

  update(dt, t, beat, ptr, kick, off) {
    if (!this.live) return;
    for (const l of this.letters) {
      if (l.space) continue;
      if (l.delay > 0) { l.delay -= dt; this.hide(l); continue; }
      if (l.dead > 0) {
        l.dead -= dt; this.hide(l);
        if (l.dead <= 0) { l.air = 0; l.p.copy(l.home); l.p.y -= l.s * .8; }
        continue;
      }
      l.m.visible = true;
      l.air += (1 - l.air) * (1 - Math.exp(-2.6 * dt));
      const side = Math.floor(beat + l.seed) % 2 ? 1 : -1, K = 22, C = 3.6;
      const hx = l.home.x + Math.sin(t * .6 + l.seed * 2) * .03 * l.s;
      const hy = l.home.y + Math.sin(t * .9 + l.seed) * .07 * l.s + kick * .05 * l.s * side;
      l.v.x += ((hx - l.p.x) * K - l.v.x * C) * dt;
      l.v.y += ((hy - l.p.y) * K - l.v.y * C) * dt;
      l.v.z += ((l.home.z - l.p.z) * K - l.v.z * C) * dt;
      if (ptr.on) {
        const dx = l.p.x - (ptr.x - off.x), dy = l.p.y - (ptr.y - off.y), d = Math.hypot(dx, dy), R = l.s * .95;
        if (d < R) {
          const f = (1 - d / R) * (16 + ptr.speed * 5) * dt;
          l.v.x += dx / (d + .1) * f * 1.6; l.v.y += dy / (d + .1) * f * 1.6; l.v.z -= f * .9;
          l.rv.y += dx / R * f * 1.3; l.rv.x -= dy / R * f * 1.3;
        }
      }
      l.p.addScaledVector(l.v, dt);
      l.rv.x += ((Math.sin(t * .7 + l.seed) * .07 - l.r.x) * 14 - l.rv.x * 2.6) * dt;
      l.rv.y += ((Math.sin(t * .55 + l.seed * 3) * .16 - l.r.y) * 11 - l.rv.y * 2.2) * dt;
      l.rv.z += ((l.tilt - l.v.x * .05 - l.r.z) * 18 - l.rv.z * 3) * dt;
      l.r.addScaledVector(l.rv, dt);
      l.m.position.copy(l.p); l.m.rotation.set(l.r.x, l.r.y, l.r.z);
      const a = clamp(l.air), k = l.s * (.78 + .22 * a) * (1 + kick * .018);
      l.m.scale.set(k, k, l.s * (.05 + .95 * easeOut(a)));
      if (l.str) this.string(l, t);
    }
  }

  string(l, t) {
    l.str.visible = true;
    const a = V.set(0, -l.h * .46 * l.s, 0).applyEuler(l.m.rotation).add(l.p), b = l.anchor, P = l.str.geometry.attributes.position, w = .011;
    let px = 0, py = 0;
    for (let k = 0; k < KNOTS; k++) {
      const u = k / (KNOTS - 1), e = Math.sin(u * Math.PI);
      const x = a.x + (b.x - a.x) * (u * u * (3 - 2 * u)) + Math.sin(u * 7 + t * 1.4 + l.seed) * .07 * e - l.v.x * .1 * e;
      const y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u;
      let nx = 1, ny = 0;
      if (k) { const dx = x - px, dy = y - py, q = Math.hypot(dx, dy) || 1; nx = -dy / q; ny = dx / q; if (nx < 0) { nx = -nx; ny = -ny; } }
      px = x; py = y;
      P.setXYZ(k * 2, x - nx * w, y - ny * w, z); P.setXYZ(k * 2 + 1, x + nx * w, y + ny * w, z);
    }
    P.needsUpdate = true;
  }
}

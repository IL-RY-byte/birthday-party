import * as THREE from '../vendor/three.js';
import { makeIcing } from './inflate.js';
import { makeFlame, makeSmoke } from './fx.js';
import { rng, touch } from './util.js';

const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
function tier(R, H, r) {
  const p = [[0, 0], [R - .04, 0], [R, .04]];
  for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; p.push([R - r + Math.cos(a) * r, H - r + Math.sin(a) * r]); }
  p.push([0, H]); return lathe(p);
}
// Розочка крема: закрученная звезда
function dollop() {
  const g = new THREE.CylinderGeometry(.5, .5, 1, touch ? 24 : 36, touch ? 8 : 12, false), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + .5, z = p.getZ(i), a0 = Math.atan2(z, x), q = Math.hypot(x, z) * 2;
    const prof = Math.pow(Math.max(0, 1 - y), .62) * (1 + .22 * Math.sin(Math.min(1, y * 2.6) * Math.PI));
    const a = a0 + y * 2.3, rr = .5 * q * prof * (1 + .17 * Math.cos(a0 * 6));
    p.setXYZ(i, Math.cos(a) * rr, y * .86, Math.sin(a) * rr);
  }
  g.computeVertexNormals(); return g;
}
function stripes(a, b) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = a; x.fillRect(0, 0, 128, 128); x.fillStyle = b;
  for (let i = -2; i < 4; i++) { x.beginPath(); x.moveTo(0, i * 64); x.lineTo(128, i * 64 + 64); x.lineTo(128, i * 64 + 96); x.lineTo(0, i * 64 + 32); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2.4); t.anisotropy = 4; return t;
}

export function makeCake(count) {
  const g = new THREE.Group(), R = rng(11), M = THREE.MeshStandardMaterial, P = THREE.MeshPhysicalMaterial;
  const cream = new M({ color: '#ffeccf', roughness: .62 });
  const whip = new M({ color: '#fbeed6', roughness: .5 });
  const icing = new P({ color: '#ff5f9e', roughness: .22, clearcoat: 1, clearcoatRoughness: .08 });
  const add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m; };

  // Поднос
  const gold = new M({ color: '#ffb52e', metalness: 1, roughness: .2 });
  add(lathe([[0, -.16], [1.9, -.16], [2.14, -.07], [2.2, .02], [2.17, .045], [2.08, 0], [1.95, -.02], [0, -.02]], 128), gold);

  const R1 = 1.62, H1 = 1.12, R2 = 1.04, H2 = .98;
  add(tier(R1, H1, .14), cream); add(makeIcing(R1, H1, .14, R, { drips: 17, min: .12, max: .66, thick: .062 }), icing);
  add(tier(R2, H2, .12), cream, H1); add(makeIcing(R2, H2, .12, R, { drips: 12, min: .12, max: .62, thick: .055 }), icing, H1);

  // Крем, вишни
  const dg = dollop(), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const ring = (n, r, y, s, mat, geo = dg, skip = 0) => {
    const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = true;
    for (let i = 0; i < n; i++) { const a = (i + skip) / n * Math.PI * 2; q.setFromEuler(e.set(0, -a + i, 0)); m.setMatrixAt(i, M4.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, new THREE.Vector3(s, s, s))); }
    g.add(m); return m;
  };
  ring(30, R1 + .05, -.03, .36, whip); ring(14, R1 - .26, H1 + .03, .36, whip); ring(20, R2 + .04, H1 + .02, .24, whip);
  const cherry = new P({ color: '#c40018', roughness: .12, clearcoat: 1 });
  ring(7, R1 - .26, H1 + .40, 1, cherry, new THREE.SphereGeometry(.125, 24, 18));

  // Посыпка
  const cols = ['#ff2d46', '#ffc61a', '#2b50ff', '#ffffff', '#19b36b', '#ff7a1a'].map((c) => new THREE.Color(c));
  const N = 330, sp = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.017, .062, 3, 8), new M({ roughness: .35 }), N);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < N; i++) {
    const low = i < 190, r = low ? R1 : R2, h = low ? H1 : H2, a = R() * 6.283, y = Math.pow(R(), 1.5) * h * .62 + .22;
    pos.set(Math.cos(a) * (r + .008), y + (low ? 0 : H1), Math.sin(a) * (r + .008));
    const tw = R() * 3.14; dir.set(-Math.sin(a) * Math.cos(tw), Math.sin(tw), Math.cos(a) * Math.cos(tw)).normalize();
    sp.setMatrixAt(i, M4.compose(pos, q.setFromUnitVectors(up, dir), one)); sp.setColorAt(i, cols[(R() * cols.length) | 0]);
  }
  g.add(sp);

  // Свечи
  const candles = [], top = H1 + H2 + .04, mats = [['#ffffff', '#2b50ff'], ['#ffffff', '#ff2d46'], ['#ffffff', '#ffb700']].map(([a, b]) => {
    const m = new M({ map: stripes(a, b), roughness: .4, emissive: '#ff8a3c', emissiveIntensity: 0 });
    m.onBeforeCompile = (s) => { // воск просвечивает у огня
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvh=position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vh;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=smoothstep(.05,.36,vh);');
    }; return m;
  });
  const cg = new THREE.CylinderGeometry(.052, .052, .72, 20), wick = new THREE.CylinderGeometry(.008, .008, .09, 6), wm = new M({ color: '#1a0d08', roughness: 1 });
  for (let i = 0; i < count; i++) {
    const c = new THREE.Group();
    const a = i / count * Math.PI * 2 + Math.PI / 2 + (count % 2 ? 0 : Math.PI / count), r = count === 1 ? 0 : .60;
    c.position.set(Math.cos(a) * r, top, Math.sin(a) * r * .9);
    const b = new THREE.Mesh(cg, mats[i % 3].clone()); b.material.onBeforeCompile = mats[i % 3].onBeforeCompile; b.position.y = .36; b.castShadow = true;
    const w = new THREE.Mesh(wick, wm); w.position.y = .75; c.add(b, w); g.add(c);
    const flame = makeFlame(i * 3.7 + 1), smoke = makeSmoke(i * 5.1 + 2);
    candles.push({ body: b, group: c, flame, smoke, tip: new THREE.Vector3(), life: 0, target: 0, hp: 1, max: .5 + R() * .9, outAt: -99, lit: false });
  }
  return { group: g, candles, height: top + .8, rim: 2.14 };
}

// Диско-шар из зеркальных плиток
export function makeDisco() {
  const g = new THREE.Group(), rows = 25, M4 = new THREE.Matrix4(), list = [];
  for (let r = 1; r < rows; r++) {
    const ph = r / rows * Math.PI, n = Math.max(3, Math.round(Math.sin(ph) * rows * 2));
    for (let i = 0; i < n; i++) { const th = i / n * Math.PI * 2; list.push([ph, th]); }
  }
  const s = Math.PI / rows * .92, m = new THREE.InstancedMesh(new THREE.BoxGeometry(s, s, .03), new THREE.MeshStandardMaterial({ color: '#eef2ff', metalness: 1, roughness: .07, flatShading: true }), list.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach(([ph, th], i) => {
    o.position.setFromSphericalCoords(1, ph, th); o.lookAt(0, 0, 0); o.rotateX((Math.random() - .5) * .2); o.rotateY((Math.random() - .5) * .2); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    const v = .72 + Math.random() * .28; m.setColorAt(i, c.setRGB(v, v, v));
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(.975, 48, 32), new THREE.MeshStandardMaterial({ color: '#10131f', metalness: .6, roughness: .5 }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.1, .14, .12, 24), new THREE.MeshStandardMaterial({ color: '#dfe4f5', metalness: 1, roughness: .25 })); cap.position.y = 1.04;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 14, 6), cap.material); rope.geometry.translate(0, 7, 0); rope.position.y = 1.05;
  const spin = new THREE.Group(); spin.add(m, core); g.add(spin, cap, rope); g.userData = { spin, rope }; return g;
}

export function latexGeometry() {
  const p = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI, y = -Math.cos(a); p.push([Math.sin(a) * (y < 0 ? .80 + .02 * y : .80) * (1 - .10 * Math.max(0, -y)), y * (y < 0 ? 1.08 : .9)]); }
  p[0][0] = 0; p[40][0] = 0;
  const g = lathe(p, 48); return g;
}

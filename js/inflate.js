// «Надувание» плоской фигуры: маска → поле расстояний → уравнение Пуассона → объём.
// Так получаются и буквы-шары из фольги, и глянцевые потёки глазури.
import * as THREE from '../vendor/three.js';
import { clamp, lerp, smooth, noise2, touch } from './util.js';

const INF = 1e20;
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) * (q - r); }
}
function edt(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]); }
}
// Знаковое расстояние в пикселях, внутри > 0. Учитывает сглаживание края.
export function sdfFromCanvas(cv) {
  const w = cv.width, h = cv.height, a = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const o = new Float64Array(w * h), i = new Float64Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const v = a[p * 4 + 3] / 255;
    if (v >= 1) { o[p] = 0; i[p] = INF; } else if (v <= 0) { o[p] = INF; i[p] = 0; }
    else { const d = .5 - v; o[p] = d > 0 ? d * d : 0; i[p] = d < 0 ? d * d : 0; }
  }
  edt(o, w, h); edt(i, w, h);
  const s = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) s[p] = i[p] - o[p];
  return s;
}

export function makeFoilGlyph(ch, font) {
  const S = 264, FS = 200, N = 132, K = S / N;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.font = `900 ${FS}px ${font}`;
  const cap = c.measureText('Н'), capH = cap.actualBoundingBoxAscent;
  const m = c.measureText(ch);
  const gw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const fit = Math.min(1, (S - 28) / Math.max(gw, gh));
  const ox = S / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 * fit;
  const oy = S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 * fit;
  c.setTransform(fit, 0, 0, fit, ox, oy);
  c.lineJoin = 'round'; c.lineWidth = 9; c.fillText(ch, 0, 0); c.strokeText(ch, 0, 0);
  const big = sdfFromCanvas(cv);

  const at = (x, y) => { // билинейная выборка исходного поля
    x = clamp(x, 0, S - 1.001); y = clamp(y, 0, S - 1.001);
    const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, p = iy * S + ix;
    return lerp(lerp(big[p], big[p + 1], fx), lerp(big[p + S], big[p + S + 1], fx), fy);
  };
  const s = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s[y * N + x] = at(x * K + .5, y * K + .5) / K;

  // Пуассон, верхняя релаксация
  const u = new Float32Array(N * N);
  for (let it = 0; it < 170; it++) for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const p = y * N + x; if (s[p] <= 0) continue;
    u[p] += 1.88 * ((u[p - 1] + u[p + 1] + u[p - N] + u[p + N] + 1) / 4 - u[p]);
  }
  // У самого края u = d·q: гладкая граница без ступенек
  let q = new Float32Array(N * N), wq = new Float32Array(N * N);
  for (let p = 0; p < N * N; p++) if (s[p] > .6) { q[p] = u[p] / s[p]; wq[p] = 1; }
  for (let k = 0; k < 4; k++) {
    const q2 = new Float32Array(N * N), w2 = new Float32Array(N * N);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const p = y * N + x; let a = 0, b = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const r = p + j * N + i; a += q[r] * wq[r]; b += wq[r]; }
      if (b > 0) { q2[p] = a / b; w2[p] = Math.min(1, b / 3); }
    }
    q = q2; wq = w2;
  }
  const H = new Float32Array(N * N), seed = ch.charCodeAt(0) * 1.37;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const p = y * N + x, d = s[p];
    const edge = smooth(5, 1.5, d);
    let v = lerp(u[p], d * q[p], edge);
    // Складки фольги: шум постоянен вдоль нормали к шву → морщинки лучами от края
    const gx = (s[p + 1] - s[p - 1]) / 2, gy = (s[p + N] - s[p - N]) / 2;
    const cx = x - d * gx, cy = y - d * gy;
    const wr = noise2(cx * .34 + seed, cy * .34) * .65 + noise2(cx * .8, cy * .8 + seed) * .35;
    v *= 1 + .52 * wr * Math.exp(-Math.max(d, 0) / 4.2) + .05 * noise2(x * .07 + seed, y * .07);
    H[p] = v;
  }

  const unit = 1 / (capH * fit / K), F = .80;
  const idx = new Int32Array(N * N).fill(-1), pos = [], nor = [], tri = [];
  const vert = (x, y) => {
    const p = y * N + x; if (idx[p] >= 0) return idx[p];
    const gx = (s[p + 1] - s[p - 1]) / 2, gy = (s[p + N] - s[p - N]) / 2, gl = Math.hypot(gx, gy) || 1;
    let px = x, py = y, z = 0;
    if (s[p] <= 0) { px -= s[p] * gx / gl; py -= s[p] * gy / gl; } else z = F * Math.sqrt(Math.max(0, 2 * H[p]));
    let nx = -F * F * (H[p + 1] - H[p - 1]) / 2, ny = -F * F * (H[p + N] - H[p - N]) / 2;
    if (s[p] <= 0) { nx = -gx / gl; ny = -gy / gl; }
    const nz = s[p] <= 0 ? .12 : z, l = Math.hypot(nx, ny, nz) || 1;
    pos.push((px - N / 2 + .25) * unit, -(py - N / 2 + .25) * unit, z * unit);
    nor.push(nx / l, -ny / l, nz / l);
    return idx[p] = pos.length / 3 - 1;
  };
  for (let y = 1; y < N - 2; y++) for (let x = 1; x < N - 2; x++) {
    const p = y * N + x;
    if (s[p] <= 0 && s[p + 1] <= 0 && s[p + N] <= 0 && s[p + N + 1] <= 0) continue;
    const a = vert(x, y), b = vert(x + 1, y), d = vert(x, y + 1), e = vert(x + 1, y + 1);
    if ((x + y) & 1) tri.push(a, d, b, b, d, e); else tri.push(a, d, e, a, e, b);
  }
  const n = pos.length / 3, nt = tri.length; // тыльная сторона
  for (let i = 0; i < n; i++) { pos.push(pos[i * 3], pos[i * 3 + 1], -pos[i * 3 + 2]); nor.push(nor[i * 3], nor[i * 3 + 1], -nor[i * 3 + 2]); }
  for (let i = 0; i < nt; i += 3) tri.push(tri[i] + n, tri[i + 2] + n, tri[i + 1] + n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(tri);
  g.userData = { w: (gw * fit + 9) / K * unit, h: (gh * fit + 9) / K * unit };
  return g;
}

// Глазурь: купол сверху и потёки по боку цилиндра.
export function makeIcing(R, H, round, rnd, { drips = 15, min = .2, max = .75, thick = .07 } = {}) {
  const W = 1024, PX = W / (2 * Math.PI * R), HH = Math.ceil(H * PX) + 24;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = HH;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.fillRect(0, 0, W, round * PX + .05 * PX);
  for (let i = 0; i < drips; i++) {
    const x = (i + .5 + (rnd() - .5) * .5) / drips * W, w = (W / drips) * (.46 + rnd() * .2), l = (round + lerp(min, max, rnd()) * (H - round)) * PX;
    for (const o of [-W, 0, W]) {
      c.beginPath(); c.roundRect(x + o - w / 2, -20, w, l + 20, w / 2); c.fill();
      c.beginPath(); c.moveTo(x + o - w * 1.05, 0); c.lineTo(x + o + w * 1.05, 0); // плечи потёка
      const y0 = round * PX + .05 * PX; c.lineTo(x + o + w * 1.05, y0); c.quadraticCurveTo(x + o + w * .5, y0, x + o + w * .5, y0 + w * .55);
      c.lineTo(x + o - w * .5, y0 + w * .55); c.quadraticCurveTo(x + o - w * .5, y0, x + o - w * 1.05, y0); c.fill();
    }
  }
  const s = sdfFromCanvas(cv), r = thick * 1.25 * PX;
  const NA = touch ? 220 : 320, NS = Math.ceil(HH / (touch ? 5 : 3.4)), pos = [], tri = [];
  const hgt = (u, y) => {
    const x = ((u * W) % W + W) % W, ix = x | 0, iy = clamp(y | 0, 0, HH - 2), fx = x - ix, fy = clamp(y - iy), ix1 = (ix + 1) % W;
    const d = lerp(lerp(s[iy * W + ix], s[iy * W + ix1], fx), lerp(s[(iy + 1) * W + ix], s[(iy + 1) * W + ix1], fx), fy);
    const t = clamp(d / r); return d <= 0 ? -.03 : thick * Math.sqrt(1 - (1 - t) * (1 - t)) * (1 + .25 * smooth(.35 * H * PX, H * PX, y)) - .012;
  };
  const rows = [];
  for (const k of [0, 10]) rows.push({ rad: (R - round) * k / 10, y: H, nx: 0, ny: 1, s: -1 }); // крышка
  for (let k = 1; k <= NS; k++) {
    const py = k / NS * (HH - 24), l = py / PX, a = Math.min(l / round, 1) * Math.PI / 2; // скругление кромки, затем стенка
    rows.push(l < round ? { rad: R - round + Math.sin(a) * round, y: H - round + Math.cos(a) * round, nx: Math.sin(a), ny: Math.cos(a), s: py }
      : { rad: R, y: H - l, nx: 1, ny: 0, s: py });
  }
  for (const w of rows) for (let i = 0; i <= NA; i++) {
    const th = i / NA * Math.PI * 2, h = w.s < 0 ? thick - .012 : hgt(i / NA, w.s);
    const rad = w.rad + w.nx * h, y = w.y + w.ny * h;
    pos.push(Math.cos(th) * rad, y, Math.sin(th) * rad);
  }
  const C = NA + 1;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * C + i, b = a + 1, d = a + C, e = d + 1; tri.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals();
  const n = g.attributes.normal; // сшить шов
  for (let j = 0; j < rows.length; j++) { const a = j * C, b = a + NA; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

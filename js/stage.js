// Сцена: сборка, раскладка под экран и покадровая жизнь.
import * as THREE from '../vendor/three.js';
import CFG from '../config.js';
import { clamp, lerp, damp, smooth, easeOut, easeInOut, rand, reduced, touch } from './util.js';
import { makeCake, makeDisco, latexGeometry } from './cake.js';
import { Sparks, Confetti, makeBackdrop, FinalShader, FxaaShader, MAXB } from './fx.js';
import { FoilWord } from './foil.js';

const $ = (id) => document.getElementById(id);
export const COL = ['#e8123f', '#ffc61a', '#1c35e0', '#ff9cc4', '#ff5a1f', '#0b0405'];
const H = 10, FOV = 30, D = H / 2 / Math.tan(FOV * Math.PI / 360);
const TILT = .2;

export class Stage {
  constructor(snd) {
    this.snd = snd;
    this.S = { act: 'load', t: 0, cam: .86, wind: 0, hold: false, mic: 0, swipe: 0, flood: 0, flash: 0, ab: 0, dir: 1, power: 0, amb: 0, shake: 0, light: 0, dropT: -1, kick: 0 };
    this.ptr = { x: 99, y: 99, nx: 0, ny: 0, on: false, speed: 0 };
    this.tips = []; this.latex = []; this.rects = {}; this.quality = touch ? 2 : 0; // телефон сразу стартует в лёгком режиме this.slow = 0; this.frames = 0;
    this.y = 0; this.secs = [...document.querySelectorAll('section')];
    this.onAllOut = () => {};
  }

  // ── сборка ─────────────────────────────────────────
  makeEnv() { // студия: софтбоксы и цветные щиты, чтобы фольге было что отражать
    const s = new THREE.Scene();
    const panel = (w, h, x, y, z, c, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;void main(){vec3 c=mix(vec3(.20,.09,.10),vec3(.46,.42,.45),smoothstep(-.5,.8,p.y));c=mix(c,vec3(.10,.04,.07),smoothstep(.28,.0,abs(p.y+.12)));gl_FragColor=vec4(c,1.);}',
    })));
    panel(9, 5, -7, 9, 9, '#fff', 9); panel(3, 12, 13, 3, 6, '#fff3e0', 8); panel(2, 10, -14, 1, 3, '#fff', 7); panel(12, 2.4, 2, 14, -3, '#fff', 8);
    panel(7, 5, 9, -7, 10, '#ff4d7a', 1.6); panel(7, 5, -9, -8, 8, '#ffb000', 1.6); panel(5, 4, 0, -2, 16, '#3b5bff', 1.2); panel(1.2, 1.2, 4, 5, 13, '#fff', 14);
    for (let i = 0; i < 46; i++) { // мелкие огни: ими искрит диско-шар
      const a = i * 2.4, y = 1 - (i + .5) / 23, r = Math.sqrt(1 - y * y), k = .5 + (i * 7 % 5) * .22;
      panel(k, k, Math.cos(a) * r * 15, y * 15, Math.sin(a) * r * 15, ['#fff', '#ffd9a0', '#ff5f9e', '#5b7bff', '#fff'][i % 5], i % 3 ? 2.5 : 9);
    }
    const p = new THREE.PMREMGenerator(this.renderer), r = p.fromScene(s, .012).texture;
    p.dispose(); return r;
  }

  async build() {
    const small = Math.min(innerWidth, innerHeight) < 600;
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: touch, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = this.scene = new THREE.Scene();
    scene.environment = this.makeEnv(); scene.environmentIntensity = 0;
    this.cam = new THREE.PerspectiveCamera(FOV, 1, .5, 80);
    this.back = makeBackdrop(COL); scene.add(this.back.flat, ...this.back.strips);

    const hero = this.hero = new THREE.Group(); scene.add(hero);
    const cake = this.cake = makeCake(clamp(CFG.candles | 0, 1, 9));
    cake.holder = new THREE.Group(); cake.group.rotation.x = TILT; cake.holder.add(cake.group); hero.add(cake.holder);
    for (const c of cake.candles) { hero.add(c.flame, c.smoke); this.tips.push(new THREE.Vector3()); }
    this.sparks = new Sparks(this.tips); scene.add(this.sparks.mesh);

    const tm = new THREE.MeshStandardMaterial({ color: '#4a1a10', roughness: .42, transparent: true });
    tm.onBeforeCompile = (s) => { // стол растворяется в темноте
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 tp;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntp=position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 tp;').replace('#include <opaque_fragment>', 'diffuseColor.a*=smoothstep(7.,2.,length(tp));\n#include <opaque_fragment>');
    };
    this.table = new THREE.Mesh(new THREE.CircleGeometry(7, 64), tm);
    this.table.receiveShadow = true; this.table.rotation.x = -Math.PI / 2; this.table.position.y = -.17;
    this.tableHolder = new THREE.Group(); this.tableHolder.rotation.x = TILT; this.tableHolder.add(this.table); hero.add(this.tableHolder);

    const fire = this.fire = new THREE.PointLight('#ff9d45', 0, 0, 1.7);
    fire.castShadow = true; fire.shadow.mapSize.set(512, 512); fire.shadow.radius = 5; fire.shadow.bias = -.004; fire.shadow.normalBias = .03;
    const sun = this.sun = new THREE.DirectionalLight('#fff4e4', 0);
    sun.position.set(-5, 9, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = .03; sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
    const fill = this.fill = new THREE.PointLight('#5a6cff', 0, 0, 1.2); fill.position.set(6, 1, -3);
    const bounce = this.bounce = new THREE.PointLight('#ffa65c', 0, 0, 1.4); // отсвет огня на боках торта
    // Свет живёт отдельно от торта: если прятать его вместе с тортом, three.js пересобирает все шейдеры прямо во время скролла
    this.rig = new THREE.Group(); this.rig.add(fire, sun, sun.target, fill, bounce); scene.add(this.rig);
    fire.shadow.autoUpdate = sun.shadow.autoUpdate = false;

    const nameText = CFG.name.trim().toUpperCase(), day = String(+CFG.date.slice(8, 10));
    await Promise.all([document.fonts.load('900 100px RubikB', nameText + day + 'Н'), document.fonts.load('40px Dela', 'Имя1')]);
    this.name = new FoilWord(nameText, ['#ffc23a', '#f6f4ff', '#3d62ff', '#ff86bd', '#ff7a2a'], 'RubikB', { strings: true }); hero.add(this.name.group);
    this.day = new FoilWord(day, ['#f01745', '#2b4dff'], 'RubikB'); scene.add(this.day.group);
    this.disco = makeDisco(); scene.add(this.disco);

    const lg = latexGeometry();
    ['#ffc61a', '#ff3d5e', '#ffffff', '#ff7a1a', '#5f86ff', '#ffc61a', '#ff3d5e', '#ffffff', '#5f86ff', '#ff7a1a'].forEach((c, i) => {
      const g = new THREE.Group(), b = new THREE.Mesh(lg, touch ? new THREE.MeshStandardMaterial({ color: c, roughness: .16, emissive: c, emissiveIntensity: .14 })
        : new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: 1, clearcoatRoughness: .05, emissive: c, emissiveIntensity: .14 }));
      const knot = new THREE.Mesh(new THREE.ConeGeometry(.09, .14, 16), b.material); knot.position.y = -1.13;
      g.add(b, knot); scene.add(g);
      const L = { g, b, x: 0, ox: 0, k: 1, u: i / 10, s: rand(.55, .95), sp: rand(.018, .034), seed: rand(0, 9), dead: 0 };
      b.userData.latex = L; this.latex.push(L);
    });
    this.conf = new Confetti(small ? 1500 : 3200, small ? 130 : 280, ['#ffc61a', '#ffffff', '#3d62ff', '#ff86bd', '#ff6a1f', '#19b36b', '#ff2d46']);
    scene.add(this.conf.mesh);

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 0 : 4 });
    this.composer = new THREE.EffectComposer(renderer, rt);
    this.composer.addPass(new THREE.RenderPass(scene, this.cam));
    this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), .55, .55, 1.05); this.composer.addPass(this.bloom);
    const size = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => size(w / 2, h / 2); // свечение размыто, полный размер ни к чему
    this.final = new THREE.ShaderPass(FinalShader); this.composer.addPass(this.final);
    this.composer.addPass(new THREE.OutputPass());
    this.fxaa = new THREE.ShaderPass(FxaaShader); this.fxaa.enabled = touch; this.composer.addPass(this.fxaa);
    this.resize(); addEventListener('resize', () => {
      // На телефоне resize прилетает от каждого движения адресной строки: холст при этом не меняется
      if (innerWidth === this.vw && ($('lvh').clientHeight || innerHeight) === this.vh) this.measure(); else this.resize();
    });
    new ResizeObserver(() => this.measure()).observe($('party'));

    // Прогреть все шейдеры, чтобы взрыв не подтормаживал
    for (const w of [this.name, this.day]) { w.launch(0, 0); w.update(.01, 0, 0, this.ptr, 0, hero.position); }
    renderer.compile(scene, this.cam); fire.shadow.needsUpdate = sun.shadow.needsUpdate = true;
    this.composer.render(); if (touch) renderer.render(scene, this.cam); // второй набор шейдеров — для прямого рендера
    this.name.reset(); this.day.reset();
  }

  // ── раскладка ──────────────────────────────────────
  resize() {
    const vw = this.vw = innerWidth, vh = this.vh = $('lvh').clientHeight || innerHeight, asp = vw / vh;
    const m = this.over = Math.round(vh * .12), ch = this.ch = vh + 2 * m; // холст с запасом сверху и снизу на быстрый скролл
    const W = this.W = H * asp, portrait = this.portrait = asp < .8, cake = this.cake;
    const pr = devicePixelRatio > 1.3 ? Math.min(devicePixelRatio, [2, 1.6, 1.4, 1.1, .9][this.quality]) : devicePixelRatio * [1, 1, 1, .8, .7][this.quality];
    this.renderer.setPixelRatio(pr); this.renderer.setSize(vw, ch); this.composer.setPixelRatio(pr); this.composer.setSize(vw, ch);
    this.cam.aspect = asp; this.cam.setViewOffset(vw, vh, 0, -m, vw, ch);
    const b = this.back.uniforms; b.res.value.set(vw * pr, ch * pr); b.off.value = m; b.dpr.value = pr;
    this.conf.mat.uniforms.view.value.set(W, H); this.final.uniforms.asp.value = vw / ch; this.fxaa.uniforms.px.value.set(1 / (vw * pr), 1 / (ch * pr));
    cake.s = Math.min(1, W * .84 / 4.4); cake.y = portrait ? -3.55 : -4.25;
    if (portrait) this.name.layout(W * .88, 3.3, 1, .2, true); else this.name.layout(Math.min(W * .84, 13.5), 3.5, 1.75, .5);
    const n = this.name.solid;
    n.forEach((l, i) => { const u = n.length > 1 ? i / (n.length - 1) * 2 - 1 : 0; l.ax = u * cake.rim * .97; l.az = -Math.sqrt(Math.max(0, cake.rim ** 2 - l.ax ** 2)); });
    this.latex.forEach((l, i) => { const u = (i * .618) % 1; l.x = (portrait ? lerp(.18, .5, u) : lerp(.06, .47, u)) * W; l.k = portrait ? .55 : 1; });
    this.measure();
  }
  measure() {
    const y = scrollY;
    this.secs.forEach((s) => { const r = s.getBoundingClientRect(); this.rects[s.id] = { top: r.top + y, h: r.height }; });
    for (const id of ['dayArt', 'ballArt']) { const r = $(id).getBoundingClientRect(); this.rects[id] = { x: r.left + r.width / 2, y: r.top + y + r.height / 2, w: r.width, h: r.height }; }
    if (this.S.act === 'party') this.underlay(); else $('stage').style.background = COL[5];
  }
  // Плоские цвета под холстом: если палец быстрее рендера, мелькнёт цвет секции, а не чернота
  underlay() {
    let a = 0; const s = this.secs.map((e, i) => { const r = this.rects[e.id], from = a; a = r.top + r.h; return `${COL[i]} ${from}px ${a}px`; });
    $('stage').style.background = `linear-gradient(${s.join(',')})`;
  }
  // Экран ↔ координаты камеры с учётом запаса холста
  ndcY(cy) { return 1 - (cy + this.over) / this.ch * 2; }
  pxY(ny) { return (1 - ny) / 2 * this.ch - this.over; }
  wx(px) { return (px / this.vw - .5) * this.W; }
  wy(py) { return (.5 - py / this.vh) * H; } // py — от верха окна
  get H() { return H; }
  seen(r, m = 200) { return r.top - this.y < this.vh + m && r.top + r.h - this.y > -m; }

  // ── управление ─────────────────────────────────────
  boom() {
    const { S, cake, conf, W } = this;
    S.dropT = S.t; S.bang = true;
    if (!reduced) { S.flash = .06; S.shake = 1; S.ab = .22; }
    this.name.launch(-7, .1);
    cake.candles.forEach((c) => { c.lit = true; c.target = .8; c.hp = 1; });
    conf.burst(0, cake.y + 2.6 * cake.s, .5, { n: conf.n > 2000 ? 900 : 380, power: 17, dy: .45 });
    [.45, .95, 1.45].forEach((d) => setTimeout(() => { if (S.act === 'party') { this.cannons(160); this.snd.pop(.5); } }, d * 1000));
  }
  cannons(n) { n *= clamp(this.W / 12, .3, 1); for (const s of [-1, 1]) this.conf.burst(s * this.W * .52, -H * .44, 1, { n, power: 19, spread: .28, dx: -s * Math.min(.55, this.W * .04), dy: .95 }); }
  rewind() {
    const { S } = this;
    Object.assign(S, { flood: 0, dropT: -1, cam: .6, light: 0, power: 0, amb: 0 });
    this.name.reset(); this.day.reset();
    this.cake.candles.forEach((c) => Object.assign(c, { lit: false, target: 0, life: 0, hp: 1, outAt: -99 }));
  }
  // Что под пальцем: буква, шар или пустота
  pick(cx, cy, reach = 0) {
    const ray = new THREE.Raycaster(); ray.setFromCamera({ x: cx / this.vw * 2 - 1, y: this.ndcY(cy) }, this.cam);
    const list = [];
    for (const w of [this.hero.visible && this.name, this.day.group.visible && this.day]) if (w) for (const l of w.solid) if (l.m.visible) list.push(l.m);
    for (const l of this.latex) if (l.g.visible) list.push(l.b);
    const hit = ray.intersectObjects(list, false)[0]?.object;
    if (hit || !reach) return hit;
    let best = null, min = reach; const v = new THREE.Vector3(); // палец толще курсора: берём ближайший шар
    for (const o of list) {
      o.getWorldPosition(v).project(this.cam);
      const l = o.userData.letter, r = (l ? l.s * Math.min(l.w, l.h) * .4 : o.userData.latex.g.scale.x * .75) / H * this.vh;
      const d = Math.hypot((v.x + 1) / 2 * this.vw - cx, this.pxY(v.y) - cy) - r;
      if (d < min) { min = d; best = o; }
    }
    return best;
  }

  // ── кадр ───────────────────────────────────────────
  frame(raw) {
    const dt = Math.min(raw, .04), { S, ptr, snd } = this, party = S.act === 'party';
    this.y = scrollY; this.renderer.domElement.style.transform = `translate3d(0,${(party ? this.y : 0) - this.over}px,0)`;
    S.t += dt; const t = S.t;
    this.tune(raw);
    const beat = snd.beat(); S.kick = party ? Math.exp(-(beat % 1) * 5) : 0;
    ptr.speed = damp(ptr.speed, 0, 6, dt);
    const life = this.blowing(dt, t);
    if (S.bang) { S.bang = false; }
    this.heroFrame(dt, t, beat, life, party);

    S.light = damp(S.light, party ? 1 - this.finale : 0, 5, dt);
    this.scene.environmentIntensity = lerp(.012, .95, S.light); this.sun.intensity = S.light * 1.25; this.fill.intensity = lerp(.35, 14, S.light);
    this.sectionsFrame(dt, t, beat, party);
    this.cameraFrame(dt, t, life, party);
    // Ниже первого экрана телефон рисует сразу на холст, без пяти полноэкранных проходов
    if (touch && party && (this.y > this.vh * .9 || S.t - S.dropT > 4.5) && !this.finale) this.renderer.render(this.scene, this.cam); else this.composer.render(dt);
  }

  tune(raw) { // подстройка качества под железо
    if (++this.frames < 50 || raw > .3) return;
    this.slow = damp(this.slow, raw, 1.2, raw);
    if (this.slow > (this.quality < 3 ? .0215 : .037) && this.quality < 4) {
      this.quality++; this.slow = 0; this.frames = 0;
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) { rt.samples = this.quality > 1 ? 0 : 2; rt.dispose(); }
      this.fxaa.enabled = this.quality > 1;
      this.resize();
    }
  }

  blowing(dt, t) {
    const { S, snd, cake } = this, lit = S.act === 'lit';
    S.swipe = damp(S.swipe, 0, 3.5, dt);
    const gust = lit ? clamp(Math.max(S.hold ? 1 : 0, S.mic, S.swipe)) : 0;
    S.wind = damp(S.wind, gust, gust > S.wind ? 7 : 4, dt);
    if (lit || S.act === 'wish') snd.breath(lit ? S.wind : 0);
    let alive = 0, sum = 0, done = 0;
    for (const c of cake.candles) {
      if (lit && c.lit) {
        if (S.wind > .4) {
          c.hp -= dt * S.wind / c.max * .85;
          if (c.hp <= 0) { c.lit = false; c.target = 0; c.outAt = t; snd.puff(); navigator.vibrate?.(18); }
        } else c.hp = Math.min(1, c.hp + dt * .5);
      }
      if (c.lit) alive++;
      done += c.lit ? 1 - c.hp : 1;
      c.life = damp(c.life, c.target * (1 - S.wind * .35 * (1.3 - c.hp)), c.target ? 6 : 16, dt); sum += c.life;
    }
    const n = cake.candles.length;
    if (lit) { $('blow').style.setProperty('--p', done / n); if (!alive) this.onAllOut(); }
    return sum / n;
  }

  heroFrame(dt, t, beat, life, party) {
    const { S, hero, cake, fire, ptr, sparks } = this, s = cake.s, tmp = this.tmp ||= new THREE.Vector3();
    // В конце страницы торт возвращается: снова темно, снова горят свечи
    const toEnd = (this.rects.end.top + this.rects.end.h - this.y) / this.vh, fin = party && toEnd < 2;
    this.finale = fin ? smooth(1.75, 1.1, toEnd) : 0;
    hero.position.y = fin ? -(toEnd - 1) * H : this.y / this.vh * H; hero.visible = fin || this.y < this.vh * 1.13; this.rig.position.copy(hero.position); this.rig.rotation.copy(hero.rotation); this.name.group.visible = !fin;
    S.power = damp(S.power, party && hero.visible && !fin ? (t - S.dropT < 7 ? 1 : .1 + (Math.floor(beat / 4) % 4 === 0 ? .5 * S.kick : 0)) : 0, 5, dt);
    sparks.mesh.visible = hero.visible && S.power > .01;
    sparks.mat.uniforms.t.value = t; sparks.mat.uniforms.power.value = S.power;
    if (!hero.visible) return;

    const L = party && !fin ? easeInOut((t - S.dropT) / 2.6) : 0, rock = L * Math.sin(t * .8) * .035, h = cake.holder, base = cake.y + .18 * s;
    hero.rotation.y = damp(hero.rotation.y, ptr.nx * .1, 3, dt); hero.rotation.x = damp(hero.rotation.x, -ptr.ny * .04, 3, dt);
    h.scale.setScalar(s * (1 + S.kick * .008));
    h.position.set(Math.sin(t * .55) * .09 * L, base + L * (.22 + Math.sin(t * 1.1) * .07), 0); h.rotation.z = rock;
    cake.group.rotation.y = 0; cake.group.rotation.set(TILT, 0, 0); cake.spin = (cake.spin || 0) + dt * (party ? .18 : .1);
    cake.group.rotateY(cake.spin);
    this.tableHolder.scale.setScalar(s); this.tableHolder.position.y = base - L * 2;
    this.table.material.opacity = 1 - smooth(0, .25, L); this.table.visible = L < .25;
    hero.updateMatrixWorld();

    const n = cake.candles.length; let fx = 0, fy = 0, fz = 0;
    cake.candles.forEach((c, i) => {
      tmp.set(0, .755, 0).applyMatrix4(c.group.matrixWorld); this.tips[i].copy(tmp); hero.worldToLocal(tmp);
      fx += tmp.x / n; fy += tmp.y / n; fz += tmp.z / n;
      c.flame.visible = c.life > .01; c.flame.position.set(tmp.x, tmp.y - .065 * s, tmp.z); c.flame.scale.set(.78 * s, .74 * s, 1);
      const u = c.flame.material.uniforms; u.t.value = t; u.life.value = c.life; u.wind.value = S.wind * S.dir * (1 + .25 * Math.sin(t * 23 + i * 2)) + rock * 3;
      c.smoke.visible = t - c.outAt < 7 && !party; c.smoke.position.copy(tmp); c.smoke.scale.set(1.7 * s, 3.4 * s, 1);
      const k = c.smoke.material.uniforms; k.t.value = t; k.age.value = t - c.outAt; k.drift.value = S.dir * .22;
      c.body.material.emissiveIntensity = c.life * .75;
    });
    const flick = .86 + .1 * Math.sin(t * 11) + .07 * Math.sin(t * 17.3 + 1) + .05 * Math.sin(t * 29);
    fire.position.set(fx + Math.sin(t * 13) * .02 + S.wind * S.dir * .25, fy + .34 * s, fz + .05);
    const glow = life * flick * s; fire.intensity = glow * lerp(17, 3, S.light) + (party ? S.power * 4 : 0);
    this.bounce.position.set(fx + 1.2, fy - .4 * s, 5.2); this.bounce.intensity = glow * 7 * (1 - S.light);
    const n3 = this.tick = (this.tick || 0) + 1; // тени меняются медленно, каждый кадр их пересчитывать незачем
    const still = Math.abs(this.y - (this.y0 || 0)) < .5; this.y0 = this.y;
    if (n3 % (this.quality > 1 ? 4 : 1) === 0 && (still || !touch)) (party && !fin ? this.sun : fire).shadow.needsUpdate = true;

    for (const l of this.name.solid) l.anchor.set(l.ax, .04, l.az).applyAxisAngle(this.xAxis ||= new THREE.Vector3(1, 0, 0), TILT).applyEuler(h.rotation).multiplyScalar(h.scale.x).add(h.position);
    if (!fin) this.name.update(dt, t, beat, ptr, S.kick, hero.position);
    this.sun.target.position.set(0, cake.y + 1.5, 0);
  }

  sectionsFrame(dt, t, beat, party) {
    const { S, rects: R, vw, vh, W, ptr, day, disco } = this, bu = this.back.uniforms, y0 = this.y;
    // число
    const dr = R.dayArt; day.group.visible = party && this.seen(R.when);
    if (day.group.visible) {
      day.group.position.set(this.wx(dr.x), this.wy(dr.y - y0), 0);
      const key = dr.w + dr.h + vh; if (day.key !== key) { day.key = key; day.layout(dr.w / vw * W * .96, dr.h / vh * H * 1.05, 0, .12); }
      if (!day.live && R.when.top - y0 < vh * .55) { day.launch(-H * .9, .16); this.snd.squeak(); }
      day.update(dt, t, beat, ptr, S.kick, day.group.position);
    }
    // диско-шар и его зайчики
    const br = R.ballArt; disco.visible = party && this.seen(R.where, 300);
    if (disco.visible) {
      const s = Math.min(br.w / vw * W, br.h / vh * H) * .46, k = easeOut(clamp(1.15 - (R.where.top - y0) / vh)), y = this.wy(br.y - y0) + (1 - k) * 3;
      disco.scale.setScalar(s); disco.position.set(this.wx(br.x), y, 0); disco.rotation.z = Math.sin(t * .7) * .03; disco.userData.spin.rotation.y = t * .42;
      disco.userData.rope.scale.y = Math.max(.01, (this.wy(R.where.top - y0 - 10) - y) / s - 1) / 14;
      bu.ball.value.set(br.x, (.5 - y / H) * vh, s / H * vh);
    }
    bu.spots.value = party ? clamp(1.1 - Math.abs((R.where.top + R.where.h / 2 - y0) / vh - .5) * 1.1) : 0;
    // латексные шары
    const pl = R.plan, pv = party && this.seen(pl);
    for (const l of this.latex) {
      if (l.dead > 0) { l.dead -= dt; l.u = 0; }
      l.g.visible = pv && l.dead <= 0; if (!l.g.visible) continue;
      l.u = (l.u + l.sp * dt * vh / pl.h * 2.2) % 1;
      const s = Math.max(.001, l.s * l.k * smooth(0, .07, l.u) * (1 - smooth(.95, 1, l.u)));
      const x = l.x + Math.sin(t * .5 + l.seed) * .3, y = this.wy(pl.top + pl.h * (1 - l.u * .93) - y0);
      l.ox = damp(l.ox, 0, 1.2, dt);
      if (ptr.on && Math.hypot(x + l.ox - ptr.x, y - ptr.y) < s * 1.3) l.ox += Math.sign(x + l.ox - ptr.x) * dt * 3;
      l.g.scale.setScalar(s * (1 + S.kick * .02)); l.g.position.set(x + l.ox, y, -1); l.g.rotation.z = Math.sin(t * .8 + l.seed) * .14 - l.ox * .2;
    }
    for (let i = 0; i < MAXB; i++) { const r = R[this.secs[i].id]; const b = bu.bounds.value[i] = party ? r.top + r.h - y0 : 1e5, st = this.back.strips[i];
      st.visible = b > -190 - this.over && b < vh + this.over + 46; st.material.uniforms.b.value = b; st.material.uniforms.fade.value = clamp(t - S.dropT - 1.6);
    }
    const inEnd = clamp(1 - (R.end.top - y0) / vh), cu = this.conf.mat.uniforms;
    S.amb = damp(S.amb, party ? lerp(y0 < vh * .5 ? 1 : .55, .12, inEnd) : 0, .8, dt);
    cu.t.value = t; cu.amb.value = clamp(S.amb); cu.scroll.value = y0 / vh * H; this.conf.mesh.visible = party;
  }

  cameraFrame(dt, t, life, party) {
    const { S, cam, cake, hero } = this, bu = this.back.uniforms, f = this.final.uniforms, tmp = this.tmp;
    S.cam = damp(S.cam, party ? 0 : S.act === 'wish' ? 1.06 : S.act === 'lit' ? 1 : .86, party ? 3.2 : 1.1, dt);
    S.shake = damp(S.shake, 0, 4, dt); S.flash = damp(S.flash, 0, 5, dt); S.ab = damp(S.ab, 0, 2.4, dt);
    const sh = reduced ? 0 : S.shake * .22, c = S.cam < .001 ? 0 : S.cam;
    cam.position.set(rand(-1, 1) * sh, lerp(0, cake.y + (this.portrait ? 2.1 : 1.95) * cake.s, c) + rand(-1, 1) * sh, lerp(D, D * (this.portrait ? .78 : .74), c));
    cam.updateMatrixWorld();
    const a = t - S.dropT;
    if (!party || a < 2 || this.finale) {
      tmp.copy(this.fire.position); hero.localToWorld(tmp).project(cam);
      bu.center.value.set(tmp.x * .5 + .5, this.pxY(tmp.y) / this.vh); f.center.value.set(tmp.x * .5 + .5, tmp.y * .5 + .5);
    }
    S.flood = !party ? 0 : a > 2 ? 9 : Math.pow(clamp(a / 1.1), 1.6) * 3 + .02;
    bu.flood.value = S.flood; bu.t.value = t; bu.pulse.value = S.kick; bu.glow.value = party ? this.finale * life : life;
    f.t.value = t % 10; f.vig.value = lerp(1, touch ? 0 : .12, S.light); f.flash.value = S.flash; f.ab.value = S.ab > .01 ? S.ab : 0; f.shock.value = reduced || !party || a > 1.2 ? 0 : a;
    this.bloom.enabled = this.quality < 2 || !party || this.y < this.vh * .6 || this.finale > 0; // ниже первого экрана светиться нечему
    this.bloom.strength = lerp(.5, touch ? .16 * (1 - smooth(2.5, 4.4, a)) : .16, S.light); this.bloom.threshold = lerp(1.05, 2.2, S.light);
  }
}

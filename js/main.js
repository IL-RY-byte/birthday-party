// Режиссура: темнота → свечи → желание → взрыв → вечеринка.
import CFG from '../config.js';
import { clamp, damp, rand, reduced } from './util.js';
import { Stage, COL } from './stage.js';
import { Sound, listenBlow } from './audio.js';

const $ = (id) => document.getElementById(id), body = document.body;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const params = new URLSearchParams(location.search);
const guest = (params.get('to') || '').trim().slice(0, 40);
const snd = new Sound();
const stage = new Stage(snd), { S, ptr } = stage;
let gl = true;

// ═════════ Тексты ═════════
const MON = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const DOW = ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', 'п’ятниця', 'субота'];
const [, Y, Mo, Da, HH, MM] = CFG.date.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/);
const day = String(+Da), month = MON[Mo - 1], time = `${HH}:${MM}`, dow = DOW[new Date(Date.UTC(+Y, Mo - 1, +Da)).getUTCDay()];
const start = new Date(CFG.date), end = new Date(+start + CFG.hours * 36e5);
const place = CFG.place, where = [place.name, place.address].filter(Boolean);
const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
const put = (id, text) => { if (text) $(id).textContent = text; else $(id).hidden = true; };
const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };

put('heroTop', guest ? `Іменне запрошення: ${guest}` : 'Запрошую тебе на свято');
put('heroWhen', `${day} ${month}\n${time}`);
$('dayArt').dataset.day = day; $('who').textContent = CFG.name;
put('month', month);
put('weekday', `${dow[0].toUpperCase() + dow.slice(1)}, починаємо о ${time}`);
put('placeName', place.name || 'Місце скажу пізніше'); put('placeAddr', place.address); put('placeHint', place.hint);
if (place.map || place.address) $('map').href = place.map || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.address)}`; else $('map').hidden = true;
for (const p of CFG.program) { const li = document.createElement('li'); if (p.time) li.append(el('time', p.time)); else li.className = 'solo'; li.append(el('strong', p.title)); if (p.note) li.append(el('span', p.note)); $('program').append(li); }
for (const n of CFG.notes) { const d = document.createElement('div'); d.append(el('h3', n.title), el('p', n.text)); $('notes').append(d); }
if (!CFG.program.length) document.querySelector('#plan h2').textContent = 'Що важливо знати';
put('tGuest', guest || 'Для тебе'); put('tDate', `${day} ${month}\n${dow}, ${time}`); put('tPlace', where.join('\n'));

function countdown() {
  const s = Math.floor((start - Date.now()) / 1000);
  if (s <= 0) { $('count').hidden = true; $('weekday').textContent = Date.now() < end ? 'Свято вже триває, приїжджай скоріше' : 'Свято вже минуло. Дякую всім, хто був'; return; }
  const v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  const L = [['день', 'дні', 'днів'], ['година', 'години', 'годин'], ['хвилина', 'хвилини', 'хвилин'], ['секунда', 'секунди', 'секунд']];
  ['cd', 'ch', 'cm', 'cs'].forEach((id, i) => { $(id).textContent = v[i]; $(id + 'l').textContent = plural(v[i], ...L[i]); });
}
countdown(); setInterval(countdown, 1000);

// ═════════ Акты ═════════
const act = (a) => { S.act = a; body.dataset.act = a; };
const theme = (c) => { document.querySelector('meta[name=theme-color]').content = c; };
let sayId = 0;
async function say(text) { // фраза проявляется из дыма по буквам
  const p = $('say'), id = ++sayId;
  if (p.childNodes.length) { p.classList.add('gone'); await wait(.75); if (id !== sayId) return; }
  p.classList.remove('gone'); p.textContent = ''; p.setAttribute('aria-label', text);
  let i = 0;
  text.split(' ').forEach((w, k) => {
    if (k) p.append(' ');
    const s = document.createElement('span'); s.style.whiteSpace = 'nowrap'; s.ariaHidden = 'true';
    [...w].forEach((c) => { const b = el('b', c); b.style.setProperty('--i', i++); s.append(b); });
    p.append(s);
  });
}

function gate() {
  act('gate'); theme(COL[5]);
  say('Тут темно. Запали свічки');
  $('light').hidden = false; $('blowbox').hidden = true; $('hint').textContent = `${guest ? `Іменне запрошення: ${guest}. ` : ''}Зі звуком набагато краще`;
}

async function light() {
  if (S.act !== 'gate') return;
  act('lighting'); $('light').hidden = true; $('hint').textContent = '';
  snd.start(); snd.match(); say('');
  const still = () => S.act === 'lighting';
  await wait(.45);
  for (const [i, c] of stage.cake.candles.entries()) { if (!still()) return; c.hp = 1; c.lit = true; c.target = 1; snd.ignite(i); await wait(.24); }
  if (!still()) return;
  snd.box(); await wait(.7); if (!still()) return;
  act('lit'); say('Загадай бажання й задуй');
  $('blowbox').hidden = false; $('mic').hidden = !navigator.mediaDevices?.getUserMedia;
}

let stopMic = null;
const micOff = () => { stopMic?.(); stopMic = null; S.mic = 0; };

async function wish() {
  act('wish'); S.hold = false; micOff(); $('blowbox').hidden = true; $('hint').textContent = ''; snd.stopBox(); snd.breath(0);
  const still = () => S.act === 'wish';
  await wait(.9); if (!still()) return;
  say('Взагалі-то бажання вголос не кажуть'); await wait(3.4); if (!still()) return;
  say('Але моє здійсниться тільки з тобою'); await wait(2.5); if (!still()) return;
  snd.riser(1.97);
  const t0 = performance.now();
  (function rise() { // всё начинает дрожать
    if (!still()) return; const k = (performance.now() - t0) / 1970;
    if (!reduced) { S.shake = Math.max(S.shake, k * k * .16); S.ab = k * k * .25; }
    if (k < 1) requestAnimationFrame(rise);
  })();
  await wait(1.5); if (!still()) return;
  $('say').classList.add('gone'); await wait(.47); if (still()) drop();
}
stage.onAllOut = wish;

function drop() {
  if (S.act === 'party') return;
  sayId++; micOff(); act('party'); theme(COL[0]);
  $('party').inert = false; scrollTo(0, 0); stage.measure(); snd.breath(0);
  navigator.vibrate?.([60, 40, 120]);
  snd.drop(); stage.boom(); setTimeout(() => { if (S.act === 'party') $('say').textContent = ''; }, 400);
}

function again() {
  scrollTo({ top: 0, behavior: 'instant' }); $('party').inert = true; snd.quiet(); stage.rewind(); $('say').textContent = ''; gate();
}

// ═════════ Управление ═════════
$('light').onclick = light; $('again').onclick = () => (gl ? again() : scrollTo(0, 0));
$('skip').onclick = () => { snd.start(); drop(); };
const blow = $('blow');
const release = () => { S.hold = false; };
blow.addEventListener('pointerdown', (e) => { blow.setPointerCapture(e.pointerId); S.hold = true; });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) blow.addEventListener(n, release);
blow.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (S.act !== 'lit' || (e.code !== 'Space' && e.code !== 'Enter')) return;
  const f = document.activeElement; if (f === $('mic') || f === $('skip') || f === $('sound')) return;
  e.preventDefault(); S.hold = true;
});
addEventListener('keyup', release); addEventListener('blur', release);

$('mic').onclick = async () => {
  try {
    stopMic = await listenBlow((v) => { S.mic = v; });
    if (S.act !== 'lit') { micOff(); return; }
    $('mic').hidden = true; $('hint').textContent = 'Слухаю. Дми просто в мікрофон';
  } catch { $('mic').hidden = true; $('hint').textContent = 'Мікрофон недоступний. Затисни кнопку, це теж працює'; }
};
$('sound').onclick = () => {
  const on = $('sound').getAttribute('aria-pressed') !== 'true';
  $('sound').setAttribute('aria-pressed', on); snd.mute(!on);
  if (on && S.act === 'party' && !snd.ctx) { snd.start(); snd.drop(); }
};
document.addEventListener('visibilitychange', () => snd.suspend(document.hidden));
// Открыли сразу #party: звук включится с первого касания
addEventListener('pointerdown', () => { if (S.act === 'party' && !snd.ctx && !snd.muted) { snd.start(); snd.drop(); } });

addEventListener('pointermove', (e) => {
  if (!stage.W) return;
  const x = stage.wx(e.clientX), y = stage.wy(e.clientY), v = Math.hypot(x - ptr.x, y - ptr.y);
  if (ptr.on) {
    ptr.speed = Math.min(12, ptr.speed + v * 1.5);
    if (S.act === 'lit' && v < 5) { S.swipe = Math.min(1, S.swipe + v * .09); if (Math.abs(x - ptr.x) > .02) S.dir = damp(S.dir, Math.sign(x - ptr.x), 8, .03); }
  }
  Object.assign(ptr, { x, y, nx: e.clientX / stage.vw * 2 - 1, ny: 1 - e.clientY / stage.vh * 2, on: true });
}, { passive: true });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (e.pointerType !== 'mouse') ptr.on = false; });
document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; });

// Тык по шару — хлопок, тык в пустоту — щепотка конфетти
// Ловим касание сами: Safari на iPhone не шлёт click с обычных блоков
let pops = 0, tap = null;
addEventListener('pointerdown', (e) => { tap = e.isPrimary && !e.target.closest?.('a,button,.ticket') ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
addEventListener('pointercancel', () => { tap = null; }); // палец начал скроллить
addEventListener('pointerup', (e) => {
  const p = tap; tap = null;
  if (!p || S.act !== 'party' || !gl || e.timeStamp - p.t > 600 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 14) return;
  const x = stage.wx(e.clientX), y = stage.wy(e.clientY), o = stage.pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 0 : 26);
  if (!o) { stage.conf.burst(x, y, .5, { n: 40, power: 5, dy: .5 }); return; }
  snd.pop(); navigator.vibrate?.(25); stage.conf.burst(x, y, .6, { n: 160, power: 9, dy: .3 });
  if (o.userData.letter) { o.userData.word.pop(o.userData.letter); setTimeout(() => snd.squeak(), 1150); return; }
  o.userData.latex.dead = rand(1, 2.5); pops++;
  $('pops').textContent = `${plural(pops, 'Лопнула', 'Лопнуло', 'Лопнуло')} ${pops} ${plural(pops, 'кулька', 'кульки', 'кульок')}`;
});

// ═════════ Билет ═════════
const tk = $('ticket'), stub = $('stub');
let torn = false, drag = null, moved = false;
tk.classList.add('idle');
tk.addEventListener('pointermove', (e) => {
  const r = tk.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  tk.style.setProperty('--fx', x * 100 + '%'); tk.style.setProperty('--fy', y * 100 + '%'); tk.style.setProperty('--fa', (x - .5) * 40 + 'deg');
});
const vertical = () => getComputedStyle(tk).flexDirection === 'column';
stub.addEventListener('pointerdown', (e) => { if (torn) return; moved = false; drag = { x: e.clientX, y: e.clientY }; stub.setPointerCapture(e.pointerId); tk.classList.remove('idle'); });
stub.addEventListener('pointermove', (e) => {
  if (!drag || torn) return;
  const v = vertical(), d = Math.max(0, v ? e.clientY - drag.y : e.clientX - drag.x);
  if (d > 6) moved = true;
  stub.style.transform = `translate(${v ? 0 : d * .12}px,${v ? d * .12 : 0}px) rotate(${Math.min(d * .13, 17)}deg)`;
  if (d > 120) tear();
});
for (const n of ['pointerup', 'pointercancel']) stub.addEventListener(n, () => {
  if (!drag || torn) return;
  drag = null; if (moved) stub.animate([{ transform: stub.style.transform }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.8,.4,1)' });
  stub.style.transform = '';
});
stub.addEventListener('click', () => { if (!moved) tear(); moved = false; });

function tear() {
  if (torn) return;
  torn = true; drag = null; snd.rip(); navigator.vibrate?.([15, 20, 15, 20, 30]); tk.classList.remove('idle'); tk.classList.add('torn');
  stub.animate([
    { transform: stub.style.transform || 'none' },
    { transform: 'translate(70px,-40px) rotate(28deg)', offset: .25, easing: 'cubic-bezier(.5,0,.9,.6)' },
    { transform: `translate(130px,${innerHeight}px) rotate(160deg)` },
  ], { duration: reduced ? 10 : 1300, fill: 'forwards' }).onfinish = () => { stub.style.visibility = 'hidden'; };
  stub.disabled = true; $('rsvpTitle').textContent = 'Ура! Тепер скажи про це мені'; $('after').hidden = false; $('no').hidden = true;
  setTimeout(() => {
    snd.tada(); if (!gl) return;
    const r = tk.getBoundingClientRect();
    stage.conf.burst(0, stage.wy(r.top + r.height / 2), 1, { n: stage.portrait ? 200 : 500, power: 15, dy: .5 }); stage.cannons(260); S.shake = .35;
  }, 180);
}

const hi = `Привіт! ${guest ? `Це ${guest}. ` : ''}`;
const yes = `${hi}Я прийду на твій день народження ${day} ${month}!`, no = `${hi}Дякую за запрошення на ${day} ${month}, але прийти не зможу.`;
const link = (t) => {
  const { telegram: tg, whatsapp: wa } = CFG.contact, q = encodeURIComponent(t);
  return tg ? `https://t.me/${tg.replace('@', '')}?text=${q}` : wa ? `https://wa.me/${wa.replace(/\D/g, '')}?text=${q}` : '';
};
async function send(t) {
  const u = link(t); if (u) { open(u, '_blank', 'noopener'); return; }
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ text: t }); return; }
    await navigator.clipboard.writeText(t); $('status').textContent = 'Текст відповіді скопійовано. Встав його в повідомлення мені';
  } catch (e) { if (e.name !== 'AbortError') $('status').textContent = `Напиши мені: «${t}»`; }
}
$('answer').onclick = () => send(yes);
$('no').onclick = () => send(no);
$('cal').onclick = () => {
  const f = (d) => d.toISOString().replace(/[-:]|\.\d+/g, ''), q = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//birthday-party//UK', 'BEGIN:VEVENT', `UID:${f(start)}@birthday-party`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:${q(`День народження: ${CFG.name}`)}`, `LOCATION:${q(where.join(', '))}`, 'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', 'DESCRIPTION:Скоро свято', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' })); a.download = 'birthday.ics'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); $('status').textContent = 'Файл для календаря завантажено, відкрий його';
};

// ═════════ Старт ═════════
history.scrollRestoration = 'manual';
stage.build().then(() => {
  let last = performance.now();
  requestAnimationFrame(function loop(now) { requestAnimationFrame(loop); const d = clamp((now - last) / 1000, 0, 1); last = now; stage.frame(d); });
  if (location.hash === '#party') drop(); else gate();
}).catch((e) => { // нет WebGL — показываем праздник без 3D
  console.error(e); gl = false; body.classList.add('nogl'); act('party'); $('party').inert = false;
});
if (params.has('debug')) window.__card = stage;

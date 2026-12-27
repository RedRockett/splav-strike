// A live copy of someone else's lane: for friends who joined by link, and for the phone's own lane view.
import { makeView } from './view.js';
import { connect, baseUrl } from './net.js';
const $ = id => document.getElementById(id);

// Draws whatever the big screen sends. feed(state) with the screen's latest state.
export function mirror(canvas, { onResult, onHit } = {}) {
  const view = makeView(canvas), { ball, pins, bar } = view; let S = null, V = null, seen, hits = 0, sw = 0, clock = 0, prev = 0, key = ''; const aim = { x: 0, a: 0 };
  bar.visible = ball.visible = false; for (const p of pins) p.visible = false;
  const ok = a => Array.isArray(a) && a.length === 7 && a.every(Number.isFinite);
  const move = (m, a, k) => { if (!ok(a)) { m.visible = false; return; } const jump = !m.visible || Math.abs(m.position.z - a[2]) > 3; m.visible = true; const f = jump ? 1 : k; m.position.x += (a[0] - m.position.x) * f; m.position.y += (a[1] - m.position.y) * f; m.position.z += (a[2] - m.position.z) * f; const q = m.quaternion, s = q.x * a[3] + q.y * a[4] + q.z * a[5] + q.w * a[6] < 0 ? -1 : 1; q.set(q.x + (s * a[3] - q.x) * f, q.y + (s * a[4] - q.y) * f, q.z + (s * a[5] - q.z) * f, q.w + (s * a[6] - q.w) * f).normalize(); };
  view.gl.setAnimationLoop(now => {
    const dt = Math.min((now - prev) / 1000 || 0, 0.05); prev = now; if (!S) { view.draw(dt, { phase: 'lobby', aim, sw: 0, bz: 0, clock: 0 }); return; }
    const phase = S.phase === 'paused' || S.phase === 'away' ? 'aim' : S.phase, k = 1 - Math.exp(-dt * 16); clock += dt;
    if (V) { aim.x += ((+V.x || 0) - aim.x) * k; aim.a += ((+V.a || 0) - aim.a) * k; sw += ((+V.w || 0) - sw) * k; if (Math.abs(clock - V.c) > 0.3) clock = +V.c || 0; move(ball, V.b, k); pins.forEach((p, i) => move(p, V.n?.[i], k)); bar.visible = !!V.r; if (V.r) bar.position.set(0, +V.r[0] || 0, +V.r[1] || 0); }
    view.draw(dt, { phase, aim, sw, hold: V?.h, bz: ball.position.z, clock, cur: +S.cur || 0, ranks: Array.isArray(S.ranks) ? S.ranks : null });
  });
  return {
    view,
    feed(state) {
      const s = state?.s; if (!s || !Array.isArray(s.players)) { S = null; return; } S = s; V = state.v || V;
      if (V && V.k !== hits) { if (V.k > hits) onHit?.(Math.min(4, V.k - hits)); hits = V.k; }
      const k = [s.time, s.guide, s.bumpers, s.ducks].join(); if (k !== key) { key = k; view.settings({ time: ['dusk', 'day', 'night'].includes(s.time) ? s.time : 'dusk', guide: s.guide, bumpers: !!s.bumpers, ducks: s.ducks !== false }); }
      view.setCrew(s.players.slice(0, 4).map(p => p.look)); const p = s.players[s.cur | 0]; if (p) view.ballColor(p.look, s.cur | 0);
      if (s.last?.id !== seen) { if (seen !== undefined && s.last) { view.react(s.last.kind === 'good' ? 'good' : s.last.kind === 'bad' ? 'bad' : ''); onResult?.(s.last); } seen = s.last?.id || ''; }
    },
    stop() { view.stop(); view.gl.dispose(); view.gl.forceContextLoss(); },
  };
}
export const newestScreen = peers => peers.map(p => p.state).filter(p => p?.role === 'screen' && p.s).sort((a, b) => (+b.boot || 0) - (+a.boot || 0))[0];

export async function startWatch(code) {
  const { cards, banner, qr } = await import('./hud.js'), { makeSound } = await import('./sound.js');
  document.body.className = 'screen watch'; $('screen').hidden = false; $('hint').textContent = 'Looking for the lane…'; const snd = makeSound(); addEventListener('pointerdown', () => snd.wake()); addEventListener('keydown', () => snd.wake());
  const m = mirror($('gl'), { onResult(l) { banner(String(l.text).slice(0, 40), !!l.big); if (l.kind === 'good') snd.cheer(); if (l.kind === 'bad') snd.sad(); }, onHit(n) { for (let i = 0; i < n; i++) snd.hit('pin', 4, 0); } });
  for (const e of document.querySelectorAll('.code')) e.textContent = code.toUpperCase(); qr(await baseUrl() + '#pad-' + code);
  $('pop').hidden = false; $('phones').onclick = () => { $('pop').hidden = !$('pop').hidden; }; $('mute').onclick = () => { snd.wake(); $('mute').textContent = snd.toggle() ? 'Sound on' : 'Sound off'; }; $('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {});
  let phase = '';
  const net = await connect(code, peers => {
    const st = newestScreen(peers); m.feed(st); const s = st?.s; if (!s) { $('hint').textContent = 'Looking for the lane. The host needs the game open.'; $('cards').hidden = true; return; }
    if (s.phase !== phase) { if (phase === 'lobby') $('pop').hidden = true; phase = s.phase; }
    if (phase === 'lobby') { $('cards').hidden = true; $('hint').textContent = 'You’re at the lane. Scan the code with your phone to bowl too.'; return; }
    cards(s.players.slice(0, 4).map(p => ({ n: String(p.n), card: Array.isArray(p.card) ? p.card.map(f => (Array.isArray(f) ? f.map(Number) : [])) : [] })), s.f, phase === 'over' ? -1 : s.cur, s.N === 3 || s.N === 5 ? s.N : 10);
    const u = s.up && s.players[s.up.i]; $('hint').textContent = phase === 'paused' ? 'The host paused the game.' : phase === 'away' ? 'The host’s game is in the background.' : phase === 'aim' && u ? u.n + ' is up' : phase === 'over' ? 'Final scores' : '';
  }, st => { $('link').textContent = st; if (st === 'none') $('hint').textContent = 'Can’t connect from here. Sign in with an account that can open this page.'; if (st === 'full') $('hint').textContent = 'This lane is full.'; });
  net.set({ role: 'watch' }); window.splavWatch = m;
}

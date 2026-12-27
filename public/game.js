// The big screen: match rules, throws, keyboard, menu. It runs the physics and streams the lane to friends elsewhere.
import { Alley, LANE } from './physics.js';
import { frameDone, needsRack, marks, current } from './score.js';
import { connect, baseUrl, advertise } from './net.js';
import { makeView, COLORS } from './view.js';
import { makeSound } from './sound.js';
import { cards, banner, qr } from './hud.js';
import { invites } from './invite.js';
import { SCREEN, load, save, panel } from './settings.js';
import { cleanLook, randomLook, mountEditor } from './characters.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, r3 = v => Math.round(v * 1000) / 1000;
const sess = { get(k) { try { return JSON.parse(sessionStorage.getItem('splav.' + k)); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem('splav.' + k, JSON.stringify(v)); } catch { /* fine */ } } };

export async function startScreen() {
  document.body.className = 'screen'; $('screen').hidden = false;
  let hits = 0;
  const view = makeView($('gl')), snd = makeSound(), alley = new Alley((kind, v, x) => { hits++; snd.hit(kind, v, x); });
  const { ball, pins, bar } = view, cfg = load(SCREEN, 'screen'), boot = Date.now();
  let me; try { me = JSON.parse(localStorage.getItem('splav.kb')) || {}; } catch { me = {}; } me = { n: String(me.n || 'You').slice(0, 12), look: me.look ? cleanLook(me.look) : randomLook() };

  let code = sess.get('code'); if (!code) { code = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.random() * 31 | 0]).join(''); sess.set('code', code); }
  let M = null, phase = 'lobby', turnId = '', last = null, clock = 0, aim = { x: 0, a: 0 }, hold = false, swing = 0, sw = 0, spinKey = 0, power = -1, plan = null, pending = null, goal = null, thrower = 0;
  let pads = [], watchers = 0, seen = {}, wasUp = [], paused = false, lastPeers = [], left = 0, net = { set() {} };
  const up = () => M.players[M.cur], card = () => up().card, frame = () => card()[M.f];

  // wob: how much of the arm's wobble counts. help: how much of the straightening help still works. pace: speed of the keyboard power bar
  const LEVEL = { easy: { wob: 0, help: 1, pace: 2.6, slip: 0, line: 'full' }, medium: { wob: 0.6, help: 0.7, pace: 3.3, slip: 0.12, line: 'short' }, hard: { wob: 1.1, help: 0.3, pace: 4.2, slip: 0.28, line: 'off' } };
  const lvl = () => LEVEL[cfg.level];
  function apply() {
    cfg.guide = cfg.line === 'auto' ? lvl().line : cfg.line;
    for (const b of $('level').children) b.setAttribute('aria-pressed', b.dataset.v === cfg.level);
    save('screen', cfg); view.settings(cfg); snd.set(cfg);
    alley.tune({ level: cfg.level, weight: cfg.weight / 100, oil: cfg.oil / 100, lively: cfg.lively / 100, bumpers: cfg.bumpers });
    if (phase === 'lobby') lobby(); else hud(); say();
  }

  // ---- match -----------------------------------------------------------------
  function roster() {
    const l = pads.flatMap(p => (Array.isArray(p.names) ? p.names : []).slice(0, 4).map((n, i) => ({ pid: p.pid, n: String(n).slice(0, 12) || 'Player', look: cleanLook(p.looks?.[i]) })));
    if (cfg.kb || !l.length) l.push({ pid: 'keys', n: me.n, look: me.look });
    return l.slice(0, 4);
  }
  function start() {
    let l = roster();
    if (M && phase === 'over' && cfg.order !== 'same') { // winner or last place goes first
      const s = M.players.map(p => current(p.card, M.N)), w = M.players[s.indexOf(cfg.order === 'win' ? Math.max(...s) : Math.min(...s))], i = l.findIndex(p => p.pid === w.pid && p.n === w.n);
      if (i > 0) l = [...l.slice(i), ...l.slice(0, i)];
    }
    M = { N: cfg.frames, f: 0, cur: 0, players: l.map(p => ({ ...p, card: [] })) };
    last = null; $('over').hidden = true; alley.rack(); snd.wake(); nextTurn();
  }
  function nextTurn(again) {
    card()[M.f] ||= []; phase = 'aim'; clock = 0; turnId = Math.random().toString(36).slice(2, 9); thrower = M.cur; left = cfg.limit;
    goal = null; if (!frame().length && !again) aim = { x: 0, a: 0 };
    hold = false; swing = 0; power = -1; spinKey = 0; alley.stow(); view.setCrew(M.players.map(p => p.look)); view.ballColor(up().look, M.cur);
    sess.set('match', M); hud(); say();
  }
  // v 0..1 power, da degrees off the aim line, spin -1..1, loft 0..1
  function roll({ v, da = 0, spin = 0, loft = 0 }) {
    if (phase !== 'aim' || paused) return;
    // the bowler always finishes a visible swing first; launch() then lets the ball go
    phase = 'throw'; clock = 0; hold = false; power = -1; $('meter').hidden = true; pending = { v, da, spin, loft, from: sw, wind: sw > -0.7 ? 0.27 : 0 }; snd.wake(); hud(); say();
  }
  function launch() {
    const { v, da, spin, loft } = pending; pending = null; phase = 'roll'; clock = 0;
    alley.throwBall({ x: aim.x, angle: aim.a + da, speed: (5.4 + v * 5.6) * cfg.speed / 100, spin: clamp(spin, -1.6, 1.6), loft: cfg.loft ? loft : 0 }); snd.wake(); if (loft < 0.05) snd.roll(1); hud(); say();
  }
  // A phone sends what the arm did; this turns it into a throw.
  function fromPhone(s) {
    if (goal) aim = goal; // throw from exactly where the phone aimed
    const pk = num(s.pk) * cfg.str / 100, e = num(s.e, -40), tw = clamp(num(s.tw), -1.5, 1.5);
    if (s.back && cfg.back) { phase = 'oops'; clock = 0; hold = false; last = { id: turnId, pid: up().pid, text: 'Oops, behind you!', kind: 'bad' }; banner(last.text); view.hopDucks(); snd.wake(); snd.sad(); hud(); say(); return; }
    const early = clamp((-50 - e) / 40, 0, 1), late = clamp((e - 25) / 60, 0, 1); // let go early: more spin. Let go late: straighter and higher
    roll({ v: clamp((pk - 130) / 480, 0, 1), da: (clamp(num(s.da), -1.5, 1.5) + clamp(num(s.dr) / 14, -1, 1) * lvl().wob) * (1 - cfg.assist / 100 * lvl().help), spin: (cfg.level === 'easy' ? tw : clamp(num(s.rt, tw), -1.5, 1.5)) * (cfg.curve / 100) * (1 + early * 0.5) * (1 - late * 0.5), loft: s.flick ? 0 : late * clamp(pk / 350, 0.3, 1) });
  }
  const streak = c => { let n = 0; for (const r of c.flat().reverse()) { if (r !== 10) break; n++; } return n; };
  function finishRoll() {
    const n = alley.count().length, f = frame(); f.push(n);
    const m = marks(f, M.f, M.N).pop(), all = m === 'X' || m === '/', run = m === 'X' ? streak(card()) : 0;
    const text = m === 'X' ? (run > 1 ? run + ' strikes in a row!' : 'Strike!') : m === '/' ? 'Spare!' : alley.gutter && !n ? 'Gutter' : n ? n + (n === 1 ? ' pin' : ' pins') : 'Missed';
    last = { id: turnId, pid: up().pid, text, big: all, kind: all ? 'good' : n ? '' : 'bad' };
    banner(text, all); view.react(last.kind); if (all) snd.cheer(); else if (!n) snd.sad();
    wasUp = alley.standing.map((s, i) => s && { x: alley.pins[i].position.x, z: alley.pins[i].position.z });
    plan = { rack: needsRack(f, M.f, M.N), racked: false }; thrower = M.cur;
    if (frameDone(f, M.f, M.N) && ++M.cur === M.players.length) { M.cur = 0; M.f++; }
    phase = 'sweep'; clock = 0; snd.roll(0); hud(); say();
  }
  const ranks = () => { const s = M.players.map(p => current(p.card, M.N)); return s.map(v => s.filter(w => w > v).length); };
  function afterSweep() {
    if (M.f < M.N) return nextTurn();
    phase = 'over'; clock = 0; sess.set('match', null);
    const best = Math.max(...M.players.map(p => current(p.card, M.N))), w = M.players.filter(p => current(p.card, M.N) === best);
    $('otitle').textContent = M.players.length === 1 ? 'You scored ' + best : w.length > 1 ? 'A tie at ' + best : w[0].n + ' wins with ' + best;
    banner(''); snd.cheer(); view.react('good'); hud(); say();
  }

  // ---- phones and friends ---------------------------------------------------------
  function say() {
    net.set({ role: 'screen', boot, s: {
      phase: document.hidden && phase !== 'lobby' && phase !== 'over' ? 'away' : paused ? 'paused' : phase, turn: turnId, fresh: !!M && phase === 'aim' && !frame().length, last, str: cfg.str, f: M?.f, N: M?.N, cur: thrower, time: cfg.time, guide: cfg.guide, bumpers: cfg.bumpers, ducks: cfg.ducks,
      up: M && (phase === 'aim' || phase === 'throw' || phase === 'roll' || phase === 'oops') ? { pid: up().pid, i: M.cur } : null, ranks: phase === 'over' ? ranks() : null,
      players: M ? M.players.map(p => ({ n: p.n, look: p.look, card: p.card, t: current(p.card, M.N) })) : roster().map(p => ({ n: p.n, look: p.look, card: [], t: 0 })) } });
  }
  let streamT = 0;
  function stream(dt) { // live positions, only while someone is watching from another device
    if (!watchers || (streamT += dt) < 0.066) return; streamT = 0;
    const o = m => m.visible ? [r3(m.position.x), r3(m.position.y), r3(m.position.z), r3(m.quaternion.x), r3(m.quaternion.y), r3(m.quaternion.z), r3(m.quaternion.w)] : 0;
    net.set({ v: { c: r3(clock), x: r3(aim.x), a: r3(aim.a), w: r3(sw), h: hold || power >= 0, b: o(ball), n: pins.map(o), r: bar.visible ? [r3(bar.position.y), r3(bar.position.z)] : 0, k: hits } });
  }
  function onPeers(peers) {
    lastPeers = peers;
    // a refreshed or re-scanned phone can leave its old connection behind for a while: only the newest one counts
    const newest = new Map(); watchers = 0;
    for (const { state: s } of peers) {
      if (s?.role === 'watch' || s?.lane) watchers++;
      if (s && s.role === 'pad' && typeof s.pid === 'string' && !(num(newest.get(s.pid)?.boot) > num(s.boot))) newest.set(s.pid, s);
    }
    pads = [...newest.values()];
    for (const p of pads) {
      if (p.start && seen[p.pid] !== undefined && seen[p.pid] !== p.start && (phase === 'lobby' || phase === 'over')) { seen[p.pid] = p.start; start(); }
      seen[p.pid] = p.start || '';
      const k = p.pid + '/quit'; // a phone chose Back to lobby
      if (p.quit && seen[k] !== undefined && seen[k] !== p.quit && phase !== 'lobby') { seen[k] = p.quit; toLobby(); }
      seen[k] = p.quit || '';
    }
    const p = M && phase === 'aim' && pads.find(q => q.pid === up().pid);
    if (p) {
      if (p.aim?.turn === turnId) goal = { x: clamp(num(p.aim.x), -0.4, 0.4), a: clamp(num(p.aim.a), -2.4, 2.4) };
      hold = !!p.hold; swing = clamp(num(p.swing), -100, 100);
      if (p.shot?.turn === turnId && !paused) fromPhone(p.shot);
    }
    if (phase === 'lobby') lobby(); else hud();
  }
  let crewKey = '';
  const linkP = baseUrl().then(b => { qr(b + '#pad-' + code); for (const e of document.querySelectorAll('.join')) e.textContent = b.replace(/^https?:\/\//, '').replace(/\/$/, ''); return b; });
  invites($('invites'), code);
  for (const e of document.querySelectorAll('.code')) e.textContent = code.toUpperCase();
  connect(code, onPeers, st => { $('link').textContent = st === 'none' ? 'Phones can’t connect in this view. You can still play with the keyboard.' : st === 'off' ? 'Reconnecting to phones…' : ''; }).then(n => { net = n; say(); });
  advertise(code);

  // ---- overlay --------------------------------------------------------------------
  function lobby() {
    $('lobby').hidden = false; $('menub').hidden = true; $('cards').hidden = true; $('over').hidden = true;
    const l = roster(), key = JSON.stringify(l) + pads.length; if (key === crewKey) return; crewKey = key;
    view.setCrew(l.map(p => p.look)); say();
    $('crew').replaceChildren(...[0, 1, 2, 3].map(i => { const li = document.createElement('li'); li.textContent = l[i] ? l[i].n + (l[i].pid === 'keys' ? ' (keyboard)' : '') : 'Open spot'; li.style.setProperty('--c', COLORS[i]); li.className = l[i] ? 'in' : ''; return li; }));
    $('editme').hidden = !l.some(p => p.pid === 'keys'); $('start').textContent = pads.length ? 'Start the game' : 'Play with the keyboard';
  }
  function hud() {
    if (!M) return;
    $('lobby').hidden = true; $('menub').hidden = false; $('over').hidden = phase !== 'over'; cards(M.players, M.f, phase === 'over' ? -1 : M.cur, M.N);
    let h = '';
    if (phase === 'aim' && cfg.hints) {
      const p = up(), on = pads.some(q => q.pid === p.pid);
      h = p.pid === 'keys' ? 'Move ← →   Aim A D   Hold space for power, then let go. Tap ← or → while holding to curve, W to loft.' : on ? `${p.n}: hold the ball on your phone, swing, let go` : `${p.n}’s phone is away. Rejoin with code ${code.toUpperCase()}, or bowl with the keyboard: ← → A D space`;
    }
    if ($('hint').textContent !== h) $('hint').textContent = h;
  }
  $('level').onclick = e => { const b = e.target.closest('button'); if (b) { cfg.level = b.dataset.v; apply(); } };
  $('start').onclick = $('again').onclick = () => { snd.wake(); start(); };
  $('phones').onclick = () => { $('pop').hidden = !$('pop').hidden; };
  $('mute').onclick = () => { snd.wake(); $('mute').textContent = snd.toggle() ? 'Sound on' : 'Sound off'; };
  $('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {});

  // ---- menu, settings, character: the game waits while any of them is open ----
  const redraw = panel($('setbody'), SCREEN, cfg, apply); let editor = null;
  function menu(open) {
    if (open && phase === 'lobby') return;
    paused = open; $('menu').hidden = !open; for (const k in keys) keys[k] = false; power = -1; $('meter').hidden = true; snd.roll(0); say();
    if (open) $('resume').focus(); else { document.activeElement?.blur?.(); onPeers(lastPeers); }
  }
  function settings(open) { $('settings').hidden = !open; if (open) { redraw(); $('setdone').focus(); } else if (!$('menu').hidden) $('resume').focus(); }
  $('seta').onclick = $('setb').onclick = () => { snd.wake(); settings(true); }; $('setdone').onclick = () => settings(false);
  $('editme').onclick = () => { $('who').hidden = false; $('whoname').value = me.n; editor = mountEditor($('whobody'), me.look, l => { me.look = l; keep(); }); };
  const keep = () => { try { localStorage.setItem('splav.kb', JSON.stringify(me)); } catch { /* fine */ } lobby(); };
  $('whoname').oninput = e => { me.n = e.target.value.trim().slice(0, 12) || 'You'; keep(); };
  $('whorand').onclick = () => editor?.random(); $('whodone').onclick = () => { editor?.close(); editor = null; $('who').hidden = true; };
  function toLobby() {
    paused = false; $('menu').hidden = $('settings').hidden = true; M = null; last = null; phase = 'lobby'; hold = false; power = -1; plan = null; crewKey = '';
    sess.set('match', null); alley.rack(); snd.roll(0); banner(''); $('hint').textContent = ''; $('meter').hidden = true; lobby(); say();
  }
  $('home').onclick = $('quit').onclick = toLobby; $('menub').onclick = () => menu(!paused); $('resume').onclick = () => menu(false);
  $('restart').onclick = () => { paused = false; $('menu').hidden = true; banner(''); last = null; M.players.forEach(p => { p.card = []; }); M.N = cfg.frames; M.f = M.cur = 0; alley.rack(); snd.roll(0); nextTurn(); };
  addEventListener('pointerdown', () => snd.wake());
  document.addEventListener('visibilitychange', () => { say(); onPeers(lastPeers); });

  // ---- keyboard ----------------------------------------------------------------------
  const keys = {};
  addEventListener('keydown', e => {
    if (!$('who').hidden) { if (e.code === 'Escape') $('whodone').click(); return; }
    if (!$('settings').hidden) { if (e.code === 'Escape') settings(false); return; }
    if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) { menu(!paused); return; }
    if (paused) return;
    if (e.target.closest?.('button,input,a') && (e.code === 'Space' || e.code === 'Enter')) { if (phase !== 'aim') return; e.target.blur(); }
    if (phase === 'aim' && ['ArrowLeft', 'ArrowRight', 'Space', 'KeyA', 'KeyD', 'KeyW'].includes(e.code)) {
      e.preventDefault(); snd.wake(); if (e.repeat) return; keys[e.code] = true;
      if (e.code === 'Space' && power < 0) { power = 0; keys.t = 0; }
      if (power >= 0 && e.code.startsWith('Arrow')) spinKey = clamp(spinKey + (e.code === 'ArrowRight' ? 0.3 : -0.3), -0.9, 0.9);
    }
  });
  addEventListener('keyup', e => { if (e.code === 'Space' && phase === 'aim' && power >= 0) roll({ v: power, da: (Math.random() + Math.random() - 1) * lvl().slip, spin: spinKey * cfg.curve / 100, loft: keys.KeyW ? 0.7 : 0 }); keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; power = -1; $('meter').hidden = true; });

  // ---- frame loop -----------------------------------------------------------------------
  function tick(dt) {
    if (paused) dt = 0; clock += dt;
    const holding = hold || power >= 0;
    if (phase === 'aim') {
      if (keys.ArrowLeft || keys.ArrowRight || keys.KeyA || keys.KeyD) goal = null;
      if (goal) { const f = 1 - Math.exp(-dt * 16); aim.x += (goal.x - aim.x) * f; aim.a += (goal.a - aim.a) * f; } // glide between the phone's updates
      if (power < 0) { aim.x = clamp(aim.x + ((keys.ArrowRight || 0) - (keys.ArrowLeft || 0)) * dt * 0.35, -0.4, 0.4); aim.a = clamp(aim.a + ((keys.KeyD || 0) - (keys.KeyA || 0)) * dt * 1.3, -2.4, 2.4); }
      else { keys.t += dt; power = 0.5 - 0.5 * Math.cos(keys.t * lvl().pace); swing = -power * 75; $('meter').hidden = false; $('fill').style.width = power * 100 + '%'; $('curve').textContent = (spinKey ? 'Curve ' + (spinKey > 0 ? 'right' : 'left') : 'Power') + (keys.KeyW ? ', lofted' : ''); }
      sw += ((holding ? swing * Math.PI / 180 : 0) - sw) * Math.min(1, dt * 18); ball.visible = true; ball.scale.setScalar(alley.r / LANE.R); ball.quaternion.identity(); view.held(aim, sw, holding);
      if (cfg.limit && !holding) { const b = Math.ceil(left); left -= dt; if (Math.ceil(left) !== b && left > 0 && left < 10) $('hint').textContent = `${up().n}: ${Math.ceil(left)} seconds left`; if (left <= 0) roll({ v: 0.5 }); }
    } else if (phase === 'throw') { // back if the arm isn't back yet, then forward and let go
      const { from, wind } = pending, top = wind ? -1.2 : from, t = clock - wind;
      sw = t < 0 ? from + (top - from) * ease(clock / wind) : top + (0.2 - top) * Math.min(1, t / 0.17) ** 1.6;
      ball.visible = true; view.held(aim, sw, true); if (t >= 0.17) launch();
    } else if (phase === 'roll') {
      alley.step(dt); const b = alley.ball; ball.position.copy(b.position); view.spin(b.velocity, b.velocity.length() * dt / LANE.R);
      snd.roll(!alley.air && b.position.z > LANE.end && dt ? clamp(b.velocity.length() / 9, 0.2, 1) : 0);
      ball.visible = b.position.y > -0.4; if (alley.settled()) finishRoll();
    } else if (phase === 'oops') { // the ball flew backwards; give it back
      const t = clock; ball.visible = t < 1.7; ball.position.set(aim.x + 0.1 * t, Math.max(LANE.R, 0.75 + 1.7 * t - 4.9 * t * t), 0.6 + 2.6 * t); if (t > 2.2) nextTurn(true);
    } else if (phase === 'sweep') {
      ball.visible = false; const t = clock - 0.5; // a breath to enjoy the pins
      if (t > 1.15 && !plan.racked) { plan.racked = true; if (plan.rack) alley.rack(); else { alley.stow(); wasUp.forEach((p, i) => p ? alley.place(i, p.x, p.z) : alley.hide(i)); } }
      if (t > 1.95) afterSweep();
    } else ball.visible = false;
    // pins and the sweeper bar
    const t = phase === 'sweep' ? clock - 0.5 : -1, bz = LANE.head + 0.42 - ease((t - 0.45) / 0.6) * 1.9;
    bar.visible = t > 0 && t < 1.6; bar.position.set(0, 0.16 + (1 - ease(t / 0.35)) * 1.2 + ease((t - 1.15) / 0.35) * 1.2, bz);
    pins.forEach((m, i) => {
      const b = alley.pins[i]; m.position.copy(b.position); m.quaternion.copy(b.quaternion); m.visible = b.position.y > -4; if (t < 0) return;
      if (plan.racked) m.position.y += (1 - ease((t - 1.2) / 0.65)) * 0.9;
      else if (wasUp[i]) m.position.y += ease((t - 0.15) / 0.3) * 0.9;
      else if (t > 0.4) { m.position.z = Math.min(m.position.z, bz - 0.08); if (bz < LANE.end - 0.1) m.visible = false; }
    });
    view.draw(dt, { phase, aim, sw, hold: holding, bz: ball.position.z, clock, cur: thrower, ranks: phase === 'over' ? ranks() : null }); stream(dt);
  }
  let prev = 0; view.gl.setAnimationLoop(now => { const dt = Math.min((now - prev) / 1000 || 0, 0.05); prev = now; tick(dt); });

  const saved = sess.get('match');
  if (saved?.players?.length && saved.f < saved.N && saved.players[0].look) {
    M = saved; const p = M.players[M.cur]; if (p.card[M.f]?.length) p.card[M.f] = []; // refreshed mid-frame: that frame starts over
    apply(); nextTurn();
  } else apply();
  window.splav = { tick, stop: () => view.gl.setAnimationLoop(null), get state() { return { phase, M, aim, pads, code, watchers, cfg, last, air: alley.air }; }, roll, start, fromPhone, ball, linkP };
}

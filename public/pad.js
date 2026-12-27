// The phone: hold the ball, swing your arm, let go.
import { connect, findLanes } from './net.js';
import { PHONE, load, save, panel } from './settings.js';
import { invites } from './invite.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = { get(k) { try { return localStorage.getItem('splav.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('splav.' + k, v); } catch { /* private mode */ } } };
const COLORS = ['#ff6b57', '#ffc94a', '#2fc4b2', '#a78bff'];

export function startPad(code, remote) {
  document.body.className = 'pad'; $('pad').hidden = false;
  let perms = null; window.claude?.use?.('permissions').then(p => { perms = p; }).catch(() => {});
  let pid = store.get('pid'); if (!pid) store.set('pid', pid = Math.random().toString(36).slice(2, 10));
  let net = null, S = null, cfg = load(PHONE, 'phone'), mode = cfg.mode, motionOk = false, turn = '', sent = '', restarts = 0, seenLast = '';
  if (remote) cfg.lane = true; // opened from an invite: probably nowhere near the big screen
  const buzz = p => { if (cfg.vib) navigator.vibrate?.(p); };
  const show = v => { for (const s of document.querySelectorAll('#pad > section')) s.hidden = s.id !== v; };
  const note = (t = '') => { $('pnote').textContent = t; };
  $('pname').value = store.get('name') || ''; $('pcode').value = code || '';
  show('pjoin');
  $('pcode').oninput = e => { e.target.value = e.target.value.replace(/[^a-z0-9]/gi, ''); };
  // start over on the join screen; the page reload also drops the old connection
  for (const b of document.querySelectorAll('.proomb')) b.onclick = () => { location.hash = '#pad'; location.reload(); };
  if (!code) findLanes(l => { $('lanes').replaceChildren(...l.map(c => { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Lane ' + c.toUpperCase(); b.onclick = () => { $('pcode').value = c; }; return b; })); });

  // ---- motion ---------------------------------------------------------------
  let buf = [], lastEv = 0, swing = 0, holding = false, axis = '', dirn = 1, e0 = -60, still = null, meter = 0;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) ? -1 : 1; // iPhones report gravity the other way round
  function onMotion(e) {
    const t = performance.now(), r = e.rotationRate, g = e.accelerationIncludingGravity;
    if ((!r || r.alpha == null) && (!g || g.x == null)) return;
    const dt = lastEv ? Math.min((t - lastEv) / 1000, 0.1) : 0; lastEv = t; motionOk = true;
    const gyro = r && r.alpha != null;
    const rate = gyro ? Math.hypot(r.alpha, r.gamma || 0) : Math.max(0, Math.abs(Math.hypot(g.x, g.y, g.z) - 9.8) - 2) * 26;
    buf.push({ t, dt, rate, a: gyro ? r.alpha : 0, g: gyro ? r.gamma || 0 : 0, twist: gyro ? r.beta || 0 : 0 });
    while (buf.length && t - buf[0].t > 5000) buf.shift();
    if (g && g.y != null && rate < 60) { const n = Math.hypot(g.x, g.y, g.z); if (n > 7) still = Math.asin(clamp(ios * g.y / n, -1, 1)) * 57.3; } // which way the phone points while it is calm
    if (!$('pset').hidden) { meter = Math.max(meter * 0.985, clamp((rate * (S?.str || 100) / 100 * cfg.my / 100 - 130) / 480, 0, 1)); $('mfill').style.width = meter * 100 + '%'; }
    if (g && g.x != null) steer(t, dt, rate, gyro ? r : null, g);
    if (holding && gyro && mode === 'swing') { // follow whichever way the phone is held; the first big movement is the backswing
      const g2 = r.gamma || 0; if (!axis && rate > 70) { axis = Math.abs(g2) > Math.abs(r.alpha) ? 'gamma' : 'alpha'; dirn = r[axis] > 0 ? -1 : 1; }
      if (axis) swing = clamp(swing + (r[axis] || 0) * dirn * dt, -100, 60); net?.set({ swing: Math.round(swing) }); }
  }
  // ---- stand and aim with the phone itself ----
  // The centre is set once (or with the Centre button) and then kept for the whole game: a new turn starts from where
  // the phone really points, never from an assumed centre. Leaning comes from gravity, the direction from the phone's
  // own orientation sensor, which stays true through a swing. Without that sensor the gyro is added up instead.
  let lean = 0, lean0 = 0, head = 0, head0 = null, gyroYaw = 0, headT = -9999, calmT = 0, locked = false, tx = 0, ta = 0;
  let fused = null; // lean from the phone's own blended sensors: far steadier than raw gravity in a moving hand
  function onTurn(e) { if (e.alpha == null || e.beta == null) return; if (e.gamma != null) fused = Math.asin(clamp(Math.cos(e.beta / 57.3) * Math.sin(e.gamma / 57.3), -1, 1)) * 57.3; if (Math.abs(e.beta) > 75) return; if (headT < 0 && head0 !== null) head0 = null; headT = performance.now(); head = e.alpha; }
  const off = (a, b) => ((a - b) % 360 + 540) % 360 - 180;
  function steer(t, dt, rate, r, g) {
    const n = Math.hypot(g.x, g.y, g.z); if (n < 5) return;
    const u = [g.x, g.y, g.z].map(v => ios * v / n); if (fused !== null) lean = fused; else lean += (Math.asin(clamp(-u[0], -1, 1)) * 57.3 - lean) * Math.min(1, dt * 9);
    if (headT < 0 && r) { const yaw = r.alpha * u[0] + (r.beta || 0) * u[1] + (r.gamma || 0) * u[2]; if (Math.abs(yaw) > 1 && !holding && rate < 130) gyroYaw += yaw * dt; head = gyroYaw; }
    if (!cfg.tilt || holding || locked || $('pturn').hidden || !$('pset').hidden || !$('pmenu').hidden || rate > 130) { calmT = 0; return; } // over 130 is an arm moving, not aiming
    if (calmT < 0.3) { calmT = rate < 45 ? calmT + dt : 0; tx = +$('px').value; ta = +$('pa').value; return; }
    if (head0 === null) head0 = head;
    const k = cfg.tsens / 100, d = off(lean, lean0), m = Math.abs(d) < 2 ? 0 : d - Math.sign(d) * 2, s = 0.3 + 2 * (1 - cfg.smooth / 100);
    // small differences are mostly hand shake, so they settle slowly; big ones are real moves and are followed quickly
    const ease = (now, goal, w) => now + (goal - now) * (1 - Math.exp(-dt * s * Math.min(13, 2.5 + Math.abs(goal - now) * w)));
    tx = ease(tx, clamp(m * 1.5 * k, -40, 40), 1.1); ta = ease(ta, clamp(-off(head, head0) * 9 * k, -240, 240), 0.13);
    const x = Math.round(tx * 10) / 10, a = Math.round(ta * 2) / 2; if (x !== +$('px').value || a !== +$('pa').value) { $('px').value = x; $('pa').value = a; aim(); }
  }
  const lock = v => { locked = v; $('tlock').setAttribute('aria-pressed', v); $('tlock').textContent = v ? 'Aim locked' : 'Lock aim'; };
  function tiltUi() { $('pturn').classList.toggle('tilt', cfg.tilt); $('trow').hidden = !cfg.tilt; $('px').disabled = $('pa').disabled = cfg.tilt; $('tiltb').textContent = cfg.tilt ? 'Use sliders' : 'Tilt to aim'; lock(false); draw(); }
  async function setTilt(on) {
    if (on && !await askMotion()) { on = false; note(!isSecureContext ? 'Tilting needs an https address, so use the sliders.' : 'This browser isn’t sharing motion, so use the sliders. Open the link in Safari or Chrome and allow motion.'); }
    if (on && !cfg.tilt) head0 = null; cfg.tilt = on; save('phone', cfg); tiltUi(); if (on) note('Point the phone straight at the lane and tap Centre.'); if (!$('pset').hidden) redraw();
  }
  $('tiltb').onclick = () => { note(); setTilt(!cfg.tilt); }; $('tlock').onclick = () => lock(!locked);
  $('tcentre').onclick = () => { lean0 = lean; head0 = head; tx = ta = 0; $('px').value = 0; $('pa').value = 0; lock(false); aim(); note(); };
  async function askMotion() {
    if (motionOk) return true;
    try { if (perms && await perms.state?.('motion') !== 'granted') await perms.request(['motion']); } catch { /* fall through to the browser */ }
    try { if (window.DeviceMotionEvent?.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') return false; } catch { return false; }
    removeEventListener('devicemotion', onMotion); addEventListener('devicemotion', onMotion); removeEventListener('deviceorientation', onTurn); addEventListener('deviceorientation', onTurn);
    for (let i = 0; i < 14 && !motionOk; i++) await new Promise(f => setTimeout(f, 100));
    return motionOk;
  }
  async function setMode(m, asked) {
    if (m === 'swing' && !await askMotion()) {
      m = 'flick';
      note(!isSecureContext ? 'Swinging needs an https address, so flick the ball instead.' : 'This browser isn’t sharing motion, so flick the ball instead. For swinging, open the link in Safari or Chrome and allow motion.');
    } else if (asked) note();
    mode = m; if (asked) { cfg.mode = m; save('phone', cfg); }
    $('mode').textContent = m === 'swing' ? 'Flick instead' : 'Swing instead'; draw();
  }
  $('mode').onclick = () => setMode(mode === 'swing' ? 'flick' : 'swing', true);

  // ---- joining ----------------------------------------------------------------
  $('pform').onsubmit = async e => {
    e.preventDefault();
    const c = $('pcode').value.trim().toLowerCase(), name = $('pname').value.trim().slice(0, 12);
    if (!/^[a-z0-9]{4}$/.test(c)) { $('jerr').textContent = 'The room code has 4 letters or numbers. It’s on the big screen.'; return; }
    if (!name) { $('jerr').textContent = 'Type your name first.'; return; }
    $('jerr').textContent = ''; $('jbtn').disabled = true; store.set('name', name);
    $('proomcode').textContent = c.toUpperCase();
    await setMode(mode); if (cfg.tilt && !await askMotion()) cfg.tilt = false;
    show('pwait'); $('wtitle').textContent = 'Connecting…';
    navigator.wakeLock?.request('screen').catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); });
    net = await connect(c, peers => {
      const s = peers.map(p => p.state).filter(p => p?.role === 'screen' && p.s).sort((a, b) => (+b.boot || 0) - (+a.boot || 0))[0], o = S; S = s ? s.s : null; screen = s; mir?.feed(s); if (S !== o || !S) draw();
    }, st => { $('plink').textContent = st === 'on' ? '' : st === 'full' ? 'This lane is full.' : st === 'none' ? 'Can’t connect from here. Sign in with an account that can open this page.' : 'Reconnecting…'; });
    names = [name]; let l = null; try { l = JSON.parse(store.get('look')); } catch { /* new */ }
    if (!l) l = guess(); looks = [l]; push(); lane(); tiltUi(); // an empty room sends nothing, so show "looking for the big screen" right away
    invites($('pinv'), c);
  };
  let names = [], looks = []; const boot = Date.now(), n = k => Math.random() * k | 0, guess = () => ({ a: n(5), f: n(8), o: n(5), p: n(4), h: n(6), k: n(8), g: n(3), b: n(8), z: 1, l: 0 });
  // ---- the lane on this phone, settings, characters ----
  let mir = null, laneBusy = false, screen = null;
  async function lane() {
    const on = cfg.lane && !!net; document.getElementById('pad').classList.toggle('lane', on); $('plane').hidden = !on; net?.set({ lane: on || null });
    if (on && !mir && !laneBusy) { laneBusy = true; try { const m = await import('./watch.js'); if (cfg.lane) { mir = m.mirror($('plane')); mir.feed(screen); } else $('plane').hidden = true; } catch { cfg.lane = false; $('plane').hidden = true; } laneBusy = false; }
    if (!on && mir) { mir.stop(); mir = null; const c = $('plane').cloneNode(); $('plane').replaceWith(c); }
  }
  const redraw = panel($('psetbody'), PHONE, cfg, k => { save('phone', cfg); if (k === 'lane' || k === '*') lane(); if (k === 'mode' || k === '*') setMode(cfg.mode, true); if (k === 'tilt' || k === '*') setTilt(cfg.tilt); });
  for (const b of document.querySelectorAll('.psb')) b.onclick = () => { redraw(); $('pset').hidden = false; $('pmenu').hidden = true; };
  $('psetdone').onclick = () => { $('pset').hidden = true; };
  let ed = null, who = 0;
  async function edit(i) {
    who = i; $('pedit').hidden = false; $('pwhos').replaceChildren(...(names.length > 1 ? names : []).map((t, j) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', i === j); b.onclick = () => edit(j); return b; }));
    ed?.close(); ed = null; $('peditbody').textContent = 'Getting dressed…';
    try { const m = await import('./characters.js'); ed = m.mountEditor($('peditbody'), looks[who], l => { looks[who] = l; if (!who) store.set('look', JSON.stringify(l)); push(); }); } catch { $('peditbody').textContent = 'The editor couldn’t load. Check your connection and try again.'; }
  }
  $('pchar').onclick = () => edit(0); $('prand').onclick = () => ed?.random(); $('pdone').onclick = () => { ed?.close(); ed = null; $('pedit').hidden = true; };
  const push = () => net?.set({ role: 'pad', pid, names, looks, boot });
  $('addp').onclick = () => { $('addf').hidden = false; $('addn').focus(); };
  $('addf').onsubmit = e => { e.preventDefault(); const n = $('addn').value.trim().slice(0, 12); if (n && names.length < 4) { names = [...names, n]; looks = [...looks, guess()]; } $('addn').value = ''; $('addf').hidden = true; push(); draw(); };
  $('pstart').onclick = $('pagain').onclick = () => net.set({ start: ++restarts + '-' + Date.now() });

  const inLobby = v => { $('pextra').hidden = !v; };
  const pmenu = o => { $('pmenu').hidden = !o; };
  for (const b of document.querySelectorAll('.pmb')) b.onclick = () => pmenu(true);
  $('pback').onclick = () => pmenu(false);
  $('pquit').onclick = $('phome').onclick = () => { net.set({ quit: Date.now() + '-' + ++restarts }); pmenu(false); };

  // ---- drawing ------------------------------------------------------------------
  function draw() {
    if (!net) return;
    $('proom').hidden = !!S && S.phase !== 'lobby';
    if (!S) { show('pwait'); $('wtitle').textContent = 'Looking for the big screen…'; $('wtext').textContent = 'Keep the game open on your computer or TV, and check that the room code matches.'; $('pstart').hidden = $('addp').hidden = $('wmenu').hidden = true; inLobby(false); return; }
    inLobby(S.phase === 'lobby');
    $('wmenu').hidden = S.phase === 'lobby'; if (S.phase === 'lobby') pmenu(false);
    if (S.last && S.last.id !== seenLast) { seenLast = S.last.id; if (S.last.pid === pid) buzz(S.last.big ? [80, 60, 80, 60, 240] : 60); }
    const mine = S.up && S.up.pid === pid;
    if (S.phase === 'lobby') {
      show('pwait'); $('wtitle').textContent = names.length > 1 ? names.join(' and ') + ' are in' : 'You’re in, ' + names[0];
      $('wtext').textContent = 'Start when everyone has joined.'; $('pstart').hidden = false; $('addp').hidden = names.length > 3; return;
    }
    if (S.phase === 'paused') { show('pwait'); $('pstart').hidden = $('addp').hidden = true; $('wtitle').textContent = 'Paused'; $('wtext').textContent = 'The menu is open on the big screen.'; return; }
    if (S.phase === 'away') { show('pwait'); $('pstart').hidden = $('addp').hidden = true; $('wtitle').textContent = 'Big screen is hidden'; $('wtext').textContent = 'Bring the game’s window or tab to the front to keep bowling.'; return; }
    if (S.phase === 'over') {
      show('pover'); const best = Math.max(...S.players.map(p => p.t));
      $('orows').replaceChildren(...[...S.players].sort((a, b) => b.t - a.t).map(p => { const li = document.createElement('li'), b = document.createElement('b'); li.textContent = p.n; b.textContent = p.t; li.append(b); if (p.t === best) li.className = 'win'; return li; })); return;
    }
    if (mine && S.phase === 'aim' && sent !== S.turn) {
      if (turn !== S.turn) { turn = S.turn; if (S.fresh) { $('px').value = 0; $('pa').value = 0; } lock(false); aim(); buzz(40); }
      show('pturn'); const p = S.players[S.up.i];
      $('pturn').style.setProperty('--c', COLORS[S.up.i]); $('tname').textContent = p.n + ', you’re up';
      $('how').textContent = cfg.tilt ? (mode === 'swing' ? 'Lean to move, turn to aim. Hold the ball, swing, let go' : 'Lean to move, turn to aim, then flick the ball') : mode === 'swing' ? 'Hold the ball, swing your arm, let go' : 'Flick the ball up the lane'; return;
    }
    show('pwait'); $('pstart').hidden = $('addp').hidden = true;
    const p = S.up && S.players[S.up.i];
    $('wtitle').textContent = S.phase === 'aim' && p && !mine ? p.n + ' is up' : S.last && S.phase !== 'roll' && S.phase !== 'throw' ? S.last.text : 'Rolling…';
    $('wtext').textContent = S.players.map(q => q.n + ' ' + q.t).join('   ');
  }
  const aim = () => net.set({ aim: { turn, x: +$('px').value / 100, a: +$('pa').value / 100 } });
  $('px').oninput = $('pa').oninput = aim;

  // ---- the throw -------------------------------------------------------------------
  const ball = $('pball'); let path = [], down = 0;
  // anywhere that isn't a slider or a button grabs the ball, so there is no need to look down mid-swing
  const zone = $('pturn'); let finger = null;
  const free = e => !e.target.closest('input,label,#prow,#trow');
  zone.addEventListener('touchstart', e => { if (free(e) && e.cancelable) e.preventDefault(); }, { passive: false }); // no long-press menus
  zone.onpointerdown = e => { if (!free(e)) return; e.preventDefault(); finger = e.pointerId; holding = true; down = performance.now(); swing = 0; axis = ''; path = [{ t: performance.now(), x: e.clientX, y: e.clientY }]; ball.classList.add('held'); net.set({ hold: true, swing: 0 }); buzz(15); note(); e0 = still ?? -60; };
  addEventListener('pointermove', e => { if (holding && e.pointerId === finger) { path.push({ t: performance.now(), x: e.clientX, y: e.clientY }); if (mode === 'flick') net.set({ swing: Math.round(clamp((path[0].y - e.clientY) / innerHeight * 260, -90, 50)) }); } });
  const release = e => {
    if (!holding || e.pointerId !== finger) return; holding = false; ball.classList.remove('held'); net.set({ hold: false });
    const t = turn;
    if (mode === 'flick') {
      const end = performance.now(), p = path.filter(q => end - q.t < 160), a = p[0], b = p[p.length - 1];
      if (!a || a === b || a.y - b.y < 20) return note('Flick upwards to roll it.');
      const dy = a.y - b.y, v = dy / Math.max(b.t - a.t, 16) * 1000 / innerHeight, m = p[p.length >> 1];
      const dir = Math.atan2(b.x - a.x, dy), bend = Math.atan2(b.x - m.x, Math.max(m.y - b.y, 1)) - Math.atan2(m.x - a.x, Math.max(a.y - m.y, 1));
      return fire(t, { flick: 1, pk: (130 + clamp((v - 0.5) / 3, 0, 1) * 480) * cfg.my / 100, da: clamp(dir * 2, -1.5, 1.5), tw: clamp(bend * 1.2, -1, 1) * cfg.mycurve / 100 });
    }
    const rel = performance.now(); // many people let go just before the fastest moment, so listen a little longer
    setTimeout(() => {
      const w = buf.filter(b => b.t > rel - 380); let pk = 0, best = null;
      w.forEach((b, i) => { const c = w[i + 1] || b, p = w[i - 1] || b, r = (p.rate + b.rate + c.rate) / 3; if (r > pk) { pk = r; best = b; } }); // averaged, so one jolt doesn't count
      if (pk * cfg.my / 100 * (S?.str || 100) / 100 < 110) return note('That was too gentle. Swing your arm and let go at the bottom.');
      // where the arm was when the ball left: follow the swing from the moment the ball was picked up
      const len = Math.hypot(best.a, best.g) || 1, ax = best.a / len, ag = best.g / len; let e = e0; for (const b of buf) if (b.t > down && b.t <= rel) e += (b.a * ax + b.g * ag) * b.dt;
      const back = ax < -0.7 && still !== null && e0 < 60 && buf.filter(b => b.t > down && b.t <= rel && b.a > 90).length < 3;
      // drift: how far the swing strayed sideways, from the axis that should have stayed still
      const dr = w.reduce((s, b) => s + (Math.abs(ax) >= Math.abs(ag) ? b.g : b.a) * b.dt, 0);
      let tw = w.reduce((s, b) => s + b.twist * b.dt, 0) / 70; const rt = clamp(tw, -1.3, 1.3) * cfg.mycurve / 100; tw = Math.abs(tw) < 0.15 ? 0 : tw;
      fire(t, { pk: pk * cfg.my / 100, e: Math.round(clamp(e, -180, 180)), back: back || undefined, dr: clamp(dr, -30, 30), rt, tw: clamp(tw, -1.3, 1.3) * cfg.mycurve / 100, da: clamp(tw * 0.5, -0.6, 0.6) });
    }, 90);
  };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  let ac = null; const blip = () => { if (!cfg.snd) return; try { ac ||= new AudioContext(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.frequency.setValueAtTime(420, n); o.frequency.exponentialRampToValueAtTime(110, n + 0.25); g.gain.setValueAtTime(0.3, n); g.gain.exponentialRampToValueAtTime(0.001, n + 0.3); o.connect(g); g.connect(ac.destination); o.start(); o.stop(n + 0.32); } catch { /* silent */ } };
  function fire(t, shot) { if (sent === t) return; sent = t; for (const k in shot) if (typeof shot[k] === 'number') shot[k] = Math.round(shot[k] * 1000) / 1000; net.set({ shot: { turn: t, ...shot }, swing: 0 }); blip(); buzz(90); draw();
    // if the screen still waits for this throw after a moment, it got lost: give the ball back
    setTimeout(() => { if (sent === t && S?.turn === t && S.phase === 'aim') { sent = ''; draw(); note('That throw didn’t reach the screen. Try again.'); } }, 2500); }
  addEventListener('contextmenu', e => e.preventDefault());
}

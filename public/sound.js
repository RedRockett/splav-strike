// Every sound is made in the browser; there are no audio files.
// ================================ sound (all synthesised) =========================
export function makeSound() {
  let ac, master, out, crowd, tune, noise, rg, on = true, V = { vol: 80, fx: 100, crowd: 80, music: 30 }, lastHit = 0, hits = 0;
  const env = (n, v, d, t = ac.currentTime, to = out) => { const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); n.connect(g); g.connect(to); n.start(t); n.stop(t + d + 0.02); return g; };
  const osc = (f, type = 'sine') => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; return o; };
  const burst = (f, q, v, d, t) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); t ??= ac.currentTime; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + d + 0.02); };
  const levels = () => { if (!ac) return; master.gain.value = on ? V.vol / 100 : 0; out.gain.value = V.fx / 100; crowd.gain.value = V.crowd / 100; tune.gain.value = V.music / 100 * 0.6; };
  // an easy-going river tune, made up as it goes along
  let beat = 0, next = 0, last = 7; const ROOTS = [0, 5, -3, 7], SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19], hz = n => 196 * 2 ** (n / 12);
  function band() {
    if (!ac || ac.state !== 'running' || !on || !V.music || document.hidden) { next = 0; return; }
    if (!next || next < ac.currentTime) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.4) {
      const r = ROOTS[(beat >> 3) % 4], b = beat % 8, t = next + (beat % 2 ? 0.05 : 0);
      if (b === 0 || b === 4) env(osc(hz(r - 12 + (b ? 7 : 0))), 0.34, 0.5, t, tune);
      if (b === 2 || b === 6) for (const n of [0, r === -3 ? 3 : 4, 7]) env(osc(hz(r + n), 'triangle'), 0.09, 0.2, t, tune);
      if (Math.random() < (b % 2 ? 0.3 : 0.55) && (beat >> 5) % 3 !== 2) { last = Math.max(3, Math.min(SCALE.length - 1, last + (Math.random() * 5 | 0) - 2)); env(osc(hz(12 + SCALE[last]), 'triangle'), 0.13, 0.34, t, tune); }
      beat++; next += 0.27;
    }
  }
  return {
    wake() {
      if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
      try { ac = new AudioContext(); } catch { return; }
      const c = ac.createDynamicsCompressor(); master = ac.createGain(); master.connect(c); c.connect(ac.destination); [out, crowd, tune] = [0, 0, 0].map(() => { const g = ac.createGain(); g.connect(master); return g; }); levels(); setInterval(band, 180);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 190; rg = ac.createGain(); rg.gain.value = 0; s.connect(f); f.connect(rg); rg.connect(out); s.start();
    },
    toggle() { on = !on; levels(); return on; },
    set(v) { V = { ...V, ...v }; levels(); },
    roll(v) { rg?.gain.setTargetAtTime(v * 0.9, ac.currentTime, 0.08); },
    hit(kind, v, x) {
      if (!ac) return; const t = ac.currentTime; if (t - lastHit > 0.05) { lastHit = t; hits = 0; } if (++hits > 5) return; void x;
      if (kind === 'thud') { env(osc(95), Math.min(1, v / 5), 0.22); burst(300, 0.8, 0.4, 0.09); return; }
      const g = Math.min(1, Math.max(0.05, v / 7)) * (kind === 'floor' ? 0.18 : 0.5), f = 850 + Math.random() * 700;
      env(osc(f, 'triangle'), g * 0.55, 0.09); env(osc(f * 2.42), g * 0.3, 0.05); burst(2300, 1.2, g * 0.8, 0.06); if (kind === 'ball') env(osc(150), g, 0.16);
    },
    cheer() { if (!ac) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => { env(osc(f, 'triangle'), 0.22, 0.4, t + i * 0.09, crowd); }); for (let i = 0; i < 9; i++) { const o = osc(330 + Math.random() * 120, 'sawtooth'), b = ac.createBiquadFilter(), s = t + 0.25 + Math.random() * 1.1, g = ac.createGain(); b.type = 'bandpass'; b.frequency.value = 1250; b.Q.value = 4; o.frequency.setValueAtTime(o.frequency.value, s); o.frequency.exponentialRampToValueAtTime(210, s + 0.15); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.28, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, s + 0.17); o.connect(b); b.connect(g); g.connect(crowd); o.start(s); o.stop(s + 0.2); } },
    sad() { if (!ac) return; const o = osc(300, 'triangle'); o.frequency.exponentialRampToValueAtTime(130, ac.currentTime + 0.5); env(o, 0.22, 0.55, undefined, crowd); },
  };
}

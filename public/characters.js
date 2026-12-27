// The raft crew: original animal bowlers built from simple shapes, and the editor that dresses them.
import * as T from 'three';
export const FUR = ['#9b6242', '#e8a15a', '#f3e6d2', '#6f7686', '#3a3036', '#d9694a', '#7fb36a', '#e9b7b0'];
export const CLOTH = ['#ff6b57', '#ffc94a', '#2fc4b2', '#a78bff', '#1b3f63', '#fff3df', '#3f8f55', '#e85d9b'];
export const PARTS = [
  ['a', 'Animal', ['Bear', 'Cat', 'Fox', 'Frog', 'Rabbit']], ['f', 'Fur', FUR], ['o', 'Shirt', CLOTH], ['p', 'Pattern', ['Plain', 'Stripes', 'Dots', 'Sash']],
  ['h', 'Hat', ['None', 'Captain', 'Beanie', 'Straw hat', 'Headband', 'Flower']], ['k', 'Hat colour', CLOTH], ['g', 'Face', ['Nothing', 'Round glasses', 'Sunglasses', 'Eyepatch', 'Moustache']],
  ['b', 'Ball', CLOTH], ['z', 'Height', ['Short', 'Medium', 'Tall']], ['l', 'Bowls with', ['Right hand', 'Left hand']],
];
export const randomLook = () => { const l = {}; for (const [k, , o] of PARTS) l[k] = Math.random() * o.length | 0; l.z = 1; l.l = 0; if (l.p && l.o === 5) l.o = 0; return l; };
export const cleanLook = l => { const r = {}; for (const [k, , o] of PARTS) { const n = l?.[k]; r[k] = Number.isInteger(n) && n >= 0 && n < o.length ? n : k === 'z' ? 1 : 0; } return r; };
export const SHOULDER = 0.68, ARM = 0.5, SIDE = 0.27;

const S = (r, a = 22, b = 16) => new T.SphereGeometry(r, a, b);
export function makeCharacter(raw) {
  const k = cleanLook(raw), g = new T.Group(), fur = new T.Color(FUR[k.f]), light = fur.clone().lerp(new T.Color('#fff6e6'), 0.62), dark = fur.clone().multiplyScalar(0.5);
  const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.82, ...o });
  const F = M(fur), L = M(light), D = M(dark), ink = M('#1d1220', { roughness: 0.2 }), hat = M(CLOTH[k.k]), white = M('#fffaf0', { roughness: 0.5 });
  const put = (p, ge, m, x, y, z, s, r) => { const o = new T.Mesh(ge, m); o.position.set(x, y, z); if (s) o.scale.set(...s); if (r) o.rotation.set(...r); o.castShadow = true; p.add(o); return o; };
  // shirt cloth
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), base = CLOTH[k.o], trim = k.o === 5 ? '#1b3f63' : '#fff3df'; x.fillStyle = base; x.fillRect(0, 0, 256, 128); x.fillStyle = trim;
  if (k.p === 1) for (let i = 0; i < 5; i++) x.fillRect(0, 26 + i * 18, 256, 7);
  if (k.p === 2) for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { x.beginPath(); x.arc(i * 32 + (j % 2) * 16, 22 + j * 21, 5, 0, 7); x.fill(); }
  if (k.p === 3) { x.lineWidth = 15; x.strokeStyle = trim; for (const o of [0, 128, 256]) { x.beginPath(); x.moveTo(o - 40, 10); x.lineTo(o + 40, 112); x.stroke(); } }
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; const shirt = new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }), sleeve = M(base);
  // body
  const body = new T.Group(); g.add(body);
  for (const s of [-1, 1]) { put(g, new T.CapsuleGeometry(0.066, 0.12, 5, 14), D, s * 0.09, 0.13, 0); put(g, S(0.085), M(k.k === k.o ? '#fffaf0' : CLOTH[k.k]), s * 0.095, 0.05, 0.035, [0.85, 0.58, 1.3]); }
  put(body, S(0.23, 30, 22), shirt, 0, 0.45, 0, [0.96, 1.16, 0.82]); put(body, S(0.19), F, 0, 0.265, 0, [1, 0.55, 0.88]);
  const head = new T.Group(); head.position.set(0, 0.86, 0.01); body.add(head);
  put(head, S(0.225, 32, 24), F, 0, 0, 0, k.a === 3 ? [1.18, 0.86, 1] : [1.06, 0.98, 0.96]);
  // each animal's own face
  const eyeY = k.a === 3 ? 0.17 : 0.035, eyeX = k.a === 3 ? 0.125 : 0.085, eyeZ = k.a === 3 ? 0.12 : 0.193;
  for (const s of [-1, 1]) {
    if (k.a === 0) { put(head, S(0.078), F, s * 0.165, 0.175, -0.01, [1, 1, 0.6]); put(head, S(0.05), L, s * 0.165, 0.175, 0.03, [1, 1, 0.5]); }
    if (k.a === 1) { put(head, new T.ConeGeometry(0.082, 0.16, 4), F, s * 0.135, 0.215, 0, [1, 1, 0.6], [0, Math.PI / 4 * s, -s * 0.22]); for (const w of [-1, 1]) put(head, new T.CylinderGeometry(0.003, 0.003, 0.15, 5), L, s * 0.2, -0.045 + w * 0.018, 0.14, null, [0, 0, Math.PI / 2 + w * s * 0.16]); }
    if (k.a === 2) { put(head, new T.ConeGeometry(0.088, 0.21, 16), F, s * 0.135, 0.225, -0.01, [1, 1, 0.55], [0, 0, -s * 0.2]); put(head, new T.ConeGeometry(0.045, 0.09, 12), D, s * 0.151, 0.295, -0.005, [1, 1, 0.6], [0, 0, -s * 0.2]); put(head, S(0.1), L, s * 0.115, -0.055, 0.115, [1, 0.75, 0.8]); }
    if (k.a === 3) { put(head, S(0.082), F, s * eyeX, 0.155, 0.05); put(head, S(0.06), white, s * eyeX, 0.165, 0.078); }
    if (k.a === 4) { put(head, new T.CapsuleGeometry(0.052, 0.24, 6, 14), F, s * 0.085, 0.34, -0.03, [1, 1, 0.6], [-0.08, 0, -s * 0.13]); put(head, new T.CapsuleGeometry(0.028, 0.19, 5, 10), M('#f0a59c'), s * 0.086, 0.34, -0.004, [1, 1, 0.4], [-0.08, 0, -s * 0.13]); }
    if (!(k.g === 2 || (k.g === 3 && s === 1))) { put(head, S(0.029, 14, 10), ink, s * eyeX, eyeY, eyeZ, [0.85, 1.15, 0.6]); put(head, S(0.009, 8, 6), white, s * eyeX + 0.009, eyeY + 0.013, eyeZ + 0.016); }
    put(head, S(0.032), M('#ff8f7a', { transparent: true, opacity: 0.55 }), s * 0.145, -0.045, 0.158, [1, 0.7, 0.4]);
  }
  if (k.a === 3) put(head, new T.TorusGeometry(0.1, 0.008, 8, 26, Math.PI), D, 0, -0.005, 0.2, null, [0.15, 0, Math.PI]);
  else { put(head, S(0.1), L, 0, -0.065, 0.165, [k.a === 2 ? 0.7 : 0.95, 0.68, k.a === 2 ? 1.15 : 0.75]); put(head, S(0.027), k.a === 4 ? M('#e0786f') : ink, 0, -0.03, k.a === 2 ? 0.28 : 0.242, [1.25, 0.85, 0.8]); }
  // tail
  if (k.a === 1) put(body, new T.TorusGeometry(0.13, 0.026, 10, 22, Math.PI * 1.15), F, 0, 0.36, -0.29, null, [0, Math.PI / 2, 2.4]);
  if (k.a === 2) { put(body, S(0.12), F, 0, 0.34, -0.28, [0.8, 0.8, 1.7], [0.6, 0, 0]); put(body, S(0.08), L, 0, 0.44, -0.42, [0.85, 0.85, 1.2], [0.6, 0, 0]); }
  if (k.a === 0 || k.a === 4) put(body, S(k.a ? 0.075 : 0.055), k.a ? L : F, 0, 0.3, -0.2);
  // hats
  const H = new T.Group(); H.position.set(0, k.a === 3 ? 0.2 : 0.17, -0.01); head.add(H);
  if (k.h === 1) { put(H, new T.CylinderGeometry(0.19, 0.155, 0.09, 26), white, 0, 0.055, 0); put(H, new T.CylinderGeometry(0.158, 0.158, 0.05, 26), hat, 0, 0.005, 0); put(H, S(0.13), ink, 0, -0.01, 0.1, [1.05, 0.13, 0.95], [0.2, 0, 0]); put(H, S(0.024), M('#ffc94a', { metalness: 0.6, roughness: 0.3 }), 0, 0.05, 0.172); }
  if (k.h === 2) { put(H, new T.SphereGeometry(0.19, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2), hat, 0, -0.02, 0, [1, 0.85, 1]); put(H, new T.TorusGeometry(0.182, 0.028, 10, 30), white, 0, -0.015, 0, null, [Math.PI / 2, 0, 0]); put(H, S(0.045), white, 0, 0.16, 0); }
  if (k.h === 3) { const st = M('#eccb82'); put(H, new T.CylinderGeometry(0.31, 0.32, 0.018, 34), st, 0, -0.005, 0); put(H, new T.CylinderGeometry(0.135, 0.16, 0.12, 26), st, 0, 0.055, 0); put(H, new T.CylinderGeometry(0.16, 0.164, 0.035, 26), hat, 0, 0.02, 0); }
  if (k.h === 4) put(head, new T.TorusGeometry(0.205, 0.026, 8, 36), hat, 0, 0.1, 0, [1.04, 0.97, 1.8], [Math.PI / 2, 0, 0]);
  if (k.h === 5) { for (let i = 0; i < 6; i++) put(H, S(0.034), hat, 0.12 + Math.cos(i * 1.047) * 0.045, 0.02 + Math.sin(i * 1.047) * 0.045, 0.1); put(H, S(0.028), M('#ffc94a'), 0.12, 0.02, 0.122); }
  // face extras
  const gz = eyeZ + 0.03;
  if (k.g === 1) { for (const s of [-1, 1]) put(head, new T.TorusGeometry(0.052, 0.009, 8, 24), ink, s * eyeX, eyeY, gz); put(head, new T.CylinderGeometry(0.007, 0.007, Math.max(0.03, eyeX * 2 - 0.1), 6), ink, 0, eyeY, gz, null, [0, 0, Math.PI / 2]); }
  if (k.g === 2) { for (const s of [-1, 1]) put(head, S(0.06), ink, s * eyeX, eyeY, gz - 0.018, [1.1, 0.75, 0.5]); put(head, new T.CylinderGeometry(0.01, 0.01, eyeX * 2, 6), ink, 0, eyeY + 0.02, gz, null, [0, 0, Math.PI / 2]); }
  if (k.g === 3) { put(head, S(0.05), ink, eyeX, eyeY, gz - 0.02, [1, 1, 0.4]); if (k.a !== 3) put(head, new T.TorusGeometry(0.218, 0.007, 6, 36), ink, 0, 0.05, 0, [1.05, 1, 1], [Math.PI / 2 + 0.1, 0.28, 0]); }
  if (k.g === 4) for (const s of [-1, 1]) put(head, S(0.05), D, s * 0.042, -0.075, k.a === 2 ? 0.25 : 0.232, [1.15, 0.42, 0.5], [0, 0, -s * 0.35]);
  // arms hang from the shoulders; the bowling arm swings with the phone
  const arms = {}; for (const s of [-1, 1]) { const a = new T.Group(); a.position.set(s * 0.205, 0.64, 0); put(a, new T.CapsuleGeometry(0.056, 0.13, 5, 14), sleeve, 0, -0.09, 0); put(a, new T.CapsuleGeometry(0.043, 0.16, 5, 12), F, 0, -0.24, 0); put(a, S(0.06), F, 0, -0.37, 0); body.add(a); arms[s] = a; }
  const side = k.l ? -1 : 1, tall = [0.92, 1, 1.1][k.z]; g.scale.setScalar(tall);
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return {
    g, look: k, side, tall,
    // the character faces +z; when bowling it is turned round, so its right hand is at -x
    pose({ mode, t = 0, swing = 0, n = 0 }) {
      const bow = arms[-side], off = arms[side]; body.rotation.set(0, 0, 0); body.position.set(0, Math.sin(t * 2.2 + n) * 0.006, 0); head.rotation.set(0, Math.sin(t * 0.6 + n * 2) * 0.12, 0); g.position.y = 0;
      bow.rotation.set(0, 0, -side * 0.12); off.rotation.set(0, 0, side * 0.2);
      if (mode === 'bowl' || mode === 'through') { const lean = 0.1 + Math.max(0, swing) * 0.14; bow.rotation.set(swing - lean, 0, -side * 0.16); off.rotation.set(-swing * 0.35, 0, side * 0.5); body.rotation.x = lean; body.position.z = -0.64 * Math.sin(lean); /* lean without pulling the hand off the ball */ head.rotation.set(-0.12, 0, 0); }
      if (mode === 'cheer') { const j = Math.abs(Math.sin(t * 6 + n)); g.position.y = j * 0.16; for (const s of [-1, 1]) arms[s].rotation.set(0, 0, s * (2.5 + Math.sin(t * 12 + n) * 0.22)); head.rotation.x = -0.15; }
      if (mode === 'sad') { head.rotation.x = 0.42; body.rotation.x = 0.12; }
      if (mode === 'wave') { arms[1].rotation.set(0, 0, 2.5 + Math.sin(t * 7 + n) * 0.3); }
    },
    dispose() { tex.dispose(); g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
}

// Editor with a live 3D preview. onChange gets every new look.
export function mountEditor(root, look, onChange) {
  look = cleanLook(look); root.replaceChildren();
  const cv = document.createElement('canvas'); cv.className = 'who'; const list = document.createElement('div'); list.className = 'parts'; root.append(cv, list);
  const gl = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }), sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 10); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.2;
  sc.add(new T.HemisphereLight('#fff3df', '#7a5f8a', 2)); const d = new T.DirectionalLight('#ffe0b8', 2.6); d.position.set(-1.5, 2.5, 3); sc.add(d); cam.position.set(0, 0.8, 3.1); cam.lookAt(0, 0.62, 0);
  const ball = new T.Mesh(new T.SphereGeometry(0.118, 28, 20), new T.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1 })); sc.add(ball);
  let ch, hop = -9; const build = () => { if (ch) { sc.remove(ch.g); ch.dispose(); } ch = makeCharacter(look); sc.add(ch.g); ball.material.color.set(CLOTH[look.b]); };
  const rows = () => list.replaceChildren(...PARTS.map(([k, name, opts]) => {
    const r = document.createElement('div'), h = document.createElement('span'), box = document.createElement('div'); r.className = 'part'; h.textContent = name; box.className = opts[0][0] === '#' ? 'dots' : 'seg'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
    opts.forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', look[k] === i); if (o[0] === '#') { b.style.background = o; b.setAttribute('aria-label', name + ' ' + (i + 1)); } else b.textContent = o; b.onclick = () => { look[k] = i; for (const q of box.children) q.setAttribute('aria-pressed', q === b); hop = performance.now(); build(); onChange({ ...look }); }; box.append(b); });
    r.append(h, box); return r;
  }));
  build(); rows();
  const ro = new ResizeObserver(() => { const w = cv.clientWidth, h = cv.clientHeight; if (w && h) { gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } }); ro.observe(cv);
  gl.setAnimationLoop(now => { const t = now / 1000, up = now - hop < 700; ch.g.rotation.y = Math.sin(t * 0.7) * 0.5; ch.pose({ mode: up ? 'cheer' : 'wave', t }); ball.position.set(ch.side * -0.46, 0.118, 0.12); gl.render(sc, cam); });
  return { random() { look = randomLook(); hop = performance.now(); build(); rows(); onChange({ ...look }); }, close() { gl.setAnimationLoop(null); ro.disconnect(); ch.dispose(); gl.dispose(); gl.forceContextLoss(); root.replaceChildren(); } };
}

// The 3D scene. Used by the big screen, by friends watching elsewhere, and by the phone's own lane view.
import * as T from 'three';
import { LANE, SPOTS } from './physics.js';
import { makeCharacter, CLOTH, cleanLook, SHOULDER, ARM, SIDE } from './characters.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const COLORS = ['#ff6b57', '#ffc94a', '#2fc4b2', '#a78bff'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// horizon, low sky, high sky, top, sun glow, sunlight, sunlight strength, ambient, town, hills, fog
const TIMES = {
  dusk: { sky: [[1, .60, .36], [.93, .34, .36], [.45, .17, .40], [.13, .08, .25]], glow: [1, .72, .38], sun: '#ffb27a', power: 2.5, hemi: ['#ffc9a8', '#3b2a4d', 0.75], town: '#5b2747', hill: '#7c3450', fog: '#d9727a', deep: [.02, .17, .20], win: 1 },
  day: { sky: [[.80, .92, .95], [.50, .78, .90], [.22, .56, .80], [.10, .36, .66]], glow: [.5, .45, .3], sun: '#fff1d6', power: 3.1, hemi: ['#dff2ff', '#8a7a5a', 1.15], town: '#8fa9ad', hill: '#6f9a78', fog: '#bfe0e6', deep: [.03, .30, .32], win: 0 },
  night: { sky: [[.20, .20, .36], [.10, .11, .27], [.04, .05, .16], [.015, .02, .08]], glow: [.12, .14, .22], sun: '#9fb6ff', power: 1.0, hemi: ['#7f8fd0', '#2a1c38', 0.75], town: '#191732', hill: '#141330', fog: '#23233f', deep: [.01, .05, .10], win: 1 },
};
// ================================ scene ==========================================
export function makeView(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(46, 1, 0.05, 400);
  sc.fog = new T.Fog('#d9727a', 60, 260);
  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...o });
  const add = (g, m, x = 0, y = 0, z = 0, sh = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; sc.add(o); return o; };
  const boxg = (x, y, z) => new T.BoxGeometry(x, y, z);
  const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // sky, with the sun just gone behind the far bank
  const SKY = `uniform vec3 c0,c1,c2,c3,cg;vec3 sky(vec3 d){float h=clamp(d.y,0.,1.);vec3 c=mix(c0,c1,smoothstep(0.,.13,h));c=mix(c,c2,smoothstep(.1,.36,h));c=mix(c,c3,smoothstep(.3,.9,h));float s=max(dot(d,normalize(vec3(-.38,.045,-1.))),0.);return c+cg*(pow(s,900.)*2.+pow(s,18.)*.3);}`;
  const U = { c0: { value: new T.Vector3() }, c1: { value: new T.Vector3() }, c2: { value: new T.Vector3() }, c3: { value: new T.Vector3() }, cg: { value: new T.Vector3() }, deep: { value: new T.Vector3() }, t: { value: 0 } };
  const skyMat = new T.ShaderMaterial({ uniforms: U, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;${SKY}void main(){gl_FragColor=vec4(sky(normalize(d)),1.);\n#include <colorspace_fragment>\n}` });
  const dome = new T.Mesh(new T.SphereGeometry(300, 32, 20), skyMat);
  sc.add(dome);
  const water = new T.Mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: U, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform float t;uniform vec3 deep;${SKY}
      float wv(vec2 p){return sin(p.x*1.3+t*.8)*.5+sin(p.x*.6-p.y*1.9+t*1.1)*.5+sin(p.x*2.9+p.y*3.7-t*1.7)*.3+sin(p.y*6.1+p.x*1.7+t*2.2)*.18;}
      void main(){vec3 v=normalize(w-cameraPosition);float far=length(w-cameraPosition);float k=.09/(1.+far*.03);vec2 p=w.xz*vec2(.7,1.6);
      vec3 n=normalize(vec3(-(wv(p+vec2(.1,0.))-wv(p))*k*6.,1.,-(wv(p+vec2(0.,.1))-wv(p))*k*6.));
      vec3 r=reflect(v,n);r.y=abs(r.y);float f=.12+.88*pow(1.-max(dot(-v,n),0.),3.);vec3 c=mix(deep,sky(r)*.92,f);
      gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
  water.position.y = -1.5; sc.add(water);

  // far bank: hills, a town, a stayed bridge
  const dusk = new T.MeshBasicMaterial({ color: '#5b2747' }), dusk2 = new T.MeshBasicMaterial({ color: '#7c3450' });
  for (let i = 0; i < 9; i++) { const m = new T.Mesh(new T.SphereGeometry(1, 24, 10), dusk2); m.scale.set(38 + rnd() * 25, 7 + rnd() * 9, 8); m.position.set(-170 + i * 42, -3, -215); sc.add(m); }
  const wins = []; for (let i = 0; i < 58; i++) {
    const h = 4 + rnd() * rnd() * 17, w = 3 + rnd() * 4, x = -125 + i * 4.4, b = new T.Mesh(boxg(w, h, 4), dusk); b.position.set(x, h / 2 - 2, -175 - rnd() * 14); sc.add(b);
    if (rnd() < 0.3) { const r = new T.Mesh(new T.ConeGeometry(w * 0.72, w * 0.8, 4).rotateY(Math.PI / 4), dusk); r.position.set(x, h - 2 + w * 0.4, b.position.z); sc.add(r); }
    for (let k = 0; k < h * 0.8; k++) if (rnd() < 0.6) wins.push([x + (rnd() - 0.5) * w * 0.75, rnd() * (h - 2) - 0.5, b.position.z + 2.1]);
  }
  const wm = new T.InstancedMesh(new T.PlaneGeometry(0.42, 0.55), new T.MeshBasicMaterial({ color: '#ffd38a', fog: false }), wins.length), M4 = new T.Matrix4();
  wins.forEach((p, i) => wm.setMatrixAt(i, M4.makeTranslation(...p))); sc.add(wm);
  { const L = (a, b, r = 0.14) => { const v = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(r, r, v.length(), 5), dusk); m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); sc.add(m); }, V = (x, y) => new T.Vector3(x, y, -140);
    const d = new T.Mesh(boxg(170, 0.9, 3), dusk); d.position.set(75, 5, -140); sc.add(d);
    for (const x of [42, 92]) { L(V(x, -2), V(x, 31), 0.8); for (let k = 1; k < 8; k++) { L(V(x, 31 - k), V(x - k * 3.4, 5)); L(V(x, 31 - k), V(x + k * 3.4, 5)); } } }

  // the raft
  const plank = tex(1024, 1024, (g, w, h) => { g.scale(2, 2); w = h = 512; for (let i = 0; i < 8; i++) { const v = 105 + rnd() * 30; g.fillStyle = `rgb(${v + 22},${v * 0.66},${v * 0.52})`; g.fillRect(i * 64, 0, 64, h); g.globalAlpha = 0.12; g.fillStyle = '#2a0f12'; for (let k = 0; k < 14; k++) g.fillRect(i * 64 + rnd() * 60, 0, 1 + rnd() * 2, h); g.globalAlpha = 1; g.fillStyle = '#3a1a1e'; g.fillRect(i * 64, 0, 3, h); const y = rnd() * h; g.fillRect(i * 64, y, 64, 3); } });
  plank.wrapS = plank.wrapT = T.RepeatWrapping; plank.repeat.set(3, 9);
  const deckM = mat('#ffffff', { map: plank, roughness: 0.8 });
  for (const s of [-1, 1]) add(boxg(2.72, 0.24, 26), deckM, s * 2.19, -0.13, -9.6, false);
  const drum = new T.CylinderGeometry(0.5, 0.5, 2.6, 18).rotateX(Math.PI / 2), drumM = mat('#e0503f', { roughness: 0.5 });
  for (const s of [-1, 1]) for (let z = 2; z > -23; z -= 3.1) add(drum, drumM, s * 3.05, -0.85, z);

  // the lane
  const wood = tex(512, 4096, (g, w, h) => {
    const m = y => y / 20.6 * h; // metres from the foul-line end
    for (let i = 0; i < 20; i++) { const a = rnd() * 14; g.fillStyle = `rgb(${232 + a},${178 + a},${116 + a})`; g.fillRect(i * w / 20, 0, w / 20 + 1, h); g.fillStyle = 'rgba(120,60,20,.10)'; for (let k = 0; k < 5; k++) g.fillRect(i * w / 20 + rnd() * 24, 0, 1, h); g.fillStyle = 'rgba(110,55,25,.35)'; g.fillRect(i * w / 20, 0, 1, h); }
    g.fillStyle = '#0f6b74'; g.fillRect(0, h - m(1.32), w, m(0.05));
    for (const k of [-3, -2, -1, 0, 1, 2, 3]) { const x = w / 2 + k * w / 8, y = h - m(1.3 + 4.6 - Math.abs(k) * 0.35 + 0.6); g.beginPath(); g.moveTo(x, y - m(0.42)); g.lineTo(x + 15, y); g.lineTo(x, y - m(0.1)); g.lineTo(x - 15, y); g.fill(); }
    for (const k of [-3, -2, -1, 1, 2, 3]) { g.beginPath(); g.ellipse(w / 2 + k * w / 8, h - m(3.4), 6, m(0.045), 0, 0, 7); g.fill(); }
  });
  add(boxg(LANE.half * 2, 0.12, 20.6), mat('#ffffff', { map: wood, roughness: 0.22 }), 0, -0.06, LANE.end + 10.35, false);
  const gm = mat('#17464d', { roughness: 0.35, side: T.DoubleSide });
  for (const s of [-1, 1]) { const g = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 20.6, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), gm); g.position.set(s * (LANE.half + 0.12), 0, LANE.end + 10.35); g.receiveShadow = true; sc.add(g); add(boxg(0.07, 0.09, 3.4 - LANE.end), mat('#fff3df'), s * (LANE.half + 0.275), -0.005, (3.4 + LANE.end) / 2, false); }
  // the approach: one smooth floor between the side rails, with boards the same width as the lane's
  { const W = LANE.half * 2 + 0.48, Z = 3.37, floor = tex(1024, 2048, (g, w, h) => {
      const n = 29, b = w / n; for (let i = 0; i < n; i++) { const a = rnd() * 16; g.fillStyle = `rgb(${214 + a},${152 + a},${96 + a})`; g.fillRect(i * b, 0, b + 1, h); g.fillStyle = 'rgba(110,55,20,.09)'; for (let k = 0; k < 6; k++) g.fillRect((i + rnd()) * b, 0, 1.5, h); g.fillStyle = 'rgba(95,45,20,.4)'; g.fillRect(i * b, 0, 1.5, h); }
      g.fillStyle = '#0f6b74'; for (const y of [0.22, 0.75]) for (let k = -3; k <= 3; k++) { g.beginPath(); g.ellipse(w / 2 + k * b * 4, h * y, 9, 9 * (h / Z) / (w / W), 0, 0, 7); g.fill(); }
    });
    add(boxg(W, 0.12, Z), mat('#ffffff', { map: floor, roughness: 0.3 }), 0, -0.054, 0.03 + Z / 2, false); }

  // wheelhouse over the pins
  const cream = mat('#fff3df', { roughness: 0.55 }), teal = mat('#0f6b74', { roughness: 0.5 }), coral = mat('#ff6b57', { roughness: 0.5 });
  const zf = LANE.head + 0.75;
  for (const s of [-1, 1]) { add(boxg(0.12, 1.7, 3.2), cream, s * 0.87, 0.72, zf - 1.6); add(boxg(1.5, 1.5, 3.2), teal, s * 1.68, 0.62, zf - 1.62); const p = add(new T.TorusGeometry(0.33, 0.06, 10, 28), cream, s * 1.68, 0.72, zf); p.castShadow = false; const gl2 = new T.Mesh(new T.CircleGeometry(0.32, 28), new T.MeshBasicMaterial({ color: '#ffdf9a' })); gl2.position.set(s * 1.68, 0.72, zf + 0.004); sc.add(gl2); }
  add(boxg(1.8, 1.6, 0.1), mat('#331a3a'), 0, 0.5, LANE.end - 1.1);
  add(boxg(4.9, 1.05, 3.3), cream, 0, 1.93, zf - 1.62); add(boxg(5.3, 0.14, 3.7), coral, 0, 2.52, zf - 1.62);
  add(boxg(2.2, 0.85, 1.8), teal, 0, 3, zf - 1.9); add(boxg(2.5, 0.12, 2.1), coral, 0, 3.48, zf - 1.9);
  const fun = add(new T.CylinderGeometry(0.26, 0.3, 1.1, 20), coral, 1.75, 3.05, zf - 2); fun.rotation.z = -0.06; add(new T.CylinderGeometry(0.275, 0.285, 0.22, 20), cream, 1.77, 3.2, zf - 2);
  const sign = tex(1536, 320, (g, w, h) => { g.fillStyle = '#fff3df'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff6b57'; g.fillRect(0, h - 34, w, 34); g.fillStyle = '#0f6b74'; g.font = '176px "Bowlby One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SPLAV STRIKE', w / 2, h / 2 - 10, w - 120); });
  const sg = new T.Mesh(new T.PlaneGeometry(4.6, 0.96), new T.MeshBasicMaterial({ map: sign })); sg.position.set(0, 1.93, zf + 0.04); sc.add(sg);
  document.fonts?.load('176px "Bowlby One"').then(() => { const g = sign.image.getContext('2d'); g.fillStyle = '#fff3df'; g.fillRect(0, 0, 1536, 286); g.fillStyle = '#0f6b74'; g.font = '176px "Bowlby One", Impact, sans-serif'; g.fillText('SPLAV STRIKE', 768, 150, 1416); sign.needsUpdate = true; }).catch(() => {});
  const pl = new T.PointLight("#ffe2b0", 5, 6, 1.6); pl.position.set(0, 1.25, LANE.head + 0.55); sc.add(pl);

  // railings, bulbs, buoys
  const post = new T.CylinderGeometry(0.045, 0.055, 1.05, 10), tall = new T.CylinderGeometry(0.05, 0.06, 3.1, 10), bulbs = [];
  for (const s of [-1, 1]) {
    for (let z = 3; z > -18; z -= 2) add(post, cream, s * 3.4, 0.5, z);
    for (const y of [0.55, 1]) add(boxg(0.06, 0.06, 20.4), cream, s * 3.4, y, -7, false);
    for (let z = 2; z > -18; z -= 6.4) { add(tall, teal, s * 3.4, 1.55, z); for (let k = 0; k <= 10; k++) { const u = k / 10; bulbs.push([s * 3.4, 3.05 - Math.sin(u * Math.PI) * 0.6, z - u * 6.4]); } }
    for (let z = 0; z > -16; z -= 5) { const r = add(new T.TorusGeometry(0.3, 0.095, 10, 26).rotateY(Math.PI / 2), coral, s * 3.33, 0.62, z); r.castShadow = false; }
  }
  for (let k = 0; k <= 16; k++) { const u = k / 16; bulbs.push([-3.4 + u * 6.8, 3.05 - Math.sin(u * Math.PI) * 0.35, -10.8]); }
  const bm = new T.InstancedMesh(new T.SphereGeometry(0.06, 10, 8), new T.MeshBasicMaterial({ color: '#fff0bf' }), bulbs.length); bulbs.forEach((p, i) => bm.setMatrixAt(i, M4.makeTranslation(...p))); sc.add(bm);
  const glow = tex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,205,120,.75)'); r.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const gg = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(bulbs.flat(), 3)); sc.add(new T.Points(gg, new T.PointsMaterial({ map: glow, size: 0.55, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));

  // ducks on the rail
  const ducks = []; const flock = new T.Group(); sc.add(flock); { const body = new T.SphereGeometry(0.17, 20, 14), head = new T.SphereGeometry(0.1, 18, 12), beak = new T.ConeGeometry(0.045, 0.12, 10).rotateX(Math.PI / 2), eye = new T.SphereGeometry(0.016, 8, 6), tail = new T.ConeGeometry(0.08, 0.17, 10), wing = new T.SphereGeometry(0.11, 14, 10);
    const cols = [['#8a5a44', '#0f6b74'], ['#fff3df', '#fff3df'], ['#c98b5e', '#7a4632'], ['#ffc94a', '#ffc94a']], by = mat('#ff9a3d'), ink = mat('#1d0f22', { roughness: 0.2 });
    for (let i = 0; i < 12; i++) {
      const g = new T.Group(), s = i % 2 ? 1 : -1, c = cols[i * 7 % 4], a = mat(c[0]), b = mat(c[1]), p = (ge, m, x, y, z, q) => { const o = new T.Mesh(ge, m); o.position.set(x, y, z); if (q) o.scale.set(...q); o.castShadow = true; g.add(o); return o; };
      p(body, a, 0, 0.15, 0, [0.85, 0.85, 1.2]); p(head, b, 0, 0.38, 0.12); p(beak, by, 0, 0.365, 0.25, [1.4, 0.6, 1]); p(tail, a, 0, 0.22, -0.21).rotation.x = -0.9; for (const e of [-1, 1]) { p(eye, ink, e * 0.055, 0.41, 0.195); p(wing, a, e * 0.12, 0.17, -0.02, [0.35, 0.7, 1.2]); }
      g.position.set(s * 3.4, 1.03, -3.2 - i * 1.15 - rnd() * 0.5); g.rotation.y = -s * (Math.PI / 2 - 0.35); flock.add(g); ducks.push({ g, y: 1.03, k: rnd() * 6, r: g.rotation.y });
    } }
  // a little boat going by
  const boat = new T.Group(); { const h = new T.Mesh(boxg(6, 0.9, 1.9), cream), c = new T.Mesh(boxg(2.6, 1.1, 1.5), coral), l = new T.Mesh(new T.SphereGeometry(0.14, 8, 8), new T.MeshBasicMaterial({ color: '#fff0bf' })), w = new T.Mesh(boxg(2.2, 0.4, 1.54), new T.MeshBasicMaterial({ color: '#ffdf9a' })); c.position.set(-0.6, 0.95, 0); w.position.set(-0.6, 1.05, 0); l.position.set(-0.6, 2, 0); boat.add(h, c, w, l); boat.position.set(-40, -1, -48); sc.add(boat); }

  // pins in striped sailor shirts
  const prof = [[0, 0.0255], [0.012, 0.029], [0.05, 0.041], [0.085, 0.053], [0.115, 0.0605], [0.15, 0.058], [0.185, 0.047], [0.215, 0.034], [0.245, 0.0248], [0.262, 0.0234], [0.285, 0.026], [0.315, 0.0318], [0.34, 0.0325], [0.36, 0.027], [0.374, 0.015], [0.381, 0.0001]];
  const pts = [new T.Vector2(0.0001, 0)], curve = new T.SplineCurve(prof.map(p => new T.Vector2(p[1] * 1.06, p[0]))); pts.push(...curve.getPoints(110));
  const pg = new T.LatheGeometry(pts, 24), pc = [], navy = new T.Color('#1b3f63'), wht = new T.Color('#fffaf0'), red = new T.Color('#ff4f42'), P = pg.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), c = y > 0.246 && y < 0.264 ? red : y > 0.07 && y < 0.225 && (y - 0.07) % 0.034 < 0.015 ? navy : wht; pc.push(c.r, c.g, c.b); }
  pg.setAttribute('color', new T.Float32BufferAttribute(pc, 3)); pg.translate(0, -0.142, 0);
  const pm = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const pins = SPOTS.map(() => add(pg, pm));
  const bar = new T.Group(); { const b = new T.Mesh(boxg(1.5, 0.26, 0.07), coral), s = new T.Mesh(boxg(1.5, 0.07, 0.075), cream); b.castShadow = true; bar.add(b, s); sc.add(bar); }

  // the ball
  const bt = tex(512, 256, () => {}), ballM = new T.MeshPhysicalMaterial({ map: bt, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }), ball = add(new T.SphereGeometry(LANE.R, 40, 28), ballM);
  let painted = ''; function paintBall(c) {
    if (painted === c) return; painted = c; const g = bt.image.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 46; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,.28)' : 'rgba(60,10,50,.22)'; g.lineWidth = 2 + Math.random() * 9; g.beginPath(); const x = Math.random() * 512, y = Math.random() * 256; g.moveTo(x, y); g.bezierCurveTo(x + 60, y - 50, x + 90, y + 60, x + 170, y + Math.random() * 60 - 30); g.stroke(); }
    g.fillStyle = '#22101f'; for (const [x, y] of [[372, 70], [396, 70], [384, 98]]) { g.beginPath(); g.ellipse(x, y, 8, 7, 0, 0, 7); g.fill(); } bt.needsUpdate = true;
  } paintBall(COLORS[0]);
  // a rack of spare balls beside the approach
  add(boxg(0.42, 0.4, 1.5), teal, 1.35, 0.18, 0.5); COLORS.forEach((c, i) => add(new T.SphereGeometry(0.118, 24, 18), new T.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 1 }), 1.35, 0.48, 0.02 + i * 0.3));

  // aiming line
  const guide = new T.Group(); for (let i = 0; i < 15; i++) { const m = new T.Mesh(new T.PlaneGeometry(0.05, 0.42).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0f6b74', transparent: true, opacity: 0.9 - i * 0.045, depthWrite: false })); m.position.set(0, 0.004, -0.9 - i * 0.8); guide.add(m); } sc.add(guide);

  // bumpers, raised only when switched on
  const rails = new T.Group(); for (const s of [-1, 1]) { const m = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 18.4, 12).rotateX(Math.PI / 2), coral); m.position.set(s * (LANE.half + 0.05), 0.13, -9.1); m.castShadow = true; rails.add(m); } rails.visible = false; sc.add(rails);

  // the crew
  let crew = [], crewKey = ''; const crates = [0.42, 0.24, 0.12, 0.02].map(h => { const m = new T.Mesh(boxg(0.62, h, 0.62), cream); m.castShadow = m.receiveShadow = true; m.visible = false; m.userData.h = h; sc.add(m); return m; });
  const side = () => crew[cur]?.side || 1; let cur = 0;
  function setCrew(looks) { const k = JSON.stringify(looks); if (k === crewKey) return; crewKey = k; for (const c of crew) { sc.remove(c.g); c.dispose(); } crew = looks.map(l => { const c = makeCharacter(l); sc.add(c.g); return c; }); }

  // confetti
  const CN = 170, conf = new T.InstancedMesh(new T.PlaneGeometry(0.07, 0.045), new T.MeshBasicMaterial({ side: T.DoubleSide }), CN), bits = []; conf.frustumCulled = false; conf.visible = false; sc.add(conf);
  for (let i = 0; i < CN; i++) { conf.setColorAt(i, new T.Color([...COLORS, '#fff3df'][i % 5])); bits.push({ p: new T.Vector3(), v: new T.Vector3(), r: new T.Euler() }); }
  let partyT = 9, confT = 9; const party = () => { confT = 0; bits.forEach(b => { b.p.set((Math.random() - 0.5) * 1.6, 0.5, LANE.head + 0.9); b.v.set((Math.random() - 0.5) * 5, 3 + Math.random() * 4, 1 + Math.random() * 5); }); };

  const hemi = new T.HemisphereLight(); sc.add(hemi);
  const sun = new T.DirectionalLight('#ffb27a', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.022; Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -5, near: 1, far: 30 }); sc.add(sun, sun.target);

  let cfg = { quality: 'auto', time: '', guide: 'full', cam: 'follow', confetti: true, ducks: true }, ratio = 1.5, slow = 0, slowT = 0;
  const size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; gl.setPixelRatio(Math.min(devicePixelRatio, ratio)); gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 62 : 43; cam.updateProjectionMatrix(); };
  new ResizeObserver(size).observe(canvas);
  function look3(t) {
    const p = TIMES[t] || TIMES.dusk; ['c0', 'c1', 'c2', 'c3'].forEach((k, i) => U[k].value.set(...p.sky[i])); U.cg.value.set(...p.glow); U.deep.value.set(...p.deep);
    sc.fog.color.set(p.fog); dusk.color.set(p.town); dusk2.color.set(p.hill); wm.visible = !!p.win; sun.color.set(p.sun); sun.intensity = p.power; hemi.color.set(p.hemi[0]); hemi.groundColor.set(p.hemi[1]); hemi.intensity = p.hemi[2];
    const s = new T.Scene(); s.add(new T.Mesh(dome.geometry, skyMat)); const g = new T.PMREMGenerator(gl); sc.environment?.dispose(); sc.environment = g.fromScene(s, 0, 1, 400).texture; g.dispose(); sc.environmentIntensity = t === 'night' ? 0.9 : 0.55;
  }
  function settings(c) {
    const o = cfg; cfg = { ...cfg, ...c }; if (cfg.time !== o.time) look3(cfg.time);
    flock.visible = cfg.ducks; rails.visible = !!cfg.bumpers;
    if (cfg.quality !== o.quality || !settings.done) { settings.done = true; ratio = cfg.quality === 'low' ? 0.8 : cfg.quality === 'high' ? 2 : 1.5; const sh = cfg.quality !== 'low'; if (gl.shadowMap.enabled !== sh) { gl.shadowMap.enabled = sh; sc.traverse(m => { if (m.material) m.material.needsUpdate = true; }); } size(); }
  }
  const eye = new T.Vector3(3, 2.4, 3), look = new T.Vector3(0, 0.5, -9), E = new T.Vector3(), K = new T.Vector3(), ax = new T.Vector3(), q = new T.Quaternion(), O = new T.Object3D();
  let time = 0, first = true, eventT = 9, event = '';
  // s: phase, aim, sw (arm swing, radians), hold, bz (ball z), clock, cur, ranks
  function draw(dt, s) {
    time += dt; eventT += dt; partyT += dt; U.t.value = calm ? 0 : time; cur = s.cur || 0;
    const sd = side(), lobby = s.phase === 'lobby', wide = cam.aspect > 1;
    if (lobby) { const a = calm ? 0 : Math.sin(time * 0.15); E.set((wide ? -0.7 : 0) + a * 0.25, 1.35, wide ? 2.6 : 3.4); K.set(wide ? -0.7 : 0, 0.75, -3); }
    else if (s.phase === 'over') { E.set(wide ? 0.5 : 0, 1.35, LANE.head + 6.4); K.set(wide ? 0.5 : 0, 0.85, LANE.head + 2); }
    else if (s.phase === 'aim' || s.phase === 'throw' || s.phase === 'oops' || (s.phase === 'roll' && s.clock < 0.4) || cfg.cam === 'stay') { E.set(s.aim.x * 0.6 + sd * 0.32, 1.62, s.phase === 'oops' ? 4.4 : 3.1); K.set(s.aim.x * 0.3 + sd * 0.06, -0.75, -9); }
    else { const z = s.phase === 'roll' ? Math.max(s.bz + 2.6, LANE.head + 2.7) : LANE.head + 2.7, near = clamp((z - LANE.head - 2.7) / 12, 0, 1); E.set(0.12, lerp(1.28, 1.05, near), z); K.set(0, 0.16, Math.max(z - 6, LANE.head - 0.3)); }
    const k = first ? 1 : 1 - Math.exp(-dt * (s.phase === 'roll' ? 7 : 3.4)); eye.lerp(E, k); look.lerp(K, k); first = false; cam.position.copy(eye); cam.lookAt(look);
    const lz = lobby ? -1.2 : clamp(look.z, LANE.head, -1.5) * 0.4 + clamp(eye.z - 3, LANE.head, -1) * 0.6; sun.position.set(-3.6, 8, lz + (lobby || s.phase === 'over' ? 6 : 3.5)); sun.target.position.set(0, 0, lz);
    // who stands where
    crates.forEach(c => { c.visible = false; });
    crew.forEach((c, i) => {
      const happy = eventT < 2.4 && event === 'good', low = eventT < 2 && event === 'bad';
      if (lobby) { const n = crew.length; c.g.position.set((wide ? 0.25 : 0) + (i - (n - 1) / 2) * 0.72, 0, -1.7); c.g.rotation.y = -0.08 * (i - (n - 1) / 2); c.pose({ mode: 'wave', t: time * 0.8, n: i * 1.7 }); }
      else if (s.phase === 'over') {
        const r = s.ranks?.[i] ?? i, slot = [0, -1, 1, 2][i === undefined ? 0 : order(s.ranks, i)], b = crates[Math.min(r, 3)], x = slot * 0.78 - (crew.length > 3 ? 0.35 : 0), q = crates[order(s.ranks, i)];
        q.scale.y = b.userData.h / q.userData.h; q.position.set(x, b.userData.h / 2, LANE.head + 2); q.visible = true; c.g.rotation.y = 0; c.pose({ mode: r === 0 ? 'cheer' : 'wave', t: time * (r ? 0.6 : 1), n: i }); c.g.position.x = x; c.g.position.z = LANE.head + 2; c.g.position.y += b.userData.h;
      } else if (i === cur && s.phase !== 'sweep') {
        const x = s.aim.x - c.side * SIDE * c.tall; c.g.rotation.y = Math.PI;
        c.pose({ mode: s.phase === 'aim' || s.phase === 'throw' ? 'bowl' : s.phase === 'oops' ? 'sad' : 'through', swing: s.phase === 'roll' ? -(0.2 + 1.9 * ease(s.clock / 0.24)) * Math.exp(-Math.max(0, s.clock - 0.6) * 1.4) : -s.sw, t: time, n: i }); c.g.position.x = x; c.g.position.z = 0.16;
      } else {
        const w = (i - cur + crew.length) % crew.length; c.g.position.set(-1.35 - (w % 2) * 0.55, 0, -1.4 - w * 0.75); c.g.rotation.y = s.phase === 'aim' || s.phase === 'throw' ? 0.5 : Math.PI - 0.3; c.pose({ mode: happy ? 'cheer' : low ? 'sad' : 'idle', t: time, n: i * 1.3 });
        if (i === cur) { c.g.position.set(s.aim.x - c.side * SIDE * c.tall, c.g.position.y, 0.16); c.g.rotation.y = Math.PI; }
      }
    });
    guide.visible = s.phase === 'aim' && cfg.guide !== 'off'; guide.children.forEach((m, i) => { m.visible = cfg.guide === 'full' || i < 5; }); guide.position.set(s.aim.x, 0, 0); guide.rotation.y = -s.aim.a * Math.PI / 180;
    ducks.forEach(d => { const hop = partyT < 2.6 && !calm ? Math.abs(Math.sin(partyT * 8 + d.k)) * 0.32 * (1 - partyT / 2.6) : 0; d.g.position.y = d.y + hop; d.g.rotation.y = d.r + Math.sin(time * 0.7 + d.k * 3) * 0.22; });
    if (!calm) { boat.position.x += dt * 1.1; if (boat.position.x > 75) boat.position.x = -75; boat.position.y = -1.05 + Math.sin(time) * 0.07; }
    conf.visible = confT < 3 && !calm; confT += dt;
    if (conf.visible) { bits.forEach((b, i) => { b.v.y -= 6 * dt; b.v.multiplyScalar(1 - dt * 1.3); b.p.addScaledVector(b.v, dt); O.position.copy(b.p); O.rotation.set(time * 5 + i, time * 3 + i * 2, i); O.updateMatrix(); conf.setMatrixAt(i, O.matrix); }); conf.instanceMatrix.needsUpdate = true; }
    // keep it smooth: drop resolution when frames take too long
    if (cfg.quality === 'auto' && dt > 0) { slow = lerp(slow, dt, 0.04); slowT += dt; if (slowT > 2.5 && slow > 0.026 && ratio > 0.7) { ratio *= 0.8; slowT = 0; size(); } }
    gl.render(sc, cam);
  }
  const order = (ranks, i) => { if (!ranks) return i; let n = 0; ranks.forEach((r, j) => { if (r < ranks[i] || (r === ranks[i] && j < i)) n++; }); return n; };
  settings({ time: 'dusk' });
  return {
    gl, ball, pins, bar, draw, settings, setCrew, side, paintBall,
    ballColor: (l, slot) => paintBall(CLOTH[cleanLook(l).b] || COLORS[slot]),
    react(kind) { eventT = 0; event = kind; if (kind === 'good') { partyT = 0; if (cfg.confetti) party(); } },
    hopDucks() { partyT = 0; },
    // where the ball sits in the bowler's hand
    held(aim, sw, holding) { const t = crew[cur]?.tall || 1, y = SHOULDER * t, L = (ARM + (holding ? 0 : 0.02)) * t; ball.position.set(aim.x, y - L * Math.cos(sw), 0.12 - Math.sin(sw) * L); },
    spin(v, a) { ax.set(v.z, 0, -v.x).normalize(); ball.quaternion.premultiply(q.setFromAxisAngle(ax, a)); },
    stop() { gl.setAnimationLoop(null); }, 
  };
}

// Ball + pin physics. No drawing in here, so it can also be tuned from Node (see tune.mjs).
import * as C from 'cannon-es';

export const LANE = { half: 0.527, head: -18.29, end: -19.36, gutter: 0.24, R: 0.118 };
const G = { LANE: 1, BALL: 2, PIN: 4 };
const DT = 1 / 180;
const COM = 0.142; // height of a pin's centre of mass above its base

// ten spots, front to back
export const SPOTS = [];
for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) SPOTS.push([(i - r / 2) * 0.3048, LANE.head - r * 0.264]);

// a pin is a stack of spheres (cheap, smooth hits) standing on a small flat foot
// easy uses these slightly generous widths; SLIM is a real pin
const SLIM = [0.036, 0.052, 0.0605, 0.054, 0.036, 0.024, 0.026, 0.031];
const LEVELS = { easy: { slim: 0, ball: 0.118, pop: 0 }, medium: { slim: 0.35, ball: 0.115, pop: 0.05 }, hard: { slim: 1, ball: 0.109, pop: 0.2 } };
const STACK = [[0.052, 0.038], [0.088, 0.058], [0.125, 0.068], [0.17, 0.062], [0.215, 0.045], [0.26, 0.033], [0.3, 0.034], [0.342, 0.038]];

export class Alley {
  constructor(onHit) {
    this.opt = { weight: 1, oil: 0.5, lively: 0.6, bumpers: false };
    this.onHit = onHit || (() => {});
    const w = (this.world = new C.World({ gravity: new C.Vec3(0, -9.82, 0) }));
    w.allowSleep = true;
    w.solver.iterations = 14;
    w.defaultContactMaterial.contactEquationStiffness = 2e7;
    const lane = new C.Material('lane'), ball = new C.Material('ball'), pin = new C.Material('pin');
    const pair = (a, b, friction, restitution) => w.addContactMaterial(new C.ContactMaterial(a, b, { friction, restitution, contactEquationStiffness: 2e7, contactEquationRelaxation: 3 }));
    pair(lane, ball, 0.01, 0.12); pair(lane, pin, 0.32, 0.25); pair(pin, pin, 0.08, 0.75); pair(ball, pin, 0.06, 0.6);
    this.pp = w.getContactMaterial(pin, pin); this.bp = w.getContactMaterial(ball, pin);
    const box = (hx, hy, hz, x, y, z) => {
      const b = new C.Body({ mass: 0, material: lane, collisionFilterGroup: G.LANE, collisionFilterMask: G.BALL | G.PIN });
      b.addShape(new C.Box(new C.Vec3(hx, hy, hz))); b.position.set(x, y, z); w.addBody(b); return b;
    };
    const mid = (2 + LANE.end) / 2, hl = (2 - LANE.end) / 2, out = LANE.half + LANE.gutter;
    box(LANE.half, 0.5, hl, 0, -0.5, mid);                       // lane
    for (const s of [-1, 1]) {
      box(LANE.gutter / 2, 0.4, hl, s * (LANE.half + LANE.gutter / 2), -0.52, mid); // gutter floor
      box(0.1, 0.5, hl, s * (out + 0.1), -0.42, mid);            // gutter outer edge
      box(0.1, 1.2, 1.6, s * (out + 0.1), 0, LANE.end + 0.2);    // side walls round the pins
    }
    box(2, 0.3, 1, 0, -1, LANE.end - 1);                         // pit
    box(2, 2, 0.1, 0, 0, LANE.end - 1.15);                       // back cushion

    const b = (this.ball = new C.Body({ mass: 8.5, material: ball, collisionFilterGroup: G.BALL, collisionFilterMask: G.LANE | G.PIN, linearDamping: 0.01, angularDamping: 0.2 }));
    b.addShape(new C.Sphere(LANE.R)); b.allowSleep = false;
    this.pins = SPOTS.map(() => {
      const p = new C.Body({ mass: 1.35, material: pin, collisionFilterGroup: G.PIN, collisionFilterMask: G.LANE | G.BALL | G.PIN, linearDamping: 0.05, angularDamping: 0.16 });
      for (const [h, r] of STACK) p.addShape(new C.Sphere(r), new C.Vec3(0, h - COM, 0));
      const foot = new C.Cylinder(0.029, 0.029, 0.03, 10);
      foot.collisionFilterGroup = G.PIN; foot.collisionFilterMask = G.LANE;
      p.addShape(foot, new C.Vec3(0, 0.015 - COM, 0));
      p.inertia.set(0.0115, 0.0021, 0.0115); p.invInertia.set(1 / 0.0115, 1 / 0.0021, 1 / 0.0115);
      p.updateMassProperties = () => {};
      p.updateInertiaWorld(true);
      p.sleepSpeedLimit = 0.12; p.sleepTimeLimit = 0.25;
      p.addEventListener('collide', e => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 0.5) this.onHit(e.body === this.ball ? 'ball' : e.body.mass ? 'pin' : 'floor', v, p.position.x);
      });
      w.addBody(p); return p;
    });
    this.acc = 0; this.rolling = false; this.rack();
  }
  rack() {
    this.standing = SPOTS.map(() => true);
    this.pins.forEach((p, i) => this.place(i, SPOTS[i][0], SPOTS[i][1]));
    this.stow();
  }
  place(i, x, z, q) {
    const p = this.pins[i];
    p.position.set(x, COM, z); q ? p.quaternion.copy(q) : p.quaternion.set(0, 0, 0, 1);
    p.velocity.setZero(); p.angularVelocity.setZero();
    p.previousPosition.copy(p.position); p.interpolatedPosition.copy(p.position); p.interpolatedQuaternion.copy(p.quaternion);
    p.aabbNeedsUpdate = true; p.sleep();
  }
  stow() { if (this.ball.world) this.world.removeBody(this.ball); this.rolling = false; }
  // weight 0.6..1.5, oil 0..1 (more = the ball hooks later), lively 0..1 (how hard pins bounce), bumpers on/off
  tune(o) {
    Object.assign(this.opt, o); const k = this.opt;
    this.ball.mass = 8.5 * k.weight; this.ball.updateMassProperties();
    const l = LEVELS[k.level] || LEVELS.easy; // harder: true-size pins and ball, and pins that carry less
    this.pp.restitution = 0.51 + 0.4 * k.lively - l.pop; this.bp.restitution = 0.42 + 0.3 * k.lively - l.pop * 0.6;
    this.r = l.ball; const bs = this.ball.shapes[0]; bs.radius = l.ball; bs.updateBoundingSphereRadius(); this.ball.updateBoundingRadius(); this.ball.aabbNeedsUpdate = true;
    for (const p of this.pins) { STACK.forEach(([, r], i) => { const s = p.shapes[i]; s.radius = r + (SLIM[i] - r) * l.slim; s.updateBoundingSphereRadius(); }); p.updateBoundingRadius(); p.aabbNeedsUpdate = true; }
  }
  // loft: 0..1, how high the ball is thrown before it lands
  // x: start position (m), angle: degrees (+ right), speed: m/s, spin: -1..1 (+ curves right)
  throwBall({ x, angle, speed, spin, loft = 0 }) {
    const b = this.ball, a = angle * Math.PI / 180;
    b.position.set(x, LANE.R + 0.03 + loft * 0.4, -0.2); b.velocity.set(Math.sin(a) * speed, loft ? 0.4 + loft * 1.9 : -0.2, -Math.cos(a) * speed);
    this.air = loft > 0.05 ? loft : 0;
    b.angularVelocity.set(-speed / LANE.R, 0, 0); b.quaternion.set(0, 0, 0, 1);
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position);
    this.spin = spin; this.gutter = false; this.t = 0; this.calm = 0; this.touched = false;
    if (!b.world) this.world.addBody(b);
    this.rolling = true;
  }
  sub() {
    const b = this.ball;
    if (this.rolling) {
      this.t += DT;
      if (this.air && this.t > 0.08 && b.position.y < LANE.R + 0.012) { // it lands: a thud, and some speed is lost
        this.onHit('thud', 2 + this.air * 5, b.position.x); b.velocity.scale(1 - 0.1 * this.air, b.velocity); this.air = 0;
      }
      if (this.opt.bumpers && b.position.z > LANE.head - 0.2) {
        const lim = LANE.half - LANE.R * 0.85;
        if (Math.abs(b.position.x) > lim) { const s = Math.sign(b.position.x); b.position.x = s * lim; if (b.velocity.x * s > 0) { if (b.velocity.x * s > 0.15) this.onHit('thud', 1.2, s); b.velocity.x *= -0.7; this.spin *= 0.5; } }
      }
      if (!this.gutter && b.position.y < LANE.R - 0.05 && b.position.z > LANE.head + 0.5) this.gutter = true;
      if (!this.gutter && !this.air && b.position.z > LANE.head) {
        const grip = Math.min(1, Math.max(0.1, (-b.position.z - 3.5 - 7 * this.opt.oil) / 5)); // slides on oil, then bites
        b.force.x += b.mass * this.spin * 1.35 * grip;
      }
      if (this.gutter && b.velocity.z > -2 && b.position.z > LANE.end) b.velocity.z = -2;
      if (!this.gutter && b.velocity.z > -1.5 && b.position.z > LANE.head + 0.6) b.velocity.z = -1.5;
    }
    this.world.step(DT);
  }
  step(dt) {
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= DT) { this.acc -= DT; this.sub(); }
    if (this.rolling) {
      const busy = this.pins.some((p, i) => this.standing[i] && p.sleepState !== C.Body.SLEEPING && p.position.y > -0.2 && p.velocity.length() + p.angularVelocity.length() * 0.1 > 0.09);
      const past = this.ball.position.z < LANE.end - 0.05;
      if (past && !this.past) { this.past = this.t; } if (!past) this.past = 0;
      this.calm = past && !busy ? this.calm + dt : 0;
    }
  }
  // true once the ball is gone and the pins have stopped moving
  settled() { return this.rolling && ((this.past && this.t - this.past > 0.5 && this.calm > 0.25) || (this.past && this.t - this.past > 3) || this.t > 16); }
  isUp(i) {
    const p = this.pins[i], q = p.quaternion, up = 1 - 2 * (q.x * q.x + q.z * q.z);
    return this.standing[i] && up > 0.92 && p.position.y > COM - 0.03 && p.position.z > LANE.end;
  }
  // pins knocked over by this ball; the fallen are marked as gone
  count() {
    const down = [];
    for (let i = 0; i < 10; i++) if (this.standing[i] && !this.isUp(i)) { this.standing[i] = false; down.push(i); }
    return down;
  }
  hide(i) { const p = this.pins[i]; p.velocity.setZero(); p.angularVelocity.setZero(); p.position.set(5 + i, -5, 5); p.interpolatedPosition.copy(p.position); p.aabbNeedsUpdate = true; p.sleep(); }
}

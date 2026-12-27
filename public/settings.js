// Settings lists for the big screen and the phone, saved on each device, and the panel that shows them.
const pct = v => v + '%';
export const SCREEN = [
  ['Throwing', [
    { k: 'str', label: 'Phone swing strength', type: 'range', min: 40, max: 200, step: 5, def: 100, fmt: pct, lo: 'Softer throw', hi: 'Stronger throw' },
    { k: 'curve', label: 'Curve from wrist twist', type: 'range', min: 0, max: 200, step: 10, def: 100, fmt: pct, lo: 'None', hi: 'Wild' },
    { k: 'assist', label: 'Straightening help', type: 'range', min: 0, max: 100, step: 5, def: 40, fmt: pct, lo: 'Every wobble counts', hi: 'Follows your aim' },
    { k: 'speed', label: 'Ball speed', type: 'range', min: 70, max: 130, step: 5, def: 100, fmt: pct, lo: 'Slow', hi: 'Fast' },
    { k: 'weight', label: 'Ball weight', type: 'range', min: 60, max: 150, step: 5, def: 100, fmt: v => (v * 0.07).toFixed(1) + ' kg', lo: 'Light', hi: 'Heavy' },
    { k: 'loft', label: 'Letting go late lofts the ball', type: 'bool', def: true },
    { k: 'back', label: 'Ball can slip out backwards', type: 'bool', def: false, help: 'Happens if you let go during the backswing. You get the ball back.' }]],
  ['Lane', [
    { k: 'oil', label: 'Lane oil', type: 'range', min: 0, max: 100, step: 10, def: 50, fmt: pct, lo: 'Dry, curves early', hi: 'Oily, curves late' },
    { k: 'lively', label: 'Pin bounce', type: 'range', min: 0, max: 100, step: 10, def: 60, fmt: pct, lo: 'Calm', hi: 'Lively' },
    { k: 'bumpers', label: 'Bumpers, no gutter balls', type: 'bool', def: false },
    { k: 'line', label: 'Aiming line', type: 'seg', opts: [['auto', 'By difficulty'], ['full', 'Long'], ['short', 'Short'], ['off', 'Off']], def: 'auto' }]],
  ['Game', [
    { k: 'level', label: 'Difficulty', type: 'seg', opts: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], def: 'medium', help: 'Harder levels use true-size pins that carry less, count more of your arm’s wobble, and shorten the aiming line.' },
    { k: 'frames', label: 'Frames', type: 'seg', opts: [[3, '3'], [5, '5'], [10, '10']], def: 10 },
    { k: 'kb', label: 'Add a keyboard player', type: 'bool', def: false },
    { k: 'order', label: 'Who starts a rematch', type: 'seg', opts: [['same', 'Same order'], ['win', 'Winner'], ['last', 'Last place']], def: 'same' },
    { k: 'limit', label: 'Time for each throw', type: 'seg', opts: [[0, 'No limit'], [60, '60 s'], [30, '30 s']], def: 0, help: 'When time runs out, the ball rolls by itself.' }]],
  ['Picture', [
    { k: 'time', label: 'Time of day', type: 'seg', opts: [['dusk', 'Dusk'], ['day', 'Day'], ['night', 'Night']], def: 'dusk' },
    { k: 'cam', label: 'Camera', type: 'seg', opts: [['follow', 'Follow the ball'], ['stay', 'Stay behind']], def: 'follow' },
    { k: 'quality', label: 'Quality', type: 'seg', opts: [['auto', 'Auto'], ['low', 'Fast'], ['high', 'Sharp']], def: 'auto' },
    { k: 'ducks', label: 'Ducks on the rail', type: 'bool', def: true },
    { k: 'confetti', label: 'Confetti', type: 'bool', def: true },
    { k: 'hints', label: 'Hints at the bottom', type: 'bool', def: true }]],
  ['Sound', [
    { k: 'vol', label: 'Everything', type: 'range', min: 0, max: 100, step: 5, def: 80, fmt: pct },
    { k: 'fx', label: 'Ball and pins', type: 'range', min: 0, max: 100, step: 5, def: 100, fmt: pct },
    { k: 'crowd', label: 'Ducks and cheers', type: 'range', min: 0, max: 100, step: 5, def: 80, fmt: pct },
    { k: 'music', label: 'Music', type: 'range', min: 0, max: 100, step: 5, def: 30, fmt: pct }]],
];
export const PHONE = [
  ['Swing', [
    { k: 'my', label: 'My swing strength', type: 'range', min: 40, max: 200, step: 5, def: 100, fmt: pct, lo: 'Softer throw', hi: 'Stronger throw' },
    { k: 'mycurve', label: 'My curve', type: 'range', min: 0, max: 200, step: 10, def: 100, fmt: pct, lo: 'None', hi: 'Wild' },
    { k: 'mode', label: 'How I throw', type: 'seg', opts: [['swing', 'Swing'], ['flick', 'Flick']], def: 'swing' },
    { k: 'tilt', label: 'Stand and aim by moving the phone', type: 'bool', def: false, help: 'Lean the phone left or right to move, turn it left or right to aim. Holding the ball locks both.' },
    { k: 'tsens', label: 'Stand and aim sensitivity', type: 'range', min: 40, max: 200, step: 10, def: 100, fmt: pct, lo: 'Fine', hi: 'Quick' },
    { k: 'smooth', label: 'Stand and aim smoothing', type: 'range', min: 0, max: 100, step: 10, def: 60, fmt: pct, lo: 'Instant', hi: 'Very smooth' }]],
  ['Phone', [
    { k: 'lane', label: 'Show the lane on this phone', type: 'bool', def: false, help: 'For playing away from the big screen. Uses more battery.' },
    { k: 'vib', label: 'Vibration', type: 'bool', def: true, help: 'iPhones don’t allow this in a browser.' },
    { k: 'snd', label: 'Sounds on this phone', type: 'bool', def: true }]],
];
export function load(schema, key) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('splav.' + key)) || {}; } catch { /* defaults */ }
  const v = {};
  for (const [, items] of schema) for (const s of items) {
    const x = saved[s.k];
    v[s.k] = s.type === 'range' ? (typeof x === 'number' && x >= s.min && x <= s.max ? x : s.def) : s.type === 'bool' ? (typeof x === 'boolean' ? x : s.def) : (s.opts.some(o => o[0] === x) ? x : s.def);
  }
  return v;
}
export const save = (key, v) => { try { localStorage.setItem('splav.' + key, JSON.stringify(v)); } catch { /* private mode */ } };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export function panel(root, schema, v, onChange) {
  let tab = 0;
  const draw = () => {
    const tabs = el('div', 'tabs'); tabs.setAttribute('role', 'tablist');
    schema.forEach(([name], i) => { const b = el('button', '', name); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === tab); b.onclick = () => { tab = i; draw(); root.querySelectorAll('[role=tab]')[i].focus(); }; tabs.append(b); });
    const list = el('div', 'opts');
    for (const s of schema[tab][1]) {
      const row = el('div', 'opt ' + s.type), id = 'set-' + s.k;
      if (s.type === 'range') {
        const l = el('label', '', s.label), o = el('output', '', s.fmt(v[s.k])), r = el('input'); l.htmlFor = r.id = id; Object.assign(r, { type: 'range', min: s.min, max: s.max, step: s.step, value: v[s.k] });
        const paint = () => { r.style.setProperty('--p', (r.value - s.min) / (s.max - s.min) * 100 + '%'); }; paint();
        r.oninput = () => { v[s.k] = +r.value; o.textContent = s.fmt(v[s.k]); paint(); onChange(s.k); };
        row.append(l, o, r); if (s.lo) { const e = el('div', 'ends'); e.append(el('span', '', s.lo), el('span', '', s.hi)); row.append(e); }
      } else if (s.type === 'bool') {
        const l = el('label', '', s.label), c = el('input'); l.htmlFor = c.id = id; c.type = 'checkbox'; c.checked = v[s.k]; c.onchange = () => { v[s.k] = c.checked; onChange(s.k); }; row.append(l, c);
      } else {
        row.append(el('span', 'lab', s.label)); const g = el('div', 'seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', s.label);
        for (const [val, t] of s.opts) { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', v[s.k] === val); b.onclick = () => { v[s.k] = val; for (const x of g.children) x.setAttribute('aria-pressed', x === b); onChange(s.k); }; g.append(b); } row.append(g);
      }
      if (s.help) row.append(el('p', 'help', s.help)); list.append(row);
    }
    const r = el('button', 'quiet', 'Reset ' + schema[tab][0].toLowerCase() + ' settings'); r.type = 'button'; r.onclick = () => { for (const s of schema[tab][1]) v[s.k] = s.def; draw(); onChange('*'); }; list.append(r);
    root.replaceChildren(tabs, list);
  };
  draw(); return draw;
}

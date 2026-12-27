// Ten-pin scoring. A player's card is an array of frames, each an array of pin counts.
export const frameDone = (f, i, N) => i < N - 1 ? f[0] === 10 || f.length === 2 : f.length === 3 || (f.length === 2 && f[0] + f[1] < 10);
// fresh rack needed for the next ball?
export const needsRack = (f, i, N) => frameDone(f, i, N) || (i === N - 1 && (f.length === 1 ? f[0] === 10 : f[0] === 10 && f[1] !== 10 ? false : true));
// running totals; null where a strike or spare still waits for later balls
export function totals(card, N) {
  const out = [], all = card.flat(); let k = 0, sum = 0, open = false;
  for (let i = 0; i < N; i++) {
    const f = card[i];
    if (!f || !f.length || open) { out.push(null); if (f) k += f.length; continue; }
    let need = 2;
    if (f[0] === 10 || f[0] + f[1] === 10) need = 3;
    const s = all.slice(k, k + need); k += f.length;
    if (s.length < need || !frameDone(f, i, N)) { open = true; out.push(null); continue; }
    out.push(sum += s.reduce((a, b) => a + b, 0));
  }
  return out;
}
export const pinfall = card => card.flat().reduce((a, b) => a + b, 0);
export const current = (card, N) => totals(card, N).filter(v => v !== null).pop() ?? 0;
export function marks(f, i, N) {
  if (!f) return [];
  return f.map((n, k) => {
    const fresh = k === 0 || (i === N - 1 && (k === 1 ? f[0] === 10 : f[1] === 10 && f[0] === 10 || f[0] !== 10));
    if (fresh && n === 10) return 'X';
    if (!fresh && f[k - 1] + n === 10) return '/';
    return n === 0 ? '–' : String(n);
  });
}

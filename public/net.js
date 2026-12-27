// One small API over two connections: the Claude artifact room, or our own WebSocket server (server.js).
// Every device just keeps its own state object up to date; everyone in the room sees everyone's state.
const inClaude = !!window.claude?.use;
export const ARTIFACT_URL = 'https://claude.ai/artifact/SCW73SFkdsTbdkWJvVsj4i';
let roomP;
const lobby = () => roomP ||= inClaude ? window.claude.use('room').catch(() => null) : Promise.resolve(null);

export async function baseUrl() {
  if (inClaude) return ARTIFACT_URL;
  if (/^(localhost|127\.)/.test(location.hostname)) {
    try { return (await (await fetch('lan')).json()).url; } catch { /* plain file server */ }
  }
  return location.origin + location.pathname;
}

export async function connect(code, onPeers, onStatus) {
  if (inClaude) {
    const room = await lobby();
    if (!room) { onStatus('none'); return { set() {} }; }
    let r;
    for (let i = 0; i < 4 && !r; i++) {
      try { r = await room.join('lane-' + code); } catch (e) { if (e.code !== 'upstream_error' && e.code !== 'limit_reached') break; await new Promise(f => setTimeout(f, 1500)); }
    }
    if (!r) { onStatus('none'); return { set() {} }; }
    r.onPeers(({ peers }) => onPeers(peers.filter(p => !p.sameTab).map(p => ({ id: p.peer, state: p.presence }))), () => onStatus('none'));
    r.onConnection(c => onStatus(c ? 'on' : 'off'));
    return { set: p => { r.presence(p).catch(() => {}); } };
  }
  const peers = new Map(); let ws, mine = {}, timer = 0, wait = 500;
  const tell = () => onPeers([...peers].map(([id, state]) => ({ id, state })));
  const flush = () => { timer = 0; if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'state', state: mine })); };
  const open = () => {
    ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws?room=' + encodeURIComponent(code));
    ws.onopen = () => { wait = 500; peers.clear(); onStatus('on'); flush(); };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'state') peers.set(m.id, m.state); else if (m.t === 'left') peers.delete(m.id);
      tell();
    };
    ws.onclose = e => { onStatus(e.code === 4001 ? 'full' : 'off'); if (e.code !== 4001) setTimeout(open, wait = Math.min(wait * 1.6, 6000)); };
  };
  open();
  return { set(p) { mine = { ...mine, ...p }; if (!timer) timer = setTimeout(flush, 33); } };
}

// Artifact only: screens advertise their code, so a phone that opens the plain link can pick one.
export const advertise = async code => { (await lobby())?.presence({ lane: code }).catch(() => {}); };
export const findLanes = async cb => { (await lobby())?.onPeers(({ peers }) => cb([...new Set(peers.map(p => p.presence.lane).filter(c => /^[a-z0-9]{4}$/.test(c)))])); };

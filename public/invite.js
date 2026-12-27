// WhatsApp, Viber and copy-link invites. Used on the big screen and on phones.
import { baseUrl } from './net.js';
export async function invites(root, code) {
  const link = await baseUrl() + '#join-' + code, text = encodeURIComponent(`Come bowl with me in Splav Strike! Lane ${code.toUpperCase()}: ${link}`);
  const a = (cls, t, href, tab) => { const e = document.createElement('a'); e.className = 'inv ' + cls; e.textContent = t; e.href = href; if (tab) { e.target = '_blank'; e.rel = 'noopener'; } return e; };
  const b = document.createElement('button'), f = document.createElement('input'); b.type = 'button'; b.className = 'inv'; b.textContent = 'Copy link'; f.readOnly = true; f.value = link; f.className = 'invlink'; f.setAttribute('aria-label', 'Invite link'); f.onfocus = () => f.select();
  b.onclick = async () => { try { await navigator.clipboard.writeText(link); b.textContent = 'Copied'; } catch { f.focus(); f.select(); b.textContent = 'Select and copy'; } setTimeout(() => { b.textContent = 'Copy link'; }, 2000); };
  root.replaceChildren(a('wa', 'WhatsApp', 'https://wa.me/?text=' + text, true), a('vb', 'Viber', 'viber://forward?text=' + text), b, f);
}

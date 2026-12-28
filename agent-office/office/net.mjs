// Serverni topish va unga ulanish. Server qaysi manzil va portda ishlayotganini
// state faylga yozadi; bu yerda avval o'sha fayl, keyin bir nechta zaxira variant tekshiriladi:
//   127.0.0.1 → localhost → [::1], port 4777 → 4778 … 4790.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// A bad AGENT_OFFICE_PORT falls back to 4777. ctl and the server print PORT_ERROR; the hook stays silent.
export function parsePort(value) {
  if (value === undefined || value === '') return { port: 4777 };
  const port = /^\d+$/.test(value) ? Number(value) : 0;
  if (port >= 1 && port <= 65535) return { port };
  return { port: 4777, error: `AGENT_OFFICE_PORT is not a port number (1-65535): ${value}. Using 4777.` };
}
export const { port: DEFAULT_PORT, error: PORT_ERROR } = parsePort(process.env.AGENT_OFFICE_PORT);
export const PORTS = Array.from({ length: 14 }, (_, i) => DEFAULT_PORT + i).filter((p) => p <= 65535);
export const HOSTS = ['127.0.0.1', 'localhost', '[::1]'];
// private folder, not the shared temp folder: hooks post to the addresses in the state file
export const RUN_DIR = path.join(os.homedir(), '.agent-office', 'run');
export const STATE_FILE = path.join(RUN_DIR, 'server.json');
export const LOG_FILE = path.join(RUN_DIR, 'server.log');

export function ensureRunDir(dir = RUN_DIR) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
}

// http://<loopback>:<port> or null
export function loopbackUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' && HOSTS.includes(u.hostname) && !u.username && !u.password ? u.origin : null;
  } catch {
    return null;
  }
}

export function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; }
}
export function writeState(state) {
  ensureRunDir();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), { mode: 0o600 });
}
export function clearState(pid) {
  const s = readState();
  if (!s || !pid || s.pid === pid) { try { fs.unlinkSync(STATE_FILE); } catch {} }
}

// Manzilda aynan Agent Office javob beryaptimi
export async function probe(base, timeout = 400) {
  try {
    const r = await fetch(`${base}/health`, { redirect: 'error', signal: AbortSignal.timeout(timeout) });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.name === 'agent-office' ? { ...j, base } : null;
  } catch {
    return null;
  }
}

// Bir nechta manzildan birinchi javob berganini qaytaradi
async function first(bases, timeout) {
  if (!bases.length) return null;
  return new Promise((resolve) => {
    let left = bases.length;
    for (const b of bases) {
      probe(b, timeout).then((r) => {
        if (r) resolve(r);
        else if (--left === 0) resolve(null);
      });
    }
  });
}

// thorough=false: state fayl + standart port (hook'lar uchun tez)
// thorough=true:  barcha host va portlar (ctl, doctor uchun)
export async function findServer({ thorough = false, timeout = 400 } = {}) {
  const st = readState();
  const fromState = (Array.isArray(st?.urls) ? st.urls : []).map(loopbackUrl).filter(Boolean);
  const quick = [...fromState, ...HOSTS.map((h) => `http://${h}:${DEFAULT_PORT}`)];
  const r = await first([...new Set(quick)], timeout);
  if (r || !thorough) return r;
  const all = PORTS.flatMap((p) => HOSTS.slice(0, 2).map((h) => `http://${h}:${p}`));
  return first([...new Set(all)].filter((b) => !quick.includes(b)), timeout);
}

export async function post(events, timeout = 500) {
  const srv = await findServer({ timeout: 300 });
  if (!srv) return false;
  try {
    await fetch(`${srv.base}/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(events),
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    });
    return true;
  } catch {
    return false;
  }
}

export const health = (opts) => findServer(opts);

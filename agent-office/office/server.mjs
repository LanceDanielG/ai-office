#!/usr/bin/env node
// Agent Office serveri:
//  - POST /event      hook'lar, run.mjs va kuzatuvchilardan hodisa qabul qiladi (bitta yoki massiv)
//  - GET  /events     brauzerga SSE oqimi
//  - GET  /           tayyor 3D ofis (ui/ papkasi)
//  - GET  /premium/    premium ofis (ui-premium/), /models/ — foydalanuvchining o'z kompyuterida qurilgan modellar
//  - GET  /health     holat
// Qo'shimcha: Docker konteynerlari va log fayllarini kuzatadi.
import floor from './floor.cjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { UI_DIR, PREMIUM_UI_DIR, MODELS_DIR, PREMIUM_DIR_ERROR, premiumReady, loadConfig, resolveAgent, makeClassifier } from './common.mjs';
import { settingsFrom } from './severity.mjs';
import { PORTS, PORT_ERROR, probe, writeState, clearState } from './net.mjs';
import { startDocker } from './watch-docker.mjs';
import { startFiles } from './watch-files.mjs';
import { computeTeam, signature } from './team.mjs';
import { cleanEvent } from './events.mjs';

if (PORT_ERROR) console.error(PORT_ERROR);
if (PREMIUM_DIR_ERROR) {
  console.error(PREMIUM_DIR_ERROR);
  process.exit(1);
}

const project = process.env.AGENT_OFFICE_PROJECT || process.cwd();
const config = loadConfig(project); // o'zgarganda joyida yangilanadi
let team = computeTeam(project, config);
const sev = makeClassifier(config); // xatolik darajalari va takrorlanish
const clients = new Set();
const services = new Map(); // id -> oxirgi Service hodisasi
const recentLogs = []; // yangi ulangan brauzer uchun oxirgi loglar

const MAX_SERVICES = 100;
const MAX_BACKLOG = 1_000_000; // bytes waiting for one browser that does not read

function send(data) {
  for (const c of clients) {
    if (c.writableLength > MAX_BACKLOG) { clients.delete(c); c.destroy(); } else c.write(data);
  }
}

function broadcast(ev) {
  let data;
  try { data = `data: ${JSON.stringify(ev)}\n\n`; } catch { return; } // only what can be sent is stored
  if (ev.hook === 'Service' && ev.id) {
    services.delete(ev.id);
    services.set(ev.id, ev);
    if (services.size > MAX_SERVICES) services.delete(services.keys().next().value); // the oldest
  }
  if (ev.hook === 'Log') { recentLogs.push(ev); if (recentLogs.length > 40) recentLogs.shift(); }
  send(data);
}

const status = { docker: 'off', logs: 0 };
let listening = { port: null, host: null, urls: [], tried: [] };
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
};
// ---------- Access control ----------
// No CORS headers anywhere: only the office's own pages (and local Node clients) may use the server.
const hostsFor = (port) => [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`];
const PAGES = new Set(['/', '/index.html', '/premium', '/premium/', '/premium/index.html']);

function allowed(req) {
  const hosts = hostsFor(req.socket.localPort); // the port we really listen on
  if (!hosts.includes(String(req.headers.host || '').toLowerCase())) return false; // DNS rebinding
  const origin = req.headers.origin;
  if (origin !== undefined && !hosts.some((h) => origin === `http://${h}`)) return false;
  // same-site is another port on this computer, so it is treated like another website
  if (['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) {
    // a link or bookmark that opens one of our pages is fine; anything embedded or scripted is not
    return req.method === 'GET' && PAGES.has(req.url.split('?')[0])
      && req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document';
  }
  return true;
}

const inside = (dir, file) => file === dir || file.startsWith(dir + path.sep);
// the real path of a file that is inside dir after following symlinks, or null
const fileIn = (dir, file) => {
  try {
    const real = fs.realpathSync(file);
    return inside(fs.realpathSync(dir), real) && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
};

function sendFile(res, file) {
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  pipeline(fs.createReadStream(file), res, () => {}); // on a read error both ends are closed
}

function serveStatic(req, res) {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  // the user's own converted models (premium); a missing file is a plain 404
  if (url.startsWith('/models/')) {
    const root = path.resolve(MODELS_DIR);
    const file = path.join(root, url.slice('/models/'.length));
    const real = inside(root, file) && fileIn(root, file);
    if (!real) { res.writeHead(404).end(); return; }
    sendFile(res, real);
    return;
  }
  // desk positions saved from the 2D office, read by the premium page before it starts
  if (url === '/layout.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`window.__OFFICE_LAYOUT__ = ${JSON.stringify({ cubicles: floor.read(path.join(project, 'office-layout.json')) })};`);
    return;
  }
  if (url === '/premium' || url.startsWith('/premium/')) {
    if (!premiumReady()) {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
        .end('The premium office is not built yet. Run: node agent-office/premium/build.mjs <folder or zip of your Synty POLYGON Office pack>');
      return;
    }
    const root = path.resolve(PREMIUM_UI_DIR);
    const file = path.join(root, url.slice('/premium'.length) || '/');
    if (!inside(root, file)) { res.writeHead(403).end(); return; }
    const real = fileIn(root, file) ?? fileIn(root, path.join(root, 'index.html'));
    if (!real) { res.writeHead(404).end(); return; }
    sendFile(res, real);
    return;
  }
  const root = path.resolve(UI_DIR);
  const file = path.join(root, url === '/' ? 'index.html' : url);
  if (!inside(root, file)) { res.writeHead(403).end(); return; }
  const real = fileIn(root, file) ?? fileIn(root, path.join(root, 'index.html'));
  if (!real) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
      .end('UI is missing: copy plugin/ui again (see agent-office/README.md)');
    return;
  }
  sendFile(res, real);
}

// The pages may only talk to this server: no fonts, location lookups or other calls to the internet.
// 'wasm-unsafe-eval' is for the WebAssembly model decoder in the premium page; JavaScript eval stays blocked.
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "connect-src 'self' blob: data:", "img-src 'self' blob: data:",
  "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "worker-src 'self' blob:", "frame-ancestors 'none'",
  "base-uri 'none'", "object-src 'none'", "form-action 'self'",
].join('; ');
const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'permissions-policy': 'geolocation=()',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

function handler(req, res) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  if (!allowed(req)) { res.writeHead(403).end(); return; }

  if (req.method === 'POST' && req.url === '/event') {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') { res.writeHead(415).end(); return; }
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 256_000) req.destroy(); });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body);
        for (const raw of Array.isArray(parsed) ? parsed : [parsed]) {
          const ev = cleanEvent(raw);
          if (ev) broadcast(ev);
        }
      } catch {}
      res.writeHead(204).end();
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(404).end(); return; }

  if (req.url === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify({ hook: 'Snapshot', services: [...services.values()], logs: recentLogs, project: path.basename(project), team, severity: settingsFrom(config) })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.url === '/team') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ team, project: path.basename(project), severity: settingsFrom(config) }));
    return;
  }

  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      name: 'agent-office', ok: true, pid: process.pid, project, clients: clients.size, docker: status.docker, logs: status.logs,
      config: config.file, services: services.size, port: listening.port, urls: listening.urls, tried: listening.tried,
      premium: premiumReady(),
    }));
    return;
  }

  // HEAD too: the premium page asks with HEAD whether the animation file exists
  serveStatic(req, res);
}

// ---------- Port va manzil tanlash ----------
// 127.0.0.1 da tinglaymiz (faqat shu kompyuterdan kirish mumkin). Port band (EADDRINUSE)
// yoki Windows tomonidan zaxiraga olingan (EACCES) bo'lsa — keyingi portga o'tamiz.
// IPv4 ishlamasa — IPv6 [::1]. Hech biri bo'lmasa — tizim bergan bo'sh port.
function tryListen(port, host) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    const onErr = (e) => resolve({ ok: false, code: e.code, message: e.message });
    srv.once('error', onErr);
    srv.listen(port, host, () => { srv.off('error', onErr); resolve({ ok: true, srv, port: srv.address().port }); });
  });
}

async function listen() {
  const tried = [];
  for (const port of [...PORTS, 0]) {
    for (const host of ['127.0.0.1', '::1']) {
      const r = await tryListen(port, host);
      if (r.ok) return { ...r, host, tried };
      tried.push(`${host}:${port} ${r.code}`);
      if (r.code === 'EADDRINUSE') {
        // shu portda allaqachon Agent Office ishlayaptimi?
        const other = await probe(`http://${host.includes(':') ? `[${host}]` : host}:${port}`);
        if (other) return { already: other, tried };
        break; // keyingi port
      }
      if (r.code === 'EACCES') break; // zaxiraga olingan port (Windows Hyper-V/WSL) — keyingi port
      // EADDRNOTAVAIL / EAFNOSUPPORT va boshqalar: shu portda boshqa host'ni sinaymiz
    }
  }
  return { failed: true, tried };
}

const result = await listen();
if (result.already) {
  console.log(`Agent Office already running at ${result.already.base} (pid ${result.already.pid}). Exiting.`);
  process.exit(0);
}
if (result.failed) {
  console.error(`Agent Office could not listen on any port:\n  ${result.tried.join('\n  ')}`);
  process.exit(1);
}
const { port, host } = result;
const hostUrl = host.includes(':') ? `[${host}]` : host;
listening = {
  port, host, tried: result.tried,
  urls: [`http://${hostUrl}:${port}`, `http://localhost:${port}`],
};
// IPv4 bilan birga IPv6 loopback'da ham tinglaymiz (localhost ::1 ga ketsa ham ochilsin)
if (host === '127.0.0.1') {
  const v6 = await tryListen(port, '::1');
  if (v6.ok) listening.urls.push(`http://[::1]:${port}`);
}
writeState({ pid: process.pid, port, host, urls: listening.urls, project, startedAt: new Date().toISOString() });
if (result.tried.length) console.log(`Skipped: ${result.tried.join(', ')}`);
console.log(`Agent Office: ${listening.urls[0]}  (also ${listening.urls.slice(1).join(', ')})  project: ${project}`);
{
  const resolve = (name) => resolveAgent(name, config, team);
  if (config.docker === true) startDocker(config, broadcast, status, resolve, sev);
  startFiles(config, project, broadcast, status, resolve, sev);
}

setInterval(() => send(': ping\n\n'), 15_000);

// .agent-office.json yoki .claude/agents o'zgarsa — jamoani qayta o'qib, ofisga yuboramiz (bino o'sadi)
let sig = signature(project);
setInterval(() => {
  const now = signature(project);
  if (now === sig) return;
  sig = now;
  Object.assign(config, loadConfig(project));
  sev.reload(config);
  broadcast({ hook: 'Settings', severity: settingsFrom(config) });
  const next = computeTeam(project, config);
  if (JSON.stringify(next) !== JSON.stringify(team)) {
    team = next;
    broadcast({ hook: 'Team', team });
    console.log(`Team changed: ${team.map((r) => r.id).join(', ')}`);
  }
}, 2000);
const bye = () => { clearState(process.pid); process.exit(0); };
process.on('SIGTERM', bye);
process.on('SIGINT', bye);

// Security tests for the local copy: a real server on a spare port, with a throwaway HOME.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-test-'));
const MODELS = path.join(TMP, 'premium', 'models');
let port, server, env;

const freePort = () => new Promise((resolve) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => resolve(p)); });
});

// http.request lets a test send any Host / Origin / path exactly as written
function call(url, { method = 'GET', headers = {}, body, host = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host, port, path: url, method, headers, agent: false }, (res) => {
      let text = '';
      res.on('data', (c) => {
        text += c;
        if (url === '/events' && text.includes('\n\n')) { resolve({ status: res.statusCode, headers: res.headers, text }); req.destroy(); }
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', reject);
    req.setTimeout(3000, () => req.destroy(new Error('timeout')));
    req.end(body);
  });
}
const event = JSON.stringify({ hook: 'Stop' });
const postJson = (headers = {}) => call('/event', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: event });

// reads /events until `match` appears
async function watch(match, act) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/events`, { signal: ctl.signal });
    await act();
    let text = '';
    for await (const chunk of res.body) {
      text += Buffer.from(chunk).toString();
      if (text.includes(match)) return text;
    }
    return text;
  } finally { clearTimeout(timer); ctl.abort(); }
}

const runNode = (args, childEnv, input = '') => new Promise((resolve) => {
  const p = spawn(process.execPath, args, { env: childEnv, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { err += d; });
  p.on('close', (code) => resolve({ code, out, err }));
  p.stdin.end(input);
});

before(async () => {
  port = await freePort();
  assert.notEqual(port, 3000);
  fs.mkdirSync(MODELS, { recursive: true });
  fs.writeFileSync(path.join(MODELS, 'manifest.json'), '{}');
  fs.mkdirSync(`${MODELS}-secret`);
  fs.writeFileSync(path.join(`${MODELS}-secret`, 'x.json'), 'SECRET');
  env = {
    ...process.env, HOME: TMP, AGENT_OFFICE_PORT: String(port), AGENT_OFFICE_PROJECT: PROJECT,
    CLAUDE_PROJECT_DIR: PROJECT, AGENT_OFFICE_PREMIUM_DIR: path.join(TMP, 'premium'),
  };
  delete env.AGENT_OFFICE_AUTOSTART;
  server = spawn(process.execPath, [path.join(HERE, 'server.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => { if (String(d).includes(`:${port}`)) resolve(); });
    server.on('exit', (c) => reject(new Error(`server exited ${c}`)));
  });
});

after(() => { server?.kill('SIGTERM'); fs.rmSync(TMP, { recursive: true, force: true }); });

test('allowed requests work, with every local Host name', async () => {
  for (const h of [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]) {
    assert.equal((await call('/health', { headers: { host: h } })).status, 200, h);
  }
  assert.equal((await call('/')).status, 200);
  assert.equal((await call('/premium/')).status, 200);
  assert.equal((await call('/models/manifest.json')).status, 200);
  assert.equal((await call('/models/manifest.json', { method: 'HEAD' })).status, 200);
});

test('bad Host is refused', async () => {
  for (const h of [`evil.example:${port}`, 'localhost', `localhost:${port + 1}`, `127.0.0.1.nip.io:${port}`]) {
    assert.equal((await call('/events', { headers: { host: h } })).status, 403, h);
  }
});

test('bad Origin is refused', async () => {
  for (const origin of ['http://evil.example', 'null', 'http://localhost:3000', `https://localhost:${port}`]) {
    assert.equal((await call('/team', { headers: { origin } })).status, 403, origin);
    assert.equal((await postJson({ origin })).status, 403, origin);
  }
  assert.equal((await postJson({ origin: `http://localhost:${port}` })).status, 204);
});

test('POST without Origin (the hooks) works; other content types do not', async () => {
  assert.equal((await postJson()).status, 204);
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'text/plain;application/json']) {
    assert.equal((await call('/event', { method: 'POST', headers: { 'content-type': type }, body: event })).status, 415, type);
  }
  assert.equal((await call('/event', { method: 'POST', body: event })).status, 415);
});

test('cross-site requests are refused, except opening a page', async () => {
  const cross = { 'sec-fetch-site': 'cross-site' };
  const nav = { ...cross, 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' };
  for (const url of ['/events', '/team', '/health', '/models/manifest.json', '/']) {
    assert.equal((await call(url, { headers: { ...cross, 'sec-fetch-mode': 'no-cors' } })).status, 403, url);
  }
  assert.equal((await postJson(cross)).status, 403);
  assert.equal((await call('/premium/', { headers: nav })).status, 200);
  assert.equal((await call('/', { headers: nav })).status, 200);
  assert.equal((await call('/health', { headers: nav })).status, 403);
  assert.equal((await call('/premium/', { headers: { ...nav, 'sec-fetch-dest': 'iframe' } })).status, 403);
});

test('a bad escape or // answers 400 and the server stays up', async () => {
  for (const url of ['/%zz', '//', '/premium/%E0%A4%A']) assert.equal((await call(url)).status, 400, url);
  assert.equal((await call('/%00')).status, 200);
  assert.equal((await call('/health')).status, 200);
});

test('path traversal does not leave the served folders', async () => {
  const secret = await call('/models/..%2fmodels-secret/x.json');
  assert.equal(secret.status, 404);
  assert.ok(!secret.text.includes('SECRET'));
  for (const url of ['/..%2foffice/server.mjs', '/premium/..%2foffice/server.mjs', '/models/..%2f..%2f..%2fetc/passwd', '/%2e%2e/office/server.mjs']) {
    const r = await call(url);
    assert.ok(!r.text.includes('Agent Office serveri') && !r.text.includes('root:'), url);
  }
  assert.equal((await call('/..%2fui-premium/index.html')).status, 403);
});

test('/events works same-origin and receives posted events', async () => {
  const same = await call('/events', { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors' } });
  assert.equal(same.status, 200);
  assert.match(same.text, /"hook":"Snapshot"/);
  const text = await watch('marker-1', () => fetch(`http://localhost:${port}/event`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hook: 'UserPromptSubmit', prompt: 'marker-1' }),
  }));
  assert.match(text, /marker-1/);
});

test('no response carries a CORS header', async () => {
  const origin = `http://localhost:${port}`;
  const all = [
    await call('/'), await call('/premium/'), await call('/models/manifest.json'), await call('/events'), await call('/team'),
    await call('/health'), await call('/%zz'), await postJson({ origin }), await postJson({ origin: 'http://evil.example' }),
    await call('/event', { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } }),
  ];
  for (const r of all) assert.deepEqual(Object.keys(r.headers).filter((h) => h.startsWith('access-control-')), []);
});

test('security headers: the pages cannot contact the internet or ask for location', async () => {
  for (const url of ['/', '/premium/', '/premium/unknown', '/index.html']) {
    const { headers } = await call(url);
    assert.match(headers['content-type'], /text\/html/, url);
    const csp = headers['content-security-policy'];
    for (const part of ["default-src 'self'", "script-src 'self' 'wasm-unsafe-eval';", "connect-src 'self' blob: data:;", "img-src 'self' blob: data:", "frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'self'"]) {
      assert.ok(csp.includes(part), `${url}: ${part}`);
    }
    assert.ok(!csp.includes("'unsafe-eval'") && !/https?:|\*/.test(csp), csp);
    assert.equal(headers['permissions-policy'], 'geolocation=()');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.equal(headers['referrer-policy'], 'no-referrer');
    assert.equal(headers['cross-origin-resource-policy'], 'same-origin');
  }
});

test('listens on loopback only', async () => {
  const outside = Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal);
  if (outside) await assert.rejects(call('/health', { host: outside.address }));
});

test('/team lists the agents in .claude/agents; Docker and log watching are off', async () => {
  const { team } = JSON.parse((await call('/team')).text);
  const dir = path.join(PROJECT, '.claude', 'agents');
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.md'))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').match(/^name:\s*(.+)$/m)?.[1].trim() ?? f.slice(0, -3));
  assert.ok(names.length > 0);
  assert.deepEqual(team.map((t) => t.id).sort(), names.sort());
  const health = JSON.parse((await call('/health')).text);
  assert.equal(health.docker, 'off');
  assert.equal(health.logs, 0);
  const { loadConfig } = await import('./common.mjs');
  assert.equal(loadConfig(TMP).docker, false);
});

test('a PreToolUse hook reaches /events', async () => {
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'echo marker-hook' }, session_id: 's1', cwd: PROJECT });
  const text = await watch('marker-hook', async () => {
    const r = await runNode([path.join(HERE, 'hook.mjs')], env, input);
    assert.deepEqual(r, { code: 0, out: '', err: '' });
  });
  assert.match(text, /"hook":"PreToolUse".*marker-hook/);
});

test('the run folder is private, and only loopback http state URLs are used', async () => {
  const run = path.join(TMP, '.agent-office', 'run');
  assert.equal(fs.statSync(run).mode & 0o777, 0o700);
  const { loopbackUrl } = await import('./net.mjs');
  assert.equal(loopbackUrl('http://[::1]:4777'), 'http://[::1]:4777');
  for (const bad of ['http://evil.example:80', 'https://127.0.0.1:4777', 'http://127.0.0.1@evil.example', 'nonsense']) assert.equal(loopbackUrl(bad), null, bad);
});

test('a SessionStart hook does not start a server by itself', async () => {
  const other = await freePort();
  const home = fs.mkdtempSync(path.join(TMP, 'idle-'));
  const r = await runNode([path.join(HERE, 'hook.mjs')], { ...env, HOME: home, AGENT_OFFICE_PORT: String(other) }, JSON.stringify({ hook_event_name: 'SessionStart' }));
  assert.equal(r.code, 0);
  assert.ok(!fs.existsSync(path.join(home, '.agent-office')));
});

test('on WSL the page opens in the Windows browser (command only, nothing is opened)', async () => {
  const { browserCommand } = await import('./ctl.mjs');
  const [program, args] = browserCommand('http://127.0.0.1:4777/premium/', 'linux', true);
  assert.match(program, /explorer\.exe$/);
  assert.deepEqual(args, ['http://localhost:4777/premium/']);
  assert.equal(browserCommand('http://evil.example/', 'linux', true), null);
});

// ---------- code review fixes ----------
const post = (body) => call('/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
const health = async () => JSON.parse((await call('/health')).text);
const snapshot = async () => JSON.parse((await call('/events')).text.split('\n\n')[0].slice('data: '.length));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const sleeper = () => spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
const exited = (child) => new Promise((r) => (child.exitCode !== null || child.signalCode !== null ? r() : child.once('exit', r)));
const ctl = path.join(HERE, 'ctl.mjs');

// a HOME with a state file that names `pid`, and a port for ctl to look at
function staleHome(pid, statePort) {
  const home = fs.mkdtempSync(path.join(TMP, 'stop-'));
  const run = path.join(home, '.agent-office', 'run');
  fs.mkdirSync(run, { recursive: true });
  const state = path.join(run, 'server.json');
  fs.writeFileSync(state, JSON.stringify({ pid, port: statePort, urls: [`http://127.0.0.1:${statePort}`] }));
  return { home, state };
}

test('stop never signals a pid taken from the state file alone', async () => {
  const victim = sleeper();
  try {
    const idle = await freePort();
    const { home, state } = staleHome(victim.pid, idle);
    const r = await runNode([ctl, 'stop'], { ...env, HOME: home, AGENT_OFFICE_PORT: String(idle) });
    assert.match(r.out, /not running/);
    assert.ok(alive(victim.pid) && victim.signalCode === null, 'the other process was signalled');
    assert.ok(!fs.existsSync(state));
  } finally { victim.kill(); await exited(victim); }
});

test('stop signals the pid that a live /health reply confirms, and only a whole number above 1', async () => {
  const { confirmedPid } = await import('./ctl.mjs');
  for (const pid of [undefined, null, 0, 1, -1, -500, 1.5, '1234', NaN]) assert.equal(confirmedPid({ pid }), null, String(pid));
  assert.equal(confirmedPid(null), null);
  const target = sleeper();
  const fake = http.createServer((q, r) => r.end(JSON.stringify({ name: 'agent-office', pid: target.pid })));
  try {
    await new Promise((r) => fake.listen(0, '127.0.0.1', r));
    const p = fake.address().port;
    const { home } = staleHome(999999, p);
    const r = await runNode([ctl, 'stop'], { ...env, HOME: home, AGENT_OFFICE_PORT: String(p) });
    assert.match(r.out, /stopped/);
    await exited(target);
    assert.equal(target.signalCode, 'SIGTERM');
  } finally { target.kill(); fake.close(); fake.closeAllConnections(); }
});

test('AGENT_OFFICE_PREMIUM_DIR: ~ is expanded, relative and in-repo paths are refused', async () => {
  const { premiumDir } = await import('./common.mjs');
  assert.deepEqual(premiumDir('~/x', '/home/u'), { dir: '/home/u/x' });
  assert.deepEqual(premiumDir(undefined, '/home/u'), { dir: '/home/u/.agent-office/premium' });
  const link = path.join(TMP, 'repo-link');
  fs.symlinkSync(PROJECT, link);
  for (const bad of ['models', './x', '~other/x', PROJECT, path.join(PROJECT, 'assets', 'new'), path.join(link, 'new')]) {
    assert.ok(premiumDir(bad).error, bad);
  }
  const holder = fs.mkdtempSync(path.join(TMP, 'holder-')); // outside the repo, but models/ points into it
  fs.symlinkSync(PROJECT, path.join(holder, 'models'));
  assert.match(premiumDir(holder).error, /outside this project/);
  fs.symlinkSync(path.join(PROJECT, 'not-there'), path.join(TMP, 'broken-link'));
  assert.match(premiumDir(path.join(TMP, 'broken-link')).error, /broken link/);
  for (const bad of ['relative/dir', path.join(PROJECT, 'premium')]) {
    const home = fs.mkdtempSync(path.join(TMP, 'dir-'));
    const e = { ...env, HOME: home, AGENT_OFFICE_PREMIUM_DIR: bad, AGENT_OFFICE_PORT: String(await freePort()) };
    for (const args of [[ctl, 'start', PROJECT], [path.join(HERE, 'server.mjs')]]) {
      const r = await runNode(args, e);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, /AGENT_OFFICE_PREMIUM_DIR must be/);
    }
    for (const autostart of ['0', '1']) {
      const r = await runNode([path.join(HERE, 'hook.mjs')], { ...e, AGENT_OFFICE_AUTOSTART: autostart }, JSON.stringify({ hook_event_name: 'SessionStart' }));
      assert.deepEqual(r, { code: 0, out: '', err: '' });
    }
    assert.ok(!fs.existsSync(path.join(home, '.agent-office', 'run', 'server.json')));
  }
});

test('long text is cut before the severity patterns run', async () => {
  const { severityOf, normalize, clip } = await import('./severity.mjs');
  const long = `Exit code 1\n${'db connection to server '.repeat(1250)}`; // the reviewer's 30 KB line
  assert.ok(long.length > 30000 && clip(long).length <= 2000);
  assert.match(clip(`${long}\nFATAL: at the end`), /^Exit code 1[\s\S]*FATAL: at the end$/);
  let t = performance.now();
  for (const word of ['db ', 'successfully ', 'db connection to server ', 'a', ' at a']) {
    const line = word.repeat(Math.ceil(30000 / word.length));
    severityOf(line);
    normalize(line);
  }
  assert.ok(performance.now() - t < 500, `severityOf took ${performance.now() - t} ms`);
  t = performance.now();
  const input = JSON.stringify({ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', tool_input: { command: 'x' }, error: long });
  assert.equal((await runNode([path.join(HERE, 'hook.mjs')], env, input)).code, 0);
  assert.ok(performance.now() - t < 1500, `hook took ${performance.now() - t} ms`);
});

test('the hook never sends non-text values whole', async () => {
  const big = { filter: `${'x'.repeat(5000)}TAIL-SECRET` };
  const text = await watch('marker-object', async () => {
    await runNode([path.join(HERE, 'hook.mjs')], env, JSON.stringify({
      hook_event_name: 'PreToolUse', tool_name: 'mcp__db__find', tool_input: { query: big, path: [big], description: 'marker-object', prompt: big },
      prompt: big, session_id: big, agent_type: big, cwd: big, error: big, is_interrupt: big,
    }));
  });
  assert.match(text, /marker-object/);
  assert.ok(!text.includes('TAIL-SECRET'));
  const { trim } = await import('./common.mjs');
  assert.ok(trim(big, 200).length <= 201);
  const loop = {}; loop.self = loop;
  assert.equal(trim(loop), '');
});

test('a deeply nested event does not crash the server; only known fields of limited size are kept', async () => {
  for (const depth of [3000, 20000, 120000]) {
    const nest = '['.repeat(depth) + ']'.repeat(depth);
    // over 256 kB the server cuts the connection; either way it must stay up
    const r = await post(`{"hook":"Service","id":"deep","name":${nest},"input":{"command":${nest}},"a":${nest}}`).catch(() => ({ status: 0 }));
    assert.equal(r.status, depth < 40000 ? 204 : 0);
    assert.equal((await call('/events')).status, 200, `depth ${depth}`);
  }
  await post(JSON.stringify({ hook: 'Service', id: 'sized', name: 'n'.repeat(5000), extra: 'DROP-ME', restarts: 2, state: { x: 1 } }));
  const sized = (await snapshot()).services.find((s) => s.id === 'sized');
  assert.equal(sized.name.length, 201);
  assert.deepEqual(Object.keys(sized).sort(), ['hook', 'id', 'name', 'restarts']);
});

test('the services map is capped', async () => {
  await post(JSON.stringify(Array.from({ length: 300 }, (_, i) => ({ hook: 'Service', id: `svc-${i}`, state: 'up' }))));
  const { services } = await snapshot();
  assert.equal(services.length, 100);
  assert.equal(services.at(-1).id, 'svc-299');
  assert.equal((await health()).services, 100);
});

test('same-site requests (another local port) are refused like cross-site, and CORP is sent', async () => {
  const same = { 'sec-fetch-site': 'same-site', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'script' };
  for (const url of ['/events', '/team', '/health', '/models/manifest.json', '/']) assert.equal((await call(url, { headers: same })).status, 403, url);
  const nav = { 'sec-fetch-site': 'same-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' };
  assert.equal((await call('/premium/', { headers: nav })).status, 200);
  for (const url of ['/', '/team', '/models/manifest.json']) assert.equal((await call(url)).headers['cross-origin-resource-policy'], 'same-origin', url);
});

test('a browser that stops reading /events is dropped', async () => {
  const stalled = net.connect(port, '127.0.0.1');
  stalled.on('error', () => {});
  await new Promise((r) => stalled.write(`GET /events HTTP/1.1\r\nHost: localhost:${port}\r\n\r\n`, r));
  stalled.pause();
  try {
    await new Promise((r) => setTimeout(r, 200));
    const before_ = (await health()).clients;
    assert.ok(before_ >= 1);
    const batch = JSON.stringify(Array.from({ length: 400 }, () => ({ hook: 'Stop', cwd: 'y'.repeat(500) })));
    for (let i = 0; i < 100 && (await health()).clients >= before_; i++) await post(batch);
    assert.equal((await health()).clients, before_ - 1);
  } finally { stalled.destroy(); }
});

test('symlinks cannot leave the models folder', async () => {
  fs.symlinkSync(path.join(`${MODELS}-secret`, 'x.json'), path.join(MODELS, 'link.json'));
  fs.symlinkSync(`${MODELS}-secret`, path.join(MODELS, 'linkdir'));
  fs.symlinkSync(path.join(MODELS, 'manifest.json'), path.join(MODELS, 'ok.json'));
  for (const url of ['/models/link.json', '/models/linkdir/x.json']) {
    const r = await call(url);
    assert.equal(r.status, 404, url);
    assert.ok(!r.text.includes('SECRET'));
  }
  assert.equal((await call('/models/ok.json')).status, 200);
});

test('AGENT_OFFICE_DEBUG is gone', () => {
  assert.ok(!fs.readFileSync(path.join(HERE, 'server.mjs'), 'utf8').includes('AGENT_OFFICE_DEBUG'));
});

test('a bad AGENT_OFFICE_PORT falls back to 4777: ctl says so, the hook is silent', async () => {
  const { parsePort } = await import('./net.mjs');
  assert.deepEqual(parsePort('5000'), { port: 5000 });
  for (const bad of ['abc', '-1', '0', '70000', '80.5', ' 80']) {
    assert.equal(parsePort(bad).port, 4777, bad);
    assert.match(parsePort(bad).error, /AGENT_OFFICE_PORT/);
  }
  const home = fs.mkdtempSync(path.join(TMP, 'port-'));
  const e = { ...env, HOME: home, AGENT_OFFICE_PORT: 'abc' };
  // no event is sent: SessionStart without autostart would post, so the hook gets input it ignores
  const hook = await runNode([path.join(HERE, 'hook.mjs')], e, 'not json');
  assert.deepEqual(hook, { code: 0, out: '', err: '' });
  const r = await runNode([ctl, 'nothing'], { ...e, AGENT_OFFICE_PREMIUM_DIR: 'relative' });
  assert.match(r.err, /AGENT_OFFICE_PORT is not a port number.*Using 4777/);
});

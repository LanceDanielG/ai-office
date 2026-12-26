// AI office dashboard server. Run: node server.js, then open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OFFICE = __dirname;
const AGENTS_DIR = path.join(OFFICE, '.claude', 'agents');
const REPORTS_DIR = path.join(OFFICE, 'reports');
const PORT = Number(process.env.PORT) || 3000;
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const MAIN = 'main'; // the plain "claude" chat that passes work to the right person

const agents = {};
const clients = new Set();

function loadAgents() {
  agents[MAIN] = blank(MAIN, 'Takes your request and passes it to the right employee.', 'CEO desk');
  for (const file of fs.readdirSync(AGENTS_DIR)) {
    if (!file.endsWith('.md')) continue;
    const head = (fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
    const field = (k) => ((head.match(new RegExp('^' + k + ':[ \\t]*(.*)$', 'm')) || [])[1] || '').trim();
    const name = field('name');
    if (!/^[a-z0-9-]+$/.test(name) || name === MAIN) continue;
    agents[name] = blank(name, field('description'), field('department') || 'Other', field('model'));
  }
}

function blank(name, description, department, model = '') {
  return { name, description, department, model, status: 'Idle', log: '', task: '', helping: 0, proc: null };
}

function listReports() {
  try {
    return fs.readdirSync(REPORTS_DIR)
      .filter((f) => f.endsWith('.md'))
      .map((f) => ({ name: f, time: fs.statSync(path.join(REPORTS_DIR, f)).mtimeMs }))
      .sort((a, b) => b.time - a.time)
      .slice(0, 30);
  } catch {
    return [];
  }
}

function snapshot() {
  const list = Object.values(agents).map(({ proc, helping, ...a }) => ({
    ...a,
    running: Boolean(proc),
    status: helping > 0 ? 'Working' : a.status,
    log: a.log.slice(-4000),
  }));
  return 'data: ' + JSON.stringify({ agents: list, reports: listReports() }) + '\n\n';
}

function broadcast() {
  const data = snapshot();
  for (const res of clients) res.write(data);
}

function startAgent(name, task, project) {
  const a = agents[name];
  if (!a || a.proc) return 'That employee is already working.';
  if (!task.trim()) return 'Write a task first.';
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits'];
  if (name !== MAIN) args.push('--agent', name);
  if (project) {
    const dir = path.resolve(project);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return 'Project folder not found: ' + dir;
    args.push('--add-dir', dir);
    task = `Project folder: ${dir}\n\n${task}`;
  }

  Object.assign(a, { status: 'Working', log: '', task });
  const proc = spawn('claude', args, { cwd: OFFICE, shell: process.platform === 'win32' });
  a.proc = proc;

  const helpers = new Map(); // tool call id -> employee who was handed work
  let denied = false;
  let failed = false;
  let buf = '';

  const release = (id) => {
    const helper = helpers.get(id);
    if (!helper) return;
    helpers.delete(id);
    helper.helping -= 1;
    if (helper.helping === 0 && !helper.proc) helper.status = 'Done';
  };

  const handle = (ev) => {
    const content = Array.isArray(ev.message?.content) ? ev.message.content : [];
    for (const c of content) {
      if (ev.type === 'assistant' && c.type === 'text') a.log += c.text + '\n';
      if (c.type === 'tool_use') {
        const helper = agents[c.input?.subagent_type];
        if (helper) {
          helpers.set(c.id, helper);
          helper.helping += 1;
          helper.task = String(c.input.description || '');
          a.log += `[gave work to ${helper.name}]\n`;
        } else {
          a.log += `[using ${c.name}]\n`;
        }
      }
      if (c.type === 'tool_result') release(c.tool_use_id);
    }
    if (ev.type === 'result') {
      denied = (ev.permission_denials || []).length > 0;
      failed = Boolean(ev.is_error);
      a.log += '\nRESULT: ' + (ev.result || ev.subtype || '') + '\n';
      for (const d of ev.permission_denials || []) a.log += `Blocked, needs approval: ${d.tool_name} ${JSON.stringify(d.tool_input)}\n`;
    }
  };

  proc.stdin.on('error', () => {});
  proc.stdin.end(task);
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try { handle(JSON.parse(line)); } catch { /* not a JSON event */ }
    }
    broadcast();
  });
  proc.stderr.on('data', (d) => { a.log += d; broadcast(); });
  proc.on('error', (err) => { failed = true; a.log += 'Could not start claude: ' + err.message + '\n'; });
  proc.on('close', (code) => {
    for (const id of [...helpers.keys()]) release(id);
    a.proc = null;
    if (a.stopped) a.status = 'Stopped';
    else if (code !== 0 || failed) a.status = 'Error';
    else a.status = denied ? 'Needs approval' : 'Done';
    a.stopped = false;
    broadcast();
  });
  broadcast();
  return '';
}

function stopAgent(name) {
  const a = agents[name];
  if (a?.proc) { a.stopped = true; a.proc.kill(); }
}

loadAgents();

http.createServer((req, res) => {
  // Only this computer's own page may talk to the server. This stops other websites
  // open in your browser from starting agents on your seat.
  const origin = req.headers.origin;
  if (!HOSTS.includes(req.headers.host) || (origin && !HOSTS.some((h) => origin === 'http://' + h))) {
    res.writeHead(403); return res.end('Forbidden');
  }
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(OFFICE, 'dashboard.html')));
  }
  if (req.method === 'GET' && url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return res.write(snapshot());
  }
  if (req.method === 'GET' && url.pathname === '/report') {
    const name = url.searchParams.get('name');
    if (!listReports().some((r) => r.name === name)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(REPORTS_DIR, name)));
  }
  if (req.method === 'POST' && ['/start', '/stop'].includes(url.pathname)) {
    if (req.headers['content-type'] !== 'application/json') { res.writeHead(415); return res.end(); }
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 100000) req.destroy(); });
    req.on('end', () => {
      let data;
      try { data = JSON.parse(body); } catch { res.writeHead(400); return res.end('Bad request'); }
      let problem = '';
      if (url.pathname === '/start') problem = startAgent(String(data.name), String(data.task || ''), String(data.project || ''));
      else stopAgent(String(data.name));
      res.writeHead(problem ? 400 : 200);
      res.end(problem);
    });
    return;
  }
  res.writeHead(404);
  res.end();
}).on('error', (err) => {
  console.error(err.code === 'EADDRINUSE'
    ? `Port ${PORT} is already in use. The office may already be running at http://localhost:${PORT}`
    : err.message);
  process.exit(1);
}).listen(PORT, '127.0.0.1', () => console.log(`AI office open at http://localhost:${PORT}`));

process.on('SIGINT', () => { Object.keys(agents).forEach(stopAgent); process.exit(0); });

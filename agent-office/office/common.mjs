// Umumiy sozlamalar va yordamchilar (faqat Node'ning o'z modullari, hech qanday paket kerak emas).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const UI_DIR = path.join(HERE, '..', 'ui');
// Premium office: its UI ships with the plugin; its 3D models are built on the user's own machine
// from their own Synty POLYGON Office pack (/agent-office:premium) and never leave it.
export const PREMIUM_UI_DIR = path.join(HERE, '..', 'ui-premium');
const REPO = path.resolve(HERE, '..', '..');
// realpath of the part that exists, so a symlink cannot hide that a folder is inside the repo. Throws on a broken link.
const realish = (p) => {
  try { return fs.realpathSync(p); } catch (e) {
    if (e.code !== 'ENOENT' || fs.lstatSync(p, { throwIfNoEntry: false })) throw e;
    return path.dirname(p) === p ? p : path.join(realish(path.dirname(p)), path.basename(p));
  }
};
const inRepo = (dir) => {
  const rel = path.relative(realish(REPO), realish(dir));
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
};
// AGENT_OFFICE_PREMIUM_DIR: "~" is expanded, the path must be absolute and outside this repo (the models are licensed files).
// Same rule as premium/rules.mjs, which the build uses.
export function premiumDir(value = process.env.AGENT_OFFICE_PREMIUM_DIR, home = os.homedir()) {
  const fallback = path.join(home, '.agent-office', 'premium');
  const expanded = value ? value.replace(/^~(?=$|[/\\])/, () => home) : fallback;
  const no = (why) => ({ dir: fallback, error: `AGENT_OFFICE_PREMIUM_DIR ${why}: ${value || fallback}` });
  if (!path.isAbsolute(expanded)) return no('must be an absolute path');
  const dir = path.resolve(expanded);
  try {
    if (inRepo(dir) || inRepo(path.join(dir, 'models'))) return no('must be outside this project folder');
  } catch {
    return no('cannot be resolved (broken link?)');
  }
  return { dir };
}
export const { dir: PREMIUM_DIR, error: PREMIUM_DIR_ERROR } = premiumDir();
export const MODELS_DIR = path.join(PREMIUM_DIR, 'models');
export const premiumReady = () => fs.existsSync(path.join(MODELS_DIR, 'manifest.json'));

// Konteyner yoki terminal nomidan agentni taxmin qilish
export function guessAgent(name = '') {
  const n = name.toLowerCase();
  if (/flutter|mobile|ios|android|dart|expo|react-?native/.test(n)) return 'mobile';
  if (/\bqa\b|e2e|cypress|playwright|selenium/.test(n)) return 'qa';
  if (/\bml\b|jupyter|notebook|train|mlflow|ray|spark/.test(n)) return 'data';
  if (/front|web|ui|client|next|nuxt|vite|react|vue|angular|svelte/.test(n)) return 'frontend';
  if (/nginx|traefik|caddy|haproxy|redis|kafka|rabbit|nats|prometheus|grafana|loki|jaeger|elastic|kibana|minio|vault|consul|runner|ci|cron/.test(n)) return 'devops';
  if (/api|back|server|svc|service|app|worker|db|postgres|mysql|maria|mongo|sql|django|flask|rails|spring|express|nest|fastapi|go|rust/.test(n)) return 'backend';
  return 'devops';
}

// Log qatorining darajasi (eski API): info | warn | error. Yangi kod severity.mjs → severityOf ishlatadi.
import { severityOf, legacyLevel, compileRules, Repeats, classify, clip } from './severity.mjs';
export function levelOf(line) {
  return legacyLevel(severityOf(line) ?? 'info');
}

// Server bo'ylab bitta tasniflagich: loyiha qoidalari + takrorlanish hisobi
export function makeClassifier(config) {
  const st = { compiled: compileRules(config?.severity?.rules), repeats: new Repeats() };
  return {
    reload(cfg) { st.compiled = compileRules(cfg?.severity?.rules); },
    line(source, text) { return classify(text, { source, compiled: st.compiled, repeats: st.repeats }); },
    get compiled() { return st.compiled; },
  };
}

// Loyiha sozlamasi: <loyiha>/.agent-office.json (ixtiyoriy)
export function loadConfig(projectDir) {
  const file = path.join(projectDir, '.agent-office.json');
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { file, containers: {}, ignoreContainers: [], logs: [], allContainers: false, docker: false, ...c };
  } catch {
    return { file: null, containers: {}, ignoreContainers: [], logs: [], allContainers: false, docker: false };
  }
}

export { post, health, findServer, DEFAULT_PORT, RUN_DIR, LOG_FILE, STATE_FILE } from './net.mjs';

// anything that is not text is turned into text, so no object passes through uncut
export const asText = (v) => {
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v) ?? ''; } catch { return ''; }
};
export const trim = (v, n = 300) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'boolean' || typeof v === 'number') return v;
  const s = asText(v);
  return s.length > n ? s.slice(0, n) + '…' : s;
};
export { clip };

// Nomni jamoadagi rolga bog'lash: avval sozlama, keyin nomida rol bor-yo'qligi, keyin tur bo'yicha
export function resolveAgent(name, config, team) {
  if (config.containers?.[name]) return config.containers[name];
  const n = name.toLowerCase();
  // compose servis nomi konteyner nomi ichida bo'lsa (shop-api-1 ⊃ api)
  const svc = Object.keys(config.containers || {}).sort((a, b) => b.length - a.length).find((k) => n.includes(k.toLowerCase()));
  if (svc) return config.containers[svc];
  const byId = team.find((r) => n.includes(r.id.toLowerCase()));
  if (byId) return byId.id;
  const kind = guessAgent(name);
  const byKind = team.find((r) => (r.kind || guessAgent(r.id)) === kind);
  if (byKind) return byKind.id;
  return team.find((r) => (r.kind || guessAgent(r.id)) === 'devops')?.id ?? team[0]?.id ?? 'devops';
}

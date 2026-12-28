// What POST /event accepts: known fields only, each with a type and a size limit. Everything else is dropped,
// so no nested or oversized data is ever stored or sent to the browser.
const TEXT = {
  hook: 40, tool: 120, tool_use_id: 200, prompt: 220, session_id: 120, agent_id: 120, agent_type: 120,
  error: 320, stderr: 220, cwd: 500, source: 200, severity: 20, stderr_severity: 20, stderr_level: 20,
  id: 300, name: 200, kind: 40, agent: 120, state: 40, prev: 40, detail: 500, image: 300,
  key: 600, level: 20, text: 300,
};
const INPUT = {
  file_path: 220, command: 220, pattern: 220, url: 220, query: 220, description: 220, subagent_type: 220, path: 220, prompt: 180,
};
const NUMBERS = ['restarts', 'exitCode', 'count'];
const FLAGS = ['is_interrupt', 'async', 'escalated'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function texts(from, limits) {
  const out = {};
  for (const [key, max] of Object.entries(limits)) {
    const v = from[key];
    if (typeof v === 'string') out[key] = v.length > max ? `${v.slice(0, max)}…` : v;
  }
  return out;
}

export function cleanEvent(raw) {
  if (!isObject(raw) || typeof raw.hook !== 'string') return null;
  const ev = texts(raw, TEXT);
  if (isObject(raw.input)) ev.input = texts(raw.input, INPUT);
  for (const key of NUMBERS) if (Number.isFinite(raw[key])) ev[key] = raw[key];
  for (const key of FLAGS) if (typeof raw[key] === 'boolean') ev[key] = raw[key];
  return ev;
}

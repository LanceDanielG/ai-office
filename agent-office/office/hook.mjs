#!/usr/bin/env node
// Claude Code har bir hodisada shu skriptni chaqiradi (stdin'da JSON).
// Hodisani ofis serveriga yuboradi. Hech qachon xato bilan chiqmaydi va
// ~1 soniyadan ortiq kutmaydi, shuning uchun Claude sekinlashmaydi.
import { post, trim, asText, clip } from './common.mjs';
import { severityOf, legacyLevel, maxSev } from './severity.mjs';
import { ensureServer } from './ctl.mjs';
import { fromCodex, fileMemo } from './codex.mjs';

// `--codex` bilan chaqirilsa (hooks/codex.json), Codex CLI hodisalarini qabul qiladi.
// stdout doim bo'sh qoladi: Codex SessionStart / UserPromptSubmit chiqishini modelga qo'shadi (token sarflanardi).
const CODEX = process.argv.includes('--codex');

const slimInput = (input) => {
  if (!input || typeof input !== 'object') return undefined;
  const out = {};
  for (const k of ['file_path', 'command', 'pattern', 'url', 'query', 'description', 'subagent_type', 'path']) {
    if (input[k] !== undefined) out[k] = trim(input[k], 200);
  }
  if (input.prompt) out.prompt = trim(input.prompt, 160);
  return out;
};

// Bash natijasida xato bormi (PostToolUse — buyruq ishladi, lekin stderr'da xato bo'lishi mumkin)
const bashTrouble = (resp) => {
  if (!resp || typeof resp !== 'object') return undefined;
  const err = typeof resp.stderr === 'string' ? clip(resp.stderr).trim() : '';
  return err ? trim(err.split('\n').slice(-3).join(' | '), 200) : undefined;
};

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', async () => {
  try {
    const e = JSON.parse(raw);
    const hook = e.hook_event_name;

    if (hook === 'SessionStart' && process.env.AGENT_OFFICE_AUTOSTART === '1') {
      const dir = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
      await ensureServer(dir, 1500);
    }

    if (CODEX) {
      // Codex CLI: hodisalar ofis tushunadigan (Claude bilan bir xil) ko'rinishga o'giriladi
      const evs = fromCodex(e, fileMemo());
      for (const ev of evs) {
        if (!ev.stderr) continue;
        const s = severityOf(ev.stderr) ?? 'moderate';
        ev.stderr_severity = s;
        ev.stderr_level = legacyLevel(s);
      }
      if (evs.length) await post(evs);
      return process.exit(0);
    }

    const ev = {
      hook,
      tool: trim(e.tool_name, 120),
      input: slimInput(e.tool_input),
      tool_use_id: trim(e.tool_use_id, 200),
      prompt: trim(e.prompt, 200),
      session_id: trim(e.session_id, 120),
      agent_id: trim(e.agent_id, 120),
      agent_type: trim(e.agent_type, 120),
      error: trim(e.error, 300),
      is_interrupt: typeof e.is_interrupt === 'boolean' ? e.is_interrupt : undefined,
      stderr: e.tool_name === 'Bash' ? bashTrouble(e.tool_response) : undefined,
      cwd: trim(e.cwd, 500),
      // set by the dashboard for the sessions it starts, so it does not count them twice
      source: process.env.AGENT_OFFICE_DASHBOARD ? 'dashboard' : undefined,
      // a background sub-agent (Task/Agent tool) returns at once; it really ends later with SubagentStop
      async: hook === 'PostToolUse' && e.tool_response && typeof e.tool_response === 'object'
        && (e.tool_response.isAsync === true || e.tool_response.status === 'async_launched') ? true : undefined,
    };
    if (ev.stderr) {
      const s = severityOf(ev.stderr) ?? 'info';
      ev.stderr_severity = s;
      ev.stderr_level = legacyLevel(s);
    }
    if (hook === 'PostToolUseFailure') {
      // muvaffaqiyatsiz tool → o'rtacha; Bash buyrug'i non-zero exit → katta; xato matni yuqoriroq bo'lsa — o'sha
      const error = clip(asText(e.error || ''));
      const base = e.tool_name === 'Bash' && /^Exit code [1-9]/.test(error) ? 'major' : 'moderate';
      const fromText = severityOf(error.split('\n').slice(1).join('\n')) ?? 'info';
      ev.severity = maxSev(base, fromText);
    }
    if (hook === 'StopFailure') ev.severity = 'major';
    await post(ev);
  } catch {} // ofis yopiq yoki kirish buzuq: Claude ishlayveradi
  process.exit(0);
});

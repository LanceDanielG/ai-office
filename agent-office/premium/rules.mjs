// Path and clip-name rules for build.mjs. Kept apart so they can be tested without Blender.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CLIPS = ['Breathing Idle', 'Typing', 'Sitting Idle', 'Sitting Talking', 'Walking', 'Running', 'Talking', 'Waving', 'Drinking', 'Clapping', 'Jumping'];

export const expandHome = (p) => p.replace(/^~(?=$|[\/\\])/, os.homedir());

/** The real path of something that may not exist yet: resolve the part that does, keep the rest. */
function realPath(p) {
  try { return fs.realpathSync(p); } catch (e) {
    if (e.code !== 'ENOENT' || fs.lstatSync(p, { throwIfNoEntry: false })) throw new Error(`${p} cannot be resolved (broken link?).`);
    const parent = path.dirname(p);
    return parent === p ? p : path.join(realPath(parent), path.basename(p));
  }
}

export function isInside(child, parent) {
  const rel = path.relative(realPath(parent), realPath(child));
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** The git repo that holds `from`, or `fallback` when there is none. */
export function repoRoot(from, fallback) {
  for (let d = from; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    if (path.dirname(d) === d) return fallback;
  }
}

/** AGENT_OFFICE_PREMIUM_DIR, or the default. Throws if it is relative or inside the repo (licensed models must not land there). */
export function premiumDir(value, repo) {
  const dir = value ? expandHome(value) : path.join(os.homedir(), '.agent-office', 'premium');
  if (!path.isAbsolute(dir)) throw new Error(`AGENT_OFFICE_PREMIUM_DIR must be an absolute path, not "${value}".`);
  for (const d of [dir, path.join(dir, 'models')]) {
    if (isInside(d, repo)) throw new Error(`AGENT_OFFICE_PREMIUM_DIR must be outside this repo (${repo}): "${d}" is inside it. The models are licensed and must not be committed.`);
  }
  return path.resolve(dir);
}

/** For each standard clip, the matching .fbx in `files`. The result carries the standard name, whatever the file is called. */
export function pickClips(files) {
  const fbx = files.filter((f) => f.toLowerCase().endsWith('.fbx'));
  const norm = (f) => f.slice(0, -4).toLowerCase().replace(/[_-]/g, ' ');
  // An exact file name wins, so "Talking (1).fbx" is never picked over "Talking.fbx".
  return CLIPS.map((name) => ({ name, file: fbx.find((f) => norm(f) === name.toLowerCase()) ?? fbx.find((f) => norm(f).startsWith(name.toLowerCase())) }));
}

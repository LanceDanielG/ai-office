// node --test agent-office/premium/build.test.mjs   (no Blender needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CLIPS, premiumDir, pickClips } from './rules.mjs';

const BUILD = fileURLToPath(new URL('./build.mjs', import.meta.url));
const temp = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'premium-test-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};
const put = (file, text = 'keep') => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return file; };

test('premium dir: default, ~ and absolute paths', (t) => {
  const d = temp(t), repo = path.join(d, 'repo');
  fs.mkdirSync(repo);
  assert.equal(premiumDir(undefined, repo), path.join(os.homedir(), '.agent-office', 'premium'));
  assert.equal(premiumDir('~/x', repo), path.join(os.homedir(), 'x'));
  assert.equal(premiumDir(path.join(d, 'out'), repo), path.join(d, 'out'));
  assert.equal(premiumDir(path.join(d, 'repo-other'), repo), path.join(d, 'repo-other'));
});

test('premium dir: relative paths are refused', (t) => {
  const repo = temp(t);
  for (const v of ['.', 'out', './out', '~user/x']) assert.throws(() => premiumDir(v, repo), /absolute/);
});

test('premium dir: inside the repo is refused, also through links', (t) => {
  const d = temp(t), repo = path.join(d, 'repo'), out = path.join(d, 'out');
  fs.mkdirSync(path.join(repo, 'sub'), { recursive: true });
  fs.mkdirSync(out);
  fs.symlinkSync(repo, path.join(d, 'link'));
  fs.symlinkSync(path.join(repo, 'sub'), path.join(out, 'models'));
  fs.symlinkSync(path.join(repo, 'gone'), path.join(d, 'broken'));
  for (const v of [repo, path.join(repo, 'new', 'deeper'), path.join(d, 'link', 'new'), out]) assert.throws(() => premiumDir(v, repo), /outside this repo/);
  assert.throws(() => premiumDir(path.join(d, 'broken'), repo), /cannot be resolved/);
});

test('clips: the exact file name wins', () => {
  const picked = pickClips(['Talking (1).fbx', 'Talking.fbx', 'Clapping (1).fbx', 'Clapping.fbx']);
  assert.equal(picked.find((c) => c.name === 'Talking').file, 'Talking.fbx');
  assert.equal(picked.find((c) => c.name === 'Clapping').file, 'Clapping.fbx');
});

test('clips: odd file names still get the standard clip name', () => {
  const picked = pickClips(['Walking (1).fbx', 'running.FBX', 'sitting_idle.fbx', 'Sitting-Talking (2).fbx', 'notes.txt']);
  assert.deepEqual(picked.filter((c) => c.file).map((c) => [c.name, c.file]), [
    ['Sitting Idle', 'sitting_idle.fbx'], ['Sitting Talking', 'Sitting-Talking (2).fbx'], ['Walking', 'Walking (1).fbx'], ['Running', 'running.FBX'],
  ]);
  assert.deepEqual(picked.map((c) => c.name), CLIPS);
});

test('build deletes nothing it did not create', (t) => {
  const d = temp(t);
  const bad = put(path.join(d, 'bad.zip'), 'not a zip');
  const run = (cwd, dir, pack) => spawnSync(process.execPath, [BUILD, pack], { cwd, env: { ...process.env, HOME: d, AGENT_OFFICE_PREMIUM_DIR: dir }, encoding: 'utf8' });
  // An existing "pack" folder under a relative, a ~ and an absolute premium dir.
  for (const [name, dir, keep] of [['dot', '.', 'dot/pack/readme.txt'], ['tilde', '~/x', 'x/pack/readme.txt'], ['abs', path.join(d, 'proj'), 'proj/pack/readme.txt']]) {
    const file = put(path.join(d, keep)), cwd = path.join(d, name);
    fs.mkdirSync(cwd, { recursive: true });
    assert.equal(run(cwd, dir, bad).status, 1);
    assert.equal(fs.readFileSync(file, 'utf8'), 'keep');
  }
  // The zip itself lives in "pack".
  const inside = put(path.join(d, 'zipin', 'pack', 'p.zip'), 'not a zip');
  assert.equal(run(d, path.join(d, 'zipin'), inside).status, 1);
  assert.equal(fs.readFileSync(inside, 'utf8'), 'not a zip');
  // The script's own unzip folder is gone after a failure.
  assert.deepEqual(fs.readdirSync(path.join(d, 'zipin')), ['pack']);
});

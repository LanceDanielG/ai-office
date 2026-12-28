// 3D office test page: one desk, one employee typing, and the CEO you walk around.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const CM = 0.01; // Synty and Mixamo files are in centimetres, the scene is in metres
const status = document.getElementById('status');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (err) {
  status.textContent = 'The 3D office needs WebGL, and this browser could not start it. Turn on hardware acceleration or try another browser.';
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x140d0a);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

// Warm light: soft fill, one low sun for shadows, and a lamp over the desk.
scene.add(new THREE.HemisphereLight(0xffe4c4, 0x5a3a28, 1.8));
const sun = new THREE.DirectionalLight(0xffd2a0, 2.2);
sun.position.set(3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const lamp = new THREE.PointLight(0xffb060, 1.5, 4);
lamp.position.set(-0.6, 1.5, 0.1);
scene.add(lamp);

// ---- Loading. The FBX files point at textures that do not exist, so we apply the atlas ourselves. ----
const manager = new THREE.LoadingManager();
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=';
manager.setURLModifier((url) => (/\.(png|jpe?g|tga|psd|tif)$/i.test(url) && !url.startsWith('/office3d/textures/') ? BLANK : url));
const fbx = new FBXLoader(manager);

function texture(name) {
  const t = new THREE.TextureLoader().load(`/office3d/textures/${name}.png`);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const atlas = new THREE.MeshLambertMaterial({ map: texture('PolygonOffice_Texture_01_A') });
const screen = new THREE.MeshBasicMaterial({ map: texture('PolygonOffice_Texture_Sceen_01') });

async function model(folder, name) {
  const object = await fbx.loadAsync(`/office3d/${folder}/${name}.fbx`);
  object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const pick = (m) => (/screen/i.test(m.name) ? screen : atlas);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(pick) : pick(mesh.material);
    mesh.castShadow = mesh.receiveShadow = true;
    if (mesh.isSkinnedMesh) mesh.frustumCulled = false;
  });
  object.scale.setScalar(CM);
  return object;
}

// ---- Retargeting: play a Mixamo clip on a Synty skeleton. ----
// Synty bone name -> Mixamo bone name (without the "mixamorig" prefix).
const BONES = {
  Pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head',
};
for (const [s, side] of [['l', 'Left'], ['r', 'Right']]) {
  const S = s.toUpperCase();
  Object.assign(BONES, {
    [`clavicle_${s}`]: `${side}Shoulder`, [`UpperArm_${S}`]: `${side}Arm`,
    [`lowerarm_${s}`]: `${side}ForeArm`, [`Hand_${S}`]: `${side}Hand`,
    [`Thigh_${S}`]: `${side}UpLeg`, [`calf_${s}`]: `${side}Leg`,
    [`Foot_${S}`]: `${side}Foot`, [`ball_${s}`]: `${side}ToeBase`,
  });
  for (const i of [1, 2, 3]) {
    BONES[`thumb_0${i}_${s}`] = `${side}HandThumb${i}`;
    BONES[`indexFinger_0${i}_${s}`] = `${side}HandIndex${i}`;
    BONES[`finger_0${i}_${s}`] = `${side}HandMiddle${i}`; // Synty has one bone chain for the other fingers
  }
}

const worldQ = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const worldP = (o) => o.getWorldPosition(new THREE.Vector3());

// Both skeletons rest in a T-pose facing +Z, so each Synty bone can copy the Mixamo
// bone's turn away from rest, measured in world space. Returns a clip for the Synty rig.
// Call it before `character` has been moved or animated.
async function retarget(character, file) {
  const source = await fbx.loadAsync(`/office3d/mixamo/${encodeURIComponent(file)}.fbx`);
  const clip = source.animations.reduce((a, b) => (b.tracks.length > a.tracks.length ? b : a));
  source.updateMatrixWorld(true);
  character.updateMatrixWorld(true);

  const links = [];
  character.traverse((bone) => { // parents come before children
    if (!bone.isBone) return;
    const from = BONES[bone.name] && source.getObjectByName('mixamorig' + BONES[bone.name]);
    links.push({
      bone, from,
      rest: bone.quaternion.clone(),
      offset: from ? worldQ(from).invert().multiply(worldQ(bone)) : null,
    });
  });

  const pelvis = links.find((l) => l.bone.name === 'Pelvis');
  const hipsRest = worldP(pelvis.from);
  const pelvisRest = worldP(pelvis.bone);
  const pelvisLocal = pelvis.bone.position.clone();
  const ratio = pelvisRest.y / hipsRest.y; // Mixamo centimetres to Synty metres, by leg length

  const mixer = new THREE.AnimationMixer(source);
  mixer.clipAction(clip).play();
  const frames = Math.max(2, Math.round(clip.duration * 30) + 1);
  const times = [];
  const hips = [];
  for (let f = 0; f < frames; f++) {
    times.push((f / (frames - 1)) * clip.duration);
    mixer.setTime(Math.min(times[f], clip.duration - 1e-4));
    source.updateMatrixWorld(true);
    hips.push(worldP(pelvis.from));
  }
  // Walk and run clips travel forward. Take that travel out (the keys move the CEO) and remember the speed.
  const travel = hips[frames - 1].clone().sub(hips[0]).setY(0);
  const moving = travel.length() > 30;
  const speed = moving ? (travel.length() * ratio) / clip.duration : 0;

  const values = links.map(() => []);
  const positions = [];
  for (let f = 0; f < frames; f++) {
    mixer.setTime(Math.min(times[f], clip.duration - 1e-4));
    source.updateMatrixWorld(true);
    links.forEach((link, i) => {
      const { bone, from, offset, rest } = link;
      if (from) bone.quaternion.copy(worldQ(bone.parent).invert().multiply(worldQ(from).multiply(offset)));
      else bone.quaternion.copy(rest);
      if (link === pelvis) {
        const move = hips[f].clone();
        if (moving) move.addScaledVector(travel, -f / (frames - 1)).sub(hips[0]).add(hipsRest).setZ(hipsRest.z);
        const target = move.sub(hipsRest).multiplyScalar(ratio).add(pelvisRest);
        bone.position.copy(bone.parent.worldToLocal(target));
        positions.push(...bone.position.toArray());
      }
      bone.updateMatrixWorld(true);
      values[i].push(...bone.quaternion.toArray());
    });
  }
  links.forEach((l) => l.bone.quaternion.copy(l.rest));
  pelvis.bone.position.copy(pelvisLocal);
  character.updateMatrixWorld(true);

  const tracks = links.map((l, i) => new THREE.QuaternionKeyframeTrack(`${l.bone.name}.quaternion`, times, values[i]));
  tracks.push(new THREE.VectorKeyframeTrack('Pelvis.position', times, positions));
  const result = new THREE.AnimationClip(file, clip.duration, tracks);
  result.userData = { speed };
  return result;
}

async function person(name, files) {
  const body = await model('characters', name);
  const clips = [];
  for (const file of files) clips.push(await retarget(body, file)); // one at a time: they share the bones
  const mixer = new THREE.AnimationMixer(body);
  const actions = clips.map((c) => mixer.clipAction(c));
  let current = actions[0];
  current.play();
  const play = (i) => {
    if (actions[i] === current) return;
    actions[i].reset().play().crossFadeFrom(current, 0.25, false);
    current = actions[i];
  };
  const group = new THREE.Group(); // move the group; the model keeps its own scale
  group.add(body);
  scene.add(group);
  return { group, body, mixer, clips, play };
}

// ---- The room ----
const solids = []; // floor rectangles the CEO cannot walk into: [minX, maxX, minZ, maxZ]

async function prop(name, x, y, z, turn = 0) {
  const object = await model('props', name);
  object.position.set(x, y, z);
  object.rotation.y = turn;
  scene.add(object);
  return object;
}

async function room() {
  const tile = await model('props', 'SM_Bld_Floor_Carpet_01'); // 2.5 m square, corner at the origin
  const carpet = atlas.clone();
  carpet.color.set(0xffc0a0); // warm red, like the reference pictures
  tile.traverse((m) => { if (m.isMesh) m.material = carpet; });
  for (let x = -3; x < 3; x++) {
    for (let z = -2; z < 3; z++) {
      const copy = tile.clone();
      copy.position.set(x * 2.5, 0, z * 2.5);
      scene.add(copy);
    }
  }
  // The desk model is 75 cm high, which buries the typing hands. Lower it to meet them.
  const top = 0.66;
  const desk = await prop('SM_Prop_Desk_01', 0, 0, 0);
  desk.scale.y *= top / 0.75;
  await Promise.all([
    prop('SM_Prop_Computer_Monitor_01', 0, top, -0.2),
    prop('SM_Prop_Computer_Keyboard_01', 0, top, 0.13),
    prop('SM_Prop_Computer_Mousepad_01', 0.55, top, 0.2),
    prop('SM_Prop_Computer_Mouse_01', 0.55, top + 0.01, 0.2),
    prop('SM_Prop_Desklamp_01', -0.75, top, -0.2),
    prop('SM_Prop_Paper_Pile_01', -0.7, top, 0.18),
    prop('SM_Prop_Plant_01', 1.65, 0, -0.1),
    // Cubicle: each wall model runs from its own origin towards -X (the half wall is 1 m).
    prop('SM_Prop_CubicalWall_01', 1.05, 0, -0.5),
    prop('SM_Prop_CubicalWall_01_Half', -1.05, 0, -0.5, Math.PI / 2),
    prop('SM_Prop_CubicalWall_01_Half', 1.05, 0, -0.5, Math.PI / 2),
  ]);
  solids.push([-1.0, 1.0, -0.5, 0.45], [-1.11, -0.99, -0.55, 0.5], [0.99, 1.11, -0.55, 0.5],
    [-1.1, 1.1, -0.57, -0.43], [1.4, 1.9, -0.4, 0.2]);
}

// ---- Controls ----
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const view = { yaw: 0.35, pitch: 0.6, distance: 3.8 }; // camera around the CEO
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
canvas.addEventListener('pointermove', (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  view.yaw -= e.movementX * 0.006;
  view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * 0.004, 0.15, 1.3);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  view.distance = THREE.MathUtils.clamp(view.distance + e.deltaY * 0.003, 1.8, 9);
}, { passive: false });

const RADIUS = 0.25;
const free = (x, z) => x > -7 && x < 7 && z > -4.5 && z < 7
  && !solids.some(([a, b, c, d]) => x > a - RADIUS && x < b + RADIUS && z > c - RADIUS && z < d + RADIUS);

function walk(ceo, dt) {
  const side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const ahead = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  if (!side && !ahead) return ceo.play(0);
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const gait = run ? 2 : 1;
  const speed = run ? 3.5 : 1.4;
  const heading = Math.atan2(side, ahead); // relative to the camera
  const angle = view.yaw + Math.PI - heading;
  const p = ceo.group.position;
  const x = p.x + Math.sin(angle) * speed * dt;
  const z = p.z + Math.cos(angle) * speed * dt;
  if (free(x, p.z)) p.x = x; // one axis at a time, so you slide along walls
  if (free(p.x, z)) p.z = z;
  const turn = Math.atan2(Math.sin(angle - ceo.group.rotation.y), Math.cos(angle - ceo.group.rotation.y));
  ceo.group.rotation.y += turn * Math.min(1, dt * 12);
  ceo.play(gait);
  // Match the legs to the ground speed so the feet do not slide much.
  const natural = ceo.clips[gait].userData.speed;
  ceo.mixer.timeScale = natural ? speed / natural : 1;
}

// ---- Start ----
async function start() {
  await room();
  const employee = await person('SK_Chr_Developer_Male_01', ['Typing', 'Sitting Idle']);
  const ceo = await person('SK_Chr_Boss_Male_01', ['Breathing Idle', 'Walking', 'Running']);

  // Sit the employee facing the desk, then put the chair under wherever the clip puts the hips.
  employee.group.rotation.y = Math.PI;
  employee.group.position.set(0, 0, 0.72);
  employee.mixer.update(0);
  employee.group.updateMatrixWorld(true);
  const hips = worldP(employee.body.getObjectByName('Pelvis'));
  await prop('SM_Prop_Chair_05', hips.x, 0, hips.z + 0.04, Math.PI);
  solids.push([hips.x - 0.3, hips.x + 0.3, hips.z - 0.3, hips.z + 0.35]);

  ceo.group.position.set(0.3, 0, 2.6);
  ceo.group.rotation.y = Math.PI;

  const clock = new THREE.Timer();
  let typing = 0;
  renderer.setAnimationLoop((now) => {
    clock.update(now);
    const dt = Math.min(clock.getDelta(), 0.1);
    typing = (typing + dt) % 24;
    employee.play(typing < 17 ? 0 : 1); // mostly typing, a short rest now and then
    ceo.mixer.timeScale = 1;
    walk(ceo, dt);
    employee.mixer.update(dt);
    ceo.mixer.update(dt);

    const look = ceo.group.position;
    const flat = Math.cos(view.pitch) * view.distance;
    camera.position.set(
      look.x + Math.sin(view.yaw) * flat,
      1.1 + Math.sin(view.pitch) * view.distance,
      look.z + Math.cos(view.yaw) * flat,
    );
    camera.lookAt(look.x, 1.0, look.z);
    renderer.render(scene, camera);
  });
  status.innerHTML = '3D office test &middot; <a href="/">back to the dashboard</a>';
  window.office3d = { view, ceo, employee, camera, scene }; // handy in the browser console
}

start().catch((err) => {
  console.error(err);
  status.textContent = 'Could not load the 3D office: ' + err.message;
});

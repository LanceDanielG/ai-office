const FLOOR = { minX: -20, maxX: 30, minZ: -15, maxZ: 15 };
const PIECE = 2.5;
const box = (cx, cz, w, d) => ({ minX: cx - w / 2, minZ: cz - d / 2, maxX: cx + w / 2, maxZ: cz + d / 2 });
const ROOMS = [
  { id: "meeting", name: "Meeting room", minX: -20, maxX: -10, minZ: -15, maxZ: -5, floor: "B:Floor_Wood_01", palette: "03", walls: "01", style: "trim" },
  { id: "manager", name: "Manager office", minX: -10, maxX: -2.5, minZ: -15, maxZ: -5, floor: "B:Floor_Carpet_01", palette: "02", walls: "03", style: "trim" },
  { id: "studio", name: "Studio", minX: -2.5, maxX: 5, minZ: -15, maxZ: -5, floor: "B:Floor_Carpet_01", palette: "04", walls: "04", style: "blank" },
  { id: "server", name: "Server room", minX: 5, maxX: 10, minZ: -15, maxZ: -5, floor: "B:Floor_Panel_01", palette: "02", walls: "02", style: "blank" },
  { id: "game", name: "Game room", minX: 10, maxX: 20, minZ: -15, maxZ: -5, floor: "B:Floor_Wood_01", palette: "01", walls: "01", style: "brick" },
  { id: "security", name: "Cyber Security", minX: 20, maxX: 30, minZ: -15, maxZ: -5, floor: "B:Floor_Carpet_01", palette: "04", walls: "04", style: "blank" },
  { id: "corridor", name: "Corridor", minX: -20, maxX: 30, minZ: -5, maxZ: -2.5, floor: "B:Floor_Wood_01", palette: "04", walls: "01", style: "baseboard" },
  { id: "kitchen", name: "Kitchen", minX: -20, maxX: -10, minZ: -2.5, maxZ: 5, floor: "B:Floor_Tiles_01", palette: "02", walls: "01", style: "trim" },
  { id: "reception", name: "Reception", minX: -20, maxX: -10, minZ: 5, maxZ: 15, floor: "B:Floor_Wood_01", palette: "03", walls: "01", style: "trim" },
  { id: "wc-women", name: "Restroom", minX: -2.5, maxX: 0, minZ: 10, maxZ: 15, floor: "B:Floor_Tiles_01", palette: "01", walls: "02", style: "blank" },
  { id: "wc-men", name: "Restroom", minX: 0, maxX: 2.5, minZ: 10, maxZ: 15, floor: "B:Floor_Tiles_01", palette: "01", walls: "02", style: "blank" },
  { id: "lounge", name: "Lounge", minX: -10, maxX: 2.5, minZ: -2.5, maxZ: 15, floor: "B:Floor_Wood_01", palette: "01", walls: "01", style: "baseboard" },
  { id: "cubicles", name: "Workspace", minX: 2.5, maxX: 20, minZ: -2.5, maxZ: 15, floor: "B:Floor_Carpet_01", palette: "02", walls: "03", style: "baseboard" }
];
const WIDE = /* @__PURE__ */ new Set(["window2x", "glassLarge", "glassLargeDoor", "doorLarge"]);
const repeat = (k, n) => Array(n).fill(k);
const WALL_RUNS = [
  // outer walls
  { a: [-20, -15], b: [30, -15], face: "+z", pieces: ["window", "solid", "solid", "window", "window2x", "covered", "solid", "window", "window", "window", "window2x", "covered", "window", "solid", "window", "window", ...repeat("solid", 4)] },
  { a: [-20, -15], b: [-20, 15], face: "+x", pieces: ["window2x", "covered", "window2x", "covered", "elevator", "window", "solid", "window", "glassdoor", "solid", "window", "window"] },
  // the old east wall: the game room's side of the Cyber Security wall, then open where the corridor runs on into the wing
  { a: [20, -15], b: [20, 15], face: "-x", pieces: ["solid", "solid", "solid", "solid", "open", "window", "window", "solid", "window2x", "covered", "solid", "window"] },
  { a: [-20, 15], b: [20, 15], face: "-z", pieces: ["window", "glassLargeDoor", "covered", "window", "window", "window", "window", "solid", "solid", "window2x", "covered", "window", "window2x", "covered", "window", "window"] },
  // back rooms ↔ corridor (z = -5)
  { a: [-20, -5], b: [-10, -5], face: "-z", pieces: ["glassLarge", "covered", "glassLargeDoor", "covered"] },
  // the manager's glass front faces the corridor so its door sits at the west end, clear of her meeting table
  { a: [-10, -5], b: [-2.5, -5], face: "+z", pieces: ["glassdoor", "glass", "glass"] },
  { a: [-2.5, -5], b: [20, -5], face: "-z", pieces: ["doorLarge", "covered", "solid", "door", "solid", "solid", "doorLarge", "covered", "solid"] },
  // corridor ↔ front zones (z = -2.5)
  { a: [-20, -2.5], b: [20, -2.5], face: "+z", pieces: ["solid", "doorLarge", "covered", "solid", ...repeat("open", 5), "solid", "door", "solid", "whiteboard", "whiteboard", "solid", "door"] },
  // back-room dividers
  { a: [-10, -15], b: [-10, -5], face: "+x", pieces: repeat("solid", 4) },
  { a: [-2.5, -15], b: [-2.5, -5], face: "+x", pieces: repeat("solid", 4) },
  { a: [5, -15], b: [5, -5], face: "+x", pieces: repeat("solid", 4) },
  { a: [10, -15], b: [10, -5], face: "+x", pieces: repeat("solid", 4) },
  // kitchen ↔ reception (z = 5)
  { a: [-20, 5], b: [-10, 5], face: "+z", pieces: ["solid", "solid", "solid", "door"] },
  // kitchen / reception ↔ lounge (x = -10)
  { a: [-10, -2.5], b: [-10, 15], face: "+x", pieces: ["solid", "door", "solid", "glassLarge", "covered", "doorLarge", "covered"] },
  // lounge ↔ workspace (x = 2.5), glass so you can see the team; solid behind the restrooms
  { a: [2.5, -2.5], b: [2.5, 15], face: "+x", pieces: ["glass", "glassdoor", "glassLarge", "covered", "glassdoor", "solid", "glass"] },
  // restrooms in the lounge's south-east corner: women's (x -2.5..0) and men's (x 0..2.5), doors toward the lounge
  { a: [-2.5, 10], b: [2.5, 10], face: "-z", pieces: ["door", "door"] },
  { a: [-2.5, 10], b: [-2.5, 15], face: "-x", pieces: ["solid", "solid"] },
  { a: [0, 10], b: [0, 15], face: "+x", pieces: ["solid", "solid"] },
  // east wing: Cyber Security behind a glass front with its door near the west end, the corridor on to the moved elevator
  { a: [20, -5], b: [30, -5], face: "+z", pieces: ["glass", "glassdoor", "glassLarge", "covered"] },
  { a: [20, -15], b: [20, -5], face: "+x", pieces: repeat("solid", 4) },
  { a: [30, -15], b: [30, -2.5], face: "-x", pieces: ["solid", "window", "window", "solid", "elevator"] },
  { a: [20, -2.5], b: [30, -2.5], face: "-z", pieces: ["solid", "window", "window", "solid"] }
];
const DOOR_OPEN = [0.7, 1.8];
const GLASS_DOOR_OPEN = [0.15, 1.15];
const LARGE_DOOR_HALF = 0.95;
function piecePlacement(run, i, span = 1) {
  const alongX = run.a[1] === run.b[1];
  const sign = alongX ? Math.sign(run.b[0] - run.a[0]) : Math.sign(run.b[1] - run.a[1]);
  const s0 = (alongX ? run.a[0] : run.a[1]) + sign * PIECE * i;
  const s1 = s0 + sign * PIECE * span;
  const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
  let pos, rot;
  if (alongX) {
    const z = run.a[1];
    if (run.face === "+z") {
      pos = [lo, 0, z];
      rot = 0;
    } else {
      pos = [hi, 0, z];
      rot = Math.PI;
    }
  } else {
    const x = run.a[0];
    if (run.face === "+x") {
      pos = [x, 0, hi];
      rot = Math.PI / 2;
    } else {
      pos = [x, 0, lo];
      rot = -Math.PI / 2;
    }
  }
  return { pos, rot, alongX, lo, hi, fixed: alongX ? run.a[1] : run.a[0] };
}
function wallBoxes() {
  const out = [];
  const t = 0.1;
  for (const run of WALL_RUNS) {
    run.pieces.forEach((k, i) => {
      if (k === "open" || k === "covered") return;
      const p = piecePlacement(run, i, WIDE.has(k) ? 2 : 1);
      const mid = (p.lo + p.hi) / 2;
      const forward = run.face === "+z" || run.face === "-x";
      const hole = (a, b) => forward ? [p.lo + a, p.lo + b] : [p.hi - b, p.hi - a];
      const gap = k === "glassdoor" ? hole(...GLASS_DOOR_OPEN) : hole(...DOOR_OPEN);
      const spans = k === "door" || k === "glassdoor" || k === "lowgap" ? [[p.lo, gap[0]], [gap[1], p.hi]] : k === "doorLarge" || k === "glassLargeDoor" ? [[p.lo, mid - LARGE_DOOR_HALF], [mid + LARGE_DOOR_HALF, p.hi]] : [[p.lo, p.hi]];
      for (const [a, b] of spans) out.push(p.alongX ? { minX: a, maxX: b, minZ: p.fixed - t, maxZ: p.fixed + t } : { minX: p.fixed - t, maxX: p.fixed + t, minZ: a, maxZ: b });
    });
  }
  return out;
}
const WALLS = wallBoxes().map((b) => ({ box: b, kind: "solid" }));
const DESK_SIZE = { w: 1.92, d: 0.89 };
const CUBICLE = { back: -0.5, front: 0.5 };
const CUBE_X = [6.5, 8.5, 10.5, 12.5, 14.5];
const CUBE_Z = [1.6, 6.2, 10.8];
const DEFAULT_CUBICLES = CUBE_Z.flatMap((z) => CUBE_X.map((x) => ({ x, z })));
const saved = globalThis.__OFFICE_LAYOUT__?.cubicles;
const CUBICLE_DESKS = saved?.length === DEFAULT_CUBICLES.length ? saved : DEFAULT_CUBICLES;
const DESKS = {
  research: CUBICLE_DESKS[6],
  developer: CUBICLE_DESKS[7],
  designer: CUBICLE_DESKS[11],
  qa: CUBICLE_DESKS[12],
  manager: { x: -6.25, z: -11.2 },
  // the rest of a bigger team; the last two cubicles stay with the background staff
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 8, 9, 10].map((desk, i) => [`seat${i + 1}`, CUBICLE_DESKS[desk]]))
};
const isAgentDesk = (x, z) => Object.values(DESKS).some((d) => d.x === x && d.z === z);
const STAFF_DESKS = CUBICLE_DESKS.filter((d) => !isAgentDesk(d.x, d.z));
const DESK_ROT = { manager: Math.PI };
const deskSeat = (id) => DESK_ROT[id] ? { x: DESKS[id].x, z: DESKS[id].z - 0.82, rot: 0 } : { x: DESKS[id].x, z: DESKS[id].z + 0.82, rot: Math.PI };
const MEETING_TABLE = { x: -15, z: -10.3, w: 4.06, d: 2.22 };
const GUEST_SEATS = [
  { x: -13.75, z: -11.9, rot: 0 },
  { x: -13.75, z: -8.7, rot: Math.PI }
];
const WHITEBOARD = { x: 12.5, z: -2.38 };
const COFFEE_BAR = { x: -19.45, z: 1, w: 1.05, d: 4.2 };
const KITCHEN_ISLAND = { x: -15.2, z: 1.2, w: 2.06, d: 2 };
const COFFEE_SPOTS = [
  { x: -18.3, z: -0.2, rot: -Math.PI / 2 },
  { x: -18.3, z: 2, rot: -Math.PI / 2 },
  { x: -13.6, z: 3.4, rot: -2.3 },
  { x: -16.8, z: 3.5, rot: 2.6 }
];
const POOL_TABLES = [{ x: -5.6, z: 1.8 }, { x: -1.6, z: 7.2 }];
const FOOSBALL = { x: -7.5, z: 7.4 };
const SOFA = { x: -5, z: 13.6, w: 2.3, d: 0.85 };
const LOUNGE_TABLE = { x: -5, z: 12.2, w: 1, d: 0.7 };
const BEANBAGS = [[-7.6, 11.6, "Chair_BeanBag_01", 0.8], [-3.4, 11, "Chair_BeanBag_02", -0.8], [-8.6, -0.6, "Chair_BeanBag_03", 0.5], [0.8, 0.2, "Chair_BeanBag_04", -0.6]];
const RECEPTION = { x: -15.2, z: 9 };
const LOBBY_SOFA = { x: -18.9, z: 11 };
const TABLE_TENNIS = { x: 15, z: -9.2 };
const SOC_DESKS = [-11.2, -8.3].flatMap((z) => [23.08, 25, 26.92].map((x) => ({ x, z })));
const SOC_FREE_SEAT = { x: SOC_DESKS[4].x, z: SOC_DESKS[4].z + 0.82, rot: Math.PI };
const PLANTS = [
  [-19.2, -14.2, "Plant_13"],
  [-10.8, -14.2, "Plant_12"],
  [-3.3, -14.2, "Plant_06"],
  [19.2, -14.2, "Plant_14"],
  [-19.2, 14.2, "Plant_14"],
  [-10.8, 14.2, "Plant_12"],
  [19.2, 14.2, "Plant_14"],
  [3.3, 14.2, "Plant_12"],
  [-9.35, -2.05, "Plant_05"],
  [1.7, -1.7, "Plant_04"],
  [19.35, -0.4, "Plant_06"]
];
const FLOOR_DECOR = [
  ["Shelf_06", -19.62, -8, Math.PI / 2, 0.45, 1.45],
  // meeting room sideboard under the windows
  ["Plant_02", -19.3, -5.7, 0.4, 0.6, 0.6],
  ["Shelf_07", -6.25, -14.6, 0, 3.1, 0.5],
  // manager's bookcase
  ["Plant_01", -9.45, -14.4, 0.8, 0.7, 0.7],
  ["Shelf_01", -2.07, -12, Math.PI / 2, 0.5, 1.25],
  // studio
  ["Plant_02", 4.4, -14.4, 1.1, 0.6, 0.6],
  ["Shelf_04", 10.52, -11.5, Math.PI / 2, 0.7, 1.15],
  // game room trophies
  ["Plant_02", 10.7, -5.7, 2, 0.6, 0.6],
  ["Plant_02", -19.5, -4.5, 0.3, 0.6, 0.6],
  // corridor ends
  ["Plant_02", 19.5, -4.5, 2.4, 0.6, 0.6],
  ["Plant_10", -18.4, 4.55, 0.5, 0.5, 0.5],
  // kitchen
  ["CoatRack_01", -18.3, 14.3, 0.3, 0.5, 0.5],
  // reception
  ["Shelf_05", -19.6, 9.2, Math.PI / 2, 0.45, 1.4],
  ["Shelf_02", -9.57, -0.55, Math.PI / 2, 0.5, 2.2],
  // lounge library wall
  ["Plant_13", -9.3, 14.3, 0.6, 0.8, 0.8],
  ["Plant_12", -3.3, 14.35, 1.7, 0.8, 0.8],
  ["Plant_04", 4.95, 6, 0.2, 0.7, 0.7],
  // ends of the cubicle rows
  ["Plant_05", 4.95, 10.6, 1.4, 0.7, 0.7],
  ["Plant_05", 16.3, 1.4, 0.9, 0.7, 0.7],
  ["Plant_04", 16.3, 6, 2.2, 0.7, 0.7],
  ["Plant_02", 16.3, 10.6, 0.7, 0.7, 0.7],
  // meeting room side table, manager's small meeting table and vintage cabinet
  ["Table_02", -11.2, -9.6, 0, 1.35, 1.3],
  ["Table_Conference_03", -6.6, -7.6, Math.PI / 2, 2.9, 4.1],
  ["Cabinets_02", -9.4, -11.5, Math.PI / 2, 0.9, 0.7],
  // studio second desk
  ["Desk_02", 3.3, -8, 0, 2, 2],
  // server room: supply rack, small rack, power, cart, utility sink
  ["Shelf_03", 9.7, -11, -Math.PI / 2, 0.5, 1.2],
  ["Server_Cabinet_03", 5.55, -11, Math.PI / 2, 0.8, 0.6],
  ["Powerbox_01", 9.45, -7.6, -Math.PI / 2, 0.8, 1],
  ["PowerBox_02", 5.35, -7, Math.PI / 2, 0.3, 0.4],
  ["AirVent_02", 7.5, -14.55, 0, 1.25, 0.55],
  ["Cart_02", 8.8, -6.6, Math.PI / 2, 1.1, 0.7],
  ["Sink_01", 9.5, -5.6, -Math.PI / 2, 0.8, 0.8],
  ["Janitor_Bucket_01", 8.6, -5.65, 0, 0.5, 0.5],
  // game room: retro gaming table, TV on wheels, mini fridge
  ["Table_01", 10.85, -13.6, Math.PI / 2, 1.35, 2.15],
  ["Rolling_TV_01", 16.8, -11.6, Math.PI, 1.3, 0.9],
  ["MiniFridge_01", 19.45, -12.6, -Math.PI / 2, 0.8, 0.8],
  // kitchen second fridge
  ["Fridge_02", -19.4, -1.9, Math.PI / 2, 0.85, 0.95],
  // reception: sculpture, armchair, visitor chairs, mail cart
  ["Sculpture_Base_01", -12, 12.6, 0, 1.7, 1.7],
  ["Couch_01", -16.6, 11, -Math.PI / 2, 0.95, 1.2],
  ["Chair_08", -15.2, 10.5, Math.PI, 0.75, 0.75],
  ["Chair_08", -14, 10.5, Math.PI, 0.75, 0.75],
  ["Cart_01", -17, 14.2, Math.PI / 2, 1.2, 0.6],
  // workspace: supply rack, coffee point, standing desk, print station, corridor vacuum
  ["Shelf_03", 19.55, 5.8, -Math.PI / 2, 0.5, 1.2],
  ["Table_03", 9.5, 14.3, Math.PI, 1.9, 0.9],
  ["Desk_Standing_01", 6.4, 14.1, Math.PI, 1.6, 0.85],
  ["Desk_05", 13.4, 13.8, Math.PI, 2.75, 2.1],
  ["Vacuum_01", 5, -4.5, 0.3, 0.9, 0.7],
  // lounge: a laptop desk against the restroom wall
  ["Desk_01", -3.1, 12.9, -Math.PI / 2, 0.9, 2],
  // cyber security: racks in the north-east corner, a supply rack and the incident board on the west wall, files, shredder
  ["Server_Cabinet_01_Full", 29.35, -14.3, -Math.PI / 2, 1, 0.93],
  ["Server_Cabinet_02_Full", 29.35, -13.35, -Math.PI / 2, 1, 0.93],
  ["Shelf_03", 20.42, -13.3, Math.PI / 2, 0.5, 1.2],
  ["Whiteboard_02", 20.55, -9.7, Math.PI / 2, 0.71, 1.63],
  ["Cabinets_01", 29.58, -9.4, -Math.PI / 2, 0.56, 0.48],
  ["Cabinets_03", 29.58, -8.9, -Math.PI / 2, 0.56, 0.48],
  ["PaperShredder_01", 20.32, -6.3, Math.PI / 2, 0.25, 0.35],
  ["Plant_05", 29.45, -5.55, -0.6, 0.8, 0.8]
];
function cubicleWalls() {
  const out = [];
  const w = (x1, z1, x2, z2) => ({ minX: Math.min(x1, x2) - 0.04, minZ: Math.min(z1, z2) - 0.04, maxX: Math.max(x1, x2) + 0.04, maxZ: Math.max(z1, z2) + 0.04 });
  for (const d of CUBICLE_DESKS) {
    out.push(w(d.x - 1, d.z + CUBICLE.back, d.x + 1, d.z + CUBICLE.back));
    out.push(w(d.x - 1, d.z + CUBICLE.back, d.x - 1, d.z + CUBICLE.front));
    out.push(w(d.x + 1, d.z + CUBICLE.back, d.x + 1, d.z + CUBICLE.front));
  }
  return out;
}
const OBSTACLES = [
  ...wallBoxes(),
  ...cubicleWalls(),
  ...CUBICLE_DESKS.map((d) => box(d.x, d.z, DESK_SIZE.w, DESK_SIZE.d)),
  ...SOC_DESKS.map((d) => box(d.x, d.z, DESK_SIZE.w, DESK_SIZE.d)),
  box(DESKS.manager.x, DESKS.manager.z, 2.18, 0.95),
  box(MEETING_TABLE.x, MEETING_TABLE.z, MEETING_TABLE.w, MEETING_TABLE.d),
  box(COFFEE_BAR.x, COFFEE_BAR.z, COFFEE_BAR.w, COFFEE_BAR.d),
  box(KITCHEN_ISLAND.x, KITCHEN_ISLAND.z, KITCHEN_ISLAND.w, KITCHEN_ISLAND.d),
  box(-19.4, 3.9, 0.8, 1.3),
  // fridge
  box(-11, -1.8, 1.25, 0.85),
  // vending machine
  box(-12.6, -1.9, 0.6, 0.5),
  // water cooler
  ...POOL_TABLES.map((p) => box(p.x, p.z, 3.4, 1.95)),
  box(FOOSBALL.x, FOOSBALL.z, 1.5, 1.45),
  box(SOFA.x, SOFA.z, SOFA.w, SOFA.d),
  box(LOUNGE_TABLE.x, LOUNGE_TABLE.z, LOUNGE_TABLE.w, LOUNGE_TABLE.d),
  ...BEANBAGS.map(([x, z]) => box(x, z, 0.9, 0.9)),
  box(RECEPTION.x + 0.04, RECEPTION.z + 0.25, 3.2, 0.9),
  box(RECEPTION.x - 1.15, RECEPTION.z - 0.6, 0.8, 1),
  // L-shaped desk; the receptionist sits in its corner
  box(LOBBY_SOFA.x, LOBBY_SOFA.z, 0.95, 2.3),
  box(TABLE_TENNIS.x, TABLE_TENNIS.z, 4.1, 2.05),
  box(19.3, -8.6, 1, 0.9),
  // arcade
  box(19.3, -6.6, 0.8, 1.2),
  // jukebox
  box(19.4, -11.3, 0.85, 1.25),
  // vending machine
  box(11.9, -6.9, 1.9, 1.9),
  // snack table
  box(-3.6, -7, 0.92, 1.94),
  // manager couch
  box(1.25, -13.4, 3.6, 2),
  // green screen
  box(7.5, -12.5, 4.2, 1),
  // server racks
  box(7.5, -9.5, 4.2, 1),
  box(16.5, 12.8, 1.5, 0.65),
  // photocopier
  box(-8.4, 9, 2.2, 2.2),
  // lounge corner seating
  box(-9.33, 5.2, 1, 0.9),
  // lounge arcade
  // restrooms: stalls, vanities, urinals
  box(-1.245, 14.075, 2.15, 1.55),
  box(1.305, 14.075, 2.15, 1.55),
  box(-2.095, 11.65, 0.81, 2.5),
  box(0.555, 11.65, 0.81, 2.5),
  box(2.29, 11.7, 0.42, 2.32),
  // manager meeting chairs, studio desk chair, game room chair, workspace extras
  box(6.4, 13.6, 0.9, 1.8),
  // treadmill under the standing desk
  box(13.4, 12.3, 0.7, 0.7),
  // print station chair
  box(11.42, 13.6, 0.1, 2.5),
  box(7.72, 14.2, 0.1, 1.25),
  box(4.9, 13.85, 0.1, 2),
  // dividers
  box(18.6, -13.3, 0.7, 0.7),
  // gym ball
  box(-6, -2.1, 1.4, 0.4),
  // shelf
  box(1.4, 5.4, 0.8, 0.8),
  box(1, 6.5, 0.6, 0.6),
  // fan
  ...PLANTS.map(([x, z]) => box(x, z, 0.8, 0.8)),
  ...FLOOR_DECOR.map(([, x, z, , w, d]) => box(x, z, w, d))
];
const SOFA_SEATS = [{ x: -5.6, z: 13.25, rot: Math.PI }];
[
  ...Object.keys(DESKS).map((id) => ({ id: `pc-${id}`, kind: "computer", x: DESKS[id].x, z: DESKS[id].z + 0.2, label: "Open task panel", agent: id })),
  { id: "whiteboard", kind: "whiteboard", x: WHITEBOARD.x, z: WHITEBOARD.z + 0.9, label: "View project whiteboard" },
  { id: "meeting", kind: "meeting", x: MEETING_TABLE.x, z: MEETING_TABLE.z, label: "Watch the team discussion" },
  { id: "manager-office", kind: "manager", x: DESKS.manager.x + 2.2, z: DESKS.manager.z + 1, label: "Open task management" },
  ...GUEST_SEATS.map((s, i) => ({ id: `guest-seat-${i}`, kind: "seat", x: s.x, z: s.z, label: "Sit at the meeting table", seat: s })),
  ...SOFA_SEATS.map((s, i) => ({ id: `sofa-${i}`, kind: "seat", x: s.x, z: s.z - 0.6, label: "Sit on the sofa", seat: s })),
  { id: "soc-seat", kind: "seat", x: SOC_FREE_SEAT.x, z: SOC_FREE_SEAT.z + 0.6, label: "Sit at the free security console", seat: SOC_FREE_SEAT }
];
const BASE_IDS = ["manager", "research", "developer", "designer", "qa"];
const EXTRA_IDS = Array.from({ length: 9 }, (_, i) => `seat${i + 1}`);
const AGENT_IDS = [...BASE_IDS, ...EXTRA_IDS];
const SEAT_KIND = Object.fromEntries(AGENT_IDS.map((id) => [id, BASE_IDS.includes(id) ? id : "developer"]));
const PROFILES = {
  manager: {
    id: "manager",
    name: "Olivia",
    role: "Manager Agent",
    color: "#f59e0b",
    bio: "Takes the brief, splits it into tasks, assigns them and keeps the project moving."
  },
  research: {
    id: "research",
    name: "Leo",
    role: "Research Agent",
    color: "#22c55e",
    bio: "Finds information, studies competitors and turns it into clear requirements."
  },
  developer: {
    id: "developer",
    name: "Max",
    role: "Developer Agent",
    color: "#3b82f6",
    bio: "Writes the code: pages, components, APIs and integrations."
  },
  designer: {
    id: "designer",
    name: "Mia",
    role: "Designer Agent",
    color: "#ec4899",
    bio: "Designs the interface: layouts, components, colors and states."
  },
  qa: {
    id: "qa",
    name: "Sam",
    role: "QA Agent",
    color: "#a855f7",
    bio: "Tests every feature, finds bugs and sends them back with clear steps."
  }
};
(() => {
  try {
    return location.pathname.startsWith("/premium") || new URLSearchParams(location.search).has("replay");
  } catch {
    return false;
  }
})();
for (const id of EXTRA_IDS) PROFILES[id] = { id, name: "New hire", role: "Agent", color: "#8b93a7", bio: "" };
const hash = (s) => [...s].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7);
const FIXED = {
  manager: ["Michael", "m"],
  backend: ["Emma", "f"],
  frontend: ["Jake", "m"],
  qa: ["Olivia", "f"],
  devops: ["Ryan", "m"],
  mobile: ["Ava", "f"],
  data: ["Ethan", "m"],
  design: ["Sophia", "f"],
  security: ["Noah", "m"],
  docs: ["Grace", "f"]
};
const POOL = [
  ["Lucas", "m"],
  ["Mia", "f"],
  ["Daniel", "m"],
  ["Chloe", "f"],
  ["Henry", "m"],
  ["Lily", "f"],
  ["Owen", "m"],
  ["Zoe", "f"],
  ["Caleb", "m"],
  ["Nora", "f"]
];
const RESERVE = [["Ivy", "f"], ["Leo", "m"], ["Ella", "f"], ["Max", "m"], ["Ruby", "f"], ["Theo", "m"]];
function person(roleId) {
  const key = roleId.toLowerCase();
  if (FIXED[key]) return FIXED[key];
  return POOL[hash(key) % POOL.length];
}
const SPECIAL = { devops: "DevOps", ios: "iOS", ml: "ML", ai: "AI", qa: "QA", ui: "UI", ux: "UX", cto: "CTO", sre: "SRE", api: "API" };
const prettyRole = (id) => id.split(/[-_ ]/).map((w) => SPECIAL[w.toLowerCase()] ?? w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
const KIND_COLOR = {
  backend: "#3b82f6",
  frontend: "#ec4899",
  devops: "#22c55e",
  mobile: "#0ea5e9",
  qa: "#a855f7",
  data: "#7c4dff",
  design: "#f472b6",
  docs: "#d97706",
  security: "#ef4444"
};
const PREFER = [
  [/front|web|ui|design|ux|client|react|vue|mobile|ios|android/i, "designer"],
  [/qa|test|quality|e2e|review/i, "qa"],
  [/research|explore|doc|data|ml|ai|analy|writer/i, "research"],
  [/.*/, "developer"]
];
const SEATS = ["developer", "designer", "qa", "research", ...EXTRA_IDS];
const EXTRA_COLORS = ["#14b8a6", "#f97316", "#84cc16", "#06b6d4", "#e11d48", "#8b5cf6", "#eab308", "#10b981", "#6366f1"];
const SEAT_MODEL = {
  ...Object.fromEntries(EXTRA_IDS.map((id) => [id, "SK_Chr_Developer_Male_01"])),
  manager: "SK_Chr_Boss_Male_01",
  research: "SK_Chr_Business_Male_02",
  developer: "SK_Chr_Developer_Male_01",
  designer: "SK_Chr_Developer_Female_01",
  qa: "SK_Chr_Developer_Male_02"
};
const MODELS = {
  f: ["SK_Chr_Developer_Female_01", "SK_Chr_Developer_Female_02", "SK_Chr_Business_Female_02", "SK_Chr_Business_Female_01"],
  m: ["SK_Chr_Developer_Male_01", "SK_Chr_Developer_Male_02", "SK_Chr_Business_Male_02", "SK_Chr_Business_Male_01"]
};
const roleSeat = /* @__PURE__ */ new Map();
const seatRole = /* @__PURE__ */ new Map();
function seatFor(roleId) {
  if (!roleId) return "manager";
  const id = roleId.replace(/^.*:/, "").toLowerCase();
  if (id === "manager" || id === "main") return "manager";
  const known = roleSeat.get(id);
  if (known) return known;
  return assign(id);
}
function assign(id) {
  const want = PREFER.find(([re]) => re.test(id))[1];
  const seat2 = !seatRole.has(want) ? want : SEATS.find((s) => !seatRole.has(s)) ?? want;
  roleSeat.set(id, seat2);
  if (!seatRole.has(seat2)) SEAT_KIND[seat2] = want;
  if (!seatRole.has(seat2)) {
    seatRole.set(seat2, id);
    dress(seat2, id);
  }
  return seat2;
}
function dress(seat2, roleId, label) {
  let [name, g] = person(roleId);
  const taken = new Set([...seatRole.keys()].filter((s) => s !== seat2).map((s) => PROFILES[s].name));
  if (taken.has(name)) [name, g] = [...POOL, ...RESERVE].find(([n, gender]) => gender === g && !taken.has(n)) ?? RESERVE.find(([n]) => !taken.has(n)) ?? [name, g];
  const role = label ?? prettyRole(roleId);
  const p = PROFILES[seat2];
  p.name = name;
  p.role = role;
  p.color = KIND_COLOR[roleId] ?? (EXTRA_IDS.includes(seat2) ? EXTRA_COLORS[EXTRA_IDS.indexOf(seat2)] : p.color);
  p.bio = `Sub-agent "${roleId}" (Claude Code or Codex). Its tool calls show up here live.`;
  const used = new Set(Object.entries(SEAT_MODEL).filter(([s]) => s !== seat2 && seatRole.has(s)).map(([, m]) => m));
  SEAT_MODEL[seat2] = MODELS[g].find((m) => !used.has(m)) ?? MODELS[g][seatRole.size % MODELS[g].length];
}
const isVacant = (seat2) => seat2 !== "manager" && !seatRole.has(seat2);
function applyTeam(team) {
  roleSeat.clear();
  seatRole.clear();
  const [mName, mG] = person("manager");
  Object.assign(PROFILES.manager, { name: mName, role: "Manager", bio: "The main session (Claude Code or Codex): reads your prompt, plans and hands work to the team." });
  SEAT_MODEL.manager = mG === "f" ? "SK_Chr_Boss_Female_01" : "SK_Chr_Boss_Male_01";
  for (const r of team) {
    const id = r.id.toLowerCase();
    if (id === "manager") continue;
    const seat2 = assign(id);
    if (seatRole.get(seat2) === id) dress(seat2, id, r.name);
  }
  return ["manager", ...SEATS];
}
const CELL = 0.25;
const AGENT_R = 0.3;
const COLS = Math.round((FLOOR.maxX - FLOOR.minX) / CELL);
const ROWS = Math.round((FLOOR.maxZ - FLOOR.minZ) / CELL);
const blocked = new Uint8Array(COLS * ROWS);
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const x = FLOOR.minX + (c + 0.5) * CELL;
    const z = FLOOR.minZ + (r + 0.5) * CELL;
    if (OBSTACLES.some((b) => x > b.minX - AGENT_R && x < b.maxX + AGENT_R && z > b.minZ - AGENT_R && z < b.maxZ + AGENT_R)) blocked[r * COLS + c] = 1;
  }
}
const cellOf = (x, z) => [Math.min(COLS - 1, Math.max(0, Math.floor((x - FLOOR.minX) / CELL))), Math.min(ROWS - 1, Math.max(0, Math.floor((z - FLOOR.minZ) / CELL)))];
const center = (c, r) => ({ x: FLOOR.minX + (c + 0.5) * CELL, z: FLOOR.minZ + (r + 0.5) * CELL });
const free = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !blocked[r * COLS + c];
function nearestFree(c, r) {
  if (free(c, r)) return [c, r];
  for (let rad = 1; rad < 12; rad++) {
    for (let dc = -rad; dc <= rad; dc++) for (let dr = -rad; dr <= rad; dr++) {
      if (Math.max(Math.abs(dc), Math.abs(dr)) === rad && free(c + dc, r + dr)) return [c + dc, r + dr];
    }
  }
  return [c, r];
}
function lineFree(a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * 0.5));
  for (let i = 0; i <= steps; i++) {
    const [c, r] = cellOf(a.x + (b.x - a.x) * i / steps, a.z + (b.z - a.z) * i / steps);
    if (!free(c, r)) return false;
  }
  return true;
}
function findPath(a, b) {
  const [sc, sr] = nearestFree(...cellOf(a.x, a.z));
  const [gc, gr] = nearestFree(...cellOf(b.x, b.z));
  const start = sr * COLS + sc, goal = gr * COLS + gc;
  const g = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const closed = new Uint8Array(COLS * ROWS);
  const open = [start];
  const f = new Float32Array(COLS * ROWS).fill(Infinity);
  g[start] = 0;
  const h = (i) => Math.hypot(i % COLS - gc, Math.floor(i / COLS) - gr);
  f[start] = h(start);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    closed[cur] = 1;
    const cc = cur % COLS, cr = Math.floor(cur / COLS);
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      if (!dc && !dr) continue;
      const nc = cc + dc, nr = cr + dr;
      if (!free(nc, nr) || dc && dr && (!free(cc + dc, cr) || !free(cc, cr + dr))) continue;
      const ni = nr * COLS + nc;
      if (closed[ni]) continue;
      const ng = g[cur] + (dc && dr ? 1.4142 : 1);
      if (ng < g[ni]) {
        g[ni] = ng;
        f[ni] = ng + h(ni);
        came[ni] = cur;
        if (!open.includes(ni)) open.push(ni);
      }
    }
  }
  const cells = [];
  if (came[goal] === -1 && goal !== start) return [b];
  for (let i = goal; i !== -1; i = came[i]) cells.push(center(i % COLS, Math.floor(i / COLS)));
  cells.reverse();
  const path = [];
  let anchor = a;
  for (let i = 1; i < cells.length; i++) {
    if (!lineFree(anchor, cells[i])) {
      anchor = cells[i - 1];
      path.push(anchor);
    }
  }
  path.push(b);
  return path;
}
const seat = (d) => ({ x: d.x, z: d.z + 0.82, rot: Math.PI });
const DESK_STAFF = [
  ["SK_Chr_Business_Male_04", "01"],
  ["SK_Chr_Developer_Female_02", "01"],
  ["SK_Chr_Business_Male_03", "03"],
  ["SK_Chr_Business_Female_03", "01"],
  ["SK_Chr_Business_Female_04", "02"],
  ["SK_Chr_Business_Male_01", "04"],
  ["SK_Chr_Developer_Male_02", "03"],
  ["SK_Chr_Business_Female_01", "04"],
  ["SK_Chr_Boss_Male_01", "02"]
];
const atDesks = STAFF_DESKS.filter((_, i) => i % 4 !== 3).map((d, i) => ({ kind: "still", model: DESK_STAFF[i % DESK_STAFF.length][0], palette: DESK_STAFF[i % DESK_STAFF.length][1], at: seat(d), mode: "type", wear: [["Identity"], ["Pens"], [], ["Identity", "Pens"]][i % 4] }));
const SOC_STAFF = [
  [0, "SK_Chr_Developer_Female_02", "02"],
  [1, "SK_Chr_Business_Male_03", "04"],
  [2, "SK_Chr_Developer_Male_02", "03"],
  [3, "SK_Chr_Business_Female_04", "03"]
];
const atSoc = SOC_STAFF.map(([desk, model, palette]) => ({ kind: "still", model, palette, at: seat(SOC_DESKS[desk]), mode: "type" }));
const P0 = POOL_TABLES[0];
const STAFF = [
  ...atDesks,
  // reception
  { kind: "still", model: "SK_Chr_Business_Female_02", at: { x: RECEPTION.x + 0.3, z: RECEPTION.z - 0.7, rot: 0 }, mode: "type", wear: ["Earpiece", "Nametag"] },
  { kind: "still", model: "SK_Chr_Business_Male_04", palette: "02", at: { x: LOBBY_SOFA.x + 0.3, z: LOBBY_SOFA.z - 0.5, rot: Math.PI / 2 }, mode: "sit" },
  // kitchen
  { kind: "still", model: "SK_Chr_Business_Female_03", palette: "03", at: { x: -17.8, z: 3.2, rot: 2.5 }, mode: "stand", gesture: "drink" },
  { kind: "still", model: "SK_Chr_Developer_Female_02", palette: "04", at: { x: KITCHEN_ISLAND.x - 0.5, z: KITCHEN_ISLAND.z + 1.45, rot: Math.PI }, mode: "sit", talking: true },
  { kind: "still", model: "SK_Chr_Boss_Male_01", palette: "03", at: { x: KITCHEN_ISLAND.x + 1.3, z: KITCHEN_ISLAND.z + 1.7, rot: -2.2 }, mode: "stand", talking: true },
  // lounge
  { kind: "still", model: "SK_Chr_Business_Male_03", palette: "02", at: { x: P0.x - 2.1, z: P0.z + 0.3, rot: Math.PI / 2 }, mode: "stand" },
  { kind: "still", model: "SK_Chr_Business_Female_01", palette: "03", at: { x: P0.x + 0.4, z: P0.z - 1.45, rot: 0 }, mode: "stand", talking: true },
  { kind: "still", model: "SK_Chr_Business_Female_04", at: { x: SOFA.x + 0.6, z: SOFA.z - 0.35, rot: Math.PI }, mode: "sit", talking: true },
  { kind: "still", model: "SK_Chr_Developer_Male_02", palette: "04", at: { x: BEANBAGS[0][0], z: BEANBAGS[0][1], rot: BEANBAGS[0][3] }, mode: "sit" },
  { kind: "still", model: "SK_Chr_Business_Male_01", palette: "02", at: { x: FOOSBALL.x - 1, z: FOOSBALL.z, rot: Math.PI / 2 }, mode: "stand" },
  { kind: "still", model: "SK_Chr_Business_Male_02", palette: "02", at: { x: FOOSBALL.x + 1, z: FOOSBALL.z, rot: -Math.PI / 2 }, mode: "stand", talking: true },
  // game room
  { kind: "still", model: "SK_Chr_Business_Male_02", palette: "04", at: { x: TABLE_TENNIS.x - 2.6, z: TABLE_TENNIS.z, rot: Math.PI / 2 }, mode: "stand" },
  { kind: "still", model: "SK_Chr_Business_Female_02", palette: "02", at: { x: TABLE_TENNIS.x + 2.6, z: TABLE_TENNIS.z, rot: -Math.PI / 2 }, mode: "stand", talking: true },
  { kind: "still", model: "SK_Chr_Business_Male_04", palette: "03", at: { x: 18.3, z: -8.6, rot: Math.PI / 2 }, mode: "stand", wear: ["Antlers"] },
  // studio: someone is recording a video
  { kind: "still", model: "SK_Chr_Business_Female_03", at: { x: 1.3, z: -9, rot: Math.PI }, mode: "stand" },
  { kind: "still", model: "SK_Chr_Boss_Male_01", at: { x: 0.6, z: -12.6, rot: 0.15 }, mode: "sit", talking: true },
  { kind: "still", model: "SK_Chr_Business_Female_04", palette: "03", at: { x: 1.9, z: -12.6, rot: -0.15 }, mode: "sit" },
  { kind: "still", model: "SK_Chr_Developer_Male_02", at: { x: -0.9, z: -7.55, rot: 0 }, mode: "type" },
  // restroom visitors: a while at the mirror, then back out to the lounge, coffee or their desk
  {
    kind: "walk",
    model: "SK_Chr_Business_Female_03",
    palette: "02",
    stops: [
      { at: { x: -1.35, z: 11.4, rot: -Math.PI / 2 }, wait: 8 },
      { at: { x: -6.5, z: 11, rot: Math.PI }, wait: 14, talking: true },
      { at: { x: -13, z: 10.8, rot: -Math.PI / 2 }, wait: 10 }
    ]
  },
  {
    kind: "walk",
    model: "SK_Chr_Business_Male_01",
    palette: "03",
    stops: [
      { at: { x: 1.35, z: 11.9, rot: -Math.PI / 2 }, wait: 8 },
      { at: { x: -17.8, z: 2.4, rot: -Math.PI / 2 }, wait: 12, gesture: "drink" },
      { at: { x: 6.4, z: 12.3, rot: 0 }, wait: 16 }
    ]
  },
  // server room and corridor
  { kind: "still", model: "SK_Chr_Security_Female_01", at: { x: 7.4, z: -11, rot: 0 }, mode: "stand" },
  // cyber security: the shift lead briefs the analysts in front of the video wall; one analyst checks the racks and the server room
  ...atSoc,
  { kind: "still", model: "SK_Chr_Boss_Male_01", palette: "04", at: { x: 22.2, z: -12.7, rot: 0.55 }, mode: "stand", talking: true },
  {
    kind: "walk",
    model: "SK_Chr_Business_Female_01",
    palette: "02",
    stops: [
      { at: { x: 28.3, z: -13.8, rot: Math.PI / 2 }, wait: 9 },
      { at: { x: 6.4, z: -7.6, rot: Math.PI }, wait: 8 },
      { at: { x: 27.6, z: -6.4, rot: Math.PI }, wait: 12, talking: true }
    ]
  },
  // security at the main entrance, one each side of the doors, facing the street
  { kind: "still", model: "SK_Chr_Security_Male_01", palette: "02", at: { x: -16.65, z: 16, rot: 0 }, mode: "stand", wear: ["Earpiece"] },
  { kind: "still", model: "SK_Chr_Security_Female_01", at: { x: -13.35, z: 16, rot: 0 }, mode: "stand", wear: ["Earpiece"] },
  // the cleaner makes her rounds with a mop: corridor, restrooms, kitchen, reception, workspace
  {
    kind: "walk",
    model: "SK_Chr_Cleaner_Female_01",
    wear: ["Mop"],
    stops: [
      { at: { x: 5.6, z: -3.7, rot: -0.5 }, wait: 6 },
      { at: { x: -6, z: -3.75, rot: Math.PI / 2 }, wait: 7 },
      { at: { x: -1, z: 9.2, rot: Math.PI }, wait: 7 },
      { at: { x: -12.4, z: 3.6, rot: -Math.PI / 2 }, wait: 7 },
      { at: { x: -13.7, z: 12.6, rot: Math.PI }, wait: 6 },
      { at: { x: 10.5, z: 12.6, rot: Math.PI }, wait: 6 }
    ]
  },
  {
    kind: "walk",
    model: "SK_Chr_Security_Male_01",
    stops: [
      { at: { x: -18.4, z: -3.75, rot: Math.PI / 2 }, wait: 3 },
      { at: { x: 28.4, z: -3.75, rot: -Math.PI / 2 }, wait: 3 },
      { at: { x: 18.4, z: 8, rot: Math.PI }, wait: 2 },
      { at: { x: 4.2, z: 13, rot: 0 }, wait: 2 }
    ]
  },
  {
    kind: "walk",
    model: "SK_Chr_Cleaner_Male_01",
    stops: [
      { at: { x: -18, z: 2, rot: -Math.PI / 2 }, wait: 7, gesture: "drink" },
      { at: { x: 16.5, z: 11.9, rot: Math.PI }, wait: 5 },
      { at: { x: -3, z: 4.6, rot: 0 }, wait: 4, talking: true }
    ]
  }
];
export {
  AGENT_IDS,
  BEANBAGS,
  COFFEE_SPOTS,
  CUBICLE_DESKS,
  DEFAULT_CUBICLES,
  DESKS,
  DESK_ROT,
  DESK_SIZE,
  FLOOR,
  FOOSBALL,
  KITCHEN_ISLAND,
  MEETING_TABLE,
  OBSTACLES,
  PLANTS,
  POOL_TABLES,
  PROFILES,
  ROOMS,
  SOC_DESKS,
  SOFA,
  STAFF,
  STAFF_DESKS,
  TABLE_TENNIS,
  WALLS,
  applyTeam,
  deskSeat,
  findPath,
  isVacant,
  seatFor
};

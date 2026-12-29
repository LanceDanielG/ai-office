// The rest of the staff: people who work in the office but are not agents. Shared by the 3D and 2D offices.
import type { Wearable } from '../scene/SyntyAvatar';
import type { Gesture, PoseMode } from '../scene/Avatar';
import type { Palette } from '../scene/assets';
import { STAFF_DESKS, RECEPTION, LOBBY_SOFA, KITCHEN_ISLAND, POOL_TABLES, FOOSBALL, SOFA, BEANBAGS, TABLE_TENNIS, SOC_DESKS, type Spot } from './layout';

export interface Still { kind: 'still'; model: string; palette?: Palette; at: Spot; mode: PoseMode; talking?: boolean; gesture?: Gesture; wear?: Wearable[] }
export interface Walker { kind: 'walk'; model: string; palette?: Palette; wear?: Wearable[]; stops: { at: Spot; wait: number; gesture?: Gesture; talking?: boolean }[] }
export type Npc = Still | Walker;

const seat = (d: { x: number; z: number }): Spot => ({ x: d.x, z: d.z + 0.82, rot: Math.PI });

const DESK_STAFF: [string, Palette][] = [
  ['SK_Chr_Business_Male_04', '01'], ['SK_Chr_Developer_Female_02', '01'], ['SK_Chr_Business_Male_03', '03'],
  ['SK_Chr_Business_Female_03', '01'], ['SK_Chr_Business_Female_04', '02'], ['SK_Chr_Business_Male_01', '04'],
  ['SK_Chr_Developer_Male_02', '03'], ['SK_Chr_Business_Female_01', '04'], ['SK_Chr_Boss_Male_01', '02'],
];
const atDesks: Npc[] = STAFF_DESKS
  .filter((_, i) => i % 4 !== 3) // the 4th, 8th… cubicles are empty (see Workspace)
  .map((d, i) => ({ kind: 'still', model: DESK_STAFF[i % DESK_STAFF.length][0], palette: DESK_STAFF[i % DESK_STAFF.length][1], at: seat(d), mode: 'type', wear: ([['Identity'], ['Pens'], [], ['Identity', 'Pens']] as Wearable[][])[i % 4] }));

/** Cyber Security analysts: front row and the back row's west console (the back middle one is free, the east one's owner walks about). */
const SOC_STAFF: [number, string, Palette][] = [
  [0, 'SK_Chr_Developer_Female_02', '02'], [1, 'SK_Chr_Business_Male_03', '04'], [2, 'SK_Chr_Developer_Male_02', '03'], [3, 'SK_Chr_Business_Female_04', '03'],
];
// No wearables here: each one is a draw call of its own (the headsets lie on the desks instead).
const atSoc: Npc[] = SOC_STAFF.map(([desk, model, palette]) => ({ kind: 'still', model, palette, at: seat(SOC_DESKS[desk]), mode: 'type' }));

const P0 = POOL_TABLES[0];
export const STAFF: Npc[] = [
  ...atDesks,
  // reception
  { kind: 'still', model: 'SK_Chr_Business_Female_02', at: { x: RECEPTION.x + 0.3, z: RECEPTION.z - 0.7, rot: 0 }, mode: 'type', wear: ['Earpiece', 'Nametag'] },
  { kind: 'still', model: 'SK_Chr_Business_Male_04', palette: '02', at: { x: LOBBY_SOFA.x + 0.3, z: LOBBY_SOFA.z - 0.5, rot: Math.PI / 2 }, mode: 'sit' },
  // kitchen
  { kind: 'still', model: 'SK_Chr_Business_Female_03', palette: '03', at: { x: -17.8, z: 3.2, rot: 2.5 }, mode: 'stand', gesture: 'drink' },
  { kind: 'still', model: 'SK_Chr_Developer_Female_02', palette: '04', at: { x: KITCHEN_ISLAND.x - 0.5, z: KITCHEN_ISLAND.z + 1.45, rot: Math.PI }, mode: 'sit', talking: true },
  { kind: 'still', model: 'SK_Chr_Boss_Male_01', palette: '03', at: { x: KITCHEN_ISLAND.x + 1.3, z: KITCHEN_ISLAND.z + 1.7, rot: -2.2 }, mode: 'stand', talking: true },
  // lounge
  { kind: 'still', model: 'SK_Chr_Business_Male_03', palette: '02', at: { x: P0.x - 2.1, z: P0.z + 0.3, rot: Math.PI / 2 }, mode: 'stand' },
  { kind: 'still', model: 'SK_Chr_Business_Female_01', palette: '03', at: { x: P0.x + 0.4, z: P0.z - 1.45, rot: 0 }, mode: 'stand', talking: true },
  { kind: 'still', model: 'SK_Chr_Business_Female_04', at: { x: SOFA.x + 0.6, z: SOFA.z - 0.35, rot: Math.PI }, mode: 'sit', talking: true },
  { kind: 'still', model: 'SK_Chr_Developer_Male_02', palette: '04', at: { x: BEANBAGS[0][0], z: BEANBAGS[0][1], rot: BEANBAGS[0][3] }, mode: 'sit' },
  { kind: 'still', model: 'SK_Chr_Business_Male_01', palette: '02', at: { x: FOOSBALL.x - 1.0, z: FOOSBALL.z, rot: Math.PI / 2 }, mode: 'stand' },
  { kind: 'still', model: 'SK_Chr_Business_Male_02', palette: '02', at: { x: FOOSBALL.x + 1.0, z: FOOSBALL.z, rot: -Math.PI / 2 }, mode: 'stand', talking: true },
  // game room
  { kind: 'still', model: 'SK_Chr_Business_Male_02', palette: '04', at: { x: TABLE_TENNIS.x - 2.6, z: TABLE_TENNIS.z, rot: Math.PI / 2 }, mode: 'stand' },
  { kind: 'still', model: 'SK_Chr_Business_Female_02', palette: '02', at: { x: TABLE_TENNIS.x + 2.6, z: TABLE_TENNIS.z, rot: -Math.PI / 2 }, mode: 'stand', talking: true },
  { kind: 'still', model: 'SK_Chr_Business_Male_04', palette: '03', at: { x: 18.3, z: -8.6, rot: Math.PI / 2 }, mode: 'stand', wear: ['Antlers'] },
  // studio: someone is recording a video
  { kind: 'still', model: 'SK_Chr_Business_Female_03', at: { x: 1.3, z: -9.0, rot: Math.PI }, mode: 'stand' },
  { kind: 'still', model: 'SK_Chr_Boss_Male_01', at: { x: 0.6, z: -12.6, rot: 0.15 }, mode: 'sit', talking: true },
  { kind: 'still', model: 'SK_Chr_Business_Female_04', palette: '03', at: { x: 1.9, z: -12.6, rot: -0.15 }, mode: 'sit' },
  { kind: 'still', model: 'SK_Chr_Developer_Male_02', at: { x: -0.9, z: -7.55, rot: 0 }, mode: 'type' },
  // restroom visitors: a while at the mirror, then back out to the lounge, coffee or their desk
  {
    kind: 'walk', model: 'SK_Chr_Business_Female_03', palette: '02', stops: [
      { at: { x: -1.35, z: 11.4, rot: -Math.PI / 2 }, wait: 8 },
      { at: { x: -6.5, z: 11.0, rot: Math.PI }, wait: 14, talking: true },
      { at: { x: -13.0, z: 10.8, rot: -Math.PI / 2 }, wait: 10 },
    ],
  },
  {
    kind: 'walk', model: 'SK_Chr_Business_Male_01', palette: '03', stops: [
      { at: { x: 1.35, z: 11.9, rot: -Math.PI / 2 }, wait: 8 },
      { at: { x: -17.8, z: 2.4, rot: -Math.PI / 2 }, wait: 12, gesture: 'drink' },
      { at: { x: 6.4, z: 12.3, rot: 0 }, wait: 16 },
    ],
  },
  // server room and corridor
  { kind: 'still', model: 'SK_Chr_Security_Female_01', at: { x: 7.4, z: -11.0, rot: 0 }, mode: 'stand' },
  // cyber security: the shift lead briefs the analysts in front of the video wall; one analyst checks the racks and the server room
  ...atSoc,
  { kind: 'still', model: 'SK_Chr_Boss_Male_01', palette: '04', at: { x: 22.2, z: -12.7, rot: 0.55 }, mode: 'stand', talking: true },
  {
    kind: 'walk', model: 'SK_Chr_Business_Female_01', palette: '02', stops: [
      { at: { x: 28.3, z: -13.8, rot: Math.PI / 2 }, wait: 9 },
      { at: { x: 6.4, z: -7.6, rot: Math.PI }, wait: 8 },
      { at: { x: 27.6, z: -6.4, rot: Math.PI }, wait: 12, talking: true },
    ],
  },
  // security at the main entrance, one each side of the doors, facing the street
  { kind: 'still', model: 'SK_Chr_Security_Male_01', palette: '02', at: { x: -16.65, z: 16.0, rot: 0 }, mode: 'stand', wear: ['Earpiece'] },
  { kind: 'still', model: 'SK_Chr_Security_Female_01', at: { x: -13.35, z: 16.0, rot: 0 }, mode: 'stand', wear: ['Earpiece'] },
  // the cleaner makes her rounds with a mop: corridor, restrooms, kitchen, reception, workspace
  {
    kind: 'walk', model: 'SK_Chr_Cleaner_Female_01', wear: ['Mop'], stops: [
      { at: { x: 5.6, z: -3.7, rot: -0.5 }, wait: 6 },
      { at: { x: -6.0, z: -3.75, rot: Math.PI / 2 }, wait: 7 },
      { at: { x: -1.0, z: 9.2, rot: Math.PI }, wait: 7 },
      { at: { x: -12.4, z: 3.6, rot: -Math.PI / 2 }, wait: 7 },
      { at: { x: -13.7, z: 12.6, rot: Math.PI }, wait: 6 },
      { at: { x: 10.5, z: 12.6, rot: Math.PI }, wait: 6 },
    ],
  },
  {
    kind: 'walk', model: 'SK_Chr_Security_Male_01', stops: [
      { at: { x: -18.4, z: -3.75, rot: Math.PI / 2 }, wait: 3 },
      { at: { x: 28.4, z: -3.75, rot: -Math.PI / 2 }, wait: 3 },
      { at: { x: 18.4, z: 8.0, rot: Math.PI }, wait: 2 },
      { at: { x: 4.2, z: 13.0, rot: 0 }, wait: 2 },
    ],
  },
  {
    kind: 'walk', model: 'SK_Chr_Cleaner_Male_01', stops: [
      { at: { x: -18.0, z: 2.0, rot: -Math.PI / 2 }, wait: 7, gesture: 'drink' },
      { at: { x: 16.5, z: 11.9, rot: Math.PI }, wait: 5 },
      { at: { x: -3.0, z: 4.6, rot: 0 }, wait: 4, talking: true },
    ],
  },
];

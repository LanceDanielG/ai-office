// What the 2D office shares with the 3D one: the floor plan and the rule for who sits where.
export {
  ROOMS, FLOOR, deskSeat, COFFEE_SPOTS, PLANTS, MEETING_TABLE, KITCHEN_ISLAND, POOL_TABLES, SOFA, BEANBAGS, TABLE_TENNIS, FOOSBALL, WALLS, DESKS, DESK_ROT, DESK_SIZE, CUBICLE_DESKS, DEFAULT_CUBICLES, STAFF_DESKS, SOC_DESKS, OBSTACLES,
} from './world/layout';
export { applyTeam, seatFor, isVacant } from './core/plugin/team';
export { PROFILES } from './core/agents';
export { AGENT_IDS } from './core/types';
export { findPath } from './world/nav';
export { STAFF } from './world/staff';

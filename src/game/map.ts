import type { AABB, Site, Vec2 } from "../types/game";

export const ARENA_BOUNDS = {
  minX: -31,
  maxX: 31,
  minZ: -28,
  maxZ: 28,
};

export const PLAYER_ATTACKER_SPAWN: Vec2 = { x: -24, z: 21 };
export const PLAYER_DEFENDER_SPAWN: Vec2 = { x: 23, z: -21 };
export const BOT_ATTACKER_SPAWN: Vec2 = { x: -25, z: 23 };
export const BOT_DEFENDER_SPAWN: Vec2 = { x: 23, z: -22 };

export const SITES: Site[] = [
  { id: "A", label: "A Site", position: { x: -18, z: -15 }, radius: 5.2 },
  { id: "B", label: "B Site", position: { x: 18, z: 14 }, radius: 5.2 },
];

export const COLLIDERS: AABB[] = [
  { id: "north-wall", minX: -32, maxX: 32, minZ: -29, maxZ: -27.4, height: 4.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "south-wall", minX: -32, maxX: 32, minZ: 27.4, maxZ: 29, height: 4.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "west-wall", minX: -32, maxX: -30.4, minZ: -29, maxZ: 29, height: 4.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "east-wall", minX: 30.4, maxX: 32, minZ: -29, maxZ: 29, height: 4.2, kind: "wall", blocksMovement: true, blocksVision: true },

  { id: "mid-left", minX: -8, maxX: -5.8, minZ: -18, maxZ: 7, height: 3.5, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "mid-right", minX: 5.8, maxX: 8, minZ: -7, maxZ: 18, height: 3.5, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "mid-gate-north", minX: -4.4, maxX: 4.4, minZ: -10.4, maxZ: -8.1, height: 3.1, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "mid-gate-south", minX: -4.4, maxX: 4.4, minZ: 8.1, maxZ: 10.4, height: 3.1, kind: "wall", blocksMovement: true, blocksVision: true },

  { id: "a-long-left", minX: -25, maxX: -22.8, minZ: -24, maxZ: -7, height: 3.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "a-long-right", minX: -15.3, maxX: -13.1, minZ: -24, maxZ: -17.4, height: 3.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "a-back", minX: -25, maxX: -11, minZ: -19.8, maxZ: -17.6, height: 2.8, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "a-cover-1", minX: -21, maxX: -17.6, minZ: -13.6, maxZ: -10.4, height: 1.6, kind: "cover", blocksMovement: true, blocksVision: true },
  { id: "a-cover-2", minX: -13.5, maxX: -10.7, minZ: -14.9, maxZ: -12.1, height: 1.25, kind: "cover", blocksMovement: true, blocksVision: true },

  { id: "b-arcade-left", minX: 12.4, maxX: 14.7, minZ: 5, maxZ: 23.5, height: 3.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "b-arcade-right", minX: 23, maxX: 25.2, minZ: 5, maxZ: 23.5, height: 3.2, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "b-back", minX: 11.3, maxX: 26, minZ: 19.7, maxZ: 21.9, height: 2.8, kind: "wall", blocksMovement: true, blocksVision: true },
  { id: "b-cover-1", minX: 16, maxX: 19.5, minZ: 11.3, maxZ: 14.8, height: 1.6, kind: "cover", blocksMovement: true, blocksVision: true },
  { id: "b-cover-2", minX: 21, maxX: 24, minZ: 14.7, maxZ: 17.4, height: 1.3, kind: "cover", blocksMovement: true, blocksVision: true },

  { id: "spawn-left-cover", minX: -27.4, maxX: -23.4, minZ: 13.1, maxZ: 16.1, height: 1.5, kind: "cover", blocksMovement: true, blocksVision: true },
  { id: "spawn-right-cover", minX: -19.2, maxX: -15.2, minZ: 19.5, maxZ: 22.4, height: 1.5, kind: "cover", blocksMovement: true, blocksVision: true },
  { id: "defender-cover", minX: 19.2, maxX: 24.5, minZ: -18.3, maxZ: -15.4, height: 1.45, kind: "cover", blocksMovement: true, blocksVision: true },

  { id: "platform", minX: -2.8, maxX: 3.2, minZ: -2.6, maxZ: 2.8, height: 1.05, kind: "platform", blocksMovement: false, blocksVision: false },
  { id: "platform-cover", minX: -1.2, maxX: 1.2, minZ: -1.1, maxZ: 1.1, height: 1.95, kind: "cover", blocksMovement: true, blocksVision: true },
];

export const BOT_PATROLS: Vec2[][] = [
  [
    { x: -18, z: -15 },
    { x: -12, z: -11 },
    { x: -19, z: -9 },
  ],
  [
    { x: 18, z: 14 },
    { x: 23, z: 12 },
    { x: 18, z: 20 },
  ],
  [
    { x: -1, z: -9 },
    { x: 0, z: 0 },
    { x: 3, z: 8 },
  ],
  [
    { x: -24, z: -21 },
    { x: -18, z: -21 },
    { x: -14, z: -16 },
  ],
  [
    { x: 25, z: 20 },
    { x: 18, z: 19 },
    { x: 14, z: 13 },
  ],
];

export const SIGN_MARKERS = [
  { label: "A SITE", x: -18, z: -20.3, rotation: 0 },
  { label: "B SITE", x: 18.7, z: 22.4, rotation: Math.PI },
  { label: "MID", x: 0, z: 11.1, rotation: Math.PI },
  { label: "SPAWN", x: -24, z: 26.8, rotation: Math.PI },
  { label: "DEFENSE", x: 23.5, z: -26.8, rotation: 0 },
];

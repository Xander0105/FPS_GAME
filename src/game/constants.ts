import type { AbilityState, WeaponConfig } from "../types/game";

export const PLAYER_HEIGHT = 1.72;
export const PLAYER_RADIUS = 0.38;
export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_MAX_ARMOR = 50;
export const ROUND_LENGTH = 105;
export const CORE_DETONATION_SECONDS = 38;
export const PLANT_SECONDS = 3.2;
export const DEFUSE_SECONDS = 4.5;
export const SCORE_TO_WIN = 5;

export const WEAPONS: WeaponConfig[] = [
  {
    id: "pistol",
    name: "PX-4 Sidearm",
    shortName: "PX-4",
    damage: 29,
    headshotMultiplier: 2.2,
    fireInterval: 0.27,
    magSize: 12,
    reserve: 36,
    reloadTime: 1.1,
    recoil: 0.045,
    bloom: 0.018,
    range: 64,
    tracerColor: "#86f7ff",
  },
  {
    id: "rifle",
    name: "AR-19 Pulse Rifle",
    shortName: "AR-19",
    damage: 24,
    headshotMultiplier: 2,
    fireInterval: 0.092,
    magSize: 25,
    reserve: 75,
    reloadTime: 1.75,
    recoil: 0.032,
    bloom: 0.024,
    range: 78,
    tracerColor: "#f2fff7",
  },
  {
    id: "sniper",
    name: "LR-7 Marksman",
    shortName: "LR-7",
    damage: 86,
    headshotMultiplier: 2.6,
    fireInterval: 0.95,
    magSize: 5,
    reserve: 15,
    reloadTime: 2.4,
    recoil: 0.082,
    bloom: 0.007,
    range: 120,
    tracerColor: "#fffb9f",
  },
];

export const DEFAULT_ABILITIES: AbilityState[] = [
  { id: "smoke", label: "Smoke Orb", key: "E", cooldown: 16, readyAt: 0 },
  { id: "flash", label: "Flash Pulse", key: "Q", cooldown: 13, readyAt: 0 },
  { id: "scan", label: "Scan Pulse", key: "X", cooldown: 18, readyAt: 0 },
  { id: "dash", label: "Dash Burst", key: "C", cooldown: 9, readyAt: 0 },
];

import type * as THREE from "three";

export type Vec2 = {
  x: number;
  z: number;
};

export type AABB = {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: "wall" | "cover" | "platform" | "prop";
  blocksMovement: boolean;
  blocksVision: boolean;
};

export type SiteId = "A" | "B";

export type Site = {
  id: SiteId;
  label: string;
  position: Vec2;
  radius: number;
};

export type WeaponId = "pistol" | "rifle" | "sniper";

export type WeaponConfig = {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  headshotMultiplier: number;
  fireInterval: number;
  magSize: number;
  reserve: number;
  reloadTime: number;
  recoil: number;
  bloom: number;
  range: number;
  tracerColor: string;
};

export type WeaponRuntime = {
  ammo: number;
  reserve: number;
  reloadingUntil: number;
};

export type AbilityId = "smoke" | "flash" | "scan" | "dash";

export type AbilityState = {
  id: AbilityId;
  label: string;
  key: string;
  cooldown: number;
  readyAt: number;
  activeUntil?: number;
};

export type PlayerSide = "attacker" | "defender";

export type RoundPhase = "menu" | "buy" | "playing" | "roundEnd" | "gameOver";

export type CoreState = {
  planted: boolean;
  hostile: boolean;
  site: SiteId | null;
  position: THREE.Vector3 | null;
  plantProgress: number;
  defuseProgress: number;
  detonateAt: number;
  defusingByBot: boolean;
};

export type BotState = "patrol" | "chase" | "attack" | "plant" | "defuse" | "dead";

export type EnemyBot = {
  id: string;
  callsign: string;
  mesh: THREE.Group;
  health: number;
  maxHealth: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  patrol: Vec2[];
  patrolIndex: number;
  state: BotState;
  lastShotAt: number;
  lastSeenAt: number;
  blindedUntil: number;
  revealedUntil: number;
  deadAt: number;
  fade: number;
  carrier: boolean;
};

export type KillFeedItem = {
  id: number;
  text: string;
  tone: "good" | "bad" | "neutral";
  createdAt: number;
};

export type Particle = {
  id: number;
  mesh: THREE.Object3D;
  velocity: THREE.Vector3;
  expiresAt: number;
  startAt: number;
  kind: "smoke" | "spark" | "pulse" | "tracer" | "muzzle";
};

export type SmokeCloud = {
  id: number;
  group: THREE.Group;
  position: THREE.Vector3;
  radius: number;
  expiresAt: number;
};

export type GraphicsQuality = "low" | "high";

import { create } from "zustand";
import { DEFAULT_ABILITIES, PLAYER_MAX_ARMOR, PLAYER_MAX_HEALTH, WEAPONS } from "./constants";
import type { AbilityState, CoreState, EnemyBot, GraphicsQuality, KillFeedItem, PlayerSide, RoundPhase, WeaponId } from "../types/game";

type WeaponHud = {
  id: WeaponId;
  name: string;
  ammo: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
};

type RadarEnemy = {
  id: string;
  x: number;
  z: number;
  visible: boolean;
  revealed: boolean;
  dead: boolean;
};

type GameStore = {
  started: boolean;
  settingsOpen: boolean;
  sensitivity: number;
  graphicsQuality: GraphicsQuality;
  health: number;
  armor: number;
  weapon: WeaponHud;
  abilities: AbilityState[];
  timer: number;
  roundNumber: number;
  playerSide: PlayerSide;
  phase: RoundPhase;
  attackerScore: number;
  defenderScore: number;
  roundMessage: string;
  interactionLabel: string;
  interactionProgress: number;
  crosshairBloom: number;
  hitMarkerUntil: number;
  headshotMarkerUntil: number;
  botsAlive: number;
  totalBots: number;
  playerPosition: { x: number; z: number; yaw: number };
  radarEnemies: RadarEnemy[];
  core: CoreState;
  killFeed: KillFeedItem[];
  startGame: () => void;
  setSettingsOpen: (open: boolean) => void;
  setSensitivity: (value: number) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setHud: (hud: Partial<Omit<GameStore, "setHud">>) => void;
  addKillFeed: (text: string, tone?: KillFeedItem["tone"]) => void;
  pruneKillFeed: (now: number) => void;
};

const defaultWeapon = WEAPONS[1];

export const useGameStore = create<GameStore>((set, get) => ({
  started: false,
  settingsOpen: false,
  sensitivity: 1,
  graphicsQuality: "high",
  health: PLAYER_MAX_HEALTH,
  armor: PLAYER_MAX_ARMOR,
  weapon: {
    id: defaultWeapon.id,
    name: defaultWeapon.name,
    ammo: defaultWeapon.magSize,
    magSize: defaultWeapon.magSize,
    reserve: defaultWeapon.reserve,
    reloading: false,
  },
  abilities: DEFAULT_ABILITIES,
  timer: 0,
  roundNumber: 1,
  playerSide: "attacker",
  phase: "menu",
  attackerScore: 0,
  defenderScore: 0,
  roundMessage: "",
  interactionLabel: "",
  interactionProgress: 0,
  crosshairBloom: 0,
  hitMarkerUntil: 0,
  headshotMarkerUntil: 0,
  botsAlive: 0,
  totalBots: 5,
  playerPosition: { x: 0, z: 0, yaw: 0 },
  radarEnemies: [],
  core: {
    planted: false,
    hostile: false,
    site: null,
    position: null,
    plantProgress: 0,
    defuseProgress: 0,
    detonateAt: 0,
    defusingByBot: false,
  },
  killFeed: [],
  startGame: () => set({ started: true, phase: "buy", roundMessage: "Round starting" }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setSensitivity: (value) => set({ sensitivity: value }),
  setGraphicsQuality: (quality) => set({ graphicsQuality: quality }),
  setHud: (hud) => set(hud),
  addKillFeed: (text, tone = "neutral") =>
    set((state) => ({
      killFeed: [
        { id: Date.now() + Math.floor(Math.random() * 1000), text, tone, createdAt: performance.now() / 1000 },
        ...state.killFeed,
      ].slice(0, 5),
    })),
  pruneKillFeed: (now) => set({ killFeed: get().killFeed.filter((item) => now - item.createdAt < 6) }),
}));

export function makeRadarEnemies(enemies: EnemyBot[], now: number, visibleIds: Set<string>): RadarEnemy[] {
  return enemies.map((enemy) => ({
    id: enemy.id,
    x: enemy.position.x,
    z: enemy.position.z,
    visible: visibleIds.has(enemy.id),
    revealed: enemy.revealedUntil > now,
    dead: enemy.state === "dead",
  }));
}

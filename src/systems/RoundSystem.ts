import * as THREE from "three";
import { CORE_DETONATION_SECONDS, DEFUSE_SECONDS, PLANT_SECONDS, ROUND_LENGTH, SCORE_TO_WIN } from "../game/constants";
import { SITES } from "../game/map";
import { distance2D, vec2FromVector3 } from "../game/math";
import type { CoreState, EnemyBot, PlayerSide, RoundPhase, SiteId } from "../types/game";

export type RoundSnapshot = {
  timer: number;
  roundNumber: number;
  playerSide: PlayerSide;
  phase: RoundPhase;
  attackerScore: number;
  defenderScore: number;
  roundMessage: string;
  core: CoreState;
  interactionLabel: string;
  interactionProgress: number;
  targetSite: SiteId;
};

type RoundUpdateInput = {
  now: number;
  dt: number;
  playerPosition: THREE.Vector3;
  interactHeld: boolean;
  aliveEnemies: EnemyBot[];
  botPlanting: boolean;
  botDefusing: boolean;
};

export class RoundSystem {
  roundNumber = 1;
  playerSide: PlayerSide = "attacker";
  phase: RoundPhase = "menu";
  attackerScore = 0;
  defenderScore = 0;
  roundStartedAt = 0;
  buyEndsAt = 0;
  postRoundEndsAt = 0;
  targetSite: SiteId = "A";
  roundMessage = "";
  interactionLabel = "";
  interactionProgress = 0;
  core: CoreState = this.emptyCore();
  private pendingRestart = false;

  startMatch(now: number) {
    this.roundNumber = 1;
    this.attackerScore = 0;
    this.defenderScore = 0;
    this.startRound(now);
  }

  startRound(now: number) {
    this.playerSide = this.roundNumber % 2 === 1 ? "attacker" : "defender";
    this.targetSite = this.roundNumber % 3 === 0 ? "B" : this.roundNumber % 2 === 0 ? "A" : "B";
    this.phase = "buy";
    this.buyEndsAt = now + 1.1;
    this.roundStartedAt = this.buyEndsAt;
    this.roundMessage = this.playerSide === "attacker" ? "Attack: breach the core site" : "Defense: stop the hostile core";
    this.interactionLabel = "";
    this.interactionProgress = 0;
    this.core = this.emptyCore();
    this.pendingRestart = true;
  }

  consumeRestartFlag() {
    const value = this.pendingRestart;
    this.pendingRestart = false;
    return value;
  }

  forceNextRound(now: number) {
    if (this.phase === "gameOver") {
      this.startMatch(now);
      return;
    }
    this.roundNumber += 1;
    this.startRound(now);
  }

  playerDied(now: number) {
    if (this.phase !== "playing" && this.phase !== "buy") return;
    this.endRound(now, false, "You were eliminated");
  }

  update(input: RoundUpdateInput) {
    this.interactionLabel = "";
    this.interactionProgress = 0;

    if (this.phase === "menu") return this.snapshot(input.now);

    if (this.phase === "buy" && input.now >= this.buyEndsAt) {
      this.phase = "playing";
      this.roundMessage = "";
    }

    if (this.phase === "roundEnd") {
      if (input.now >= this.postRoundEndsAt) {
        if (this.attackerScore >= SCORE_TO_WIN || this.defenderScore >= SCORE_TO_WIN) {
          this.phase = "gameOver";
          this.roundMessage = this.attackerScore > this.defenderScore ? "Match won" : "Match lost";
        } else {
          this.roundNumber += 1;
          this.startRound(input.now);
        }
      }
      return this.snapshot(input.now);
    }

    if (this.phase !== "playing" && this.phase !== "buy") return this.snapshot(input.now);

    if (input.aliveEnemies.length === 0) {
      this.endRound(input.now, true, "Enemy team eliminated");
      return this.snapshot(input.now);
    }

    if (this.playerSide === "attacker") this.updateAttackerRound(input);
    if (this.playerSide === "defender") this.updateDefenderRound(input);

    return this.snapshot(input.now);
  }

  private updateAttackerRound(input: RoundUpdateInput) {
    if (!this.core.planted) {
      const site = this.sitePlayerCanUse(input.playerPosition);
      if (site && input.interactHeld) {
        this.core.plantProgress += input.dt / PLANT_SECONDS;
        this.interactionLabel = `Planting core at ${site.label}`;
        this.interactionProgress = this.core.plantProgress;
        if (this.core.plantProgress >= 1) {
          this.core = {
            ...this.core,
            planted: true,
            hostile: false,
            site: site.id,
            position: new THREE.Vector3(site.position.x, 0.35, site.position.z),
            detonateAt: input.now + CORE_DETONATION_SECONDS,
            plantProgress: 1,
          };
        }
      } else {
        this.core.plantProgress = Math.max(0, this.core.plantProgress - input.dt * 0.7);
        if (site) this.interactionLabel = `Hold F to plant at ${site.label}`;
      }

      if (input.now - this.roundStartedAt >= ROUND_LENGTH) {
        this.endRound(input.now, false, "Time expired");
      }
      return;
    }

    this.core.defusingByBot = input.botDefusing;
    if (input.botDefusing) {
      this.core.defuseProgress += input.dt / DEFUSE_SECONDS;
      this.interactionLabel = "Enemy defusing";
      this.interactionProgress = this.core.defuseProgress;
      if (this.core.defuseProgress >= 1) this.endRound(input.now, false, "Core defused");
    } else {
      this.core.defuseProgress = Math.max(0, this.core.defuseProgress - input.dt * 0.45);
    }

    if (input.now >= this.core.detonateAt) {
      this.endRound(input.now, true, "Core detonated");
    }
  }

  private updateDefenderRound(input: RoundUpdateInput) {
    if (!this.core.planted) {
      if (input.botPlanting) {
        this.core.plantProgress += input.dt / PLANT_SECONDS;
        this.interactionLabel = "Hostile core arming";
        this.interactionProgress = this.core.plantProgress;
        if (this.core.plantProgress >= 1) {
          const site = SITES.find((item) => item.id === this.targetSite)!;
          this.core = {
            ...this.core,
            planted: true,
            hostile: true,
            site: site.id,
            position: new THREE.Vector3(site.position.x, 0.35, site.position.z),
            detonateAt: input.now + CORE_DETONATION_SECONDS,
            plantProgress: 1,
          };
        }
      } else {
        this.core.plantProgress = Math.max(0, this.core.plantProgress - input.dt * 0.45);
      }

      if (input.now - this.roundStartedAt >= ROUND_LENGTH) {
        this.endRound(input.now, true, "Defense held");
      }
      return;
    }

    const nearCore = this.core.position && input.playerPosition.distanceTo(this.core.position) < 2.8;
    if (nearCore && input.interactHeld) {
      this.core.defuseProgress += input.dt / DEFUSE_SECONDS;
      this.interactionLabel = "Defusing hostile core";
      this.interactionProgress = this.core.defuseProgress;
      if (this.core.defuseProgress >= 1) this.endRound(input.now, true, "Core defused");
    } else {
      this.core.defuseProgress = Math.max(0, this.core.defuseProgress - input.dt * 0.35);
      if (nearCore) this.interactionLabel = "Hold F to defuse";
    }

    if (input.now >= this.core.detonateAt) {
      this.endRound(input.now, false, "Hostile core detonated");
    }
  }

  private endRound(now: number, playerWon: boolean, message: string) {
    if (this.phase === "roundEnd" || this.phase === "gameOver") return;
    this.phase = "roundEnd";
    this.postRoundEndsAt = now + 4.2;
    this.roundMessage = playerWon ? `Round won - ${message}` : `Round lost - ${message}`;
    if (playerWon) {
      if (this.playerSide === "attacker") this.attackerScore += 1;
      else this.defenderScore += 1;
    } else if (this.playerSide === "attacker") {
      this.defenderScore += 1;
    } else {
      this.attackerScore += 1;
    }
  }

  private sitePlayerCanUse(position: THREE.Vector3) {
    const point = vec2FromVector3(position);
    return SITES.find((site) => distance2D(point, site.position) <= site.radius);
  }

  private emptyCore(): CoreState {
    return {
      planted: false,
      hostile: false,
      site: null,
      position: null,
      plantProgress: 0,
      defuseProgress: 0,
      detonateAt: 0,
      defusingByBot: false,
    };
  }

  private snapshot(now: number): RoundSnapshot {
    const roundTimer = Math.max(0, ROUND_LENGTH - (now - this.roundStartedAt));
    const coreTimer = this.core.planted ? Math.max(0, this.core.detonateAt - now) : roundTimer;
    return {
      timer: this.phase === "buy" ? Math.max(0, this.buyEndsAt - now) : coreTimer,
      roundNumber: this.roundNumber,
      playerSide: this.playerSide,
      phase: this.phase,
      attackerScore: this.attackerScore,
      defenderScore: this.defenderScore,
      roundMessage: this.roundMessage,
      core: this.core,
      interactionLabel: this.interactionLabel,
      interactionProgress: this.interactionProgress,
      targetSite: this.targetSite,
    };
  }
}

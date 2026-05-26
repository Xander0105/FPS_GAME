import * as THREE from "three";
import { PLAYER_HEIGHT } from "../game/constants";
import { BOT_ATTACKER_SPAWN, BOT_DEFENDER_SPAWN, BOT_PATROLS, SITES } from "../game/map";
import { distance2D, randomBetween, vec2FromVector3 } from "../game/math";
import type { CoreState, EnemyBot, PlayerSide, SiteId, SmokeCloud, Vec2 } from "../types/game";
import { CollisionSystem } from "./CollisionSystem";

type EnemyUpdateContext = {
  now: number;
  dt: number;
  playerPosition: THREE.Vector3;
  playerAlive: boolean;
  playerSide: PlayerSide;
  targetSite: SiteId;
  core: CoreState;
  collision: CollisionSystem;
  smokes: SmokeCloud[];
  damagePlayer: (amount: number) => void;
  spawnTracer: (start: THREE.Vector3, end: THREE.Vector3, color: string) => void;
  spawnImpact: (point: THREE.Vector3, color?: string) => void;
};

type EnemyUpdateResult = {
  visibleIds: Set<string>;
  botPlanting: boolean;
  botDefusing: boolean;
};

const BOT_COLORS = ["#ff6b7a", "#ff9f6e", "#d177ff", "#66e0ff", "#ffe46b"];

export function createEnemyBot(index: number, playerSide: PlayerSide) {
  const spawnBase = playerSide === "attacker" ? BOT_DEFENDER_SPAWN : BOT_ATTACKER_SPAWN;
  const spawn = new THREE.Vector3(spawnBase.x + randomBetween(-2, 2), 0, spawnBase.z + randomBetween(-2, 2));
  const group = new THREE.Group();
  group.position.copy(spawn);
  group.name = `bot-${index + 1}`;

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(BOT_COLORS[index % BOT_COLORS.length]),
    roughness: 0.48,
    metalness: 0.25,
    emissive: new THREE.Color(BOT_COLORS[index % BOT_COLORS.length]).multiplyScalar(0.12),
  });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: "#12151d", roughness: 0.6, metalness: 0.35 });
  const visorMaterial = new THREE.MeshStandardMaterial({
    color: "#dfffff",
    emissive: "#44f0ff",
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.82, 6, 12), bodyMaterial);
  body.position.y = 0.87;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12), darkMaterial);
  head.position.y = 1.58;
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.04), visorMaterial);
  visor.position.set(0, 1.6, -0.31);
  group.add(visor);

  const weapon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.72), darkMaterial);
  weapon.position.set(0.34, 1.05, -0.42);
  weapon.castShadow = true;
  group.add(weapon);

  const patrol = BOT_PATROLS[index % BOT_PATROLS.length].map((point) => ({ ...point }));
  return {
    id: `bot-${index + 1}`,
    callsign: `Unit ${index + 1}`,
    mesh: group,
    health: 100,
    maxHealth: 100,
    position: spawn,
    velocity: new THREE.Vector3(),
    patrol,
    patrolIndex: 0,
    state: "patrol",
    lastShotAt: -999,
    lastSeenAt: -999,
    blindedUntil: 0,
    revealedUntil: 0,
    deadAt: 0,
    fade: 1,
    carrier: index === 0,
  } satisfies EnemyBot;
}

export class EnemyAI {
  update(enemies: EnemyBot[], context: EnemyUpdateContext): EnemyUpdateResult {
    const visibleIds = new Set<string>();
    let botPlanting = false;
    let botDefusing = false;

    for (const enemy of enemies) {
      if (enemy.state === "dead") {
        this.updateDead(enemy, context.dt);
        continue;
      }

      const enemyEye = enemy.position.clone().add(new THREE.Vector3(0, 1.35, 0));
      const playerEye = context.playerPosition.clone().add(new THREE.Vector3(0, PLAYER_HEIGHT - 0.1, 0));
      const distanceToPlayer = enemyEye.distanceTo(playerEye);
      const seesPlayer =
        context.playerAlive &&
        context.now >= enemy.blindedUntil &&
        distanceToPlayer < 30 &&
        context.collision.hasLineOfSight(enemyEye, playerEye, context.smokes);

      if (seesPlayer) {
        enemy.lastSeenAt = context.now;
        visibleIds.add(enemy.id);
      }

      const tacticalTarget = this.getObjectiveTarget(enemy, context);
      let target = tacticalTarget ?? this.getPatrolTarget(enemy);

      if (seesPlayer) {
        enemy.state = distanceToPlayer < 17 ? "attack" : "chase";
        target = vec2FromVector3(context.playerPosition);
        if (distanceToPlayer < 22) this.tryShoot(enemy, context);
      } else if (context.now - enemy.lastSeenAt < 2.6 && context.playerAlive) {
        enemy.state = "chase";
        target = vec2FromVector3(context.playerPosition);
      } else if (tacticalTarget) {
        enemy.state = this.objectiveState(enemy, context);
      } else {
        enemy.state = "patrol";
      }

      const targetDistance = distance2D(vec2FromVector3(enemy.position), target);
      if (enemy.state === "attack" && seesPlayer && targetDistance < 9) {
        enemy.velocity.multiplyScalar(0.72);
      } else if ((enemy.state === "plant" || enemy.state === "defuse") && targetDistance < 2.2) {
        enemy.velocity.multiplyScalar(0.55);
        if (enemy.state === "plant" && enemy.carrier) botPlanting = true;
        if (enemy.state === "defuse") botDefusing = true;
      } else {
        this.moveToward(enemy, target, context);
      }

      if (enemy.state === "patrol" && targetDistance < 1.2) {
        enemy.patrolIndex = (enemy.patrolIndex + 1) % enemy.patrol.length;
      }

      this.applyVisualState(enemy, context.now);
    }

    return { visibleIds, botPlanting, botDefusing };
  }

  private getObjectiveTarget(enemy: EnemyBot, context: EnemyUpdateContext): Vec2 | null {
    if (context.playerSide === "defender" && !context.core.planted && enemy.carrier) {
      return SITES.find((site) => site.id === context.targetSite)!.position;
    }
    if (context.playerSide === "attacker" && context.core.planted && !context.core.hostile && context.core.position) {
      return { x: context.core.position.x, z: context.core.position.z };
    }
    return null;
  }

  private objectiveState(enemy: EnemyBot, context: EnemyUpdateContext) {
    if (context.playerSide === "defender" && !context.core.planted && enemy.carrier) return "plant";
    if (context.playerSide === "attacker" && context.core.planted && !context.core.hostile) return "defuse";
    return enemy.state;
  }

  private getPatrolTarget(enemy: EnemyBot) {
    return enemy.patrol[enemy.patrolIndex];
  }

  private moveToward(enemy: EnemyBot, target: Vec2, context: EnemyUpdateContext) {
    const desired = new THREE.Vector3(target.x - enemy.position.x, 0, target.z - enemy.position.z);
    if (desired.lengthSq() < 0.01) return;
    desired.normalize();
    const speed = enemy.state === "chase" ? 4.1 : enemy.state === "plant" || enemy.state === "defuse" ? 3.3 : 2.1;
    const delta = desired.multiplyScalar(speed * context.dt);
    const next = context.collision.moveWithCollision(enemy.position, delta, 0.42);
    enemy.velocity.copy(next).sub(enemy.position).divideScalar(Math.max(0.0001, context.dt));
    enemy.position.copy(next);
    enemy.mesh.position.copy(enemy.position);
    const lookAt = new THREE.Vector3(target.x, enemy.position.y + 0.8, target.z);
    enemy.mesh.lookAt(lookAt);
  }

  private tryShoot(enemy: EnemyBot, context: EnemyUpdateContext) {
    const interval = enemy.state === "attack" ? 0.82 : 1.2;
    if (context.now - enemy.lastShotAt < interval) return;
    enemy.lastShotAt = context.now;
    const start = enemy.position.clone().add(new THREE.Vector3(0.25, 1.15, 0));
    const end = context.playerPosition.clone().add(new THREE.Vector3(0, PLAYER_HEIGHT - 0.25, 0));
    const distance = start.distanceTo(end);
    const accuracy = enemy.blindedUntil > context.now ? 0.08 : Math.max(0.18, 0.78 - distance * 0.018);
    const hit = Math.random() < accuracy;
    const missOffset = new THREE.Vector3(randomBetween(-2.2, 2.2), randomBetween(-0.8, 1.4), randomBetween(-2.2, 2.2));
    context.spawnTracer(start, hit ? end : end.clone().add(missOffset), "#ff7b8b");
    if (hit) {
      context.damagePlayer(randomBetween(7, 15));
      context.spawnImpact(end, "#ff7b8b");
    }
  }

  private updateDead(enemy: EnemyBot, dt: number) {
    enemy.fade = Math.max(0, enemy.fade - dt * 0.5);
    enemy.mesh.position.y = -0.18 * (1 - enemy.fade);
    enemy.mesh.rotation.z = Math.min(Math.PI / 2, enemy.mesh.rotation.z + dt * 2.4);
    enemy.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const material = child.material as THREE.MeshStandardMaterial;
        material.transparent = true;
        material.opacity = enemy.fade;
      }
    });
  }

  private applyVisualState(enemy: EnemyBot, now: number) {
    enemy.mesh.position.copy(enemy.position);
    enemy.mesh.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const material = child.material as THREE.MeshStandardMaterial;
      if ("emissiveIntensity" in material) {
        material.emissiveIntensity = enemy.revealedUntil > now ? 0.85 : enemy.blindedUntil > now ? 0.35 : 0.12;
      }
    });
  }
}

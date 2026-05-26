import * as THREE from "three";
import { DEFAULT_ABILITIES } from "../game/constants";
import type { AbilityId, AbilityState, EnemyBot, SmokeCloud } from "../types/game";
import { createCircleTexture } from "../assets/proceduralMaterials";
import { CollisionSystem } from "./CollisionSystem";

type AbilityContext = {
  now: number;
  scene: THREE.Scene;
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  enemies: EnemyBot[];
  collision: CollisionSystem;
  onDash: () => void;
  onPulse: (position: THREE.Vector3, color: string, radius: number) => void;
};

export class AbilitySystem {
  abilities: AbilityState[] = DEFAULT_ABILITIES.map((ability) => ({ ...ability }));
  smokes: SmokeCloud[] = [];
  private smokeTexture: THREE.Texture | null = null;
  private nextId = 1;

  reset() {
    for (const smoke of this.smokes) smoke.group.removeFromParent();
    this.smokes = [];
    this.abilities = DEFAULT_ABILITIES.map((ability) => ({ ...ability }));
  }

  tryUse(id: AbilityId, context: AbilityContext) {
    const ability = this.abilities.find((item) => item.id === id);
    if (!ability || ability.readyAt > context.now) return false;
    ability.readyAt = context.now + ability.cooldown;

    if (id === "smoke") this.spawnSmoke(context);
    if (id === "flash") this.flash(context);
    if (id === "scan") this.scan(context);
    if (id === "dash") context.onDash();

    return true;
  }

  update(now: number) {
    this.smokes = this.smokes.filter((smoke) => {
      const remaining = smoke.expiresAt - now;
      const fade = Math.min(1, Math.max(0, remaining / 1.2));
      smoke.group.children.forEach((child) => {
        const material = (child as THREE.Sprite).material as THREE.SpriteMaterial;
        material.opacity = 0.18 * fade;
      });
      if (remaining > 0) return true;
      smoke.group.removeFromParent();
      return false;
    });
  }

  hud(now: number) {
    return this.abilities.map((ability) => ({ ...ability, activeUntil: ability.activeUntil && ability.activeUntil > now ? ability.activeUntil : undefined }));
  }

  private spawnSmoke(context: AbilityContext) {
    if (!this.smokeTexture) this.smokeTexture = createCircleTexture("#d5f6ff");
    const ray = context.collision.raycastColliders(context.origin, context.direction, 20);
    const position = ray?.point.clone() ?? context.origin.clone().addScaledVector(context.direction, 18);
    position.y = 1.4;
    const group = new THREE.Group();
    group.position.copy(position);

    for (let i = 0; i < 34; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: this.smokeTexture,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        color: new THREE.Color().setHSL(0.54, 0.28, 0.62 + Math.random() * 0.18),
      });
      const sprite = new THREE.Sprite(material);
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 3.2;
      sprite.position.set(Math.cos(angle) * radius, (Math.random() - 0.2) * 2.5, Math.sin(angle) * radius);
      const scale = 2.4 + Math.random() * 2.2;
      sprite.scale.set(scale, scale, scale);
      group.add(sprite);
    }

    context.scene.add(group);
    this.smokes.push({
      id: this.nextId++,
      group,
      position,
      radius: 4.1,
      expiresAt: context.now + 9,
    });
    context.onPulse(position, "#9adfff", 5);
  }

  private flash(context: AbilityContext) {
    const pulsePoint = context.origin.clone().addScaledVector(context.direction, 8);
    context.onPulse(pulsePoint, "#fff7b1", 12);
    for (const enemy of context.enemies) {
      if (enemy.state === "dead") continue;
      const eye = enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      const distance = eye.distanceTo(context.origin);
      if (distance > 17) continue;
      if (!context.collision.hasLineOfSight(context.origin, eye, this.smokes)) continue;
      enemy.blindedUntil = context.now + 3.1;
      enemy.revealedUntil = Math.max(enemy.revealedUntil, context.now + 1.4);
    }
  }

  private scan(context: AbilityContext) {
    context.onPulse(context.origin.clone(), "#53ff9f", 24);
    const ability = this.abilities.find((item) => item.id === "scan");
    if (ability) ability.activeUntil = context.now + 5;
    for (const enemy of context.enemies) {
      if (enemy.state !== "dead") enemy.revealedUntil = context.now + 5;
    }
  }
}

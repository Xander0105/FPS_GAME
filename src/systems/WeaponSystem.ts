import * as THREE from "three";
import { WEAPONS } from "../game/constants";
import type { EnemyBot, WeaponConfig, WeaponId, WeaponRuntime } from "../types/game";
import { CollisionSystem } from "./CollisionSystem";

type ShotCallbacks = {
  onTracer: (start: THREE.Vector3, end: THREE.Vector3, color: string) => void;
  onMuzzle: () => void;
  onImpact: (point: THREE.Vector3, headshot: boolean) => void;
  onKill: (enemy: EnemyBot, headshot: boolean) => void;
  onHit: (enemy: EnemyBot, headshot: boolean, damage: number) => void;
  onDryFire: () => void;
};

export class WeaponSystem {
  private weaponIndex = 1;
  private runtime = new Map<WeaponId, WeaponRuntime>();
  private lastFiredAt = -999;
  private bloom = 0;

  constructor() {
    for (const weapon of WEAPONS) {
      this.runtime.set(weapon.id, {
        ammo: weapon.magSize,
        reserve: weapon.reserve,
        reloadingUntil: 0,
      });
    }
  }

  reset() {
    this.weaponIndex = 1;
    this.lastFiredAt = -999;
    this.bloom = 0;
    for (const weapon of WEAPONS) {
      this.runtime.set(weapon.id, {
        ammo: weapon.magSize,
        reserve: weapon.reserve,
        reloadingUntil: 0,
      });
    }
  }

  update(dt: number, now: number) {
    this.bloom = Math.max(0, this.bloom - dt * 0.7);
    const runtime = this.currentRuntime();
    if (runtime.reloadingUntil > 0 && now >= runtime.reloadingUntil) {
      const weapon = this.currentWeapon();
      const needed = weapon.magSize - runtime.ammo;
      const loaded = Math.min(needed, runtime.reserve);
      runtime.ammo += loaded;
      runtime.reserve -= loaded;
      runtime.reloadingUntil = 0;
    }
  }

  switchTo(index: number, now: number) {
    if (index < 0 || index >= WEAPONS.length) return;
    this.weaponIndex = index;
    this.currentRuntime().reloadingUntil = 0;
    this.lastFiredAt = Math.min(this.lastFiredAt, now - this.currentWeapon().fireInterval);
  }

  reload(now: number) {
    const weapon = this.currentWeapon();
    const runtime = this.currentRuntime();
    if (runtime.reloadingUntil > now || runtime.ammo >= weapon.magSize || runtime.reserve <= 0) return false;
    runtime.reloadingUntil = now + weapon.reloadTime;
    return true;
  }

  tryFire(now: number, origin: THREE.Vector3, direction: THREE.Vector3, enemies: EnemyBot[], collision: CollisionSystem, callbacks: ShotCallbacks) {
    const weapon = this.currentWeapon();
    const runtime = this.currentRuntime();
    if (runtime.reloadingUntil > now) return;
    if (now - this.lastFiredAt < weapon.fireInterval) return;

    if (runtime.ammo <= 0) {
      callbacks.onDryFire();
      this.reload(now);
      return;
    }

    runtime.ammo -= 1;
    this.lastFiredAt = now;
    this.bloom = Math.min(0.12, this.bloom + weapon.recoil);
    callbacks.onMuzzle();

    const shotDirection = this.applySpread(direction, weapon);
    const wallHit = collision.raycastColliders(origin, shotDirection, weapon.range);
    const wallDistance = wallHit?.distance ?? weapon.range;
    const hit = this.findEnemyHit(origin, shotDirection, enemies, wallDistance);
    const endPoint = hit?.point ?? wallHit?.point ?? origin.clone().addScaledVector(shotDirection, weapon.range);
    callbacks.onTracer(origin, endPoint, weapon.tracerColor);

    if (!hit) return;

    const damage = hit.headshot ? weapon.damage * weapon.headshotMultiplier : weapon.damage;
    hit.enemy.health -= damage;
    callbacks.onImpact(hit.point, hit.headshot);
    callbacks.onHit(hit.enemy, hit.headshot, damage);

    if (hit.enemy.health <= 0 && hit.enemy.state !== "dead") {
      hit.enemy.health = 0;
      hit.enemy.state = "dead";
      hit.enemy.deadAt = now;
      callbacks.onKill(hit.enemy, hit.headshot);
    }
  }

  getBloom() {
    return this.bloom;
  }

  getHud(now: number) {
    const weapon = this.currentWeapon();
    const runtime = this.currentRuntime();
    return {
      id: weapon.id,
      name: weapon.name,
      ammo: runtime.ammo,
      magSize: weapon.magSize,
      reserve: runtime.reserve,
      reloading: runtime.reloadingUntil > now,
    };
  }

  currentWeapon() {
    return WEAPONS[this.weaponIndex];
  }

  private currentRuntime() {
    return this.runtime.get(this.currentWeapon().id)!;
  }

  private applySpread(direction: THREE.Vector3, weapon: WeaponConfig) {
    const result = direction.clone();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(result, up).normalize();
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    const localUp = new THREE.Vector3().crossVectors(right, result).normalize();
    const spread = weapon.bloom + this.bloom;
    result.addScaledVector(right, (Math.random() - 0.5) * spread);
    result.addScaledVector(localUp, (Math.random() - 0.5) * spread);
    return result.normalize();
  }

  private findEnemyHit(origin: THREE.Vector3, direction: THREE.Vector3, enemies: EnemyBot[], maxDistance: number) {
    let best: { enemy: EnemyBot; point: THREE.Vector3; distance: number; headshot: boolean } | null = null;

    for (const enemy of enemies) {
      if (enemy.state === "dead") continue;
      const head = enemy.position.clone().add(new THREE.Vector3(0, 1.5, 0));
      const body = enemy.position.clone().add(new THREE.Vector3(0, 0.78, 0));
      const headHit = this.raySphere(origin, direction, head, 0.34, maxDistance);
      const bodyHit = this.raySphere(origin, direction, body, 0.58, maxDistance);
      const chosen =
        headHit !== null && (bodyHit === null || headHit < bodyHit)
          ? { distance: headHit, headshot: true }
          : bodyHit !== null
            ? { distance: bodyHit, headshot: false }
            : null;
      if (!chosen) continue;
      if (!best || chosen.distance < best.distance) {
        best = {
          enemy,
          distance: chosen.distance,
          point: origin.clone().addScaledVector(direction, chosen.distance),
          headshot: chosen.headshot,
        };
      }
    }

    return best;
  }

  private raySphere(origin: THREE.Vector3, direction: THREE.Vector3, center: THREE.Vector3, radius: number, maxDistance: number) {
    const toCenter = center.clone().sub(origin);
    const projection = toCenter.dot(direction);
    if (projection < 0 || projection > maxDistance) return null;
    const closest = origin.clone().addScaledVector(direction, projection);
    const distanceSq = closest.distanceToSquared(center);
    if (distanceSq > radius * radius) return null;
    const offset = Math.sqrt(radius * radius - distanceSq);
    return Math.max(0, projection - offset);
  }
}

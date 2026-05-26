import * as THREE from "three";
import type { AABB, SmokeCloud, Vec2 } from "../types/game";
import { ARENA_BOUNDS, COLLIDERS } from "../game/map";
import { closestPointOnSegment, pointInAABB, segmentIntersectsAABB, vec2FromVector3 } from "../game/math";

type RayHit = {
  point: THREE.Vector3;
  distance: number;
  collider?: AABB;
};

export class CollisionSystem {
  colliders: AABB[];

  constructor(colliders = COLLIDERS) {
    this.colliders = colliders;
  }

  getGroundHeight(position: THREE.Vector3) {
    const point = vec2FromVector3(position);
    let height = 0;
    for (const collider of this.colliders) {
      if (collider.kind === "platform" && pointInAABB(point, collider)) {
        height = Math.max(height, collider.height);
      }
    }
    return height;
  }

  moveWithCollision(position: THREE.Vector3, delta: THREE.Vector3, radius: number) {
    const next = position.clone();
    next.x = this.resolveAxis(position, delta.x, radius, "x");
    next.z = this.resolveAxis(next, delta.z, radius, "z");
    next.x = Math.max(ARENA_BOUNDS.minX + radius, Math.min(ARENA_BOUNDS.maxX - radius, next.x));
    next.z = Math.max(ARENA_BOUNDS.minZ + radius, Math.min(ARENA_BOUNDS.maxZ - radius, next.z));
    return next;
  }

  hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3, smokes: SmokeCloud[] = []) {
    const start = vec2FromVector3(from);
    const end = vec2FromVector3(to);

    for (const smoke of smokes) {
      const closest = closestPointOnSegment({ x: smoke.position.x, z: smoke.position.z }, start, end);
      if (Math.hypot(closest.x - smoke.position.x, closest.z - smoke.position.z) < smoke.radius * 0.9) {
        return false;
      }
    }

    for (const collider of this.colliders) {
      if (!collider.blocksVision) continue;
      if (!segmentIntersectsAABB(start, end, collider)) continue;
      const midpointY = (from.y + to.y) * 0.5;
      if (midpointY <= collider.height + 0.3) return false;
    }

    return true;
  }

  raycastColliders(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number): RayHit | null {
    let closest: RayHit | null = null;

    for (const collider of this.colliders) {
      if (!collider.blocksVision) continue;
      const hitDistance = this.rayAABB2D(origin, direction, collider, maxDistance);
      if (hitDistance === null) continue;
      const y = origin.y + direction.y * hitDistance;
      if (y < -0.2 || y > collider.height + 0.2) continue;
      if (!closest || hitDistance < closest.distance) {
        closest = {
          distance: hitDistance,
          point: origin.clone().addScaledVector(direction, hitDistance),
          collider,
        };
      }
    }

    if (closest) return closest;

    const floorDistance = direction.y < -0.001 ? -origin.y / direction.y : maxDistance;
    const distance = Math.min(maxDistance, Math.max(0, floorDistance));
    return {
      point: origin.clone().addScaledVector(direction, distance),
      distance,
    };
  }

  private resolveAxis(position: THREE.Vector3, movement: number, radius: number, axis: "x" | "z") {
    if (movement === 0) return position[axis];

    const candidate = position.clone();
    candidate[axis] += movement;
    const point = vec2FromVector3(candidate);

    for (const collider of this.colliders) {
      if (!collider.blocksMovement) continue;
      if (!this.circleOverlapsAABB(point, radius, collider)) continue;

      if (axis === "x") {
        return movement > 0 ? collider.minX - radius : collider.maxX + radius;
      }
      return movement > 0 ? collider.minZ - radius : collider.maxZ + radius;
    }

    return candidate[axis];
  }

  private circleOverlapsAABB(point: Vec2, radius: number, box: AABB) {
    const closestX = Math.max(box.minX, Math.min(point.x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(point.z, box.maxZ));
    const dx = point.x - closestX;
    const dz = point.z - closestZ;
    return dx * dx + dz * dz < radius * radius;
  }

  private rayAABB2D(origin: THREE.Vector3, direction: THREE.Vector3, box: AABB, maxDistance: number) {
    let tMin = 0;
    let tMax = maxDistance;

    if (Math.abs(direction.x) < 0.00001) {
      if (origin.x < box.minX || origin.x > box.maxX) return null;
    } else {
      const tx1 = (box.minX - origin.x) / direction.x;
      const tx2 = (box.maxX - origin.x) / direction.x;
      tMin = Math.max(tMin, Math.min(tx1, tx2));
      tMax = Math.min(tMax, Math.max(tx1, tx2));
    }

    if (Math.abs(direction.z) < 0.00001) {
      if (origin.z < box.minZ || origin.z > box.maxZ) return null;
    } else {
      const tz1 = (box.minZ - origin.z) / direction.z;
      const tz2 = (box.maxZ - origin.z) / direction.z;
      tMin = Math.max(tMin, Math.min(tz1, tz2));
      tMax = Math.min(tMax, Math.max(tz1, tz2));
    }

    if (tMax >= Math.max(0, tMin) && tMin <= maxDistance) {
      return Math.max(0, tMin);
    }

    return null;
  }
}

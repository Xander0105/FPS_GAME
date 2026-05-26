import * as THREE from "three";
import type { AABB, Vec2 } from "../types/game";

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function distance2D(a: Vec2, b: Vec2) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function vec2FromVector3(vector: THREE.Vector3): Vec2 {
  return { x: vector.x, z: vector.z };
}

export function segmentIntersectsAABB(start: Vec2, end: Vec2, box: AABB) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 0.0001) {
    if (start.x < box.minX || start.x > box.maxX) return false;
  } else {
    const tx1 = (box.minX - start.x) / dx;
    const tx2 = (box.maxX - start.x) / dx;
    tMin = Math.max(tMin, Math.min(tx1, tx2));
    tMax = Math.min(tMax, Math.max(tx1, tx2));
  }

  if (Math.abs(dz) < 0.0001) {
    if (start.z < box.minZ || start.z > box.maxZ) return false;
  } else {
    const tz1 = (box.minZ - start.z) / dz;
    const tz2 = (box.maxZ - start.z) / dz;
    tMin = Math.max(tMin, Math.min(tz1, tz2));
    tMax = Math.min(tMax, Math.max(tz1, tz2));
  }

  return tMax >= tMin && tMax >= 0 && tMin <= 1;
}

export function pointInAABB(point: Vec2, box: AABB, padding = 0) {
  return (
    point.x >= box.minX - padding &&
    point.x <= box.maxX + padding &&
    point.z >= box.minZ - padding &&
    point.z <= box.maxZ + padding
  );
}

export function closestPointOnSegment(point: Vec2, start: Vec2, end: Vec2) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq === 0) return start;
  const t = clamp(((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSq, 0, 1);
  return { x: start.x + dx * t, z: start.z + dz * t };
}

export function formatTimer(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

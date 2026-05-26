import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createCircleTexture, createGridTexture, createSignTexture } from "../assets/proceduralMaterials";
import { CORE_DETONATION_SECONDS, PLAYER_HEIGHT, PLAYER_MAX_ARMOR, PLAYER_MAX_HEALTH, PLAYER_RADIUS } from "../game/constants";
import { COLLIDERS, PLAYER_ATTACKER_SPAWN, PLAYER_DEFENDER_SPAWN, SIGN_MARKERS, SITES } from "../game/map";
import { makeRadarEnemies, useGameStore } from "../game/store";
import type { AbilityId, EnemyBot, GraphicsQuality, Particle } from "../types/game";
import { AbilitySystem } from "../systems/AbilitySystem";
import { AudioSystem } from "../systems/AudioSystem";
import { CollisionSystem } from "../systems/CollisionSystem";
import { createEnemyBot, EnemyAI } from "../systems/EnemyAI";
import { RoundSystem } from "../systems/RoundSystem";
import { WeaponSystem } from "../systems/WeaponSystem";

type PlayerRuntime = {
  position: THREE.Vector3;
  verticalOffset: number;
  verticalVelocity: number;
  dashVelocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  health: number;
  armor: number;
  alive: boolean;
  grounded: boolean;
};

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#0a111b", 0.017);
    const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 180);
    camera.rotation.order = "YXZ";
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const collision = new CollisionSystem(COLLIDERS);
    const weaponSystem = new WeaponSystem();
    const abilitySystem = new AbilitySystem();
    const enemyAI = new EnemyAI();
    const roundSystem = new RoundSystem();
    const audio = new AudioSystem();

    const clock = new THREE.Clock();
    const keys = new Set<string>();
    const particles: Particle[] = [];
    const enemies: EnemyBot[] = [];
    const visibleEnemyIds = new Set<string>();
    let mouseDown = false;
    let animationFrame = 0;
    let started = false;
    let lastHudSync = 0;
    let previousPhase = roundSystem.phase;
    let previousMessage = "";
    let hitMarkerUntil = 0;
    let headshotMarkerUntil = 0;
    let nextParticleId = 1;
    let nextRenderProbeAt = 0;
    let quality: GraphicsQuality = useGameStore.getState().graphicsQuality;

    const player: PlayerRuntime = {
      position: new THREE.Vector3(PLAYER_ATTACKER_SPAWN.x, 0, PLAYER_ATTACKER_SPAWN.z),
      verticalOffset: 0,
      verticalVelocity: 0,
      dashVelocity: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      health: PLAYER_MAX_HEALTH,
      armor: PLAYER_MAX_ARMOR,
      alive: true,
      grounded: true,
    };

    const world = buildWorld(scene);
    const viewModel = createViewModel(camera);
    const impactTexture = createCircleTexture("#ffffff");
    const coreMesh = createCoreMesh();
    scene.add(coreMesh);
    coreMesh.visible = false;

    const applyQuality = (nextQuality: GraphicsQuality) => {
      quality = nextQuality;
      const high = nextQuality === "high";
      renderer.shadowMap.enabled = high;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 1.75 : 1.05));
    };
    applyQuality(quality);

    const unsubscribe = useGameStore.subscribe((state) => {
      if (state.graphicsQuality !== quality) applyQuality(state.graphicsQuality);
    });

    const resize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    const requestLock = () => {
      if (!useGameStore.getState().started) return;
      try {
        const lockRequest = canvas.requestPointerLock();
        if (lockRequest instanceof Promise) void lockRequest.catch(() => undefined);
      } catch {
        return;
      }
      audio.resume();
    };

    const mouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas || !useGameStore.getState().started) return;
      const sensitivity = useGameStore.getState().sensitivity;
      player.yaw -= event.movementX * 0.0022 * sensitivity;
      player.pitch -= event.movementY * 0.002 * sensitivity;
      player.pitch = Math.max(-1.32, Math.min(1.24, player.pitch));
    };

    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (document.pointerLockElement !== canvas) requestLock();
      mouseDown = true;
    };

    const pointerUp = () => {
      mouseDown = false;
    };

    const keyDown = (event: KeyboardEvent) => {
      keys.add(event.code);
      if (!useGameStore.getState().started) return;
      if (event.code === "Digit1") weaponSystem.switchTo(0, nowSeconds());
      if (event.code === "Digit2") weaponSystem.switchTo(1, nowSeconds());
      if (event.code === "Digit3") weaponSystem.switchTo(2, nowSeconds());
      if (event.code === "KeyR" && weaponSystem.reload(nowSeconds())) audio.reload();
      if (event.code === "Space" && player.grounded && player.alive && roundSystem.phase === "playing") {
        player.verticalVelocity = 5.4;
        player.grounded = false;
      }
      if (event.code === "KeyE") useAbility("smoke");
      if (event.code === "KeyQ") useAbility("flash");
      if (event.code === "KeyX") useAbility("scan");
      if (event.code === "KeyC") useAbility("dash");
      if (event.code === "KeyN") roundSystem.forceNextRound(nowSeconds());
    };

    const keyUp = (event: KeyboardEvent) => {
      keys.delete(event.code);
    };

    const useAbility = (id: AbilityId) => {
      if (!player.alive || roundSystem.phase !== "playing") return;
      const now = nowSeconds();
      const origin = camera.position.clone();
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      const used = abilitySystem.tryUse(id, {
        now,
        scene,
        origin,
        direction,
        enemies,
        collision,
        onDash: () => {
          const forward = getForward(player.yaw);
          const strafe = getRight(player.yaw);
          const dashDirection = new THREE.Vector3();
          if (keys.has("KeyW")) dashDirection.add(forward);
          if (keys.has("KeyS")) dashDirection.sub(forward);
          if (keys.has("KeyD")) dashDirection.add(strafe);
          if (keys.has("KeyA")) dashDirection.sub(strafe);
          if (dashDirection.lengthSq() < 0.01) dashDirection.copy(forward);
          player.dashVelocity.copy(dashDirection.normalize().multiplyScalar(17));
        },
        onPulse: spawnPulse,
      });
      if (used) audio.ability(id);
    };

    const damagePlayer = (amount: number) => {
      if (!player.alive || roundSystem.phase !== "playing") return;
      const armorAbsorb = Math.min(player.armor, amount * 0.65);
      player.armor = Math.max(0, player.armor - armorAbsorb);
      player.health = Math.max(0, player.health - (amount - armorAbsorb));
      audio.damage();
      if (player.health <= 0) {
        player.alive = false;
        roundSystem.playerDied(nowSeconds());
      }
    };

    const spawnRoundEntities = () => {
      for (const enemy of enemies) enemy.mesh.removeFromParent();
      enemies.length = 0;
      for (let i = 0; i < 5; i += 1) {
        const enemy = createEnemyBot(i, roundSystem.playerSide);
        enemies.push(enemy);
        scene.add(enemy.mesh);
      }
      weaponSystem.reset();
      abilitySystem.reset();
      player.health = PLAYER_MAX_HEALTH;
      player.armor = PLAYER_MAX_ARMOR;
      player.verticalOffset = 0;
      player.verticalVelocity = 0;
      player.dashVelocity.set(0, 0, 0);
      player.alive = true;
      const spawn = roundSystem.playerSide === "attacker" ? PLAYER_ATTACKER_SPAWN : PLAYER_DEFENDER_SPAWN;
      player.position.set(spawn.x, 0, spawn.z);
      player.yaw = roundSystem.playerSide === "attacker" ? 0 : Math.PI;
      player.pitch = 0;
      mouseDown = false;
      coreMesh.visible = false;
      useGameStore.getState().addKillFeed(`Round ${roundSystem.roundNumber}: ${roundSystem.playerSide === "attacker" ? "Attack" : "Defense"}`, "neutral");
    };

    const updatePlayer = (dt: number) => {
      if (!player.alive || roundSystem.phase !== "playing") {
        player.dashVelocity.multiplyScalar(Math.pow(0.001, dt));
        return;
      }

      const forward = getForward(player.yaw);
      const right = getRight(player.yaw);
      const move = new THREE.Vector3();
      if (keys.has("KeyW")) move.add(forward);
      if (keys.has("KeyS")) move.sub(forward);
      if (keys.has("KeyD")) move.add(right);
      if (keys.has("KeyA")) move.sub(right);
      if (move.lengthSq() > 0.001) move.normalize();
      const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 2.45 : 5.2;
      const delta = move.multiplyScalar(speed * dt).add(player.dashVelocity.clone().multiplyScalar(dt));
      player.position.copy(collision.moveWithCollision(player.position, delta, PLAYER_RADIUS));
      player.dashVelocity.multiplyScalar(Math.pow(0.035, dt));

      const ground = collision.getGroundHeight(player.position);
      player.verticalVelocity -= 13.5 * dt;
      player.verticalOffset += player.verticalVelocity * dt;
      if (player.verticalOffset <= 0) {
        player.verticalOffset = 0;
        player.verticalVelocity = 0;
        player.grounded = true;
      }
      player.position.y = ground;
    };

    const updateCamera = (dt: number) => {
      camera.position.set(player.position.x, player.position.y + PLAYER_HEIGHT + player.verticalOffset, player.position.z);
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
      const recoil = weaponSystem.getBloom();
      viewModel.group.position.set(0.34 + recoil * 0.85, -0.34 - recoil * 0.55, -0.78 - recoil * 1.6);
      viewModel.group.rotation.set(-0.07 - recoil, 0.12 + recoil * 0.25, 0.02);
      viewModel.muzzleLight.intensity = Math.max(0, viewModel.muzzleLight.intensity - 28 * dt);
    };

    const fireWeapon = (now: number) => {
      if (!player.alive || roundSystem.phase !== "playing" || document.pointerLockElement !== canvas) return;
      const origin = camera.position.clone();
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      weaponSystem.tryFire(now, origin, direction, enemies, collision, {
        onTracer: spawnTracer,
        onMuzzle: () => {
          viewModel.muzzleLight.intensity = 4.5;
          audio.shoot(weaponSystem.currentWeapon().id);
          spawnMuzzleFlash();
        },
        onImpact: (point, headshot) => {
          spawnImpact(point, headshot ? "#fff7a8" : "#8efbff");
          audio.hit(headshot);
          hitMarkerUntil = now + 0.16;
          if (headshot) headshotMarkerUntil = now + 0.22;
        },
        onHit: (enemy, headshot, damage) => {
          enemy.revealedUntil = Math.max(enemy.revealedUntil, now + 0.8);
          useGameStore.getState().addKillFeed(`${headshot ? "Headshot" : "Hit"} ${enemy.callsign} for ${Math.round(damage)}`, headshot ? "good" : "neutral");
        },
        onKill: (enemy, headshot) => {
          useGameStore.getState().addKillFeed(`${enemy.callsign} neutralized${headshot ? " cleanly" : ""}`, "good");
        },
        onDryFire: () => audio.reload(),
      });
    };

    const updateParticles = (now: number, dt: number) => {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const particle = particles[i];
        const age = now - particle.startAt;
        const life = particle.expiresAt - particle.startAt;
        const t = Math.max(0, Math.min(1, age / life));
        particle.mesh.position.addScaledVector(particle.velocity, dt);
        if (particle.mesh instanceof THREE.Line) {
          const material = particle.mesh.material as THREE.LineBasicMaterial;
          material.opacity = 1 - t;
        } else if (particle.mesh instanceof THREE.Sprite) {
          const material = particle.mesh.material as THREE.SpriteMaterial;
          material.opacity = Math.max(0, 1 - t);
          const scale = 1 + t * 2.2;
          particle.mesh.scale.setScalar(scale);
        } else if (particle.mesh instanceof THREE.Mesh) {
          const material = particle.mesh.material as THREE.MeshStandardMaterial;
          material.opacity = Math.max(0, 1 - t);
        }
        if (now >= particle.expiresAt) {
          particle.mesh.removeFromParent();
          particles.splice(i, 1);
        }
      }
    };

    const updateCoreMesh = (now: number) => {
      const core = roundSystem.core;
      if (!core.planted || !core.position) {
        coreMesh.visible = false;
        return;
      }
      coreMesh.visible = true;
      coreMesh.position.copy(core.position);
      coreMesh.rotation.y += 0.8 * clock.getDelta();
      const pulse = 0.65 + Math.sin(now * 8) * 0.2;
      coreMesh.scale.setScalar(pulse);
      const light = coreMesh.children.find((child) => child instanceof THREE.PointLight) as THREE.PointLight | undefined;
      if (light) light.color.set(core.hostile ? "#ff5268" : "#43f3ff");
    };

    const syncHud = (now: number, snapshot = roundSystem.update({
      now,
      dt: 0,
      playerPosition: player.position,
      interactHeld: false,
      aliveEnemies: enemies.filter((enemy) => enemy.state !== "dead"),
      botPlanting: false,
      botDefusing: false,
    })) => {
      if (now - lastHudSync < 0.035) return;
      lastHudSync = now;
      useGameStore.getState().setHud({
        health: player.health,
        armor: player.armor,
        weapon: weaponSystem.getHud(now),
        abilities: abilitySystem.hud(now),
        timer: snapshot.timer,
        roundNumber: snapshot.roundNumber,
        playerSide: snapshot.playerSide,
        phase: snapshot.phase,
        attackerScore: snapshot.attackerScore,
        defenderScore: snapshot.defenderScore,
        roundMessage: snapshot.roundMessage,
        interactionLabel: snapshot.interactionLabel,
        interactionProgress: snapshot.interactionProgress,
        crosshairBloom: weaponSystem.getBloom(),
        hitMarkerUntil,
        headshotMarkerUntil,
        botsAlive: enemies.filter((enemy) => enemy.state !== "dead").length,
        totalBots: enemies.length || 5,
        playerPosition: { x: player.position.x, z: player.position.z, yaw: player.yaw },
        radarEnemies: makeRadarEnemies(enemies, now, visibleEnemyIds),
        core: snapshot.core,
      });
      useGameStore.getState().pruneKillFeed(now);
    };

    const loop = () => {
      const rawDt = clock.getDelta();
      const dt = Math.min(0.035, rawDt);
      const now = nowSeconds();

      if (useGameStore.getState().started && !started) {
        started = true;
        audio.resume();
        roundSystem.startMatch(now);
      }

      if (roundSystem.consumeRestartFlag()) spawnRoundEntities();

      weaponSystem.update(dt, now);
      abilitySystem.update(now);
      updatePlayer(dt);
      updateCamera(dt);

      if (mouseDown) fireWeapon(now);

      visibleEnemyIds.clear();
      const aiResult = enemyAI.update(enemies, {
        now,
        dt,
        playerPosition: player.position,
        playerAlive: player.alive,
        playerSide: roundSystem.playerSide,
        targetSite: roundSystem.targetSite,
        core: roundSystem.core,
        collision,
        smokes: abilitySystem.smokes,
        damagePlayer,
        spawnTracer,
        spawnImpact,
      });
      for (const id of aiResult.visibleIds) visibleEnemyIds.add(id);

      const snapshot = roundSystem.update({
        now,
        dt,
        playerPosition: player.position,
        interactHeld: keys.has("KeyF"),
        aliveEnemies: enemies.filter((enemy) => enemy.state !== "dead"),
        botPlanting: aiResult.botPlanting,
        botDefusing: aiResult.botDefusing,
      });

      if (snapshot.phase !== previousPhase || snapshot.roundMessage !== previousMessage) {
        if (snapshot.phase === "roundEnd") audio.round(snapshot.roundMessage.includes("won"));
        previousPhase = snapshot.phase;
        previousMessage = snapshot.roundMessage;
      }

      updateCoreMesh(now);
      updateParticles(now, dt);
      world.sky.rotation.y += dt * 0.015;
      syncHud(now, snapshot);
      renderer.render(scene, camera);
      probeCanvasRender(now);
      animationFrame = requestAnimationFrame(loop);
    };

    canvas.addEventListener("click", requestLock);
    canvas.addEventListener("pointerdown", pointerDown);
    window.addEventListener("pointerup", pointerUp);
    window.addEventListener("mousemove", mouseMove);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("resize", resize);
    animationFrame = requestAnimationFrame(loop);

    function spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: string) {
      const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
      const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const line = new THREE.Line(geometry, material);
      scene.add(line);
      particles.push({
        id: nextParticleId++,
        mesh: line,
        velocity: new THREE.Vector3(),
        startAt: nowSeconds(),
        expiresAt: nowSeconds() + 0.085,
        kind: "tracer",
      });
    }

    function spawnImpact(point: THREE.Vector3, color = "#95f8ff") {
      const material = new THREE.SpriteMaterial({
        map: impactTexture,
        color,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.copy(point);
      sprite.scale.setScalar(0.34);
      scene.add(sprite);
      particles.push({
        id: nextParticleId++,
        mesh: sprite,
        velocity: new THREE.Vector3(0, 0.4, 0),
        startAt: nowSeconds(),
        expiresAt: nowSeconds() + 0.28,
        kind: "spark",
      });
    }

    function spawnPulse(position: THREE.Vector3, color: string, radius: number) {
      const geometry = new THREE.RingGeometry(0.85, 0.98, 64);
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(geometry, material);
      ring.position.copy(position);
      ring.position.y = 0.08;
      ring.rotation.x = -Math.PI / 2;
      ring.scale.setScalar(radius * 0.2);
      scene.add(ring);
      particles.push({
        id: nextParticleId++,
        mesh: ring,
        velocity: new THREE.Vector3(),
        startAt: nowSeconds(),
        expiresAt: nowSeconds() + 0.65,
        kind: "pulse",
      });
    }

    function spawnMuzzleFlash() {
      const material = new THREE.SpriteMaterial({
        map: impactTexture,
        color: "#ffe89d",
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.set(0.42, -0.25, -1.3);
      sprite.scale.setScalar(0.28);
      camera.add(sprite);
      particles.push({
        id: nextParticleId++,
        mesh: sprite,
        velocity: new THREE.Vector3(),
        startAt: nowSeconds(),
        expiresAt: nowSeconds() + 0.06,
        kind: "muzzle",
      });
    }

    function probeCanvasRender(now: number) {
      if (!canvas) return;
      if (now < nextRenderProbeAt) return;
      nextRenderProbeAt = now + 0.45;
      const gl = renderer.getContext();
      const samples = [
        [Math.floor(canvas.width * 0.5), Math.floor(canvas.height * 0.5)],
        [Math.floor(canvas.width * 0.35), Math.floor(canvas.height * 0.62)],
        [Math.floor(canvas.width * 0.68), Math.floor(canvas.height * 0.42)],
      ];
      let luma = 0;
      for (const [x, y] of samples) {
        const pixel = new Uint8Array(4);
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        luma += pixel[0] + pixel[1] + pixel[2];
      }
      canvas.dataset.rendered = "true";
      canvas.dataset.renderLuma = String(luma);
    }

    return () => {
      cancelAnimationFrame(animationFrame);
      unsubscribe();
      canvas.removeEventListener("click", requestLock);
      canvas.removeEventListener("pointerdown", pointerDown);
      window.removeEventListener("pointerup", pointerUp);
      window.removeEventListener("mousemove", mouseMove);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach((item) => item.dispose());
          else material.dispose();
        }
      });
    };
  }, []);

  return <canvas ref={canvasRef} className="game-canvas" aria-label="Corebreak tactical FPS canvas" />;
}

function nowSeconds() {
  return performance.now() / 1000;
}

function getForward(yaw: number) {
  return new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
}

function getRight(yaw: number) {
  return new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
}

function buildWorld(scene: THREE.Scene) {
  const sky = createSkyDome();
  scene.add(sky);

  const ambient = new THREE.HemisphereLight("#cdefff", "#151b26", 1.45);
  scene.add(ambient);

  const directional = new THREE.DirectionalLight("#fff5dc", 2.8);
  directional.position.set(-16, 24, 12);
  directional.castShadow = true;
  directional.shadow.mapSize.set(2048, 2048);
  directional.shadow.camera.near = 1;
  directional.shadow.camera.far = 85;
  directional.shadow.camera.left = -38;
  directional.shadow.camera.right = 38;
  directional.shadow.camera.top = 38;
  directional.shadow.camera.bottom = -38;
  scene.add(directional);

  const floorMaterial = new THREE.MeshStandardMaterial({
    color: "#17202b",
    roughness: 0.82,
    metalness: 0.08,
    map: createGridTexture(),
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(64, 58), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMaterial = new THREE.MeshStandardMaterial({ color: "#273241", roughness: 0.52, metalness: 0.22 });
  const coverMaterial = new THREE.MeshStandardMaterial({ color: "#354559", roughness: 0.58, metalness: 0.18 });
  const platformMaterial = new THREE.MeshStandardMaterial({ color: "#203444", roughness: 0.55, metalness: 0.25, emissive: "#062336", emissiveIntensity: 0.28 });

  for (const collider of COLLIDERS) {
    const width = collider.maxX - collider.minX;
    const depth = collider.maxZ - collider.minZ;
    const material = collider.kind === "cover" ? coverMaterial : collider.kind === "platform" ? platformMaterial : wallMaterial;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, collider.height, depth), material.clone());
    mesh.position.set((collider.minX + collider.maxX) / 2, collider.height / 2, (collider.minZ + collider.maxZ) / 2);
    mesh.castShadow = collider.kind !== "platform";
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  addNeon(scene, -7, -6.8, 13, 0.1, "#43f3ff");
  addNeon(scene, 7, 6.8, 13, 0.1, "#ff607d");
  addNeon(scene, -18, -15, 8.8, 0.12, "#43f3ff");
  addNeon(scene, 18, 14, 8.8, 0.12, "#ff607d");

  for (const site of SITES) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(site.radius - 0.18, site.radius, 80),
      new THREE.MeshBasicMaterial({ color: site.id === "A" ? "#43f3ff" : "#ff607d", transparent: true, opacity: 0.48, side: THREE.DoubleSide }),
    );
    ring.position.set(site.position.x, 0.035, site.position.z);
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.95, 0.18, 24),
      new THREE.MeshStandardMaterial({ color: "#0f1720", emissive: site.id === "A" ? "#0a5972" : "#621b31", emissiveIntensity: 0.75, roughness: 0.4, metalness: 0.45 }),
    );
    pad.position.set(site.position.x, 0.09, site.position.z);
    pad.castShadow = true;
    scene.add(pad);
  }

  for (const marker of SIGN_MARKERS) {
    const texture = createSignTexture(marker.label, marker.label.startsWith("B") ? "#ff607d" : "#43f3ff");
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 1.35),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
    );
    sign.position.set(marker.x, 2.1, marker.z);
    sign.rotation.y = marker.rotation;
    scene.add(sign);
  }

  const pointLights = [
    { x: -18, z: -15, color: "#44f0ff" },
    { x: 18, z: 14, color: "#ff607d" },
    { x: 0, z: 0, color: "#a7ffbd" },
  ];
  for (const light of pointLights) {
    const point = new THREE.PointLight(light.color, 2.5, 18, 2);
    point.position.set(light.x, 3.6, light.z);
    scene.add(point);
  }

  return { sky };
}

function addNeon(scene: THREE.Scene, x: number, z: number, width: number, depth: number, color: string) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.035, depth),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.7, roughness: 0.2 }),
  );
  mesh.position.set(x, 0.035, z);
  scene.add(mesh);
}

function createSkyDome() {
  const geometry = new THREE.SphereGeometry(90, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color("#14263c") },
      bottomColor: { value: new THREE.Color("#05080f") },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y * 0.5 + 0.5;
        gl_FragColor = vec4(mix(bottomColor, topColor, smoothstep(0.0, 1.0, h)), 1.0);
      }
    `,
  });
  return new THREE.Mesh(geometry, material);
}

function createViewModel(camera: THREE.Camera) {
  const group = new THREE.Group();
  group.position.set(0.34, -0.34, -0.78);
  group.rotation.set(-0.07, 0.12, 0.02);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: "#1d2733", roughness: 0.4, metalness: 0.5 });
  const accentMaterial = new THREE.MeshStandardMaterial({ color: "#63f2ff", emissive: "#1ed8ff", emissiveIntensity: 1.1, roughness: 0.22, metalness: 0.2 });
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.9), bodyMaterial);
  barrel.position.set(0, 0, -0.18);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.18), bodyMaterial);
  grip.position.set(0.02, -0.22, 0.13);
  grip.rotation.x = -0.25;
  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.45), accentMaterial);
  accent.position.set(0, 0.1, -0.2);
  const muzzleLight = new THREE.PointLight("#ffe7a4", 0, 5, 2);
  muzzleLight.position.set(0, 0.04, -0.74);
  group.add(barrel, grip, accent, muzzleLight);
  camera.add(group);
  return { group, muzzleLight };
}

function createCoreMesh() {
  const group = new THREE.Group();
  const baseMaterial = new THREE.MeshStandardMaterial({ color: "#121923", roughness: 0.32, metalness: 0.7 });
  const glowMaterial = new THREE.MeshStandardMaterial({ color: "#5ff4ff", emissive: "#43f3ff", emissiveIntensity: 1.8, roughness: 0.25, metalness: 0.2 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 0.7, 24), baseMaterial);
  base.castShadow = true;
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMaterial);
  crystal.position.y = 0.6;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 8, 40), glowMaterial);
  ring.position.y = 0.36;
  ring.rotation.x = Math.PI / 2;
  const light = new THREE.PointLight("#43f3ff", 2.5, 9, 2);
  light.position.y = 0.8;
  group.add(base, crystal, ring, light);
  return group;
}

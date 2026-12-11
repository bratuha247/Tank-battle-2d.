/**
 * game.js — Core 2D Tank Battle Engine, seeded arena generator, physics, collisions,
 * hitstop, camera shake, minimap, pickups, and mission state machine.
 */

import { BIOMES, MISSION_TYPES, calculateStarRating } from './missions.js';
import { PlayerTank } from './player.js';
import { EnemyPool } from './enemy.js';
import { BulletPool } from './bullet.js';
import { ParticlePool } from './particle.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class WorldArena {
  constructor(width, height, biome) {
    this.width = width;
    this.height = height;
    this.biome = biome;
    this.obstacles = []; // { id, kind, x, y, w, h, hp, maxHp, destructible, hitFlash }
    this.pickups = []; // { id, kind: 'coin' | 'heal' | 'shield', x, y, value, life }
    this.extractionZone = null; // { x, y, radius, progress, required }
    this.base = null; // { x, y, radius, hp, maxHp }
    this.convoy = null; // { x, y, radius, angle, hp, maxHp, speed, targetX, targetY }
  }

  circleRectOverlap(cx, cy, cr, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  collidesWithAny(cx, cy, cr) {
    if (cx - cr < 24 || cy - cr < 24 || cx + cr > this.width - 24 || cy + cr > this.height - 24) {
      return true;
    }
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.hp <= 0) continue;
      if (this.circleRectOverlap(cx, cy, cr, o.x, o.y, o.w, o.h)) {
        return o;
      }
    }
    return false;
  }

  moveCircle(entity, dx, dy) {
    const oldX = entity.x;
    const oldY = entity.y;
    entity.x += dx;
    if (this.collidesWithAny(entity.x, entity.y, entity.radius)) {
      entity.x = oldX;
    }
    entity.y += dy;
    if (this.collidesWithAny(entity.x, entity.y, entity.radius)) {
      entity.y = oldY;
    }
    entity.x = Math.max(24 + entity.radius, Math.min(this.width - 24 - entity.radius, entity.x));
    entity.y = Math.max(24 + entity.radius, Math.min(this.height - 24 - entity.radius, entity.y));
    return Math.hypot(entity.x - oldX, entity.y - oldY) > 0.05;
  }

  hasLineOfSight(x1, y1, x2, y2) {
    const steps = 10;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      for (let i = 0; i < this.obstacles.length; i++) {
        const o = this.obstacles[i];
        if (o.hp <= 0 || o.kind === 'sandbag') continue;
        if (px >= o.x && px <= o.x + o.w && py >= o.y && py <= o.y + o.h) {
          return false;
        }
      }
    }
    return true;
  }

  findFreePosition(rng, minX, maxX, minY, maxY, radius, avoidList = []) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = minX + rng() * Math.max(10, maxX - minX);
      const y = minY + rng() * Math.max(10, maxY - minY);
      if (this.collidesWithAny(x, y, radius + 10)) continue;
      let tooClose = false;
      for (const av of avoidList) {
        if (Math.hypot(x - av.x, y - av.y) < (av.dist || 180)) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) return { x, y };
    }
    return { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5 };
  }
}

export function generateArenaForMission(mission) {
  const biome = BIOMES.find((b) => b.id === mission.biome) || BIOMES[0];
  const world = new WorldArena(mission.mapWidth, mission.mapHeight, biome);
  const rng = mulberry32(mission.mapSeed);

  const playerSpawn =
    mission.type === MISSION_TYPES.PROTECT_BASE
      ? { x: world.width * 0.5, y: world.height * 0.5 + 110 }
      : mission.type === MISSION_TYPES.EXTRACT || mission.type === MISSION_TYPES.ESCORT
        ? { x: 180, y: world.height * 0.5 }
        : { x: 240, y: world.height * 0.5 };

  const safeZones = [{ x: playerSpawn.x, y: playerSpawn.y, radius: 190 }];

  if (mission.type === MISSION_TYPES.PROTECT_BASE) {
    world.base = {
      x: world.width * 0.5,
      y: world.height * 0.5,
      radius: 42,
      hp: 650 + mission.id * 12,
      maxHp: 650 + mission.id * 12,
    };
    safeZones.push({ x: world.base.x, y: world.base.y, radius: 165 });
  }

  if (mission.type === MISSION_TYPES.EXTRACT || mission.type === MISSION_TYPES.ESCORT) {
    world.extractionZone = {
      x: world.width - 190,
      y: world.height * 0.5,
      radius: 82,
      progress: 0,
      required: mission.type === MISSION_TYPES.EXTRACT ? 2.2 : 0.2,
    };
    safeZones.push({ x: world.extractionZone.x, y: world.extractionZone.y, radius: 180 });
  }

  if (mission.type === MISSION_TYPES.ESCORT) {
    world.convoy = {
      x: 270,
      y: world.height * 0.5,
      radius: 24,
      angle: 0,
      hp: 450 + mission.id * 9,
      maxHp: 450 + mission.id * 9,
      speed: 74,
      targetX: world.extractionZone.x,
      targetY: world.extractionZone.y,
    };
  }

  const obstacleCount = Math.min(48, 22 + Math.floor(mission.id * 0.25));
  let idCounter = 1;
  for (let i = 0; i < obstacleCount; i++) {
    const roll = rng();
    let kind = 'crate';
    let w = 44;
    let h = 44;
    let hp = 50;
    let destructible = true;

    if (roll < 0.24) {
      kind = 'rock';
      w = 56 + Math.floor(rng() * 34);
      h = 52 + Math.floor(rng() * 34);
      hp = 99999;
      destructible = false;
    } else if (roll < 0.42) {
      kind = 'building';
      w = 88 + Math.floor(rng() * 44);
      h = 74 + Math.floor(rng() * 44);
      hp = 99999;
      destructible = false;
    } else if (roll < 0.62) {
      kind = 'sandbag';
      w = rng() < 0.5 ? 78 : 34;
      h = w === 78 ? 28 : 78;
      hp = 95;
      destructible = true;
    } else if (roll < 0.8) {
      kind = 'crate';
      w = 42;
      h = 42;
      hp = 45;
      destructible = true;
    } else {
      kind = 'barrel';
      w = 34;
      h = 34;
      hp = 26;
      destructible = true;
    }

    const x = 90 + rng() * (world.width - 180 - w);
    const y = 90 + rng() * (world.height - 180 - h);

    // Ensure clear spawn and objective corridors
    let blocked = false;
    for (const sz of safeZones) {
      if (world.circleRectOverlap(sz.x, sz.y, sz.radius, x, y, w, h)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    for (const ex of world.obstacles) {
      if (x < ex.x + ex.w + 26 && x + w + 26 > ex.x && y < ex.y + ex.h + 26 && y + h + 26 > ex.y) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    world.obstacles.push({
      id: idCounter++,
      kind,
      x,
      y,
      w,
      h,
      hp,
      maxHp: hp,
      destructible,
      hitFlash: 0,
    });
  }

  return { world, playerSpawn, rng };
}

export class TankGameEngine {
  constructor(canvas, audio, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.callbacks = callbacks || {};

    this.player = new PlayerTank();
    this.enemies = new EnemyPool();
    this.bullets = new BulletPool();
    this.particles = new ParticlePool();

    this.mission = null;
    this.world = null;
    this.rng = Math.random;
    this.saveData = null;

    this.running = false;
    this.paused = false;
    this.ended = false;
    this.revivedThisMission = false;

    // Timing & Juice
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.cameraX = 0;
    this.cameraY = 0;
    this.viewW = 960;
    this.viewH = 540;

    // Mission progression counters
    this.timeElapsed = 0;
    this.timeRemaining = 0;
    this.surviveTimer = 0;
    this.currentWave = 1;
    this.totalWaves = 1;
    this.pendingWaveQueue = [];
    this.spawnTimer = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.damageTaken = 0;
    this.damageDealt = 0;
    this.shotsFired = 0;
    this.cratesDestroyed = 0;
    this.barrelsExploded = 0;
    this.powerUpsUsed = 0;
    this.coinsCollected = 0;

    // Unified input state
    this.input = {
      moveX: 0,
      moveY: 0,
      firePrimary: false,
      fireMg: false,
      fireRocket: false,
      dropMine: false,
      triggerEmp: false,
      hasAimTarget: false,
      aimScreenX: 0,
      aimScreenY: 0,
      aimWorldX: 0,
      aimWorldY: 0,
      autoAimAngle: null,
    };

    this.hudAccumulator = 0;
  }

  resize(width, height) {
    this.viewW = Math.max(320, width);
    this.viewH = Math.max(240, height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  startMission(mission, saveData) {
    this.mission = mission;
    this.saveData = saveData;
    const { world, playerSpawn, rng } = generateArenaForMission(mission);
    this.world = world;
    this.rng = rng;

    this.player.reset(playerSpawn.x, playerSpawn.y, saveData);
    this.enemies.clear();
    this.bullets.clear();
    this.particles.clear();

    this.running = true;
    this.paused = false;
    this.ended = false;
    this.revivedThisMission = false;

    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.cameraX = this.player.x - this.viewW * 0.5;
    this.cameraY = this.player.y - this.viewH * 0.5;

    this.timeElapsed = 0;
    this.timeRemaining = mission.timeLimit;
    this.surviveTimer = mission.surviveDuration || 0;
    this.currentWave = 1;
    this.totalWaves = mission.waveCount || 1;
    this.pendingWaveQueue = [];
    this.spawnTimer = 0.5;

    this.kills = 0;
    this.bossKills = 0;
    this.damageTaken = 0;
    this.damageDealt = 0;
    this.shotsFired = 0;
    this.cratesDestroyed = 0;
    this.barrelsExploded = 0;
    this.powerUpsUsed = 0;
    this.coinsCollected = 0;

    this.prepareWaveEnemies();
    this.pushHudUpdate();
  }

  buildEnemyQueueForCounts(counts) {
    const queue = [];
    for (let i = 0; i < (counts.light || 0); i++) queue.push('light');
    for (let i = 0; i < (counts.heavy || 0); i++) queue.push('heavy');
    for (let i = 0; i < (counts.sniper || 0); i++) queue.push('sniper');
    for (let i = 0; i < (counts.bomber || 0); i++) queue.push('bomber');
    // Shuffle deterministically
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    return queue;
  }

  prepareWaveEnemies() {
    const m = this.mission;
    if (m.type === MISSION_TYPES.DEFEND_WAVES) {
      const perWave = Math.max(3, Math.ceil(m.enemyCount / this.totalWaves));
      const queue = [];
      for (let i = 0; i < perWave; i++) {
        const roll = this.rng();
        if (roll < 0.45) queue.push('light');
        else if (roll < 0.7) queue.push('heavy');
        else if (roll < 0.85) queue.push('sniper');
        else queue.push('bomber');
      }
      this.pendingWaveQueue = queue;
      // Spawn initial batch immediately
      for (let i = 0; i < Math.min(4, this.pendingWaveQueue.length); i++) {
        this.spawnEnemyFromQueue();
      }
      return;
    }

    this.pendingWaveQueue = this.buildEnemyQueueForCounts(m.enemyTypes);
    const initialCount = Math.min(this.pendingWaveQueue.length, 5);
    for (let i = 0; i < initialCount; i++) {
      this.spawnEnemyFromQueue();
    }

    if (m.type === MISSION_TYPES.BOSS && m.boss) {
      const pos = this.world.findFreePosition(
        this.rng,
        this.world.width * 0.65,
        this.world.width - 160,
        160,
        this.world.height - 160,
        55,
        [{ x: this.player.x, y: this.player.y, dist: 450 }]
      );
      this.enemies.spawn('boss', pos.x, pos.y, m.difficultyScale, m.boss);
      this.audio?.playBossWarning();
    }
  }

  spawnEnemyFromQueue(forcedType = null) {
    const type = forcedType || this.pendingWaveQueue.shift();
    if (!type) return null;

    const minX = this.mission.type === MISSION_TYPES.EXTRACT ? 450 : 100;
    const pos = this.world.findFreePosition(
      this.rng,
      minX,
      this.world.width - 100,
      100,
      this.world.height - 100,
      28,
      [{ x: this.player.x, y: this.player.y, dist: 330 }]
    );
    return this.enemies.spawn(type, pos.x, pos.y, this.mission.difficultyScale);
  }

  revivePlayer() {
    if (this.revivedThisMission) return false;
    this.revivedThisMission = true;
    this.ended = false;
    this.paused = false;
    this.player.reviveAtCurrentPosition();
    this.bullets.clearEnemyProjectilesNear(this.player.x, this.player.y, 260);
    this.particles.emitEmpWave(this.player.x, this.player.y, 240);
    this.audio?.playPickup();
    this.pushHudUpdate();
    return true;
  }

  usePowerUp(id) {
    if (!this.running || this.paused || this.ended) return false;
    const count = this.saveData?.powerUps?.[id] || 0;
    if (count <= 0) return false;

    if (id === 'repairKit') {
      if (this.player.hp >= this.player.maxHp) return false;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.55));
      this.particles.emitFloatingText(this.player.x, this.player.y - 28, '+REPAIR', '#4ade80');
    } else if (id === 'shieldBoost') {
      this.player.shield = Math.max(this.player.shield, this.player.maxShield) + 60;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 3.5);
      this.particles.emitFloatingText(this.player.x, this.player.y - 28, 'SHIELD BOOST!', '#38bdf8');
    } else if (id === 'damageBoost') {
      this.player.damageBoostTimer = 12;
      this.particles.emitFloatingText(this.player.x, this.player.y - 28, '2X DAMAGE!', '#fbbf24');
    } else if (id === 'speedBoost') {
      this.player.speedBoostTimer = 12;
      this.particles.emitFloatingText(this.player.x, this.player.y - 28, 'OVERDRIVE!', '#4ade80');
    } else {
      return false;
    }

    this.saveData.powerUps[id] = count - 1;
    this.powerUpsUsed += 1;
    this.audio?.playPickup();
    this.callbacks.onPowerUpUsed?.(this.saveData);
    this.pushHudUpdate();
    return true;
  }

  triggerOneShotAction(action) {
    if (action === 'rocket') this.input.fireRocket = true;
    if (action === 'mine') this.input.dropMine = true;
    if (action === 'emp') this.input.triggerEmp = true;
  }

  setPaused(flag) {
    this.paused = flag;
    if (flag) {
      this.audio?.setEngineRumble(false, 0);
    }
  }

  stop() {
    this.running = false;
    this.audio?.setEngineRumble(false, 0);
  }

  addTrauma(amount) {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  explodeAt(x, y, radius, damage, affectPlayer = false) {
    this.particles.emitExplosion(x, y, radius / 65);
    this.audio?.playExplosion(Math.min(1.6, radius / 60));
    this.addTrauma(0.32);

    const r2 = radius * radius;
    const enemies = this.enemies.getActiveList();
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.active || en.dying) continue;
      const d = Math.hypot(en.x - x, en.y - y);
      if (d <= radius + en.radius) {
        const falloff = Math.max(0.45, 1 - d / (radius + en.radius));
        const dmg = Math.round(damage * falloff);
        this.damageDealt += dmg;
        const killed = this.enemies.damageEnemy(en, dmg, this.particles, null);
        if (killed) this.handleEnemyKilled(en);
      }
    }

    // Chain-detonate barrels & damage crates
    for (let i = 0; i < this.world.obstacles.length; i++) {
      const o = this.world.obstacles[i];
      if (!o.destructible || o.hp <= 0) continue;
      const cx = o.x + o.w * 0.5;
      const cy = o.y + o.h * 0.5;
      if ((cx - x) * (cx - x) + (cy - y) * (cy - y) <= r2) {
        this.damageObstacle(o, damage);
      }
    }

    if (affectPlayer) {
      const dp = Math.hypot(this.player.x - x, this.player.y - y);
      if (dp <= radius + this.player.radius) {
        const dealt = this.player.takeDamage(Math.round(damage * 0.65), this.audio);
        this.damageTaken += dealt;
        if (dealt > 0) this.addTrauma(0.28);
      }
    }
  }

  damageObstacle(obs, amount) {
    if (!obs.destructible || obs.hp <= 0) return;
    obs.hp -= amount;
    obs.hitFlash = 0.06;
    if (obs.hp <= 0) {
      obs.hp = 0;
      const cx = obs.x + obs.w * 0.5;
      const cy = obs.y + obs.h * 0.5;
      if (obs.kind === 'barrel') {
        this.barrelsExploded += 1;
        this.explodeAt(cx, cy, 115, 110, true);
      } else if (obs.kind === 'crate') {
        this.cratesDestroyed += 1;
        this.particles.emitExplosion(cx, cy, 0.55);
        this.audio?.playHitMetal();
        const roll = Math.random();
        const kind = roll < 0.55 ? 'coin' : roll < 0.85 ? 'heal' : 'shield';
        this.world.pickups.push({
          kind,
          x: cx,
          y: cy,
          value: kind === 'coin' ? 25 + Math.floor(this.mission.id * 1.2) : 30,
          life: 0,
        });
      } else {
        this.particles.emitExplosion(cx, cy, 0.5);
      }
    }
  }

  handleEnemyKilled(enemy) {
    this.kills += 1;
    if (enemy.isBoss) {
      this.bossKills += 1;
      this.hitstopTimer = 0.07;
      this.addTrauma(0.55);
    } else {
      this.hitstopTimer = 0.035;
      this.addTrauma(0.22);
    }

    // Coin drop
    if (Math.random() < 0.55 || enemy.isBoss) {
      this.world.pickups.push({
        kind: 'coin',
        x: enemy.x,
        y: enemy.y,
        value: enemy.isBoss ? 120 : 12 + Math.floor(this.mission.id * 0.8),
        life: 0,
      });
    }
  }

  step(rawDt) {
    if (!this.running || this.paused || this.ended) return;
    const dt = Math.min(rawDt, 0.05);

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);

    // Hitstop freezes physics briefly on heavy impact while shake/flashes render
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.particles.update(dt * 0.4);
      this.render();
      return;
    }

    this.timeElapsed += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    // Update aim world coordinates & auto-aim fallback
    if (this.input.hasAimTarget) {
      this.input.aimWorldX = this.input.aimScreenX + this.cameraX;
      this.input.aimWorldY = this.input.aimScreenY + this.cameraY;
    } else {
      // Auto-aim closest visible enemy within 520px for smooth mobile one-thumb/dual-thumb play
      let best = null;
      let bestD2 = 520 * 520;
      const list = this.enemies.getActiveList();
      for (let i = 0; i < list.length; i++) {
        const en = list[i];
        if (!en.active || en.dying) continue;
        const dx = en.x - this.player.x;
        const dy = en.y - this.player.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = en;
        }
      }
      this.input.autoAimAngle = best ? Math.atan2(best.y - this.player.y, best.x - this.player.x) : null;
    }

    // Update Player
    const playerResult = this.player.update(
      dt,
      this.input,
      this.world,
      this.bullets,
      this.particles,
      this.audio,
      () => {
        this.shotsFired += 1;
        this.addTrauma(0.06);
      }
    );

    // Clear one-shot triggers after player consumes them
    this.input.fireRocket = false;
    this.input.dropMine = false;
    this.input.triggerEmp = false;

    if (playerResult?.empTriggered) {
      const r2 = playerResult.empRadius * playerResult.empRadius;
      const list = this.enemies.getActiveList();
      for (let i = 0; i < list.length; i++) {
        const en = list[i];
        if (!en.active || en.dying) continue;
        const dx = en.x - this.player.x;
        const dy = en.y - this.player.y;
        if (dx * dx + dy * dy <= r2) {
          en.stunTimer = Math.max(en.stunTimer, playerResult.empStun);
        }
      }
      this.addTrauma(0.3);
    }

    // Spawn queued enemies over time
    this.spawnTimer -= dt;
    const aliveCount = this.enemies.countAlive();
    if (this.spawnTimer <= 0 && aliveCount < 8) {
      if (this.pendingWaveQueue.length > 0) {
        this.spawnEnemyFromQueue();
        this.spawnTimer = 1.65;
      } else if (this.mission.type === MISSION_TYPES.SURVIVE && this.surviveTimer > 2) {
        const types = ['light', 'heavy', 'sniper', 'bomber'];
        const pick = types[Math.floor(this.rng() * Math.min(4, 1 + Math.floor(this.mission.id / 3)))];
        this.spawnEnemyFromQueue(pick);
        this.spawnTimer = Math.max(1.4, 3.0 - this.mission.id * 0.015);
      }
    }

    // Update Enemies
    const objectiveTarget = this.world.base || this.world.convoy || null;
    this.enemies.update(
      dt,
      this.player,
      objectiveTarget,
      this.world,
      this.bullets,
      this.particles,
      this.audio,
      {
        onCallReinforcements: (caller) => {
          if (this.enemies.countAlive() < 12) {
            this.enemies.spawn('light', caller.x + 55, caller.y + 35, this.mission.difficultyScale);
          }
        },
        onBomberExplode: (bx, by, rad, dmg) => {
          this.explodeAt(bx, by, rad, dmg, true);
        },
        onBossShake: (t) => this.addTrauma(t),
      }
    );

    // Update Allied Convoy (escort mission)
    if (this.world.convoy && this.world.convoy.hp > 0) {
      const c = this.world.convoy;
      const distPlayer = Math.hypot(this.player.x - c.x, this.player.y - c.y);
      const dx = c.targetX - c.x;
      const dy = c.targetY - c.y;
      const distGoal = Math.hypot(dx, dy);
      if (distGoal > 18 && distPlayer < 380) {
        c.angle = Math.atan2(dy, dx);
        const stepSpd = c.speed;
        this.world.moveCircle(c, Math.cos(c.angle) * stepSpd * dt, Math.sin(c.angle) * stepSpd * dt);
      }
    }

    // Update Bullets & Collisions
    this.bullets.update(dt, this.enemies.getActiveList(), this.particles);
    this.resolveBulletCollisions();

    // Update Pickups
    for (let i = this.world.pickups.length - 1; i >= 0; i--) {
      const pk = this.world.pickups[i];
      pk.life += dt;
      if (Math.hypot(pk.x - this.player.x, pk.y - this.player.y) <= this.player.radius + 20) {
        if (pk.kind === 'coin') {
          this.coinsCollected += pk.value;
          this.particles.emitFloatingText(pk.x, pk.y - 12, `+${pk.value}`, '#fbbf24');
        } else if (pk.kind === 'heal') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + pk.value);
          this.particles.emitFloatingText(pk.x, pk.y - 12, `+${pk.value} HP`, '#4ade80');
        } else if (pk.kind === 'shield') {
          this.player.shield = this.player.shield + pk.value;
          this.particles.emitFloatingText(pk.x, pk.y - 12, `+${pk.value} SHD`, '#38bdf8');
        }
        this.audio?.playPickup();
        this.world.pickups.splice(i, 1);
      }
    }

    // Update Obstacle flash timers
    for (let i = 0; i < this.world.obstacles.length; i++) {
      if (this.world.obstacles[i].hitFlash > 0) {
        this.world.obstacles[i].hitFlash = Math.max(0, this.world.obstacles[i].hitFlash - dt);
      }
    }

    // Update Particles
    this.particles.update(dt);

    // Smooth camera follow with slight lookahead
    const lookX = this.player.x + Math.cos(this.player.turretAngle) * 42;
    const lookY = this.player.y + Math.sin(this.player.turretAngle) * 42;
    const targetCamX = Math.max(0, Math.min(this.world.width - this.viewW, lookX - this.viewW * 0.5));
    const targetCamY = Math.max(0, Math.min(this.world.height - this.viewH, lookY - this.viewH * 0.5));
    const smooth = 1 - Math.exp(-8.5 * dt);
    this.cameraX += (targetCamX - this.cameraX) * smooth;
    this.cameraY += (targetCamY - this.cameraY) * smooth;

    // Check Mission Win / Loss conditions
    this.checkMissionOutcome(dt);

    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.08) {
      this.hudAccumulator = 0;
      this.pushHudUpdate();
    }

    this.render();
  }

  resolveBulletCollisions() {
    const pool = this.bullets.pool;
    const enemies = this.enemies.getActiveList();

    for (let i = 0; i < pool.length; i++) {
      const b = pool[i];
      if (!b.active) continue;

      // World boundary
      if (b.x < 12 || b.y < 12 || b.x > this.world.width - 12 || b.y > this.world.height - 12) {
        b.active = false;
        this.particles.emitHitSparks(b.x, b.y, '#cbd5e1');
        continue;
      }

      // Mines only check enemy proximity
      if (b.kind === 'mine') {
        if (!b.armed) continue;
        for (let e = 0; e < enemies.length; e++) {
          const en = enemies[e];
          if (!en.active || en.dying) continue;
          if (Math.hypot(en.x - b.x, en.y - b.y) <= en.radius + b.radius + 8) {
            b.active = false;
            this.explodeAt(b.x, b.y, b.splashRadius || 86, b.damage, false);
            break;
          }
        }
        continue;
      }

      // Obstacles
      let hitObs = null;
      for (let o = 0; o < this.world.obstacles.length; o++) {
        const obs = this.world.obstacles[o];
        if (obs.hp <= 0) continue;
        // Shells fly over sandbags if close to shooter? No, sandbags block shells and take damage
        if (b.x + b.radius > obs.x && b.x - b.radius < obs.x + obs.w && b.y + b.radius > obs.y && b.y - b.radius < obs.y + obs.h) {
          hitObs = obs;
          break;
        }
      }
      if (hitObs) {
        b.active = false;
        if (b.splashRadius > 0 && b.owner === 'player') {
          this.explodeAt(b.x, b.y, b.splashRadius, b.damage, false);
        } else {
          this.damageObstacle(hitObs, b.damage);
          this.particles.emitHitSparks(b.x, b.y, '#cbd5e1');
        }
        continue;
      }

      if (b.owner === 'player') {
        for (let e = 0; e < enemies.length; e++) {
          const en = enemies[e];
          if (!en.active || en.dying) continue;
          if (Math.hypot(en.x - b.x, en.y - b.y) <= en.radius + b.radius) {
            if (b.splashRadius > 0) {
              b.active = false;
              this.explodeAt(b.x, b.y, b.splashRadius, b.damage, false);
            } else {
              if (b.pierce > 0) {
                b.pierce -= 1;
              } else {
                b.active = false;
              }
              this.damageDealt += b.damage;
              const killed = this.enemies.damageEnemy(en, b.damage, this.particles, this.audio);
              if (killed) this.handleEnemyKilled(en);
            }
            break;
          }
        }
      } else if (b.owner === 'enemy') {
        if (Math.hypot(this.player.x - b.x, this.player.y - b.y) <= this.player.radius + b.radius) {
          b.active = false;
          const dealt = this.player.takeDamage(b.damage, this.audio);
          this.damageTaken += dealt;
          this.particles.emitHitSparks(b.x, b.y, '#ef4444');
          if (dealt > 0) this.addTrauma(0.24);
          continue;
        }
        if (this.world.base && this.world.base.hp > 0) {
          if (Math.hypot(this.world.base.x - b.x, this.world.base.y - b.y) <= this.world.base.radius + b.radius) {
            b.active = false;
            this.world.base.hp = Math.max(0, this.world.base.hp - b.damage);
            this.particles.emitHitSparks(b.x, b.y, '#f97316');
            continue;
          }
        }
        if (this.world.convoy && this.world.convoy.hp > 0) {
          if (Math.hypot(this.world.convoy.x - b.x, this.world.convoy.y - b.y) <= this.world.convoy.radius + b.radius) {
            b.active = false;
            this.world.convoy.hp = Math.max(0, this.world.convoy.hp - b.damage);
            this.particles.emitHitSparks(b.x, b.y, '#38bdf8');
            continue;
          }
        }
      }
    }
  }

  checkMissionOutcome(dt) {
    // Player death check (Phoenix Core passive extraLife first)
    if (this.player.hp <= 0) {
      if ((this.saveData?.powerUps?.extraLife || 0) > 0) {
        this.saveData.powerUps.extraLife -= 1;
        this.player.hp = Math.round(this.player.maxHp * 0.75);
        this.player.invulnTimer = 3.0;
        this.particles.emitEmpWave(this.player.x, this.player.y, 200);
        this.particles.emitFloatingText(this.player.x, this.player.y - 30, 'PHOENIX REVIVE!', '#a855f7');
        this.audio?.playPickup();
        this.callbacks.onPowerUpUsed?.(this.saveData);
        return;
      }

      this.ended = true;
      this.audio?.setEngineRumble(false, 0);
      this.audio?.playDefeat();
      this.callbacks.onMissionEnd?.({
        won: false,
        reason: 'Your tank was destroyed!',
        mission: this.mission,
        kills: this.kills,
        bossKills: this.bossKills,
        timeElapsed: this.timeElapsed,
        damageDealt: this.damageDealt,
        damageTaken: this.damageTaken,
        canRevive: !this.revivedThisMission,
      });
      return;
    }

    // Objective-failure checks
    if (this.world.base && this.world.base.hp <= 0) {
      this.ended = true;
      this.audio?.playDefeat();
      this.callbacks.onMissionEnd?.({
        won: false,
        reason: 'Command Bunker was destroyed!',
        mission: this.mission,
        kills: this.kills,
        bossKills: this.bossKills,
        timeElapsed: this.timeElapsed,
        damageDealt: this.damageDealt,
        damageTaken: this.damageTaken,
        canRevive: false,
      });
      return;
    }

    if (this.world.convoy && this.world.convoy.hp <= 0) {
      this.ended = true;
      this.audio?.playDefeat();
      this.callbacks.onMissionEnd?.({
        won: false,
        reason: 'Allied Convoy was destroyed!',
        mission: this.mission,
        kills: this.kills,
        bossKills: this.bossKills,
        timeElapsed: this.timeElapsed,
        damageDealt: this.damageDealt,
        damageTaken: this.damageTaken,
        canRevive: false,
      });
      return;
    }

    if (
      this.mission.type !== MISSION_TYPES.SURVIVE &&
      this.timeRemaining <= 0
    ) {
      this.ended = true;
      this.audio?.playDefeat();
      this.callbacks.onMissionEnd?.({
        won: false,
        reason: 'Mission time expired!',
        mission: this.mission,
        kills: this.kills,
        bossKills: this.bossKills,
        timeElapsed: this.timeElapsed,
        damageDealt: this.damageDealt,
        damageTaken: this.damageTaken,
        canRevive: false,
      });
      return;
    }

    // Victory checks per mission type
    const alive = this.enemies.countAlive();
    const queueEmpty = this.pendingWaveQueue.length === 0;
    let won = false;

    if (this.mission.type === MISSION_TYPES.SURVIVE) {
      this.surviveTimer = Math.max(0, this.surviveTimer - dt);
      if (this.surviveTimer <= 0) won = true;
    } else if (this.mission.type === MISSION_TYPES.DEFEND_WAVES) {
      if (alive === 0 && queueEmpty) {
        if (this.currentWave < this.totalWaves) {
          this.currentWave += 1;
          this.prepareWaveEnemies();
          this.particles.emitFloatingText(this.player.x, this.player.y - 36, `WAVE ${this.currentWave}/${this.totalWaves}`, '#fbbf24');
        } else {
          won = true;
        }
      }
    } else if (this.mission.type === MISSION_TYPES.EXTRACT) {
      const ez = this.world.extractionZone;
      if (ez && Math.hypot(this.player.x - ez.x, this.player.y - ez.y) <= ez.radius) {
        ez.progress += dt;
        if (ez.progress >= ez.required) won = true;
      } else if (ez) {
        ez.progress = Math.max(0, ez.progress - dt * 0.5);
      }
    } else if (this.mission.type === MISSION_TYPES.ESCORT) {
      const ez = this.world.extractionZone;
      const cv = this.world.convoy;
      if (ez && cv && Math.hypot(cv.x - ez.x, cv.y - ez.y) <= ez.radius) {
        won = true;
      }
    } else if (this.mission.type === MISSION_TYPES.BOSS) {
      const bossAlive = Boolean(this.enemies.getBoss());
      if (!bossAlive && alive === 0 && queueEmpty) {
        won = true;
      } else if (!bossAlive && this.bossKills > 0) {
        won = true;
      }
    } else {
      // destroy_all, protect_base, timed_elim
      if (alive === 0 && queueEmpty) won = true;
    }

    if (won) {
      this.ended = true;
      this.audio?.setEngineRumble(false, 0);
      this.audio?.playVictory();
      const damageTakenRatio = this.damageTaken / Math.max(1, this.player.maxHp);
      const stars = calculateStarRating(this.mission, {
        won: true,
        timeElapsed: this.timeElapsed,
        damageTakenRatio,
        revived: this.revivedThisMission,
      });
      this.callbacks.onMissionEnd?.({
        won: true,
        mission: this.mission,
        stars,
        kills: this.kills,
        bossKills: this.bossKills,
        timeElapsed: this.timeElapsed,
        damageDealt: this.damageDealt,
        damageTaken: this.damageTaken,
        fullHp: this.player.hp >= this.player.maxHp,
        untouchable: this.damageTaken === 0,
        shotsFired: this.shotsFired,
        cratesDestroyed: this.cratesDestroyed,
        barrelsExploded: this.barrelsExploded,
        powerUpsUsed: this.powerUpsUsed,
        coinsCollected: this.coinsCollected,
        revived: this.revivedThisMission,
      });
    }
  }

  pushHudUpdate() {
    if (!this.callbacks.onHudUpdate) return;
    const boss = this.enemies.getBoss();
    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      shield: Math.ceil(this.player.shield),
      maxShield: this.player.maxShield,
      reloadRatio: 1 - Math.min(1, this.player.cannonCooldown * this.player.fireRate),
      rocketCooldown: this.player.rocketCooldown,
      rocketUnlocked: this.player.rocketLevel > 0,
      mineCooldown: this.player.mineCooldown,
      mineUnlocked: this.player.mineLevel > 0,
      empCooldown: this.player.empCooldown,
      empUnlocked: this.player.empLevel > 0,
      mgUnlocked: this.player.mgLevel > 0,
      kills: this.kills,
      enemiesRemaining: this.enemies.countAlive() + this.pendingWaveQueue.length,
      timeRemaining: Math.ceil(this.timeRemaining),
      surviveTimer: Math.ceil(this.surviveTimer),
      wave: this.currentWave,
      totalWaves: this.totalWaves,
      baseHp: this.world?.base ? Math.ceil(this.world.base.hp) : null,
      baseMaxHp: this.world?.base ? this.world.base.maxHp : null,
      convoyHp: this.world?.convoy ? Math.ceil(this.world.convoy.hp) : null,
      convoyMaxHp: this.world?.convoy ? this.world.convoy.maxHp : null,
      bossName: boss ? boss.bossName : null,
      bossHp: boss ? Math.ceil(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      powerUps: this.saveData?.powerUps || {},
      damageBoost: this.player.damageBoostTimer > 0,
      speedBoost: this.player.speedBoostTimer > 0,
      invuln: this.player.invulnTimer > 0,
    });
  }

  render() {
    if (!this.world) return;
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;

    // Camera trauma shake
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 16;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(-this.cameraX + shakeX, -this.cameraY + shakeY);

    // Terrain checkerboard + subtle tactical grid
    const biome = this.world.biome;
    ctx.fillStyle = biome.groundA;
    ctx.fillRect(0, 0, this.world.width, this.world.height);

    const tile = 120;
    const startCol = Math.max(0, Math.floor(this.cameraX / tile));
    const endCol = Math.min(Math.ceil(this.world.width / tile), Math.ceil((this.cameraX + w) / tile));
    const startRow = Math.max(0, Math.floor(this.cameraY / tile));
    const endRow = Math.min(Math.ceil(this.world.height / tile), Math.ceil((this.cameraY + h) / tile));

    ctx.fillStyle = biome.groundB;
    for (let r = startRow; r < endRow; r++) {
      for (let c = startCol; c < endCol; c++) {
        if ((r + c) % 2 === 0) {
          ctx.fillRect(c * tile, r * tile, tile, tile);
        }
      }
    }

    ctx.strokeStyle = biome.gridLine;
    ctx.lineWidth = 1;
    for (let c = startCol; c <= endCol; c++) {
      ctx.beginPath();
      ctx.moveTo(c * tile, startRow * tile);
      ctx.lineTo(c * tile, endRow * tile);
      ctx.stroke();
    }
    for (let r = startRow; r <= endRow; r++) {
      ctx.beginPath();
      ctx.moveTo(startCol * tile, r * tile);
      ctx.lineTo(endCol * tile, r * tile);
      ctx.stroke();
    }

    // Perimeter fortified border
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, this.world.width - 24, this.world.height - 24);
    ctx.strokeStyle = biome.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, this.world.width - 48, this.world.height - 48);

    // Tank track marks beneath actors
    this.particles.renderTracks(ctx);

    // Extraction zone
    if (this.world.extractionZone) {
      const ez = this.world.extractionZone;
      ctx.save();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ez.x, ez.y, ez.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (ez.progress > 0) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(ez.x, ez.y, ez.radius - 8, -Math.PI / 2, -Math.PI / 2 + (ez.progress / ez.required) * Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#bbf7d0';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EXTRACT ZONE', ez.x, ez.y + 4);
      ctx.restore();
    }

    // Command Bunker (Protect Base)
    if (this.world.base) {
      const b = this.world.base;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-16, -16, 32, 32);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BASE', 0, 4);
      ctx.restore();
    }

    // Allied Convoy Tank (Escort)
    if (this.world.convoy && this.world.convoy.hp > 0) {
      const c = this.world.convoy;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.fillRect(-20, -14, 40, 28);
      ctx.strokeRect(-20, -14, 40, 28);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(6, -6, 10, 12);
      ctx.restore();
    }

    // Obstacles
    for (let i = 0; i < this.world.obstacles.length; i++) {
      const o = this.world.obstacles[i];
      if (o.hp <= 0) continue;
      if (o.x + o.w < this.cameraX - 40 || o.x > this.cameraX + w + 40) continue;
      if (o.y + o.h < this.cameraY - 40 || o.y > this.cameraY + h + 40) continue;

      ctx.save();
      if (o.kind === 'rock') {
        ctx.fillStyle = biome.rockColor;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y, o.w, o.h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(o.x + 8, o.y + 7, o.w - 20, 8);
      } else if (o.kind === 'building') {
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = '#334155';
        ctx.fillRect(o.x + 8, o.y + 8, o.w - 16, o.h - 16);
      } else if (o.kind === 'sandbag') {
        ctx.fillStyle = o.hitFlash > 0 ? '#ffffff' : '#a88b5a';
        ctx.strokeStyle = '#5c4928';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y, o.w, o.h, 6);
        ctx.fill();
        ctx.stroke();
      } else if (o.kind === 'crate') {
        ctx.fillStyle = o.hitFlash > 0 ? '#ffffff' : '#925a2b';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x + o.w, o.y + o.h);
        ctx.moveTo(o.x + o.w, o.y);
        ctx.lineTo(o.x, o.y + o.h);
        ctx.stroke();
      } else if (o.kind === 'barrel') {
        const cx = o.x + o.w * 0.5;
        const cy = o.y + o.h * 0.5;
        ctx.fillStyle = o.hitFlash > 0 ? '#ffffff' : '#dc2626';
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, o.w * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pickups
    for (let i = 0; i < this.world.pickups.length; i++) {
      const pk = this.world.pickups[i];
      const bob = Math.sin(pk.life * 6) * 3;
      ctx.save();
      ctx.translate(pk.x, pk.y + bob);
      ctx.fillStyle = pk.kind === 'coin' ? '#fbbf24' : pk.kind === 'heal' ? '#22c55e' : '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pk.kind === 'coin' ? '$' : pk.kind === 'heal' ? '+' : 'S', 0, 4);
      ctx.restore();
    }

    // Projectiles, Enemies, Player, Particles
    this.bullets.render(ctx);
    this.enemies.render(ctx);
    this.player.render(ctx);
    this.particles.render(ctx);

    ctx.restore();

    // Critical low-HP peripheral vignette
    if (this.player.hp > 0 && this.player.hp < this.player.maxHp * 0.28) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Compact Tactical Minimap (top-right safe corner below top bar)
    this.renderMinimap(ctx, w);
  }

  renderMinimap(ctx, viewW) {
    const mw = viewW < 640 ? 96 : 122;
    const mh = Math.round((this.world.height / this.world.width) * mw);
    const mx = viewW - mw - 12;
    const my = 60;
    const sx = mw / this.world.width;
    const sy = mh / this.world.height;

    ctx.save();
    ctx.fillStyle = 'rgba(11, 17, 24, 0.78)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeRect(mx, my, mw, mh);

    // Obstacles
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    for (let i = 0; i < this.world.obstacles.length; i++) {
      const o = this.world.obstacles[i];
      if (o.hp <= 0) continue;
      ctx.fillRect(mx + o.x * sx, my + o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy));
    }

    // Extraction / Base / Convoy
    if (this.world.extractionZone) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(mx + this.world.extractionZone.x * sx, my + this.world.extractionZone.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.world.base) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(mx + this.world.base.x * sx - 3, my + this.world.base.y * sy - 3, 6, 6);
    }
    if (this.world.convoy && this.world.convoy.hp > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(mx + this.world.convoy.x * sx, my + this.world.convoy.y * sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    const list = this.enemies.getActiveList();
    for (let i = 0; i < list.length; i++) {
      const en = list[i];
      if (!en.active || en.dying) continue;
      ctx.fillStyle = en.isBoss ? '#f43f5e' : '#ef4444';
      ctx.beginPath();
      ctx.arc(mx + en.x * sx, my + en.y * sy, en.isBoss ? 4.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(mx + this.player.x * sx, my + this.player.y * sy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

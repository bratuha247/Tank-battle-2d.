/**
 * enemy.js — Pooled Enemy AI & Boss system with 5 enemy archetypes,
 * 6 tactical behaviors (patrol, chase, cover, snipe, retreat, reinforce),
 * visible windup telegraphs, and crowd attack tokens.
 */

export const MAX_ENEMIES = 42;

const ARCHETYPES = {
  light: {
    radius: 19,
    hp: 65,
    speed: 148,
    damage: 14,
    fireRate: 1.15,
    bulletSpeed: 460,
    range: 420,
    windupDuration: 0.18,
    color: '#991b1b',
    turretColor: '#b91c1c',
    accent: '#fca5a5',
    score: 25,
  },
  heavy: {
    radius: 25,
    hp: 165,
    speed: 86,
    damage: 28,
    fireRate: 0.68,
    bulletSpeed: 410,
    range: 480,
    windupDuration: 0.42,
    color: '#4b5563',
    turretColor: '#374151',
    accent: '#f59e0b',
    score: 50,
  },
  sniper: {
    radius: 20,
    hp: 85,
    speed: 105,
    damage: 34,
    fireRate: 0.46,
    bulletSpeed: 760,
    range: 700,
    windupDuration: 0.72,
    color: '#312e81',
    turretColor: '#4338ca',
    accent: '#f43f5e',
    score: 45,
  },
  bomber: {
    radius: 20,
    hp: 75,
    speed: 168,
    damage: 46,
    fireRate: 0,
    bulletSpeed: 0,
    range: 56,
    windupDuration: 0.45,
    color: '#c2410c',
    turretColor: '#ea580c',
    accent: '#fde047',
    score: 40,
  },
};

function lerpAngle(current, target, maxStep) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

export class EnemyPool {
  constructor(capacity = MAX_ENEMIES) {
    this.capacity = capacity;
    this.pool = Array.from({ length: capacity }, (_, id) => ({
      id,
      active: false,
      dying: false,
      deathTimer: 0,
      type: 'light', // 'light' | 'heavy' | 'sniper' | 'bomber' | 'boss'
      aiState: 'patrol', // 'patrol' | 'chase' | 'cover' | 'snipe' | 'retreat' | 'reinforce'
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 20,
      bodyAngle: 0,
      turretAngle: 0,
      hp: 100,
      maxHp: 100,
      speed: 120,
      damage: 15,
      fireRate: 1,
      bulletSpeed: 420,
      range: 420,
      fireCooldown: 1,
      windupTimer: 0,
      windupDuration: 0.25,
      isWindingUp: false,
      stunTimer: 0,
      hitFlash: 0,
      recoil: 0,
      strafeDir: 1,
      patrolAngle: 0,
      patrolTimer: 0,
      trackAccum: 0,
      calledReinforcements: false,
      // Visuals
      color: '#991b1b',
      turretColor: '#b91c1c',
      accent: '#fca5a5',
      // Boss extras
      isBoss: false,
      bossName: '',
      bossPattern: 'spread',
      bossPhaseTimer: 0,
      bossShieldTimer: 0,
      scale: 1,
    }));
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i].active = false;
      this.pool[i].dying = false;
    }
  }

  getActiveList() {
    return this.pool;
  }

  countAlive() {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.pool[i].active && !this.pool[i].dying) n += 1;
    }
    return n;
  }

  getBoss() {
    for (let i = 0; i < this.capacity; i++) {
      const e = this.pool[i];
      if (e.active && !e.dying && e.isBoss) return e;
    }
    return null;
  }

  spawn(type, x, y, diffScale = 1, bossConfig = null) {
    let slot = null;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.pool[i].active) {
        slot = this.pool[i];
        break;
      }
    }
    if (!slot) return null;

    const isBoss = type === 'boss' && bossConfig;
    const arch = isBoss ? ARCHETYPES.heavy : ARCHETYPES[type] || ARCHETYPES.light;
    const scale = isBoss ? bossConfig.scale || 1.75 : 1;

    slot.active = true;
    slot.dying = false;
    slot.deathTimer = 0;
    slot.type = type;
    slot.aiState = 'chase';
    slot.x = x;
    slot.y = y;
    slot.vx = 0;
    slot.vy = 0;
    slot.scale = scale;
    slot.radius = Math.round(arch.radius * (isBoss ? scale * 0.85 : 1));
    slot.bodyAngle = Math.random() * Math.PI * 2;
    slot.turretAngle = slot.bodyAngle;

    slot.maxHp = isBoss
      ? Math.round(bossConfig.hp)
      : Math.round(arch.hp * (0.88 + diffScale * 0.24));
    slot.hp = slot.maxHp;
    slot.speed = isBoss ? bossConfig.speed : Math.round(arch.speed * Math.min(1.35, 0.94 + diffScale * 0.04));
    slot.damage = isBoss ? bossConfig.damage : Math.round(arch.damage * (0.85 + diffScale * 0.16));
    slot.fireRate = isBoss ? 0.95 : arch.fireRate;
    slot.bulletSpeed = isBoss ? 470 : arch.bulletSpeed;
    slot.range = isBoss ? 680 : arch.range;
    slot.windupDuration = isBoss ? 0.45 : arch.windupDuration;
    slot.fireCooldown = 0.7 + Math.random() * 1.1;
    slot.windupTimer = 0;
    slot.isWindingUp = false;
    slot.stunTimer = 0;
    slot.hitFlash = 0;
    slot.recoil = 0;
    slot.strafeDir = Math.random() < 0.5 ? -1 : 1;
    slot.patrolAngle = Math.random() * Math.PI * 2;
    slot.patrolTimer = 1 + Math.random() * 2;
    slot.trackAccum = 0;
    slot.calledReinforcements = false;

    slot.color = isBoss ? bossConfig.color : arch.color;
    slot.turretColor = isBoss ? bossConfig.color : arch.turretColor;
    slot.accent = isBoss ? bossConfig.accent : arch.accent;

    slot.isBoss = Boolean(isBoss);
    slot.bossName = isBoss ? bossConfig.name : '';
    slot.bossPattern = isBoss ? bossConfig.pattern : '';
    slot.bossPhaseTimer = 2.5;
    slot.bossShieldTimer = 0;

    return slot;
  }

  damageEnemy(enemy, amount, particles, audio) {
    if (!enemy || !enemy.active || enemy.dying) return false;
    const dmg = enemy.bossShieldTimer > 0 ? Math.round(amount * 0.35) : amount;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.07;

    if (particles) {
      particles.emitHitSparks(enemy.x, enemy.y, enemy.bossShieldTimer > 0 ? '#38bdf8' : '#fde047');
    }
    if (audio) {
      audio.playHitMetal();
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dying = true;
      enemy.deathTimer = 0.28;
      enemy.isWindingUp = false;
      if (particles) {
        particles.emitExplosion(enemy.x, enemy.y, enemy.isBoss ? 2.1 : 1.05);
      }
      if (audio) {
        audio.playExplosion(enemy.isBoss ? 1.8 : 1.0);
      }
      return true;
    }
    return false;
  }

  update(dt, player, targetEntity, world, bullets, particles, audio, callbacks) {
    let activeAttackers = 0;
    const maxConcurrentAttackers = 4;

    for (let i = 0; i < this.capacity; i++) {
      const e = this.pool[i];
      if (!e.active) continue;

      if (e.dying) {
        e.deathTimer -= dt;
        if (e.deathTimer <= 0) {
          e.active = false;
          e.dying = false;
        }
        continue;
      }

      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.recoil = Math.max(0, e.recoil - dt * 20);
      e.bossShieldTimer = Math.max(0, e.bossShieldTimer - dt);

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.isWindingUp = false;
        continue;
      }

      // Target either base/convoy (if protect_base / escort sometimes) or player
      const primaryTarget =
        targetEntity && Math.hypot(targetEntity.x - e.x, targetEntity.y - e.y) < 340
          ? targetEntity
          : player;

      const dx = primaryTarget.x - e.x;
      const dy = primaryTarget.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const angleToTarget = Math.atan2(dy, dx);

      // Determine AI state
      if (e.type === 'bomber') {
        e.aiState = dist < 56 ? 'windup' : 'chase';
      } else if (e.isBoss) {
        e.aiState = 'chase';
      } else if (e.hp < e.maxHp * 0.28 && e.type !== 'heavy') {
        e.aiState = 'retreat';
      } else if (e.type === 'heavy' && !e.calledReinforcements && e.hp < e.maxHp * 0.45) {
        e.calledReinforcements = true;
        e.aiState = 'reinforce';
        if (callbacks?.onCallReinforcements) {
          callbacks.onCallReinforcements(e);
        }
        if (particles) {
          particles.emitFloatingText(e.x, e.y - 24, 'REINFORCEMENTS!', '#fb923c');
        }
      } else if (e.type === 'sniper') {
        e.aiState = dist < 240 ? 'retreat' : dist <= e.range ? 'snipe' : 'chase';
      } else if (dist > e.range * 1.15) {
        e.aiState = dist > 720 ? 'patrol' : 'chase';
      } else {
        e.aiState = 'cover';
      }

      // Movement policy per AI state
      let moveAngle = e.bodyAngle;
      let moveFactor = 1;

      if (e.aiState === 'patrol') {
        e.patrolTimer -= dt;
        if (e.patrolTimer <= 0) {
          e.patrolTimer = 1.6 + Math.random() * 2;
          e.patrolAngle += (Math.random() - 0.5) * 1.8;
        }
        moveAngle = e.patrolAngle;
        moveFactor = 0.55;
      } else if (e.aiState === 'chase') {
        moveAngle = angleToTarget + (e.type === 'light' ? e.strafeDir * 0.38 : 0);
        if (e.isBoss && dist < 260) moveFactor = 0.35;
      } else if (e.aiState === 'cover') {
        // Strafe perpendicular to target to dodge incoming shells
        moveAngle = angleToTarget + e.strafeDir * (Math.PI * 0.5);
        moveFactor = 0.72;
        if (Math.random() < dt * 0.45) e.strafeDir *= -1;
      } else if (e.aiState === 'snipe') {
        moveFactor = 0.12;
        moveAngle = angleToTarget;
      } else if (e.aiState === 'retreat') {
        moveAngle = angleToTarget + Math.PI + e.strafeDir * 0.35;
        moveFactor = 0.92;
      } else if (e.aiState === 'windup') {
        moveFactor = 0.25;
      }

      if (e.isWindingUp && e.type === 'sniper') {
        moveFactor = 0; // Snipers plant treads while aiming laser
      }

      e.bodyAngle = lerpAngle(e.bodyAngle, moveAngle, 7 * dt);
      e.turretAngle = lerpAngle(e.turretAngle, angleToTarget, (e.type === 'sniper' ? 5 : 8) * dt);

      const vx = Math.cos(e.bodyAngle) * e.speed * moveFactor;
      const vy = Math.sin(e.bodyAngle) * e.speed * moveFactor;
      const moved = world.moveCircle(e, vx * dt, vy * dt);
      if (!moved && e.aiState === 'cover') {
        e.strafeDir *= -1;
      }

      const stepDist = Math.hypot(vx * dt, vy * dt);
      e.trackAccum += stepDist;
      if (e.trackAccum >= 18) {
        e.trackAccum = 0;
        particles?.emitTrackMark(e.x, e.y, e.bodyAngle);
      }

      // Bomber detonation telegraph
      if (e.type === 'bomber') {
        if (dist < 68 && !e.isWindingUp) {
          e.isWindingUp = true;
          e.windupTimer = e.windupDuration;
        }
        if (e.isWindingUp) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            // Detonate!
            e.active = false;
            particles?.emitExplosion(e.x, e.y, 1.4);
            audio?.playExplosion(1.3);
            if (callbacks?.onBomberExplode) {
              callbacks.onBomberExplode(e.x, e.y, 95, e.damage);
            }
          }
        }
        continue;
      }

      // Attack / Telegraph / Boss patterns
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);

      if (e.isWindingUp) {
        activeAttackers += 1;
        e.windupTimer -= dt;
        if (e.windupTimer <= 0) {
          e.isWindingUp = false;
          e.fireCooldown = 1 / e.fireRate + Math.random() * 0.35;
          this.fireEnemyWeapon(e, bullets, particles, audio, callbacks);
        }
      } else if (
        dist <= e.range &&
        e.fireCooldown <= 0 &&
        activeAttackers < maxConcurrentAttackers &&
        world.hasLineOfSight(e.x, e.y, primaryTarget.x, primaryTarget.y)
      ) {
        e.isWindingUp = true;
        e.windupTimer = e.windupDuration;
        activeAttackers += 1;
      }

      // Boss special phases
      if (e.isBoss) {
        e.bossPhaseTimer -= dt;
        if (e.bossPhaseTimer <= 0) {
          e.bossPhaseTimer = 4.6;
          this.triggerBossSpecial(e, bullets, particles, audio, callbacks);
        }
      }
    }
  }

  fireEnemyWeapon(e, bullets, particles, audio, callbacks) {
    e.recoil = 6;
    const muzzleX = e.x + Math.cos(e.turretAngle) * (e.radius + 10);
    const muzzleY = e.y + Math.sin(e.turretAngle) * (e.radius + 10);

    if (e.isBoss && (e.bossPattern === 'spread' || e.bossPattern === 'spread_rail' || e.bossPattern === 'omega_all')) {
      for (let k = -1; k <= 1; k++) {
        bullets.spawn({
          owner: 'enemy',
          kind: 'boss_orb',
          x: muzzleX,
          y: muzzleY,
          angle: e.turretAngle + k * 0.22,
          speed: e.bulletSpeed,
          radius: 7,
          damage: e.damage,
          maxLife: 2.3,
          color: e.accent,
        });
      }
    } else {
      bullets.spawn({
        owner: 'enemy',
        kind: e.type === 'sniper' ? 'sniper' : 'shell',
        x: muzzleX,
        y: muzzleY,
        angle: e.turretAngle,
        speed: e.bulletSpeed,
        radius: e.type === 'heavy' ? 6.5 : 4.8,
        damage: e.damage,
        maxLife: e.type === 'sniper' ? 2.0 : 1.75,
        color: e.type === 'sniper' ? '#ef4444' : '#fb923c',
      });
    }

    particles?.emitMuzzleFlash(muzzleX, muzzleY, e.turretAngle, e.accent);
    audio?.playCannon(e.isBoss ? 0.72 : 1.15);
    if (callbacks?.onBossShake && e.isBoss) {
      callbacks.onBossShake(0.18);
    }
  }

  triggerBossSpecial(e, bullets, particles, audio, callbacks) {
    if (e.bossPattern === 'mortar_ring' || e.bossPattern === 'omega_all') {
      const count = 10;
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + Math.random() * 0.1;
        bullets.spawn({
          owner: 'enemy',
          kind: 'boss_orb',
          x: e.x + Math.cos(ang) * 26,
          y: e.y + Math.sin(ang) * 26,
          angle: ang,
          speed: 310,
          radius: 7.5,
          damage: Math.round(e.damage * 0.8),
          maxLife: 2.6,
          color: e.accent,
        });
      }
      particles?.emitMuzzleFlash(e.x, e.y, e.turretAngle, e.accent);
      audio?.playBossWarning();
    } else if (e.bossPattern === 'summon_shield') {
      e.bossShieldTimer = 3.2;
      if (callbacks?.onCallReinforcements) {
        callbacks.onCallReinforcements(e);
      }
      particles?.emitFloatingText(e.x, e.y - 36, 'AEGIS SHIELD!', '#38bdf8');
    } else if (e.bossPattern === 'burst_charge' || e.bossPattern === 'laser_sweep') {
      for (let k = -2; k <= 2; k++) {
        bullets.spawn({
          owner: 'enemy',
          kind: 'sniper',
          x: e.x + Math.cos(e.turretAngle) * 28,
          y: e.y + Math.sin(e.turretAngle) * 28,
          angle: e.turretAngle + k * 0.14,
          speed: 580,
          radius: 6,
          damage: Math.round(e.damage * 0.85),
          maxLife: 2.0,
          color: '#f43f5e',
        });
      }
      audio?.playCannon(0.68);
    }
  }

  render(ctx) {
    for (let i = 0; i < this.capacity; i++) {
      const e = this.pool[i];
      if (!e.active) continue;

      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.dying) {
        ctx.globalAlpha = Math.max(0, e.deathTimer / 0.28);
      }

      // Telegraph visuals before shot / detonation
      if (e.isWindingUp) {
        if (e.type === 'sniper') {
          ctx.save();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(e.turretAngle) * 520, Math.sin(e.turretAngle) * 520);
          ctx.stroke();
          ctx.restore();
        } else if (e.type === 'bomber') {
          const pulse = 0.4 + 0.6 * Math.abs(Math.sin(e.windupTimer * 18));
          ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 56, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 7, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Boss shield ring
      if (e.bossShieldTimer > 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Stun indicator
      if (e.stunTimer > 0) {
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const s = e.isBoss ? e.scale * 0.85 : e.type === 'heavy' ? 1.18 : e.type === 'light' ? 0.88 : 1;
      ctx.save();
      ctx.scale(s, s);

      // Body
      ctx.save();
      ctx.rotate(e.bodyAngle);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(-18, -15, 40, 34);

      ctx.fillStyle = '#18181b';
      ctx.fillRect(-20, -17, 40, 7);
      ctx.fillRect(-20, 10, 40, 7);

      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-17, -12, 34, 24, 3);
      ctx.fill();
      ctx.stroke();

      // Bomber hazard stripes
      if (e.type === 'bomber') {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-6, -9, 12, 18);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-2, -9, 4, 18);
      }
      ctx.restore();

      // Turret
      ctx.save();
      ctx.rotate(e.turretAngle);
      const rx = -e.recoil;
      if (e.type !== 'bomber') {
        ctx.fillStyle = '#1e293b';
        const barrelLen = e.type === 'sniper' ? 32 : 24;
        const barrelW = e.type === 'heavy' || e.isBoss ? 7 : 5;
        ctx.fillRect(6 + rx, -barrelW / 2, barrelLen, barrelW);
      }
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.turretColor;
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx * 0.4, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = e.accent;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // Overhead mini HP bar when damaged
      if (!e.dying && e.hp < e.maxHp && !e.isBoss) {
        const bw = 36;
        const pct = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(-bw / 2, -e.radius - 12, bw, 5);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-bw / 2 + 1, -e.radius - 11, (bw - 2) * pct, 3);
      }

      ctx.restore();
    }
  }
}

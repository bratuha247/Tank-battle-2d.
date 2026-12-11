/**
 * player.js — Player tank state, movement, turret aiming, weapons, abilities, and Canvas renderer.
 */

import { getSkinById, getTankEffectiveStats } from './shop.js';

function lerpAngle(current, target, maxStep) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

export class PlayerTank {
  constructor() {
    this.reset(260, 260, null);
  }

  reset(x, y, saveData) {
    const eff = getTankEffectiveStats(saveData);
    const skin = getSkinById(saveData?.equippedSkin);

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 22;
    this.bodyAngle = 0;
    this.turretAngle = 0;

    this.tankDef = eff.tank;
    this.hullColor = skin.hull || eff.tank.color;
    this.turretColor = skin.turret || eff.tank.turretColor;
    this.accentColor = skin.stripe || eff.tank.accent;
    this.barrels = eff.barrels;
    this.barrelIndex = 0;

    this.speed = eff.speed;
    this.maxHp = eff.maxHp;
    this.hp = eff.maxHp;
    this.maxShield = eff.maxShield;
    this.shield = eff.maxShield;
    this.shieldRegenDelay = 0;
    this.autoRepairPerSec = eff.autoRepairPerSec;
    this.armor = eff.armor;

    this.damage = eff.damage;
    this.fireRate = eff.fireRate;
    this.bulletSpeed = eff.bulletSpeed;
    this.splashRadius = eff.splashRadius;

    this.mgLevel = eff.mgLevel;
    this.rocketLevel = eff.rocketLevel;
    this.mineLevel = eff.mineLevel;
    this.empLevel = eff.empLevel;

    // Cooldowns & timers
    this.cannonCooldown = 0;
    this.mgCooldown = 0;
    this.rocketCooldown = 0;
    this.rocketMaxCooldown = Math.max(2.6, 5.2 - this.rocketLevel * 0.8);
    this.mineCooldown = 0;
    this.mineMaxCooldown = Math.max(3.5, 6.5 - this.mineLevel * 0.9);
    this.empCooldown = 0;
    this.empMaxCooldown = Math.max(6.0, 11.0 - this.empLevel * 1.4);

    this.recoil = 0;
    this.hitFlash = 0;
    this.trackAccum = 0;
    this.dustAccum = 0;
    this.lastDamageTime = 99;

    // Temporary combat buffs
    this.invulnTimer = 0;
    this.damageBoostTimer = 0;
    this.speedBoostTimer = 0;
  }

  reviveAtCurrentPosition() {
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.invulnTimer = 3.0;
    this.hitFlash = 0;
    this.cannonCooldown = 0;
  }

  getDamageMultiplier() {
    return this.damageBoostTimer > 0 ? 2.0 : 1.0;
  }

  getSpeedMultiplier() {
    return this.speedBoostTimer > 0 ? 1.4 : 1.0;
  }

  getFireRateMultiplier() {
    return this.speedBoostTimer > 0 ? 1.35 : 1.0;
  }

  takeDamage(rawAmount, audio) {
    if (this.invulnTimer > 0) return 0;
    const mitigated = Math.max(1, Math.round(rawAmount * (1 - this.armor)));
    let remaining = mitigated;

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
      this.shieldRegenDelay = 3.5;
      if (absorbed > 0 && audio) audio.playShieldHit();
    }

    if (remaining > 0) {
      this.hp = Math.max(0, this.hp - remaining);
      this.hitFlash = 0.08;
      this.lastDamageTime = 0;
      this.shieldRegenDelay = 4.0;
      if (audio) audio.playHitMetal();
    }
    return remaining;
  }

  update(dt, input, world, bullets, particles, audio, onShotFired) {
    this.cannonCooldown = Math.max(0, this.cannonCooldown - dt);
    this.mgCooldown = Math.max(0, this.mgCooldown - dt);
    this.rocketCooldown = Math.max(0, this.rocketCooldown - dt);
    this.mineCooldown = Math.max(0, this.mineCooldown - dt);
    this.empCooldown = Math.max(0, this.empCooldown - dt);
    this.recoil = Math.max(0, this.recoil - dt * 28);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.damageBoostTimer = Math.max(0, this.damageBoostTimer - dt);
    this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    this.lastDamageTime += dt;

    // Shield regen & nanite auto-repair
    if (this.maxShield > 0) {
      if (this.shieldRegenDelay > 0) {
        this.shieldRegenDelay -= dt;
      } else if (this.shield < this.maxShield) {
        this.shield = Math.min(this.maxShield, this.shield + (10 + this.maxShield * 0.14) * dt);
      }
    }
    if (this.autoRepairPerSec > 0 && this.lastDamageTime > 3.2 && this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.autoRepairPerSec * dt);
    }

    // Movement vector from keyboard OR virtual joystick
    let mx = input.moveX || 0;
    let my = input.moveY || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const moveSpd = this.speed * this.getSpeedMultiplier();
    this.vx = mx * moveSpd;
    this.vy = my * moveSpd;

    if (mag > 0.08) {
      const targetBodyAngle = Math.atan2(my, mx);
      this.bodyAngle = lerpAngle(this.bodyAngle, targetBodyAngle, 10 * dt);
    }

    // Apply movement with obstacle collision slide
    world.moveCircle(this, this.vx * dt, this.vy * dt);

    // Distance-synced track marks & dust
    const stepDist = Math.hypot(this.vx * dt, this.vy * dt);
    if (stepDist > 0.2) {
      this.trackAccum += stepDist;
      this.dustAccum += stepDist;
      if (this.trackAccum >= 13) {
        this.trackAccum = 0;
        particles.emitTrackMark(this.x, this.y, this.bodyAngle);
      }
      if (this.dustAccum >= 22) {
        this.dustAccum = 0;
        particles.emitTreadDust(this.x, this.y, this.bodyAngle);
      }
    }

    if (audio) {
      audio.setEngineRumble(true, Math.min(1, mag));
    }

    // Aiming turret: mouse aim if pointer moved recently, otherwise auto-aim nearest enemy in view or face movement
    if (input.hasAimTarget) {
      const desired = Math.atan2(input.aimWorldY - this.y, input.aimWorldX - this.x);
      this.turretAngle = lerpAngle(this.turretAngle, desired, 14 * dt);
    } else if (input.autoAimAngle !== null && input.autoAimAngle !== undefined) {
      this.turretAngle = lerpAngle(this.turretAngle, input.autoAimAngle, 12 * dt);
    } else if (mag > 0.12) {
      this.turretAngle = lerpAngle(this.turretAngle, this.bodyAngle, 9 * dt);
    }

    // Primary Cannon fire
    const cannonInterval = 1 / (this.fireRate * this.getFireRateMultiplier());
    if (input.firePrimary && this.cannonCooldown <= 0) {
      this.cannonCooldown = cannonInterval;
      this.recoil = 7.5;
      const lateralOffset = this.barrels === 2 ? (this.barrelIndex === 0 ? -6 : 6) : 0;
      this.barrelIndex = (this.barrelIndex + 1) % 2;

      const perpX = -Math.sin(this.turretAngle) * lateralOffset;
      const perpY = Math.cos(this.turretAngle) * lateralOffset;
      const muzzleX = this.x + Math.cos(this.turretAngle) * 28 + perpX;
      const muzzleY = this.y + Math.sin(this.turretAngle) * 28 + perpY;

      bullets.spawn({
        owner: 'player',
        kind: 'shell',
        x: muzzleX,
        y: muzzleY,
        angle: this.turretAngle,
        speed: this.bulletSpeed,
        radius: 5.5,
        damage: Math.round(this.damage * this.getDamageMultiplier()),
        splashRadius: this.splashRadius,
        maxLife: 1.75,
        color: this.damageBoostTimer > 0 ? '#f97316' : '#fde047',
        pierce: this.tankDef.id === 'viper_sniper' ? 1 : 0,
      });

      particles.emitMuzzleFlash(muzzleX, muzzleY, this.turretAngle, this.accentColor);
      if (audio) audio.playCannon(this.barrels === 2 ? 1.1 : 1.0);
      if (onShotFired) onShotFired();
    }

    // Coaxial Machine Gun (available when upgraded >= 1, fires when holding MG or primary if upgraded)
    if (this.mgLevel > 0 && (input.fireMg || input.firePrimary) && this.mgCooldown <= 0) {
      const mgRate = 6.5 + this.mgLevel * 1.4;
      this.mgCooldown = 1 / (mgRate * this.getFireRateMultiplier());
      const spread = (Math.random() - 0.5) * 0.08;
      const muzzleX = this.x + Math.cos(this.turretAngle) * 24;
      const muzzleY = this.y + Math.sin(this.turretAngle) * 24;
      bullets.spawn({
        owner: 'player',
        kind: 'mg',
        x: muzzleX,
        y: muzzleY,
        angle: this.turretAngle + spread,
        speed: 820,
        radius: 3,
        damage: Math.round((6 + this.mgLevel * 3) * this.getDamageMultiplier()),
        maxLife: 0.95,
        color: '#fef08a',
      });
      if (input.fireMg && audio) {
        audio.playMachineGun();
      }
    }

    // Homing Rocket
    if (this.rocketLevel > 0 && input.fireRocket && this.rocketCooldown <= 0) {
      this.rocketCooldown = this.rocketMaxCooldown;
      const muzzleX = this.x + Math.cos(this.turretAngle) * 22;
      const muzzleY = this.y + Math.sin(this.turretAngle) * 22;
      const count = this.rocketLevel >= 3 ? 2 : 1;
      for (let r = 0; r < count; r++) {
        const offsetAng = count === 2 ? (r === 0 ? -0.18 : 0.18) : 0;
        bullets.spawn({
          owner: 'player',
          kind: 'rocket',
          x: muzzleX,
          y: muzzleY,
          angle: this.turretAngle + offsetAng,
          speed: 440,
          radius: 7,
          damage: Math.round((75 + this.rocketLevel * 32) * this.getDamageMultiplier()),
          splashRadius: 66,
          maxLife: 2.6,
          color: '#f97316',
        });
      }
      particles.emitMuzzleFlash(muzzleX, muzzleY, this.turretAngle, '#fb923c');
      if (audio) audio.playRocket();
    }

    // Proximity Landmine
    if (this.mineLevel > 0 && input.dropMine && this.mineCooldown <= 0) {
      this.mineCooldown = this.mineMaxCooldown;
      const dropX = this.x - Math.cos(this.bodyAngle) * 18;
      const dropY = this.y - Math.sin(this.bodyAngle) * 18;
      bullets.spawn({
        owner: 'player',
        kind: 'mine',
        x: dropX,
        y: dropY,
        angle: 0,
        speed: 0,
        radius: 14,
        damage: Math.round((95 + this.mineLevel * 38) * this.getDamageMultiplier()),
        splashRadius: 86,
        maxLife: 25,
        color: '#ef4444',
      });
      if (audio) audio.playMinePlace();
    }

    // EMP Pulse
    if (this.empLevel > 0 && input.triggerEmp && this.empCooldown <= 0) {
      this.empCooldown = this.empMaxCooldown;
      const radius = 200 + this.empLevel * 35;
      bullets.clearEnemyProjectilesNear(this.x, this.y, radius);
      particles.emitEmpWave(this.x, this.y, radius);
      if (audio) audio.playEmp();
      return { empTriggered: true, empRadius: radius, empStun: 2.2 + this.empLevel * 0.6 };
    }

    return null;
  }

  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Invulnerability / Shield aura
    if (this.invulnTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (this.shield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Soft ground shadow
    ctx.save();
    ctx.rotate(this.bodyAngle);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-20, -17, 44, 38);

    // Tank treads
    ctx.fillStyle = '#181c20';
    ctx.fillRect(-22, -19, 44, 8);
    ctx.fillRect(-22, 11, 44, 8);
    ctx.fillStyle = '#2d353e';
    for (let t = -18; t <= 16; t += 7) {
      ctx.fillRect(t, -19, 3, 8);
      ctx.fillRect(t, 11, 3, 8);
    }

    // Hull chassis
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : this.hullColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-19, -13, 38, 26, 4);
    ctx.fill();
    ctx.stroke();

    // Front armor glacis & headlights
    ctx.fillStyle = this.accentColor;
    ctx.fillRect(14, -9, 3, 18);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(17, -10, 3, 4);
    ctx.fillRect(17, 6, 3, 4);
    ctx.restore();

    // Turret + Cannon(s)
    ctx.save();
    ctx.rotate(this.turretAngle);
    const rx = -this.recoil;

    if (this.barrels === 2) {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.6;
      ctx.fillRect(6 + rx, -8.5, 25, 5);
      ctx.strokeRect(6 + rx, -8.5, 25, 5);
      ctx.fillRect(6 + rx, 3.5, 25, 5);
      ctx.strokeRect(6 + rx, 3.5, 25, 5);
      // Muzzle brakes
      ctx.fillStyle = '#475569';
      ctx.fillRect(28 + rx, -9.5, 5, 7);
      ctx.fillRect(28 + rx, 2.5, 5, 7);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.6;
      ctx.fillRect(6 + rx, -3.5, 27, 7);
      ctx.strokeRect(6 + rx, -3.5, 27, 7);
      ctx.fillStyle = '#475569';
      ctx.fillRect(30 + rx, -4.5, 5, 9);
    }

    // Turret dome
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : this.turretColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx * 0.4, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Commander hatch / star emblem
    ctx.fillStyle = this.accentColor;
    ctx.beginPath();
    ctx.arc(-2 + rx * 0.4, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }
}

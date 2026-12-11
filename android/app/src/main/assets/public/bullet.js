/**
 * bullet.js — Pooled projectile system for player, enemies, rockets, and proximity mines.
 */

export const MAX_BULLETS = 280;

export class BulletPool {
  constructor(capacity = MAX_BULLETS) {
    this.capacity = capacity;
    this.cursor = 0;
    this.pool = Array.from({ length: capacity }, () => ({
      active: false,
      owner: 'player', // 'player' | 'enemy' | 'ally'
      kind: 'shell', // 'shell' | 'mg' | 'rocket' | 'mine' | 'sniper' | 'boss_orb'
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 650,
      radius: 5,
      damage: 30,
      splashRadius: 0,
      life: 0,
      maxLife: 2,
      color: '#fde047',
      pierce: 0,
      trailTimer: 0,
      armed: false,
    }));
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i].active = false;
    }
    this.cursor = 0;
  }

  spawn(opts) {
    // Find inactive slot first before overwriting cursor
    let slot = null;
    for (let n = 0; n < this.capacity; n++) {
      const idx = (this.cursor + n) % this.capacity;
      if (!this.pool[idx].active) {
        slot = this.pool[idx];
        this.cursor = (idx + 1) % this.capacity;
        break;
      }
    }
    if (!slot) {
      slot = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.capacity;
    }

    const angle = opts.angle ?? 0;
    const speed = opts.speed ?? 650;
    slot.active = true;
    slot.owner = opts.owner || 'player';
    slot.kind = opts.kind || 'shell';
    slot.x = opts.x || 0;
    slot.y = opts.y || 0;
    slot.angle = angle;
    slot.speed = speed;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = Math.sin(angle) * speed;
    slot.radius = opts.radius ?? 5;
    slot.damage = opts.damage ?? 30;
    slot.splashRadius = opts.splashRadius ?? 0;
    slot.life = 0;
    slot.maxLife = opts.maxLife ?? 2.2;
    slot.color = opts.color || '#fde047';
    slot.pierce = opts.pierce ?? 0;
    slot.trailTimer = 0;
    slot.armed = opts.kind === 'mine' ? false : true;
    return slot;
  }

  clearEnemyProjectilesNear(x, y, radius) {
    let cleared = 0;
    const r2 = radius * radius;
    for (let i = 0; i < this.capacity; i++) {
      const b = this.pool[i];
      if (!b.active || b.owner !== 'enemy') continue;
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy <= r2) {
        b.active = false;
        cleared += 1;
      }
    }
    return cleared;
  }

  update(dt, enemies, particles) {
    for (let i = 0; i < this.capacity; i++) {
      const b = this.pool[i];
      if (!b.active) continue;
      b.life += dt;
      if (b.life >= b.maxLife) {
        b.active = false;
        continue;
      }

      if (b.kind === 'mine') {
        if (!b.armed && b.life >= 0.65) {
          b.armed = true;
        }
        continue;
      }

      // Gentle homing steering for player rockets
      if (b.kind === 'rocket' && b.owner === 'player' && enemies) {
        let bestEnemy = null;
        let bestDist2 = 420 * 420;
        for (let e = 0; e < enemies.length; e++) {
          const en = enemies[e];
          if (!en.active || en.dying) continue;
          const dx = en.x - b.x;
          const dy = en.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDist2) {
            bestDist2 = d2;
            bestEnemy = en;
          }
        }
        if (bestEnemy) {
          const desired = Math.atan2(bestEnemy.y - b.y, bestEnemy.x - b.x);
          let diff = desired - b.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 3.8 * dt;
          b.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
          b.vx = Math.cos(b.angle) * b.speed;
          b.vy = Math.sin(b.angle) * b.speed;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Bullet/rocket smoke trail
      if (particles) {
        b.trailTimer += dt;
        if (b.kind === 'rocket' && b.trailTimer >= 0.025) {
          b.trailTimer = 0;
          particles.spawn({
            kind: 'smoke',
            x: b.x - Math.cos(b.angle) * 8,
            y: b.y - Math.sin(b.angle) * 8,
            size: 4,
            endSize: 12,
            maxLife: 0.28,
            color: '#9ca3af',
            alpha: 0.55,
          });
        } else if ((b.kind === 'shell' || b.kind === 'sniper' || b.kind === 'boss_orb') && b.trailTimer >= 0.045) {
          b.trailTimer = 0;
          particles.spawn({
            kind: 'spark',
            x: b.x,
            y: b.y,
            size: 2.2,
            endSize: 0.5,
            maxLife: 0.12,
            color: b.color,
            alpha: 0.6,
          });
        }
      }
    }
  }

  render(ctx) {
    for (let i = 0; i < this.capacity; i++) {
      const b = this.pool[i];
      if (!b.active) continue;

      ctx.save();
      ctx.translate(b.x, b.y);

      if (b.kind === 'mine') {
        const pulse = b.armed ? 0.55 + 0.45 * Math.sin(b.life * 10) : 0.25;
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = b.armed ? `rgba(239, 68, 68, ${pulse})` : '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      ctx.rotate(b.angle);

      if (b.kind === 'rocket') {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(-9, -3.5, 16, 7);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(4, -4.5);
        ctx.lineTo(4, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-10, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'mg') {
        ctx.fillStyle = b.color;
        ctx.fillRect(-5, -1.6, 10, 3.2);
      } else if (b.kind === 'boss_orb') {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'sniper') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-13, -2.5, 26, 5);
        ctx.fillStyle = '#fef2f2';
        ctx.fillRect(-7, -1.2, 16, 2.4);
      } else {
        // Cannon shell
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.ellipse(0, 0, b.radius + 3, b.radius, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.ellipse(1, 0, b.radius + 1.5, b.radius * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }
}

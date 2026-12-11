/**
 * particle.js — Zero-GC ring-buffer object pool for 60 FPS particle effects
 * (muzzle flash, fireballs, smoke, sparks, debris, tread dust, shockwaves, floating text).
 */

export const MAX_PARTICLES = 480;

export class ParticlePool {
  constructor(capacity = MAX_PARTICLES) {
    this.capacity = capacity;
    this.cursor = 0;
    this.pool = Array.from({ length: capacity }, () => ({
      active: false,
      kind: 'spark', // 'spark' | 'fire' | 'smoke' | 'debris' | 'dust' | 'ring' | 'text' | 'track'
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      endSize: 0,
      alpha: 1,
      life: 0,
      maxLife: 0.4,
      color: '#fbbf24',
      angle: 0,
      vAngle: 0,
      text: '',
    }));
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i].active = false;
    }
    this.cursor = 0;
  }

  spawn(opts) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    p.active = true;
    p.kind = opts.kind || 'spark';
    p.x = opts.x || 0;
    p.y = opts.y || 0;
    p.vx = opts.vx || 0;
    p.vy = opts.vy || 0;
    p.size = opts.size ?? 4;
    p.endSize = opts.endSize ?? p.size * 0.2;
    p.alpha = opts.alpha ?? 1;
    p.life = 0;
    p.maxLife = opts.maxLife ?? 0.4;
    p.color = opts.color || '#fbbf24';
    p.angle = opts.angle ?? 0;
    p.vAngle = opts.vAngle ?? 0;
    p.text = opts.text || '';
    return p;
  }

  emitMuzzleFlash(x, y, angle, color = '#fde047') {
    this.spawn({
      kind: 'ring',
      x,
      y,
      size: 4,
      endSize: 22,
      maxLife: 0.11,
      color,
      alpha: 0.9,
    });
    for (let i = 0; i < 6; i++) {
      const spread = angle + (Math.random() - 0.5) * 0.65;
      const spd = 120 + Math.random() * 190;
      this.spawn({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd,
        size: 3 + Math.random() * 3,
        endSize: 0.5,
        maxLife: 0.14 + Math.random() * 0.1,
        color: i % 2 === 0 ? '#fef08a' : '#fb923c',
      });
    }
  }

  emitExplosion(x, y, scale = 1) {
    this.spawn({
      kind: 'ring',
      x,
      y,
      size: 10 * scale,
      endSize: 78 * scale,
      maxLife: 0.34,
      color: '#fb923c',
      alpha: 0.9,
    });
    const fireCount = Math.min(18, Math.round(11 * scale));
    for (let i = 0; i < fireCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (40 + Math.random() * 170) * scale;
      this.spawn({
        kind: 'fire',
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: (8 + Math.random() * 10) * scale,
        endSize: 2,
        maxLife: 0.25 + Math.random() * 0.25,
        color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f97316' : '#dc2626',
      });
    }
    const smokeCount = Math.min(12, Math.round(8 * scale));
    for (let i = 0; i < smokeCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (20 + Math.random() * 75) * scale;
      this.spawn({
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: (10 + Math.random() * 12) * scale,
        endSize: (26 + Math.random() * 12) * scale,
        maxLife: 0.55 + Math.random() * 0.35,
        color: '#374151',
        alpha: 0.72,
      });
    }
    const debrisCount = Math.min(10, Math.round(6 * scale));
    for (let i = 0; i < debrisCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (90 + Math.random() * 210) * scale;
      this.spawn({
        kind: 'debris',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4,
        endSize: 2,
        maxLife: 0.4 + Math.random() * 0.3,
        color: i % 2 === 0 ? '#9ca3af' : '#78350f',
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 14,
      });
    }
  }

  emitHitSparks(x, y, color = '#fde047') {
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 140;
      this.spawn({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 2,
        endSize: 0.5,
        maxLife: 0.18 + Math.random() * 0.12,
        color,
      });
    }
  }

  emitEmpWave(x, y, radius = 210) {
    this.spawn({
      kind: 'ring',
      x,
      y,
      size: 14,
      endSize: radius,
      maxLife: 0.38,
      color: '#38bdf8',
      alpha: 0.95,
    });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      this.spawn({
        kind: 'spark',
        x: x + Math.cos(ang) * 20,
        y: y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * 320,
        vy: Math.sin(ang) * 320,
        size: 4,
        endSize: 1,
        maxLife: 0.35,
        color: '#67e8f9',
      });
    }
  }

  emitTreadDust(x, y, angle) {
    const back = angle + Math.PI + (Math.random() - 0.5) * 0.5;
    this.spawn({
      kind: 'dust',
      x,
      y,
      vx: Math.cos(back) * (15 + Math.random() * 20),
      vy: Math.sin(back) * (15 + Math.random() * 20),
      size: 4 + Math.random() * 3,
      endSize: 11,
      maxLife: 0.38,
      color: 'rgba(180, 165, 130, 0.55)',
      alpha: 0.45,
    });
  }

  emitTrackMark(x, y, angle) {
    this.spawn({
      kind: 'track',
      x,
      y,
      vx: 0,
      vy: 0,
      size: 18,
      endSize: 18,
      maxLife: 3.4,
      color: 'rgba(15, 18, 12, 0.28)',
      alpha: 0.35,
      angle,
    });
  }

  emitFloatingText(x, y, text, color = '#fef08a') {
    this.spawn({
      kind: 'text',
      x,
      y,
      vx: (Math.random() - 0.5) * 14,
      vy: -44,
      size: 14,
      endSize: 14,
      maxLife: 0.72,
      color,
      text,
    });
  }

  update(dt) {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind !== 'text' && p.kind !== 'ring') {
        const drag = p.kind === 'smoke' || p.kind === 'dust' ? 0.92 : 0.95;
        p.vx *= Math.pow(drag, dt * 60);
        p.vy *= Math.pow(drag, dt * 60);
      }
      p.angle += p.vAngle * dt;
    }
  }

  renderTracks(ctx) {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active || p.kind !== 'track') continue;
      const t = p.life / p.maxLife;
      const a = p.alpha * (1 - t);
      if (a <= 0.01) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#0f130d';
      ctx.fillRect(-4, -14, 7, 5);
      ctx.fillRect(-4, 9, 7, 5);
      ctx.restore();
    }
  }

  render(ctx) {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active || p.kind === 'track') continue;
      const t = p.life / p.maxLife;
      const a = Math.max(0, p.alpha * (1 - t));
      const sz = p.size + (p.endSize - p.size) * t;

      ctx.save();
      ctx.globalAlpha = a;

      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 4.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, sz), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'debris') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-sz * 0.7, -sz * 0.45, sz * 1.4, sz * 0.9);
      } else if (p.kind === 'text') {
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, sz), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }
}

"use strict";

var FX = {
  list: [],
  ambient: [],
  t: 0,

  init: function () {
    this.ambient = [];
    for (var i = 0; i < 46; i++) {
      this.ambient.push({
        x: rr(0, W), y: rr(0, H),
        vx: rr(-10, 10), vy: rr(-26, -8),
        r: rr(1.2, 3.4), a: rr(0.15, 0.6),
        ph: rr(0, 6.28), sp: rr(0.5, 2.0),
        c: rnd() < 0.3 ? "#ffe6a8" : (rnd() < 0.5 ? "#bca8ff" : "#8fe8ff")
      });
    }
  },

  clear: function () {
    this.list.length = 0;
  },

  update: function (dt) {
    this.t += dt;
    var i;
    for (i = 0; i < this.ambient.length; i++) {
      var a = this.ambient[i];
      a.x += a.vx * dt + Math.sin(this.t * a.sp + a.ph) * 8 * dt;
      a.y += a.vy * dt;
      if (a.y < -12) { a.y = H + 12; a.x = rr(0, W); }
      if (a.x < -12) a.x = W + 12;
      if (a.x > W + 12) a.x = -12;
    }
    for (i = this.list.length - 1; i >= 0; i--) {
      var p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) { this.list.splice(i, 1); continue; }
      if (p.kind === "spark" || p.kind === "star" || p.kind === "shard" || p.kind === "glow") {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= (1 - (p.drag || 1.6) * dt);
        p.vy = p.vy * (1 - (p.drag || 1.6) * dt) + (p.grav || 0) * dt;
        if (p.rot !== undefined) p.rot += (p.vr || 0) * dt;
      } else if (p.kind === "num") {
        p.y -= (p.vy || 80) * dt * (1 - 0.75 * (1 - p.life / p.max));
      }
    }
  },

  drawBack: function (ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < this.ambient.length; i++) {
      var a = this.ambient[i];
      var tw = 0.55 + 0.45 * Math.sin(this.t * a.sp * 2 + a.ph);
      ctx.globalAlpha = a.a * tw;
      ctx.fillStyle = a.c;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, 6.283);
      ctx.fill();
    }
    ctx.restore();
  },

  draw: function (ctx) {
    var i;
    ctx.save();
    for (i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      var k = p.life / p.max; // 1 -> 0
      if (p.kind === "spark") {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else if (p.kind === "star") {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        var r = p.size * (0.5 + 0.5 * k);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.9); ctx.lineTo(r * 0.42, -r * 0.42); ctx.lineTo(r * 1.9, 0); ctx.lineTo(r * 0.42, r * 0.42);
        ctx.lineTo(0, r * 1.9); ctx.lineTo(-r * 0.42, r * 0.42); ctx.lineTo(-r * 1.9, 0); ctx.lineTo(-r * 0.42, -r * 0.42);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === "ring") {
        var age = 1 - k;
        var rad = lerp(p.r0, p.r1, easeOut(age));
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = k * 0.95;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.w * (1 - age * 0.8));
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, 6.283);
        ctx.stroke();
        if (p.double) {
          ctx.globalAlpha = k * 0.5;
          ctx.lineWidth = Math.max(1, p.w * 0.4);
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad * 0.72, 0, 6.283);
          ctx.stroke();
        }
      } else if (p.kind === "slash") {
        var age2 = 1 - k;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.sin(Math.min(1, age2 * 2.2) * Math.PI) * 0.95;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        var len = p.len * (0.55 + 0.45 * easeOut(Math.min(1, age2 * 2.6)));
        var w = p.w * Math.sin(Math.min(1, age2 * 2.2) * Math.PI);
        var g = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.45, p.color);
        g.addColorStop(1, "rgba(255,255,255,0.95)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-len / 2, 0);
        ctx.quadraticCurveTo(0, -w, len / 2, -w * 0.15);
        ctx.quadraticCurveTo(len * 0.2, w * 0.3, -len / 2, 0);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === "beam") {
        var age3 = 1 - k;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.sin(age3 * Math.PI);
        var lg = ctx.createLinearGradient(p.x1, p.y1, p.x2, p.y2);
        lg.addColorStop(0, "rgba(255,255,255,0)");
        lg.addColorStop(0.5, p.color);
        lg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = lg;
        ctx.lineWidth = p.w * (1 - age3 * 0.5);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2);
        ctx.stroke();
      } else if (p.kind === "glow") {
        var age4 = 1 - k;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = k * 0.8;
        var gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        gr.addColorStop(0, p.color);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fill();
      } else if (p.kind === "shard") {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.6); ctx.lineTo(p.size, p.size); ctx.lineTo(-p.size, p.size * 0.6);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === "num") {
        var age5 = 1 - k; // 0..1
        var pop = age5 < 0.14 ? 0.5 + age5 / 0.14 * 0.72 : 1.22 - 0.22 * Math.min(1, (age5 - 0.14) / 0.2);
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = age5 > 0.72 ? Math.max(0, (1 - age5) / 0.28) : 1;
        ctx.translate(p.x + (p.dx || 0), p.y);
        ctx.scale(pop, pop);
        ctx.font = "900 " + p.size + "px 'Arial Black','Noto Sans SC','Microsoft YaHei',sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(3, p.size * 0.16);
        ctx.strokeStyle = p.stroke || "rgba(16,8,36,0.9)";
        ctx.strokeText(p.text, 0, 0);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
        if (p.sub) {
          ctx.font = "700 " + Math.round(p.size * 0.45) + "px 'Microsoft YaHei',sans-serif";
          ctx.lineWidth = 4;
          ctx.strokeText(p.sub, 0, p.size * 0.72);
          ctx.fillText(p.sub, 0, p.size * 0.72);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  },

  sparks: function (x, y, color, n, speed, spread, dir) {
    n = n || 12; speed = speed || 360;
    for (var i = 0; i < n; i++) {
      var a = dir === undefined ? rr(0, 6.283) : dir + rr(-spread, spread);
      var sp = speed * rr(0.35, 1.25);
      this.list.push({
        kind: "spark", x: x + rr(-8, 8), y: y + rr(-8, 8),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rr(0.22, 0.5), max: 0.5, size: rr(1.6, 3.6), color: color
      });
    }
  },

  stars: function (x, y, color, n, speed, life) {
    n = n || 10; speed = speed || 280;
    for (var i = 0; i < n; i++) {
      var a = rr(0, 6.283), sp = speed * rr(0.25, 1.1);
      this.list.push({
        kind: "star", x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rr(0.4, 0.95), max: (life || 0.9), size: rr(2.5, 6.5), color: color,
        rot: rr(0, 6.28), vr: rr(-5, 5), drag: 1.4
      });
    }
  },

  ring: function (x, y, color, r0, r1, life, w, double) {
    this.list.push({
      kind: "ring", x: x, y: y, color: color, r0: r0 || 12, r1: r1 || 100,
      life: life || 0.45, max: life || 0.45, w: w || 4, double: !!double
    });
  },

  slash: function (x, y, angle, len, color, w, life) {
    this.list.push({
      kind: "slash", x: x, y: y, angle: angle, len: len || 160,
      color: color || "#ffe9a8", w: w || 18, life: life || 0.24, max: life || 0.24
    });
  },

  beam: function (x1, y1, x2, y2, color, w, life) {
    this.list.push({
      kind: "beam", x1: x1, y1: y1, x2: x2, y2: y2,
      color: color || "#ffe9a8", w: w || 10, life: life || 0.3, max: life || 0.3
    });
  },

  glow: function (x, y, r, color, life) {
    this.list.push({ kind: "glow", x: x, y: y, vx: 0, vy: 0, r: r, color: color, life: life || 0.4, max: life || 0.4 });
  },

  shards: function (x, y, color, n, speed) {
    n = n || 14; speed = speed || 460;
    for (var i = 0; i < n; i++) {
      var a = rr(0, 6.283), sp = speed * rr(0.3, 1.2);
      this.list.push({
        kind: "shard", x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: rr(0.45, 0.9), max: 0.9, size: rr(3, 8), color: color,
        rot: rr(0, 6.28), vr: rr(-9, 9), grav: 620, drag: 0.9
      });
    }
  },

  text: function (x, y, text, opt) {
    opt = opt || {};
    var size = opt.size || 36;
    this.list.push({
      kind: "num", x: x, y: y, text: String(text),
      size: size, color: opt.color || "#ffffff",
      stroke: opt.stroke || "rgba(14,7,30,0.92)",
      vy: opt.vy || 86, life: opt.life || 0.95, max: opt.life || 0.95,
      dx: opt.dx || rr(-16, 16), sub: opt.sub || null
    });
  }
};
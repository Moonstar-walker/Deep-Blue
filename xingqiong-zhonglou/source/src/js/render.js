"use strict";

function hexA(hex, a) {
  var h = hex.replace("#", "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return "rgba(" + r + "," + g + "," + b + "," + a + ")";
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

var R = {
  t: 0,
  bgCur: "stage1",
  bgPrev: null,
  bgT: 1,
  bgDur: 0.001,

  init: function () {
    this.bgCur = "stage1";
    this.bgPrev = null;
    this.bgT = 1;
  },

  stageTo: function (key, ms) {
    this.bgPrev = this.bgCur;
    this.bgCur = key;
    this.bgT = 0;
    this.bgDur = Math.max(0.05, (ms || 700) / 1000);
  },

  update: function (dt) {
    this.t += dt;
    if (this.bgT < 1) this.bgT = Math.min(1, this.bgT + dt / this.bgDur);
    var i;
    if (B.allies) for (i = 0; i < B.allies.length; i++) B.allies[i].flash = Math.max(0, B.allies[i].flash - dt * 5.5);
    if (B.boss) B.boss.flash = Math.max(0, B.boss.flash - dt * 5.5);
    if (B.adds) for (i = 0; i < B.adds.length; i++) B.adds[i].flash = Math.max(0, B.adds[i].flash - dt * 5.5);
  },

  render: function () {
    var ctx = CTX;
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (typeof APP !== "undefined" && APP.state === "title") {
      this.drawTitleScene(ctx);
      return;
    }
    if (typeof APP !== "undefined" && APP.state === "loading") return;
    ctx.fillStyle = "#07040f";
    ctx.fillRect(0, 0, W, H);
    CAM.apply(ctx);
    this.drawBackground(ctx);
    FX.drawBack(ctx);
    if (B.boss) {
      this.drawStageRing(ctx);
      this.drawAdds(ctx);
      this.drawBoss(ctx);
      this.drawAllies(ctx);
    }
    FX.draw(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    CutIn.draw(ctx);
    this.drawScreenFx(ctx);
    if (CAM.flash > 0.01) {
      ctx.globalAlpha = Math.min(1, CAM.flash);
      ctx.fillStyle = CAM.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  },

  drawTitleScene: function (ctx) {
    var t = this.t;
    var im = IMG.titleBg;
    if (im) {
      var k = 1.07 + 0.025 * Math.sin(t * 0.22);
      var w = W * k, h = H * k;
      var dx = -(w - W) / 2 + Math.sin(t * 0.17) * 7;
      var dy = -(h - H) / 2 + Math.cos(t * 0.13) * 5;
      ctx.drawImage(im, dx, dy, w, h);
    } else {
      ctx.fillStyle = "#0d0820";
      ctx.fillRect(0, 0, W, H);
    }
    // readable gradients for DOM overlay
    var g1 = ctx.createLinearGradient(0, 0, 0, 330);
    g1.addColorStop(0, "rgba(6,3,16,0.86)");
    g1.addColorStop(1, "rgba(6,3,16,0)");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, 330);
    var g2 = ctx.createLinearGradient(0, 760, 0, H);
    g2.addColorStop(0, "rgba(6,3,16,0)");
    g2.addColorStop(0.55, "rgba(6,3,16,0.74)");
    g2.addColorStop(1, "rgba(4,2,12,0.96)");
    ctx.fillStyle = g2; ctx.fillRect(0, 760, W, H - 760);
    FX.drawBack(ctx);
    // soft rotating clock halo behind the title area
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(360, 360);
    ctx.globalAlpha = 0.16 + 0.05 * Math.sin(t * 1.3);
    ctx.strokeStyle = "#ffe0a0";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 250, 0, 6.283); ctx.stroke();
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * 6.283 + t * 0.05;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 226, Math.sin(a) * 226);
      ctx.lineTo(Math.cos(a) * 250, Math.sin(a) * 250);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(-t * 0.22 - 1.2) * 180, Math.sin(-t * 0.22 - 1.2) * 180); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(-t * 0.05 + 0.6) * 120, Math.sin(-t * 0.05 + 0.6) * 120); ctx.stroke();
    ctx.restore();
  },

  drawBackground: function (ctx) {
    var t = this.t;
    var key = this.bgCur;
    var im = IMG[key];
    var k = 1.07 + 0.012 * Math.sin(t * 0.35);
    var w = W * k, h = H * k;
    var dx = -(w - W) / 2 + Math.sin(t * 0.21) * 6;
    var dy = -(h - H) / 2 + Math.cos(t * 0.17) * 4;
    if (this.bgT < 1 && this.bgPrev && IMG[this.bgPrev]) {
      ctx.globalAlpha = 1;
      ctx.drawImage(IMG[this.bgPrev], dx, dy, w, h);
      ctx.globalAlpha = easeInOut(this.bgT);
      if (im) ctx.drawImage(im, dx, dy, w, h);
      ctx.globalAlpha = 1;
    } else if (im) {
      ctx.drawImage(im, dx, dy, w, h);
    }
    // top / bottom vignette
    var g1 = ctx.createLinearGradient(0, 0, 0, 250);
    g1.addColorStop(0, "rgba(7,4,18,0.62)");
    g1.addColorStop(1, "rgba(7,4,18,0)");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, 250);
    var g2 = ctx.createLinearGradient(0, 960, 0, H);
    g2.addColorStop(0, "rgba(7,4,18,0)");
    g2.addColorStop(0.45, "rgba(7,4,18,0.62)");
    g2.addColorStop(1, "rgba(5,2,14,0.95)");
    ctx.fillStyle = g2; ctx.fillRect(0, 960, W, H - 960);
  },

  drawStageRing: function (ctx) {
    var t = this.t;
    var cx = LAYOUT.bossX, cy = LAYOUT.bossY - 2;
    var col = B.phase === 1 ? "#ffd76a" : B.phase === 2 ? "#8fe8ff" : "#ffb86b";
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(cx, cy);
    ctx.scale(1, 0.3);
    var gr = ctx.createRadialGradient(0, 0, 10, 0, 0, 250);
    gr.addColorStop(0, hexA(col, 0.30));
    gr.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, 250, 0, 6.283); ctx.fill();
    ctx.strokeStyle = hexA(col, 0.75);
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 186, 0, 6.283); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = hexA(col, 0.5);
    ctx.beginPath(); ctx.arc(0, 0, 162, t * 0.4, t * 0.4 + 4.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 206, -t * 0.3, -t * 0.3 + 3.1); ctx.stroke();
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * 6.283 + t * 0.08;
      var r0 = 166, r1 = i % 3 === 0 ? 198 : 184;
      ctx.lineWidth = i % 3 === 0 ? 5 : 3;
      ctx.strokeStyle = hexA(col, i % 3 === 0 ? 0.9 : 0.5);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  },

  drawSprite: function (ctx, key, cx, feetY, height, opts) {
    opts = opts || {};
    var im = IMG[key];
    if (!im || !im.width) return;
    var h = height, w = h * im.width / im.height;
    ctx.save();
    ctx.translate(cx + (opts.dx || 0), feetY);
    if (opts.rot) ctx.rotate(opts.rot);
    var sc = opts.scale || 1;
    if (sc !== 1) ctx.scale(sc, sc);
    ctx.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    ctx.drawImage(im, -w / 2, -h, w, h);
    if (opts.flash > 0.01 && SIL[key]) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(1, opts.flash) * 0.85 * (opts.alpha === undefined ? 1 : opts.alpha);
      ctx.drawImage(SIL[key], -w / 2, -h, w, h);
    }
    ctx.restore();
  },

  drawShield: function (ctx, cx, cy, r, ratio) {
    var t = this.t;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var gr = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
    gr.addColorStop(0, "rgba(255,227,160,0)");
    gr.addColorStop(0.85, "rgba(255,227,160,0.10)");
    gr.addColorStop(1, "rgba(255,227,160,0.36)");
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(255,227,160," + (0.5 + 0.22 * Math.sin(t * 4)) + ")";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.stroke();
    ctx.restore();
  },

  drawBarrier: function (ctx, cx, cy, r) {
    var t = this.t;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(255,224,140," + (0.6 + 0.25 * Math.sin(t * 5)) + ")";
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -t * 60;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, t * 0.5, t * 0.5 + 2.2); ctx.stroke();
    ctx.restore();
  },

  drawBoss: function (ctx) {
    var b = B.boss;
    if (!b) return;
    var t = this.t;
    var fly = b.fly || 0;
    var x = LAYOUT.bossX + Math.sin(t * 0.7) * 5;
    var feet = LAYOUT.bossY - fly * 190 + Math.sin(t * 1.5) * 4;
    var h = LAYOUT.bossH * (1 + fly * 0.03);
    var rot = 0;
    if (b.stun > 0 && !b.fatigued) rot = Math.sin(t * 2.4) * 0.018 + 0.035;
    if (b.fatigued && fly < 0.05) rot = 0.09;
    // cast aura
    if (b.cast || b.charging) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var pulse = 0.5 + 0.5 * Math.sin(t * 9);
      var gr = ctx.createRadialGradient(x, feet - h * 0.5, 40, x, feet - h * 0.5, 240);
      gr.addColorStop(0, "rgba(255,210,120," + (0.22 + 0.12 * pulse) + ")");
      gr.addColorStop(1, "rgba(255,210,120,0)");
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(x, feet - h * 0.5, 240, 0, 6.283); ctx.fill();
      ctx.restore();
    }
    // shadow on the floor
    ctx.save();
    ctx.globalAlpha = 0.42 * (1 - fly * 0.6);
    ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.ellipse(LAYOUT.bossX, LAYOUT.bossY + 10, 108 - fly * 24, 18 - fly * 5, 0, 0, 6.283); ctx.fill();
    ctx.restore();
    this.drawSprite(ctx, "bossFig", x, feet, h, { rot: rot, flash: b.flash });
    if (b.shield > 0) this.drawShield(ctx, x, feet - h * 0.5, h * 0.4, b.shield / b.maxHp);
    if (b.invuln) this.drawBarrier(ctx, x, feet - h * 0.5, h * 0.44);
    if (b.charging) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255,120,140," + (0.55 + 0.35 * Math.sin(t * 10)) + ")";
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, feet - h * 0.5, h * 0.55 - (t * 60 % 50), 0, 6.283); ctx.stroke();
      ctx.restore();
    }
  },

  drawAdds: function (ctx) {
    for (var i = 0; i < B.adds.length; i++) {
      var a = B.adds[i];
      if (!a.alive) continue;
      var p = LAYOUT.addPos[a.slot] || LAYOUT.addPos[0];
      var t = this.t;
      var x = p.x + Math.sin(t * 1.3 + i) * 5;
      var y = p.y + Math.sin(t * 2.1 + i * 1.7) * 7;
      if (B.targetUid === a.uid) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(255,220,130,0.85)";
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(x, y, 62, 0, 6.283); ctx.stroke();
        ctx.restore();
      }
      if (a.addType === "popup") this.drawPopup(ctx, x, y, a, t);
      else this.drawGear(ctx, x, y, a, t);
      this.drawMiniHp(ctx, x, y - 58, 92, a.hp / a.maxHp);
    }
  },

  drawPopup: function (ctx, x, y, a, t) {
    var w = 118, h = 80;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = "rgba(160,120,255,0.8)";
    ctx.shadowBlur = 18;
    roundRect(ctx, -w / 2, -h / 2, w, h, 10);
    var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, "#3a2470");
    g.addColorStop(1, "#1c1040");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffd76a";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,215,106,0.92)";
    ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, 15);
    ctx.fillStyle = "#1c1040";
    ctx.font = "700 10px 'Microsoft YaHei',sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("弹窗广告", -w / 2 + 8, -h / 2 + 11);
    ctx.textAlign = "center";
    ctx.font = "900 30px 'Arial Black',sans-serif";
    ctx.fillStyle = "#e6d4ff";
    ctx.fillText("AD", 0, 4);
    ctx.fillStyle = "#ffd76a";
    ctx.beginPath(); ctx.arc(-30, 28, 5, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(30, 28, 5, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#ff6f8f";
    ctx.beginPath(); ctx.arc(w / 2 - 12, -h / 2 + 11, 4, 0, 6.283); ctx.fill();
    if (a.flash > 0.02) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(1, a.flash) * 0.8;
      ctx.fillStyle = "#fff";
      roundRect(ctx, -w / 2, -h / 2, w, h, 10);
      ctx.fill();
    }
    ctx.restore();
  },

  drawGear: function (ctx, x, y, a, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.8);
    ctx.shadowColor = "rgba(255,215,106,0.8)";
    ctx.shadowBlur = 16;
    var teeth = 10, R1 = 44, R0 = 33;
    ctx.beginPath();
    for (var i = 0; i < teeth * 2; i++) {
      var ang = i / (teeth * 2) * 6.283;
      var rad = i % 2 === 0 ? R1 : R0;
      var px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    var g = ctx.createRadialGradient(0, 0, 6, 0, 0, R1);
    g.addColorStop(0, "#fff0b8");
    g.addColorStop(1, "#c8892a");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, 6.283);
    ctx.fillStyle = "#24123e"; ctx.fill(); ctx.stroke();
    ctx.rotate(-t * 0.8);
    ctx.fillStyle = "#c79bff";
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 11, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(-3, -3, 2.5, 0, 6.283); ctx.fill();
    if (a.flash > 0.02) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(1, a.flash) * 0.8;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  },

  drawMiniHp: function (ctx, x, y, w, ratio) {
    ctx.save();
    ctx.fillStyle = "rgba(10,6,24,0.82)";
    roundRect(ctx, x - w / 2, y - 4, w, 8, 4);
    ctx.fill();
    ctx.fillStyle = "#ff6f8f";
    roundRect(ctx, x - w / 2 + 1, y - 3, Math.max(2, (w - 2) * clamp(ratio, 0, 1)), 6, 3);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,220,150,0.55)";
    ctx.lineWidth = 1;
    roundRect(ctx, x - w / 2, y - 4, w, 8, 4);
    ctx.stroke();
    ctx.restore();
  },

  drawAllies: function (ctx) {
    var t = this.t;
    for (var i = 0; i < B.allies.length; i++) {
      var u = B.allies[i];
      if (!u.alive) continue;
      var x = LAYOUT.allyX[i];
      var y = LAYOUT.allyY;
      var h = LAYOUT.allyH;
      var bob = Math.sin(t * 2 + i * 1.3) * 3;
      var dx = 0, dy = 0;
      if (B.currentUid === u.uid) dy -= 8;
      if (u.lunge > 0) { dx = (LAYOUT.bossX - x) * 0.14; dy -= 26; }
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = "#000";
      ctx.beginPath(); ctx.ellipse(x, y + 4, 50, 11, 0, 0, 6.283); ctx.fill();
      ctx.restore();
      if (B.active === u || B.currentUid === u.uid) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(255,224,140," + (0.65 + 0.25 * Math.sin(t * 5)) + ")";
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(x, y + 2, 58, 14, 0, 0, 6.283); ctx.stroke();
        ctx.restore();
      }
      this.drawSprite(ctx, u.tpl.fig, x + dx, y + dy + bob, h, { flash: u.flash });
      if (u.shield > 0) this.drawShield(ctx, x + dx, y + dy - h * 0.5, 90, u.shield / u.maxHp);
      if (u.energy >= u.energyMax && u.alive) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var sy = y - h - 18 + Math.sin(t * 4 + i) * 3;
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 6 + i);
        ctx.fillStyle = "#ffe27a";
        ctx.beginPath();
        ctx.moveTo(x, sy - 12); ctx.lineTo(x + 8, sy); ctx.lineTo(x, sy + 12); ctx.lineTo(x - 8, sy);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  },

  drawScreenFx: function (ctx) {
    // charging warning vignette
    if (B.boss && B.boss.charging && !B.over) {
      var a = 0.22 + 0.14 * Math.sin(this.t * 10);
      var g = ctx.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 760);
      g.addColorStop(0, "rgba(255,60,90,0)");
      g.addColorStop(1, "rgba(255,60,90," + a + ")");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }
};
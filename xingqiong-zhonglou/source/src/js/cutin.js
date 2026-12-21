"use strict";

var CutIn = {
  active: null,
  _resolve: null,

  play: function (u) {
    var self = this;
    if (B.headless) return Promise.resolve();
    var dur = B.skipCut ? 240 : (B.fast ? 760 : 1340);
    return new Promise(function (res) {
      self.active = { u: u, tpl: u.tpl, t: 0, dur: dur, skip: B.skipCut, seed: Math.floor(rnd() * 9999) };
      self._resolve = res;
    });
  },

  update: function (dt) {
    if (!this.active) return;
    this.active.t += dt * 1000;
    if (this.active.t >= this.active.dur) {
      this.active = null;
      if (this._resolve) { var r = this._resolve; this._resolve = null; r(); }
    }
  },

  draw: function (ctx) {
    var a = this.active;
    if (!a) return;
    var p = a.t / a.dur;
    var tpl = a.tpl;
    var col = tpl.color || "#ffe08a";
    var ult = tpl.ult;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    if (a.skip) {
      var sk = Math.sin(Math.min(1, p) * Math.PI);
      ctx.globalAlpha = sk * 0.85;
      var g0 = ctx.createLinearGradient(0, 0, W, 0);
      g0.addColorStop(0, "rgba(0,0,0,0)");
      g0.addColorStop(0.5, col);
      g0.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g0;
      ctx.fillRect(0, 560, W, 150);
      ctx.restore();
      return;
    }

    var inA = Math.min(1, p / 0.12);
    var outA = Math.min(1, (1 - p) / 0.14);
    var alpha = Math.min(inA, outA);
    var e = easeOut(Math.min(1, p / 0.3));

    // dim backdrop
    ctx.fillStyle = "rgba(5,2,14," + (0.86 * alpha) + ")";
    ctx.fillRect(0, 0, W, H);

    // moving diagonal color bands
    ctx.save();
    ctx.globalAlpha = 0.34 * alpha;
    for (var b = 0; b < 3; b++) {
      var off = (e * 2 - 0.5) * 520 + b * 260;
      ctx.fillStyle = b === 1 ? "#ffffff" : col;
      ctx.beginPath();
      ctx.moveTo(off - 60, 0); ctx.lineTo(off + 70, 0); ctx.lineTo(off + 10, H); ctx.lineTo(off - 140, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // radial rays
    ctx.save();
    ctx.translate(500, 600);
    ctx.rotate((p - 0.5) * 0.5);
    for (var r = 0; r < 14; r++) {
      ctx.rotate(Math.PI * 2 / 14);
      ctx.globalAlpha = 0.08 * alpha;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(900, -70); ctx.lineTo(900, 70);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // character art
    if (tpl.cutStyle === "full" && tpl.cut && IMG[tpl.cut]) {
      var im = IMG[tpl.cut];
      ctx.save();
      ctx.globalAlpha = alpha;
      var skew = (1 - e) * 160;
      ctx.beginPath();
      ctx.moveTo(210 - skew, 60); ctx.lineTo(W + 10, 0); ctx.lineTo(W + 10, H); ctx.lineTo(110 - skew, H);
      ctx.closePath();
      ctx.clip();
      var zoom = 1.22 - 0.16 * e;
      var dw = 560 * zoom, dh = dw * im.height / im.width;
      var dx = 190 + (1 - e) * 90 - (dw - 560) / 2;
      var dy = 640 - dh / 2 + Math.sin(p * 20) * 2;
      ctx.drawImage(im, dx, dy, dw, dh);
      // left fade
      var lg = ctx.createLinearGradient(120, 0, 460, 0);
      lg.addColorStop(0, "rgba(5,2,14,0.92)");
      lg.addColorStop(1, "rgba(5,2,14,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, 520, H);
      ctx.restore();
    } else {
      var key = tpl.fig;
      var im2 = key ? IMG[key] : null;
      if (im2) {
        var gh = 880 * (1.1 - 0.1 * e);
        var gw = gh * im2.width / im2.height;
        var gx = 500 + (1 - e) * 140;
        var gy = 1150 - gh;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(gx, gy + gh);
        ctx.drawImage(im2, -gw / 2, -gh, gw, gh);
        ctx.restore();
      }
    }

    // speed streaks
    ctx.save();
    ctx.globalAlpha = 0.5 * alpha;
    ctx.strokeStyle = "#ffffff";
    for (var s = 0; s < 16; s++) {
      var sy = (s / 16) * H + ((a.seed * 37 + s * 173) % 80);
      var sx = ((p * 2600 + s * 311) % 1100) - 250;
      ctx.lineWidth = 1 + (s % 3);
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 150 + (s % 4) * 60, sy);
      ctx.stroke();
    }
    ctx.restore();

    // big skill name
    var nameText = ult.n;
    var slide = (1 - easeOut(Math.min(1, p / 0.24))) * -460;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(46 + slide, 1000);
    ctx.transform(1, 0, -0.12, 1, 0, 0);
    var fsize = nameText.length >= 7 ? 64 : (nameText.length >= 5 ? 76 : 92);
    ctx.font = "900 " + fsize + "px 'Noto Serif SC','Songti SC','STSong','SimSun',serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    ctx.lineWidth = 12;
    ctx.strokeStyle = "rgba(12,6,26,0.92)";
    ctx.strokeText(nameText, 0, 0);
    var tg = ctx.createLinearGradient(0, -fsize, 0, 12);
    tg.addColorStop(0, "#ffffff");
    tg.addColorStop(0.45, col);
    tg.addColorStop(1, "#fff0c2");
    ctx.fillStyle = tg;
    ctx.fillText(nameText, 0, 0);
    ctx.restore();

    // english + path tag
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(52 + slide * 0.6, 1038);
    ctx.font = "700 20px 'Segoe UI',Arial,sans-serif";
    ctx.fillStyle = col;
    ctx.textAlign = "left";
    var en = (ult.cutSub || tpl.pathEn || "").split("").join("\u2009");
    ctx.fillText(en, 0, 0);
    ctx.font = "600 22px 'Microsoft YaHei','PingFang SC',sans-serif";
    ctx.fillStyle = "#e9e2ff";
    ctx.fillText(tpl.name + "  ·  命途「" + tpl.path + "」", 0, 34);
    ctx.restore();

    // flash pop
    var fl = Math.max(0, 1 - Math.abs(p - 0.52) * 9);
    if (fl > 0) {
      ctx.globalAlpha = fl * 0.42;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }
};
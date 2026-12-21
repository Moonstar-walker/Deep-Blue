"use strict";

var CAM = {
  ox: 0, oy: 0,
  zoom: 1, targetZoom: 1,
  fx: 360, fy: 640, tx: 360, ty: 640,
  trauma: 0,
  flash: 0, flashColor: "#ffffff",
  hold: 0,

  reset: function () {
    this.targetZoom = 1;
    this.tx = 360; this.ty = 640;
    this.hold = 0;
  },

  shake: function (amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  },

  flashScreen: function (color, alpha) {
    this.flashColor = color || "#ffffff";
    this.flash = Math.max(this.flash, alpha === undefined ? 0.5 : alpha);
  },

  focus: function (x, y, z, holdSec) {
    this.tx = x; this.ty = y;
    this.targetZoom = z;
    this.hold = holdSec || 0;
  },

  zoomTo: function (z, holdSec) {
    this.targetZoom = z;
    this.hold = holdSec || 0;
  },

  update: function (dt) {
    var t = performance.now() / 1000;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    var s = this.trauma * this.trauma;
    this.ox = (Math.sin(t * 61.3) * 0.6 + Math.sin(t * 97.1 + 1.7) * 0.4) * 26 * s;
    this.oy = (Math.sin(t * 71.7 + 0.5) * 0.6 + Math.sin(t * 113.3) * 0.4) * 20 * s;
    if (this.hold > 0) {
      this.hold -= dt;
      if (this.hold <= 0) this.targetZoom = 1;
    }
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 7);
    var k = Math.min(1, dt * 5);
    this.fx += (this.tx - this.fx) * k;
    this.fy += (this.ty - this.fy) * k;
    this.flash = Math.max(0, this.flash - dt * 2.4);
  },

  apply: function (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(W / 2 + this.ox, H / 2 + this.oy);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.fx, -this.fy);
  }
};
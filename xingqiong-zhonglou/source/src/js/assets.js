"use strict";

var W = 720, H = 1280, FPS = 60;

var ASSETS = {
  titleBg: "assets/img/title_bg.jpg",
  stage1: "assets/img/stage_p1.jpg",
  stage2: "assets/img/stage_p2.jpg",
  stage3: "assets/img/stage_p3.jpg",
  bossIntro: "assets/img/boss_intro.jpg",
  bossFig: "assets/img/boss_fig.png",
  ending: "assets/img/ending_cg.jpg",
  figHero: "assets/img/fig_hero.png",
  figShen: "assets/img/fig_shen.png",
  figZhaotie: "assets/img/fig_zhaotie.png",
  figLinyi: "assets/img/fig_linyi.png",
  figBailu: "assets/img/fig_bailu.png",
  figChenmo: "assets/img/fig_chenmo.png",
  cutHero: "assets/img/cut_hero.jpg",
  cutShen: "assets/img/cut_shen.jpg",
  avHero: "assets/img/av_hero.jpg",
  avShen: "assets/img/av_shen.jpg",
  avZhaotie: "assets/img/av_zhaotie.jpg",
  avLinyi: "assets/img/av_linyi.jpg",
  avBailu: "assets/img/av_bailu.jpg",
  avChenmo: "assets/img/av_chenmo.jpg",
  avBoss: "assets/img/av_boss.jpg"
};

var AUDIO_FILES = {
  title: "assets/audio/bgm_title.ogg",
  l1: "assets/audio/bgm_l1.ogg",
  l2: "assets/audio/bgm_l2.ogg",
  l3: "assets/audio/bgm_l3.ogg",
  stingerPhase: "assets/audio/stinger_phase.ogg",
  stingerLast: "assets/audio/stinger_last.ogg",
  victory: "assets/audio/victory.ogg",
  defeat: "assets/audio/defeat.ogg"
};

var IMG = {};
var SIL = {};

function makeSilhouette(im) {
  try {
    var c = document.createElement("canvas");
    var k = Math.min(1, 720 / im.width);
    c.width = Math.max(1, Math.round(im.width * k));
    c.height = Math.max(1, Math.round(im.height * k));
    var x = c.getContext("2d");
    x.drawImage(im, 0, 0, c.width, c.height);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, c.width, c.height);
    return c;
  } catch (e) {
    return null;
  }
}

function loadImages() {
  var keys = Object.keys(ASSETS);
  return Promise.all(keys.map(function (k) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        IMG[k] = im;
        SIL[k] = makeSilhouette(im);
        res();
      };
      im.onerror = function () {
        console.warn("image failed", ASSETS[k]);
        res();
      };
      im.src = ASSETS[k];
    });
  }));
}

var _seed = 20261221;
function srand(s) { _seed = (s >>> 0) || 1; }
function rnd() {
  _seed = (_seed + 0x6D2B79F5) | 0;
  var t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rr(a, b) { return a + rnd() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
function easeOut(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }
function easeIn(t) { return Math.pow(clamp(t, 0, 1), 3); }
function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function $id(id) { return document.getElementById(id); }

var TIME = { scale: 1 };

function rawSleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function wait(ms) {
  if (typeof B !== "undefined" && B.headless) {
    B.elapsed += (ms || 0) / 1000 * 0.62;
    return Promise.resolve();
  }
  var remain = ms * (B.fast ? 0.5 : 1);
  return new Promise(function (resolve) {
    var step = 16;
    function tick() {
      if (typeof B !== "undefined" && B.paused) { setTimeout(tick, 40); return; }
      remain -= step;
      if (remain <= 0) resolve();
      else setTimeout(tick, step);
    }
    setTimeout(tick, step);
  });
}

var LAYOUT = {
  allyX: [76, 188, 300, 412, 524, 636],
  allyY: 962,
  allyH: 206,
  bossX: 468,
  bossY: 812,
  bossH: 432,
  addPos: [{ x: 122, y: 468 }, { x: 596, y: 448 }, { x: 128, y: 642 }]
};
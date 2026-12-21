"use strict";

var CTX = null;
var APP = { state: "loading" };

function resize() {
  var wrap = $id("stageWrap");
  if (!wrap) return;
  var r = wrap.getBoundingClientRect();
  if (r.width > 0) {
    wrap.style.setProperty("--u", (r.width / 720) + "px");
    wrap.style.setProperty("--ls", (r.width / 460).toFixed(5));
  }
}

function releaseCmd() {
  if (B.cmdResolve) {
    var r = B.cmdResolve;
    B.cmdResolve = null;
    B.awaitCmd = false;
    B.active = null;
    B.extraMode = false;
    r(null);
  }
}

var Game = {
  busyStart: false,

  startRun: async function (auto, diff, skipIntro) {
    if (this.busyStart) return;
    this.busyStart = true;
    try {
      AUDIO.mode = "battle";
      AUDIO.init();
      AUDIO.volume = Store.data.volume;
      AUDIO.muted = !!Store.data.muted;
      if (AUDIO.master) AUDIO.applyVolume();
      Store.set("diff", diff || "normal");
      AUDIO.stopTitle(0.4);
      APP.state = "battle";
      B.epoch = (B.epoch || 0) + 1;
      initBattle(diff || "normal");
      UI.setHudVisible(false);
      if (!skipIntro && !B.headless) {
        await UI.showNarration(TEXTS.narration);
        await UI.showBossIntro();
      }
      UI.setHudVisible(true);
      AUDIO.startBattle();
      AUDIO.setPhase(1);
      UI.setBubble(TEXTS.bossIntroLine, 3200);
      UI.syncSys();
      if (auto) setAuto(true);
      await openOpeningTechnique();
      B.running = true;
      B.startAt = performance.now();
      this.busyStart = false;
      await runLoop();
    } catch (err) {
      console.error(err);
      this.busyStart = false;
    }
  },

  restart: async function (diff) {
    if (this.busyStart) return;
    releaseCmd();
    B.abort = true; B.over = true; B.running = false; B.paused = false;
    this.busyStart = true;
    try {
      AUDIO.init();
      UI.closeModal();
      UI.hideAllOverlays();
      var d = diff || B.difficulty || Store.data.diff || "normal";
      var wasAuto = !!B.auto;
      Store.data.diff = d;
      Store.save();
      APP.state = "battle";
      B.epoch = (B.epoch || 0) + 1;
      initBattle(d);
      UI.setHudVisible(true);
      AUDIO.stopBattle(0.15);
      AUDIO.startBattle();
      AUDIO.setPhase(1);
      UI.setBubble(TEXTS.bossIntroLine, 2000);
      UI.syncSys();
      if (wasAuto) setAuto(true);
      await openOpeningTechnique();
      B.running = true;
      B.startAt = performance.now();
      this.busyStart = false;
      await runLoop();
    } catch (err) {
      console.error(err);
      this.busyStart = false;
    }
  },

  toLobby: function () {
    releaseCmd();
    B.abort = true; B.over = true; B.running = false; B.paused = false;
    TIME.scale = 1;
    CAM.reset();
    FX.clear();
    UI.closeModal();
    UI.hideAllOverlays();
    UI.setHudVisible(false);
    UI.setBarrier(false);
    UI.hideTitle();
    AUDIO.stopBattle(0.6);
    AUDIO.mode = "title";
    B.mode = "lobby";
    APP.state = "lobby";
    Shell.open("lobby");
    if (AUDIO.ctx) AUDIO.playTitle();
  },

  toTitle: function () {
    releaseCmd();
    B.abort = true; B.over = true; B.running = false; B.paused = false;
    TIME.scale = 1;
    CAM.reset();
    FX.clear();
    UI.closeModal();
    UI.hideAllOverlays();
    UI.setHudVisible(false);
    UI.setBarrier(false);
    $id("shRoot").classList.add("hidden");
    AUDIO.stopBattle(0.7);
    AUDIO.mode = "title";
    B.mode = "title";
    APP.state = "title";
    UI.showTitle();
    if (AUDIO.ctx) AUDIO.playTitle();
  },

  sim: async function (diff, seed) {
    releaseCmd();
    B.abort = true; B.over = true;
    UI.closeModal();
    UI.hideAllOverlays();
    APP.state = "battle";
    B.epoch = (B.epoch || 0) + 1;
    initBattle(diff || "normal", seed || 1);
    B.headless = true;
    B.auto = true;
    B.usedAuto = true;
    UI.setHudVisible(false);
    B.running = true;
    await openOpeningTechnique();
    await runLoop();
    var res = B.result || { win: false, reason: "timeout", rank: "-", time: B.elapsed, rounds: B.round, hitsTaken: B.hitsTaken, maxCombo: B.maxCombo, maxRank: B.maxRank, dealt: B.stats.dealt, adUsed: B.adUsed };
    res.trace = B.trace ? B.trace.slice() : [];
    B.headless = false;
    UI.closeModal();
    UI.setHudVisible(false);
    return JSON.parse(JSON.stringify(res));
  },

  runSims: async function (diff, n, startSeed) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var r = await this.sim(diff, (startSeed || 1000) + i * 7919);
      out.push(r);
    }
    return out;
  }
};

var _last = 0, _acc = 0;
function update(dt) {
  CAM.update(dt);
  FX.update(dt);
  if (!B.paused && !B.headless) CutIn.update(dt);
  R.update(dt);
  if (B.running && !B.paused && !B.over && B.mode === "battle" && !B.headless) B.elapsed += dt;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!_last) _last = now;
  var dt = Math.min(0.05, (now - _last) / 1000);
  _last = now;
  _acc += dt;
  var STEP = 1 / 60, n = 0;
  while (_acc >= STEP && n < 6) { update(STEP); _acc -= STEP; n++; }
  if (n === 6) _acc = 0;
  if (APP.state === "title" || APP.state === "battle") {
    if (!B.headless) UI.sync();
    R.render();
  }
}

function armAudio() {
  if (!AUDIO.ctx) {
    AUDIO.volume = Store.data.volume;
    AUDIO.muted = !!Store.data.muted;
    AUDIO.init().then(function () {
      if (APP.state === "title") AUDIO.playTitle();
    });
  }
  document.removeEventListener("pointerdown", armAudio);
  document.removeEventListener("keydown", armAudio);
}

async function boot() {
  Store.load();
  AUDIO.volume = Store.data.volume;
  AUDIO.muted = !!Store.data.muted;
  B.skipCut = !!Store.data.skipCut;
  await loadImages();
  UI.init();
  Shell.init();
  LegacyBattle.bind();
  Input.init();
  CTX = $id("stage").getContext("2d");
  FX.init();
  R.init();
  resize();
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) {
    try { new ResizeObserver(resize).observe($id("stageWrap")); } catch (e) {}
  }
  APP.state = "title";
  B.mode = "title";
  UI.showTitle();
  $id("loading").classList.add("hidden");
  document.addEventListener("pointerdown", armAudio);
  document.addEventListener("keydown", armAudio);
  requestAnimationFrame(frame);
}

window.addEventListener("DOMContentLoaded", boot);
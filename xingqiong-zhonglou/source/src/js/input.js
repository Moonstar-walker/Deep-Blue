"use strict";

var Input = {
  init: function () {
    var canvas = $id("stage");

    canvas.addEventListener("pointerdown", function (e) {
      if (B.guardActive) { UI.guardTap(); return; }
      if (APP.state !== "battle" || !B.awaitCmd || B.busy || B.paused) return;
      var r = canvas.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width * W;
      var y = (e.clientY - r.top) / r.height * H;
      var hit = null, i;
      for (i = 0; i < B.adds.length; i++) {
        var a = B.adds[i];
        if (!a.alive) continue;
        var p = LAYOUT.addPos[a.slot];
        if (p && Math.hypot(x - p.x, y - p.y) < 72) { hit = a; break; }
      }
      if (!hit && B.boss && B.boss.alive) {
        var bx = LAYOUT.bossX - 190, by = LAYOUT.bossY - 560, bw = 380, bh = 600;
        if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) hit = B.boss;
      }
      if (hit) {
        B.targetUid = hit.uid;
        AUDIO.sfx("select");
        var hp = unitPos(hit);
        FX.ring(hp.x, hp.y, "#ffe08a", 20, 110, 0.35, 4);
        UI.toast("目标：" + hit.name, 900);
      }
    }, { passive: true });

    window.addEventListener("keydown", function (e) {
      if (e.repeat) return;
      var tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      var key = e.key;

      if (Shell.cgActive) {
        if (key === " " || key === "Enter") { e.preventDefault(); Shell.cgNext(); }
        else if (key === "Escape") Shell.cgEnd();
        return;
      }
      if (APP.state === "legacy") {
        if (key === "Escape") { e.preventDefault(); LegacyBattle.quit(); }
        else if (key === "m" || key === "M") UI.toggleMute();
        return;
      }
      if (APP.state === "lobby") {
        if (key === "m" || key === "M") { UI.toggleMute(); return; }
        if (key === "Escape") {
          var ov = $id("overlay");
          if (ov && !ov.classList.contains("hidden")) { Shell.closePanel(); return; }
          var cur = $id("shRoot").querySelector(".screen.active");
          if (cur && cur.id !== "scr-lobby") Shell.open("lobby");
        }
        return;
      }

      if (!UI.el.narration.classList.contains("hidden")) {
        if (key === " " || key === "Enter") { e.preventDefault(); UI.el.narration.click(); }
        if (key === "Escape") UI.el.narSkip.click();
        return;
      }
      if (!UI.el.ending.classList.contains("hidden")) {
        if (key === " " || key === "Enter") { e.preventDefault(); UI.el.ending.click(); }
        return;
      }
      if (B.guardActive && (key === " " || key === "Enter")) { e.preventDefault(); UI.guardTap(); return; }
      if (key === "Tab") { e.preventDefault(); if (B.mode === "battle" && !B.over) setAuto(!B.auto); return; }
      if (key === "Escape") {
        e.preventDefault();
        if (B.mode === "battle" && !B.over) {
          if (B.paused) { if (UI.modalKind === "pause") { UI.closeModal(); setPaused(false); } }
          else if (!UI.modalKind) setPaused(true);
        }
        return;
      }
      if (key === "r" || key === "R") {
        if (B.mode === "result" || (B.paused && B.mode === "battle")) { UI.closeModal(); Game.restart(); }
        return;
      }
      if (key === "m" || key === "M") { UI.toggleMute(); return; }
      if (B.mode !== "battle" || B.over || B.paused || B.headless) return;
      if (key === "f" || key === "F") { setFast(!B.fast); return; }
      if (key >= "1" && key <= "6") {
        var u = B.allies[parseInt(key, 10) - 1];
        if (u) tryCastUlt(u);
        return;
      }
      if (key === "a" || key === "A" || key === "ArrowLeft" || key === "d" || key === "D" || key === "ArrowRight") {
        if (B.awaitCmd && !B.busy) cycleTarget();
        return;
      }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        AUDIO.suspend(true);
        if (APP.state === "battle" && B.mode === "battle" && !B.over && !B.paused && !B.headless && !UI.modalKind) setPaused(true);
      } else {
        AUDIO.suspend(false);
      }
    });

    window.addEventListener("blur", function () {
      if (APP.state === "battle" && B.mode === "battle" && !B.over && !B.paused && !B.headless && !B.transition && !UI.modalKind) setPaused(true);
    });
  }
};
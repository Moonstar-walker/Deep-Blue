"use strict";

function fmtTime(sec) {
  sec = Math.max(0, sec);
  var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
}

var UI = {
  el: {},
  cards: [],
  toastTimer: 0,
  bubbleTimer: 0,
  bannerTimer: 0,
  biTimer: 0,
  guardTimer: 0,
  guardCb: null,
  modalKind: null,
  lagHp: 0,
  rankShown: -1,
  _orderSig: "",
  _statesSig: "",
  _spSig: "",
  _hint: "",
  _cache: {},

  init: function () {
    var self = this;
    var ids = ["hud", "title", "banner", "narration", "narSkip", "bossIntro", "adOverlay", "adCount", "ending", "edLines",
      "modalLayer", "toast", "fader", "loading", "stageWrap", "stage",
      "roundTxt", "timerTxt", "btnAuto", "btnFast", "btnSkipCut", "btnPause", "btnMute", "phaseTxt",
      "hpLag", "hpFill", "hpTxt", "shieldBar", "shieldFill", "breakBar", "breakFill", "breakLbl", "bossStates", "barrierTag",
      "orderBar", "rankTxt", "comboTxt", "bossLine", "bossLineTxt", "turnHint", "partyRow", "spPips", "spMaxTxt",
      "cmdBar", "btnBasic", "btnSkill", "btnUlt", "btnTarget", "basicSub", "skillSub", "ultSub", "targetSub",
      "guardPrompt", "nameInput", "btnStart", "btnFinale", "btnDemo", "btnDiff", "btnHelp", "btnTitleMute", "bestTxt"];
    for (var i = 0; i < ids.length; i++) this.el[ids[i]] = $id(ids[i]);
    this.el.narLines = document.querySelector("#narration .narLines");
    this.el.bnSub = document.querySelector("#banner .bnSub");
    this.el.bnTitle = document.querySelector("#banner .bnTitle");
    this.el.edHint = document.querySelector("#ending .edHint");
    this.el.guardRing = document.querySelector("#guardPrompt .gRing");

    this.el.cmdBar.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || b.disabled) return;
      cmdClick(b.dataset.cmd);
    });
    ["btnAuto", "btnFast", "btnSkipCut", "btnPause", "btnMute"].forEach(function (id) { self.el[id].addEventListener("click", function () { self.sysClick(id); }); });

    this.el.btnStart.addEventListener("click", function () { AUDIO.sfx("click"); self.armAudioFromGesture(); Shell.enterFromTitle(); });
    this.el.btnFinale.addEventListener("click", function () { AUDIO.sfx("click"); self.armAudioFromGesture(); Shell.startFinale(); });
    this.el.btnDemo.addEventListener("click", function () { AUDIO.sfx("click"); self.armAudioFromGesture(); Shell.startFinaleAuto(); });
    this.el.btnDiff.addEventListener("click", function () {
      var d = Store.data.diff === "hell" ? "normal" : "hell";
      Store.set("diff", d);
      AUDIO.sfx("click");
      self.updateTitleTexts();
    });
    this.el.btnHelp.addEventListener("click", function () { AUDIO.sfx("click"); self.helpModal(); });
    this.el.btnTitleMute.addEventListener("click", function () { self.toggleMute(); });
    this.el.nameInput.addEventListener("input", function () {
      Store.set("name", self.el.nameInput.value.trim().slice(0, 8));
    });
    this.el.nameInput.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Enter") self.el.nameInput.blur(); });

    Store.data.diff = Store.data.diff === "hell" ? "hell" : "normal";
    this.updateTitleTexts();
  },

  armAudioFromGesture: function () {
    if (!AUDIO.ctx) {
      AUDIO.volume = Store.data.volume; AUDIO.muted = !!Store.data.muted;
      AUDIO.init();
    }
  },

  sysClick: function (id) {
    if (id === "btnAuto") { setAuto(!B.auto); AUDIO.sfx("click"); }
    else if (id === "btnFast") { setFast(!B.fast); AUDIO.sfx("click"); }
    else if (id === "btnSkipCut") { setSkipCut(!B.skipCut); AUDIO.sfx("click"); }
    else if (id === "btnPause") { AUDIO.sfx("click"); if (B.mode === "battle" && !B.over) setPaused(!B.paused); }
    else if (id === "btnMute") { this.toggleMute(); }
  },

  toggleMute: function () {
    AUDIO.muted = !AUDIO.muted;
    Store.set("muted", AUDIO.muted);
    AUDIO.applyVolume();
    this.updateTitleTexts();
    this.syncSys();
  },

  updateTitleTexts: function () {
    var hell = Store.data.diff === "hell";
    this.el.btnDiff.textContent = "难度 · " + (hell ? "Hell" : "Normal");
    this.el.btnDiff.classList.toggle("hell", hell);
    this.el.btnTitleMute.textContent = AUDIO.muted ? "✕ 静音中" : "♪ 音量";
    var best = Store.data.best && Store.data.best[Store.data.diff];
    if (best) {
      this.el.bestTxt.textContent = "最佳记录：" + best.rank + " · " + fmtTime(best.time) + " · 最高连携 " + best.maxRank + " · 受击 " + best.hits;
    } else {
      this.el.bestTxt.textContent = "尚无 " + (hell ? "Hell" : "Normal") + " 通关记录";
    }
    if (this.el.nameInput && document.activeElement !== this.el.nameInput) {
      this.el.nameInput.value = Store.data.name || "";
    }
  },

  showTitle: function () {
    this.el.hud.classList.add("hidden");
    this.el.title.classList.remove("off");
    this.hideAllOverlays();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.updateTitleTexts();
  },
  hideTitle: function () {
    this.el.title.classList.add("off");
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  },

  hideAllOverlays: function () {
    this.el.banner.classList.add("hidden");
    this.el.narration.classList.add("hidden");
    this.el.bossIntro.classList.add("hidden");
    this.el.adOverlay.classList.add("hidden");
    this.el.ending.classList.add("hidden");
    this.el.guardPrompt.classList.add("hidden");
    this.el.bossLine.classList.add("hidden");
    this.el.modalLayer.classList.add("hidden");
    this.el.modalLayer.innerHTML = "";
    clearTimeout(this.bannerTimer);
    clearTimeout(this.bubbleTimer);
  },

  setHudVisible: function (v) {
    this.el.hud.classList.toggle("hidden", !v);
  },

  setupBattle: function () {
    var self = this;
    this.el.title.classList.add("off");
    this.hideAllOverlays();
    this.el.hud.classList.remove("hidden");
    this.el.hud.className = "p1";
    this.el.cmdBar.classList.add("busy");
    var row = this.el.partyRow;
    row.innerHTML = "";
    this.cards = [];
    for (var i = 0; i < B.allies.length; i++) {
      (function (u) {
        var d = document.createElement("div");
        d.className = "pc";
        d.innerHTML = '<div class="ava"><img alt=""></div><div class="nm"></div><div class="path"></div>' +
          '<div class="ph"><i></i><div class="psh"></div></div><div class="pe"><i></i></div>';
        d.querySelector(".ava img").src = u.tpl.av;
        d.querySelector(".nm").textContent = u.name;
        d.querySelector(".path").textContent = "命途 · " + u.tpl.path;
        d.addEventListener("click", function () { tryCastUlt(u); });
        row.appendChild(d);
        self.cards.push({ el: d, hp: d.querySelector(".ph i"), sh: d.querySelector(".psh"), en: d.querySelector(".pe i") });
      })(B.allies[i]);
    }
    this.lagHp = B.boss.maxHp;
    this.rankShown = -1;
    this._orderSig = "";
    this._statesSig = "-";
    this._spSig = "";
    this._hint = "";
    this._cache = {};
    this.el.bossStates.innerHTML = "";
    this.el.orderBar.innerHTML = "";
    this.el.hud.classList.remove("cutin-on");
    this.el.barrierTag.classList.add("hidden");
    this.el.breakBar.classList.remove("locked");
    this.el.turnHint.textContent = "星铃 登场";
    this.el.rankTxt.classList.remove("pop");
    this.setPhase(1);
    this.syncSys();
    this.sync();
  },

  setPhase: function (n) {
    this.el.phaseTxt.textContent = n === 1 ? "PHASE 1 · 夜场开播" : n === 2 ? "PHASE 2 · 逆行钟盘" : "FINAL · 终焉报时";
    this.el.hud.className = "p" + n;
  },

  setBarrier: function (on) {
    this.el.barrierTag.classList.toggle("hidden", !on);
    this.sync();
  },

  setCmdVisible: function (v) {
    this.el.cmdBar.classList.toggle("busy", !v);
  },

  openCommand: function (u, extra) {
    this.el.cmdBar.classList.remove("busy");
    this.el.turnHint.textContent = (extra ? "紧急指令 · " : "▶ ") + u.name + " 的回合 · 选择行动";
    this._hint = "";
    AUDIO.sfx("tick");
  },

  closeCommand: function () {
    this.el.cmdBar.classList.add("busy");
    this.el.turnHint.textContent = "行动结算中…";
    this._hint = "";
  },

  syncSys: function () {
    var e = this.el;
    if (!e.btnAuto) return;
    e.btnAuto.classList.toggle("on", !!B.auto);
    e.btnFast.classList.toggle("on", !!B.fast);
    e.btnFast.textContent = B.fast ? "×2" : "×1";
    e.btnSkipCut.classList.toggle("on", !!B.skipCut);
    var mt = e.btnMute || e.btnTitleMute;
    if (mt) { e.btnMute.textContent = AUDIO.muted ? "✕" : "♪"; e.btnMute.classList.toggle("on", AUDIO.muted); }
    if (e.btnTitleMute) e.btnTitleMute.textContent = AUDIO.muted ? "✕ 静音中" : "♪ 音量";
  },

  toast: function (msg, ms) {
    var t = this.el.toast;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(function () { t.classList.remove("show"); }, ms || 1700);
  },

  setBubble: function (text, ms) {
    clearTimeout(this.bubbleTimer);
    var box = this.el.bossLine, tx = this.el.bossLineTxt;
    if (!text) { box.classList.add("hidden"); return; }
    tx.textContent = text;
    box.classList.remove("hidden");
    var self = this;
    this.bubbleTimer = setTimeout(function () { box.classList.add("hidden"); }, ms || 2200);
  },

  banner: function (title, sub, dur) {
    var b = this.el.banner;
    this.el.bnTitle.textContent = title;
    this.el.bnSub.textContent = sub || "";
    b.classList.remove("hidden", "out");
    b.style.animation = "none";
    void b.offsetWidth;
    b.style.animation = "";
    clearTimeout(this.bannerTimer);
    var self = this;
    this.bannerTimer = setTimeout(function () {
      b.classList.add("out");
      setTimeout(function () { b.classList.add("hidden"); b.classList.remove("out"); }, 400);
    }, dur || 2400);
  },

  showGuard: function (ms, cb) {
    var g = this.el.guardPrompt;
    this.guardCb = cb;
    g.classList.remove("hidden");
    g.style.setProperty("--gd", ms + "ms");
    var ring = this.el.guardRing;
    ring.style.animation = "none";
    void ring.offsetWidth;
    ring.style.animation = "";
    clearTimeout(this.guardTimer);
    var self = this;
    this.guardTimer = setTimeout(function () { if (self.guardCb === cb) cb(false); }, ms);
  },

  hideGuard: function () {
    clearTimeout(this.guardTimer);
    this.guardCb = null;
    this.el.guardPrompt.classList.add("hidden");
  },

  guardTap: function () {
    if (B.guardActive) B.guardActive(true);
  },

  guardFlash: function () {
    var g = this.el.guardPrompt;
    g.classList.remove("hidden");
    g.style.setProperty("--gd", "420ms");
    var ring = this.el.guardRing;
    ring.style.animation = "none";
    void ring.offsetWidth;
    ring.style.animation = "";
    var self = this;
    clearTimeout(this.guardTimer);
    this.guardTimer = setTimeout(function () { g.classList.add("hidden"); }, 430);
  },

  showAd: function (sec) {
    var box = this.el.adOverlay, cnt = this.el.adCount;
    box.classList.remove("hidden");
    var n = sec;
    cnt.textContent = String(n);
    var timer = setInterval(function () {
      n--;
      if (n <= 0) {
        clearInterval(timer);
        cnt.textContent = "0";
        setTimeout(function () { box.classList.add("hidden"); }, 350);
      } else cnt.textContent = String(n);
    }, 1000);
  },

  openModal: function (html, after, kind) {
    var layer = this.el.modalLayer;
    layer.innerHTML = '<div class="modal">' + html + '</div>';
    layer.classList.remove("hidden");
    this.modalKind = kind || "generic";
    if (after) after(layer.querySelector(".modal"));
  },

  closeModal: function () {
    this.el.modalLayer.classList.add("hidden");
    this.el.modalLayer.innerHTML = "";
    this.modalKind = null;
  },

  adModal: function () {
    var self = this;
    return new Promise(function (resolve) {
      self.openModal(
        '<h2>应急广告位</h2>' +
        '<p style="text-align:center">「叮——检测到宿主濒临失败。<br>是否观看一段广告，换取全员复活续战？」</p>' +
        '<div class="mBtns"><button class="mBtn gold" id="adYes">观看广告 · 复活续战</button>' +
        '<button class="mBtn" id="adNo">放弃挑战</button></div>' +
        '<p style="text-align:center;font-size:calc(var(--u)*13);color:#a99bd0;margin-top:calc(var(--u)*10)">模拟 3 秒广告 · 不占天命浏览次数</p>',
        function (root) {
          root.querySelector("#adYes").onclick = function () { self.closeModal(); AUDIO.sfx("click"); resolve(true); };
          root.querySelector("#adNo").onclick = function () { self.closeModal(); AUDIO.sfx("click"); resolve(false); };
        }, "ad"
      );
    });
  },

  blessingModal: function (choices, title, sub) {
    var self = this;
    return new Promise(function (resolve) {
      var html = '<h2>' + (title || "天命广告祝福") + '</h2><p style="text-align:center;margin-bottom:calc(var(--u)*12)">' + (sub || "星轨升空，钟声停顿。选择一条午夜特供祝福：") + '</p>';
      for (var i = 0; i < choices.length; i++) {
        var b = choices[i];
        html += '<button class="blessCard" data-i="' + i + '"><span class="bIcon">' + b.ch + '</span><span><span class="bName">' + b.n + '</span><span class="bDesc" style="display:block">' + b.d + '</span></span></button>';
      }
      self.openModal(html, function (root) {
        var btns = root.querySelectorAll(".blessCard");
        for (var j = 0; j < btns.length; j++) {
          btns[j].onclick = function () {
            AUDIO.sfx("ad");
            var idx = parseInt(this.dataset.i, 10);
            self.closeModal();
            resolve(choices[idx]);
          };
        }
      }, "bless");
    });
  },

  helpModal: function () {
    var self = this;
    var html = '<h2>操作说明</h2>';
    for (var i = 0; i < TEXTS.help.length; i++) {
      html += '<div class="helpRow"><b>' + TEXTS.help[i][0] + '</b><span>' + TEXTS.help[i][1] + '</span></div>';
    }
    html += '<div class="mBtns"><button class="mBtn gold" id="helpOk">知道了</button></div>';
    this.openModal(html, function (root) {
      root.querySelector("#helpOk").onclick = function () { self.closeModal(); AUDIO.sfx("click"); };
    }, "help");
  },

  pauseModal: function () {
    var self = this;
    var html = '<h2>暂停</h2>' +
      '<div class="volRow"><span>音量</span><input id="volRange" type="range" min="0" max="100" value="' + Math.round(AUDIO.volume * 100) + '"><span id="volVal">' + Math.round(AUDIO.volume * 100) + '</span></div>' +
      '<div class="mBtns">' +
      '<button class="mBtn gold" id="pmResume">继续战斗</button>' +
      '<button class="mBtn" id="pmRestart">重新开始</button>' +
      '<button class="mBtn" id="pmLobby">返回大厅</button>' +
      '<button class="mBtn" id="pmTitle">返回标题</button>' +
      '<button class="mBtn small" id="pmAuto">Auto：' + (B.auto ? "开" : "关") + '</button>' +
      '<button class="mBtn small" id="pmSkip">跳过演出：' + (B.skipCut ? "开" : "关") + '</button>' +
      '<button class="mBtn small" id="pmHelp">操作说明</button>' +
      '</div>';
    this.openModal(html, function (root) {
      root.querySelector("#pmResume").onclick = function () { self.closeModal(); setPaused(false); };
      root.querySelector("#pmRestart").onclick = function () { self.closeModal(); Game.restart(); };
      root.querySelector("#pmLobby").onclick = function () { self.closeModal(); Game.toLobby(); };
      root.querySelector("#pmTitle").onclick = function () { self.closeModal(); Game.toTitle(); };
      root.querySelector("#pmAuto").onclick = function () { setAuto(!B.auto); this.textContent = "Auto：" + (B.auto ? "开" : "关"); };
      root.querySelector("#pmSkip").onclick = function () { setSkipCut(!B.skipCut); this.textContent = "跳过演出：" + (B.skipCut ? "开" : "关"); };
      root.querySelector("#pmHelp").onclick = function () {
        var inPause = B.paused;
        self.helpModal();
        var ok = self.el.modalLayer.querySelector("#helpOk");
        if (ok && inPause) ok.onclick = function () { self.closeModal(); self.pauseModal(); };
      };
      root.querySelector("#volRange").oninput = function (e) {
        var v = parseInt(e.target.value, 10) / 100;
        AUDIO.volume = v;
        AUDIO.muted = false;
        AUDIO.applyVolume();
        root.querySelector("#volVal").textContent = Math.round(v * 100);
        Store.set("volume", v);
        self.syncSys();
      };
    }, "pause");
  },

  setPaused: function (on) {
    if (on) {
      if (this.modalKind && this.modalKind !== "pause") return;
      this.pauseModal();
    } else { this.closeModal(); AUDIO.sfx("click"); }
  },

  showResult: function (r) {
    var self = this;
    this.el.hud.classList.add("hidden");
    this.setBubble("", 0);
    var diffName = r.difficulty === "hell" ? "Hell" : "Normal";
    var html;
    if (r.win) {
      html = '<h2>终幕落幕</h2><div class="resRank">' + r.rank + '</div><div class="resSub">' + diffName + ' · 通关评价' + (r.auto ? ' · Auto' : '') + '</div>' +
        '<div class="resThumb"><img src="' + ASSETS.ending + '" alt=""></div>' +
        '<div class="resGrid">' +
        '<div class="resItem"><div class="rk">通关时间</div><div class="rv">' + fmtTime(r.time) + '</div></div>' +
        '<div class="resItem"><div class="rk">最高连携</div><div class="rv">' + r.maxRank + ' · ' + r.maxCombo + '</div></div>' +
        '<div class="resItem"><div class="rk">受击数</div><div class="rv">' + r.hitsTaken + '</div></div>' +
        '<div class="resItem"><div class="rk">总回合数</div><div class="rv">' + r.rounds + ' / 30</div></div>' +
        '<div class="resItem"><div class="rk">击破次数</div><div class="rv">' + r.breaks + '</div></div>' +
        '<div class="resItem"><div class="rk">总伤害</div><div class="rv">' + fmt(r.dealt) + '</div></div>' +
        '</div>';
      var best = Store.data.best && Store.data.best[r.difficulty];
      if (best) html += '<div class="resBest">最佳记录：' + best.rank + ' · ' + fmtTime(best.time) + ' · 连携 ' + best.maxRank + ' · 受击 ' + best.hits + '</div>';
      if (r.adUsed) html += '<div class="resBest" style="color:#b9a9e0">本局曾使用应急广告位复活</div>';
      html += '<div class="mBtns"><button class="mBtn gold" id="rsAgain">再来一次 (R)</button><button class="mBtn" id="rsLobby">返回大厅</button>' +
        '<button class="mBtn" id="rsTitle">返回标题</button>' +
        '<button class="mBtn small" id="rsDiff">切换难度 · ' + (r.difficulty === "hell" ? "Normal" : "Hell") + '</button></div>';
    } else {
      html = '<h2>挑战失败</h2><div class="resRank" style="font-size:calc(var(--u)*72);background:linear-gradient(180deg,#ffd0d0,#c05070);-webkit-background-clip:text;background-clip:text">' + (r.reason || "力竭") + '</div>' +
        '<div class="resSub">' + diffName + ' · 已坚持 ' + r.rounds + ' 回合</div>' +
        '<div class="resGrid"><div class="resItem"><div class="rk">挑战时间</div><div class="rv">' + fmtTime(r.time) + '</div></div>' +
        '<div class="resItem"><div class="rk">最高连携</div><div class="rv">' + r.maxRank + ' · ' + r.maxCombo + '</div></div>' +
        '<div class="resItem"><div class="rk">受击数</div><div class="rv">' + r.hitsTaken + '</div></div>' +
        '<div class="resItem"><div class="rk">总伤害</div><div class="rv">' + fmt(r.dealt) + '</div></div></div>' +
        '<div class="mBtns"><button class="mBtn gold" id="rsAgain">再来一次 (R)</button><button class="mBtn" id="rsLobby">返回大厅</button><button class="mBtn" id="rsTitle">返回标题</button></div>';
    }
    this.openModal(html, function (root) {
      root.querySelector("#rsAgain").onclick = function () { self.closeModal(); Game.restart(); };
      root.querySelector("#rsTitle").onclick = function () { self.closeModal(); Game.toTitle(); };
      var lb = root.querySelector("#rsLobby");
      if (lb) lb.onclick = function () { self.closeModal(); Game.toLobby(); };
      var dd = root.querySelector("#rsDiff");
      if (dd) dd.onclick = function () { self.closeModal(); Game.restart(r.difficulty === "hell" ? "normal" : "hell"); };
    }, "result");
    if (r.win) AUDIO.sfx("win");
  },

  showNarration: function (lines) {
    var self = this;
    return new Promise(function (resolve) {
      if (B.headless) { resolve(); return; }
      var root = self.el.narration, box = self.el.narLines;
      box.innerHTML = "";
      root.classList.remove("hidden");
      var idx = 0, done = false, timer = 0;
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        root.classList.add("hidden");
        root.onclick = null;
        self.el.narSkip.onclick = null;
        resolve();
      }
      function next() {
        if (done) return;
        if (idx >= lines.length) { finish(); return; }
        var prev = box.querySelectorAll("p");
        for (var i = 0; i < prev.length; i++) prev[i].classList.add("dim");
        var p = document.createElement("p");
        p.textContent = lines[idx];
        box.appendChild(p);
        while (box.children.length > 2) box.removeChild(box.firstChild);
        idx++;
        clearTimeout(timer);
        timer = setTimeout(next, 3000);
      }
      root.onclick = function () { AUDIO.sfx("tick"); next(); };
      self.el.narSkip.onclick = function (e) { e.stopPropagation(); finish(); };
      next();
    });
  },

  showBossIntro: function () {
    var self = this;
    return new Promise(function (resolve) {
      if (B.headless) { resolve(); return; }
      var root = self.el.bossIntro;
      root.classList.remove("hidden");
      var img = root.querySelector("img");
      img.style.animation = "none"; void img.offsetWidth; img.style.animation = "";
      var txt = root.querySelector(".biText");
      txt.style.animation = "none"; void txt.offsetWidth; txt.style.animation = "";
      AUDIO.sfx("bell", { f: 196 });
      clearTimeout(self.biTimer);
      self.biTimer = setTimeout(function () { root.classList.add("hidden"); resolve(); }, B.auto ? 2500 : 3200);
    });
  },

  playEnding: function () {
    var self = this;
    if (B.headless) return Promise.resolve();
    return new Promise(function (resolve) {
      var lines = TEXTS.ending;
      var root = self.el.ending;
      var box = self.el.edLines;
      box.innerHTML = "";
      root.classList.remove("hidden");
      var idx = 0, done = false, timer = 0;
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        root.classList.add("hidden");
        root.onclick = null;
        resolve();
      }
      function next() {
        if (done) return;
        if (idx >= lines.length) { finish(); return; }
        var p = document.createElement("p");
        p.textContent = lines[idx];
        box.appendChild(p);
        idx++;
        clearTimeout(timer);
        timer = setTimeout(next, B.auto ? 1500 : 3800);
      }
      root.onclick = function () { AUDIO.sfx("tick"); next(); };
      next();
    });
  },

  sync: function () {
    if (!B.boss || !this.cards || !this.cards.length) return;
    var e = this.el, c = this._cache;
    var co = !!(typeof CutIn !== "undefined" && CutIn.active);
    if (c.co !== co) { c.co = co; e.hud.classList.toggle("cutin-on", co); }
    var b = B.boss;
    var hpP = clamp(b.hp / b.maxHp, 0, 1);
    if (this.lagHp < b.hp) this.lagHp = b.hp;
    this.lagHp += (b.hp - this.lagHp) * 0.03;
    if (this.lagHp - b.hp < 3) this.lagHp = b.hp;
    var s1 = (hpP * 100).toFixed(2), s2 = (clamp(this.lagHp / b.maxHp, 0, 1) * 100).toFixed(2);
    if (c.hp !== s1) { c.hp = s1; e.hpFill.style.width = s1 + "%"; }
    if (c.lag !== s2) { c.lag = s2; e.hpLag.style.width = s2 + "%"; }
    var htxt = fmt(b.hp) + " / " + fmt(b.maxHp);
    if (c.htxt !== htxt) { c.htxt = htxt; e.hpTxt.textContent = htxt; }

    var shw = b.shield > 0 ? clamp(b.shield / (b.maxHp * 0.12), 0, 1) * 100 : 0;
    e.shieldFill.style.width = shw.toFixed(1) + "%";
    e.shieldFill.parentNode.style.opacity = b.shield > 0 ? 1 : 0.4;

    var brw = clamp(b.breakGauge / b.breakMax, 0, 1) * 100;
    e.breakFill.style.width = brw.toFixed(1) + "%";
    var locked = b.invuln || b.stun > 0;
    var brl = locked ? (b.stun > 0 ? (b.fatigued ? "力竭硬直" : "破防硬直") : "屏障锁定") : "破防 " + Math.round(brw) + "%";
    if (c.brl !== brl) { c.brl = brl; e.breakLbl.textContent = brl; }
    if (c.locked !== locked) { c.locked = locked; e.breakBar.classList.toggle("locked", locked); }

    // states
    var parts = [];
    if (b.invuln) parts.push('<span class="bs gold">星穹屏障</span>');
    if (b.stun > 0) parts.push('<span class="bs gold">' + (b.fatigued ? "力竭" : "破防硬直") + "</span>");
    if (b.charging) parts.push('<span class="bs red">蓄力中</span>');
    if (b.st.defDown) parts.push('<span class="bs gold">破甲</span>');
    if (b.st.vuln) parts.push('<span class="bs gold">易伤 +' + Math.round(b.st.vuln[0] * 100) + "%</span>");
    if (b.st.fragile) parts.push('<span class="bs red">受损 +' + Math.round(b.st.fragile[0] * 100) + "%</span>");
    if (b.st.atkDown) parts.push('<span class="bs cyan">攻击 -' + Math.round(b.st.atkDown[0] * 100) + "%</span>");
    if (b.st.atkUp) parts.push('<span class="bs red">攻击 +' + Math.round(b.st.atkUp[0] * 100) + "%</span>");
    var sig = parts.join("");
    if (sig !== this._statesSig) { this._statesSig = sig; e.bossStates.innerHTML = sig; }

    // round & timer
    var rt = "回合 " + Math.min(B.round, B.maxRounds) + "/" + B.maxRounds;
    if (c.rt !== rt) { c.rt = rt; e.roundTxt.textContent = rt; }
    var low = B.round > B.maxRounds - 10;
    if (c.low !== low) { c.low = low; e.roundTxt.classList.toggle("low", low); }
    var tt = fmtTime(B.elapsed);
    if (c.tt !== tt) { c.tt = tt; e.timerTxt.textContent = tt; }

    // rank / combo
    if (this.rankShown !== B.rankIdx) {
      if (this.rankShown >= 0 && B.rankIdx > this.rankShown) {
        e.rankTxt.classList.remove("pop"); void e.rankTxt.offsetWidth; e.rankTxt.classList.add("pop");
      }
      this.rankShown = B.rankIdx;
      e.rankTxt.textContent = RANKS[B.rankIdx];
      e.rankTxt.style.color = RANK_COLORS[B.rankIdx];
    }
    var ct = "连携 " + Math.round(B.combo);
    if (c.ct !== ct) { c.ct = ct; e.comboTxt.textContent = ct; }

    // order bar
    var list = allUnits().filter(function (u) { return u.alive; });
    list.sort(function (a, b2) { return a.av - b2.av; });
    if (list.length > 8) list = list.slice(0, 8);
    var osig = "";
    for (var i = 0; i < list.length; i++) osig += list[i].uid + ":" + Math.round(list[i].av * 3) + ":" + (list[i].uid === B.currentUid ? 1 : 0) + ";";
    if (osig !== this._orderSig) {
      this._orderSig = osig;
      var oh = "";
      for (i = 0; i < list.length; i++) {
        var u = list[i];
        var av = Math.max(0, Math.round(u.av));
        var ava = "";
        if (u.kind === "boss") ava = '<img src="' + ASSETS.avBoss + '" alt="">';
        else if (u.kind === "add") ava = '<span class="oiCh enemy">' + (u.addType === "gear" ? "齿" : "弹") + "</span>";
        else ava = '<img src="' + u.tpl.av + '" alt="">';
        oh += '<div class="oi' + (u.uid === B.currentUid ? " cur" : "") + (u.kind === "boss" ? " boss" : "") + '">' + ava +
          '<div class="oiInfo"><span class="oiNm">' + u.name + '</span><span class="oiAv">' + av + "</span></div></div>";
      }
      e.orderBar.innerHTML = oh;
    }

    // party cards
    for (i = 0; i < B.allies.length; i++) {
      var a = B.allies[i], card = this.cards[i];
      if (!card) continue;
      card.hp.style.width = clamp(a.hp / a.maxHp, 0, 1) * 100 + "%";
      card.sh.style.width = Math.min(100, (a.shield / (a.maxHp * 0.4)) * 100) + "%";
      card.en.style.width = clamp(a.energy / a.energyMax, 0, 1) * 100 + "%";
      var isCur = a.uid === B.currentUid && a.alive;
      if (card.el._cur !== isCur) { card.el._cur = isCur; card.el.classList.toggle("cur", isCur); }
      var ready = a.alive && a.energy >= a.energyMax;
      if (card.el._ready !== ready) { card.el._ready = ready; card.el.classList.toggle("ready", ready); }
      var dead = !a.alive;
      if (card.el._dead !== dead) { card.el._dead = dead; card.el.classList.toggle("dead", dead); }
    }

    // sp
    var spSig = B.sp + "/" + B.spMax;
    if (spSig !== this._spSig) {
      this._spSig = spSig;
      var ph = "";
      for (i = 0; i < B.spMax; i++) ph += '<i class="pip' + (i < B.sp ? " on" : "") + '"></i>';
      e.spPips.innerHTML = ph;
      e.spMaxTxt.textContent = B.sp + "/" + B.spMax;
    }

    // command bar
    var act = B.active;
    var canCmd = B.awaitCmd && !B.busy && !!act;
    if (c.canCmd !== canCmd) {
      c.canCmd = canCmd;
      e.btnBasic.disabled = !canCmd;
      e.btnTarget.disabled = !canCmd;
    }
    var canSkill = canCmd && act && B.sp >= (act.tpl.skill.sp || 1);
    if (c.canSkill !== canSkill) { c.canSkill = canSkill; e.btnSkill.disabled = !canSkill; }
    var canUlt = canCmd && act && act.alive && act.energy >= act.energyMax;
    if (c.canUlt !== canUlt) { c.canUlt = canUlt; e.btnUlt.disabled = !canUlt; e.btnUlt.classList.toggle("ready", !!canUlt); }
    var sl = act ? act.tpl.skill.n : "战技";
    if (c.sl !== sl) { c.sl = sl; e.btnSkill.querySelector("em").textContent = sl; }
    var ss = act ? "−" + (act.tpl.skill.sp || 1) + " 战技点 · " + Math.round((act.tpl.skill.ratio || 0) * 100) + "%" : "选择角色";
    if (c.ss !== ss) { c.ss = ss; e.skillSub.textContent = ss; }
    var us = act ? "能量 " + Math.floor(act.energy / act.energyMax * 100) + "%" : "—";
    if (c.us !== us) { c.us = us; e.ultSub.textContent = us; }
    var tgt = pickTarget(B.targetUid);
    var ts = tgt ? tgt.name : "—";
    if (c.ts !== ts) { c.ts = ts; e.targetSub.textContent = ts; }

    // hint
    if (c.hint !== this._hint) { c.hint = this._hint; }
    if (!B.awaitCmd || B.busy) {
      var hint = B.transition ? "演出中…" : (B.auto ? "Auto 托管中…" : "行动进行中…");
      if (c.autoHint !== hint) { c.autoHint = hint; if (!B.awaitCmd) e.turnHint.textContent = hint; }
    }
  }
};
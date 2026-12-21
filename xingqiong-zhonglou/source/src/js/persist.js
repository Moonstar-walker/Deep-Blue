"use strict";

var SAVE_KEY = "xqzl_save_v1";

var Store = {
  data: {
    name: "",
    volume: 0.8,
    muted: false,
    diff: "normal",
    skipCut: false,
    helpSeen: false,
    best: { normal: null, hell: null }
  },
  load: function () {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var d = JSON.parse(raw);
        for (var k in d) this.data[k] = d[k];
      }
    } catch (e) {}
    if (!this.data.best) this.data.best = { normal: null, hell: null };
  },
  save: function () {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {}
  },
  set: function (k, v) { this.data[k] = v; this.save(); }
};
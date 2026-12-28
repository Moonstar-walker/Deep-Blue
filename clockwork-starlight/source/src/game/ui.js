import { DIFFICULTY, STYLE_RANKS, STYLE_MAX_POINTS, PLAYER } from './constants.js';
import { clamp } from '../core/math.js';

const $ = (id) => document.getElementById(id);
const BEST_KEY = 'clockwork_starlight_best_v1';

export class UI {
  constructor(game) {
    this.game = game;
    this.selectedDiff = 'normal';
    this.bannerT = 0; this.bannerDur = 1;
    this.cutinT = 0;
    this.toastT = 0;
    this.hintT = 0;
    this.cache = {};
    this.pipsBuilt = false;
    this.el = {
      hud: $('hud'), title: $('title'), pause: $('pause'), result: $('result'), cutin: $('cutin'),
      banner: $('banner'), bMain: $('b-main'), bSub: $('b-sub'), bNote: $('b-note'),
      warning: $('warning'), warnText: $('warn-text'), toast: $('toast'),
      bossFill: $('boss-fill'), bossLag: $('boss-lag'), breakFill: $('break-fill'), breakBar: document.querySelector('.break-bar'),
      phaseChip: $('phase-chip'), timer: $('timer'), diffChip: $('diff-chip'), autoChip: $('auto-chip'),
      styleWrap: $('style-wrap'), styleRank: $('style-rank'), styleFill: $('style-fill'), hitChain: $('hit-chain'),
      hpFill: $('hp-fill'), hpText: $('hp-text'), hpBox: document.querySelector('.ph-hp'),
      burstPips: $('burst-pips'), dodgePips: $('dodge-pips'), hintBar: $('hint-bar'),
      rKicker: $('r-kicker'), rTitle: $('r-title'), rSub: $('r-sub'), rStats: $('r-stats'), rGrade: $('r-grade'),
      touch: $('touch'),
      btnStart: $('btn-start'), btnAuto: $('btn-auto'), btnResume: $('btn-resume'), btnPauseAuto: $('btn-pause-auto'),
      btnPauseRestart: $('btn-pause-restart'), btnPauseTitle: $('btn-pause-title'),
      btnRetry: $('btn-retry'), btnResultTitle: $('btn-result-title'),
      btnHudAuto: $('btn-hud-auto'), btnHudPause: $('btn-hud-pause'), btnHudMute: $('btn-hud-mute'),
      bestRow: $('best-row'),
    };
    this.bind();
    this.buildPips();
  }

  buildPips() {
    if (this.pipsBuilt) return;
    this.pipsBuilt = true;
    this.el.burstPips.innerHTML = '';
    for (let i = 0; i < PLAYER.burstMax; i++) {
      const d = document.createElement('div');
      d.className = 'pip burst';
      d.innerHTML = '<i></i>';
      this.el.burstPips.appendChild(d);
    }
    this.el.dodgePips.innerHTML = '';
    for (let i = 0; i < PLAYER.dodgeSlots; i++) {
      const d = document.createElement('div');
      d.className = 'pip dodge';
      d.innerHTML = '<i></i>';
      this.el.dodgePips.appendChild(d);
    }
  }

  bind() {
    const g = this.game;
    document.querySelectorAll('.diff-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedDiff = b.dataset.diff;
        g.audio.init(); g.audio.uiMove();
        this.refreshTitle();
      });
    });
    this.el.btnStart.addEventListener('click', () => { g.audio.init(); g.audio.uiConfirm(); g.startRun(this.selectedDiff, false); });
    this.el.btnAuto.addEventListener('click', () => { g.audio.init(); g.audio.uiConfirm(); g.startRun(this.selectedDiff, true); });
    this.el.btnResume.addEventListener('click', () => { g.audio.uiConfirm(); g.togglePause(); });
    this.el.btnPauseAuto.addEventListener('click', () => { g.audio.uiConfirm(); g.toggleAuto(); });
    this.el.btnPauseRestart.addEventListener('click', () => { g.audio.uiConfirm(); g.restart(); });
    this.el.btnPauseTitle.addEventListener('click', () => { g.audio.uiBack(); g.backToTitle(); });
    this.el.btnRetry.addEventListener('click', () => { g.audio.uiConfirm(); g.restart(); });
    this.el.btnResultTitle.addEventListener('click', () => { g.audio.uiBack(); g.backToTitle(); });
    this.el.btnHudAuto.addEventListener('click', () => { g.toggleAuto(); });
    this.el.btnHudPause.addEventListener('click', () => { g.togglePause(); });
    this.el.btnHudMute.addEventListener('click', () => { g.toggleMute(); });
    const showTouch = () => this.enableTouch();
    window.addEventListener('touchstart', showTouch, { passive: true, once: true });
    if ('ontouchstart' in window && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) this.enableTouch();
  }

  enableTouch() {
    if (this.touchOn) return;
    this.touchOn = true;
    this.el.touch.classList.remove('hidden');
  }

  setTouchVisible(on) {
    if (!this.touchOn) return;
    this.el.touch.classList.toggle('hidden', !on);
  }

  setCache(key, val, fn) {
    if (this.cache[key] === val) return;
    this.cache[key] = val;
    fn(val);
  }

  readBest() {
    const out = {};
    for (const id of Object.keys(DIFFICULTY)) {
      try {
        const raw = localStorage.getItem(BEST_KEY + ':' + id);
        out[id] = raw ? JSON.parse(raw) : null;
      } catch (e) { out[id] = null; }
    }
    return out;
  }

  saveBest(diffId, data) {
    try {
      const cur = this.readBest()[diffId];
      const order = { C: 0, B: 1, A: 2, S: 3, SSS: 4 };
      const better = !cur || order[data.grade] > order[cur.grade] || (order[data.grade] === order[cur.grade] && data.time < cur.time);
      if (better) localStorage.setItem(BEST_KEY + ':' + diffId, JSON.stringify({ grade: data.grade, time: data.time, hits: data.hitsTaken }));
    } catch (e) { /* ignore */ }
  }

  refreshTitle() {
    document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('active', b.dataset.diff === this.selectedDiff));
    const bests = this.readBest();
    const parts = [];
    for (const id of ['normal', 'hell']) {
      const b = bests[id];
      const label = id === 'normal' ? 'Normal' : 'Hell';
      parts.push(b ? `${label} · ${b.grade} · ${fmtTime(b.time)} · 受击 ${b.hits}` : `${label} · 尚无记录`);
    }
    this.el.bestRow.textContent = '最佳记录 — ' + parts.join('　｜　');
  }

  // ---------------- overlay control ----------------
  showTitle() {
    this.el.title.classList.remove('hidden');
    this.el.pause.classList.add('hidden');
    this.el.result.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.hideCutin(true);
    this.hideBanner(true);
    this.setWarning(false);
    this.el.toast.classList.add('hidden');
    this.setTouchVisible(false);
    this.refreshTitle();
  }

  hideTitle() { this.el.title.classList.add('hidden'); }

  showHud(diffId, auto) {
    this.el.hud.classList.remove('hidden');
    this.el.diffChip.textContent = diffId === 'hell' ? 'HELL' : 'NORMAL';
    this.setAuto(auto);
    this.cache = {};
    this.hintT = 9;
    this.el.hintBar.classList.remove('fade');
    this.setTouchVisible(true);
  }

  setAuto(on) {
    this.el.autoChip.classList.toggle('hidden', !on);
    this.el.btnHudAuto.classList.toggle('on', on);
    this.el.btnPauseAuto.textContent = on ? '关闭 Auto 托管　T' : '切换 Auto 托管　T';
  }

  setMuted(m) { this.el.btnHudMute.classList.toggle('on', m); }

  setPhase(tag) {
    const chip = this.el.phaseChip;
    if (tag === 1) { chip.textContent = 'PHASE I'; chip.className = 'phase-chip'; }
    else if (tag === 2) { chip.textContent = 'PHASE II'; chip.className = 'phase-chip p2'; }
    else if (tag === 2.5) { chip.textContent = 'PHASE II · 狂乱'; chip.className = 'phase-chip p2'; }
    else { chip.textContent = 'LAST SPELL'; chip.className = 'phase-chip last'; }
  }

  banner(main, sub, color = '#ffd75e', dur = 1.6, note = '') {
    const b = this.el.banner;
    this.el.bMain.textContent = main;
    this.el.bSub.textContent = sub;
    this.el.bNote.textContent = note;
    b.style.setProperty('--bc', color);
    b.classList.remove('hidden', 'out');
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    this.bannerT = dur; this.bannerDur = dur;
  }

  hideBanner(instant = false) {
    this.bannerT = 0;
    const b = this.el.banner;
    if (instant) { b.classList.add('hidden'); b.classList.remove('show', 'out'); return; }
    if (!b.classList.contains('hidden') && !b.classList.contains('out')) {
      b.classList.remove('show');
      b.classList.add('out');
      this.bannerHideAt = performance.now() + 290;
    }
  }

  showCutin(dur = 3.0) {
    const c = this.el.cutin;
    c.classList.remove('hidden', 'out');
    void c.offsetWidth;
    this.cutinT = dur;
  }

  hideCutin(instant = false) {
    this.cutinT = 0;
    const c = this.el.cutin;
    if (instant) { c.classList.add('hidden'); c.classList.remove('out'); return; }
    c.classList.add('out');
    this.cutinHideAt = performance.now() + 300;
  }

  setWarning(on, text = 'WARNING') {
    this.el.warning.classList.toggle('hidden', !on);
    if (on) this.el.warnText.textContent = text;
  }

  toast(text, dur = 1.4) {
    this.el.toast.textContent = text;
    this.el.toast.classList.remove('hidden');
    this.el.toast.style.animation = 'none';
    void this.el.toast.offsetWidth;
    this.el.toast.style.animation = '';
    this.toastT = dur;
  }

  showPause(on) {
    this.el.pause.classList.toggle('hidden', !on);
  }

  showResult(data) {
    const r = this.el.result;
    r.classList.remove('hidden');
    r.classList.toggle('lose', !data.win);
    this.el.rKicker.textContent = data.win ? 'STAGE CLEAR · FINAL BOSS DEFEATED' : 'GAME OVER · 星之加护耗尽';
    this.el.rTitle.textContent = data.win ? '终焉的钟声停歇了' : '时间，于此刻倒流……';
    const diffLabel = data.diff === 'hell' ? 'HELL · 终焉' : 'NORMAL · 星夜';
    this.el.rSub.textContent = `${diffLabel}${data.auto ? ' · AUTO 演示' : ' · 手动挑战'}${data.win && data.revives ? ` · 星之加护 ×${data.revives}` : ''}`;
    const stats = data.win ? [
      ['通关时间', fmtTime(data.time)],
      ['最高连击评级', data.maxRankName],
      ['最高连击数', data.maxHits + ' HIT'],
      ['受击次数', String(data.hitsTaken)],
      ['精准后空翻', String(data.perfectDodges)],
      ['消弹爆发', data.burstsUsed + ' 次'],
      ['累计伤害', String(data.dmgDealt)],
      ['复归次数', String(data.revives)],
    ] : [
      ['存活时间', fmtTime(data.time)],
      ['最高连击评级', data.maxRankName],
      ['最高连击数', data.maxHits + ' HIT'],
      ['受击次数', String(data.hitsTaken)],
      ['Boss 剩余血量', data.bossHpPct + '%'],
      ['精准后空翻', String(data.perfectDodges)],
      ['消弹爆发', data.burstsUsed + ' 次'],
      ['累计伤害', String(data.dmgDealt)],
    ];
    this.el.rStats.innerHTML = stats.map(([k, v]) => `<div class="r-stat"><span>${k}</span><b>${v}</b></div>`).join('');
    const grade = data.win ? data.grade : '—';
    const gv = this.el.rGrade;
    gv.textContent = grade;
    gv.className = 'r-grade-val ' + (data.win ? grade.toLowerCase() : 'c');
    gv.style.animation = 'none';
    void gv.offsetWidth;
    gv.style.animation = '';
  }

  hideResult() { this.el.result.classList.add('hidden'); }

  // ---------------- per-frame update ----------------
  update(dtReal, state) {
    const now = performance.now();
    if (this.bannerT > 0) {
      this.bannerT -= dtReal;
      if (this.bannerT <= 0) this.hideBanner(false);
    }
    if (this.bannerHideAt && now >= this.bannerHideAt) {
      this.bannerHideAt = 0;
      this.el.banner.classList.add('hidden');
      this.el.banner.classList.remove('out');
    }
    if (this.cutinT > 0) {
      this.cutinT -= dtReal;
      if (this.cutinT <= 0) this.hideCutin(false);
    }
    if (this.cutinHideAt && now >= this.cutinHideAt) {
      this.cutinHideAt = 0;
      this.el.cutin.classList.add('hidden');
      this.el.cutin.classList.remove('out');
    }
    if (this.toastT > 0) {
      this.toastT -= dtReal;
      if (this.toastT <= 0) this.el.toast.classList.add('hidden');
    }
    if (this.hintT > 0 && state === 'fight') {
      this.hintT -= dtReal;
      if (this.hintT <= 0) this.el.hintBar.classList.add('fade');
    }
    if (state !== 'fight' && state !== 'intro' && state !== 'paused') return;
    const g = this.game, p = g.player, boss = g.boss;
    const hpPct = clamp(boss.hp / boss.maxHp, 0, 1) * 100;
    this.setCache('bf', hpPct.toFixed(2), (v) => { this.el.bossFill.style.width = v + '%'; });
    const lag = g.bossLagHp / boss.maxHp * 100;
    this.setCache('bl', lag.toFixed(2), (v) => { this.el.bossLag.style.width = v + '%'; });
    const brk = clamp(boss.breakGauge, 0, 100);
    this.setCache('brk', brk.toFixed(1), (v) => { this.el.breakFill.style.width = v + '%'; });
    this.setCache('brkHot', brk >= 80, (v) => { this.el.breakBar.classList.toggle('hot', v); });
    const hp = clamp(p.hp, 0, p.maxHp);
    this.setCache('hp', hp.toFixed(1), (v) => { this.el.hpFill.style.width = (v / p.maxHp * 100) + '%'; this.el.hpText.textContent = String(Math.ceil(v)); });
    this.setCache('hpLow', hp / p.maxHp < 0.35, (v) => { this.el.hpBox.classList.toggle('low', v); });
    this.setCache('burst', p.burst.toFixed(2), (v) => {
      const kids = this.el.burstPips.children;
      for (let i = 0; i < kids.length; i++) {
        const f = clamp(parseFloat(v) - i, 0, 1);
        kids[i].firstChild.style.width = (f * 100) + '%';
        kids[i].classList.toggle('full', f >= 1);
      }
    });
    const dodgeFrac = p.dodgeSlots[0] + (p.dodgeSlots[0] < PLAYER.dodgeSlots ? clamp(p.dodgeSlots[1] / PLAYER.dodgeRegen, 0, 1) : 0);
    this.setCache('dodge', dodgeFrac.toFixed(2), (v) => {
      const kids = this.el.dodgePips.children;
      for (let i = 0; i < kids.length; i++) {
        const f = clamp(parseFloat(v) - i, 0, 1);
        kids[i].firstChild.style.width = (f * 100) + '%';
        kids[i].classList.toggle('full', f >= 1);
      }
    });
    const t = g.elapsed;
    this.setCache('timer', t.toFixed(2), () => { this.el.timer.textContent = fmtTime(t); });
    const rank = STYLE_RANKS[p.styleRank];
    this.setCache('rank', p.styleRank, (v) => {
      const r = STYLE_RANKS[v];
      this.el.styleRank.textContent = r.name;
      this.el.styleRank.style.color = r.color;
      this.el.styleRank.classList.remove('pop');
      void this.el.styleRank.offsetWidth;
      this.el.styleRank.classList.add('pop');
      setTimeout(() => this.el.styleRank.classList.remove('pop'), 160);
    });
    const floor = STYLE_RANKS[p.styleRank].need;
    const ceil = p.styleRank + 1 < STYLE_RANKS.length ? STYLE_RANKS[p.styleRank + 1].need : STYLE_MAX_POINTS;
    const frac = clamp((p.style - floor) / Math.max(1, ceil - floor), 0, 1);
    this.setCache('stylePct', Math.round(frac * 100), (v) => { this.el.styleFill.style.width = v + '%'; });
    this.setCache('chain', p.hitChain >= 3 ? p.hitChain : 0, (v) => { this.el.hitChain.textContent = v ? `${v} HIT` : ''; });
  }
}

export function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const c = Math.floor((t * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}
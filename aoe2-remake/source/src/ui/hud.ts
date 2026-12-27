/* =========================================================================
 *  HUD：主菜单 / 资源与时代 / 3×5 指令网格 / 队列 / 菱形小地图三视图 /
 *       科技树 F1 / 外交 F2 / 暂停与作弊 F3 / 倍速 F4 / 存读档 / 分数板 F6 / 结算
 * ========================================================================= */
import { Engine, GameOptions, Mode, Diff, Unit, Building } from '../core/engine';
import {
  CIVS, BUILDINGS, UNITS, TECHS, TECH_NAMES, ACHIEVEMENTS, CHEATS, MAP_DEFS, CAMPAIGNS,
  AGE_NAMES, AGE_ROMAN, AGE_COST, RES_NAMES, RES_COLORS, RES_KEYS, STORAGE_PREFIX, WONDER_TIME, RELIC_TIME, ResKey, Cost,
  canCivUseTech, getCivTrains, CivDef, TechDef, BuildingDef, UnitDef, CampaignDef,
} from '../data/gameData';
import { IsoRenderer, CmdInfo, PickResult } from '../render/renderer';
import { GameAudio } from '../audio/audio';

export interface HudHost {
  renderer: IsoRenderer; audio: GameAudio;
  startSkirmish(o: GameOptions): void;
  startCampaign(id: string, act: number): void;
  resumeSave(slot: number): boolean;
  restart(): void;
  nextAct(): void;
  backToMenu(): void;
  getEngine(): Engine | null;
  quickSave(slot: number): boolean;
  quickLoad(slot: number): boolean;
  hasSave(slot: number): boolean;
  unlock(id: string): void;
  hasAchievement(id: string): boolean;
  flags: { debug: boolean; cheat: boolean; skip: boolean; disabled: boolean; scenario?: string };
}

const HOTKEYS = ['Q', 'W', 'E', 'R', 'T', 'A', 'S', 'D', 'F', 'G', 'Z', 'X', 'C', 'V', 'B'];
const BUILD_PAGES: string[][] = [
  ['house', 'mill', 'farm', 'lumberCamp', 'miningCamp', 'dock', 'barracks', 'archeryRange', 'stable', 'blacksmith', 'market', 'watchTower', 'monastery', 'siegeWorkshop', 'university'],
  ['castle', 'wonder', 'tc', 'palisadeWall', 'stoneWall', 'palisadeGate', 'stoneGate'],
];
const RES_COL: Record<ResKey, string> = { W: '#5fbf6a', F: '#e0655a', G: '#e8c24a', S: '#b9b6ad' };
const CAMP_ORDER = ['saladin', 'jadwiga', 'leloi', 'diaoyu'];

interface Slot {
  icon: string; label: string; sub?: string; cost?: string; key?: string; enabled: boolean;
  action: () => void; title: string; active?: boolean; data?: any;
}

export class Hud {
  host: HudHost; root: HTMLElement;
  menu: HTMLElement; hud: HTMLElement; modal: HTMLElement; over: HTMLElement;
  selection: number[] = []; primary: number = -1; page = 0; slots: Slot[] = [];
  private slotEls: HTMLButtonElement[] = [];
  private slotsSig = ''; private queueSig = '';
  private resEl!: HTMLElement; private ageEl!: HTMLElement; private objEl!: HTMLElement; private toastsEl!: HTMLElement;
  private bigEl!: HTMLElement; private selInfoEl!: HTMLElement; private queueRowEl!: HTMLElement; private gridEl!: HTMLElement;
  private tipEl!: HTMLElement; private idleEl!: HTMLElement; private badgeEl!: HTMLElement; private placeEl!: HTMLElement;
  private mmCanvas!: HTMLCanvasElement; private mmCtx!: CanvasRenderingContext2D; private mmOff: HTMLCanvasElement | null = null; private mmOffCtx: CanvasRenderingContext2D | null = null;
  private mmMode = 0; private mmT = 0; private uiT = 0;
  private toasts: Array<{ text: string; t: number; kind: string }> = [];
  private toastT = 0; private bigT = 0;
  private pointer = { x: 0, y: 0 }; private hover: PickResult | null = null;
  private attached = false; private modalKind = ''; private overOpen = false;
  // 菜单状态
  private mMode: 'skirmish' | 'campaign' = 'skirmish';
  private mCiv = 'britons'; private mMap = 'arabia'; private mSize = 128; private mPlayers = 4; private mTeam = false;
  private mDiff: Diff = 'normal'; private mRes: 'standard' | 'high' | 'regicide' = 'standard'; private mSeed = 0;
  private attackMoveMode = false;
  private lastAge = 1;
  private tipT = 0;
  private mmScale = 1; private mmS = 0.7071;

  constructor(root: HTMLElement, host: HudHost) {
    this.root = root; this.host = host;
    this.root.innerHTML = this.skeleton();
    this.menu = root.querySelector('#menu') as HTMLElement;
    this.hud = root.querySelector('#hud') as HTMLElement;
    this.modal = root.querySelector('#modal') as HTMLElement;
    this.over = root.querySelector('#gameover') as HTMLElement;
    this.resEl = root.querySelector('#resbar') as HTMLElement; this.ageEl = root.querySelector('#agebar') as HTMLElement;
    this.objEl = root.querySelector('#objectives') as HTMLElement; this.toastsEl = root.querySelector('#toasts') as HTMLElement;
    this.bigEl = root.querySelector('#bigBanner') as HTMLElement; this.selInfoEl = root.querySelector('#selInfo') as HTMLElement;
    this.queueRowEl = root.querySelector('#queueRow') as HTMLElement; this.gridEl = root.querySelector('#cmdGrid') as HTMLElement;
    this.tipEl = root.querySelector('#tip') as HTMLElement; this.idleEl = root.querySelector('#idleBtn') as HTMLElement;
    this.badgeEl = root.querySelector('#flagBadge') as HTMLElement; this.placeEl = root.querySelector('#placeHint') as HTMLElement;
    this.mmCanvas = root.querySelector('#minimap') as HTMLCanvasElement; this.mmCtx = this.mmCanvas.getContext('2d')!;
    this.mSeed = (Math.random() * 1e9) | 0;
    this.buildGameShell();
    this.bindGlobal();
    this.renderMenu();
    this.bindRenderer();
    window.addEventListener('pointermove', (e) => { this.pointer.x = e.clientX; this.pointer.y = e.clientY; });
    window.addEventListener('keydown', this.onKey);
  }

  /* ------------------------------ DOM 骨架 ------------------------------ */
  private skeleton(): string {
    return `
    <div id="menu"></div>
    <div id="hud" class="hidden">
      <div id="topbar">
        <div id="resbar"></div>
        <div id="agebar"></div>
        <div id="sysbar">
          <button class="tb" data-act="modal" data-v="tech" title="科技树 (F1)">科技树</button>
          <button class="tb" data-act="modal" data-v="diplo" title="外交 (F2)">外交</button>
          <button class="tb" data-act="pause" title="暂停 (F3)">暂停</button>
          <button class="tb" data-act="speed" title="倍速 (F4)">1×</button>
          <button class="tb" data-act="save" title="快速保存 (F5)">快存</button>
          <button class="tb" data-act="load" title="快速读取 (F9)">快读</button>
          <button class="tb" data-act="modal" data-v="score" title="分数板 (F6)">分数</button>
          <button class="tb" data-act="sound" title="音效开关">♪</button>
          <button class="tb" data-act="menu" title="菜单 (Esc)">菜单</button>
        </div>
      </div>
      <div id="flagBadge" class="hidden"></div>
      <div id="objectives"></div>
      <div id="toasts"></div>
      <div id="bigBanner"></div>
      <div id="mmWrap">
        <canvas id="minimap" width="200" height="200"></canvas>
        <div id="mmCtrl">
          <button class="mmb" data-act="mmMode" title="切换小地图视图">图例·地形</button>
          <div id="idleBtn" title="空闲村民 (.)">空闲 0</div>
        </div>
      </div>
      <div id="selPanel">
        <div id="selInfo"></div>
        <div id="queueRow"></div>
        <div id="cmdGrid"></div>
        <div id="placeHint" class="hidden"></div>
      </div>
      <div id="hintbar">左键选择 / 框选 · 右键指令 · 中键或右键拖动平移 · 滚轮缩放 · WASD 移动镜头</div>
      <div id="tip" class="hidden"></div>
      <div id="fps"></div>
    </div>
    <div id="modal" class="hidden"></div>
    <div id="gameover" class="hidden"></div>`;
  }
  private buildGameShell() {
    this.placeEl.textContent = '';
    this.badgeEl.classList.add('hidden');
  }
  private bindRenderer() {
    const r = this.host.renderer;
    r.onSelect = (ids, shift) => {
      if (!this.attached) return;
      let sel = ids.slice();
      if (shift) {
        const s = new Set(this.selection);
        for (const id of ids) { if (s.has(id)) s.delete(id); else s.add(id); }
        sel = [...s];
      }
      this.setSelection(sel);
      if (ids.length) this.host.audio.play('select');
    };
    r.onCommand = (c) => { if (this.attached) this.rightCommand(c); };
    r.onPlacementClick = (tx, tz, rot, ok, shift) => { if (this.attached) { this.shiftHeld = shift; this.doPlace(tx, tz, rot, ok); } };
    r.onPlacementCancel = () => { if (this.attached) this.cancelPlacement(); };
    r.onHoverChange = (h) => { this.hover = h; this.refreshTip(); };
  }

  /* ------------------------------ 主菜单 ------------------------------ */
  private renderMenu() {
    const f = this.host.flags;
    const seedTxt = String(this.mSeed);
    const modeTab = (m: string, label: string, desc: string) => `<button class="mtab ${this.mMode === m ? 'on' : ''}" data-act="menuMode" data-v="${m}" title="${desc}">${label}</button>`;
    let body = '';
    if (this.mMode === 'skirmish') {
      const civs = Object.values(CIVS).map((c) => `<button class="civCard ${this.mCiv === c.id ? 'on' : ''}" data-act="menuCiv" data-v="${c.id}" style="--civc:${c.color}">
          <span class="civShield">${c.shield}</span><b>${c.name}</b><small>${c.en}</small></button>`).join('');
      const maps = MAP_DEFS.map((m) => `<button class="mapCard ${this.mMap === m.id ? 'on' : ''}" data-act="menuMap" data-v="${m.id}" title="${m.desc}">
          <span class="mapIcon">${m.icon}</span><b>${m.name}</b><small>${m.desc}</small></button>`).join('');
      const seg = (act: string, v: any, cur: any, label: string, title = '') => `<button class="seg ${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}" title="${title}">${label}</button>`;
      const civ = CIVS[this.mCiv];
      body = `
        <div class="menuCols">
          <div class="menuLeft">
            <div class="msec"><div class="mh">文明 <span class="dim">13 选 1</span></div><div class="civGrid">${civs}</div>
              <div class="civInfo"><b style="color:${civ.color}">${civ.name} · ${civ.en}</b><span class="tag">${civ.wonderName}</span>
                <div class="ciLine"><em>特色兵</em>${civ.uu.map((u) => UNITS[u]?.name || u).join(' / ')}</div>
                <div class="ciLine"><em>团队</em>${civ.teamBonus}</div>
                <div class="ciLine"><em>优势</em>${civ.bonuses.join('；')}</div>
                <div class="ciLine"><em>独特</em>${civ.uniqueTechs.map((t) => TECHS[t]?.name || t).join(' / ')}</div>
              </div>
            </div>
          </div>
          <div class="menuRight">
            <div class="msec"><div class="mh">地图 <span class="dim">4 张程序随机</span></div><div class="mapGrid">${maps}</div></div>
            <div class="msec"><div class="mh">对局设置</div>
              <div class="row"><label>尺寸</label>${[[96, '96 紧凑'], [128, '128 标准'], [160, '160 宏大']].map(([v, l]) => seg('menuSize', v, this.mSize, l as string)).join('')}
                <label>对手</label>${[2, 4, 6, 8].map((v) => seg('menuPlayers', v, this.mPlayers, String(v))).join('')}</div>
              <div class="row"><label>难度</label>${([['easy', '简单'], ['normal', '普通'], ['hard', '困难'], ['extreme', '极难']] as Array<[Diff, string]>).map(([v, l]) => seg('menuDiff', v, this.mDiff, l)).join('')}
                <button class="seg ${this.mTeam ? 'on' : ''}" data-act="menuTeam">${this.mTeam ? '组队 2v2…' : '混战 FFA'}</button></div>
              <div class="row"><label>初始</label>${([['standard', '标准'], ['high', '富饶']] as Array<['standard' | 'high', string]>).map(([v, l]) => seg('menuRes', v, this.mRes, l)).join('')}
                <label>种子</label><input id="seedInput" class="seedIn" value="${seedTxt}" /><button class="seg" data-act="menuSeed" title="随机种子">🎲</button></div>
            </div>
            <div class="menuActions">
              <button class="btn primary big" data-act="startSkirmish">开始对局 ▶</button>
              ${this.host.hasSave(0) ? `<button class="btn" data-act="resume">继续上次存档</button>` : ''}
              <button class="btn" data-act="modal" data-v="ach">成就 (${this.achCount()}/12)</button>
              <button class="btn" data-act="modal" data-v="help">操作说明</button>
            </div>
          </div>
        </div>`;
    } else {
      const cards = CAMP_ORDER.map((id, i) => {
        const c = CAMPAIGNS[id];
        const acts = c.acts ? c.acts.map((n, idx) => `<button class="seg ${idx === 0 ? '' : ''}" data-act="startCamp" data-id="${c.id}" data-actn="${idx + 1}">第${'一二三四'[idx]}幕 · ${n}</button>`).join('')
          : `<button class="seg on" data-act="startCamp" data-id="${c.id}" data-actn="1">开始战役</button>`;
        return `<div class="campCard">
          <div class="campHead"><span class="campNo">0${i + 1}</span><b>${c.title}</b><span class="stars">${'★'.repeat(c.stars)}${'☆'.repeat(5 - c.stars)}</span>
            <span class="tag">${CIVS[c.civ]?.name}</span><span class="tag">${c.age === 3 ? '帝王' : '城堡'}开局</span></div>
          <p class="campIntro">${c.intro}</p>
          <ul class="campObj">${c.objectiveShort.map((s) => `<li>${s}</li>`).join('')}</ul>
          <div class="campSubs">${c.subs.map((s) => `<span class="sub">${s}</span>`).join('')}</div>
          <div class="campActs">${acts}</div>
        </div>`;
      }).join('');
      body = `<div class="campWrap">${cards}
        <div class="campFoot"><button class="btn" data-act="modal" data-v="ach">成就 (${this.achCount()}/12)</button><button class="btn" data-act="modal" data-v="help">操作说明</button></div></div>`;
    }
    this.menu.innerHTML = `
      <div class="menuBg"></div>
      <div class="menuInner">
        <header class="brand">
          <div class="brandMark">Ⅱ</div>
          <div><h1>帝国时代 <span>Ⅱ</span> · 离线复刻</h1><p class="sub">AGE OF EMPIRES II — OFFLINE REMAKE · 等距 2:1 · 13 文明 · 4 战役 · 4 随机图 × 3 尺寸</p></div>
        </header>
        <div class="modeTabs">
          ${modeTab('skirmish', '⚔ 遭遇战 / 帝王攻城', '自由对局，4 张随机地图与 13 文明')}
          ${modeTab('campaign', '📜 历史战役', '萨拉丁 / 雅德维加 / 黎利 / 钓鱼城')}
          <span class="spacer"></span>
          <span class="verTag">v1.0 · 单文件离线 · 无外部素材</span>
        </div>
        ${body}
        <footer class="menuFooter">
          <span>F1 科技树 · F2 外交 · F3 暂停 · F4 倍速 · F5 快存 · F9 快读 · F6 分数板 · 3×5 指令网格热键 Q W E R T / A S D F G / Z X C V B</span>
          ${f.disabled || f.skip || f.cheat || f.debug ? `<b class="warn">⚠ 检测到调试 / 作弊 / 跳关参数：本机成就已永久禁用</b>` : ''}
        </footer>
      </div>`;
    const seedIn = this.menu.querySelector('#seedInput') as HTMLInputElement | null;
    if (seedIn) seedIn.addEventListener('change', () => { const n = parseInt(seedIn.value, 10); if (!isNaN(n)) this.mSeed = Math.abs(n) | 0; });
  }
  private achCount(): number { let n = 0; for (const a of ACHIEVEMENTS) if (this.host.hasAchievement(a.id)) n++; return n; }
  showMenu() {
    this.attached = false; this.hideModal(); this.over.classList.add('hidden'); this.overOpen = false;
    this.hud.classList.add('hidden'); this.menu.classList.remove('hidden'); this.renderMenu();
    this.host.renderer.selection.clear();
  }
  hideMenu() { this.menu.classList.add('hidden'); }

  /* ------------------------------ 对局接入 ------------------------------ */
  attachEngine(eng: Engine, opts: GameOptions) {
    this.attached = true; this.overOpen = false; this.over.classList.add('hidden'); this.hideModal();
    this.hideMenu(); this.hud.classList.remove('hidden');
    this.selection = []; this.primary = -1; this.page = 0; this.slots = []; this.slotsSig = ''; this.queueSig = '';
    this.gridEl.innerHTML = ''; this.queueRowEl.innerHTML = ''; this.selInfoEl.innerHTML = '';
    this.host.renderer.selection.clear(); this.host.renderer.setPlacement(null);
    this.placeEl.classList.add('hidden');
    this.lastAge = 1; this.attackMoveMode = false;
    if (eng as any) (eng as any).__hudAttackMove = false;
    this.toasts = []; this.toastT = 0.8;
    this.refreshBadge();
    const f = this.host.flags;
    if (eng.opts.mode === 'campaign') {
      const c = CAMPAIGNS[eng.opts.campaignId || ''];
      const actName = c?.acts ? ` · 第${'一二三四'[(eng.opts.act || 1) - 1]}幕「${c.acts[(eng.opts.act || 1) - 1]}」` : '';
      this.bigBanner(`${c?.title || '战役'}${actName}`, '目标见左上角面板');
    } else {
      const m = MAP_DEFS.find((x) => x.id === eng.opts.mapId);
      this.bigBanner(`${m?.name || eng.opts.mapId} · ${eng.opts.mode === 'regicide' ? '帝王攻城·弑君死斗' : '遭遇战'}`, `${CIVS[eng.opts.civ]?.name} · ${eng.opts.size}×${eng.opts.size} · ${eng.opts.playerCount} 方 · ${({ easy: '简单', normal: '普通', hard: '困难', extreme: '极难' } as any)[eng.opts.diff]}`);
    }
    if (f.disabled || f.skip || f.cheat || f.debug) this.toast('成就已禁用：使用了作弊 / 调试 / 跳关参数', 'warn');
    this.uiT = 0; this.mmT = 0;
  }
  private refreshBadge() {
    const eng = this.host.getEngine(); const f = this.host.flags;
    const cheat = !!(eng && (eng.cheatUsed || eng.skipAchievements));
    if (f.disabled || f.debug || cheat) {
      this.badgeEl.classList.remove('hidden');
      this.badgeEl.textContent = '⛔ 作弊 / 调试 / 跳关 · 本机成就已永久禁用';
    } else this.badgeEl.classList.add('hidden');
  }

  /* ------------------------------ 全局事件 ------------------------------ */
  private bindGlobal() {
    this.root.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!t) return;
      const act = t.dataset.act || ''; const v = t.dataset.v || '';
      const eng = this.host.getEngine();
      switch (act) {
        case 'menuMode': this.mMode = v as any; this.host.audio.play('click'); this.renderMenu(); break;
        case 'menuCiv': this.mCiv = v; this.host.audio.play('click'); this.renderMenu(); break;
        case 'menuMap': this.mMap = v; this.host.audio.play('click'); this.renderMenu(); break;
        case 'menuSize': this.mSize = parseInt(v, 10); this.renderMenu(); break;
        case 'menuPlayers': this.mPlayers = parseInt(v, 10); this.renderMenu(); break;
        case 'menuDiff': this.mDiff = v as Diff; this.renderMenu(); break;
        case 'menuTeam': this.mTeam = !this.mTeam; this.renderMenu(); break;
        case 'menuRes': this.mRes = v as any; this.renderMenu(); break;
        case 'menuSeed': this.mSeed = (Math.random() * 1e9) | 0; this.renderMenu(); break;
        case 'startSkirmish': this.host.audio.initOnGesture(); this.startSkirmish(); break;
        case 'startCamp': {
          this.host.audio.initOnGesture();
          const id = t.dataset.id || 'saladin'; const actn = parseInt(t.dataset.actn || '1', 10);
          this.host.startCampaign(id, actn); break;
        }
        case 'resume': this.host.audio.initOnGesture(); this.host.resumeSave(0); break;
        case 'modal': this.openModal(v); break;
        case 'closeModal': this.hideModal(); break;
        case 'pause': this.openModal('pause'); break;
        case 'speed': this.cycleSpeed(); break;
        case 'save': this.doQuickSave(); break;
        case 'load': this.doQuickLoad(); break;
        case 'sound': this.host.audio.setMuted(!this.host.audio.muted); this.toast(this.host.audio.muted ? '音效已静音' : '音效已开启', 'info'); break;
        case 'menu': this.openModal('pause'); break;
        case 'resumeGame': this.hideModal(); if (eng) eng.paused = false; this.syncPauseText(); break;
        case 'toMenu': this.hideModal(); this.host.backToMenu(); break;
        case 'restart': this.hideModal(); this.over.classList.add('hidden'); this.overOpen = false; this.host.restart(); break;
        case 'nextAct': this.over.classList.add('hidden'); this.overOpen = false; this.host.nextAct(); break;
        case 'mmMode': this.mmMode = (this.mmMode + 1) % 3; this.updateMmBtn(); break;
        case 'applyCheat': this.applyCheatInput(); break;
        case 'tribute': {
          if (!eng) break;
          const pid = parseInt(t.dataset.p || '', 10); const rk = (t.dataset.r || 'W') as ResKey; const pl = eng.players[0], tp = eng.players[pid];
          if (tp && tp.alive && pl.res[rk] >= 100) { pl.res[rk] -= 100; tp.res[rk] += 100; this.toast(`向 ${tp.name} 进贡 100 ${RES_NAMES[rk]}`, 'info'); this.openModal('diplo'); }
          else this.toast('资源不足 100', 'err');
          break;
        }
        case 'diploTributeAll': break;
        case 'closeOver': this.over.classList.add('hidden'); this.overOpen = false; break;
        default: break;
      }
    });
    this.mmCanvas.addEventListener('pointerdown', this.mmDown);
    this.mmCanvas.addEventListener('pointermove', this.mmMove);
    window.addEventListener('pointerup', () => { this.mmDrag = false; });
  }
  private startSkirmish() {
    const o: GameOptions = {
      mode: this.mMode === 'skirmish' ? 'skirmish' : 'skirmish', mapId: this.mMap, size: this.mSize, seed: this.mSeed,
      playerCount: this.mPlayers, teamMode: this.mTeam, civ: this.mCiv, diff: this.mDiff, resources: this.mRes,
    };
    this.host.startSkirmish(o);
  }
  private mmDrag = false;
  private mmDown = (e: PointerEvent) => { this.mmDrag = true; this.mmJump(e); };
  private mmMove = (e: PointerEvent) => { if (this.mmDrag && (e.buttons & 1)) this.mmJump(e); };
  private mmJump(e: PointerEvent) {
    const eng = this.host.getEngine(); if (!eng) return;
    const rect = this.mmCanvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (this.mmCanvas.width / rect.width) - this.mmCanvas.width / 2;
    const py = (e.clientY - rect.top) * (this.mmCanvas.height / rect.height) - this.mmCanvas.height / 2;
    const c = Math.SQRT1_2, s = this.mmScale;
    const ux = px / s, uy = py / s;
    const wx = (ux * c + uy * c) + eng.map.w / 2;
    const wz = (-ux * c + uy * c) + eng.map.h / 2;
    this.host.renderer.centerOn(wx, wz);
  }
  private updateMmBtn() {
    const b = this.root.querySelector('[data-act="mmMode"]') as HTMLElement | null;
    if (b) b.textContent = '图例·' + ['地形', '外交', '视野'][this.mmMode];
  }

  /* ------------------------------ 快捷键 ------------------------------ */
  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const eng = this.host.getEngine();
    if (!this.attached || !eng) return;
    if (e.key === 'Escape') {
      if (this.modalKind) { this.hideModal(); if (this.modalKind === 'pause') { eng.paused = false; this.syncPauseText(); } }
      else if (this.overOpen) { /* 必须选按钮 */ }
      else if (this.host.renderer.placeType) this.cancelPlacement();
      else { this.openModal('pause'); }
      e.preventDefault(); return;
    }
    if (e.key === 'F1') { e.preventDefault(); this.openModal('tech'); return; }
    if (e.key === 'F2') { e.preventDefault(); this.openModal('diplo'); return; }
    if (e.key === 'F3') { e.preventDefault(); this.togglePause(); return; }
    if (e.key === 'F4') { e.preventDefault(); this.cycleSpeed(); return; }
    if (e.key === 'F5') { e.preventDefault(); this.doQuickSave(); return; }
    if (e.key === 'F9') { e.preventDefault(); this.doQuickLoad(); return; }
    if (e.key === 'F6') { e.preventDefault(); this.openModal('score'); return; }
    if (this.modalKind === 'pause' || this.overOpen) return;
    if (e.key === '.') { this.cycleIdleVillager(); return; }
    if (e.key === 'Tab') { e.preventDefault(); this.nextIdleMilitary(); return; }
    if (this.host.renderer.placeType && (e.key === 'r' || e.key === 'R')) { this.host.renderer.togglePlaceRot(); return; }
    // 3×5 网格热键
    const code = e.key.length === 1 ? e.key.toUpperCase() : '';
    const idx = HOTKEYS.indexOf(code);
    if (idx >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const s = this.slots[idx];
      if (s) { e.preventDefault(); if (s.enabled) { this.host.audio.play('click'); s.action(); this.afterAction(); } else { this.host.audio.play('error'); if (s.data?.lockedReason) this.toast(s.data.lockedReason, 'err'); } }
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { const u = this.selection.map((id) => eng.units.get(id)).filter((x) => x && x.owner === 0 && !x.dead); if (u.length) { eng.cmdDelete(0, u[0]!.id); } }
  };
  private togglePause() {
    const eng = this.host.getEngine(); if (!eng) return;
    if (this.modalKind === 'pause') { this.hideModal(); eng.paused = false; }
    else { eng.paused = true; this.openModal('pause'); }
    this.syncPauseText();
  }
  private syncPauseText() { const b = this.root.querySelector('[data-act="pause"]') as HTMLElement | null; const eng = this.host.getEngine(); if (b) b.textContent = eng?.paused ? '继续' : '暂停'; }
  private cycleSpeed() {
    const eng = this.host.getEngine(); if (!eng) return;
    eng.speed = eng.speed >= 3 ? 1 : eng.speed + 0.5; if (eng.speed > 3) eng.speed = 1;
    const b = this.root.querySelector('[data-act="speed"]') as HTMLElement | null; if (b) b.textContent = `${eng.speed}×`;
    this.toast(`游戏速度 ${eng.speed}×`, 'info');
  }
  private doQuickSave() {
    const ok = this.host.quickSave(0);
    this.toast(ok ? '已快速保存到本地存档（F9 读取）' : '保存失败（战役模式或浏览器存储受限）', ok ? 'ok' : 'err');
  }
  private doQuickLoad() {
    const ok = this.host.quickLoad(0);
    this.toast(ok ? '已读取快速存档' : '没有可读取的存档', ok ? 'ok' : 'err');
  }

  /* ------------------------------ 选择与指令面板 ------------------------------ */
  setSelection(ids: number[]) {
    const eng = this.host.getEngine(); if (!eng) return;
    // 过滤死亡实体
    ids = ids.filter((id) => { const u = eng.units.get(id), b = eng.buildings.get(id); return (u && !u.dead) || (b && !b.dead); });
    this.selection = ids;
    this.host.renderer.selection.clear();
    for (const id of ids) this.host.renderer.selection.add(id);
    this.primary = ids.length ? ids[0] : -1;
    this.page = 0; this.slotsSig = '!'; this.queueSig = '!';
    this.refreshSel(true);
  }
  private ownUnits(): Unit[] { const eng = this.host.getEngine(); if (!eng) return []; return this.selection.map((id) => eng.units.get(id)).filter((u): u is Unit => !!u && !u.dead && u.owner === 0 && !u.garrisonRef && !u.boardRef); }
  private ownBuildings(): Building[] { const eng = this.host.getEngine(); if (!eng) return []; return this.selection.map((id) => eng.buildings.get(id)).filter((b): b is Building => !!b && !b.dead && b.owner === 0); }

  private refreshSel(force = false) {
    const eng = this.host.getEngine(); if (!eng) return;
    const sel = this.selection;
    if (!sel.length) {
      if (this.slotsSig !== '') { this.slotsSig = ''; this.slots = []; this.gridEl.innerHTML = ''; this.queueRowEl.innerHTML = ''; }
      this.selInfoEl.innerHTML = `<div class="selEmpty">未选中单位 — 左键点选或框选自己的单位/建筑</div>`;
      return;
    }
    // 过滤失效选择
    const alive = sel.filter((id) => { const u = eng.units.get(id), b = eng.buildings.get(id); return (u && !u.dead) || (b && !b.dead); });
    if (alive.length !== sel.length) { this.setSelection(alive); return; }
    const units = sel.map((id) => eng.units.get(id)).filter((u): u is Unit => !!u && !u.dead);
    const blds = sel.map((id) => eng.buildings.get(id)).filter((b): b is Building => !!b && !b.dead);
    const ownU = units.filter((u) => u.owner === 0);
    const ownB = blds.filter((b) => b.owner === 0);
    const villagers = ownU.filter((u) => u.type === 'villager');
    // 信息栏
    let info = '';
    if (blds.length === 1 && units.length === 0) {
      const b = blds[0]; const def = BUILDINGS[b.type]; const pl = eng.players[b.owner]; const st = eng.getBuildingStats(b.owner, b);
      info = `<div class="siTitle"><b>${def.icon} ${def.name}</b><span class="ownDot" style="background:${pl?.color || '#999'}"></span><span class="dim">${pl?.name || ''}</span><span class="tag">${b.done ? `${Math.ceil(b.hp)} / ${st.maxHp} HP` : `建造中 ${Math.floor(b.progress * 100)}%`}</span>${b.type === 'castle' || b.type === 'watchTower' || b.type === 'tc' ? `<span class="tag">攻 ${st.attack}${st.arrows ? ` · 箭×${st.arrows}` : ''} · 射程 ${st.range}</span>` : ''}${b.type === 'farm' ? `<span class="tag">余粮 ${Math.ceil(b.farmFood)}</span>` : ''}${b.garrison?.length ? `<span class="tag">驻军 ${b.garrison.length}</span>` : ''}</div><div class="siDesc">${def.desc || ''}</div>`;
    } else if (units.length === 1) {
      const u = units[0]; const def = UNITS[u.type]; const pl = eng.players[u.owner]; const st = eng.getUnitStats(u.owner, u.type);
      info = `<div class="siTitle"><b>${def.icon} ${def.name}</b><span class="ownDot" style="background:${pl?.color || '#999'}"></span><span class="dim">${pl?.name || ''}</span><span class="tag">${Math.ceil(u.hp)} / ${st.maxHp} HP</span><span class="tag">攻 ${st.attack}${st.range ? ` · 射程 ${st.range}` : ''}</span><span class="tag">甲 ${st.meleeArmor}/${st.pierceArmor}</span>${u.carry > 0 ? `<span class="tag">携带 ${Math.floor(u.carry)} ${u.carryType ? RES_NAMES[u.carryType as ResKey] : ''}</span>` : ''}${u.carriesRelic ? '<span class="tag gold">携带圣物</span>' : ''}</div>`;
    } else {
      const counts: Record<string, number> = {}; for (const u of units) counts[u.type] = (counts[u.type] || 0) + 1;
      info = `<div class="siTitle"><b>已选 ${units.length} 单位${blds.length ? ` · ${blds.length} 建筑` : ''}</b>${Object.entries(counts).slice(0, 6).map(([t, n]) => `<span class="tag">${UNITS[t]?.name || t}×${n}</span>`).join('')}</div>`;
    }
    this.selInfoEl.innerHTML = info;
    // 构建指令槽
    const primaryKey = blds.length === 1 && !ownU.length ? `b${blds[0].id}` : ownB.length === 1 && !ownU.length ? `b${ownB[0].id}` : villagers.length ? 'vil' : ownU.length ? 'army' : 'none';
    const techCount = eng.players[0].techs.size;
    const sig = `${primaryKey}|${ownB.length === 1 && !ownU.length ? eng.players[0].age : ''}|${techCount}|${this.page}|${eng.players[0].civ}|${ownB.length === 1 && !ownU.length && eng.players[0].civ === 'poles' ? 1 : 0}|${ownB.length === 1 && !ownU.length ? (blds[0]?.type === 'tc' ? eng.players[0].age : '') : ''}`;
    const sameUnits = ownU.length ? ownU.map((u) => u.type).sort().join(',') : '';
    const sig2 = sig + '|' + sameUnits + '|' + eng.players[0].age;
    if (force || sig2 !== this.slotsSig) {
      this.slotsSig = sig2;
      this.buildSlots(primaryKey, blds, ownU, ownB, villagers);
      this.renderSlots();
    } else {
      this.updateSlotsLive();
    }
    // 队列栏
    const qb = blds.length === 1 && blds[0].owner === 0 ? blds[0] : (ownB.length === 1 && !ownU.length ? ownB[0] : null);
    const qsig = qb ? `${qb.id}|${qb.queue.map((q) => q.kind + q.id + Math.ceil(q.left * 10)).join(',')}|${qb.queue.map((q) => Math.ceil(q.total)).join(',')}` : '';
    const qsig2 = qb ? `${qb.id}|${qb.queue.map((q) => q.kind + q.id).join(',')}|${qb.queue.map((q) => Math.ceil(q.total)).join(',')}|${Math.floor(this.toastT * 10) % 1}` : '';
    void qsig;
    this.refreshQueue(qb);
  }
  private refreshQueue(b: Building | null) {
    if (!b) { if (this.queueSig !== '') { this.queueSig = ''; this.queueRowEl.innerHTML = ''; } return; }
    const eng = this.host.getEngine()!;
    const sig = `${b.id}|${b.queue.map((q) => q.kind + ':' + q.id + ':' + Math.round(q.total)).join(',')}|${b.garrison?.length || 0}`;
    if (sig !== this.queueSig) {
      this.queueSig = sig;
      if (!b.queue.length) {
        this.queueRowEl.innerHTML = b.garrison?.length ? `<div class="qHint">驻军 ${b.garrison.length} 人 · 点击空白处或右键地面设置集结点</div>` : `<div class="qHint">队列为空</div>`;
      } else {
        this.queueRowEl.innerHTML = b.queue.map((q, i) => {
          const nm = q.kind === 'unit' ? (UNITS[q.id]?.name || q.id) : q.kind === 'tech' ? (TECHS[q.id]?.name || q.id) : (AGE_COST[eng.players[0].age + 1]?.name || '升代');
          const ic = q.kind === 'unit' ? (UNITS[q.id]?.icon || '⚔') : q.kind === 'tech' ? '🔬' : '🏛';
          return `<button class="qItem" data-qi="${i}" title="点击取消并返还资源"><span class="qiIcon">${ic}</span><span class="qiName">${nm}</span><span class="qiBar"><i style="width:0%"></i></span></button>`;
        }).join('');
        this.queueRowEl.querySelectorAll('.qItem').forEach((el) => {
          el.addEventListener('click', () => { const i = parseInt((el as HTMLElement).dataset.qi || '0', 10); eng.cancelQueue(0, b.id, i); this.host.audio.play('click'); this.queueSig = '!'; this.slotsSig = '!'; this.refreshSel(true); });
        });
      }
    }
    // 进度条
    const items = this.queueRowEl.querySelectorAll('.qItem');
    b.queue.forEach((q, i) => {
      const el = items[i]; if (!el) return; const bar = el.querySelector('.qiBar i') as HTMLElement | null;
      const p = q.total > 0 ? Math.max(0, Math.min(1, 1 - q.left / q.total)) : 1;
      if (bar) bar.style.width = `${(p * 100).toFixed(1)}%`;
    });
  }
  private costStr(c: Cost): string {
    const parts: string[] = [];
    for (const k of RES_KEYS) if (c[k]) parts.push(`${c[k]}${RES_NAMES[k]}`);
    return parts.join(' ') || '免费';
  }
  private buildSlots(primaryKey: string, blds: Building[], ownU: Unit[], ownB: Building[], villagers: Unit[]) {
    const eng = this.host.getEngine()!; const pl = eng.players[0];
    const slots: Slot[] = [];
    const add = (s: Slot) => slots.push(s);
    const mod = (e: { ctrlKey?: boolean; shiftKey?: boolean; metaKey?: boolean }) => e;
    if (primaryKey === 'vil') {
      const types = this.page === 0 ? BUILD_PAGES[0] : BUILD_PAGES[1];
      for (const type of types) {
        const def = BUILDINGS[type]; if (!def) continue;
        const cost = eng.getBuildingCostNow(0, type);
        let reason = '';
        if (pl.age < def.age) reason = `需要${AGE_NAMES[def.age]}时代`;
        else if (eng.opts.mode === 'campaign' && eng.campaignBuildBlocked.includes(type)) reason = '本关禁止建造该建筑';
        else if (!eng.canAfford(0, cost)) reason = '资源不足';
        const enabled = !reason;
        add({
          icon: def.icon, label: def.name, cost: this.costStr(cost), enabled, data: { lockedReason: reason },
          title: `${def.name}（${this.costStr(cost)}，${def.buildTime}秒）\n${def.desc || ''}${reason ? `\n✗ ${reason}` : ''}`,
          action: () => { if (this.villagerIds().length) { this.startPlacement(type); } else this.toast('需要先选中村民', 'err'); },
        });
      }
      add({ icon: '⏹', label: '停止', enabled: true, title: '停止当前动作 (S)', action: () => { eng.cmdStop(0, this.villagerIds()); } });
      add({ icon: '🗑', label: '删除', enabled: true, title: '删除选中单位', action: () => { for (const u of this.villagerIds()) eng.cmdDelete(0, u); } });
      add({ icon: '⇄', label: '翻页', enabled: true, title: '切换到下一页建筑', action: () => { this.page = this.page === 0 ? 1 : 0; this.slotsSig = ''; this.refreshSel(true); } });
    } else if (primaryKey.startsWith('b')) {
      const b = (blds.length === 1 ? blds[0] : ownB[0]);
      if (b && b.owner === 0) this.buildBuildingSlots(b, slots, add);
    } else if (primaryKey === 'army') {
      const ids = ownU.map((u) => u.id);
      const st = ownU[0]?.stance ?? 0;
      add({ icon: '⏹', label: '停止', enabled: true, title: '停止当前动作', action: () => { eng.cmdStop(0, ids); } });
      add({ icon: '🛡', label: '姿态·' + ['进攻', '防御', '坚守'][st], enabled: true, title: '切换站姿：进攻（主动追击）/ 防御（就近还击）/ 坚守（原地不动）', action: () => { const ns = (st + 1) % 3; eng.cmdStance(0, ids, ns); this.slotsSig = ''; this.refreshSel(true); } });
      add({ icon: '⚔', label: '攻击移动', enabled: true, active: this.attackMoveMode, title: '开启后右键地面为攻击移动：沿途迎击敌人（或按住 Ctrl 右键）', action: () => { this.attackMoveMode = !this.attackMoveMode; (eng as any).__hudAttackMove = this.attackMoveMode; this.slotsSig = ''; this.refreshSel(true); } });
      add({ icon: '🚶', label: '编队选村民', enabled: true, title: '如果已选村民可跳转建造', action: () => { this.cycleIdleVillager(); } });
      add({ icon: '🗑', label: '删除', enabled: true, title: '删除选中单位 (Delete)', action: () => { for (const u of ownU) eng.cmdDelete(0, u.id); } });
    }
    this.slots = slots; this.slotEls = [];
  }
  private buildBuildingSlots(b: Building, slots: Slot[], add: (s: Slot) => void) {
    const eng = this.host.getEngine()!; const pl = eng.players[0]; const def = BUILDINGS[b.type];
    if (b.type === 'market' && b.done) {
      const fee = eng.marketFee(0);
      (['W', 'F', 'S'] as const).forEach((r) => {
        const p = pl.market[r];
        add({ icon: '🛒', label: `买${RES_NAMES[r]}`, sub: `${Math.round(p * (1 + fee))}金→100`, enabled: pl.res.G >= Math.round(p * (1 + fee)), title: `买入 100 ${RES_NAMES[r]}，花费 ${Math.round(p * (1 + fee))} 金（税率 ${Math.round(fee * 100)}%，价格随交易波动）`, action: () => { eng.marketTrade(0, b.id, r, true, 1); } });
        add({ icon: '💰', label: `卖${RES_NAMES[r]}`, sub: `100→${Math.round(p * (1 - fee))}金`, enabled: pl.res[r] >= 100, title: `卖出 100 ${RES_NAMES[r]}，获得 ${Math.round(p * (1 - fee))} 金`, action: () => { eng.marketTrade(0, b.id, r, false, 1); } });
      });
    } else if (b.done) {
      for (const uid of eng.trainOptionsInBuilding(0, b)) {
        const ud = UNITS[uid]; if (!ud) continue;
        const cost = eng.getUnitCostNow(0, uid);
        const can = eng.canAfford(0, cost) && eng.popRoom(0, 1);
        const qLen = b.queue.length >= (b.type === 'tc' || b.type === 'dock' ? 8 : 5);
        const reason = !eng.popRoom(0, 1) ? '人口已满' : !eng.canAfford(0, cost) ? '资源不足' : qLen ? '队列已满' : '';
        add({
          icon: ud.icon || '⚔', label: ud.name, cost: this.costStr(cost), enabled: !reason, data: { lockedReason: reason },
          title: `${ud.name}（${this.costStr(cost)}，${ud.trainTime}秒）\n${ud.desc || ''}${reason ? `\n✗ ${reason}` : ''}`,
          action: () => { eng.queueUnit(0, b.id, uid); this.queueSig = '!'; },
        });
      }
      for (const td of eng.techAvailableInBuilding(0, b)) {
        const cost = eng.techCostFor(0, td);
        const can = eng.canAfford(0, cost) && b.queue.length < 5;
        const reason = !eng.canAfford(0, cost) ? '资源不足' : b.queue.length >= 5 ? '队列已满' : '';
        add({
          icon: '🔬', label: td.name, cost: this.costStr(cost), enabled: !reason, data: { lockedReason: reason },
          title: `${td.name}（${this.costStr(cost)}，${td.time}秒）\n${td.desc}`,
          action: () => { eng.queueTech(0, b.id, td.id); this.queueSig = '!'; },
        });
      }
    }
    if (b.type === 'tc' && b.done) {
      if (pl.age < 3) {
        const nxt = AGE_COST[pl.age + 1];
        let cost: Cost = { ...nxt.cost };
        if (pl.civ === 'chinese') { const disc = pl.age === 1 ? 0.15 : 0.2; cost.F = Math.round(cost.F * (1 - disc)); cost.G = Math.round(cost.G * (1 - disc)); }
        const reason = pl.aging ? '正在升级时代' : eng.buildingsHasAgeQueue() ? '已有城镇中心在升级' : !eng.canAfford(0, cost) ? '资源不足' : '';
        add({
          icon: '🏛', label: '升' + nxt.name, cost: this.costStr(cost), enabled: !reason, data: { lockedReason: reason },
          title: `升级到${nxt.name}（${this.costStr(cost)}，${nxt.time}秒）\n${pl.age === 1 ? '解锁城堡时代建筑、科技与兵种' : '解锁帝王时代建筑、科技与兵种'}${reason ? `\n✗ ${reason}` : ''}`,
          action: () => { eng.queueAge(0, b.id); this.queueSig = '!'; },
        });
      }
      add({ icon: '🔔', label: '敲钟', enabled: true, active: b.bellT > 0, title: '城镇警钟：所有村民撤回城镇中心/箭塔并 +2 箭，持续 15 秒（再按解除）', action: () => { eng.cmdBell(0, b.id); } });
    }
    if (def?.gate) {
      add({ icon: b.locked ? '🔓' : '🔒', label: b.locked ? '开闸' : '锁闸', enabled: true, active: b.locked, title: '城门开关：锁闸时阻挡通行，开闸后己方部队可穿过', action: () => { eng.cmdGate(0, b.id, !b.locked); this.slotsSig = '!'; } });
    }
    if (b.garrison && b.garrison.length > 0) {
      add({ icon: '🚪', label: `放出驻军(${b.garrison.length})`, enabled: true, title: '释放全部驻军', action: () => { eng.cmdUngarrison(0, b.id); } });
    }
    if (b.type === 'farm') {
      add({ icon: '🌾', label: b.autoReseed ? '自动复耕·开' : '自动复耕·关', enabled: true, active: b.autoReseed, title: '农田耗尽时自动花费 60 木（条顿 36 木）续耕', action: () => { b.autoReseed = !b.autoReseed; this.slotsSig = '!'; } });
    }
    if (b.type === 'dock' && b.done) {
      add({ icon: '⏏', label: '卸载运输船', enabled: true, title: '令附近己方运输船在岸边卸载', action: () => { for (const u of eng.units.values()) if (u.owner === 0 && u.type === 'transportShip' && !u.dead) eng.cmdUnload(0, u.id); } });
    }
    if (b.type === 'tc' && b.done) {
      add({ icon: '🔄', label: b.autoReseed ? '农田自动复耕·开' : '农田自动复耕·关', enabled: true, active: b.autoReseed, title: '是否自动续耕耗尽的农田', action: () => { pl.autoReseed = !pl.autoReseed; this.slotsSig = '!'; } });
    }
    add({ icon: '🗑', label: '拆除', enabled: true, title: '拆除该建筑', action: () => { eng.cmdDelete(0, b.id); } });
  }
  private renderSlots() {
    const MAX = 15;
    let view = this.slots;
    let hasNav = false;
    if (this.slots.length > MAX) {
      // 需要翻页：留最后一格给翻页
      const pages = Math.ceil(this.slots.length / (MAX - 1));
      const p = this.page % pages;
      view = this.slots.slice(p * (MAX - 1), p * (MAX - 1) + (MAX - 1));
      hasNav = true;
      if (this.page >= pages) this.page = 0;
      view = this.slots.slice(p * (MAX - 1), p * (MAX - 1) + (MAX - 1));
      this.pages = pages; this.curPage = p;
    } else { this.pages = 1; this.curPage = 0; }
    this.gridEl.innerHTML = '';
    this.slotEls = [];
    view.forEach((s, i) => {
      const btn = document.createElement('button');
      btn.className = 'slot' + (s.active ? ' active' : '');
      btn.innerHTML = `<span class="sk">${HOTKEYS[i]}</span><span class="si">${s.icon}</span><span class="sl">${s.label}</span>${s.sub ? `<span class="ss">${s.sub}</span>` : s.cost ? `<span class="sc">${s.cost}</span>` : ''}`;
      btn.title = s.title || '';
      btn.addEventListener('click', () => { const cur = this.slots[this.viewIndexFor(i)] || s; if (!cur.enabled) { this.host.audio.play('error'); if (cur.data?.lockedReason) this.toast(cur.data.lockedReason, 'err'); return; } this.host.audio.play('click'); cur.action(); this.afterAction(); });
      btn.addEventListener('mouseenter', () => { if (s.title) this.showTipText(s.title); });
      btn.addEventListener('mouseleave', () => this.hideTip());
      this.gridEl.appendChild(btn); this.slotEls.push(btn);
    });
    if (hasNav) {
      const btn = document.createElement('button');
      btn.className = 'slot nav';
      btn.innerHTML = `<span class="sk">${HOTKEYS[view.length]}</span><span class="si">⇄</span><span class="sl">翻页 ${this.curPage + 1}/${this.pages}</span>`;
      btn.title = '切换到下一页指令（更多建筑 / 科技）';
      btn.addEventListener('click', () => { this.host.audio.play('click'); this.page = (this.curPage + 1) % this.pages; this.slotsSig = ''; this.refreshSel(true); });
      this.gridEl.appendChild(btn); this.slotEls.push(btn);
    }
    this.updateSlotsLive();
  }
  private pages = 1; private curPage = 0;
  private viewIndexFor(i: number): number {
    if (this.slots.length <= 15) return i;
    return this.curPage * 14 + i;
  }
  private updateSlotsLive() {
    // 根据当前资源刷新 enabled 状态（不重建 DOM）
    const eng = this.host.getEngine(); if (!eng) return;
    const pl = eng.players[0];
    const btnList = this.gridEl.querySelectorAll('.slot') as NodeListOf<HTMLButtonElement>;
    btnList.forEach((btn, i) => {
      let s: Slot | undefined;
      if (i < this.slotEls.length && this.slots.length > 15 && i === 14 && btn.classList.contains('nav')) s = undefined;
      else s = this.slots[this.viewIndexFor(i)];
      if (!s) { return; }
      if (s.cost) {
        const sc = btn.querySelector('.sc') as HTMLElement | null;
        if (sc) sc.classList.toggle('lack', !s.enabled && s.data?.lockedReason === '资源不足');
      }
      btn.classList.toggle('disabled', !s.enabled);
      btn.classList.toggle('active', !!s.active);
    });
    void pl;
  }
  private afterAction() {
    const eng = this.host.getEngine(); if (!eng) return;
    this.slotsSig = '!'; this.queueSig = '!';
    this.uiT = 0;
  }
  private villagerIds(): number[] { const eng = this.host.getEngine(); if (!eng) return []; return this.ownUnits().filter((u) => u.type === 'villager').map((u) => u.id); }

  /* ------------------------------ 右键指令 ------------------------------ */
  private rightCommand(c: CmdInfo) {
    const eng = this.host.getEngine(); if (!eng) return;
    const units = this.ownUnits(); const ids = units.map((u) => u.id);
    const villagers = units.filter((u) => u.type === 'villager').map((u) => u.id);
    const mil = units.filter((u) => u.type !== 'villager').map((u) => u.id);
    // 没有己方单位：单建筑 → 设置集结点
    if (!units.length) {
      const ob = this.ownBuildings();
      if (ob.length === 1) {
        eng.cmdSetRally(0, ob[0].id, c.x, c.z, c.resId);
        this.toast('已设置集结点', 'info'); this.host.audio.play('click');
      }
      return;
    }
    // 资源点：村民采集 / 僧侣拾取圣物 / 渔船捕鱼
    if (c.resId >= 0) {
      const r = eng.resources[c.resId];
      if (r && r.alive) {
        const gatherers = units.filter((u) => u.type === 'villager' || (u.type === 'monk' && r.type === 'relic') || u.type === 'fishingShip').map((u) => u.id);
        const rest = units.filter((u) => !gatherers.includes(u.id)).map((u) => u.id);
        if (gatherers.length) { eng.cmdGather(0, gatherers, c.resId); this.host.audio.play('click'); }
        if (rest.length) eng.cmdMove(0, rest, r.x + 1.2, r.z + 1.2);
      }
      return;
    }
    // 单位目标
    if (c.unitId >= 0) {
      const t = eng.units.get(c.unitId);
      if (t && !t.dead) {
        if (eng.enemy(0, t.owner)) { eng.cmdAttack(0, ids, t.id); this.host.audio.play('attack'); }
        else if (t.owner === 0 && UNITS[t.type]?.cls === 'ship' && UNITS[t.type]?.transport) {
          const land = units.filter((u) => UNITS[u.type]?.cls !== 'ship').map((u) => u.id);
          if (land.length) eng.cmdBoard(0, land, t.id);
        } else if (t.owner === 0 && t.type === 'tradeCart') { eng.cmdTrade(0, [t.id]); }
        else eng.cmdMove(0, ids, t.x + 0.8, t.z + 0.8);
      }
      return;
    }
    // 建筑目标
    if (c.buildingId >= 0) {
      const b = eng.buildings.get(c.buildingId);
      if (b && !b.dead) {
        if (eng.enemy(0, b.owner)) { eng.cmdAttack(0, ids, b.id); this.host.audio.play('attack'); return; }
        const def = BUILDINGS[b.type];
        if (b.owner === 0 && !b.done && villagers.length) { eng.cmdRepair(0, villagers, b.id); return; }
        if (b.owner === 0 && b.done && b.hp < eng.getBuildingStats(0, b).maxHp && villagers.length) { eng.cmdRepair(0, villagers, b.id); this.toast('村民开始修理', 'info'); return; }
        const canGarrison = b.owner === 0 && b.done && (b.type === 'tc' || b.type === 'castle' || b.type === 'watchTower' || b.type === 'monastery') && ids.length;
        if (canGarrison) { eng.cmdGarrison(0, ids, b.id); this.host.audio.play('click'); return; }
        if (b.type === 'market' && b.owner === 0 && b.done) { for (const u of units) if (u.type === 'tradeCart') eng.cmdTrade(0, [u.id], b.id); }
        eng.cmdMove(0, ids, b.tx + b.w + 0.8, b.tz + b.h / 2);
      }
      return;
    }
    // 地面
    if ((c.ctrl || this.attackMoveMode) && mil.length) { eng.cmdAttackMove(0, mil, c.x, c.z); if (villagers.length) eng.cmdMove(0, villagers, c.x + 0.5, c.z + 0.5); this.host.audio.play('select'); }
    else { eng.cmdMove(0, ids, c.x, c.z); this.host.audio.play('click'); }
    // 圣物拾取：僧侣自动处理；运输船卸载：若选中的是运输船 → 右键岸边卸载
    if (units.length === 1 && UNITS[units[0].type]?.transport) { const ship = units[0]; if (Math.hypot(c.x - ship.x, c.z - ship.z) > 2) { eng.cmdMove(0, [ship.id], c.x, c.z); } }
  }

  /* ------------------------------ 建造放置 ------------------------------ */
  startPlacement(type: string) {
    const r = this.host.renderer; r.setPlacement(type);
    this.placeEl.classList.remove('hidden');
    this.placeEl.innerHTML = `建造：<b>${BUILDINGS[type].icon} ${BUILDINGS[type].name}</b> — 左键放置 · 右键 / Esc 取消 · R 旋转朝向（墙 / 门）· Shift 连续放置`;
    this.toast(`选择位置放置 ${BUILDINGS[type].name}`, 'info');
  }
  cancelPlacement() { this.host.renderer.setPlacement(null); this.placeEl.classList.add('hidden'); }
  private doPlace(tx: number, tz: number, rot: number, ok: boolean) {
    const eng = this.host.getEngine(); if (!eng) return;
    const type = this.host.renderer.placeType; if (!type) return;
    const vils = this.villagerIds();
    if (!vils.length) { this.toast('没有可用的村民', 'err'); this.cancelPlacement(); return; }
    if (!ok) { this.host.audio.play('error'); return; }
    const b = eng.cmdBuild(0, vils, type, tx, tz, rot);
    if (b) {
      this.host.audio.play('place');
      const shift = this.shiftHeld;
      const wallish = BUILDINGS[type].wall || BUILDINGS[type].gate;
      if (!shift && !wallish) this.cancelPlacement();
      else { this.placeEl.innerHTML = `继续放置 <b>${BUILDINGS[type].name}</b> — 左键继续 · 右键 / Esc 结束`; }
    } else this.host.audio.play('error');
  }
  private shiftHeld = false;

  /* ------------------------------ 空闲单位 ------------------------------ */
  private idleIdx = 0;
  private idleVillagers(): Unit[] { const eng = this.host.getEngine(); if (!eng) return []; const out: Unit[] = []; for (const u of eng.units.values()) if (!u.dead && u.owner === 0 && u.type === 'villager' && u.state === 'idle' && !u.garrisonRef && !u.boardRef) out.push(u); return out; }
  private cycleIdleVillager() {
    const eng = this.host.getEngine(); if (!eng) return;
    const list = this.idleVillagers();
    if (!list.length) { this.toast('没有空闲村民', 'info'); return; }
    this.idleIdx = (this.idleIdx + 1) % list.length; const u = list[this.idleIdx];
    this.host.renderer.centerOn(u.x, u.z);
    this.setSelection([u.id]);
  }
  private nextIdleMilitary() {
    const eng = this.host.getEngine(); if (!eng) return;
    const list: Unit[] = [];
    for (const u of eng.units.values()) if (!u.dead && u.owner === 0 && u.type !== 'villager' && u.type !== 'tradeCart' && u.state === 'idle' && !u.garrisonRef && !u.boardRef) list.push(u);
    if (!list.length) { this.toast('没有空闲军事单位', 'info'); return; }
    this.idleIdx = (this.idleIdx + 1) % list.length; const u = list[this.idleIdx];
    this.host.renderer.centerOn(u.x, u.z); this.setSelection([u.id]);
  }

  /* ------------------------------ 顶栏 / 目标 / 小地图 ------------------------------ */
  private fmtTime(t: number): string { const s = Math.max(0, Math.floor(t)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; }
  private refreshTop() {
    const eng = this.host.getEngine(); if (!eng) return;
    const pl = eng.players[0]; if (!pl) return;
    const pop = eng.getPopUsed(0), pq = eng.getPopQueued(0), cap = eng.getPopCap(0);
    const r = pl.res;
    this.resEl.innerHTML = `
      <span class="resItem" title="木材"><i style="background:${RES_COL.W}"></i>木 <b>${Math.floor(r.W)}</b></span>
      <span class="resItem" title="食物"><i style="background:${RES_COL.F}"></i>肉 <b>${Math.floor(r.F)}</b></span>
      <span class="resItem" title="黄金"><i style="background:${RES_COL.G}"></i>金 <b>${Math.floor(r.G)}</b></span>
      <span class="resItem" title="石料"><i style="background:${RES_COL.S}"></i>石 <b>${Math.floor(r.S)}</b></span>
      <span class="resItem pop ${pop + pq >= cap ? 'full' : ''}" title="人口（使用 + 队列 / 上限）">人口 <b>${pop}${pq ? `+${pq}` : ''}/${cap}</b></span>`;
    const ageName = AGE_NAMES[pl.age]; const next = pl.age < 3 ? AGE_COST[pl.age + 1] : null;
    let aging = '';
    if (pl.aging) { aging = `<span class="aging">正在升级到 ${next?.name}…</span>`; }
    else if (next) aging = `<span class="nextAge" title="在城镇中心升级">下一时代：${next.name}</span>`;
    let wonders = '';
    for (const p of eng.players) {
      if (!p.alive) continue;
      if (p.wonderStarted && p.wonderTimer > 0) wonders += `<span class="chip ${p.id === 0 ? 'me' : 'enemy'}">${p.id === 0 ? '我方' : p.name} 奇观 ${this.fmtTime(p.wonderTimer)}</span>`;
      if (p.relicTimer > 0) wonders += `<span class="chip ${p.id === 0 ? 'me' : 'enemy'}">${p.id === 0 ? '我方' : p.name} 圣物 ${this.fmtTime(RELIC_TIME - p.relicTimer)}</span>`;
    }
    const camp = (eng as any).camp;
    const nightTag = eng.night ? `<span class="chip night">🌙 夜晚${eng.opts.mode === 'campaign' && eng.dayNightCycle ? ' · 停战' : ''}</span>` : (eng.dayNightCycle ? `<span class="chip">☀ 白昼</span>` : '');
    this.ageEl.innerHTML = `<span class="ageBadge" title="当前时代">${AGE_ROMAN[pl.age]} ${ageName}时代</span>${aging}
      <span class="chip gold" title="个人圣物数（集齐 5 件并守住 300 秒获胜）">🏺 圣物 ${pl.relics}/5</span>
      <span class="chip" title="游戏时间">⏱ ${this.fmtTime(eng.time)}</span>
      <span class="chip">${eng.speed}×</span>${nightTag}
      <span class="dim small">${CIVS[pl.civ]?.name} · ${pl.name}</span>${wonders}`;
    if (pl.age !== this.lastAge) {
      if (pl.age > this.lastAge) this.host.audio.play('ageUp');
      this.lastAge = pl.age; this.slotsSig = '!';
    }
    this.refreshBadge();
    const idle = this.idleVillagers().length;
    this.idleEl.textContent = `空闲村民 ${idle}`; this.idleEl.classList.toggle('has', idle > 0);
    void camp;
  }
  private refreshObjectives() {
    const eng = this.host.getEngine(); if (!eng) return;
    const pl = eng.players[0];
    const li = (done: boolean | null, text: string) => `<li class="${done === true ? 'done' : done === false ? 'todo' : ''}">${done === true ? '✔' : done === false ? '○' : '◆'} ${text}</li>`;
    let html = '';
    if (eng.opts.mode === 'campaign') {
      const id = eng.opts.campaignId || ''; const c = CAMPAIGNS[id]; const camp = (eng as any).camp; if (!c) { this.objEl.innerHTML = ''; return; }
      const act = camp?.act || eng.opts.act || 1;
      let list = '';
      if (id === 'saladin') {
        list += li(pl.wonderStarted ? null : false, pl.wonderStarted ? `世界奇观倒计时 ${this.fmtTime(pl.wonderTimer)}（守住即胜）` : '在城内建造世界奇观并守住 300 秒');
        const left = eng.players.filter((p) => p.alive && p.id !== 0).map((p) => p.name);
        list += li(left.length === 0, `或全灭三路敌军：剩余 ${left.length ? left.join('、') : '无'}`);
        if (!camp?.wonderBuilt && eng.players[0]) list += `<li class="hint">隐藏成就：不建奇观、纯武力全灭三路敌军</li>`;
      } else if (id === 'jadwiga') {
        list += li((camp?.cartsKilled || 0) >= 5, `截杀条顿补给车 ${Math.min(5, camp?.cartsKilled || 0)}/5`);
        list += li(false, `守住三座城堡（已失 ${camp?.castlesLost || 0}/3，全毁即败）`);
        list += li(!!camp?.rescued, `可选：救出吉塞拉（${camp?.rescued ? (camp.giselaId ? '已救出' : '已阵亡') : '东郊 104,88'}）`);
        list += li(!!camp?.relicBonus, '可选：夺回圣物（东北 110,22）获得增益');
        list += `<li class="hint">${eng.night ? '🌙 夜晚 90 秒：条顿停战' : '☀ 白昼：条顿猛攻北门'} · 禁建新城堡与攻城器</li>`;
      } else if (id === 'leloi') {
        list += li(false, '黎利（英雄）与城堡存活');
        list += li(!!camp?.followed, camp?.followed ? '已接触义军，义军正在突围' : '派单位接近南谷义军（约 44,84）');
        list += li((camp?.evacuated || 0) >= 40, `护送义军抵达最东金旗撤离区 ${camp?.evacuated || 0}/40`);
        list += li(!!camp?.heroEvac, '黎利本人抵达金旗撤离区');
        list += `<li class="hint">先摧毁东路封锁营（88,60 一带的箭塔与兵营）</li>`;
      } else if (id === 'diaoyu') {
        const a = act;
        if (a === 1) list += li((camp?.arrived || 0) >= 3, `护送 3 艘粮船抵达西南水门码头 ${camp?.arrived || 0}/3（避开蒙古舰队）`);
        else if (a === 2) list += li(false, `王坚存活，死守孤城 ${Math.max(0, Math.ceil(camp?.hold ?? 180))} 秒`);
        else if (a === 3 || a === 4) {
          list += li(!!camp?.tasksA, `支线①：暗道袭粮营 — 经山后暗道（约 72,44）摧毁东北蒙古粮囤`);
          list += li(!!camp?.tasksB, `支线②：水路夜袭 — 摧毁北岸蒙古码头`);
          list += li(!!camp?.tasksC, `支线③：古寺圣物 — 派僧侣取得东南古寺圣物（约 92,94）并存入修道院`);
          if (a === 4) {
            list += li(!!camp?.trebsDead, '击毁两台西域巨投（东北 91,37 一带）');
            list += li(!!camp?.mongkeDead, '斩杀蒙哥汗（东北营地）');
            list += li(false, '击溃蒙古与波斯联军');
          } else list += `<li class="hint">完成三条支线进入最终幕 · 彩蛋：渔船捕鱼 10 得鲜鱼面饼</li>`;
        }
      }
      html = `<div class="objTitle">📜 ${c.title}${c.acts ? ` · 第${'一二三四'[act - 1]}幕「${c.acts[act - 1]}」` : ''}</div><ul>${list}</ul>`;
    } else {
      const enemies = eng.players.filter((p) => p.alive && eng.enemy(p.id, 0)).length;
      const allies = eng.players.filter((p) => p.alive && p.id !== 0 && eng.ally(p.id, 0)).length;
      const reg = eng.opts.mode === 'regicide';
      const list: string[] = [];
      list.push(li(false, reg ? `弑君死斗：斩杀全部敌王（剩余敌方 ${enemies} 方）` : `摧毁全部敌方建筑与单位（剩余敌方 ${enemies} 方${allies ? `，盟友 ${allies} 方` : ''}）`));
      list.push(li(false, '或：建造世界奇观并守住 300 秒'));
      list.push(li(false, '或：集齐 5 件圣物并守住 300 秒'));
      if (eng.opts.mapId === 'arabia' || eng.opts.mapId === 'blackforest' || eng.opts.mapId === 'river' || eng.opts.mapId === 'islands') {
        const left: string[] = eng.resources.filter((r) => r.alive && r.type === 'relic').length > 0 ? [] : [];
        void left;
      }
      html = `<div class="objTitle">⚔ ${MAP_DEFS.find((m) => m.id === eng.opts.mapId)?.name || ''} · ${({ easy: '简单', normal: '普通', hard: '困难', extreme: '极难' } as any)[eng.opts.diff]} · 种子 ${eng.opts.seed}</div><ul>${list.join('')}</ul>`;
    }
    this.objEl.innerHTML = html;
  }
  private drawMinimap() {
    const eng = this.host.getEngine(); if (!eng) return;
    const w = eng.map.w, h = eng.map.h;
    const CW = this.mmCanvas.width, CH = this.mmCanvas.height;
    if (!this.mmOff || this.mmOff.width !== w || this.mmOff.height !== h) { this.mmOff = document.createElement('canvas'); this.mmOff.width = w; this.mmOff.height = h; this.mmOffCtx = this.mmOff.getContext('2d'); }
    const octx = this.mmOffCtx!; const img = octx.createImageData(w, h); const d = img.data;
    const ter = eng.map.terrain, ele = eng.map.elev; const vis = eng.fogForHuman, ex = eng.exploredForHuman;
    const mode = this.mmMode;
    for (let i = 0; i < w * h; i++) {
      const t = ter[i]; let r = 40, g = 60, b = 40;
      if (mode === 2) { const e = ele[i]; const v = 50 + e * 42; r = g = b = v; if (t === 4 || t === 5) { r = 34; g = 70; b = 100; } }
      else if (mode === 1) { if (t === 4 || t === 5) { r = 26; g = 44; b = 66; } else { r = 56; g = 58; b = 62; } }
      else {
        switch (t) { case 0: r = 92; g = 138; b = 68; break; case 1: r = 162; g = 130; b = 90; break; case 2: r = 212; g = 190; b = 134; break; case 3: r = 116; g = 102; b = 74; break; case 4: r = 34; g = 84; b = 112; break; case 5: r = 70; g = 132; b = 150; break; case 6: r = 132; g = 126; b = 116; break; }
      }
      let a = 1;
      if (vis) { if (vis[i] === 2) a = 1; else if (ex && ex[i] === 1) { a = 0.72; r *= 0.5; g *= 0.5; b *= 0.56; } else { r = 20; g = 27; b = 38; } }
      d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255 * a;
    }
    octx.putImageData(img, 0, 0);
    // 地物 / 建筑 / 单位
    if (mode !== 1) {
      for (const r of eng.resources) {
        if (!r.alive) continue; if (!eng.isTileExplored(r.x, r.z)) continue;
        octx.fillStyle = r.type === 'gold' ? '#ffd75a' : r.type === 'stone' ? '#d8d8d8' : r.type === 'tree' ? '#1f4a26' : r.type === 'berry' ? '#d84a5a' : r.type === 'relic' ? '#fff2a8' : r.type === 'fish' ? '#7fd0e0' : '#e8e0c8';
        octx.fillRect(r.x, r.z, 1, 1);
      }
    }
    for (const b of eng.buildings.values()) {
      if (b.dead || !eng.isBuildingVisible(b)) continue; const pl = eng.players[b.owner]; if (!pl) continue;
      octx.fillStyle = pl.color; octx.fillRect(b.tx, b.tz, Math.max(1.5, b.w), Math.max(1.5, b.h));
      octx.strokeStyle = 'rgba(0,0,0,0.55)'; octx.lineWidth = 0.3; octx.strokeRect(b.tx, b.tz, Math.max(1.5, b.w), Math.max(1.5, b.h));
    }
    for (const u of eng.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || !eng.isUnitVisible(u)) continue; const pl = eng.players[u.owner]; if (!pl) continue;
      octx.fillStyle = u.hero ? '#ffffff' : pl.color; octx.fillRect(u.x - 0.6, u.z - 0.6, 1.5, 1.5);
    }
    // 合成菱形
    const ctx = this.mmCtx; ctx.clearRect(0, 0, CW, CH);
    const cx = CW / 2, cy = CH / 2; const s = (CW * 0.72) / Math.max(w, h);
    this.mmScale = s;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.scale(s, s); ctx.translate(-w / 2, -h / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.mmOff, 0, 0);
    // 镜头视野框
    const r = this.host.renderer; const aspect = r.cssW / r.cssH; const halfH = (r.viewSize / 2) / r.zoom; const halfW = halfH * aspect; const halfV = halfH / Math.sin(Math.PI / 6);
    const cosA = Math.cos(Math.PI / 4), sinA = Math.sin(Math.PI / 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.4 / s;
    const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    ctx.beginPath();
    corners.forEach(([sx, sy], i) => {
      const wx = r.target.x + (-sinA) * sx * halfW + (-cosA) * sy * halfV;
      const wz = r.target.z + (cosA) * sx * halfW + (-sinA) * sy * halfV;
      if (i === 0) ctx.moveTo(wx, wz); else ctx.lineTo(wx, wz);
    });
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
  toast(text: string, kind = 'info') {
    this.toasts.push({ text, t: 4.6, kind }); if (this.toasts.length > 5) this.toasts.shift();
    this.renderToasts();
  }
  private renderToasts() {
    this.toastsEl.innerHTML = this.toasts.map((t) => `<div class="toast ${t.kind}">${t.text}</div>`).join('');
  }
  private bigBanner(title: string, sub = '') {
    this.bigEl.innerHTML = `<div class="bbTitle">${title}</div>${sub ? `<div class="bbSub">${sub}</div>` : ''}`;
    this.bigEl.classList.add('show'); this.bigT = 3.2;
  }

  /* ------------------------------ 提示浮层 ------------------------------ */
  private refreshTip() {
    const eng = this.host.getEngine(); const h = this.hover;
    const r = this.host.renderer;
    if (!eng || !h || r.placeType || this.host.renderer.dragModeActive()) { this.hideTip(); return; }
    let html = '';
    if (h.unitId >= 0) {
      const u = eng.units.get(h.unitId); if (u && !u.dead) { const def = UNITS[u.type]; const pl = eng.players[u.owner]; const st = eng.getUnitStats(u.owner, u.type);
        html = `<b>${def.icon} ${def.name}</b> <span class="ownDot" style="background:${pl?.color}"></span>${pl?.name}<br><span class="dim">${Math.ceil(u.hp)}/${st.maxHp} HP · 攻 ${st.attack}${st.range ? ' · 射程 ' + st.range : ''}${u.state === 'idle' ? ' · 空闲' : ''}</span>`; }
    } else if (h.buildingId >= 0) {
      const b = eng.buildings.get(h.buildingId); if (b && !b.dead) { const def = BUILDINGS[b.type]; const pl = eng.players[b.owner]; const st = eng.getBuildingStats(b.owner, b);
        html = `<b>${def.icon} ${def.name}</b> <span class="ownDot" style="background:${pl?.color}"></span>${pl?.name}<br><span class="dim">${b.done ? `${Math.ceil(b.hp)}/${st.maxHp} HP` : `建造中 ${Math.floor(b.progress * 100)}%`}${b.locked ? ' · 已锁闸' : ''}</span>`; }
    } else if (h.resId >= 0) {
      const rn = eng.resources[h.resId]; if (rn && rn.alive) { const nm: Record<string, string> = { tree: '树木（木材）', berry: '浆果丛（食物）', gold: '金矿', stone: '石矿', sheep: '绵羊（食物）', boar: '野猪（食物）', deer: '鹿（食物）', fish: '鱼群（食物）', relic: '圣物' };
        html = `<b>${nm[rn.type] || rn.type}</b><br><span class="dim">剩余 ${Math.ceil(rn.amount)} / ${rn.max}</span>`; }
    }
    if (html) this.showTipText(html); else this.hideTip();
  }
  private showTipText(html: string) { this.tipEl.innerHTML = html; this.tipEl.classList.remove('hidden'); this.tipT = 0.05; }
  private hideTip() { this.tipEl.classList.add('hidden'); this.tipT = 0; }

  /* ------------------------------ 弹窗 ------------------------------ */
  openModal(kind: string) {
    const eng = this.host.getEngine();
    if ((kind === 'tech' || kind === 'diplo' || kind === 'score') && !eng) return;
    if (this.modalKind === kind && kind !== 'pause') { this.hideModal(); return; }
    if (kind === 'pause' && eng) { eng.paused = true; this.syncPauseText(); }
    this.modalKind = kind;
    this.modal.classList.remove('hidden');
    let html = '';
    const closeBtn = `<button class="xBtn" data-act="closeModal">✕ 关闭</button>`;
    if (kind === 'tech' && eng) html = this.techTreeHtml(eng);
    else if (kind === 'diplo' && eng) html = this.diploHtml(eng);
    else if (kind === 'score' && eng) html = this.scoreHtml(eng);
    else if (kind === 'ach') html = this.achHtml();
    else if (kind === 'help') html = this.helpHtml();
    else if (kind === 'pause' && eng) html = this.pauseHtml(eng);
    this.modal.innerHTML = `<div class="modalBox"><div class="modalHead">${
      kind === 'tech' ? '🌳 科技树 · F1' : kind === 'diplo' ? '🤝 外交 · F2' : kind === 'score' ? '🏆 分数板 · F6' : kind === 'ach' ? '🏅 成就' : kind === 'help' ? '📖 操作说明' : '⏸ 暂停菜单 · F3'
    }${closeBtn}</div><div class="modalBody">${html}</div></div>`;
    this.modal.onclick = (e) => { if (e.target === this.modal) { this.hideModal(); if (kind === 'pause' && eng) { eng.paused = false; this.syncPauseText(); } } };
  }
  hideModal() {
    this.modal.classList.add('hidden'); this.modal.innerHTML = ''; this.modalKind = '';
  }
  private techStatus(civ: CivDef, pl: any, td: TechDef): { txt: string; cls: string } {
    if (pl.techs.has(td.id)) return { txt: '已研究', cls: 'ok' };
    if (!canCivUseTech(civ.id, td.id) || civ.disabled.includes(td.id)) return { txt: '文明禁用', cls: 'ban' };
    if (pl.age < td.age) return { txt: `需${AGE_NAMES[td.age]}时代`, cls: 'lock' };
    if (td.reqTech && !pl.techs.has(td.reqTech)) return { txt: '需前置科技', cls: 'lock' };
    if (td.reqBuilding && (civ.disabledUnits || []).includes(td.reqBuilding)) return { txt: '文明禁用', cls: 'ban' };
    return { txt: '可研究', cls: 'ready' };
  }
  private techTreeHtml(eng: Engine): string {
    const pl = eng.players[0]; const civ = CIVS[pl.civ];
    const groups: Array<[string, string[]]> = [['城镇中心', ['tc']], ['兵营', ['barracks']], ['靶场', ['archeryRange']], ['马厩', ['stable']], ['铁匠铺', ['blacksmith']], ['大学', ['university']], ['城堡', ['castle']], ['修道院', ['monastery']], ['攻城武器厂', ['siegeWorkshop']], ['码头', ['dock']], ['磨坊', ['mill']], ['伐木场', ['lumberCamp']], ['采矿场', ['miningCamp']]];
    const unique = civ.uniqueTechs.map((t) => TECHS[t]).filter(Boolean);
    const all = Object.values(TECHS).filter((t) => !t.civ);
    const chip = (t: TechDef) => {
      const st = this.techStatus(civ, pl, t);
      return `<div class="tTech ${st.cls}"><div class="ttHead"><b>${t.name}</b><span class="ttSt">${st.txt}</span></div><div class="ttMeta">${this.costStr(eng.techCostFor(0, t))} · ${t.time}s · ${t.building.map((b) => BUILDINGS[b]?.name || b).join('/')} · ${AGE_NAMES[t.age]}时代</div><div class="ttDesc">${t.desc}</div></div>`;
    };
    const sec = (title: string, list: TechDef[]) => list.length ? `<div class="ttSec"><div class="ttSecT">${title}</div><div class="ttGrid">${list.map(chip).join('')}</div></div>` : '';
    let html = `<div class="ttTop">
      <div class="ttCiv" style="border-color:${civ.color}"><div class="ttCivName" style="color:${civ.color}">${civ.name} · ${civ.en}</div>
        <div class="ttLine"><em>特色兵</em>${civ.uu.map((u) => `${UNITS[u]?.icon || ''} ${UNITS[u]?.name || u}<span class="dim">（${UNITS[u]?.desc || ''}）</span>`).join('')}</div>
        <div class="ttLine"><em>团队加成</em>${civ.teamBonus}</div>
        ${civ.bonuses.map((b) => `<div class="ttLine"><em>文明优势</em>${b}</div>`).join('')}
        <div class="ttLine"><em>禁用</em>${civ.disabled.map((d) => TECH_NAMES[d as keyof typeof TECH_NAMES] || TECHS[d]?.name || d).concat((civ.disabledUnits || []).map((u) => UNITS[u]?.name || u)).join('、') || '无'}</div>
        <div class="ttLine"><em>奇观</em>${civ.wonderName}</div>
        <div class="ttLine"><em>已研究 ${pl.techs.size} 项</em></div></div>
      <div class="ttShape"><div class="ttShapeT">文明与兵种定位</div>${this.civArchetype(pl.civ)}</div></div>`;
    html += sec('文明独特科技', unique);
    for (const [nm, b] of groups) { const list = all.filter((t) => t.building.some((x) => b.includes(x))); html += sec(nm, list); }
    html += `<div class="ttLegend"><span class="ok">已研究</span><span class="ready">可研究</span><span class="lock">需时代/前置</span><span class="ban">文明禁用</span></div>`;
    return html;
  }
  private civArchetype(civ: string): string {
    const map: Record<string, string> = {
      britons: '步弓强国：长弓手超远射程，靶场体系完整；骑兵线偏弱。', franks: '骑兵与城堡文明：游侠血厚、城堡便宜，斧手支援。', chinese: '经济与弩箭：开局人多、科技便宜，诸葛弩与震天雷爆发。', japanese: '步兵近战：武士对独特兵加成，攻速极快。', persians: '战象与海贸：城镇中心/码头双倍血量，战象血厚。', poles: '骑兵性价比：骑士金费大减，奥布奇重步兵破甲。', teutons: '重甲步兵与城堡：条顿骑士与条顿抗招降，城堡射程远。', danes: '维京狂战：步兵残血增伤、战船更强，掠夺建筑回金。', saracens: '骆驼与市场：市场税低，马穆鲁克远程近战两用。', vietnamese: '象兵与游击：藤甲射手远程甲高，经济科技免费。', mongols: '骑射与攻城：蒙古骑射手、操练加速攻城器。', ethiopians: '弯刀与骆驼：皇家卫队减骑兵附加伤害，扭力引擎增强爆炸。', mapuche: '投索骑手与突袭：矛骑穿透后排，特色兵更便宜。',
    };
    return map[civ] || '';
  }
  private scoreOf(eng: Engine, p: any): number {
    const b = [...eng.buildings.values()].filter((x) => !x.dead && x.owner === p.id).length;
    return Math.round(p.stats.kills * 20 + p.stats.gathered / 10 + b * 15 + p.techs.size * 10 + p.relics * 50 + p.stats.wondersBuilt * 200 + (p.alive ? 0 : -50));
  }
  private scoreHtml(eng: Engine): string {
    const rows = eng.players.map((p) => ({ p, score: this.scoreOf(eng, p) })).sort((a, b) => b.score - a.score);
    return `<table class="tbl"><thead><tr><th>#</th><th>玩家</th><th>文明</th><th>时代</th><th>分数</th><th>击杀</th><th>损失</th><th>采集</th><th>状态</th></tr></thead><tbody>
      ${rows.map(({ p, score }, i) => `<tr class="${p.id === 0 ? 'me' : ''}"><td>${i + 1}</td><td><span class="ownDot" style="background:${p.color}"></span>${p.name}${p.isHuman ? '（你）' : ''}</td><td>${CIVS[p.civ]?.name || p.civ}</td><td>${AGE_ROMAN[p.age]} ${AGE_NAMES[p.age]}</td><td><b>${score}</b></td><td>${p.stats.kills}</td><td>${p.stats.losses}</td><td>${Math.round(p.stats.gathered)}</td><td>${p.alive ? (eng.ally(p.id, 0) ? (p.id === 0 ? '自己' : '同盟') : '敌对') : '已淘汰'}</td></tr>`).join('')}
    </tbody></table><div class="modalNote">分数 = 击杀×20 + 采集÷10 + 建筑×15 + 科技×10 + 圣物×50 + 奇观×200。时间 ${this.fmtTime(eng.time)} · 速度 ${eng.speed}×。</div>`;
  }
  private diploHtml(eng: Engine): string {
    const pl = eng.players[0];
    const rows = eng.players.map((p) => {
      if (p.id === 0) return `<tr class="me"><td><span class="ownDot" style="background:${p.color}"></span>${p.name}（你）</td><td>${CIVS[p.civ]?.name}</td><td>${AGE_NAMES[p.age]}时代</td><td>自己</td><td class="dim">—</td></tr>`;
      const stance = eng.ally(p.id, 0) ? '<span class="ok">同盟</span>' : '<span class="ban">敌对</span>';
      const trib = p.alive ? ['W', 'F', 'G'].map((r) => `<button class="miniBtn" data-act="tribute" data-p="${p.id}" data-r="${r}" title="进贡 100 ${RES_NAMES[r as ResKey]}">+100${RES_NAMES[r as ResKey]}</button>`).join(' ') : '<span class="dim">—</span>';
      return `<tr class="${p.alive ? '' : 'dead'}"><td><span class="ownDot" style="background:${p.color}"></span>${p.name}</td><td>${CIVS[p.civ]?.name}</td><td>${AGE_NAMES[p.age]}时代</td><td>${p.alive ? stance : '已淘汰'}</td><td>${trib}</td></tr>`;
    }).join('');
    return `<table class="tbl"><thead><tr><th>势力</th><th>文明</th><th>时代</th><th>关系</th><th>进贡（花费己方 100 资源）</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="modalNote">同盟关系由开局设置决定；进贡可向任意存活势力示好（对方获得 100 资源），不改变敌友关系。当前我方：木 ${Math.floor(pl.res.W)} / 肉 ${Math.floor(pl.res.F)} / 金 ${Math.floor(pl.res.G)} / 石 ${Math.floor(pl.res.S)}。</div>`;
  }
  private achHtml(): string {
    return `<div class="achGrid">${ACHIEVEMENTS.map((a) => {
      const got = this.host.hasAchievement(a.id);
      return `<div class="achCard ${got ? 'got' : ''}"><div class="achIcon">${got ? a.icon : '🔒'}</div><div><b>${a.name}</b><p>${a.hidden && !got ? '隐藏成就：完成特定条件后揭晓' : a.desc}</p></div></div>`;
    }).join('')}</div>
      <div class="modalNote">成就永久保存在本机 localStorage（前缀 ${STORAGE_PREFIX}）。使用作弊码、调试参数或跳关后，本机成就将永久禁用。${this.host.flags.disabled ? '<b class="warn"> 当前浏览器配置已永久禁用成就。</b>' : ''}</div>`;
  }
  private helpHtml(): string {
    return `<div class="helpGrid">
      <div><h4>镜头与鼠标</h4><ul>
        <li><b>左键</b>：点选单位 / 建筑 / 资源；空白处拖动框选己方单位；双击选同类</li>
        <li><b>右键</b>：移动 / 攻击 / 采集 / 建造 / 修理 / 进驻 / 设置集结点；按住 Ctrl 或开启“攻击移动”为攻击移动</li>
        <li><b>中键 / 右键 / 空格+左键 拖动</b>：平移镜头；<b>滚轮</b>或 +/-：缩放；<b>WASD / 方向键</b>：平移</li>
        <li><b>左下角小地图</b>：点击 / 拖动跳转镜头；“图例”按钮切换 地形 / 外交 / 视野 三视图</li>
      </ul></div>
      <div><h4>指令网格（3×5 热键）</h4><ul>
        <li>热键：<b>Q W E R T / A S D F G / Z X C V B</b>；超过 15 项时最后一格翻页</li>
        <li>文明最多 2 页建造菜单：先选村民 → 按热键或点击建筑图标 → 左键放置（R 旋转墙/门，Shift 连续放置）</li>
        <li>选中建筑 → 训练单位 / 研究科技 / 升级时代 / 敲钟 / 开关城门 / 市场买卖</li>
      </ul></div>
      <div><h4>系统键</h4><ul>
        <li><b>F1</b> 科技树 · <b>F2</b> 外交 · <b>F3</b> 暂停 · <b>F4</b> 倍速（1×→1.5×→2×→2.5×→3×）</li>
        <li><b>F5</b> 快速保存 · <b>F9</b> 快速读取 · <b>F6</b> 分数板（本地存档 aoe2_remake_v1_save_0）</li>
        <li><b>.</b> 空闲村民 · <b>Tab</b> 空闲军事单位 · <b>Delete</b> 删除选中单位 · <b>Esc</b> 菜单/取消放置</li>
      </ul></div>
      <div><h4>胜负与特殊规则</h4><ul>
        <li>常规：摧毁全部敌方建筑与单位；或建世界奇观守 300 秒；或集齐 5 件圣物送入修道院守 300 秒</li>
        <li>弑君：每位玩家有国王，敌王阵亡即淘汰</li>
        <li>四种随机地图：阿拉伯缓坡、黑森林密林暗道、河道渡口浅滩、海陆群岛（运输船 / 炮舰）</li>
        <li>昼夜：维尔纽斯战役白昼 180 秒猛攻、夜晚 90 秒停战；其他场景可作氛围标识</li>
      </ul></div>
    </div>`;
  }
  private pauseHtml(eng: Engine): string {
    const camp = eng.opts.mode === 'campaign';
    return `<div class="pauseWrap">
      <div class="pauseBtns">
        <button class="btn primary" data-act="resumeGame">▶ 继续游戏（F3）</button>
        <button class="btn" data-act="restart">🔄 重新开始</button>
        <button class="btn" data-act="toMenu">🏠 返回主菜单</button>
        <button class="btn" data-act="sound">${this.host.audio.muted ? '🔇 开启音效' : '🔊 关闭音效'}</button>
        <button class="btn" data-act="save">💾 快速保存（F5）</button>
        <button class="btn" data-act="load">📂 快速读取（F9）</button>
      </div>
      <div class="pauseRight">
        <div class="cheatBox"><div class="mh">作弊码 <span class="dim">（启用后成就永久失效并亮红标）</span></div>
          <div class="cheatRow"><input id="cheatInput" placeholder="例如：lumberjack / robin hood / aegis / marco / polo" /><button class="btn" data-act="applyCheat">启用</button></div>
          <div class="cheatList">${Object.keys(CHEATS).map((k) => `<code>${k}</code>`).join('')}</div>
        </div>
        <div class="pauseNote">${camp ? '战役模式不支持快速存读档。' : '快速存档保存到浏览器 localStorage（aoe2_remake_v1_save_0），可随时 F9 读取。'}${eng.cheatUsed ? '<br><b class="warn">本局已使用作弊码，成就已失效。</b>' : ''}</div>
        ${this.host.flags.disabled ? '<div class="pauseNote"><b class="warn">⛔ 本机已因调试 / 作弊 / 跳关参数永久禁用成就。</b></div>' : ''}
      </div>
    </div>`;
  }
  private applyCheatInput() {
    const eng = this.host.getEngine(); if (!eng) return;
    const inp = this.root.querySelector('#cheatInput') as HTMLInputElement | null; if (!inp) return;
    const txt = inp.value.trim(); if (!txt) return;
    const ok = eng.applyCheat(txt);
    if (ok) { inp.value = ''; this.refreshBadge(); this.toast('作弊码已生效：' + txt, 'warn'); this.host.audio.play('wololo'); }
    else if (txt.toLowerCase() === 'i r winner') { eng.finish(true, 'cheat', 'victory', 0); inp.value = ''; }
    else if (txt.toLowerCase() === 'i r loser' || txt.toLowerCase() === 'black death') { eng.finish(false, 'cheat', 'defeat', -1); inp.value = ''; }
    else this.toast('未知作弊码', 'err');
  }

  /* ------------------------------ 结算 ------------------------------ */
  showGameOver(d: any) {
    const eng = this.host.getEngine(); if (!eng) return;
    this.overOpen = true; this.hideModal(); this.cancelPlacement();
    const win = !!d.win; const pl = eng.players[0];
    const campId = eng.opts.campaignId || ''; const act = eng.opts.act || 1;
    const canNext = win && eng.opts.mode === 'campaign' && campId === 'diaoyu' && act < 4;
    const reasonTxt: Record<string, string> = {
      conquest: win ? '征服胜利：敌军已全部覆灭' : '征服失败：你的文明已无可用建筑与单位', wonder: win ? '奇观胜利：世界奇观倒计时归零' : '奇观失守', relic: '圣物胜利：集齐 5 件圣物并守住倒计时',
      supply: '截杀 5 辆补给车！条顿大军粮道断绝，维尔纽斯守住了', castles: '三座城堡全部陷落，维尔纽斯失守', hero: '英雄阵亡', castle: '核心城堡陷落', escort: '成功护送 40 名以上义军与黎利抵达金旗撤离区！',
      act: '本幕目标达成', ships: '粮船全部沉没', cheat: '作弊指令', elimination: '已被淘汰',
    };
    let extra = '';
    if (win && eng.opts.mode === 'campaign') {
      const c = CAMPAIGNS[campId];
      if (c && c.achievement) extra = campId === 'diaoyu' ? '成就「上帝折鞭」需要完成三条支线后通关最终幕' : `战役成就：${ACHIEVEMENTS.find((a) => a.id === c.achievement)?.name || ''}`;
    }
    this.over.innerHTML = `<div class="overBox ${win ? 'win' : 'lose'}">
      <div class="overTitle">${win ? '🏆 胜利' : '💀 失败'}</div>
      <div class="overSub">${d.title === 'wonder' ? '' : ''}${d.reason === 'act' && camIdNext(eng) ? '' : reasonTxt[d.reason] || (win ? '目标达成' : '目标失败')}</div>
      ${extra ? `<div class="overExtra">${extra}</div>` : ''}
      <table class="tbl small"><tbody>
        <tr><th>文明</th><td>${CIVS[pl.civ]?.name || pl.civ}</td><th>时代</th><td>${AGE_NAMES[pl.age]}</td><th>用时</th><td>${this.fmtTime(eng.time)}</td></tr>
        <tr><th>击杀</th><td>${pl.stats.kills}</td><th>损失</th><td>${pl.stats.losses}</td><th>采集</th><td>${Math.round(pl.stats.gathered)}</td></tr>
        <tr><th>分数</th><td>${this.scoreOf(eng, pl)}</td><th>高地击杀</th><td>${pl.stats.highGroundKills}</td><th>建筑</th><td>${pl.stats.built}</td></tr>
      </tbody></table>
      <div class="overBtns">
        ${canNext ? `<button class="btn primary big" data-act="nextAct">▶ 进入下一幕</button>` : ''}
        <button class="btn" data-act="restart">🔄 再战一局</button>
        <button class="btn" data-act="toMenu">🏠 返回主菜单</button>
      </div>
    </div>`;
    this.over.classList.remove('hidden');
  }

  /* ------------------------------ 事件 ------------------------------ */
  handleEvents(evs: Array<{ type: string; data: any }>) {
    if (!this.attached) return;
    const eng = this.host.getEngine(); if (!eng) return;
    for (const ev of evs) {
      const d = ev.data || {};
      switch (ev.type) {
        case 'announce': {
          const mine = d.owner === 0 || d.owner === -1 || d.owner === undefined;
          this.toast(d.text, mine ? 'info' : 'world');
          if (d.owner === 0 && /敌军|袭击|进攻|警报|失守/.test(d.text)) this.host.audio.play('error');
          break;
        }
        case 'error': this.toast(d.text, 'err'); this.host.audio.play('error'); break;
        case 'ageUp': if (d.owner === 0) { this.bigBanner(`进入 ${AGE_NAMES[eng.players[0].age]}时代`, '新的建筑、科技与兵种已解锁'); } break;
        case 'age': break;
        case 'wonder': this.toast(d.text || '世界奇观开始倒计时！', 'warn'); break;
        case 'place': if (d.owner === 0) this.host.audio.play('place'); break;
        case 'complete': if (d.owner === 0) { this.host.audio.play('build'); } break;
        case 'buildFx': if (this.toastT <= 0) { this.toastT = 0.9; this.host.audio.play('build'); } break;
        case 'melee': case 'attack': if (Math.random() < 0.22) this.host.audio.play('attack'); break;
        case 'dmg': if (Math.random() < 0.3) this.host.audio.play('hit'); break;
        case 'death': {
          if (Math.random() < 0.35) this.host.audio.play('hit');
          break;
        }
        case 'explode': case 'splash': case 'trebImpact': case 'cannonHit': this.host.audio.play('boom'); break;
        case 'wololo': this.host.audio.play('wololo'); this.toast('Wololo！敌方单位被招降', 'info'); break;
        case 'bell': this.host.audio.play('bell'); break;
        case 'gold': if (d.owner === 0 && Math.random() < 0.5) this.host.audio.play('gold'); break;
        case 'tradeDone': case 'trade': if (d && d.text) this.toast(d.text, 'info'); break;
        case 'campTasks': this.objDirty = true; break;
        default: break;
      }
    }
  }
  private objDirty = false;

  /* ------------------------------ 每帧更新 ------------------------------ */
  update(dt: number) {
    // 菜单状态下也接受弹窗关闭等；toast 只在 hud 显示
    if (this.bigT > 0) { this.bigT -= dt; if (this.bigT <= 0) this.bigEl.classList.remove('show'); }
    if (!this.attached) return;
    const eng = this.host.getEngine(); if (!eng) return;
    this.toastT -= dt;
    if (this.toastT <= 0) {
      this.toastT = 0.5;
      let changed = false;
      for (const t of this.toasts) { t.t -= 0.5; } if (this.toasts.some((t) => t.t <= 0)) { this.toasts = this.toasts.filter((t) => t.t > 0); changed = true; }
      if (changed) this.renderToasts();
    }
    // 提示浮层跟随
    if (!this.tipEl.classList.contains('hidden')) {
      const x = Math.min(this.pointer.x + 16, window.innerWidth - 260); const y = Math.min(this.pointer.y + 18, window.innerHeight - 80);
      this.tipEl.style.transform = `translate(${x}px, ${y}px)`;
    }
    if ((this as any).shiftHeld !== undefined) (this as any).shiftHeld = false;
    this.uiT -= dt; this.mmT -= dt;
    if (this.uiT <= 0) {
      this.uiT = 0.14; this.refreshTop();
      if (this.modalKind === 'score' || this.modalKind === 'diplo') { /* 实时刷新：低频重建 */ }
      this.refreshObjT -= 0.14; if (this.refreshObjT <= 0) { this.refreshObjT = 0.5; this.refreshObjectives(); this.objDirty = false; }
      this.refreshSel(false);
    }
    if (this.mmT <= 0) { this.mmT = 0.12; this.drawMinimap(); }
  }
  private refreshObjT = 0;
}
function camIdNext(eng: Engine): boolean { return eng.opts.campaignId === 'diaoyu' && (eng.opts.act || 1) < 4; }
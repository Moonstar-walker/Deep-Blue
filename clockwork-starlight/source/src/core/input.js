const KEY_ACTIONS = {
  ArrowLeft: ['left'], KeyA: ['left'],
  ArrowRight: ['right'], KeyD: ['right'],
  ArrowUp: ['up', 'jump'], KeyW: ['up', 'jump'],
  ArrowDown: ['down'], KeyS: ['down'],
  Space: ['jump', 'confirm'],
  KeyJ: ['attack'], KeyZ: ['attack'],
  ShiftLeft: ['dash'], ShiftRight: ['dash'], KeyX: ['dash'],
  KeyK: ['burst'], KeyC: ['burst'],
  KeyL: ['dodge'], KeyV: ['dodge'],
  KeyT: ['auto'], KeyP: ['pause'], Escape: ['pause'], KeyM: ['mute'], KeyR: ['restart'], Enter: ['confirm'],
};

export class Input {
  constructor() {
    this.held = Object.create(null);
    this.edges = new Set();
    this.touchHeld = Object.create(null);
    this.isTouch = false;
    window.addEventListener('keydown', (e) => {
      const acts = KEY_ACTIONS[e.code];
      if (!acts) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      for (const a of acts) {
        if (!this.held[a]) this.edges.add(a);
        this.held[a] = true;
      }
    });
    window.addEventListener('keyup', (e) => {
      const acts = KEY_ACTIONS[e.code];
      if (!acts) return;
      for (const a of acts) this.held[a] = false;
    });
    window.addEventListener('blur', () => {
      for (const k of Object.keys(this.held)) this.held[k] = false;
      for (const k of Object.keys(this.touchHeld)) this.touchHeld[k] = false;
    });
  }

  bindTouch(root) {
    const btns = root.querySelectorAll('[data-act]');
    btns.forEach((el) => {
      const act = el.dataset.act;
      const down = (e) => {
        e.preventDefault();
        this.isTouch = true;
        if (!el.dataset.hold) this.edges.add(act);
        this.touchHeld[act] = true;
        el.classList.add('down');
      };
      const up = (e) => {
        if (e) e.preventDefault();
        this.touchHeld[act] = false;
        el.classList.remove('down');
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    });
  }

  down(a) {
    return !!(this.held[a] || this.touchHeld[a]);
  }

  pressed(a) {
    return this.edges.has(a);
  }

  clearEdges() {
    this.edges.clear();
  }

  snapshot() {
    return {
      left: this.down('left'), right: this.down('right'), up: this.down('up'), down: this.down('down'),
      jump: this.down('jump'), jumpP: this.edges.has('jump'),
      attack: this.down('attack'), attackP: this.edges.has('attack'),
      dash: this.down('dash'), dashP: this.edges.has('dash'),
      burst: this.down('burst'), burstP: this.edges.has('burst'),
      dodge: this.down('dodge'), dodgeP: this.edges.has('dodge'),
    };
  }
}
const ICON = {
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3.2l1.4-2h6.8l1.4 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="13.2" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M5 9V5h4M19 9V5h-4M5 15v4h4M19 15v4h-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const HINTS = {
  orbit: '拖动旋转 · 滚轮缩放 · 右键或 Shift 拖动平移',
  follow: '镜头跟随列车 · 拖动环绕 · 滚轮远近',
  cabin: '车厢观景 · 拖动转头看向窗外',
  cine: '自动电影运镜 · 点击任意机位可接管',
  walk: 'WASD 行走 · Shift 奔跑 · 拖动转向',
};

export function createUI({ views, presets, onView, onEnv, onPhoto, onSound }) {
  const root = document.getElementById('ui');
  root.innerHTML = `
    <div class="title">
      <div class="title-cn">海之终站</div>
      <div class="title-en">THE OCEAN TERMINUS</div>
    </div>
    <div class="envs glass" id="envs"></div>
    <div class="status"><span class="dot" id="statusDot"></span><span id="statusText"></span></div>
    <div class="hint" id="hint"></div>
    <div class="views glass" id="views"></div>
    <div class="tools">
      <button class="tool glass" id="btnSound" title="环境音">${ICON.mute}</button>
      <button class="tool glass" id="btnPhoto" title="摄影模式 (H)">${ICON.camera}</button>
      <button class="tool glass" id="btnFull" title="全屏">${ICON.full}</button>
    </div>
    <div class="photo-tip" id="photoTip">摄影模式 · 按 H 或 Esc 退出</div>`;
  const envBox = root.querySelector('#envs');
  const viewBox = root.querySelector('#views');
  const hint = root.querySelector('#hint');
  const statusText = root.querySelector('#statusText');
  const statusDot = root.querySelector('#statusDot');
  const photoTip = root.querySelector('#photoTip');
  let photo = false;
  let idle = 0;
  let hintTimer = 0;

  presets.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = p.label;
    b.dataset.name = p.name;
    b.title = `快捷键 ${i + 1}`;
    b.addEventListener('click', () => {
      onEnv(p.name);
      setEnv(p.name);
    });
    envBox.appendChild(b);
  });
  views.forEach((v, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = v.name;
    b.title = `快捷键 ${String.fromCharCode(49 + i)}`;
    b.addEventListener('click', () => onView(i));
    viewBox.appendChild(b);
  });

  function setEnv(name) {
    envBox.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.name === name));
  }
  function setView(i) {
    viewBox.querySelectorAll('.chip').forEach((b, k) => b.classList.toggle('on', k === i));
    hint.textContent = HINTS[views[i].mode] || '';
    hint.classList.add('show');
    hintTimer = 5;
  }
  function setPhoto(on) {
    photo = on;
    root.classList.toggle('photo', on);
    photoTip.classList.toggle('show', on);
    if (on) setTimeout(() => photoTip.classList.remove('show'), 2600);
    onPhoto(on);
  }
  function setVisible(v) {
    root.style.display = v ? '' : 'none';
  }

  const btnSound = root.querySelector('#btnSound');
  let soundOn = false;
  btnSound.addEventListener('click', () => {
    soundOn = onSound();
    btnSound.innerHTML = soundOn ? ICON.sound : ICON.mute;
    btnSound.classList.toggle('on', soundOn);
  });
  root.querySelector('#btnPhoto').addEventListener('click', () => setPhoto(!photo));
  root.querySelector('#btnFull').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') setPhoto(!photo);
    else if (e.code === 'Escape' && photo) setPhoto(false);
    else if (e.key >= '1' && e.key <= '8') {
      const i = Number(e.key) - 1;
      if (views[i]) onView(i);
    }
  });
  window.addEventListener('pointermove', () => {
    idle = 0;
    root.classList.remove('dim');
  });

  setEnv(presets[0].name);
  setView(0);
  return {
    setPhoto,
    setVisible,
    setEnv,
    setView,
    setStatus(text, moving) {
      if (statusText.textContent !== text) statusText.textContent = text;
      statusDot.classList.toggle('moving', moving);
    },
    update(dt) {
      idle += dt;
      if (idle > 7) root.classList.add('dim');
      if (hintTimer > 0) {
        hintTimer -= dt;
        if (hintTimer <= 0) hint.classList.remove('show');
      }
    },
  };
}

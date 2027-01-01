(function () {
  const DL = (window.DL = window.DL || {});

  DL.LETTERS = [
    {
      id: 'sea',
      to: '给海',
      sub: '写给潮水的一封信',
      preview: '海：今天也谢谢你替我把信收好。你送来一只系红丝带的信，我把它放进了 01 号信箱，等潮水退去，它的主人会来的。',
      toast: '信浮出了海面，变成水面上新亮起的一盏灯。',
    },
    {
      id: 'age3',
      to: '给三岁的你',
      sub: '写给还没长大的自己',
      preview: '三岁的你：别怕黑，黑里有灯；也别急着长大，长大以后要上夜班。记得多睡一会儿。',
      toast: '一艘小小的纸船载着它穿过了光柱 —— 三岁的你，今晚好梦。',
    },
    {
      id: 'future',
      to: '给未来的自己',
      sub: '写给很久以后的你',
      preview: '未来的你：如果还没学会告别，就把这封信放在明年的潮水里。潮水会记得把它送回今晚的灯下。',
      toast: '信穿过了海面 —— 未来的你，会在某个夜里收到它。',
    },
  ];

  DL.POIS = [
    {
      id: 'mailboxes', num: '01', group: 'look', name: '十二只黄铜信箱', sub: '信天翁号 · 船艉门廊',
      at: [8.9, 7.25, -3.5],
      view: { tx: 8.9, ty: 7.3, tz: -3.0, yaw: 0.24, pitch: 0.17, dist: 11.2, fov: 30 },
      text: '十二只信箱，十二个收信人：给此刻的你、给海、给风、给远航的水手、给失眠的鲸……每扇箱门上都镶着一枚贝壳名牌。01 号信箱系着红丝带，门缝里露出半截牛皮纸信封，脚下的甲板还积着一小汪水——潮水送它来的时候，邮差大概还没醒。',
      tip: '05、09、02 号信箱里，也各露出了一角信封。',
    },
    {
      id: 'lamp-chime', num: '02', group: 'look', name: '门灯与贝壳风铃', sub: '门廊檐下',
      at: [9.9, 8.75, -0.2],
      view: { tx: 10.3, ty: 8.5, tz: 0.0, yaw: 0.95, pitch: 0.08, dist: 6.6, fov: 30 },
      text: '门廊上挂着一盏灯笼鱼壁灯，细牙、弯触角，玻璃罩里一点暖核。白天它只是块铜片，入夜便开始不安分地眨眼。旁边的贝壳风铃串着四枚铜片和五枚贝壳，风一过，叮叮当当地拼出一句没说出口的话。',
      tip: '走近门廊时，灯笼鱼会亮两下，像在确认来的是谁。',
    },
    {
      id: 'jelly-lamp', num: '03', group: 'look', name: '水母呼吸灯', sub: '柜台上方',
      at: [4.25, 8.45, 0.5],
      view: { tx: 4.25, ty: 8.35, tz: 0.5, yaw: 1.02, pitch: 0.1, dist: 6.9, fov: 30 },
      text: '悬在柜台上方的钟形罩里，住着一只不蜇人的水母灯。它一呼一吸，光就一涨一落，把胡桃木台面照成蜂蜜的颜色，九条触手跟着水流轻轻打卷。它照亮的不是信，是写信的人。',
      tip: '点它一下，它会急促地呼吸两回，光也亮起来。',
    },
    {
      id: 'nautilus', num: '04', group: 'look', name: '鹦鹉螺台灯', sub: '柜台 · 台灯',
      at: [4.25, 7.02, 0.35],
      view: { tx: 4.3, ty: 7.02, tz: 0.35, yaw: 0.92, pitch: 0.24, dist: 4.4, fov: 30 },
      text: '灯臂是一枚剖开的鹦鹉螺壳，对数螺线一圈一圈长到灯口，螺室里流着细碎的珠光。灯亮着的时候，整张柜台就像一枚刚被撬开的月亮。',
      tip: '点亮后，螺壳里的光珠会一颗颗浮起来。',
    },
    {
      id: 'postmark', num: '05', group: 'look', name: '潮汐邮戳', sub: '柜台 · 邮戳组',
      at: [4.32, 7.02, 0.95],
      view: { tx: 4.34, ty: 7.0, tz: 0.95, yaw: 0.82, pitch: 0.34, dist: 3.5, fov: 30 },
      text: '黄铜戳头是一枚十二角的潮汐表，按下去，信纸上便落下一圈青蓝色的邮戳，像一滴夜光藻。印泥盒里的光会顺着字迹一路干下去，旁边的信已经盖好了一枚。',
      tip: '点击后，邮戳会重重地落下一次。',
    },
    {
      id: 'letter-inks', num: '06', group: 'look', name: '半封信 · 三瓶墨', sub: '写字台 · 左墙舷窗下',
      at: [-4.62, 7.05, -1.7],
      view: { tx: -4.7, ty: 6.88, tz: -1.85, yaw: 0.72, pitch: 0.22, dist: 5.2, fov: 30 },
      text: '写字台上摊着写了一半的信：「见字如面。今夜潮水很轻……」三瓶墨分别是夜海蓝、琥珀棕和星砂银，各自装着不同颜色的夜。羽毛笔还插在瓶里，好像写字的人只是起身添了杯茶。',
      tip: '凑近了停一会儿，能听见笔尖在纸上沙沙作响。',
    },
    {
      id: 'anemone', num: '07', group: 'look', name: '夜合海葵花', sub: '矮几 · 粉色陶盆',
      at: [-4.04, 6.3, 3.14],
      view: { tx: -4.04, ty: 6.32, tz: 3.14, yaw: 0.8, pitch: 0.3, dist: 2.6, fov: 30 },
      text: '矮几上的粉盆里养着一株夜合海葵，十八片花瓣分两圈围坐，夜里会透出淡淡的荧光。有人靠近，它就羞怯地合拢；人一走开，它又慢慢开回来。它记得每一个凑近看它的人。',
      tip: '凑近约 1.5 秒，它会啪地合上；过 4 秒左右再绽开。',
    },
    {
      id: 'wax-seal', num: '08', group: 'look', name: '火漆与铜印', sub: '写字台 · 烛火边',
      at: [-4.38, 6.85, -1.15],
      view: { tx: -4.34, ty: 6.9, tz: -1.15, yaw: 1.12, pitch: 0.42, dist: 3.2, fov: 30 },
      text: '融蜡勺悬在烛火上方，琥珀色的蜡滴下来，在信封上落成一枚温热的圆，铜印再稳稳压下去。封好的是秘密，留下的是纹章。',
      tip: '点击一次，看一滴蜡落成封印。',
    },
    {
      id: 'scale-stamps', num: '09', group: 'look', name: '信件秤与邮票册', sub: '柜台 · 账本旁',
      at: [4.28, 7.06, 1.55],
      view: { tx: 4.28, ty: 7.05, tz: 1.55, yaw: 0.72, pitch: 0.36, dist: 4.5, fov: 30 },
      text: '贝壳秤盘上的两封信正在比谁更重一些，鱼形砝码和游码慢慢晃着找平衡。旁边的邮票册里夹着一整版潮汐邮票，放大镜压在一旁：每一枚邮票上，都画着一片不同的海。',
      tip: '点击后，秤盘会轻轻弹一下。',
    },
    {
      id: 'pigeonholes', num: '10', group: 'look', name: '分信格与铜梯', sub: '后墙 · 柜台后',
      at: [-0.7, 7.65, -4.15],
      view: { tx: -0.6, ty: 7.5, tz: -4.1, yaw: 0.12, pitch: 0.15, dist: 10.6, fov: 30 },
      text: '四十八个分信格贴着歪歪斜斜的手写标签：给还没出生的外甥女、给旧地址、给不会再见面的人……格子里塞着搁浅的信、迟到的信，和还没决定寄给谁的信。一封分好的信正顺着黄铜滑梯滑进藤篮里。',
      tip: '点击后，会有一封信顺着铜梯滑下来。',
    },
    {
      id: 'bench-musicbox', num: '11', group: 'look', name: '等信长椅与八音盒', sub: '左墙 · 靠窗',
      at: [-4.3, 6.6, 1.9],
      view: { tx: -4.4, ty: 6.5, tz: 2.1, yaw: 0.9, pitch: 0.26, dist: 5.4, fov: 30 },
      text: '长椅上放着油纸伞、没织完的毛线和一封「致 还没回来的人」。矮几上的八音盒摇起发条，会放一首极慢的摇篮曲：八个乐句反复绕回来，有一两个音总像走调了半分。',
      tip: '点一下八音盒，它会自己唱完八个小节。',
    },
    {
      id: 'kettle', num: '12', group: 'look', name: '茶水角铜壶', sub: '后墙左角 · 铁炉',
      at: [-4.42, 6.9, -3.95],
      view: { tx: -4.45, ty: 6.8, tz: -4.0, yaw: 0.52, pitch: 0.22, dist: 5.3, fov: 30 },
      text: '铁炉上的铜壶有一张鲸鱼尾巴似的壶嘴，水开了也不尖叫，只是慢慢吐出一圈圈白汽。旁边的海带茶罐上贴着一张纸条：夜班的人，先暖手，再拆信。',
      tip: '点击后，壶嘴会喷出一团蒸汽。',
    },
    {
      id: 'floor-port', num: '13', group: 'look', name: '玻璃地板舷窗', sub: '地板中央',
      at: [1.5, 5.78, 1.55],
      view: { tx: 1.5, ty: 5.65, tz: 1.55, yaw: 0.58, pitch: 0.86, dist: 4.5, fov: 30 },
      text: '撬开一块地板，是一扇黄铜圆窗，十颗螺栓把它稳稳嵌在甲板上。三条小鱼每天绕着窗口打转，像在替邮局核对潮水的钟点。',
      tip: '点击后，窗下的小鱼会飞快地绕上一圈。',
    },
    {
      id: 'tide-clock', num: '14', group: 'look', name: '潮汐钟', sub: '后墙 · 海图旁',
      at: [3.0, 7.72, -4.3],
      view: { tx: 3.1, ty: 7.62, tz: -4.3, yaw: -0.24, pitch: 0.1, dist: 4.8, fov: 30 },
      text: '钟面上两根针，一根指时辰，一根指潮位。月亮窗里的小月相跟着月升潮慢慢转。它走时不算准，可对潮水从不出错。旁边钉着一张信风海图，四枚铜钉按着四个角。',
      tip: '点击后，潮针会像被谁拨了一下，轻轻晃起来。',
    },
    {
      id: 'send-letter', num: '✉', group: 'event', name: '寄一封信', sub: '今夜的事 · 三封可选',
      at: [11.95, 6.75, 2.4], mk: 1.15,
      view: { tx: 8.4, ty: 7.4, tz: 0.2, yaw: 0.42, pitch: 0.2, dist: 15.5, fov: 31 },
      text: '写一封不会寄错的信：选一封，看着它从柜台浮起，穿过光柱升到海面，变成水面上新亮起的一盏灯。水面上的每一盏灯，都是一封已经寄到的信。',
      tip: '点下面的按钮，或直接按「寄一封信」。',
      letters: true,
    },
    {
      id: 'whale', num: '♪', group: 'event', name: '鲸歌过境', sub: '今夜的事 · 可遇也可求',
      at: [-2.0, 16.6, -9.8], mk: 2.3,
      view: { tx: 0.6, ty: 15.0, tz: -5.2, yaw: 0.32, pitch: 0.1, dist: 38, fov: 34 },
      text: '每隔一阵，会有一头鲸从邮局屋顶上方缓缓游过，留下一段三段式的吟唱。鲸经过时，整间屋子的灯都会暗一下，像在向它低头。它迟早会来；你也可以现在就把一声鲸歌递出去。',
      tip: '点击后，鲸会应声而至（约半分钟游完全程）。',
    },
    {
      id: 'tides', num: '◐', group: 'event', name: '三种潮汐', sub: '今夜的事 · 换一片潮水',
      at: [0.3, 30.05, 0.2], mk: 1.5,
      view: { tx: 0.6, ty: 12.6, tz: 0.4, yaw: 0.62, pitch: 0.36, dist: 62, fov: 30 },
      text: '潮汐决定今夜的颜色：琥珀暮潮是暖的，月升潮是银蓝的，蓝调静潮最深最静、夜光藻也最灿烂。换一种潮水，海水的天色、光柱、屋里的灯和声音都会跟着慢慢变过去。',
      tip: '点下面的按钮，或使用底部工具栏切换。',
      moods: true,
    },
  ];
  DL.POI_MAP = {};
  DL.POIS.forEach((p) => (DL.POI_MAP[p.id] = p));

  DL.UI = class UI {
    constructor(h) {
      this.h = h;
      this.active = null;
      this.mood = 0;
      this.manualOpen = window.innerWidth > 920;
      this.toastTimer = 0;
      this.build();
    }

    build() {
      const manual = document.getElementById('manual');
      manual.innerHTML = `
        <div class="m-head">
          <div class="m-title"><span class="m-kicker">SHIFT MANUAL · 1:50</span><h2>夜班手册</h2></div>
          <button class="m-close" id="m-close" aria-label="收起手册">×</button>
        </div>
        <div id="poi-card" class="hidden">
          <div class="pc-top"><span id="pc-kicker"></span><button id="pc-back" class="pc-back">⟲ 回到全景</button></div>
          <h3 id="pc-title"></h3>
          <div id="pc-sub" class="pc-sub"></div>
          <p id="pc-text"></p>
          <p id="pc-tip" class="pc-tip"></p>
          <div id="pc-extra" class="pc-extra"></div>
        </div>
        <div class="m-body" id="m-body">
          <div class="m-group">
            <h4><span>细看物件</span><em>十四件 · 点一下，镜头会带你凑近</em></h4>
            <div id="list-look" class="plist"></div>
          </div>
          <div class="m-group">
            <h4><span>今夜的事</span><em>三件 · 可以亲手做</em></h4>
            <div id="list-event" class="plist"></div>
          </div>
          <p class="m-foot">拖动旋转 · 滚轮缩放 · 右键或 Shift 拖动平移 · 双击复位</p>
        </div>`;

      const mk = (p) =>
        `<button class="poi" data-id="${p.id}"><span class="num">${p.num}</span><span class="nm"><b>${p.name}</b><i>${p.sub}</i></span><span class="ar">›</span></button>`;
      document.getElementById('list-look').innerHTML = DL.POIS.filter((p) => p.group === 'look').map(mk).join('');
      document.getElementById('list-event').innerHTML = DL.POIS.filter((p) => p.group === 'event').map(mk).join('');

      manual.querySelectorAll('.poi').forEach((el) => {
        const id = el.dataset.id;
        el.addEventListener('mouseenter', () => this.h.hover(id));
        el.addEventListener('mouseleave', () => this.h.hover(null));
        el.addEventListener('focus', () => this.h.hover(id));
        el.addEventListener('blur', () => this.h.hover(null));
        el.addEventListener('click', () => this.h.poi(id));
      });
      document.getElementById('m-close').addEventListener('click', () => this.setManual(false));
      document.getElementById('pc-back').addEventListener('click', () => this.h.reset());

      // toolbar
      document.getElementById('tb-reset').addEventListener('click', () => this.h.reset());
      document.querySelectorAll('#tb-tides button').forEach((b) =>
        b.addEventListener('click', () => {
          this.h.mood(+b.dataset.m);
        }),
      );
      document.getElementById('tb-auto').addEventListener('click', () => this.h.auto());
      document.getElementById('tb-sound').addEventListener('click', () => this.h.sound());
      document.getElementById('tb-mark').addEventListener('click', () => this.h.markers());
      document.getElementById('tb-send').addEventListener('click', () => this.h.poi('send-letter'));
      document.getElementById('btn-manual').addEventListener('click', () => this.setManual(!this.manualOpen));

      // intro
      document.getElementById('intro-btn').addEventListener('click', () => this.h.start());

      // modal
      const modal = document.getElementById('modal');
      modal.querySelector('#modal-close').addEventListener('click', () => this.h.modalClose());
      modal.addEventListener('click', (e) => {
        if (e.target === modal) this.h.modalClose();
      });
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') this.h.modalClose();
      });
      this.setManual(this.manualOpen, true);
    }

    setManual(open, force) {
      this.manualOpen = open;
      document.getElementById('manual').classList.toggle('open', open);
      document.getElementById('btn-manual').classList.toggle('on', open);
      if (force) return;
      this.h.tick && this.h.tick();
    }

    setProgress(p) {
      const bar = document.getElementById('loader-bar');
      if (bar) bar.style.width = Math.round(p * 100) + '%';
    }

    hideLoader() {
      const l = document.getElementById('loader');
      l.classList.add('gone');
      setTimeout(() => l.remove(), 900);
    }

    showIntro() {
      document.getElementById('intro').classList.add('show');
    }

    hideIntro() {
      document.getElementById('intro').classList.add('gone');
      setTimeout(() => document.getElementById('intro').classList.remove('show', 'gone'), 1300);
    }

    setActive(p) {
      this.active = p ? p.id : null;
      const card = document.getElementById('poi-card');
      document.querySelectorAll('#manual .poi').forEach((el) => el.classList.toggle('on', el.dataset.id === this.active));
      if (!p) {
        card.classList.add('hidden');
        document.getElementById('m-body').classList.remove('hidden');
        return;
      }
      card.classList.remove('hidden');
      document.getElementById('m-body').classList.add('hidden');
      document.getElementById('pc-kicker').textContent = p.group === 'look' ? `细看物件 · ${p.num}` : `今夜的事 · ${p.num}`;
      document.getElementById('pc-title').textContent = p.name;
      document.getElementById('pc-sub').textContent = p.sub;
      document.getElementById('pc-text').textContent = p.text;
      document.getElementById('pc-tip').textContent = p.tip ? `◦ ${p.tip}` : '';
      const ex = document.getElementById('pc-extra');
      ex.innerHTML = '';
      if (p.moods) {
        const names = ['琥珀暮潮', '月升潮', '蓝调静潮'];
        names.forEach((n, i) => {
          const b = document.createElement('button');
          b.className = 'pc-btn mood' + (i === this.mood ? ' on' : '');
          b.textContent = n;
          b.addEventListener('click', () => this.h.mood(i));
          ex.appendChild(b);
        });
      }
      if (p.letters) {
        const b = document.createElement('button');
        b.className = 'pc-btn primary';
        b.textContent = '✉ 挑一封信寄出去';
        b.addEventListener('click', () => this.h.openModal());
        ex.appendChild(b);
      }
      if (p.id === 'whale') {
        const b = document.createElement('button');
        b.className = 'pc-btn';
        b.textContent = '♪ 再唤一声';
        b.addEventListener('click', () => this.h.again('whale'));
        ex.appendChild(b);
      }
      if (p.id === 'bench-musicbox') {
        const b = document.createElement('button');
        b.className = 'pc-btn';
        b.textContent = '♪ 再摇一次发条';
        b.addEventListener('click', () => this.h.again('bench-musicbox'));
        ex.appendChild(b);
      }
      if (p.id === 'wax-seal') {
        const b = document.createElement('button');
        b.className = 'pc-btn';
        b.textContent = '✎ 再封一封';
        b.addEventListener('click', () => this.h.again('wax-seal'));
        ex.appendChild(b);
      }
      if (p.id === 'postmark') {
        const b = document.createElement('button');
        b.className = 'pc-btn';
        b.textContent = '✎ 再盖一次';
        b.addEventListener('click', () => this.h.again('postmark'));
        ex.appendChild(b);
      }
      // make sure the panel is visible on desktop when a card opens
      if (window.innerWidth > 920 && !this.manualOpen) this.setManual(true, true);
    }

    setMood(i) {
      this.mood = i;
      document.querySelectorAll('#tb-tides button').forEach((b) => b.classList.toggle('on', +b.dataset.m === i));
      document.querySelectorAll('#pc-extra .pc-btn.mood').forEach((b, k) => b.classList.toggle('on', k === i));
    }

    setToggle(id, on) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('on', on);
    }

    toast(msg, ms = 3000) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
    }

    openModal() {
      const list = document.getElementById('modal-letters');
      list.innerHTML = DL.LETTERS.map(
        (L) => `
        <div class="letter" data-id="${L.id}">
          <div class="lt-top"><span class="lt-to">${L.to}</span><span class="lt-sub">${L.sub}</span></div>
          <p>${L.preview}</p>
          <button class="pc-btn primary lt-send">折好 · 寄出</button>
        </div>`,
      ).join('');
      list.querySelectorAll('.letter').forEach((el) => {
        el.querySelector('.lt-send').addEventListener('click', () => this.h.sendLetter(el.dataset.id));
      });
      document.getElementById('modal').classList.remove('hidden');
    }

    closeModal() {
      document.getElementById('modal').classList.add('hidden');
    }
  };
})();

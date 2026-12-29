(() => {
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const paused = () => document.documentElement.classList.contains('paused');

function initMotion(root) {
  const button = root.querySelector('.motion');
  const sync = (stop) => {
    document.documentElement.classList.toggle('paused', stop);
    button.setAttribute('aria-label', stop ? '播放页面动效' : '暂停页面动效');
    button.querySelector('path').setAttribute('d', stop ? 'M5 3l12 7L5 17z' : 'M5 4h3v12H5zm7 0h3v12h-3z');
    document.dispatchEvent(new Event('motionchange'));
  };
  button.hidden = false;
  button.addEventListener('click', () => sync(!paused()));
  reduceMotion.addEventListener('change', () => sync(reduceMotion.matches));
  sync(reduceMotion.matches);
  const count = root.querySelector('#count');
  const start = performance.now();
  function tick(now) {
    const progress = Math.min(1, Math.max(0, (now - start) / 700));
    const value = paused() ? 500 : Math.round(500 * (1 - (1 - progress) ** 3));
    count.textContent = String(value);
    if (value < 500) requestAnimationFrame(tick);
  }
  if (!paused()) requestAnimationFrame(tick);
}

/* Header: clear over the hero, solid once content passes under it */
function initHeader(root) {
  const header = root.querySelector('.site-header'), marker = root.querySelector('h1');
  new IntersectionObserver(([entry]) => header.classList.toggle('scrolled', entry.intersectionRatio < .98), { rootMargin: '-72px 0px 100% 0px', threshold: .98 }).observe(marker);

  // Mark the section being read. A click marks its own link at once and keeps it while the page
  // travels there; the next scroll by hand takes over again.
  const hero = root.querySelector('.hero');
  const links = [...header.querySelectorAll('.site-nav a')];
  const sections = links.filter((link) => link.hash.length > 1).map((link) => [link, root.querySelector(link.hash)]).reverse();
  let held = false, settle = 0;
  const mark = (current) => links.forEach((link) => (link === current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
  const read = () => {
    const line = window.innerHeight * .25;
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      mark(sections[0][0]);
      return;
    }
    const atTop = hero.getBoundingClientRect().top >= header.getBoundingClientRect().top - 1;
    const found = !atTop && sections.find(([, section]) => {
      const box = section.getBoundingClientRect();
      return box.top <= line && box.bottom > line;
    });
    mark(found && found[0]);
  };
  const release = () => {
    clearTimeout(settle);
    settle = setTimeout(() => { held = false; }, 200);
  };
  document.addEventListener('scroll', () => (held ? release() : read()), { capture: true, passive: true });
  for (const byHand of ['wheel', 'touchmove']) document.addEventListener(byHand, () => { held = false; }, { passive: true });
  root.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    held = true;
    mark(links.includes(link) ? link : links.find((other) => other.hash.length > 1 && other.hash === link.hash));
    release();
  });
  read();

  const toggle = header.querySelector('.menu-toggle');
  const set = (open) => {
    header.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => set(!header.classList.contains('open')));
  header.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) set(false);
  });
  // any link closes the menu, and so does a click outside the header
  document.addEventListener('click', (event) => { if (event.target.closest('a') || !header.contains(event.target)) set(false); });
  header.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !header.classList.contains('open')) return;
    set(false);
    toggle.focus();
  });
}

/* Flow diagram, played as steps. "buy": the teams' requests are merged, then the channels light up
   one after another and Token comes down through 闪电虎. "move": idle teams hand quota to busy ones
   first, and a channel lights up only for what is still missing.
   The two alternate while in view until the visitor picks one; that one then repeats. */
const everyone = (text) => ({ busy: text, idle: text, steady: text });
const STEPS = {
  buy: [
    { hold: 2300, hub: '合并各团队的需求', text: everyone('提交需求'), up: 'all', level: { busy: 24, idle: 16, steady: 20 } },
    { hold: 1900, hub: '统一采购，增加 Token', lit: 0, text: everyone('增加中'), down: 'all', level: { busy: 38, idle: 26, steady: 32 } },
    { hold: 1900, hub: '统一采购，增加 Token', lit: 1, text: everyone('增加中'), down: 'all', level: { busy: 52, idle: 36, steady: 42 } },
    { hold: 1900, hub: '统一采购，增加 Token', lit: 2, text: everyone('增加中'), down: 'all', level: { busy: 66, idle: 46, steady: 52 } },
    { hold: 2500, hub: '统一采购，增加 Token', lit: 3, text: everyone('已到位'), down: 'all', level: { busy: 80, idle: 56, steady: 62 } },
  ],
  move: [
    { hold: 2700, hub: '优先调配闲置额度', text: { busy: '额度紧张', idle: '额度闲置', steady: '正常使用' }, up: 'idle', down: 'busy', level: { busy: 97, idle: 26, steady: 56 } },
    { hold: 2000, hub: '已完成跨团队调配', text: { busy: '已补充', idle: '已调出', steady: '正常使用' }, level: { busy: 72, idle: 60, steady: 56 } },
    { hold: 2900, hub: '按需补充 Token', lit: 2, text: { busy: '已增加', idle: '已调出', steady: '正常使用' }, down: 'busy', level: { busy: 54, idle: 60, steady: 56 } },
  ],
};
const TRAVEL = 1050;

function initFlow(section) {
  const flow = section.querySelector('.flow');
  const svg = flow.querySelector('.flow-lines');
  const hub = flow.querySelector('.hub');
  const sources = [...flow.querySelectorAll('.source')];
  const teams = [...flow.querySelectorAll('.team')];
  const cards = [...section.querySelectorAll('.mode')];
  let mode = 'buy', index = 0, timer = 0, visible = false, chosen = false;

  // one resting line and one light per card, both drawn downwards
  const lines = [...sources, ...teams].map((card) => {
    const [line, pulse] = ['', 'pulse'].map((name) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', name);
      path.setAttribute('pathLength', '100');
      return path;
    });
    return { card, line, pulse, role: card.dataset.role };
  });
  svg.replaceChildren(...lines.map((item) => item.line), ...lines.map((item) => item.pulse));

  function place() {
    const box = flow.getBoundingClientRect(), h = hub.getBoundingClientRect();
    if (!box.width) return;
    const port = (i, count) => h.left - box.left + h.width * (.14 + .72 * i / (count - 1));
    const shown = teams.filter((team) => team.offsetParent);
    for (const { card, line, pulse, role } of lines) {
      const r = card.getBoundingClientRect(), x = r.left + r.width / 2 - box.left;
      const [x1, y1, x2, y2] = role
        ? [port(Math.max(0, shown.indexOf(card)), shown.length), h.bottom - box.top, x, r.top - box.top]
        : [x, r.bottom - box.top, port(sources.indexOf(card), sources.length), h.top - box.top];
      const d = role && !shown.includes(card) ? '' : `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`;
      line.setAttribute('d', d);
      pulse.setAttribute('d', d);
    }
  }

  function show() {
    const step = STEPS[mode][index];
    const still = paused() || !visible;
    flow.dataset.mode = mode;
    hub.querySelector('p').textContent = step.hub;
    sources.forEach((source, i) => source.classList.toggle('lit', i === step.lit));
    teams.forEach((team) => {
      const role = team.dataset.role;
      team.querySelector('.state').textContent = step.text[role];
      team.querySelector('.meter i').style.width = `${step.level[role]}%`;
    });
    cards.forEach((card) => {
      const on = card.dataset.mode === mode;
      card.classList.toggle('is-on', on);
      card.querySelector('button').setAttribute('aria-pressed', String(on));
    });
    for (const { card, line, pulse, role } of lines) {
      const up = role && (step.up === 'all' || step.up === role);
      const down = role ? step.down === 'all' || step.down === role : sources[step.lit] === card;
      line.classList.toggle('on', Boolean(up || down));
      pulse.getAnimations().forEach((animation) => animation.cancel());
      if ((up || down) && !still) {
        pulse.animate([{ strokeDashoffset: 9 }, { strokeDashoffset: -101 }], {
          duration: TRAVEL, delay: role && down ? TRAVEL * .72 : 0, fill: 'both',
          direction: up ? 'reverse' : 'normal', easing: 'cubic-bezier(.45, .05, .55, .95)',
        });
      }
    }
  }

  function play() {
    clearTimeout(timer);
    show();
    if (visible && !paused()) timer = setTimeout(next, STEPS[mode][index].hold);
  }
  function next() {
    index += 1;
    if (index === STEPS[mode].length) {
      index = 0;
      if (!chosen) mode = mode === 'buy' ? 'move' : 'buy';
    }
    play();
  }
  // with reduced motion a mode holds the step where Token is added
  const start = (name) => { mode = name; index = paused() ? STEPS[name].length - 1 : 0; play(); };

  cards.forEach((card) => card.addEventListener('click', () => { chosen = true; start(card.dataset.mode); }));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) play();
    else clearTimeout(timer);
  }, { threshold: .4 }).observe(flow);
  new ResizeObserver(place).observe(flow);
  document.addEventListener('motionchange', () => start(mode));
  start('buy');
}

// Creating a draft does not mean a message was sent.
function initForm(form) {
  const contact = form.querySelector('.field input');
  const status = form.querySelector('.status');
  form.addEventListener('input', () => {
    status.textContent = '';
    contact.setCustomValidity(contact.value && !contact.value.trim() ? '请填写联系方式' : '');
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const lines = [...new FormData(form)].map(([name, value]) => name + '：' + value.trim());
    const body = encodeURIComponent(lines.join('\r\n'));
    status.textContent = '请在邮件应用中发送。若未弹出，请先设置默认邮件应用，再重新提交。';
    window.location.href = form.action + '?subject=' + encodeURIComponent('获取 AI 算力降本方案') + '&body=' + body;
  });
}

window.initBoltiger = (root) => {
  initMotion(root);
  initHeader(root);
  initFlow(root.querySelector('#solution'));
  initForm(root.querySelector('form'));
  window.BoltigerHero(root.querySelector('.hero'));
};
})();

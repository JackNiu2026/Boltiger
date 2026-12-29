// Hero: light travelling between the city lights in the picture, a slow glow at the sunrise and the
// night sky above it. Decorative. It pauses off screen and holds one frame with reduced motion.
(() => {
const paused = () => document.documentElement.classList.contains('paused');

/* Points are pixels in hero.webp (1983 x 793). peak is the height of the arc's top. */
const PICTURE = 1983;
const SUN = [1352, 376];
const ROUTES = [
  { from: [352, 545], to: [1712, 512], peak: 328, at: 1.2, travel: 3.6 },
  { from: [96, 622], to: [352, 545], peak: 520, at: 0.4, travel: 1.7 },
  { from: [1712, 512], to: [1812, 576], peak: 484, at: 4.7, travel: 1.2 },
  { from: [1812, 576], to: [1928, 716], peak: 552, at: 5.7, travel: 1.5 },
  { from: [30, 742], to: [96, 622], peak: 616, at: 6.6, travel: 1.3 },
];
const LOOP = 9;
const TAIL = 48;

const horizon = (x) => 359 + (x - 950) ** 2 * 1.6e-4;

// Cache the dust and most distant stars. Closer stars vary independently in brightness.
const STAR_COLOURS = ['176, 200, 255', '205, 220, 255', '244, 246, 255', '244, 246, 255', '255, 240, 218', '255, 214, 176'];
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y), u = smooth(x - ix), v = smooth(y - iy);
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), u), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
};
const cloud = (x, y) => noise(x, y) * .5 + noise(x * 2.1, y * 2.1) * .28 + noise(x * 4.3, y * 4.3) * .14 + noise(x * 8.9, y * 8.9) * .08;

function makeSky(width, height, dpr, { left, top, scale, calm }) {
  let seed = 20260;
  const random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const depth = Math.min(height, top + horizon(0) * scale);
  const clear = (x, y) => {
    const px = (x - left) / scale, py = (y - top) / scale;
    return smooth((horizon(px) - py - 40) / 260) * smooth((Math.hypot(px - SUN[0], py - SUN[1]) - 120) / 460);
  };
  // the Milky Way climbs from the lower left to the upper right, split by darker dust
  const across = (x, y) => (y - depth * (.74 - .8 * x / width)) / Math.max(depth * .3, 120);
  const milky = (x, y) => {
    const d = across(x, y) + (cloud(x / 260, y / 260) - .5) * .7;
    const dust = smooth((cloud(x / 130 + 40, y / 130) - .25) / .5);
    return Math.exp(-d * d * 1.7) * mix(.45, 1, dust);
  };

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(depth * dpr);
  const ctx = canvas.getContext('2d');

  const step = 4, haze = document.createElement('canvas');
  haze.width = Math.ceil(width / step);
  haze.height = Math.ceil(depth / step);
  const hazeCtx = haze.getContext('2d'), pixels = hazeCtx.createImageData(haze.width, haze.height);
  for (let y = 0, i = 0; y < haze.height; y++) {
    for (let x = 0; x < haze.width; x++, i += 4) {
      const light = milky(x * step, y * step);
      const grain = cloud(x * .061 + 17, y * .061);
      const density = light * clear(x * step, y * step) * (9 + 33 * grain ** 1.6);
      pixels.data.set([105 + 48 * grain, 124 + 23 * grain, 212, density + random()], i);
    }
  }
  hazeCtx.putImageData(pixels, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(haze, 0, 0, canvas.width, canvas.height);
  ctx.scale(dpr, dpr);

  const bright = [];
  for (let n = Math.round(width * depth / 93); n > 0; n--) {
    const x = random() * width, y = random() * depth;
    const pick = random(), power = Math.min(1, (.045 * (random() + .0001) ** -.56));
    if (pick > .22 + .78 * milky(x, y) ** 1.65) continue;
    let alpha = clear(x, y) * Math.min(1, .18 + power * 1.65);
    // Fade the star field gradually underneath the type, including on narrow screens.
    const edge = Math.max(calm.left - x, x - calm.right, calm.top - y, y - calm.bottom);
    const quiet = smooth((edge + 24) / 88);
    alpha *= (.38 + quiet * .62) * (y < 64 ? .52 : 1);
    if (power > .24 && (quiet < .5 || y < 64)) continue;
    if (alpha < .03) continue;
    const star = { x, y, alpha, size: .43 + power * .8, colour: STAR_COLOURS[Math.floor(random() * STAR_COLOURS.length)], pace: .5 + random() * 1.1, phase: random() * 7 };
    if (power > .19 && alpha > .21) bright.push(star);
    else paintStar(ctx, star, alpha);
  }
  return { canvas, depth, bright, calm };
}

function paintStar(ctx, { x, y, size, colour }, alpha) {
  if (size > .85) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, size * 4.5);
    halo.addColorStop(0, `rgba(${colour}, ${alpha * .34})`);
    halo.addColorStop(.4, `rgba(${colour}, ${alpha * .07})`);
    halo.addColorStop(1, `rgba(${colour}, 0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(x - size * 4.5, y - size * 4.5, size * 9, size * 9);
  }
  ctx.fillStyle = `rgba(${colour}, ${alpha})`;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, 7);
  ctx.fill();
}

// Draw a single short-lived trail away from the text. Its tail tapers as the head burns out.
function meteorPath(width, calm, time) {
  const side = Math.random() < .5 ? -1 : 1;
  const gap = Math.max(0, calm.left - 24);
  const above = gap < 175;
  const dx = Math.min(310, (above ? width : gap) * (.52 + Math.random() * .35));
  const dy = above ? Math.min(47, dx * .24) : dx * (.35 + Math.random() * .38);
  const x = above ? width * .5 + side * dx * .46 : width * .5 + side * (width * .5 - gap + dx);
  const y = above ? calm.top - dy - 14 : 78 + Math.random() * Math.max(0, calm.bottom - dy - 110);
  return { time, x, y, dx: -side * dx, dy, duration: .78 + Math.random() * .48 };
}

function drawMeteor(ctx, path, progress) {
  const { x, y, dx, dy } = path;
  const distance = Math.hypot(dx, dy);
  const length = distance * Math.min(progress, .47);
  if (length < 1) return;
  ctx.save();
  ctx.translate(x + dx * progress, y + dy * progress);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalAlpha = smooth(progress / .28) * smooth((1 - progress) / .45);
  const streak = ctx.createLinearGradient(-length, 0, 0, 0);
  streak.addColorStop(0, 'rgba(118,152,255,0)');
  streak.addColorStop(.65, 'rgba(163,199,255,.48)');
  streak.addColorStop(1, 'rgba(242,249,255,.98)');
  ctx.fillStyle = streak;
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(0, -.86);
  ctx.lineTo(0, .86);
  ctx.fill();
  paintStar(ctx, { x: 0, y: 0, size: 1.32, colour: '207, 229, 255' }, .94);
  ctx.restore();
}

window.BoltigerHero = (hero) => {
  const canvas = hero.querySelector('.hero-lights');
  const picture = hero.querySelector('.hero-earth');
  const ctx = canvas.getContext('2d');
  const frameBox = hero.querySelector('.earth-frame');
  if (!ctx) return;
  let raf = 0, last = 0, visible = false, sky, skyKey;
  let time = 0, nextMeteor = 3 + Math.random() * 2, meteor;
  let rotation = 0, target = 0;
  const reset = () => { target = 0; };
  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || paused()) return;
    const box = hero.getBoundingClientRect();
    const offset = (event.clientX - box.left) / box.width * 2 - 1;
    target = Math.max(-1, Math.min(1, offset)) * .0034;
  }, { passive: true });
  hero.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);

  function draw(delta = 0) {
    const show = .78 + .22 * smooth(time / 1.2);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    if (!width || !height) return;
    const box = canvas.getBoundingClientRect(), earth = frameBox.getBoundingClientRect();
    const zoom = box.width / width || 1;
    const left = (earth.left - box.left) / zoom, top = (earth.top - box.top) / zoom;
    const scale = earth.width / zoom / PICTURE;
    const place = ([x, y]) => [left + x * scale, top + y * scale];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    const key = [width, height, dpr, Math.round(left), Math.round(top), Math.round(earth.width / zoom)].join();
    if (key !== skyKey) {
      skyKey = key;
      const words = [...hero.querySelectorAll('h1, .hero-copy')].map((el) => el.getBoundingClientRect());
      const calm = {
        left: (words[0].left - box.left) / zoom, right: (words[0].right - box.left) / zoom,
        top: (words[0].top - box.top) / zoom, bottom: (words[1].bottom - box.top) / zoom,
      };
      sky = makeSky(width, height, dpr, { left, top, scale, calm });
      meteor = null;
    }
    ctx.globalAlpha = show;
    const drift = 8 * Math.sin(time * .024);
    ctx.drawImage(sky.canvas, drift - 9, 0, width + 18, sky.depth);
    ctx.save();
    ctx.translate(drift * 1.4, 0);
    for (const star of sky.bright) {
      const phase = time * star.pace + star.phase;
      const pulse = .63 * Math.sin(phase) + .37 * Math.sin(phase * 2.67 + star.phase);
      paintStar(ctx, star, star.alpha * (.8 + .36 * pulse));
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (!paused() && time >= nextMeteor) {
      meteor = meteorPath(width, sky.calm, time);
      nextMeteor = time + 11 + Math.random() * 13;
    }
    if (meteor) {
      const p = (time - meteor.time) / meteor.duration;
      if (p < 1) drawMeteor(ctx, meteor, p);
      else meteor = null;
    }

    // The visible limb has a radius of about 3125 source pixels. Keep the image and
    // all geographic overlays centred on that same off-screen pivot (50%, 439%).
    if (rotation !== target) {
      rotation = mix(rotation, target, 1 - Math.exp(-delta * 4.5));
      if (Math.abs(target - rotation) < .000002) rotation = target;
      picture.style.transform = rotation ? 'rotate(' + rotation + 'rad)' : '';
    }
    const [cx, cy] = place([PICTURE / 2, 793 * 4.39]);
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.translate(-cx, -cy);
    const [sx, sy] = place(SUN), reach = 330 * scale;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, reach);
    glow.addColorStop(0, `rgba(255, 205, 225, ${.17 + .11 * Math.sin(time * .8)})`);
    glow.addColorStop(.35, `rgba(190, 120, 255, ${.06 + .04 * Math.sin(time * .8)})`);
    glow.addColorStop(1, 'rgba(120, 60, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - reach, sy - reach, reach * 2, reach * 2);

    for (const route of ROUTES) {
      const a = place(route.from), b = place(route.to);
      const c = place([(route.from[0] + route.to[0]) / 2, 2 * route.peak - (route.from[1] + route.to[1]) / 2]);
      const at = (t) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(165, 190, 255, ${.2 * show})`;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.quadraticCurveTo(...c, ...b);
      ctx.stroke();

      const started = time > route.at;
      const p = started ? ((time - route.at) % LOOP) / route.travel : -1;
      if (p >= 0 && p < 1.25) {
        const eased = Math.min(p, 1);
        const head = eased * eased * (3 - 2 * eased);
        const length = .22;
        const fade = show * Math.min(1, (1.25 - p) * 4);
        ctx.lineWidth = 2;
        for (let i = 0; i < TAIL; i++) {
          const near = head - i / TAIL * length;
          if (near <= 0) break;
          ctx.strokeStyle = `rgba(215, 228, 255, ${(1 - i / TAIL) ** 2 * .9 * fade})`;
          ctx.beginPath();
          ctx.moveTo(...at(near));
          ctx.lineTo(...at(Math.max(0, near - length / TAIL)));
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(235, 241, 255, ${fade})`;
        ctx.beginPath();
        ctx.arc(...at(head), 2, 0, 7);
        ctx.fill();
        ctx.lineWidth = 1;
      }
      for (const point of [a, b]) {
        ctx.fillStyle = `rgba(255, 226, 190, ${.85 * show})`;
        ctx.beginPath();
        ctx.arc(...point, 1.8, 0, 7);
        ctx.fill();
      }
      const landed = (p - 1) * route.travel;
      if (landed > 0 && landed < 1.4) {
        ctx.strokeStyle = `rgba(200, 212, 255, ${(1 - landed / 1.4) * .6 * show})`;
        ctx.beginPath();
        ctx.ellipse(...b, 4 + landed * 18, (4 + landed * 18) * .45, 0, 0, 7);
        ctx.stroke();
      }
    }
  }

  // slow motion: 30 frames a second look the same and halve the work
  function frame(now) {
    raf = 0;
    if (now - last >= 30) {
      const delta = last ? Math.min((now - last) / 1000, .1) : 0;
      last = now;
      time += delta;
      draw(delta);
    }
    play();
  }
  function play() {
    if (!visible || document.hidden || paused()) {
      if (raf) cancelAnimationFrame(raf);
      raf = last = 0;
    } else if (!raf) raf = requestAnimationFrame(frame);
  }
  const redraw = () => draw();
  new ResizeObserver(redraw).observe(hero);
  if (!picture.complete) picture.addEventListener('load', redraw, { once: true });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); }).observe(hero);
  document.addEventListener('visibilitychange', play);
  document.addEventListener('motionchange', () => {
    if (paused()) {
      reset();
      meteor = null;
      rotation = 0;
      picture.style.transform = '';
      draw();
    }
    play();
  });
};
})();

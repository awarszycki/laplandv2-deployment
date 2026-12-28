// Wariant A, „plakat”: Canvas 2D, ostre sylwetki w kilku warstwach i szerokie wstęgi zorzy.
import { clamp01, lerp, makeRandom, smooth, timeline } from "./ridge";
import { rgba } from "./themes";

const TAU = Math.PI * 2;
const RIDGE_POINTS = 900;

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Łamana o okresie 1: proste stoki i ostre szczyty, bez szwu na łączeniu kafli
function jagged(random, cells) {
  const v = Array.from({ length: cells }, (_, i) => (i % 2 ? 0.55 + random() * 0.45 : random() * 0.5));
  return x => {
    const f = (x - Math.floor(x)) * cells, i = Math.floor(f);
    return lerp(v[i % cells], v[(i + 1) % cells], f - i);
  };
}

function glowSprite(size, stops) {
  const c = makeCanvas(size, size), g = c.getContext("2d");
  const r = size / 2, grad = g.createRadialGradient(r, r, 0, r, r, r);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function createCanvasScene(canvas, { ridge, theme, quality, width, height }) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Brak Canvas 2D");
  let w = width, h = height, q = quality, dpr = 1;
  let sky, layers = [], trees, aurora, auroraCtx, strips = [], flakes = [], twinkles = [];

  // ── Grań: prawdziwy profil z drobnym postrzępieniem ──
  const random = makeRandom(7);
  const rough = jagged(random, 150), rough2 = jagged(random, 420);
  const ys = new Float32Array(RIDGE_POINTS);
  for (let i = 0; i < RIDGE_POINTS; i++) {
    const x = i / (RIDGE_POINTS - 1), y = ridge.heightAt(x);
    ys[i] = y + (rough(x) - 0.5) * 0.011 * (0.4 + y) + (rough2(x) - 0.5) * 0.003;
  }
  const ridgeY = x => {
    const f = clamp01(x) * (RIDGE_POINTS - 1), i = Math.min(RIDGE_POINTS - 2, Math.floor(f));
    return lerp(ys[i], ys[i + 1], f - i);
  };
  // Ściany góry: od grani schodzą łamane żebra, lewa strona każdego oświetlona, prawa w cieniu
  function faces(count, depth, jitter) {
    const xs = Array.from({ length: count + 1 }, (_, i) => (i + (i % count ? (random() - 0.5) * jitter : 0)) / count);
    return xs.slice(0, -1).map((x0, i) => {
      const x1 = xs[i + 1], peak = lerp(x0, x1, 0.45 + random() * 0.25), reach = depth * (0.55 + random() * 0.6);
      const spread = (peak - 0.5) * 0.3 * depth, zig = (x1 - x0) * 0.2;
      const spine = Array.from({ length: 5 }, (_, k) => {
        const f = (k + 1) / 5;
        return [peak + spread * f + (k % 2 ? zig : -zig) * (0.6 + random() * 0.8), reach * f];
      });
      return { x0, x1, peak, spine, low0: [x0 + spread * 0.7, reach * (0.35 + random() * 0.3)], low1: [x1 + spread * 0.7, reach * (0.35 + random() * 0.3)], power: 0.65 + random() * 0.35 };
    });
  }
  const walls = [[faces(11, 0.95, 0.5), 1], [faces(38, 0.3, 0.8), 0.62]];
  const sparks = Array.from({ length: 150 }, () => ({ a: random() * TAU, v: 0.25 + random() * 0.95, s: 0.6 + random() * 1.9, hot: random() > 0.5 }));

  const glow = glowSprite(256, [[0, theme.accentHot], [0.08, rgba(theme.accent, 0.95)], [0.25, rgba(theme.accent, 0.38)], [0.55, rgba(theme.accent, 0.1)], [1, rgba(theme.accent, 0)]]);
  const rays = makeCanvas(1024, 1024);
  {
    const g = rays.getContext("2d"), beam = g.createRadialGradient(512, 512, 0, 512, 512, 512);
    beam.addColorStop(0, rgba(theme.accentHot, 0.8)); beam.addColorStop(0.3, rgba(theme.accent, 0.28)); beam.addColorStop(1, rgba(theme.accent, 0));
    g.fillStyle = beam;
    for (let i = 0; i < 18; i++) {
      const an = (i / 18) * TAU + (i % 3) * 0.06, half = 0.02 + (i % 4) * 0.013;
      g.beginPath(); g.moveTo(512, 512);
      g.lineTo(512 + Math.cos(an - half) * 520, 512 + Math.sin(an - half) * 520);
      g.lineTo(512 + Math.cos(an + half) * 520, 512 + Math.sin(an + half) * 520);
      g.fill();
    }
  }
  const flakeSharp = theme.particles && glowSprite(32, [[0, rgba(theme.particles.color, 1)], [0.45, rgba(theme.particles.color, 0.85)], [1, rgba(theme.particles.color, 0)]]);
  const flakeSoft  = theme.particles && glowSprite(64, [[0, rgba(theme.particles.color, 0.5)], [0.6, rgba(theme.particles.color, 0.25)], [1, rgba(theme.particles.color, 0)]]);

  function buildSky() {
    sky = makeCanvas(w * dpr, h * dpr);
    const g = sky.getContext("2d");
    g.scale(dpr, dpr);
    const grad = g.createLinearGradient(0, 0, 0, h);
    [0, 0.34, 0.68, 0.92].forEach((stop, i) => grad.addColorStop(stop, theme.sky[i]));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const r = makeRandom(21);
    const count = Math.round((w * h) / 1500 * theme.stars.density);
    for (let i = 0; i < count; i++) {
      const y = r() ** 1.5 * h * 0.8, size = 0.35 + r() ** 5 * 1.7;
      g.globalAlpha = (0.25 + r() * 0.75) * (1 - (y / h) * 0.9);
      g.fillStyle = theme.stars.color;
      g.beginPath(); g.arc(r() * w, y, size, 0, TAU); g.fill();
    }
    twinkles = Array.from({ length: 46 }, () => ({ x: r(), y: r() ** 1.4 * 0.55, s: 1 + r() * 1.5, f: 0.8 + r() * 2.4, o: r() * TAU }));
  }

  function buildLayers() {
    layers = theme.layers.map((color, i) => {
      const r = makeRandom(100 + i * 17);
      const near = i / (theme.layers.length - 1);
      const tw = Math.max(w, h) * 1.5, th = h * (0.42 + near * 0.06);
      const c = makeCanvas(tw * dpr, th * dpr), g = c.getContext("2d");
      g.scale(dpr, dpr);
      const cells = 10 + i * 2;
      const big = jagged(r, cells), mid = jagged(r, cells * 4), small = jagged(r, cells * 14);
      const top = x => th * (1 - (0.25 + big(x) * 0.52 + mid(x) * 0.1 + small(x) * 0.025));
      const steps = 420;
      g.beginPath(); g.moveTo(0, th);
      for (let s = 0; s <= steps; s++) g.lineTo((s / steps) * tw, top(s / steps));
      g.lineTo(tw, th); g.closePath();
      g.fillStyle = color; g.fill();
      // Oświetlona lewa strona każdego szczytu, odcięta łamanym żebrem
      g.save(); g.clip();
      for (let k = 1; k < cells + 1; k += 2) {
        const x0 = k / cells, y0 = top(x0), drop = th * (0.42 + r() * 0.2), from = (k - 1) / cells;
        g.beginPath(); g.moveTo(from * tw, y0 + drop);
        for (let z = 0; z <= 40; z++) { const x = lerp(from, x0, z / 40); g.lineTo(x * tw, top(x) - 1); }
        for (let z = 1; z <= 6; z++) g.lineTo((x0 + (z % 2 ? 0.16 : -0.1) * (0.4 + r() * 0.6) / cells) * tw, y0 + (drop * z) / 6);
        g.closePath();
        const lit = g.createLinearGradient(0, y0, 0, y0 + drop);
        lit.addColorStop(0, rgba(theme.ridge.snow, 0.42 - near * 0.1)); lit.addColorStop(1, rgba(theme.ridge.snow, 0));
        g.fillStyle = lit; g.fill();
      }
      // Mgła w dolinie
      const haze = g.createLinearGradient(0, th * 0.4, 0, th);
      haze.addColorStop(0, rgba(theme.haze, 0)); haze.addColorStop(1, rgba(theme.haze, 0.4 - near * 0.2));
      g.fillStyle = haze; g.fillRect(0, 0, tw, th);
      g.restore();
      return { c, tw, th, depth: 0.05 + near * near * 0.22 + i * 0.03, y: h * (0.34 + near * 0.2) };
    });
  }

  function buildTrees() {
    const r = makeRandom(55), tw = Math.max(w, 900) * 1.4, th = Math.min(h * 0.25, 230);
    const c = makeCanvas(tw * dpr, th * dpr), g = c.getContext("2d");
    g.scale(dpr, dpr);
    g.fillStyle = theme.foreground;
    const count = Math.round(tw / 21);
    for (let i = 0; i < count; i++) {
      const x = ((i + r()) / count) * tw, group = 0.5 + 0.5 * Math.sin((x / tw) * TAU * 3);
      const size = th * (0.22 + group * 0.38 + r() * 0.36), half = size * 0.17;
      for (const ox of [x - tw, x, x + tw]) {
        g.beginPath(); g.moveTo(ox, th - size);
        for (let b = 1; b <= 7; b++) {
          const f = b / 7;
          g.lineTo(ox + half * f, th - size * (1 - f)); g.lineTo(ox + half * f * 0.52, th - size * (1 - f) - 1);
        }
        for (let b = 7; b >= 1; b--) {
          const f = b / 7;
          g.lineTo(ox - half * f * 0.52, th - size * (1 - f) - 1); g.lineTo(ox - half * f, th - size * (1 - f));
        }
        g.closePath(); g.fill();
      }
    }
    trees = { c, tw, th };
  }

  function buildAurora() {
    if (!theme.aurora) return;
    // Niska rozdzielczość: rozmycie przy powiększaniu daje miękkie światło za darmo
    aurora = makeCanvas(w > h ? 360 : 200, w > h ? 200 : 300);
    auroraCtx = aurora.getContext("2d");
    const { low, mid, high } = theme.aurora;
    strips = [[low, mid, high], [mid, "#12a8d8", high], [low, mid, "#ff5fa8"]].map(([a, b, c]) => {
      const s = makeCanvas(1, 128), g = s.getContext("2d"), grad = g.createLinearGradient(0, 128, 0, 0);
      grad.addColorStop(0, rgba(a, 0)); grad.addColorStop(0.05, rgba(a, 0.95)); grad.addColorStop(0.2, rgba(b, 0.75));
      grad.addColorStop(0.55, rgba(c, 0.32)); grad.addColorStop(1, rgba(c, 0));
      g.fillStyle = grad; g.fillRect(0, 0, 1, 128);
      return s;
    });
  }

  function buildFlakes() {
    const r = makeRandom(9);
    const count = theme.particles ? Math.round(420 * q.density * theme.particles.count) : 0;
    flakes = Array.from({ length: count }, () => {
      const z = r() ** 2.2;
      return { x: r(), y: r(), z, s: 1.1 + z * 3.4 + (z > 0.86 ? 9 : 0), v: 0.03 + z * 0.13, o: r() * TAU, soft: z > 0.86 };
    });
  }

  function build() {
    dpr = q.dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    buildSky(); buildLayers(); buildTrees(); buildAurora(); buildFlakes();
  }
  build();

  function drawAurora(t, boost, travel) {
    if (!theme.aurora) return;
    const aw = aurora.width, ah = aurora.height, g = auroraCtx;
    g.clearRect(0, 0, aw, ah);
    g.globalCompositeOperation = "lighter";
    const bands = [[0.46, 0.52, 0.1, 0, 1], [0.62, 0.42, 0.13, 1, 0.75], [0.3, 0.34, 0.08, 2, 0.6]];
    bands.forEach(([base, tall, wave, strip, power], b) => {
      const n = aw;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * 7 + b * 2.1 + travel * 0.7, tt = t * (0.16 + b * 0.04);
        // Fałdy: wstęga zawraca, więc jej krawędzie same się rozjaśniają
        const x = (u * 1.3 - 0.15 + 0.036 * Math.sin(a * 2.3 + tt * 2) + 0.011 * Math.sin(a * 6.1 - tt * 3.1)) * aw;
        const y = (base + wave * Math.sin(a * 0.75 + tt) + 0.045 * Math.sin(a * 2.9 - tt * 1.7) - u * 0.12) * ah;
        const rays = 0.55 + 0.45 * Math.sin(a * 11 + Math.sin(a * 4 + tt * 2) * 3 + tt * 5);
        const slow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(a * 0.9 - tt * 1.6 + b));
        const len = tall * ah * (0.5 + 0.35 * rays + 0.25 * slow);
        g.globalAlpha = clamp01((0.1 + 0.36 * rays) * slow * power * theme.aurora.strength * boost);
        g.drawImage(strips[strip], x, y - len, 2.2, len);
      }
    });
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(aurora, 0, -h * 0.03, w, h * 0.8);
    ctx.globalCompositeOperation = "source-over";
  }

  // Trzy ujęcia: cała góra na start, zbliżenie na kropkę, cała trasa na koniec
  function view(tl, t, pointer) {
    const s = ridge.burstX, wide = w > h, pad = wide ? 0.13 : 0.12;
    const intro = { zx: (w * (wide ? 0.55 : 0.62)) / s, zy: h * (wide ? 0.44 : 0.32), tx: w * pad, ty: h * (wide ? 0.77 : 0.72) };
    const czx = Math.max(w, h * 0.8) * 2.7, czy = h * 1.05;
    const close = { zx: czx, zy: czy, tx: w * (wide ? 0.4 : 0.42) - tl.x * czx, ty: h * (0.58 + 0.06 * tl.burst) + ridgeY(tl.x) * czy };
    const all = { zx: w * 0.86, zy: h * (wide ? 0.29 : 0.26), tx: w * 0.07, ty: h * (wide ? 0.81 : 0.76) };
    const v = {};
    for (const k of ["zx", "zy", "tx", "ty"]) v[k] = lerp(lerp(intro[k], close[k], tl.zoomIn), all[k], tl.pull);
    v.tx -= pointer.x * w * 0.018 + Math.sin(t * 0.23) * w * 0.004;
    v.ty -= pointer.y * h * 0.012;
    return v;
  }

  function drawRidge(v, tl, dot) {
    const X = x => v.tx + x * v.zx, Y = y => v.ty - y * v.zy;
    // Poza trasą grań opada łagodnie, żeby nie urywała się na krawędzi ekranu
    const path = () => {
      ctx.beginPath(); ctx.moveTo(Math.min(-10, X(-0.4)), h + 10); ctx.lineTo(Math.min(-10, X(-0.4)), Y(ys[0] - 0.1));
      ctx.lineTo(X(-0.12), Y(ys[0] - 0.05)); ctx.lineTo(X(-0.05), Y(ys[0] + 0.015));
      const step = v.zx < w * 1.5 ? 2 : 1;
      for (let i = 0; i < RIDGE_POINTS; i += step) {
        const x = X(i / (RIDGE_POINTS - 1));
        if (x < -40 || x > w + 40) continue;
        ctx.lineTo(x, Y(ys[i]));
      }
      const end = ys[RIDGE_POINTS - 1];
      ctx.lineTo(X(1), Y(end)); ctx.lineTo(X(1.06), Y(end + 0.02)); ctx.lineTo(X(1.15), Y(end - 0.05));
      ctx.lineTo(Math.max(w + 10, X(1.5)), Y(end - 0.12)); ctx.lineTo(Math.max(w + 10, X(1.5)), h + 10); ctx.closePath();
    };
    const topY = Y(1);
    const fill = ctx.createLinearGradient(0, Math.max(-h, topY), 0, Math.min(h * 1.6, v.ty + h * 0.1));
    fill.addColorStop(0, theme.ridge.top); fill.addColorStop(1, theme.ridge.bottom);
    path(); ctx.fillStyle = fill; ctx.fill();

    ctx.save(); ctx.clip();
    const snow = ctx.createLinearGradient(0, topY, 0, v.ty + v.zy * 0.15);
    snow.addColorStop(0, rgba(theme.ridge.snow, 0.95)); snow.addColorStop(0.4, rgba(theme.ridge.snow, 0.5)); snow.addColorStop(1, rgba(theme.ridge.snow, 0.05));
    const shade = ctx.createLinearGradient(0, topY, 0, v.ty + v.zy * 0.3);
    shade.addColorStop(0, rgba(theme.ridge.rock, 0.85)); shade.addColorStop(1, rgba(theme.ridge.rock, 0));
    const face = (f, from, to, low, style, alpha) => {
      const base = ridgeY(f.peak);
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) { const x = lerp(from, to, k / 6); ctx.lineTo(X(x), Y(ridgeY(x)) - 3); }
      if (from === f.peak) ctx.lineTo(X(low[0]), Y(ridgeY(f.x1) - low[1]));
      const line = from === f.peak ? [...f.spine].reverse() : f.spine;
      for (const [x, d] of line) ctx.lineTo(X(x), Y(base - d));
      if (from !== f.peak) ctx.lineTo(X(low[0]), Y(ridgeY(f.x0) - low[1]));
      ctx.closePath();
      ctx.globalAlpha = alpha; ctx.fillStyle = style; ctx.fill();
    };
    for (const [set, power] of walls) for (const f of set) {
      if (X(f.x1) < -w * 0.4 || X(f.x0) > w * 1.4) continue;
      face(f, f.x0, f.peak, f.low0, snow, f.power * power * 0.85);
      face(f, f.peak, f.x1, f.low1, shade, 0.8 * power);
    }
    ctx.globalAlpha = 1;
    // Pomarańczowe światło kropki na zboczu
    const r = Math.max(w, h) * (0.26 + tl.flash * 0.35);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55 + tl.flash * 0.45;
    ctx.drawImage(glow, dot.x - r, dot.y - r, r * 2, r * 2);
    ctx.restore();

    // Zimna krawędź światła zorzy na grani
    path(); ctx.strokeStyle = rgba(theme.ridge.snow, 0.7); ctx.lineWidth = 1.4; ctx.stroke();
  }

  function drawTrail(v, tl, t, dot) {
    const X = x => v.tx + x * v.zx, Y = y => v.ty - y * v.zy;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = ctx.lineCap = "round";
    const last = Math.floor(tl.x * (RIDGE_POINTS - 1));
    if (last > 0) {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(ys[0]));
      for (let i = 1; i <= last; i++) ctx.lineTo(X(i / (RIDGE_POINTS - 1)), Y(ys[i]));
      ctx.lineTo(dot.x, dot.y);
      const fade = ctx.createLinearGradient(dot.x - w * 0.55, 0, dot.x, 0);
      const tail = lerp(0.3, 0.85, tl.pull);
      fade.addColorStop(0, rgba(theme.accent, tail)); fade.addColorStop(1, rgba(theme.accent, 1));
      ctx.strokeStyle = fade;
      ctx.globalAlpha = 0.13; ctx.lineWidth = 34; ctx.stroke();
      ctx.globalAlpha = 0.28; ctx.lineWidth = 14; ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = theme.accentHot; ctx.globalAlpha = 0.8; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // Kropka: poświata, tętniące pierścienie, rdzeń
    const size = 120 + 14 * Math.sin(t * 3) + tl.flash * w * 0.16;
    ctx.globalAlpha = 1;
    ctx.drawImage(glow, dot.x - size, dot.y - size, size * 2, size * 2);
    for (let k = 0; k < 2; k++) {
      const f = (t * 0.55 + k * 0.5) % 1;
      ctx.globalAlpha = (1 - f) ** 2 * 0.9;
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(dot.x, dot.y, 8 + f * 46, 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(dot.x, dot.y, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(dot.x, dot.y, 3.6, 0, TAU); ctx.fill();
  }

  function drawBurst(v, tl, t) {
    if (tl.burst <= 0) return;
    const x = v.tx + ridge.burstX * v.zx, y = v.ty - ridgeY(ridge.burstX) * v.zy;
    const reach = Math.hypot(w, h), b = tl.burst, live = 1 - smooth(0.35, 0.95, b);
    ctx.globalCompositeOperation = "lighter";
    // Promienie: gotowy obrazek, tylko obracany i skalowany (gradient co klatkę był za wolny w Firefoksie)
    const len = reach * smooth(0, 0.18, b);
    ctx.globalAlpha = 0.14 * (1 - smooth(0.8, 1, b)) + live * 0.65;
    if (ctx.globalAlpha > 0.004 && len > 1) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(t * 0.05);
      ctx.drawImage(rays, -len, -len, len * 2, len * 2);
      ctx.restore();
    }
    // Fale uderzeniowe
    for (let k = 0; k < 3; k++) {
      const f = clamp01(b * 2.1 - k * 0.14);
      if (f <= 0 || f >= 1) continue;
      ctx.globalAlpha = (1 - f) ** 1.5;
      ctx.strokeStyle = k ? theme.accent : theme.accentHot;
      ctx.lineWidth = 3 + 26 * (1 - f);
      ctx.beginPath(); ctx.arc(x, y, reach * 0.75 * f, 0, TAU); ctx.stroke();
    }
    // Iskry
    if (live > 0) {
      const go = 1 - (1 - clamp01(b * 1.7)) ** 3;
      for (const s of sparks) {
        const d = go * s.v * Math.min(w, h) * 0.85;
        const sx = x + Math.cos(s.a) * d, sy = y + Math.sin(s.a) * d + go * go * h * 0.12;
        ctx.globalAlpha = live * (0.6 + 0.4 * Math.sin(t * 9 + s.a * 20));
        const r = s.s * 7;
        ctx.drawImage(glow, sx - r, sy - r, r * 2, r * 2);
      }
    }
    if (tl.flash > 0) {
      ctx.globalAlpha = tl.flash * 0.5;
      const r = reach * 0.62;
      ctx.drawImage(glow, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  function drawFlakes(t, tl, travel) {
    if (!theme.particles) return;
    const wrap = v => v - Math.floor(v);
    for (const f of flakes) {
      const x = wrap(f.x + Math.sin(t * 0.5 + f.o) * 0.012 - t * 0.012 * (0.3 + f.z) - travel * (0.1 + f.z * 0.55)) * (w + 40) - 20;
      const y = wrap(f.y + t * f.v + tl.x * f.z * 0.3) * (h + 40) - 20;
      ctx.globalAlpha = f.soft ? 0.5 : 0.35 + f.z * 0.6;
      ctx.drawImage(f.soft ? flakeSoft : flakeSharp, x - f.s, y - f.s, f.s * 2, f.s * 2);
    }
    ctx.globalAlpha = 1;
  }

  return {
    resize(nw, nh) { w = nw; h = nh; build(); },
    setQuality(next) { q = next; build(); },
    frame({ t, p, pointer }) {
      const tl = timeline(p, ridge);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(sky, 0, 0, w, h);
      ctx.fillStyle = theme.stars.color;
      for (const s of twinkles) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * s.f + s.o);
        ctx.fillRect(s.x * w - pointer.x * 4, s.y * h - pointer.y * 3, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      const travel = tl.x * 2.4 * tl.zoomIn * (1 - tl.pull * 0.5);
      drawAurora(t, 1 + tl.flash * 0.9 + tl.burst * 0.25, travel);

      const lift = ridgeY(tl.x) * tl.zoomIn * (1 - tl.pull);
      for (const l of layers) {
        const off = (((travel * w * l.depth + pointer.x * w * 0.09 * l.depth) % l.tw) + l.tw) % l.tw;
        const y = l.y + lift * h * l.depth * 0.9 - pointer.y * h * 0.05 * l.depth;
        for (let x = -off; x < w; x += l.tw) ctx.drawImage(l.c, x, y, l.tw + 0.5, l.th);
      }

      const v = view(tl, t, pointer);
      const dot = { x: v.tx + tl.x * v.zx, y: v.ty - ridgeY(tl.x) * v.zy };
      drawRidge(v, tl, dot);
      drawTrail(v, tl, t, dot);
      drawBurst(v, tl, t);

      // Świerki na pierwszym planie: najmocniejsza paralaksa
      const ty = h - trees.th * 0.82 + lift * h * 1.3 + tl.zoomIn * (1 - tl.pull) * h * 0.12 - pointer.y * h * 0.03;
      if (ty < h) {
        const off = (((travel * w * 1.25 + pointer.x * w * 0.05) % trees.tw) + trees.tw) % trees.tw;
        for (let x = -off; x < w; x += trees.tw) ctx.drawImage(trees.c, x, ty, trees.tw + 0.5, trees.th);
        ctx.fillStyle = theme.foreground; ctx.fillRect(0, ty + trees.th - 1, w, h);
      }
      drawFlakes(t, tl, travel);
    },
    dispose() { layers = []; sky = trees = aurora = null; },
  };
}

// Wariant B, „lot”: three.js, teren 3D z granią z profilu trasy. Ładowany leniwie (import()).
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, ColorManagement, LinearFilter, Mesh, NormalBlending, OrthographicCamera,
  PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer,
} from "three";
import { clamp01, lerp, makeRandom, smooth, timeline } from "./ridge";
import { unit } from "./themes";

ColorManagement.enabled = false;   // kolory z motywu trafiają na ekran bez przeliczania

const LENGTH = 130;   // długość trasy w jednostkach sceny
const RELIEF = 34;    // wysokość szczytu nad startem

// ── Szum i ukształtowanie terenu ──
function makeNoise(seed) {
  const r = makeRandom(seed), size = 256, v = Float32Array.from({ length: size * size }, r);
  const get = (x, y) => v[(y & 255) * size + (x & 255)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    return lerp(lerp(get(xi, yi), get(xi + 1, yi), u), lerp(get(xi, yi + 1), get(xi + 1, yi + 1), u), w);
  };
}

function makeTerrain(ridge) {
  const noise = makeNoise(3);
  const ridged = (x, y) => {
    let sum = 0, amp = 0.5, f = 1, prev = 1;
    for (let o = 0; o < 5; o++) {
      const n = 1 - Math.abs(noise(x * f + o * 19, y * f + o * 7) * 2 - 1);
      sum += n * n * amp * prev; prev = n; amp *= 0.5; f *= 2.1;
    }
    return sum;
  };
  const center = x => 5 * Math.sin(x * 0.05) + 2.2 * Math.sin(x * 0.13 + 1);
  const height = (x, z) => {
    const u = x / LENGTH + 0.5, dz = z - center(x), away = Math.abs(dz);
    // Poza trasą grań wygasa w niższe pasmo
    const over = Math.max(0, -u, u - 1) * LENGTH;
    const main = lerp(ridge.heightAt(u) * RELIEF + 7, 7, smooth(0, 45, over));
    const crag = ridged(x * 0.045 + 20, z * 0.045 + 40);
    // Żebra odchodzące od grani; na samej grani zero, żeby został prawdziwy profil
    const ribs = (crag - 0.6) * smooth(0.6, 14, away) * (8 + main * 0.34);
    const width = 13 + main * 0.62;
    const slope = main * Math.exp(-((away / width) ** 1.25)) + ribs * Math.exp(-((away / (width * 2.2)) ** 2));
    // Dalekie pasma za granią są wyższe niż przed nią, gdzie leci kamera
    const far = z < 0 ? smooth(34, 130, away) * 40 : smooth(55, 150, away) * 22;
    return slope + ridged(x * 0.013 + 5, z * 0.013 + 9) * far + crag * 2.4 * smooth(4, 22, away) - 3;
  };
  return { center, height };
}

const NOISE_GLSL = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;

const SKY_FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec3 uRight, uUp, uFwd, uS0, uS1, uS2, uS3, uLow, uMid, uHigh, uAccent;
uniform vec2 uTan; uniform float uTime, uStrength, uBoost, uSteps;
${NOISE_GLSL}
float curtain(vec2 p){
  p *= 1.25;
  vec2 q = p + 2.1 * vec2(vnoise(p*0.5 + uTime*0.035), vnoise(p*0.5 + 7.0 - uTime*0.028));
  float band = 1.0 - abs(2.0 * vnoise(q * vec2(0.42, 0.95) + 3.0) - 1.0);
  float fold = 0.35 + 0.65 * vnoise(q * vec2(6.0, 4.0) + uTime*0.16);
  return pow(band, 26.0) * fold * smoothstep(0.12, 0.42, vnoise(p*0.3 + 11.0 + uTime*0.02));
}
void main(){
  vec2 s = vUv * 2.0 - 1.0;
  vec3 d = normalize(uFwd + uRight * s.x * uTan.x + uUp * s.y * uTan.y);
  // Kamera lata wysoko, więc horyzont gór leży poniżej poziomu oczu — niebo sięga niżej
  float y = d.y + 0.2;
  vec3 col = mix(uS3 * 0.75, uS2 * 0.9, smoothstep(0.02, 0.24, y));
  col = mix(col, uS1, smoothstep(0.1, 0.42, y));
  col = mix(col, uS0, smoothstep(0.35, 0.9, y));
  col *= 0.5;
  if (y > 0.0 && uStrength > 0.0) {
    vec3 acc = vec3(0.0);
    float jitter = 0.25 + 0.5 * hash(gl_FragCoord.xy);
    for (float i = 0.0; i < 40.0; i++) {
      if (i >= uSteps) break;
      float f = (i + jitter) / uSteps;
      float h = 1.0 + f * 0.8;
      float c = curtain(d.xz / (y + 0.12) * h * 0.92);
      vec3 tint = mix(uLow, uMid, smoothstep(0.0, 0.16, f));
      tint = mix(tint, uHigh, smoothstep(0.25, 0.85, f));
      acc += tint * c * pow(1.0 - f, 1.5) * smoothstep(0.0, 0.05, f);
    }
    acc *= 21.0 / uSteps * uStrength * smoothstep(0.02, 0.2, y);
    col += acc * (1.0 + uBoost * 0.7) + uMid * 0.03 * uStrength;
  }
  col += uAccent * uBoost * 0.14 * (1.0 - smoothstep(0.0, 0.7, y));
  gl_FragColor = vec4(1.0 - exp(-col * 1.35), 1.0);
}`;

const TERRAIN_VERT = `
varying vec3 vPos, vNor;
void main(){ vPos = position; vNor = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const TERRAIN_FRAG = `
precision highp float;
varying vec3 vPos, vNor;
uniform vec3 uCam, uDot, uSummit, uSnow, uRock, uMid, uHigh, uFog, uAccent, uHot;
uniform float uTime, uWave, uFlash, uGlow;
${NOISE_GLSL}
void main(){
  vec3 n = normalize(vNor);
  float steep = n.y;
  float far = length(vPos - uCam);
  float near = 1.0 - smoothstep(25.0, 110.0, far);
  // Faktura skały i zasp
  float e = 0.12;
  vec2 q = vPos.xz * 1.6 + vPos.y * 0.7;
  float a = vnoise(q) + 0.5 * vnoise(q * 3.1);
  float ax = vnoise(q + vec2(e,0.0)) + 0.5 * vnoise((q + vec2(e,0.0)) * 3.1);
  float az = vnoise(q + vec2(0.0,e)) + 0.5 * vnoise((q + vec2(0.0,e)) * 3.1);
  n = normalize(n + vec3(a-ax, 0.0, a-az) * 0.8 * near);
  float grain = vnoise(vPos.xz * 0.55 + vPos.y * 0.4);
  float snow = smoothstep(0.6, 0.68, steep + (grain - 0.5) * 0.1 + (a - 0.75) * 0.05 * near);
  vec3 base = mix(uRock, uSnow, snow);
  // Księżyc z boku i falująca zorza z góry
  float moon = max(0.0, dot(n, normalize(vec3(-0.62, 0.5, 0.42))));
  float sweep = 0.35 + 0.9 * vnoise(vPos.xz * 0.03 + vec2(uTime * 0.09, uTime * 0.05));
  vec3 light = vec3(0.045, 0.075, 0.19) + vec3(0.42, 0.58, 1.0) * moon * 0.46;
  light += uMid * sweep * max(0.0, n.y) * 0.34 + uHigh * (1.0 - n.y) * 0.16;
  vec3 col = base * light;
  // Iskrzenie śniegu
  float glint = step(0.9965, hash(floor(vPos.xz * 7.0))) * snow * near;
  col += glint * (0.5 + 0.5 * sin(uTime * 3.0 + vPos.x * 40.0)) * 0.8;
  // Kropka oświetla stok
  vec3 toDot = uDot + vec3(0.0, 1.6, 0.0) - vPos;
  float dd = dot(toDot, toDot);
  float lamp = (0.35 + 0.65 * max(0.0, dot(n, normalize(toDot)))) * uGlow;
  col += (base + 0.08) * uAccent * lamp * (30.0 + uFlash * 45.0) / (dd + 12.0);
  // Fala światła ze szczytu
  float r = length(vPos - uSummit);
  float ring = exp(-pow((r - uWave) / (2.5 + uWave * 0.05), 2.0)) * smoothstep(0.0, 4.0, uWave) * (1.0 - smoothstep(60.0, 230.0, uWave));
  col += (base * 0.8 + 0.2) * mix(uAccent, uHot, 0.35) * ring * 0.7;
  float fog = 1.0 - exp(-pow(far / 175.0, 1.7));
  float valley = (1.0 - smoothstep(-2.0, 13.0, vPos.y)) * smoothstep(12.0, 70.0, far);
  col = mix(col, uFog * (0.3 + uFlash * 0.12), clamp(fog + valley * 0.55, 0.0, 1.0));
  col = 1.0 - exp(-col * 1.7);
  gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}`;

const mat = (vertexShader, fragmentShader, uniforms, extra) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...extra });
const glowing = { transparent: true, depthWrite: false, blending: AdditiveBlending };
const val = value => ({ value });
const vec = hex => new Vector3(...unit(hex));

export function createWebglScene(canvas, { ridge, theme, quality, width, height, onLost }) {
  // Programowe renderowanie traktujemy jak brak WebGL: powłoka pokaże statyczną scenę
  const renderer = new WebGLRenderer({ canvas, antialias: quality.dpr < 1.6, failIfMajorPerformanceCaveat: true, powerPreference: "high-performance" });
  renderer.autoClear = false;
  let w = width, h = height, q = quality, disposed = false;
  const lost = e => { e.preventDefault(); if (!disposed) onLost?.(); };
  canvas.addEventListener("webglcontextlost", lost);

  const terrain = makeTerrain(ridge);
  const point = (u, out = new Vector3()) => {
    const x = (u - 0.5) * LENGTH, z = terrain.center(x);
    return out.set(x, terrain.height(x, z) + 0.6, z);
  };
  const summit = point(ridge.burstX), dot = new Vector3();

  const time = val(0), flash = val(0), accent = val(vec(theme.accent)), hot = val(vec(theme.accentHot));
  const fogColor = val(vec(theme.sky[2]).lerp(vec(theme.haze), 0.35));
  const mid = val(vec(theme.aurora?.mid ?? "#000000")), high = val(vec(theme.aurora?.high ?? "#000000"));
  const disposables = [];
  const keep = o => { disposables.push(o); return o; };

  // ── Niebo: liczone w małej rozdzielczości, potem rozciągane na ekran ──
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = keep(new PlaneGeometry(2, 2));
  const quadVert = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const skyMat = keep(mat(quadVert, SKY_FRAG, {
    uRight: val(new Vector3()), uUp: val(new Vector3()), uFwd: val(new Vector3()), uTan: val(new Vector2()), uTime: time,
    uS0: val(vec(theme.sky[0])), uS1: val(vec(theme.sky[1])), uS2: val(vec(theme.sky[2])), uS3: val(vec(theme.sky[3])),
    uLow: val(vec(theme.aurora?.low ?? "#000000")), uMid: mid, uHigh: high, uAccent: accent,
    uStrength: val(theme.aurora?.strength ?? 0), uBoost: flash, uSteps: val(24),
  }, { depthTest: false, depthWrite: false }));
  const skyTarget = keep(new WebGLRenderTarget(16, 16, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }));
  const skyScene = new Scene().add(new Mesh(quad, skyMat));
  const copyScene = new Scene().add(new Mesh(quad, keep(mat(quadVert, `
    precision highp float; varying vec2 vUv; uniform sampler2D uMap; ${NOISE_GLSL}
    void main(){ gl_FragColor = vec4(texture2D(uMap, vUv).rgb + (hash(gl_FragCoord.xy) - 0.5) / 110.0, 1.0); }`,
    { uMap: val(skyTarget.texture) }, { depthTest: false, depthWrite: false }))));

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, w / h, 0.3, 900);

  // ── Teren: gęstsza siatka przy grani ──
  const cols = Math.round(lerp(230, 460, q.density)), rows = Math.round(lerp(130, 250, q.density));
  const geo = keep(new PlaneGeometry(1, 1, cols, rows)), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 400, v = pos.getY(i) * 2;
    const z = terrain.center(x) - Math.sign(v) * Math.abs(v) ** 1.9 * 190;
    pos.setXYZ(i, x, terrain.height(x, z), z);
  }
  geo.computeVertexNormals();
  const ground = keep(mat(TERRAIN_VERT, TERRAIN_FRAG, {
    uCam: val(camera.position), uDot: val(dot), uSummit: val(summit), uSnow: val(vec(theme.ridge.snow)), uRock: val(vec(theme.ridge.top).multiplyScalar(0.55)),
    uMid: mid, uHigh: high, uFog: fogColor, uAccent: accent, uHot: hot, uTime: time, uWave: val(0), uFlash: flash, uGlow: val(1),
  }));
  const groundMesh = new Mesh(geo, ground);
  groundMesh.frustumCulled = false;
  scene.add(groundMesh);

  // ── Gwiazdy ──
  const px = val(1);
  const random = makeRandom(31);
  function points(count, fill, vertexShader, fragmentShader, uniforms) {
    const g = keep(new BufferGeometry()), a = new Float32Array(count * 3), b = new Float32Array(count);
    for (let i = 0; i < count; i++) b[i] = fill(a, i * 3);
    g.setAttribute("position", new BufferAttribute(a, 3));
    g.setAttribute("aRand", new BufferAttribute(b, 1));
    const m = new Points(g, keep(mat(vertexShader, fragmentShader, uniforms, glowing)));
    m.frustumCulled = false;
    return m;
  }
  const stars = points(Math.round(2600 * theme.stars.density), (a, i) => {
    const y = 0.03 + random() * 0.97, an = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    a[i] = Math.cos(an) * r * 600; a[i + 1] = y * 600; a[i + 2] = Math.sin(an) * r * 600;
    return random();
  }, `attribute float aRand; uniform float uTime, uPx; varying float vA;
    void main(){ vA = (0.35 + 0.65 * aRand) * (0.7 + 0.3 * sin(uTime * (1.0 + aRand * 3.0) + aRand * 90.0));
      gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_PointSize = (1.3 + pow(aRand, 7.0) * 3.0) * uPx; }`,
  `precision mediump float; varying float vA; uniform vec3 uC;
    void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uC, vA * (1.0 - smoothstep(0.2, 0.5, d))); }`,
  { uTime: time, uPx: px, uC: val(vec(theme.stars.color)) });
  scene.add(stars);

  // ── Smuga światła: wstęga zwrócona do kamery wzdłuż grani ──
  const SEG = 420, rp = new Float32Array((SEG + 1) * 6), rn = new Float32Array((SEG + 1) * 6), ru = new Float32Array((SEG + 1) * 4), idx = [];
  const a = new Vector3(), b = new Vector3();
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    point(u, a); point(Math.min(1, u + 0.004), b); if (u > 0.995) { b.copy(a); point(u - 0.004, a); b.sub(a); point(u, a); } else b.sub(a);
    b.normalize();
    for (let s = 0; s < 2; s++) {
      a.toArray(rp, (i * 2 + s) * 3); b.toArray(rn, (i * 2 + s) * 3);
      ru[(i * 2 + s) * 2] = u; ru[(i * 2 + s) * 2 + 1] = s * 2 - 1;
    }
    if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const ribbonGeo = keep(new BufferGeometry());
  ribbonGeo.setAttribute("position", new BufferAttribute(rp, 3));
  ribbonGeo.setAttribute("aDir", new BufferAttribute(rn, 3));
  ribbonGeo.setAttribute("aUv", new BufferAttribute(ru, 2));
  ribbonGeo.setIndex(idx);
  const ribbonU = { uHead: val(0), uKeep: val(0.3), uAccent: accent, uHot: hot, uTime: time, uSize: val(1) };
  const ribbon = new Mesh(ribbonGeo, keep(mat(`
    attribute vec3 aDir; attribute vec2 aUv; varying vec2 vR; uniform float uSize;
    void main(){ vR = aUv; vec4 v = viewMatrix * vec4(position, 1.0); vec3 d = normalize((viewMatrix * vec4(aDir, 0.0)).xyz);
      vec3 side = normalize(cross(d, normalize(v.xyz))); float wide = uSize * (0.55 + -v.z * 0.013);
      v.xyz += side * aUv.y * wide; v.z += 0.5; gl_Position = projectionMatrix * v; }`, `
    precision highp float; varying vec2 vR; uniform float uHead, uKeep, uTime; uniform vec3 uAccent, uHot;
    void main(){ float back = uHead - vR.x; if (back < 0.0) discard; float r = abs(vR.y);
      float trail = uKeep + (1.0 - uKeep) * exp(-back * 9.0);
      float pulse = 0.85 + 0.15 * sin(vR.x * 160.0 - uTime * 7.0);
      vec3 c = uAccent * pow(1.0 - r, 2.2) * 0.75 + mix(uAccent, uHot, 0.35) * smoothstep(0.2, 0.05, r) * 0.8;
      gl_FragColor = vec4(c, trail * pulse); }`, ribbonU, { ...glowing, side: 2 })));
  ribbon.frustumCulled = false;
  scene.add(ribbon);

  // ── Poświaty (kropka, słup światła, rozbłysk) jako kwadraty zwrócone do kamery ──
  function glow(at, frag, uniforms = {}, depthTest = false, blending = AdditiveBlending) {
    const u = { uAt: val(at), uSize: val(new Vector2(1, 1)), uAlpha: val(1), uAccent: accent, uHot: hot, uTime: time, ...uniforms };
    const m = new Mesh(quad, keep(mat(`
      varying vec2 vP; uniform vec3 uAt; uniform vec2 uSize;
      void main(){ vP = position.xy; vec4 v = viewMatrix * vec4(uAt, 1.0); v.xy += position.xy * uSize; gl_Position = projectionMatrix * v; }`,
      `precision highp float; varying vec2 vP; uniform vec3 uAccent, uHot; uniform float uAlpha, uTime; ${NOISE_GLSL} void main(){ ${frag} }`, u, { ...glowing, depthTest, blending })));
    m.frustumCulled = false; m.renderOrder = blending === NormalBlending ? 6 : 5;
    scene.add(m);
    return u;
  }
  const halo = glow(dot, `float r = length(vP); if (r > 1.0) discard;
    float g = pow(1.0 - r, 4.0);
    float f = fract(uTime * 0.6); float ring = smoothstep(0.03, 0.0, abs(r - f * 0.6)) * pow(1.0 - f, 2.0);
    gl_FragColor = vec4(uAccent * (g * 0.8 + ring * 0.9), uAlpha);`);
  // Sama kropka kryje tło: pomarańczowa z białym środkiem, widoczna także na jasnym śniegu
  const core = glow(dot, `float r = length(vP); if (r > 1.0) discard;
    gl_FragColor = vec4(mix(uAccent, vec3(1.0), smoothstep(0.52, 0.4, r)), smoothstep(1.0, 0.85, r) * uAlpha);`, {}, false, NormalBlending);
  const beam = glow(dot, `float x = abs(vP.x); float y = vP.y; if (y < 0.0) discard;
    float b = pow(max(0.0, 1.0 - x), 6.0) * pow(1.0 - y, 1.6) * smoothstep(0.0, 0.02, y);
    gl_FragColor = vec4(mix(uAccent, uHot, pow(max(0.0, 1.0 - x), 20.0)) * b, uAlpha);`, {}, true);
  const star = glow(summit, `float r = length(vP); if (r > 1.0) discard; float an = atan(vP.y, vP.x);
    float rays = pow(0.5 + 0.5 * sin(an * 9.0 + uTime * 0.12 + sin(an * 4.0) * 1.6), 5.0) + 0.6 * pow(0.5 + 0.5 * sin(an * 23.0 - uTime * 0.2), 8.0);
    float g = pow(1.0 - r, 3.0);
    gl_FragColor = vec4(mix(uAccent, uHot, g * g) * (g * 0.42 + rays * pow(1.0 - r, 2.0) * 0.42), uAlpha);`);

  // ── Iskry ze szczytu ──
  const sparkU = { uB: val(0), uPx: px, uAccent: accent, uHot: hot, uTime: time };
  const sparks = points(Math.round(lerp(350, 1100, q.density)), (arr, i) => {
    const an = random() * Math.PI * 2, up = random() * 1.5 - 0.25, s = 0.35 + random() * 0.9;
    arr[i] = Math.cos(an) * s; arr[i + 1] = up * s; arr[i + 2] = Math.sin(an) * s;
    return random();
  }, `attribute float aRand; uniform float uB, uPx, uTime; varying float vA, vR;
    void main(){ float go = 1.0 - pow(1.0 - clamp(uB * 1.5, 0.0, 1.0), 3.0); vR = aRand;
      vec3 p = position * go * 46.0; p.y -= uB * uB * 34.0 * (0.5 + aRand);
      vA = smoothstep(0.0, 0.02, uB) * (1.0 - smoothstep(0.35, 0.9, uB + aRand * 0.2)) * (0.65 + 0.35 * sin(uTime * 12.0 + aRand * 60.0));
      vec4 v = viewMatrix * vec4(p + vec3(${summit.toArray().map(n => n.toFixed(3)).join(",")}), 1.0);
      gl_Position = projectionMatrix * v; gl_PointSize = min(26.0, (1.0 + aRand * 1.8) * 150.0 / -v.z) * uPx; }`,
  `precision mediump float; varying float vA, vR; uniform vec3 uAccent, uHot;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(mix(uAccent, uHot, smoothstep(0.5, 0.0, d)) * pow(1.0 - d, 1.5) * 1.6, vA); }`, sparkU);
  scene.add(sparks);

  // ── Śnieg w pudełku wokół kamery ──
  let snow = null;
  function buildSnow() {
    if (snow) { scene.remove(snow); snow.geometry.dispose(); snow.material.dispose(); }
    snow = null;
    if (!theme.particles) return;
    snow = points(Math.round(5200 * q.density * theme.particles.count), (arr, i) => {
      arr[i] = random() * 60; arr[i + 1] = random() * 40; arr[i + 2] = random() * 60;
      return random();
    }, `attribute float aRand; uniform float uTime, uPx, uFlash; uniform vec3 uAccent, uC, uDot; varying vec4 vC;
      void main(){ vec3 box = vec3(60.0, 40.0, 60.0); vec3 p = position;
        p.x += uTime * (0.9 + aRand) + sin(uTime * 0.7 + aRand * 40.0) * 0.8; p.y -= uTime * (1.6 + aRand * 1.8); p.z += sin(uTime * 0.5 + aRand * 70.0) * 0.8;
        p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition;
        vec4 v = viewMatrix * vec4(p, 1.0); float d = -v.z; float warm = 1.0 / (1.0 + dot(p - uDot, p - uDot) * 0.03);
        vC = vec4(mix(uC, uAccent * 1.4, clamp(warm + uFlash * 0.7, 0.0, 1.0)), smoothstep(0.8, 3.5, d) * (1.0 - smoothstep(20.0, 30.0, d)) * 0.8);
        gl_Position = projectionMatrix * v; gl_PointSize = clamp((0.6 + aRand) * 42.0 / max(d, 0.5), 1.2, 15.0) * uPx; }`,
    `precision mediump float; varying vec4 vC;
      void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - smoothstep(0.1, 0.5, d))); }`,
    { uTime: time, uPx: px, uFlash: flash, uAccent: accent, uC: val(vec(theme.particles.color)), uDot: val(dot) });
    scene.add(snow);
  }
  buildSnow();

  function size() {
    renderer.setPixelRatio(q.dpr);
    renderer.setSize(w, h, false);
    px.value = q.dpr;
    const scale = q.dpr * (q.density < 0.6 ? 0.36 : 0.5);
    skyTarget.setSize(Math.max(64, Math.round(w * scale)), Math.max(64, Math.round(h * scale)));
    skyMat.uniforms.uSteps.value = q.density < 0.6 ? 18 : 32;
    camera.aspect = w / h;
    camera.fov = w > h ? 48 : 64;
    camera.updateProjectionMatrix();
  }
  size();

  // Ujęcia kamery: { eye, look }
  const eye = new Vector3(), look = new Vector3(), e2 = new Vector3(), l2 = new Vector3(), ahead = new Vector3();
  function placeCamera(tl, t, pointer) {
    const wide = w > h, drift = Math.sin(t * 0.17);
    // Start: nisko przy kropce, szczyt i zorza na wprost
    const sx = summit.x - dot.x;
    eye.set(dot.x - (wide ? 17 : 9), dot.y + 4.4, dot.z + (wide ? 25 : 27));
    look.set(dot.x + Math.min(wide ? 40 : 7, sx * 0.5), dot.y + (wide ? 8.5 : 9), dot.z - 12);
    // Lot za kropką, z powolnym okrążaniem
    point(Math.min(1, tl.x + 0.06), ahead);
    const turn = lerp(2.55, 1.25, smooth(0.1, 0.85, tl.x / ridge.burstX)) - tl.burst * 0.9;
    const dist = wide ? 21 : 26;
    e2.set(dot.x + Math.cos(turn) * dist, dot.y + 7.5 + tl.burst * 5, dot.z + Math.sin(turn) * dist);
    l2.copy(dot).lerp(ahead, 0.45 * (1 - tl.burst)); l2.y += (wide ? 1.2 : 1) + tl.burst * 14;
    eye.lerp(e2, tl.zoomIn); look.lerp(l2, tl.zoomIn);
    // Finał: cała trasa
    e2.set(-8, RELIEF + 14, wide ? 112 : 168); l2.set(0, RELIEF * (wide ? 1.12 : 1.05), 0);
    eye.lerp(e2, tl.pull); look.lerp(l2, tl.pull);
    eye.x += pointer.x * 3.2 + drift * 0.8; eye.y -= pointer.y * 1.8; look.x += pointer.x * 1.2;
    eye.y = Math.max(eye.y, terrain.height(eye.x, eye.z) + 2.6);
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  return {
    resize(nw, nh) { w = nw; h = nh; size(); },
    setQuality(next) { q = next; size(); buildSnow(); },
    frame({ t, p, pointer }) {
      const tl = timeline(p, ridge);
      time.value = t;
      flash.value = tl.flash;
      point(tl.x, dot);
      ribbonU.uHead.value = tl.x;
      ribbonU.uKeep.value = lerp(0.35, 0.95, tl.pull);
      ribbonU.uSize.value = lerp(0.75, 1.15, tl.pull);
      ground.uniforms.uWave.value = tl.burst * 330;
      ground.uniforms.uGlow.value = 1 + 0.12 * Math.sin(t * 3);
      sparkU.uB.value = tl.burst;
      placeCamera(tl, t, pointer);

      const far = camera.position.distanceTo(dot), pulse = 1 + 0.06 * Math.sin(t * 3);
      const s = (1.9 + far * 0.085) * pulse;
      halo.uSize.value.set(s, s);
      core.uSize.value.setScalar(s * 0.1);
      beam.uSize.value.set(0.5 + far * 0.012, 26 + 10 * tl.zoomIn);
      beam.uAlpha.value = 0.55 * (1 - tl.pull * 0.6);
      const big = 20 + 95 * smooth(0, 0.1, tl.burst);
      star.uSize.value.set(big, big);
      star.uAlpha.value = tl.burst <= 0 ? tl.flash * 0.6 : clamp01(tl.flash * 0.35 + 0.4 * (1 - smooth(0.1, 0.8, tl.burst)) + 0.16);

      const e = camera.matrixWorld.elements, u = skyMat.uniforms, th = Math.tan((camera.fov * Math.PI) / 360);
      u.uRight.value.set(e[0], e[1], e[2]); u.uUp.value.set(e[4], e[5], e[6]); u.uFwd.value.set(-e[8], -e[9], -e[10]);
      u.uTan.value.set(th * camera.aspect, th);
      renderer.setRenderTarget(skyTarget); renderer.render(skyScene, flat);
      renderer.setRenderTarget(null); renderer.clear(); renderer.render(copyScene, flat);
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener("webglcontextlost", lost);
      disposables.forEach(d => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

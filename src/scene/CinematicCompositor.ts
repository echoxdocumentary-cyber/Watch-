import {
  CinematicEngineAdapter,
  ENGINEERING_CALLOUTS,
  getSceneAtTime,
  SubtitleMode,
  TOTAL_AD_DURATION_SEC,
  WATCH_MODEL_CODE,
} from '../types/cinematic';

export interface DirectorFrameState {
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  watchRotY: number;
  watchRotX: number;
  explode: number;
  exposure: number;
  gearSpeed: number;
  balanceSpeed: number;
  lightSweep: number;
  hideStrap: number;
  mistAmount: number;
  sceneId: string;
  sceneProgress: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutQuart = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface CameraKnot {
  t: number;
  pos: [number, number, number];
  target: [number, number, number];
  exposure: number;
  mist: number;
  lightSweep: number;
}

// 54s unbroken monotonic steadicam orbit — ZERO collisions, ZERO cuts, ZERO black flashes!
// Includes a dedicated close-up hero shot of the signed clasp (15.2s -> 19.6s) before
// gliding smoothly into the exploded working caliber tour.
const CAMERA_KNOTS: CameraKnot[] = [
  { t: 0.0,  pos: [-6.8, -8.8,  4.2],   target: [0.0, -0.8, -0.45],   exposure: 0.62, mist: 0.24, lightSweep: -0.78 },
  { t: 4.2,  pos: [-3.8,  1.8,  9.2],   target: [0.0,  0.15, 0.16],   exposure: 1.24, mist: 0.16, lightSweep: 0.58 },
  { t: 8.0,  pos: [ 7.6, -1.0,  5.0],   target: [1.15, 0.0,  0.05],   exposure: 1.26, mist: 0.18, lightSweep: -0.62 },
  { t: 11.6, pos: [ 8.8, -3.2, -5.8],   target: [0.0, -0.45, -2.5],   exposure: 1.24, mist: 0.20, lightSweep: 0.64 },
  { t: 15.2, pos: [ 3.4, -1.2, -10.2],  target: [0.0, -0.04, -5.46],  exposure: 1.28, mist: 0.14, lightSweep: -0.58 },
  { t: 17.8, pos: [-0.8,  0.25, -9.85], target: [0.0,  0.0,  -5.55],  exposure: 1.32, mist: 0.12, lightSweep: 0.62 },
  { t: 19.6, pos: [-8.8,  2.2, -5.4],   target: [0.0,  0.0,  -2.2],   exposure: 1.25, mist: 0.18, lightSweep: -0.48 },
  { t: 24.0, pos: [ 1.8,  4.4, 12.6],   target: [0.0,  0.0,  -0.35],  exposure: 1.25, mist: 0.18, lightSweep: 0.52 },
  { t: 28.4, pos: [ 5.2,  2.8,  2.1],   target: [0.0,  0.32,  0.72],  exposure: 1.28, mist: 0.12, lightSweep: 0.35 },
  { t: 33.4, pos: [ 5.6, -1.5, -1.35],  target: [0.08, -0.05, -1.88], exposure: 1.30, mist: 0.10, lightSweep: -0.52 },
  { t: 36.2, pos: [ 2.2, -1.6, -7.2],   target: [-0.2, -0.15, -2.05], exposure: 1.28, mist: 0.14, lightSweep: 0.48 },
  { t: 38.8, pos: [-5.4, -1.8, -2.35],  target: [-0.55, -0.25, -2.0], exposure: 1.30, mist: 0.12, lightSweep: -0.6 },
  { t: 42.6, pos: [-5.4,  2.4, -7.6],   target: [0.0,  0.0,  -3.55],  exposure: 1.28, mist: 0.16, lightSweep: 0.72 },
  { t: 44.8, pos: [-12.8, 3.6,  2.8],   target: [0.0,  0.0,  -0.9],   exposure: 1.25, mist: 0.18, lightSweep: -0.45 },
  { t: 47.2, pos: [-13.6, 3.2, 13.6],   target: [0.0,  0.0,  -0.35],  exposure: 1.24, mist: 0.20, lightSweep: 0.55 },
  { t: 50.8, pos: [ -2.6, 0.6, 11.4],   target: [0.0,  0.0,   0.05],  exposure: 1.22, mist: 0.38, lightSweep: -0.35 },
  { t: 54.0, pos: [  0.0, 0.0, 14.8],   target: [0.0,  0.0,   0.05],  exposure: 0.96, mist: 0.54, lightSweep: 0.25 },
];

// Real-time C1 cubic Hermite spline (velocity stays continuous even across unequal knot intervals)
function sampleScalarKnot(t: number, pick: (k: CameraKnot) => number): number {
  const n = CAMERA_KNOTS.length;
  if (t <= CAMERA_KNOTS[0].t) return pick(CAMERA_KNOTS[0]);
  if (t >= CAMERA_KNOTS[n - 1].t) return pick(CAMERA_KNOTS[n - 1]);
  let i = 0;
  while (i < n - 2 && t > CAMERA_KNOTS[i + 1].t) i++;

  const slope = (idx: number): number => {
    if (idx === 0) {
      return (
        (pick(CAMERA_KNOTS[1]) - pick(CAMERA_KNOTS[0])) /
        Math.max(0.0001, CAMERA_KNOTS[1].t - CAMERA_KNOTS[0].t)
      );
    }
    if (idx === n - 1) {
      return (
        (pick(CAMERA_KNOTS[n - 1]) - pick(CAMERA_KNOTS[n - 2])) /
        Math.max(0.0001, CAMERA_KNOTS[n - 1].t - CAMERA_KNOTS[n - 2].t)
      );
    }
    const s0 =
      (pick(CAMERA_KNOTS[idx]) - pick(CAMERA_KNOTS[idx - 1])) /
      Math.max(0.0001, CAMERA_KNOTS[idx].t - CAMERA_KNOTS[idx - 1].t);
    const s1 =
      (pick(CAMERA_KNOTS[idx + 1]) - pick(CAMERA_KNOTS[idx])) /
      Math.max(0.0001, CAMERA_KNOTS[idx + 1].t - CAMERA_KNOTS[idx].t);
    return 0.5 * (s0 + s1);
  };

  const k1 = CAMERA_KNOTS[i];
  const k2 = CAMERA_KNOTS[i + 1];
  const dt = Math.max(0.0001, k2.t - k1.t);
  const u = (t - k1.t) / dt;
  const u2 = u * u;
  const u3 = u2 * u;
  const p1 = pick(k1);
  const p2 = pick(k2);
  const m1 = slope(i) * dt;
  const m2 = slope(i + 1) * dt;

  return (
    (2 * u3 - 3 * u2 + 1) * p1 +
    (u3 - 2 * u2 + u) * m1 +
    (-2 * u3 + 3 * u2) * p2 +
    (u3 - u2) * m2
  );
}

function sampleVec3Knot(t: number, pick: (k: CameraKnot) => [number, number, number]): [number, number, number] {
  return [
    sampleScalarKnot(t, (k) => pick(k)[0]),
    sampleScalarKnot(t, (k) => pick(k)[1]),
    sampleScalarKnot(t, (k) => pick(k)[2]),
  ];
}

/**
 * 50-second unbroken single-take orbital lens film — zero montage cuts,
 * zero dip-to-black flashes, C1-continuous camera velocity around the real 3D watch,
 * diving inside the exploded Caliber 3255 to showcase how every mechanism works.
 */
export function evaluateCinematicFrame(rawTimeSec: number): DirectorFrameState {
  const t = Math.max(0, Math.min(TOTAL_AD_DURATION_SEC, rawTimeSec));
  const scene = getSceneAtTime(t);
  const sceneDur = Math.max(0.001, scene.endSec - scene.startSec);
  const sceneProgress = clamp01((t - scene.startSec) / sceneDur);

  // Smooth continuous explosion & reassembly envelope inside the single unbroken shot
  let explode = 0;
  if (t >= 19.6 && t < 24.0) {
    explode = easeInOutQuart(clamp01((t - 19.6) / 4.4));
  } else if (t >= 24.0 && t < 47.2) {
    explode = 1.0;
  } else if (t >= 47.2 && t < 50.8) {
    explode = 1.0 - easeInOutQuart(clamp01((t - 47.2) / 3.6));
  }

  // Highlight moving horological mechanics during the close-up working tour
  let gearSpeed = 1.05;
  let balanceSpeed = 1.0;
  if (scene.id === 'calendarFlow') {
    gearSpeed = 1.65;
    balanceSpeed = 1.0;
  } else if (scene.id === 'powerTrain') {
    gearSpeed = 2.15;
    balanceSpeed = 1.15;
  } else if (scene.id === 'escapementMacro') {
    gearSpeed = 1.9;
    balanceSpeed = 1.25;
  } else if (scene.id === 'rotorWind') {
    gearSpeed = 1.35;
    balanceSpeed = 1.05;
  } else if (explode > 0.3) {
    gearSpeed = 0.9;
    balanceSpeed = 0.95;
  }

  return {
    sceneId: scene.id,
    sceneProgress,
    cameraPos: sampleVec3Knot(t, (k) => k.pos),
    cameraTarget: sampleVec3Knot(t, (k) => k.target),
    watchRotY: 0,
    watchRotX: 0,
    explode,
    exposure: Math.max(0.35, sampleScalarKnot(t, (k) => k.exposure)),
    gearSpeed,
    balanceSpeed,
    lightSweep: sampleScalarKnot(t, (k) => k.lightSweep),
    hideStrap: 0,
    mistAmount: clamp01(sampleScalarKnot(t, (k) => k.mist)),
  };
}

function fadeEnvelope(p: number, fadeIn = 0.14, fadeOut = 0.16): number {
  return Math.min(clamp01(p / fadeIn), clamp01((1 - p) / fadeOut));
}

interface BackdropPalette {
  core: string;
  mid: string;
  edge: string;
  haloRgb: string;
  rayRgb: string;
  goldRgb: string;
  mistCoolRgb: string;
}

const BACKDROP_PALETTES: Record<'royalblue' | 'rosegold' | 'emerald', BackdropPalette> = {
  royalblue: {
    core: '#132847',
    mid: '#070f1d',
    edge: '#020409',
    haloRgb: '72, 128, 210',
    rayRgb: '186, 212, 248',
    goldRgb: '234, 202, 144',
    mistCoolRgb: '112, 152, 206',
  },
  rosegold: {
    core: '#2c1b13',
    mid: '#100907',
    edge: '#040202',
    haloRgb: '192, 134, 96',
    rayRgb: '242, 204, 174',
    goldRgb: '236, 188, 152',
    mistCoolRgb: '176, 134, 108',
  },
  emerald: {
    core: '#0c2e20',
    mid: '#05120d',
    edge: '#020504',
    haloRgb: '64, 162, 118',
    rayRgb: '182, 232, 206',
    goldRgb: '234, 206, 138',
    mistCoolRgb: '98, 166, 138',
  },
};

// Deterministic pseudo-random helper so 1080p/4K frames never flicker
function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Living haute-horlogerie atelier backdrop (ZERO red light):
 * rich edition-matched cyclorama, breathing rim halo, sweeping volumetric god-rays,
 * whisper-faint rotating celestial astrolabe rings, and rising golden bokeh dust.
 */
function drawCinemaBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  state: DirectorFrameState,
  palette: BackdropPalette
): void {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const maxDim = Math.max(w, h);
  const minDim = Math.min(w, h);
  const heroLift =
    state.sceneId === 'claspMacro' ||
    state.sceneId === 'escapementMacro' ||
    state.sceneId === 'heroFinale'
      ? 1.24
      : state.sceneId === 'deconstructHold'
        ? 1.15
        : 1.0;
  const pulse = 0.92 + 0.08 * Math.sin(t * 0.65);

  // 1) Deep velvety cyclorama gradient
  const baseGrad = ctx.createRadialGradient(cx, cy, minDim * 0.04, cx, cy, maxDim * 0.85);
  baseGrad.addColorStop(0, palette.core);
  baseGrad.addColorStop(0.46, palette.mid);
  baseGrad.addColorStop(1, palette.edge);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2) Sculpted breathing rim halo behind the timepiece silhouette
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const haloX = cx + state.lightSweep * w * 0.06;
  const haloY = cy - h * 0.03 + Math.sin(t * 0.35) * h * 0.02;
  const haloR = minDim * (0.58 + 0.06 * pulse);
  const halo = ctx.createRadialGradient(haloX, haloY, haloR * 0.03, haloX, haloY, haloR);
  halo.addColorStop(0, `rgba(${palette.haloRgb}, ${0.34 * pulse * heroLift})`);
  halo.addColorStop(0.38, `rgba(${palette.goldRgb}, ${0.1 * pulse * heroLift})`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // 3) Three feathered volumetric diagonal god-rays synced with lightSweep
  const rays = [
    { offset: -0.26, width: 0.16, angle: -0.46, alpha: 0.11, drift: 0.18 },
    { offset: 0.04, width: 0.22, angle: -0.42, alpha: 0.09, drift: -0.14 },
    { offset: 0.32, width: 0.14, angle: -0.48, alpha: 0.08, drift: 0.11 },
  ];
  for (const ray of rays) {
    ctx.save();
    const rx = cx + (ray.offset + state.lightSweep * 0.14 + Math.sin(t * ray.drift) * 0.04) * w;
    ctx.translate(rx, cy);
    ctx.rotate(ray.angle);
    const rw = w * ray.width;
    const rh = maxDim * 1.6;
    const rg = ctx.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
    const a = ray.alpha * heroLift;
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.35, `rgba(${palette.rayRgb}, ${a * 0.65})`);
    rg.addColorStop(0.5, `rgba(${palette.goldRgb}, ${a})`);
    rg.addColorStop(0.65, `rgba(${palette.rayRgb}, ${a * 0.55})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
    ctx.restore();
  }
  ctx.restore();

  // 4) Whisper-faint rotating celestial astrolabe & 60-tick horology rings
  ctx.save();
  ctx.translate(cx, cy);
  const ringR1 = minDim * 0.43;
  const ringR2 = minDim * 0.56;
  ctx.rotate(t * 0.018);

  ctx.strokeStyle = `rgba(${palette.goldRgb}, 0.1)`;
  ctx.lineWidth = Math.max(0.7, minDim * 0.0011);
  ctx.beginPath();
  ctx.arc(0, 0, ringR1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(${palette.rayRgb}, 0.055)`;
  ctx.setLineDash([minDim * 0.012, minDim * 0.018]);
  ctx.beginPath();
  ctx.arc(0, 0, ringR2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const isHour = i % 5 === 0;
    const inner = ringR1 - (isHour ? minDim * 0.02 : minDim * 0.008);
    ctx.strokeStyle = isHour
      ? `rgba(${palette.goldRgb}, 0.16)`
      : `rgba(${palette.rayRgb}, 0.065)`;
    ctx.lineWidth = Math.max(0.6, minDim * (isHour ? 0.0016 : 0.0008));
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * ringR1, Math.sin(a) * ringR1);
    ctx.stroke();
  }

  // Counter-rotating subtle compass arc
  ctx.rotate(-t * 0.032);
  ctx.strokeStyle = `rgba(${palette.goldRgb}, 0.075)`;
  ctx.lineWidth = Math.max(0.7, minDim * 0.001);
  ctx.beginPath();
  ctx.arc(0, 0, ringR1 * 0.78, -0.55, 0.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, ringR1 * 0.78, Math.PI - 0.55, Math.PI + 0.95);
  ctx.stroke();
  ctx.restore();

  // 5) Grounded subtle studio horizon sheen
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const floorG = ctx.createRadialGradient(
    cx,
    h * 0.94,
    minDim * 0.03,
    cx,
    h * 0.94,
    w * 0.55
  );
  floorG.addColorStop(0, `rgba(${palette.goldRgb}, ${0.14 * heroLift})`);
  floorG.addColorStop(0.38, `rgba(${palette.haloRgb}, 0.1)`);
  floorG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  // 6) Large out-of-focus warm golden & edition bokeh orbs
  for (let i = 0; i < 7; i++) {
    const bx = hash01(i * 11.3 + 1.2);
    const by = (hash01(i * 7.7 + 4.5) - t * (0.006 + 0.005 * hash01(i * 3.1)) + 10) % 1;
    const x = (bx + Math.sin(t * 0.22 + i * 2.1) * 0.04) * w;
    const y = by * h;
    const r = minDim * (0.055 + 0.075 * hash01(i * 19.1));
    const twinkle = 0.55 + 0.45 * Math.sin(t * (0.5 + hash01(i) * 0.4) + i * 1.7);
    const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = i % 2 === 0 ? palette.goldRgb : palette.haloRgb;
    bg.addColorStop(0, `rgba(${col}, ${0.08 * twinkle})`);
    bg.addColorStop(0.55, `rgba(${col}, ${0.025 * twinkle})`);
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7) 42 delicate rising golden horological dust motes
  for (let i = 0; i < 42; i++) {
    const speed = 0.008 + 0.014 * hash01(i * 5.3 + 0.8);
    const px = (hash01(i * 13.7) + Math.sin(t * (0.28 + 0.2 * hash01(i * 2.9)) + i) * 0.025) * w;
    const py = ((hash01(i * 29.1) - t * speed) % 1 + 1) % 1 * h;
    const r = Math.max(0.8, minDim * (0.001 + 0.0022 * hash01(i * 17.3)));
    const alpha = (0.16 + 0.34 * hash01(i * 9.7)) * (0.6 + 0.4 * Math.sin(t * 1.4 + i * 3.1));
    ctx.fillStyle = i % 3 === 0 ? `rgba(${palette.rayRgb}, ${alpha * 0.8})` : `rgba(${palette.goldRgb}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStudioMist(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  amount: number,
  palette: BackdropPalette
): void {
  if (amount <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const puffs = [
    { bx: 0.22, by: 0.88, rx: 0.36, ry: 0.22, spd: 0.11, phase: 0.2, a: 0.13, warm: false },
    { bx: 0.56, by: 0.93, rx: 0.44, ry: 0.24, spd: -0.08, phase: 1.9, a: 0.14, warm: true },
    { bx: 0.82, by: 0.84, rx: 0.34, ry: 0.22, spd: -0.1, phase: 3.4, a: 0.12, warm: false },
    { bx: 0.35, by: 0.46, rx: 0.28, ry: 0.25, spd: 0.13, phase: 4.1, a: 0.06, warm: true },
    { bx: 0.68, by: 0.52, rx: 0.26, ry: 0.24, spd: -0.09, phase: 2.6, a: 0.06, warm: false },
  ];
  for (const pf of puffs) {
    const cx = (pf.bx + Math.sin(t * pf.spd + pf.phase) * 0.09) * w;
    const cy = (pf.by + Math.cos(t * pf.spd * 0.8 + pf.phase) * 0.04) * h;
    const r = Math.max(w * pf.rx, h * pf.ry);
    const g = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
    const alpha = pf.a * amount;
    const rgb = pf.warm ? palette.goldRgb : palette.mistCoolRgb;
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(0.45, `rgba(${rgb}, ${alpha * 0.36})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore();
}

/**
 * Pure unbroken one-take obsidian-cinema compositor (ZERO montage cuts or black flashes)
 * with soulful animated atelier backdrop, razor-thin exploded-view blueprint callouts,
 * dual-tone volumetric mist, and minimal end lockup.
 */
export function drawCompositedFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  engine: CinematicEngineAdapter,
  timeSec: number,
  subtitleMode: SubtitleMode
): void {
  const state = evaluateCinematicFrame(timeSec);
  const scene = getSceneAtTime(timeSec);
  const isPortrait = h > w;
  const scale = Math.min(w, h) / 1080;
  const colorway = engine.getColorway?.() ?? 'royalblue';
  const palette = BACKDROP_PALETTES[colorway] ?? BACKDROP_PALETTES.royalblue;

  // 1) Living animated haute-horlogerie backdrop behind the transparent 3D watch
  drawCinemaBackdrop(ctx, w, h, timeSec, state, palette);

  const glCanvas = engine.getCanvas();
  const srcW = glCanvas.width || w;
  const srcH = glCanvas.height || h;
  const srcAspect = srcW / srcH;
  const dstAspect = w / h;

  let drawW = w;
  let drawH = h;
  let drawX = 0;
  let drawY = 0;
  if (srcAspect > dstAspect) {
    drawH = h;
    drawW = h * srcAspect;
    drawX = (w - drawW) * 0.5;
  } else {
    drawW = w;
    drawH = w / srcAspect;
    drawY = (h - drawH) * 0.5;
  }
  // 2) Transparent-background 3D timepiece composited straight into the stage
  ctx.drawImage(glCanvas, drawX, drawY, drawW, drawH);

  // 3) Subtle dual-tone drifting volumetric studio mist wisps
  drawStudioMist(ctx, w, h, timeSec, state.mistAmount, palette);

  // 4) Gentle feathered cinema vignette framing the watch
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    Math.min(w, h) * 0.38,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.86
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,4,8,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Gentle opening fade-in only — ZERO montage cuts or mid-film black flashes!
  if (timeSec < 0.7) {
    const alpha = 1 - easeOutCubic(timeSec / 0.7);
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.fillRect(0, 0, w, h);
  }

  // SCENES 06–09 — Whisper-thin single-focus mechanical highlight tracking the live working part
  const focusAnchorMap: Record<string, { key: 'tourbillon' | 'barrel' | 'balance' | 'rotor'; labelEn: string; labelAr: string; specEn: string; specAr: string }> = {
    calendarFlow: {
      key: 'tourbillon',
      labelEn: 'Day & Date Indexing',
      labelAr: 'آلية اليوم والتاريخ',
      specEn: 'Star wheel • Driver • Ruby jumper',
      specAr: 'عجلة نجمة • عتلة ياقوتية',
    },
    powerTrain: {
      key: 'barrel',
      labelEn: 'Mainspring & Gear Train',
      labelAr: 'الزنبرك وتروس نقل الطاقة',
      specEn: '48T barrel • Meshed pinions',
      specAr: 'أسطوانة 48 سنًا • تروس متعاشقة',
    },
    escapementMacro: {
      key: 'balance',
      labelEn: 'Escapement & Balance',
      labelAr: 'الميزان ونبض الساعة',
      specEn: '28,800 vph • 8 Hz heartbeat',
      specAr: '28,800 ذبذبة/ساعة • 8 هرتز',
    },
    rotorWind: {
      key: 'rotor',
      labelEn: 'Self-Winding Rotor',
      labelAr: 'الدوار الأوتوماتيكي',
      specEn: '7 ceramic balls • Signed 18k gold',
      specAr: '7 كرات سيراميك • ذهب موقّع',
    },
  };
  const focusSpec = focusAnchorMap[state.sceneId];
  if (focusSpec) {
    const fAlpha = fadeEnvelope(state.sceneProgress, 0.16, 0.18);
    const anchor = engine.getPartScreenAnchor(focusSpec.key, w, h);
    if (anchor && fAlpha > 0.02) {
      const labelLang = subtitleMode === 'ar' ? 'ar' : 'en';
      const pulse = 1 + Math.sin(timeSec * 4.2) * 0.16;
      const sideRight = anchor.x < w * 0.5;
      const marginX = (isPortrait ? 42 : 76) * scale;
      const textX = sideRight ? w - marginX : marginX;
      const elbowX = sideRight
        ? w - marginX - (isPortrait ? 130 : 200) * scale
        : marginX + (isPortrait ? 130 : 200) * scale;
      const targetY = Math.max(h * 0.2, Math.min(h * 0.78, anchor.y - 44 * scale));

      ctx.save();
      ctx.globalAlpha = fAlpha;
      ctx.fillStyle = '#e5c690';
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, 4.0 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(229,198,144,0.65)';
      ctx.lineWidth = Math.max(1, 1.4 * scale);
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, 13 * pulse * scale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(229,198,144,0.6)';
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(elbowX, targetY);
      ctx.lineTo(textX, targetY);
      ctx.stroke();

      ctx.shadowColor = 'rgba(0,0,0,0.92)';
      ctx.shadowBlur = 12 * scale;
      const fontFamily = labelLang === 'ar' ? '"Cairo", sans-serif' : '"Plus Jakarta Sans", sans-serif';
      ctx.direction = labelLang === 'ar' ? 'rtl' : 'ltr';
      ctx.textAlign = sideRight ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#f8f9fb';
      ctx.font = `600 ${Math.round((isPortrait ? 18 : 22) * scale)}px ${fontFamily}`;
      ctx.fillText(labelLang === 'ar' ? focusSpec.labelAr : focusSpec.labelEn, textX, targetY - 6 * scale);
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(229,198,144,0.92)';
      ctx.font = `500 ${Math.round((isPortrait ? 13 : 15) * scale)}px ${fontFamily}`;
      ctx.fillText(labelLang === 'ar' ? focusSpec.specAr : focusSpec.specEn, textX, targetY + 6 * scale);
      ctx.restore();
    }
  }

  // SCENE 10 — Razor-Thin Swiss Blueprint Callouts (zero crossing from front-left isometric angle!)
  if (state.sceneId === 'deconstructHold') {
    const masterAlpha = fadeEnvelope(state.sceneProgress, 0.12, 0.16);
    const labelLang = subtitleMode === 'ar' ? 'ar' : 'en';
    const flipSide = state.cameraPos[0] < -2.0;

    ENGINEERING_CALLOUTS.forEach((callout, idx) => {
      const reveal = clamp01((state.sceneProgress - idx * 0.065) / 0.22);
      const itemAlpha = masterAlpha * easeOutCubic(reveal);
      if (itemAlpha <= 0.02) return;
      const anchor = engine.getPartScreenAnchor(callout.anchorKey, w, h);
      if (!anchor) return;

      const side = flipSide ? (callout.side === 'left' ? 'right' : 'left') : callout.side;
      const marginX = (isPortrait ? 42 : 76) * scale;
      const textX = side === 'left' ? marginX : w - marginX;
      const elbowX =
        side === 'left'
          ? marginX + (isPortrait ? 140 : 210) * scale
          : w - marginX - (isPortrait ? 140 : 210) * scale;
      const targetY = h * callout.slotY;

      ctx.save();
      ctx.globalAlpha = itemAlpha;

      // Crisp champagne-gold glowing anchor node
      ctx.fillStyle = '#e5c690';
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, 3.6 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(229,198,144,0.58)';
      ctx.lineWidth = Math.max(1, 1.3 * scale);
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, (8 + (1 - reveal) * 6) * scale, 0, Math.PI * 2);
      ctx.stroke();

      // Progressive hairline leader line (1px precision, zero clutter)
      const p1x = lerp(anchor.x, elbowX, clamp01(reveal * 1.4));
      const p1y = lerp(anchor.y, targetY, clamp01(reveal * 1.4));
      const p2x = lerp(elbowX, textX, clamp01((reveal - 0.35) / 0.65));

      ctx.strokeStyle = 'rgba(229,198,144,0.68)';
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(p1x, p1y);
      if (reveal > 0.35) ctx.lineTo(p2x, targetY);
      ctx.stroke();

      // Clean floating typography (zero background box!)
      ctx.shadowColor = 'rgba(0,0,0,0.92)';
      ctx.shadowBlur = 12 * scale;
      const fontFamily = labelLang === 'ar' ? '"Cairo", sans-serif' : '"Plus Jakarta Sans", sans-serif';
      ctx.direction = labelLang === 'ar' ? 'rtl' : 'ltr';
      ctx.textAlign = side === 'left' ? 'left' : 'right';

      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#f8f9fb';
      ctx.font = `600 ${Math.round((isPortrait ? 18 : 21) * scale)}px ${fontFamily}`;
      ctx.fillText(callout.label[labelLang], textX, targetY - 6 * scale);

      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(229,198,144,0.9)';
      ctx.font = `500 ${Math.round((isPortrait ? 13 : 15) * scale)}px ${fontFamily}`;
      ctx.fillText(callout.detail[labelLang], textX, targetY + 6 * scale);
      ctx.restore();
    });
  }

  // SCENE 12 — Ultra-Minimal Luxury End Lockup (final ~1.8s of heroFinale)
  if (state.sceneId === 'heroFinale' && state.sceneProgress > 0.44) {
    const lp = clamp01((state.sceneProgress - 0.44) / 0.56);
    const e = easeOutCubic(lp);

    ctx.fillStyle = `rgba(1,2,4,${e * 0.64})`;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = e;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cy = h * 0.5;

    ctx.fillStyle = '#f8fafc';
    ctx.font = `600 ${Math.round((isPortrait ? 56 : 78) * scale)}px "Cinzel", Georgia, serif`;
    ctx.fillText('NIAPOLOR', w * 0.5, cy - 88 * scale);

    ctx.fillStyle = '#e5c690';
    ctx.font = `500 ${Math.round(24 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText(WATCH_MODEL_CODE, w * 0.5, cy - 30 * scale);

    const lw = (isPortrait ? 160 : 240) * scale * e;
    ctx.strokeStyle = 'rgba(229,198,144,0.72)';
    ctx.lineWidth = Math.max(1, 1.8 * scale);
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - lw * 0.5, cy + 12 * scale);
    ctx.lineTo(w * 0.5 + lw * 0.5, cy + 12 * scale);
    ctx.stroke();

    ctx.fillStyle = 'rgba(225,230,238,0.92)';
    ctx.font = `400 ${Math.round((isPortrait ? 44 : 54) * scale)}px "Great Vibes", "Cormorant Garamond", Georgia, serif`;
    ctx.fillText('Abdelkader Bahri', w * 0.5, cy + 62 * scale);

    // Subtle tracked origin signature beneath the designer name
    ctx.fillStyle = 'rgba(229,198,144,0.88)';
    const originFontSize = Math.round((isPortrait ? 14 : 16) * scale);
    ctx.font = `600 ${originFontSize}px "Cinzel", "Plus Jakarta Sans", Georgia, serif`;
    const originText = 'TUNISIA MADE';
    const charStep = originFontSize * 0.85;
    const totalW = (originText.length - 1) * charStep;
    for (let i = 0; i < originText.length; i++) {
      ctx.fillText(originText[i], w * 0.5 - totalW * 0.5 + i * charStep, cy + 112 * scale);
    }
    ctx.restore();
  }

  // Optional clean subtitles (defaults to 'off')
  if (subtitleMode !== 'off' && !(state.sceneId === 'heroFinale' && state.sceneProgress > 0.4)) {
    const subAlpha = fadeEnvelope(state.sceneProgress, 0.16, 0.16);
    const subText = scene.subtitle[subtitleMode];
    ctx.save();
    ctx.globalAlpha = subAlpha;
    const subY = h - (isPortrait ? 110 : 58) * scale;
    const fontSize = Math.round((isPortrait ? 24 : 26) * scale);
    ctx.font = `500 ${fontSize}px ${subtitleMode === 'ar' ? '"Cairo", sans-serif' : '"Plus Jakarta Sans", sans-serif'}`;
    ctx.direction = subtitleMode === 'ar' ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.92)';
    ctx.shadowBlur = 14 * scale;
    ctx.fillStyle = 'rgba(245,247,250,0.92)';
    ctx.fillText(subText, w * 0.5, subY, w - 120 * scale);
    ctx.restore();
  }
}

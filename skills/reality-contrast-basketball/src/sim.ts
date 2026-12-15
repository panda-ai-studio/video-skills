export const RC_FPS = 30;
export const RC_TOTAL_FRAMES = 486; // 16.2s @ 30fps

export const RC_PANEL_WIDTH = 872;
export const RC_TOP_PANEL_HEIGHT = 496;
export const RC_BOTTOM_PANEL_HEIGHT = 516;

export const RC_TOP_FLOOR_Y = 448;
export const RC_BOTTOM_FLOOR_Y = 468;

export const RC_SHOOTER_X = 142;
export const RC_RIM_X = 712;
export const RC_TOP_RIM_Y = 282;
export const RC_BOTTOM_RIM_Y = 302;

export const RC_TOP_LAUNCH_FRAME = 9;
export const RC_TOP_MAKE_FRAME = 44;
export const RC_BOTTOM_START_FRAME = 62;
export const RC_BOTTOM_ACCEL_START = 118;
export const RC_BOTTOM_ACCEL_END = 360;
export const RC_FINAL_LAUNCH_FRAME = 366;
export const RC_FINAL_MAKE_FRAME = 402;
export const RC_PUNCHLINE_FRAME = 418;

export type RealityContrastVisualLayout = 'court_drift' | 'trajectory_web';

export interface ShotEvent {
  id: number;
  panel: 'top' | 'bottom';
  launchFrame: number;
  apexFrame: number;
  hitFrame: number;
  endFrame: number;
  isMake: boolean;
  startX: number;
  startY: number;
  rimX: number;
  rimY: number;
  apexY: number;
  landX: number;
  landY: number;
  bounceHeight: number;
}

export interface DriftBallSlot {
  id: number;
  x: number;
  y: number;
  radius: number;
  rotationDeg: number;
  muted: boolean;
  revealRank: number;
}

export interface CourtDriftData {
  backBalls: DriftBallSlot[];
  frontBalls: DriftBallSlot[];
}

export interface FailedArcItem {
  id: number;
  d: string;
  reboundD?: string;
  colorTone: 'warm' | 'cool';
  strokeWidth: number;
  opacity: number;
  appearFrame: number;
}

export interface LooseFloorBallItem {
  id: number;
  x: number;
  y: number;
  radius: number;
  rotationDeg: number;
  appearFrame: number;
}

export interface TrajectoryWebData {
  failedArcs: FailedArcItem[];
  looseBalls: LooseFloorBallItem[];
  heroArcD: string;
}

export interface ShooterPose {
  phase: 'crouch' | 'lift' | 'release';
  holdBall: boolean;
  progress: number;
}

function deterministicHash(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Layout A height curve: asymmetric court ball drift piling highest against the hoop
 * pole & right wall, sloping down smoothly across the floor with a clean saddle under the net.
 */
function courtDriftHeightAt(x: number): number {
  if (x < 282) return 0;
  if (x < 670) {
    const t = (x - 282) / (670 - 282);
    return 12 + Math.pow(t, 1.45) * 98 + Math.sin(t * Math.PI * 2.8) * 5;
  }
  if (x < 756) {
    const u = (x - 713) / 43;
    return 74 + Math.pow(Math.abs(u), 1.7) * 44;
  }
  const t = Math.min(1, (x - 756) / (844 - 756));
  return 118 + Math.sin(t * (Math.PI * 0.68)) * 102;
}

/**
 * Builds deterministic two-layer basketball drift positions for Layout A ("篮下斜坡球海"),
 * sorted by organic revealRank so the mound naturally swells up from under the hoop and spills left.
 */
export function buildCourtDriftBalls(
  floorY: number = RC_BOTTOM_FLOOR_Y
): CourtDriftData {
  const r = 9.3;

  const rawBack: DriftBallSlot[] = [];
  for (let i = 0; i < 165; i++) {
    const h1 = deterministicHash(i * 19 + 3);
    const h2 = deterministicHash(i * 37 + 11);
    const x = 315 + Math.pow(h1, 0.78) * 524;
    const maxH = courtDriftHeightAt(x) - 4;
    if (maxH <= 14) continue;
    const heightAboveFloor = 11 + h2 * (maxH - 14);
    const y = floorY - heightAboveFloor;
    const revealRank =
      heightAboveFloor * 2.1 +
      Math.max(0, 620 - x) * 0.32 +
      deterministicHash(i * 43 + 1) * 18;
    rawBack.push({
      id: i + 1,
      x,
      y,
      radius: 8.8,
      rotationDeg: Math.round((h2 * 300 - 150) * 10) / 10,
      muted: true,
      revealRank,
    });
  }
  rawBack.sort((a, b) => a.revealRank - b.revealRank);

  const rawFront: DriftBallSlot[] = [];
  const stepX = 18.6;
  const stepY = 16.4;
  let nextId = 1;

  for (let col = 0; col <= 30; col++) {
    const baseX = 286 + col * stepX;
    if (baseX > 844) break;
    const maxH = courtDriftHeightAt(baseX);
    const maxRows = Math.floor(maxH / stepY);

    for (let row = 0; row < maxRows; row++) {
      const h1 = deterministicHash(col * 53 + row * 17 + 7);
      const h2 = deterministicHash(col * 71 + row * 29 + 13);
      const jitterX = (row % 2 === 1 ? stepX * 0.42 : 0) + (h1 - 0.5) * 4.0;
      const px = Math.min(844, Math.max(278, baseX + jitterX));
      const localMax = courtDriftHeightAt(px);
      const py = floorY - r - row * stepY + (h2 - 0.5) * 2.8;
      const heightAboveFloor = floorY - py;
      if (heightAboveFloor > localMax - 3) continue;

      const tooClose = rawFront.some(
        (p) => Math.hypot(p.x - px, p.y - py) < r * 1.62
      );
      if (!tooClose) {
        const revealRank =
          heightAboveFloor * 2.1 +
          Math.max(0, 620 - px) * 0.34 +
          deterministicHash(col * 83 + row * 19) * 16;
        rawFront.push({
          id: nextId++,
          x: px,
          y: py,
          radius: r,
          rotationDeg: Math.round((h1 * 320 - 160) * 10) / 10,
          muted: false,
          revealRank,
        });
      }
    }
  }

  // Normalize rank to 0..1 across packed drift, then sprinkle 3 stray floor balls along the ramp
  rawFront.sort((a, b) => a.revealRank - b.revealRank);
  const maxRank = rawFront.length > 0 ? rawFront[rawFront.length - 1].revealRank : 1;
  const minRank = rawFront.length > 0 ? rawFront[0].revealRank : 0;
  const rankSpan = Math.max(1, maxRank - minRank);

  const looseStrays = [
    { x: 268, rot: 74, pct: 0.44 },
    { x: 244, rot: -48, pct: 0.66 },
    { x: 212, rot: 22, pct: 0.84 },
  ];
  for (const s of looseStrays) {
    rawFront.push({
      id: nextId++,
      x: s.x,
      y: floorY - r,
      radius: r,
      rotationDeg: s.rot,
      muted: false,
      revealRank: minRank + s.pct * rankSpan,
    });
  }
  rawFront.sort((a, b) => a.revealRank - b.revealRank);

  return { backBalls: rawBack, frontBalls: rawFront };
}

/**
 * Slices visible back and front drift balls smoothly in sync with miss count progression,
 * then orders each layer bottom-to-top for clean painter overlap.
 */
export function getVisibleCourtDrift(
  frame: number,
  drift: CourtDriftData,
  targetMissCount: number = 1000
): { visibleBack: DriftBallSlot[]; visibleFront: DriftBallSlot[] } {
  if (frame < 78) {
    return { visibleBack: [], visibleFront: [] };
  }
  const misses = getMissCountAtFrame(frame, targetMissCount);
  const ratio = Math.min(1, misses / Math.max(1, targetMissCount));
  const curvedRatio = Math.pow(ratio, 0.85);

  const frontCount = Math.min(
    drift.frontBalls.length,
    Math.max(1, Math.round(curvedRatio * drift.frontBalls.length))
  );
  // Muted depth balls start filling slightly after foreground balls establish on floor
  const backRatio = Math.max(0, (curvedRatio - 0.08) / 0.92);
  const backCount = Math.min(
    drift.backBalls.length,
    Math.round(backRatio * drift.backBalls.length)
  );

  const visibleBack = drift.backBalls
    .slice(0, backCount)
    .sort((a, b) => b.y - a.y);
  const visibleFront = drift.frontBalls
    .slice(0, frontCount)
    .sort((a, b) => b.y - a.y);

  return { visibleBack, visibleFront };
}

/**
 * Builds deterministic failed trajectory web + sparse floor scatters + emerald hero arc
 * for Layout B ("千次轨迹网").
 */
export function buildTrajectoryWebData(
  floorY: number = RC_BOTTOM_FLOOR_Y,
  rimY: number = RC_BOTTOM_RIM_Y
): TrajectoryWebData {
  const startX = RC_SHOOTER_X + 86;
  const startY = floorY - 200;

  const failedArcs: FailedArcItem[] = [];
  const totalArcs = 92;

  for (let i = 0; i < totalArcs; i++) {
    const h1 = deterministicHash(i * 23 + 5);
    const h2 = deterministicHash(i * 41 + 17);
    const h3 = deterministicHash(i * 67 + 29);

    let endX: number;
    let endY: number;
    let apexY: number;

    if (h1 < 0.45) {
      endX = RC_RIM_X - 42 + h2 * 34;
      endY = rimY - 10 + (h3 - 0.5) * 24;
      apexY = 95 + h2 * 115;
    } else if (h1 < 0.78) {
      endX = RC_RIM_X + 24 + h2 * 18;
      endY = rimY - 48 + h3 * 55;
      apexY = 85 + h2 * 95;
    } else {
      endX = 510 + h2 * 165;
      endY = floorY - 24 - h3 * 65;
      apexY = 105 + h2 * 125;
    }

    const cx = (startX + endX) * 0.5;
    const cy = 2 * apexY - 0.5 * (startY + endY);
    const d = `M ${startX} ${startY} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`;

    let reboundD: string | undefined;
    if (h1 < 0.78 && i % 2 === 0) {
      const bounceX = endX - 65 - h3 * 185;
      const bounceY = floorY - 12 - h2 * 22;
      const bcx = (endX + bounceX) * 0.5;
      const bcy = Math.min(endY, bounceY) - 24 - h2 * 38;
      reboundD = `M ${endX.toFixed(1)} ${endY.toFixed(1)} Q ${bcx.toFixed(1)} ${bcy.toFixed(1)} ${bounceX.toFixed(1)} ${bounceY.toFixed(1)}`;
    }

    const ratio = i / (totalArcs - 1);
    const appearFrame =
      i === 0
        ? 84
        : Math.round(
            RC_BOTTOM_ACCEL_START +
              Math.pow(ratio, 0.72) *
                (RC_BOTTOM_ACCEL_END - RC_BOTTOM_ACCEL_START - 4)
          );

    failedArcs.push({
      id: i + 1,
      d,
      reboundD,
      colorTone: i % 3 !== 0 ? 'warm' : 'cool',
      strokeWidth: Math.round((1.1 + h2 * 0.8) * 100) / 100,
      opacity: Math.round((0.11 + h3 * 0.21) * 100) / 100,
      appearFrame,
    });
  }

  const looseTemplate = [
    { x: 498, y: floorY - 9.4, rot: 48, frame: 86 },
    { x: 604, y: floorY - 9.4, rot: 15, frame: 132 },
    { x: 392, y: floorY - 9.4, rot: 112, frame: 152 },
    { x: 668, y: floorY - 9.4, rot: 68, frame: 170 },
    { x: 554, y: floorY - 9.4, rot: -92, frame: 190 },
    { x: 626, y: floorY - 9.4, rot: 130, frame: 208 },
    { x: 752, y: floorY - 9.4, rot: -25, frame: 226 },
    { x: 312, y: floorY - 9.4, rot: -65, frame: 244 },
    { x: 794, y: floorY - 9.4, rot: 95, frame: 262 },
    { x: 422, y: floorY - 9.4, rot: -15, frame: 280 },
    { x: 817, y: floorY - 9.4, rot: -118, frame: 298 },
    { x: 615, y: floorY - 26, rot: -42, frame: 316 },
    { x: 256, y: floorY - 9.4, rot: 25, frame: 334 },
    { x: 806, y: floorY - 26.5, rot: 36, frame: 350 },
  ];

  const looseBalls: LooseFloorBallItem[] = looseTemplate.map((item, idx) => ({
    id: idx + 1,
    x: item.x,
    y: item.y,
    radius: 9.4,
    rotationDeg: item.rot,
    appearFrame: item.frame,
  }));

  const heroCtrlX = (startX + RC_RIM_X) * 0.5;
  const heroCtrlY = 2 * 64 - 0.5 * (startY + rimY);
  const heroArcD = `M ${startX} ${startY} Q ${heroCtrlX.toFixed(1)} ${heroCtrlY.toFixed(1)} ${RC_RIM_X} ${rimY}`;

  return { failedArcs, looseBalls, heroArcD };
}

/**
 * Normalized miss counter curve matching the viral pacing:
 * 0 (before first drop) -> 1 (frames 78..117) -> smooth S-accelerated climb across 118..360.
 */
export function getMissCountAtFrame(
  frame: number,
  targetMissCount: number = 1000
): number {
  const safeTarget = Math.max(10, Math.round(targetMissCount));
  if (frame < 78) return 0;
  if (frame < RC_BOTTOM_ACCEL_START) return 1;
  if (frame >= RC_BOTTOM_ACCEL_END) return safeTarget;

  const t =
    (frame - RC_BOTTOM_ACCEL_START) /
    (RC_BOTTOM_ACCEL_END - RC_BOTTOM_ACCEL_START);
  const eased =
    t < 0.5
      ? 4.2 * Math.pow(t, 2.7)
      : 1 - Math.pow(-2 * t + 2, 2.2) / 2;
  const val = Math.round(1 + (safeTarget - 1) * Math.min(1, Math.max(0, eased)));
  return Math.min(safeTarget, Math.max(1, val));
}

/**
 * Deterministic schedule of every basketball shot across the 16.2s video.
 * Shared verbatim by both Remotion visuals and Node WAV audio synthesizer.
 */
export function buildRealityContrastSchedule(
  targetMissCount: number = 1000,
  visualLayout: RealityContrastVisualLayout = 'trajectory_web'
): ShotEvent[] {
  const events: ShotEvent[] = [];
  let nextId = 1;

  // 1. Top panel ("Imagine"): 1 graceful swish
  events.push({
    id: nextId++,
    panel: 'top',
    launchFrame: RC_TOP_LAUNCH_FRAME,
    apexFrame: 26,
    hitFrame: RC_TOP_MAKE_FRAME,
    endFrame: 66,
    isMake: true,
    startX: RC_SHOOTER_X + 86,
    startY: RC_TOP_FLOOR_Y - 200,
    rimX: RC_RIM_X,
    rimY: RC_TOP_RIM_Y,
    apexY: 82,
    landX: RC_RIM_X,
    landY: RC_TOP_FLOOR_Y - 11,
    bounceHeight: 8,
  });

  // 2. Bottom panel ("Reality"):
  // 2a. Slow first miss (f62 -> brick at f86 -> settle)
  events.push({
    id: nextId++,
    panel: 'bottom',
    launchFrame: RC_BOTTOM_START_FRAME,
    apexFrame: 72,
    hitFrame: 86,
    endFrame: 108,
    isMake: false,
    startX: RC_SHOOTER_X + 86,
    startY: RC_BOTTOM_FLOOR_Y - 200,
    rimX: RC_RIM_X - 18,
    rimY: RC_BOTTOM_RIM_Y - 6,
    apexY: 145,
    landX: visualLayout === 'trajectory_web' ? 498 : 610,
    landY: RC_BOTTOM_FLOOR_Y - 10,
    bounceHeight: 24,
  });

  // 2b. Accelerating barrage from frame 118 to frame 352
  const midMakeIndexA = 14;
  const midMakeIndexB = 26;
  const launchFrames: number[] = [];
  let cursor = RC_BOTTOM_ACCEL_START;
  while (cursor <= 352) {
    const idx = launchFrames.length;
    launchFrames.push(Math.round(cursor));
    const progress = (cursor - RC_BOTTOM_ACCEL_START) / (352 - RC_BOTTOM_ACCEL_START);
    const step = 11.5 - progress * 7.2;
    const extraBreather = idx === midMakeIndexA || idx === midMakeIndexB ? 7 : 0;
    cursor += step + extraBreather;
  }

  const driftSlots = buildCourtDriftBalls(RC_BOTTOM_FLOOR_Y).frontBalls;
  const webFloorSlots = buildTrajectoryWebData(RC_BOTTOM_FLOOR_Y, RC_BOTTOM_RIM_Y).looseBalls;

  launchFrames.forEach((launchFrame, idx) => {
    const isMake = idx === midMakeIndexA || idx === midMakeIndexB;
    const h1 = deterministicHash(idx * 13 + 5);
    const h2 = deterministicHash(idx * 29 + 11);
    const flightFrames = isMake ? 25 : 22 + Math.round(h1 * 6);
    const hitFrame = launchFrame + flightFrames;
    const apexFrame = launchFrame + Math.round(flightFrames * 0.48);

    const slotRatio = Math.min(0.95, idx / Math.max(1, launchFrames.length - 1));
    const targetPos =
      visualLayout === 'trajectory_web'
        ? webFloorSlots[
            Math.min(
              webFloorSlots.length - 1,
              Math.floor(slotRatio * webFloorSlots.length)
            )
          ]
        : driftSlots[
            Math.min(
              driftSlots.length - 1,
              Math.max(0, Math.round(slotRatio * (driftSlots.length - 1) + (h2 - 0.5) * 8))
            )
          ];

    const rimVarianceX = isMake ? 0 : h1 < 0.55 ? -28 + h2 * 14 : 30 - h2 * 10;
    const rimVarianceY = isMake ? 0 : -14 + (h2 - 0.5) * 18;
    const apexY = isMake ? 86 : 72 + h1 * 128;

    events.push({
      id: nextId++,
      panel: 'bottom',
      launchFrame,
      apexFrame,
      hitFrame,
      endFrame: hitFrame + (isMake ? 22 : 16),
      isMake,
      startX: RC_SHOOTER_X + 86,
      startY: RC_BOTTOM_FLOOR_Y - 200,
      rimX: RC_RIM_X + rimVarianceX,
      rimY: RC_BOTTOM_RIM_Y + rimVarianceY,
      apexY,
      landX: isMake ? RC_RIM_X : targetPos?.x ?? 560,
      landY: isMake
        ? visualLayout === 'court_drift'
          ? RC_BOTTOM_FLOOR_Y - 62
          : RC_BOTTOM_FLOOR_Y - 10
        : targetPos?.y ?? RC_BOTTOM_FLOOR_Y - 10,
      bounceHeight: isMake ? 8 : 22,
    });
  });

  // 2c. Final earned breakthrough shot (arcs cleanly overhead and swishes through!)
  const finalMakeFrame = RC_FINAL_MAKE_FRAME;
  events.push({
    id: nextId++,
    panel: 'bottom',
    launchFrame: RC_FINAL_LAUNCH_FRAME,
    apexFrame: Math.round((RC_FINAL_LAUNCH_FRAME + finalMakeFrame) / 2),
    hitFrame: finalMakeFrame,
    endFrame: 428,
    isMake: true,
    startX: RC_SHOOTER_X + 86,
    startY: RC_BOTTOM_FLOOR_Y - 200,
    rimX: RC_RIM_X,
    rimY: RC_BOTTOM_RIM_Y,
    apexY: visualLayout === 'trajectory_web' ? 64 : 66,
    landX: RC_RIM_X,
    landY:
      visualLayout === 'court_drift'
        ? RC_BOTTOM_FLOOR_Y - 82
        : RC_BOTTOM_FLOOR_Y - 10,
    bounceHeight: 8,
  });

  void targetMissCount;
  return events;
}

/**
 * Evaluates 2D position of a shot at `frame`. Returns null when shot is not in flight / drop.
 */
export function evaluateShotBallPosition(
  shot: ShotEvent,
  frame: number
): { x: number; y: number; scale: number; rotationDeg: number; inNet: boolean } | null {
  if (frame < shot.launchFrame || frame > shot.endFrame) {
    return null;
  }

  if (frame <= shot.hitFrame) {
    const t = Math.min(
      1,
      Math.max(0, (frame - shot.launchFrame) / Math.max(1, shot.hitFrame - shot.launchFrame))
    );
    const controlX = (shot.startX + shot.rimX) * 0.5;
    const controlY = 2 * shot.apexY - 0.5 * (shot.startY + shot.rimY);
    const oneMinus = 1 - t;
    const x =
      oneMinus * oneMinus * shot.startX +
      2 * oneMinus * t * controlX +
      t * t * shot.rimX;
    const y =
      oneMinus * oneMinus * shot.startY +
      2 * oneMinus * t * controlY +
      t * t * shot.rimY;
    return {
      x,
      y,
      scale: 1,
      rotationDeg: t * (shot.isMake ? 540 : 420),
      inNet: false,
    };
  }

  const dt = Math.min(
    1,
    Math.max(0, (frame - shot.hitFrame) / Math.max(1, shot.endFrame - shot.hitFrame))
  );

  if (shot.isMake) {
    if (dt < 0.35) {
      const sub = dt / 0.35;
      return {
        x: shot.rimX,
        y: shot.rimY + sub * 42,
        scale: 1,
        rotationDeg: 540 + sub * 90,
        inNet: true,
      };
    }
    const drop = (dt - 0.35) / 0.65;
    const floorStart = shot.rimY + 42;
    const rawDrop = floorStart + (shot.landY - floorStart) * Math.min(1, drop * 1.25);
    const bounce =
      drop > 0.8
        ? Math.sin(((drop - 0.8) / 0.2) * Math.PI) * shot.bounceHeight
        : 0;
    return {
      x: shot.rimX,
      y: Math.min(shot.landY, rawDrop - bounce),
      scale: 1,
      rotationDeg: 630 + drop * 120,
      inNet: false,
    };
  }

  const deflectProgress = dt;
  const cx = (shot.rimX + shot.landX) * 0.5;
  const cy = Math.min(shot.rimY, shot.landY) - 48;
  const oneMinus = 1 - deflectProgress;
  const x =
    oneMinus * oneMinus * shot.rimX +
    2 * oneMinus * deflectProgress * cx +
    deflectProgress * deflectProgress * shot.landX;
  const y =
    oneMinus * oneMinus * shot.rimY +
    2 * oneMinus * deflectProgress * cy +
    deflectProgress * deflectProgress * shot.landY;
  return {
    x,
    y,
    scale: 0.94,
    rotationDeg: 420 + deflectProgress * 260,
    inNet: false,
  };
}

/**
 * Computes shooter body pose at any frame for a specific panel.
 */
export function getShooterPoseAtFrame(
  frame: number,
  panel: 'top' | 'bottom',
  schedule: ShotEvent[]
): ShooterPose {
  const panelShots = schedule.filter((s) => s.panel === panel);
  if (panelShots.length === 0) {
    return { phase: 'crouch', holdBall: true, progress: 0 };
  }

  if (panel === 'top') {
    const shot = panelShots[0];
    if (frame < shot.launchFrame - 4) {
      return { phase: 'crouch', holdBall: true, progress: 0 };
    }
    if (frame < shot.launchFrame) {
      return {
        phase: 'lift',
        holdBall: true,
        progress: (frame - (shot.launchFrame - 4)) / 4,
      };
    }
    return { phase: 'release', holdBall: false, progress: 1 };
  }

  const firstShot = panelShots[0];
  if (frame < firstShot.launchFrame - 5) {
    return { phase: 'crouch', holdBall: true, progress: 0 };
  }

  const lastShot = panelShots[panelShots.length - 1];
  if (frame >= lastShot.launchFrame) {
    return { phase: 'release', holdBall: false, progress: 1 };
  }

  let activeShot = panelShots[0];
  let nextShot: ShotEvent | undefined;
  for (let i = 0; i < panelShots.length; i++) {
    if (panelShots[i].launchFrame <= frame) {
      activeShot = panelShots[i];
      nextShot = panelShots[i + 1];
    } else {
      if (i === 0) nextShot = panelShots[0];
      break;
    }
  }

  if (nextShot) {
    const preFrames = nextShot.launchFrame - frame;
    if (preFrames > 0 && preFrames <= 2) {
      return { phase: 'lift', holdBall: true, progress: (3 - preFrames) / 3 };
    }
    if (preFrames > 2 && preFrames <= 5) {
      return { phase: 'crouch', holdBall: true, progress: 0.4 };
    }
  }

  const sinceLaunch = frame - activeShot.launchFrame;
  if (sinceLaunch >= 0 && sinceLaunch <= 6) {
    return { phase: 'release', holdBall: false, progress: 1 };
  }
  return { phase: 'crouch', holdBall: true, progress: 0.2 };
}

/**
 * Computes net swish bulge [0..1] when any make shot passes through the rim.
 */
export function getNetSwishAtFrame(
  frame: number,
  panel: 'top' | 'bottom',
  schedule: ShotEvent[]
): number {
  let maxSwish = 0;
  for (const shot of schedule) {
    if (shot.panel !== panel || !shot.isMake) continue;
    const dt = frame - shot.hitFrame;
    if (dt >= 0 && dt <= 14) {
      const env = Math.sin((dt / 14) * Math.PI);
      if (env > maxSwish) maxSwish = env;
    }
  }
  return maxSwish;
}

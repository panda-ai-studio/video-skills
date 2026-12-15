import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { BasketballContrastConfig, resolveConfig } from './config';
import {
  buildCourtDriftBalls,
  buildRealityContrastSchedule,
  buildTrajectoryWebData,
  CourtDriftData,
  evaluateShotBallPosition,
  FailedArcItem,
  getMissCountAtFrame,
  getNetSwishAtFrame,
  getShooterPoseAtFrame,
  getVisibleCourtDrift,
  RC_BOTTOM_FLOOR_Y,
  RC_BOTTOM_PANEL_HEIGHT,
  RC_BOTTOM_RIM_Y,
  RC_FINAL_LAUNCH_FRAME,
  RC_FINAL_MAKE_FRAME,
  RC_PANEL_WIDTH,
  RC_PUNCHLINE_FRAME,
  RC_RIM_X,
  RC_SHOOTER_X,
  RC_TOP_FLOOR_Y,
  RC_TOP_LAUNCH_FRAME,
  RC_TOP_MAKE_FRAME,
  RC_TOP_PANEL_HEIGHT,
  RC_TOP_RIM_Y,
  RC_TOTAL_FRAMES,
  RealityContrastVisualLayout,
  ShooterPose,
  ShotEvent,
  TrajectoryWebData,
} from './sim';

const FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", -apple-system, BlinkMacSystemFont, sans-serif';

function resolveMediaSrc(src: string): string {
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  return staticFile(src.replace(/^\/+/, ''));
}

interface ThemePalette {
  canvasBg: string;
  panelBg: string;
  border: string;
  ink: string;
  subInk: string;
  success: string;
  dashedArc: string;
  backboardBg: string;
  poleColor: string;
}

function getPalette(theme: BasketballContrastConfig['theme'] | undefined): ThemePalette {
  if (theme === 'clean') {
    return {
      canvasBg: '#F1F5F9',
      panelBg: '#FFFFFF',
      border: '#1E293B',
      ink: '#0F172A',
      subInk: '#64748B',
      success: '#15803D',
      dashedArc: '#94A3B8',
      backboardBg: '#FFFFFF',
      poleColor: '#64748B',
    };
  }
  if (theme === 'dark') {
    return {
      canvasBg: '#121316',
      panelBg: '#1A1C21',
      border: '#52525B',
      ink: '#F5F5F4',
      subInk: '#A1A1AA',
      success: '#4ADE80',
      dashedArc: '#52525B',
      backboardBg: '#27272A',
      poleColor: '#71717A',
    };
  }
  return {
    canvasBg: '#F3F1EC',
    panelBg: '#FAF8F4',
    border: '#3F3A36',
    ink: '#171614',
    subInk: '#78716C',
    success: '#2E7D5B',
    dashedArc: '#A8A29E',
    backboardBg: '#FFFDF9',
    poleColor: '#78716C',
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? null : { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? null : { r, g, b };
  }
  return null;
}

function shadeHex(hex: string, factor: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#C2410C';
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(rgb.r * factor);
  const g = clamp(rgb.g * factor);
  const b = clamp(rgb.b * factor);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function tintHex(hex: string, amount: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#FDBA74';
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(rgb.r + (255 - rgb.r) * amount);
  const g = clamp(rgb.g + (255 - rgb.g) * amount);
  const b = clamp(rgb.b + (255 - rgb.b) * amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generates an organic tapered anatomical limb segment between two points with round end caps
 * and curved muscle bulges along +normal / -normal sides. Drawn in outline-then-fill passes
 * so bent elbows and knees form seamless unified comic silhouettes without internal seam lines.
 */
function segmentSilhouettePath(
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  bulgePos: number = 0,
  bulgeNeg: number = 0
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const midX = (x1 + x2) * 0.5;
  const midY = (y1 + y2) * 0.5;
  const midR = (r1 + r2) * 0.5;

  const p1A = `${(x1 + nx * r1).toFixed(1)} ${(y1 + ny * r1).toFixed(1)}`;
  const p2A = `${(x2 + nx * r2).toFixed(1)} ${(y2 + ny * r2).toFixed(1)}`;
  const cA = `${(midX + nx * (midR + bulgePos)).toFixed(1)} ${(midY + ny * (midR + bulgePos)).toFixed(1)}`;

  const p2B = `${(x2 - nx * r2).toFixed(1)} ${(y2 - ny * r2).toFixed(1)}`;
  const p1B = `${(x1 - nx * r1).toFixed(1)} ${(y1 - ny * r1).toFixed(1)}`;
  const cB = `${(midX - nx * (midR + bulgeNeg)).toFixed(1)} ${(midY - ny * (midR + bulgeNeg)).toFixed(1)}`;

  return `M ${p1A} Q ${cA} ${p2A} A ${r2.toFixed(1)} ${r2.toFixed(1)} 0 0 0 ${p2B} Q ${cB} ${p1B} A ${r1.toFixed(1)} ${r1.toFixed(1)} 0 0 0 ${p1A} Z`;
}

function formatCounterNumber(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

const BasketballSvgGroup: React.FC<{
  cx: number;
  cy: number;
  r: number;
  rotationDeg?: number;
  strokeWidth?: number;
  strokeColor?: string;
  muted?: boolean;
}> = ({
  cx,
  cy,
  r,
  rotationDeg = 0,
  strokeWidth = 1.6,
  strokeColor = '#2A1B12',
  muted = false,
}) => {
  const fill = muted ? '#C8733B' : '#E08444';
  const stroke = muted ? '#4A3121' : strokeColor;
  const sw = muted ? Math.min(strokeWidth, 1.25) : strokeWidth;
  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rotationDeg})`}>
      <circle
        cx={0}
        cy={0}
        r={r}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
      {muted ? null : (
        <circle
          cx={-r * 0.28}
          cy={-r * 0.28}
          r={r * 0.32}
          fill="rgba(255,255,255,0.14)"
        />
      )}
      <line
        x1={-r * 0.92}
        y1={0}
        x2={r * 0.92}
        y2={0}
        stroke={stroke}
        strokeWidth={Math.max(0.95, sw * 0.72)}
        strokeLinecap="round"
      />
      <line
        x1={0}
        y1={-r * 0.92}
        x2={0}
        y2={r * 0.92}
        stroke={stroke}
        strokeWidth={Math.max(0.95, sw * 0.72)}
        strokeLinecap="round"
      />
      <path
        d={`M ${-r * 0.65} ${-r * 0.68} Q ${-r * 0.14} 0 ${-r * 0.65} ${r * 0.68}`}
        fill="none"
        stroke={stroke}
        strokeWidth={Math.max(0.9, sw * 0.68)}
        strokeLinecap="round"
      />
      <path
        d={`M ${r * 0.65} ${-r * 0.68} Q ${r * 0.14} 0 ${r * 0.65} ${r * 0.68}`}
        fill="none"
        stroke={stroke}
        strokeWidth={Math.max(0.9, sw * 0.68)}
        strokeLinecap="round"
      />
    </g>
  );
};

const BasketballHoopSvg: React.FC<{
  rimX: number;
  rimY: number;
  floorY: number;
  swishProgress: number;
  palette: ThemePalette;
  renderMode: 'back' | 'front';
}> = ({ rimX, rimY, floorY, swishProgress, palette, renderMode }) => {
  const rimHalfW = 31;
  const rimLeft = rimX - rimHalfW;
  const rimRight = rimX + rimHalfW;
  const boardX = rimX + 35;
  const boardTop = rimY - 108;
  const boardH = 114;
  const poleX = boardX + 26;

  const bulge = swishProgress * 9;
  const swayX = Math.sin(swishProgress * Math.PI * 2) * 5;
  const netBottomY = rimY + 58 + swishProgress * 4;
  const netLeftBottom = rimX - 18 + swayX - bulge * 0.35;
  const netRightBottom = rimX + 18 + swayX + bulge * 0.35;

  if (renderMode === 'back') {
    return (
      <g>
        <line
          x1={26}
          y1={floorY}
          x2={RC_PANEL_WIDTH - 26}
          y2={floorY}
          stroke={palette.border}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <line
          x1={poleX}
          y1={boardTop + 56}
          x2={poleX}
          y2={floorY}
          stroke={palette.poleColor}
          strokeWidth={4}
        />
        <line
          x1={poleX + 7}
          y1={boardTop + 42}
          x2={poleX + 7}
          y2={floorY}
          stroke={palette.poleColor}
          strokeWidth={2.5}
          opacity={0.7}
        />
        <line
          x1={boardX + 11}
          y1={rimY - 12}
          x2={poleX + 2}
          y2={rimY - 12}
          stroke={palette.poleColor}
          strokeWidth={5}
        />
        <rect
          x={boardX}
          y={boardTop}
          width={20}
          height={boardH}
          rx={2}
          fill={palette.backboardBg}
          stroke={palette.border}
          strokeWidth={2.4}
        />
        <rect
          x={boardX + 4}
          y={rimY - 46}
          width={10}
          height={42}
          fill="none"
          stroke="#EA580C"
          strokeWidth={2}
        />
        <rect
          x={rimRight}
          y={rimY - 4}
          width={boardX - rimRight + 2}
          height={6}
          fill="#C2410C"
        />
      </g>
    );
  }

  const topPoints = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({
    x: rimLeft + (rimRight - rimLeft) * t,
    y: rimY + 2,
  }));
  const midPoints = [0.06, 0.24, 0.42, 0.58, 0.76, 0.94].map((t) => ({
    x:
      rimLeft +
      6 +
      (rimRight - rimLeft - 12) * t +
      (t < 0.5 ? -bulge : bulge) * 0.75 +
      swayX * 0.5,
    y: rimY + 30,
  }));
  const botPoints = [0.1, 0.28, 0.45, 0.58, 0.76, 0.92].map((t) => ({
    x: netLeftBottom + (netRightBottom - netLeftBottom) * t,
    y: netBottomY,
  }));

  return (
    <g>
      {topPoints.map((tp, idx) => {
        const mpLeft = midPoints[Math.max(0, idx - 1)];
        const mpRight = midPoints[Math.min(midPoints.length - 1, idx)];
        const bpLeft = botPoints[Math.max(0, idx - 1)];
        const bpRight = botPoints[Math.min(botPoints.length - 1, idx)];
        return (
          <g
            key={idx}
            stroke={palette.border}
            strokeWidth={1.65}
            opacity={0.78}
            strokeLinecap="round"
          >
            <line x1={tp.x} y1={tp.y} x2={mpLeft.x} y2={mpLeft.y} />
            <line x1={tp.x} y1={tp.y} x2={mpRight.x} y2={mpRight.y} />
            <line x1={mpLeft.x} y1={mpLeft.y} x2={bpRight.x} y2={bpRight.y} />
            <line x1={mpRight.x} y1={mpRight.y} x2={bpLeft.x} y2={bpLeft.y} />
          </g>
        );
      })}
      <path
        d={`M ${netLeftBottom + 2} ${netBottomY} Q ${rimX + swayX} ${netBottomY + 5} ${netRightBottom - 2} ${netBottomY}`}
        fill="none"
        stroke={palette.border}
        strokeWidth={1.7}
        opacity={0.8}
      />
      <line
        x1={rimLeft - 2}
        y1={rimY}
        x2={rimRight + 2}
        y2={rimY}
        stroke="#EA580C"
        strokeWidth={6}
        strokeLinecap="round"
      />
      <line
        x1={rimLeft}
        y1={rimY - 1}
        x2={rimRight}
        y2={rimY - 1}
        stroke="#FB923C"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </g>
  );
};

type CharacterStyleId = BasketballContrastConfig['characterStyle'];

interface ArticulatedHandProps {
  wristX: number;
  wristY: number;
  pose: ShooterPose;
  fill: string;
  strokeColor: string;
  isBack?: boolean;
}

const ComicHand: React.FC<ArticulatedHandProps> = ({
  wristX,
  wristY,
  pose,
  fill,
  strokeColor,
  isBack = false,
}) => {
  if (pose.phase === 'release') {
    const angle = isBack ? -26 : -20;
    return (
      <g transform={`translate(${wristX}, ${wristY}) rotate(${angle})`}>
        <path
          d="M -2 -4 Q 7 -7 12 -1 Q 15 5 11 11 L 7 11 Q 8 6 5 4 Q 3 7 0 6 Q -4 3 -2 -4 Z"
          fill={fill}
          stroke={strokeColor}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      </g>
    );
  }
  if (pose.phase === 'lift') {
    return (
      <g transform={`translate(${wristX}, ${wristY}) rotate(-62)`}>
        <path
          d="M -4 -3 Q 3 -8 10 -3 Q 11 4 5 7 Q -2 6 -4 -3 Z"
          fill={fill}
          stroke={strokeColor}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      </g>
    );
  }
  return (
    <g transform={`translate(${wristX}, ${wristY}) rotate(-18)`}>
      <path
        d="M -3 -4 Q 5 -7 11 -1 Q 12 5 6 7 Q -1 6 -3 -4 Z"
        fill={fill}
        stroke={strokeColor}
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
    </g>
  );
};

interface SneakerProps {
  ankleX: number;
  ankleY: number;
  floorY: number;
  tiltDeg: number;
  accentColor: string;
  strokeColor: string;
  isBack?: boolean;
}

const CourtSneaker: React.FC<SneakerProps> = ({
  ankleX,
  ankleY,
  floorY,
  tiltDeg,
  accentColor,
  strokeColor,
  isBack = false,
}) => {
  const upperFill = isBack ? '#27272A' : '#18181B';
  const collarFill = isBack ? shadeHex(accentColor, 0.72) : accentColor;
  return (
    <g transform={`translate(${ankleX}, ${floorY}) rotate(${tiltDeg}) translate(0, ${-floorY})`}>
      <path
        d={`M -12 ${ankleY - 4} L 4 ${ankleY - 2} L 18 ${ankleY + 5} Q 25 ${floorY - 5} 21 ${floorY - 1} L -14 ${floorY - 1} Q -16 ${floorY - 7} -12 ${ankleY - 4} Z`}
        fill={upperFill}
        stroke={strokeColor}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <path
        d={`M -11 ${ankleY - 3} L 2 ${ankleY - 1} L 0 ${ankleY + 4} L -12 ${ankleY + 2} Z`}
        fill={collarFill}
      />
      <path
        d={`M -13 ${floorY - 4.2} L 21 ${floorY - 4.2} Q 22 ${floorY - 1} 19 ${floorY - 0.8} L -13 ${floorY - 0.8} Z`}
        fill="#F4F4F5"
        stroke={strokeColor}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </g>
  );
};

/**
 * Original 2D cel-shaded comic basketball character with sculpted anatomy and
 * 3 selectable character designs (`comic_athlete` / `panda_ball` / `hoodie_kid`).
 */
const IllustratedBasketballCharacter: React.FC<{
  x: number;
  floorY: number;
  pose: ShooterPose;
  characterStyle: CharacterStyleId;
  bodyColor: string;
  shortsColor: string;
  strokeColor?: string;
}> = ({
  x,
  floorY,
  pose,
  characterStyle,
  bodyColor,
  shortsColor,
  strokeColor = '#1C1917',
}) => {
  const darkBody = shadeHex(bodyColor, 0.76);
  const highlightBody = tintHex(bodyColor, 0.22);

  const liftAmount =
    pose.phase === 'crouch'
      ? 0
      : pose.phase === 'lift'
        ? 0.45 + pose.progress * 0.55
        : 1;
  const releaseAmount = pose.phase === 'release' ? 1 : 0;

  const hipDrop = (1 - liftAmount) * 15;
  const hipX = x - 2 + releaseAmount * 8;
  const hipY = floorY - 94 + hipDrop;

  const torsoLeanX = releaseAmount * 12 - (1 - liftAmount) * 2;
  const shoulderX = x + 6 + torsoLeanX;
  const shoulderY = floorY - 164 + hipDrop * 0.85 - releaseAmount * 12;

  const headX = shoulderX + (releaseAmount ? -1 : 4);
  const headY = shoulderY - 44;
  const headTiltDeg =
    pose.phase === 'crouch' ? -4 : pose.phase === 'lift' ? -6 : 2;

  const backAnkleX = x - 22 + releaseAmount * 4;
  const backAnkleY = floorY - 13 - releaseAmount * 3;
  const frontAnkleX = x + 20 + releaseAmount * 2;
  const frontAnkleY = floorY - 12 - releaseAmount * 1;

  const backKneeX =
    pose.phase === 'crouch'
      ? x + 4
      : pose.phase === 'lift'
        ? x + 2 + pose.progress * 2
        : x - 6;
  const backKneeY = floorY - 49 + hipDrop * 0.45;
  const frontKneeX =
    pose.phase === 'crouch'
      ? x + 30
      : pose.phase === 'lift'
        ? x + 26 - pose.progress * 2
        : x + 22;
  const frontKneeY = floorY - 50 + hipDrop * 0.45;

  let frontShoulderX = shoulderX - 3;
  let frontShoulderY = shoulderY + 12;
  let backShoulderX = shoulderX + 10;
  let backShoulderY = shoulderY + 8;

  let frontElbowX: number;
  let frontElbowY: number;
  let frontWristX: number;
  let frontWristY: number;
  let backElbowX: number;
  let backElbowY: number;
  let backWristX: number;
  let backWristY: number;

  if (pose.phase === 'release') {
    frontShoulderX = shoulderX - 1;
    frontShoulderY = shoulderY + 12;
    frontElbowX = shoulderX + 30;
    frontElbowY = shoulderY - 10;
    frontWristX = x + 77;
    frontWristY = floorY - 200;

    backShoulderX = shoulderX + 11;
    backShoulderY = shoulderY + 7;
    backElbowX = shoulderX + 36;
    backElbowY = shoulderY - 16;
    backWristX = x + 73;
    backWristY = floorY - 205;
  } else if (pose.phase === 'lift') {
    const p = pose.progress;
    frontElbowX = shoulderX + 24 + p * 8;
    frontElbowY = shoulderY + 4 - p * 12;
    frontWristX = shoulderX + 38 + p * 8;
    frontWristY = shoulderY - 22 - p * 14;

    backElbowX = shoulderX + 32 + p * 8;
    backElbowY = shoulderY - 4 - p * 10;
    backWristX = shoulderX + 44 + p * 8;
    backWristY = shoulderY - 27 - p * 14;
  } else {
    frontElbowX = shoulderX + 18;
    frontElbowY = shoulderY + 34;
    frontWristX = shoulderX + 48;
    frontWristY = shoulderY + 18;

    backElbowX = shoulderX + 29;
    backElbowY = shoulderY + 26;
    backWristX = shoulderX + 52;
    backWristY = shoulderY + 12;
  }

  const ballCenterX = (frontWristX + backWristX) * 0.5 + 11;
  const ballCenterY = (frontWristY + backWristY) * 0.5 - 5;

  const isPanda = characterStyle === 'panda_ball';
  const isHoodie = characterStyle === 'hoodie_kid';

  const legFrontColor = isPanda ? '#1F2024' : isHoodie ? '#F5D6BA' : bodyColor;
  const legBackColor = isPanda ? '#111214' : isHoodie ? '#E2BD9E' : darkBody;
  const armFrontColor = isPanda ? '#1F2024' : bodyColor;
  const armBackColor = isPanda ? '#111214' : darkBody;
  const handFrontColor = isPanda ? '#1F2024' : isHoodie ? '#FDE4CE' : bodyColor;
  const handBackColor = isPanda ? '#111214' : isHoodie ? '#E8C4A6' : darkBody;
  const sneakerAccent = bodyColor;

  const backThigh = segmentSilhouettePath(
    hipX - 10,
    hipY + 2,
    11,
    backKneeX,
    backKneeY,
    7.4,
    0.8,
    2.4
  );
  const backCalf = segmentSilhouettePath(
    backKneeX,
    backKneeY,
    7.2,
    backAnkleX,
    backAnkleY,
    4.6,
    3.2,
    0.4
  );
  const frontThigh = segmentSilhouettePath(
    hipX + 9,
    hipY + 2,
    11.5,
    frontKneeX,
    frontKneeY,
    7.8,
    0.8,
    2.8
  );
  const frontCalf = segmentSilhouettePath(
    frontKneeX,
    frontKneeY,
    7.5,
    frontAnkleX,
    frontAnkleY,
    4.8,
    3.5,
    0.4
  );

  const armR1 = isHoodie ? 10.6 : 8.6;
  const armR2 = isHoodie ? 8.8 : 6.4;
  const armR3 = isHoodie ? 7.6 : 4.5;

  const backUpperArm = segmentSilhouettePath(
    backShoulderX,
    backShoulderY,
    armR1,
    backElbowX,
    backElbowY,
    armR2,
    1.2,
    1.6
  );
  const backForearm = segmentSilhouettePath(
    backElbowX,
    backElbowY,
    armR2,
    backWristX,
    backWristY,
    armR3,
    1.6,
    1.2
  );
  const frontUpperArm = segmentSilhouettePath(
    frontShoulderX,
    frontShoulderY,
    armR1 + 0.4,
    frontElbowX,
    frontElbowY,
    armR2 + 0.2,
    1.4,
    1.8
  );
  const frontForearm = segmentSilhouettePath(
    frontElbowX,
    frontElbowY,
    armR2 + 0.2,
    frontWristX,
    frontWristY,
    armR3,
    1.8,
    1.2
  );

  const headbandTailSwing =
    pose.phase === 'crouch' ? 5 : pose.phase === 'lift' ? -4 : -10;

  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <ellipse
        cx={x + 2}
        cy={floorY + 1}
        rx={40}
        ry={4.8}
        fill="rgba(0,0,0,0.11)"
      />

      {/* BACK ARM */}
      <g stroke={strokeColor} strokeWidth={5} fill={strokeColor}>
        <path d={backUpperArm} />
        <path d={backForearm} />
      </g>
      <g fill={armBackColor} stroke="none">
        <path d={backUpperArm} />
        <path d={backForearm} />
      </g>
      <ComicHand
        wristX={backWristX}
        wristY={backWristY}
        pose={pose}
        fill={handBackColor}
        strokeColor={strokeColor}
        isBack
      />

      {/* BACK LEG + SNEAKER */}
      <g stroke={strokeColor} strokeWidth={5.2} fill={strokeColor}>
        <path d={backThigh} />
        <path d={backCalf} />
      </g>
      <g fill={legBackColor} stroke="none">
        <path d={backThigh} />
        <path d={backCalf} />
      </g>
      <CourtSneaker
        ankleX={backAnkleX}
        ankleY={backAnkleY}
        floorY={floorY}
        tiltDeg={pose.phase === 'release' ? 8 : 0}
        accentColor={sneakerAccent}
        strokeColor={strokeColor}
        isBack
      />

      {/* FRONT LEG + SNEAKER */}
      <g stroke={strokeColor} strokeWidth={5.2} fill={strokeColor}>
        <path d={frontThigh} />
        <path d={frontCalf} />
      </g>
      <g fill={legFrontColor} stroke="none">
        <path d={frontThigh} />
        <path d={frontCalf} />
      </g>
      <CourtSneaker
        ankleX={frontAnkleX}
        ankleY={frontAnkleY}
        floorY={floorY}
        tiltDeg={pose.phase === 'release' ? 5 : 0}
        accentColor={sneakerAccent}
        strokeColor={strokeColor}
      />

      {/* TAILORED ATHLETIC SHORTS */}
      <path
        d={`M ${hipX - 19} ${hipY - 28} L ${hipX + 20} ${hipY - 28} L ${hipX + 27} ${hipY + 13} Q ${hipX + 16} ${hipY + 16} ${hipX + 3} ${hipY + 13} L ${hipX - 1} ${hipY + 2} L ${hipX - 5} ${hipY + 13} Q ${hipX - 16} ${hipY + 15} ${hipX - 25} ${hipY + 12} Z`}
        fill={shortsColor}
        stroke={strokeColor}
        strokeWidth={2.8}
      />
      <line
        x1={hipX - 11}
        y1={hipY - 24}
        x2={hipX - 15}
        y2={hipY + 10}
        stroke={isHoodie ? 'rgba(255,255,255,0.22)' : bodyColor}
        strokeWidth={2.2}
        opacity={0.75}
      />

      {/* TORSO & NECK */}
      {isHoodie ? (
        <>
          <path
            d={`M ${shoulderX - 6} ${shoulderY - 4} L ${headX - 6} ${headY + 14} L ${headX + 7} ${headY + 14} L ${shoulderX + 8} ${shoulderY - 3} Z`}
            fill="#FDE4CE"
            stroke={strokeColor}
            strokeWidth={2.5}
          />
          <path
            d={`M ${shoulderX - 21} ${shoulderY} Q ${shoulderX + 2} ${shoulderY - 12} ${shoulderX + 22} ${shoulderY + 2} L ${hipX + 22} ${hipY - 24} Q ${hipX + 2} ${hipY - 21} ${hipX - 22} ${hipY - 25} Z`}
            fill={bodyColor}
            stroke={strokeColor}
            strokeWidth={2.8}
          />
          <path
            d={`M ${hipX - 11} ${hipY - 40} L ${hipX + 14} ${hipY - 40} L ${hipX + 18} ${hipY - 25} L ${hipX - 14} ${hipY - 25} Z`}
            fill={darkBody}
            stroke={strokeColor}
            strokeWidth={2}
            opacity={0.72}
          />
          <path
            d={`M ${shoulderX - 19} ${shoulderY - 2} Q ${shoulderX - 26} ${shoulderY - 16} ${shoulderX - 8} ${shoulderY - 18} Q ${shoulderX + 8} ${shoulderY - 12} ${shoulderX + 14} ${shoulderY + 2} Q ${shoulderX - 4} ${shoulderY + 6} ${shoulderX - 19} ${shoulderY - 2} Z`}
            fill={darkBody}
            stroke={strokeColor}
            strokeWidth={2.4}
          />
        </>
      ) : (
        <>
          <path
            d={`M ${shoulderX - 6} ${shoulderY - 5} L ${headX - 5} ${headY + 14} L ${headX + 7} ${headY + 14} L ${shoulderX + 8} ${shoulderY - 4} Z`}
            fill={isPanda ? '#FAF9F6' : bodyColor}
            stroke={strokeColor}
            strokeWidth={2.5}
          />
          <path
            d={`M ${shoulderX - 19} ${shoulderY - 2} Q ${shoulderX + 2} ${shoulderY - 11} ${shoulderX + 20} ${shoulderY + 1} L ${hipX + 19} ${hipY - 26} L ${hipX - 18} ${hipY - 26} Z`}
            fill={bodyColor}
            stroke={strokeColor}
            strokeWidth={2.8}
          />
          <path
            d={`M ${shoulderX + 11} ${shoulderY + 4} L ${hipX + 14} ${hipY - 30} L ${hipX + 16} ${hipY - 30} L ${shoulderX + 16} ${shoulderY + 4} Z`}
            fill={highlightBody}
            opacity={0.7}
          />
          {isPanda ? (
            <>
              <path
                d={`M ${shoulderX - 6} ${shoulderY - 5} L ${shoulderX + 5} ${shoulderY + 8} L ${shoulderX + 15} ${shoulderY - 2}`}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={3}
              />
              <path
                d={`M ${shoulderX - 6} ${shoulderY - 5} L ${shoulderX + 5} ${shoulderY + 8} L ${shoulderX + 15} ${shoulderY - 2}`}
                fill="none"
                stroke={strokeColor}
                strokeWidth={1.8}
              />
            </>
          ) : (
            <path
              d={`M ${shoulderX - 6} ${shoulderY + 20} Q ${shoulderX + 6} ${shoulderY + 24} ${shoulderX + 15} ${shoulderY + 18}`}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2}
              opacity={0.42}
            />
          )}
        </>
      )}

      {/* BALL HELD IN HANDS (during crouch/lift) */}
      {pose.holdBall ? (
        <BasketballSvgGroup
          cx={ballCenterX}
          cy={ballCenterY}
          r={12}
          rotationDeg={pose.phase === 'lift' ? 28 : 12}
          strokeWidth={1.9}
        />
      ) : null}

      {/* HEAD ILLUSTRATION */}
      <g transform={`translate(${headX}, ${headY}) rotate(${headTiltDeg})`}>
        {isPanda ? (
          <>
            <circle
              cx={11}
              cy={-20}
              r={8.5}
              fill="#18181B"
              stroke={strokeColor}
              strokeWidth={2.4}
            />
            <circle
              cx={-14}
              cy={-18}
              r={9.8}
              fill="#18181B"
              stroke={strokeColor}
              strokeWidth={2.5}
            />
            <path
              d="M -21 -2 Q -22 -22 0 -23 Q 21 -22 23 -3 Q 24 16 14 20 Q 0 23 -13 19 Q -21 15 -21 -2 Z"
              fill="#FAF9F6"
              stroke={strokeColor}
              strokeWidth={2.8}
            />
            <path
              d="M -18 6 Q -12 19 6 19 Q -4 16 -13 6 Z"
              fill="rgba(0,0,0,0.07)"
            />
            <ellipse
              cx={11}
              cy={-3}
              rx={7.2}
              ry={9.2}
              transform="rotate(-14 11 -3)"
              fill="#18181B"
            />
            <ellipse cx={12.5} cy={-4} rx={3.2} ry={4.2} fill="#FFFFFF" />
            <circle cx={14} cy={-4} r={1.8} fill="#18181B" />
            <circle cx={14.5} cy={-5.2} r={0.7} fill="#FFFFFF" />
            <ellipse cx={21.5} cy={3} rx={3.2} ry={2.2} fill="#18181B" />
            <path
              d="M 13 9 Q 18 11 21 8"
              fill="none"
              stroke={strokeColor}
              strokeWidth={2}
            />
            <ellipse
              cx={4}
              cy={7}
              rx={3.5}
              ry={2}
              fill={bodyColor}
              opacity={0.35}
            />
          </>
        ) : isHoodie ? (
          <>
            <path
              d="M -19 -2 Q -20 -22 1 -22 Q 20 -21 21 -3 Q 22 14 14 19 Q 2 23 -12 18 Q -19 14 -19 -2 Z"
              fill="#FDE4CE"
              stroke={strokeColor}
              strokeWidth={2.6}
            />
            <path
              d="M -18 4 Q -22 -4 -17 -10 Q -8 -16 14 -14 Q 18 -18 16 -22 L -18 -16 Z"
              fill="#18181B"
            />
            <path
              d="M -19 -8 Q -18 -24 2 -24 Q 20 -23 20 -8 Z"
              fill={bodyColor}
              stroke={strokeColor}
              strokeWidth={2.5}
            />
            <path
              d="M -16 -9 Q -30 -10 -34 -5 Q -26 -3 -16 -5 Z"
              fill="#18181B"
              stroke={strokeColor}
              strokeWidth={2.2}
            />
            <line
              x1={7}
              y1={-7}
              x2={17}
              y2={-4}
              stroke={strokeColor}
              strokeWidth={2.4}
            />
            <ellipse
              cx={13}
              cy={-1}
              rx={3.4}
              ry={4.3}
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={1.6}
            />
            <circle cx={14.5} cy={-1} r={1.8} fill="#18181B" />
            <circle cx={15} cy={-2.2} r={0.65} fill="#FFFFFF" />
            <path
              d="M -5 0 Q -9 -1 -8 5 Q -6 8 -3 5"
              fill="#FDE4CE"
              stroke={strokeColor}
              strokeWidth={2}
            />
            <path
              d="M 10 10 Q 15 11 18 9"
              fill="none"
              stroke={strokeColor}
              strokeWidth={1.8}
            />
          </>
        ) : (
          <>
            <path
              d={`M -19 -8 Q -28 ${-10 + headbandTailSwing * 0.4} -35 ${-5 + headbandTailSwing} L -31 ${-1 + headbandTailSwing} Q -25 -5 -19 -4 Z`}
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={2.2}
            />
            <path
              d={`M -18 -4 Q -26 ${-2 + headbandTailSwing * 0.3} -31 ${3 + headbandTailSwing * 0.7} L -26 ${5 + headbandTailSwing * 0.7} Q -22 1 -18 -1 Z`}
              fill="#E7E5E4"
              stroke={strokeColor}
              strokeWidth={2.1}
            />
            <path
              d="M -19 -2 Q -20 -22 1 -22 Q 20 -21 21 -3 Q 22 14 14 19 Q 2 23 -12 18 Q -19 14 -19 -2 Z"
              fill={bodyColor}
              stroke={strokeColor}
              strokeWidth={2.7}
            />
            <path
              d="M -17 4 Q -13 18 5 19 Q -5 16 -12 5 Z"
              fill={darkBody}
              opacity={0.45}
            />
            <path
              d="M -19 -11 Q 1 -13 20 -10 L 20 -4 Q 1 -7 -19 -5 Z"
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={2.2}
            />
            <line
              x1={7}
              y1={-2}
              x2={18}
              y2={0}
              stroke={strokeColor}
              strokeWidth={2.4}
            />
            <ellipse
              cx={13}
              cy={3.2}
              rx={3.5}
              ry={4.3}
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={1.6}
            />
            <circle cx={14.8} cy={3.2} r={1.85} fill="#18181B" />
            <circle cx={15.2} cy={2} r={0.7} fill="#FFFFFF" />
            <path
              d="M -4 2 Q -8 1 -7 7 Q -5 10 -2 7"
              fill={bodyColor}
              stroke={strokeColor}
              strokeWidth={2}
            />
          </>
        )}
      </g>

      {/* FRONT ARM */}
      <g stroke={strokeColor} strokeWidth={5.2} fill={strokeColor}>
        <path d={frontUpperArm} />
        <path d={frontForearm} />
      </g>
      <g fill={armFrontColor} stroke="none">
        <path d={frontUpperArm} />
        <path d={frontForearm} />
      </g>
      {isHoodie ? (
        <circle
          cx={frontWristX}
          cy={frontWristY}
          r={6.6}
          fill={darkBody}
          stroke={strokeColor}
          strokeWidth={2.2}
        />
      ) : null}
      <ComicHand
        wristX={frontWristX}
        wristY={frontWristY}
        pose={pose}
        fill={handFrontColor}
        strokeColor={strokeColor}
      />
    </g>
  );
};

interface PanelRenderProps {
  panel: 'top' | 'bottom';
  panelWidth: number;
  panelHeight: number;
  floorY: number;
  rimY: number;
  label: string;
  badgeText: string;
  showBadge: boolean;
  topLeftSubText?: string;
  arcCaptionText?: string;
  showDottedArc?: boolean;
  dottedArcProgress?: number;
  backBalls?: Array<{ cx: number; cy: number; r: number; rot: number }>;
  settledBalls: Array<{ cx: number; cy: number; r: number; rot: number }>;
  trajectoryOverlay?: {
    failedArcs: Array<FailedArcItem & { effectiveOpacity: number }>;
    heroArcD: string;
    heroArcProgress: number;
    isDarkTheme: boolean;
  };
  activeBallPositions: Array<{
    id: number;
    x: number;
    y: number;
    scale: number;
    rotationDeg: number;
    inNet: boolean;
  }>;
  frame: number;
  schedule: ShotEvent[];
  palette: ThemePalette;
  characterStyle: CharacterStyleId;
  bodyColor: string;
  shortsColor: string;
  scale?: number;
}

const ContrastPanel: React.FC<PanelRenderProps> = ({
  panel,
  panelWidth,
  panelHeight,
  floorY,
  rimY,
  label,
  badgeText,
  showBadge,
  topLeftSubText,
  arcCaptionText,
  showDottedArc,
  dottedArcProgress = 1,
  backBalls = [],
  settledBalls,
  trajectoryOverlay,
  activeBallPositions,
  frame,
  schedule,
  palette,
  characterStyle,
  bodyColor,
  shortsColor,
  scale = 1,
}) => {
  const pose = getShooterPoseAtFrame(frame, panel, schedule);
  const swishProgress = getNetSwishAtFrame(frame, panel, schedule);

  const startX = RC_SHOOTER_X + 86;
  const startY = floorY - 200;
  const ctrlX = (startX + RC_RIM_X) * 0.5;
  const ctrlY = 2 * 82 - 0.5 * (startY + rimY);
  const arcD = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${RC_RIM_X} ${rimY}`;

  const inFrontOfNetBalls = activeBallPositions.filter((b) => !b.inNet);
  const insideNetBalls = activeBallPositions.filter((b) => b.inNet);

  return (
    <div
      style={{
        position: 'relative',
        width: Math.round(panelWidth * scale),
        height: Math.round(panelHeight * scale),
        backgroundColor: palette.panelBg,
        border: `2.2px solid ${palette.border}`,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: panelWidth,
          height: panelHeight,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
      >
        <svg
          width={panelWidth}
          height={panelHeight}
          viewBox={`0 0 ${panelWidth} ${panelHeight}`}
          style={{ display: 'block', position: 'relative', zIndex: 1 }}
        >
          {showDottedArc && dottedArcProgress > 0 ? (
            <path
              d={arcD}
              fill="none"
              stroke={palette.dashedArc}
              strokeWidth={2.5}
              strokeDasharray="8 9"
              strokeLinecap="round"
              pathLength={1000}
              strokeDashoffset={Math.round((1 - dottedArcProgress) * 1000)}
              opacity={0.9}
            />
          ) : null}

          {/* Layout B: Layered Failed Shot Trajectories in background sky */}
          {trajectoryOverlay
            ? trajectoryOverlay.failedArcs.map((arc) => {
                const warmStroke = trajectoryOverlay.isDarkTheme ? '#FB923C' : '#D97736';
                const coolStroke = trajectoryOverlay.isDarkTheme ? '#A1A1AA' : '#78716C';
                const stroke = arc.colorTone === 'warm' ? warmStroke : coolStroke;
                return (
                  <g key={arc.id}>
                    <path
                      d={arc.d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={arc.strokeWidth}
                      opacity={arc.effectiveOpacity}
                      strokeLinecap="round"
                    />
                    {arc.reboundD ? (
                      <path
                        d={arc.reboundD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.0}
                        strokeDasharray="4 5"
                        opacity={arc.effectiveOpacity * 0.68}
                        strokeLinecap="round"
                      />
                    ) : null}
                  </g>
                );
              })
            : null}

          <BasketballHoopSvg
            rimX={RC_RIM_X}
            rimY={rimY}
            floorY={floorY}
            swishProgress={swishProgress}
            palette={palette}
            renderMode="back"
          />

          {/* Layout A: Background depth layer balls */}
          {backBalls.map((b, idx) => (
            <BasketballSvgGroup
              key={`bg-${idx}`}
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              rotationDeg={b.rot}
              muted
            />
          ))}

          {/* Foreground drift balls (Layout A) or scattered loose floor balls (Layout B / Top) */}
          {settledBalls.map((b, idx) => (
            <BasketballSvgGroup
              key={`fg-${idx}`}
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              rotationDeg={b.rot}
              strokeWidth={1.55}
            />
          ))}

          {/* Layout B: Bright Emerald Breakthrough Arc with subtle panel-bg halo */}
          {trajectoryOverlay && trajectoryOverlay.heroArcProgress > 0 ? (
            <g>
              <path
                d={trajectoryOverlay.heroArcD}
                fill="none"
                stroke={palette.panelBg}
                strokeWidth={8.5}
                strokeLinecap="round"
                pathLength={1000}
                strokeDashoffset={Math.round((1 - trajectoryOverlay.heroArcProgress) * 1000)}
                opacity={0.92}
              />
              <path
                d={trajectoryOverlay.heroArcD}
                fill="none"
                stroke={palette.success}
                strokeWidth={3.8}
                strokeLinecap="round"
                pathLength={1000}
                strokeDashoffset={Math.round((1 - trajectoryOverlay.heroArcProgress) * 1000)}
              />
            </g>
          ) : null}

          {/* Sculpted 2D Comic Shooter Character */}
          <IllustratedBasketballCharacter
            x={RC_SHOOTER_X}
            floorY={floorY}
            pose={pose}
            characterStyle={characterStyle}
            bodyColor={bodyColor}
            shortsColor={shortsColor}
            strokeColor="#1C1917"
          />

          {insideNetBalls.map((b) => (
            <g
              key={b.id}
              transform={`translate(${b.x}, ${b.y}) scale(${b.scale})`}
            >
              <BasketballSvgGroup
                cx={0}
                cy={0}
                r={12}
                rotationDeg={b.rotationDeg}
                strokeWidth={1.9}
              />
            </g>
          ))}

          <BasketballHoopSvg
            rimX={RC_RIM_X}
            rimY={rimY}
            floorY={floorY}
            swishProgress={swishProgress}
            palette={palette}
            renderMode="front"
          />

          {inFrontOfNetBalls.map((b) => (
            <g
              key={b.id}
              transform={`translate(${b.x}, ${b.y}) scale(${b.scale})`}
            >
              <BasketballSvgGroup
                cx={0}
                cy={0}
                r={12}
                rotationDeg={b.rotationDeg}
                strokeWidth={1.9}
              />
            </g>
          ))}
        </svg>

        {/* Top-left Panel Title + Counter */}
        <div
          style={{
            position: 'absolute',
            left: 34,
            top: 26,
            zIndex: 3,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: 40,
              fontWeight: 900,
              color: palette.ink,
              lineHeight: 1.15,
              letterSpacing: '-0.01em',
            }}
          >
            {label}
          </div>
          {topLeftSubText ? (
            <div
              style={{
                marginTop: 10,
                fontFamily: FONT_FAMILY,
                fontSize: 35,
                fontWeight: 800,
                color: palette.ink,
                lineHeight: 1.15,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {topLeftSubText}
            </div>
          ) : null}
        </div>

        {/* Success Feedback ("就进了" / "进了") positioned cleanly above backboard */}
        {showBadge && badgeText ? (
          <div
            style={{
              position: 'absolute',
              left: trajectoryOverlay
                ? RC_RIM_X - 42
                : panel === 'bottom'
                  ? RC_RIM_X - 58
                  : RC_RIM_X - 102,
              top: trajectoryOverlay
                ? rimY - 170
                : panel === 'bottom'
                  ? rimY - 156
                  : rimY - 144,
              zIndex: 3,
              fontFamily: FONT_FAMILY,
              fontSize: 38,
              fontWeight: 900,
              color: palette.success,
              letterSpacing: '0.01em',
            }}
          >
            {badgeText}
          </div>
        ) : null}

        {/* Top Panel Count Label ("1 次出手") under dotted arc */}
        {arcCaptionText ? (
          <div
            style={{
              position: 'absolute',
              left: 492,
              top: floorY - 102,
              zIndex: 3,
              fontFamily: FONT_FAMILY,
              fontSize: 36,
              fontWeight: 800,
              color: palette.ink,
            }}
          >
            {arcCaptionText}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/**
 * Computes static & animated snapshot elements for both `trajectory_web` and `court_drift`.
 */
function useComputedFrameState(
  frame: number,
  cfg: BasketballContrastConfig,
  visualLayout: RealityContrastVisualLayout,
  courtDrift: CourtDriftData,
  webData: TrajectoryWebData,
  schedule: ShotEvent[],
  isStaticCover: boolean = false
) {
  const topShot = schedule[0];
  const topDottedProgress = interpolate(
    frame,
    [RC_TOP_LAUNCH_FRAME, RC_TOP_MAKE_FRAME],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const topSettled =
    frame > topShot.endFrame
      ? [{ cx: RC_RIM_X, cy: RC_TOP_FLOOR_Y - 11, r: 11, rot: 45 }]
      : [];
  const topBall = evaluateShotBallPosition(topShot, frame);
  const topActiveBalls = topBall ? [{ id: topShot.id, ...topBall }] : [];
  const showTopBadge = frame >= RC_TOP_MAKE_FRAME;
  const showTopCount = frame >= 50;

  const targetMisses = Math.max(10, cfg.bottomTargetCount || 1000);
  const currentMisses = getMissCountAtFrame(frame, targetMisses);

  let bottomBackBalls: Array<{ cx: number; cy: number; r: number; rot: number }> = [];
  let bottomSettledBalls: Array<{ cx: number; cy: number; r: number; rot: number }> = [];
  let trajectoryOverlay: PanelRenderProps['trajectoryOverlay'];

  const finalShot = schedule[schedule.length - 1];

  if (visualLayout === 'trajectory_web') {
    const visibleArcs = webData.failedArcs
      .filter((arc) => arc.appearFrame <= frame)
      .map((arc) => ({
        ...arc,
        effectiveOpacity:
          arc.opacity *
          interpolate(
            frame,
            [arc.appearFrame, arc.appearFrame + 4],
            [0.25, 1],
            { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
          ),
      }));
    const heroArcProgress = interpolate(
      frame,
      [RC_FINAL_LAUNCH_FRAME, RC_FINAL_MAKE_FRAME],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );
    trajectoryOverlay = {
      failedArcs: visibleArcs,
      heroArcD: webData.heroArcD,
      heroArcProgress,
      isDarkTheme: cfg.theme === 'dark',
    };
    bottomSettledBalls = webData.looseBalls
      .filter((b) => b.appearFrame <= frame)
      .map((b) => ({
        cx: b.x,
        cy: b.y,
        r: b.radius,
        rot: b.rotationDeg,
      }));
    if (frame > finalShot.endFrame) {
      bottomSettledBalls.push({
        cx: RC_RIM_X,
        cy: RC_BOTTOM_FLOOR_Y - 10,
        r: 10.5,
        rot: 110,
      });
    }
  } else {
    const { visibleBack, visibleFront } = getVisibleCourtDrift(
      frame,
      courtDrift,
      targetMisses
    );
    bottomBackBalls = visibleBack.map((b) => ({
      cx: b.x,
      cy: b.y,
      r: b.radius,
      rot: b.rotationDeg,
    }));
    bottomSettledBalls = visibleFront.map((b) => ({
      cx: b.x,
      cy: b.y,
      r: b.radius,
      rot: b.rotationDeg,
    }));
    if (frame > finalShot.endFrame && !isStaticCover) {
      bottomSettledBalls.push({
        cx: RC_RIM_X,
        cy: RC_BOTTOM_FLOOR_Y - 82,
        r: 10.5,
        rot: 110,
      });
    }
  }

  const bottomShots = schedule.slice(1);
  const bottomActiveBalls: Array<{
    id: number;
    x: number;
    y: number;
    scale: number;
    rotationDeg: number;
    inNet: boolean;
  }> = [];

  let showMidMakeBadge = false;
  for (const s of bottomShots) {
    const pos = evaluateShotBallPosition(s, frame);
    if (pos) {
      bottomActiveBalls.push({ id: s.id, ...pos });
    }
    if (
      s.isMake &&
      s.hitFrame < RC_FINAL_MAKE_FRAME &&
      frame >= s.hitFrame &&
      frame <= s.hitFrame + 24
    ) {
      showMidMakeBadge = true;
    }
  }

  if (isStaticCover && visualLayout === 'court_drift') {
    bottomActiveBalls.push({
      id: 9999,
      x: RC_RIM_X,
      y: RC_BOTTOM_RIM_Y + 34,
      scale: 0.96,
      rotationDeg: 45,
      inNet: true,
    });
  }

  const showFinalMakeBadge = frame >= RC_FINAL_MAKE_FRAME;
  const bottomCounterText =
    currentMisses > 0
      ? `${cfg.bottomMissPrefix}${cfg.bottomMissPrefix.endsWith(' ') ? '' : ' '}${formatCounterNumber(currentMisses)}${cfg.bottomUnit ? ` ${cfg.bottomUnit}` : ''}`
      : '';

  return {
    topDottedProgress,
    topSettled,
    topActiveBalls,
    showTopBadge,
    showTopCount,
    bottomBackBalls,
    bottomSettledBalls,
    trajectoryOverlay,
    bottomActiveBalls,
    showBottomBadge: showMidMakeBadge || showFinalMakeBadge,
    bottomCounterText,
  };
}

export const RealityContrastVideo: React.FC<{
  config?: Partial<BasketballContrastConfig>;
}> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cfg = resolveConfig(config);
  const palette = getPalette(cfg.theme);
  const visualLayout: RealityContrastVisualLayout =
    cfg.visualLayout === 'court_drift' ? 'court_drift' : 'trajectory_web';

  const courtDrift = useMemo(() => buildCourtDriftBalls(RC_BOTTOM_FLOOR_Y), []);
  const webData = useMemo(
    () => buildTrajectoryWebData(RC_BOTTOM_FLOOR_Y, RC_BOTTOM_RIM_Y),
    []
  );
  const schedule = useMemo(
    () =>
      buildRealityContrastSchedule(cfg.bottomTargetCount || 1000, visualLayout),
    [cfg.bottomTargetCount, visualLayout]
  );

  const state = useComputedFrameState(
    frame,
    cfg,
    visualLayout,
    courtDrift,
    webData,
    schedule,
    false
  );

  const headerAvatarSrc = cfg.creatorAvatarAsset
    ? resolveMediaSrc(cfg.creatorAvatarAsset)
    : null;
  const trimmedBrand = (cfg.brandName || '').trim();
  const showBrandHeader = Boolean(headerAvatarSrc || trimmedBrand);
  const charStyle: CharacterStyleId = cfg.characterStyle || 'comic_athlete';

  const punchlineSpring = spring({
    frame: Math.max(0, frame - RC_PUNCHLINE_FRAME),
    fps,
    config: { damping: 16, stiffness: 170, mass: 0.9 },
  });
  const showPunchline = frame >= RC_PUNCHLINE_FRAME;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.canvasBg,
        fontFamily: FONT_FAMILY,
        overflow: 'hidden',
      }}
    >
      {/* Frame-locked Piano + Shot SFX Audio */}
      {cfg.audioAsset && cfg.enableAudio !== false ? (
        <Audio src={resolveMediaSrc(cfg.audioAsset)} volume={1} />
      ) : null}

      {/* Top Creator Brand Header (shown only when brand name or avatar is provided) */}
      {showBrandHeader ? (
        <div
          style={{
            position: 'absolute',
            left: 104,
            top: 148,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          {headerAvatarSrc ? (
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                overflow: 'hidden',
                border: `2.5px solid ${palette.border}`,
                backgroundColor: cfg.characterBodyColor,
                flexShrink: 0,
              }}
            >
              <Img
                src={headerAvatarSrc}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: '50% 50%',
                }}
              />
            </div>
          ) : (
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                backgroundColor: cfg.characterBodyColor,
                border: `2.5px solid ${palette.border}`,
                flexShrink: 0,
              }}
            />
          )}
          {trimmedBrand ? (
            <div
              style={{
                fontSize: 34,
                fontWeight: 900,
                color: palette.ink,
                letterSpacing: '-0.02em',
              }}
            >
              {trimmedBrand}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Centered Big Title */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          top: 242,
          textAlign: 'center',
          fontSize: cfg.mainTitle.length > 9 ? 58 : 72,
          fontWeight: 900,
          color: palette.ink,
          lineHeight: 1.15,
          letterSpacing: '-0.015em',
        }}
      >
        {cfg.mainTitle}
      </div>

      {/* Top Panel ("Imagine") */}
      <div style={{ position: 'absolute', left: 104, top: 368 }}>
        <ContrastPanel
          panel="top"
          panelWidth={RC_PANEL_WIDTH}
          panelHeight={RC_TOP_PANEL_HEIGHT}
          floorY={RC_TOP_FLOOR_Y}
          rimY={RC_TOP_RIM_Y}
          label={cfg.topLabel}
          badgeText={cfg.topResultBadge}
          showBadge={state.showTopBadge}
          arcCaptionText={state.showTopCount ? cfg.topCountText : undefined}
          showDottedArc
          dottedArcProgress={state.topDottedProgress}
          settledBalls={state.topSettled}
          activeBallPositions={state.topActiveBalls}
          frame={frame}
          schedule={schedule}
          palette={palette}
          characterStyle={charStyle}
          bodyColor={cfg.characterBodyColor}
          shortsColor={cfg.characterShortsColor}
        />
      </div>

      {/* Bottom Panel ("Reality") */}
      <div style={{ position: 'absolute', left: 104, top: 916 }}>
        <ContrastPanel
          panel="bottom"
          panelWidth={RC_PANEL_WIDTH}
          panelHeight={RC_BOTTOM_PANEL_HEIGHT}
          floorY={RC_BOTTOM_FLOOR_Y}
          rimY={RC_BOTTOM_RIM_Y}
          label={cfg.bottomLabel}
          badgeText={cfg.bottomResultBadge}
          showBadge={state.showBottomBadge}
          topLeftSubText={state.bottomCounterText}
          backBalls={state.bottomBackBalls}
          settledBalls={state.bottomSettledBalls}
          trajectoryOverlay={state.trajectoryOverlay}
          activeBallPositions={state.bottomActiveBalls}
          frame={frame}
          schedule={schedule}
          palette={palette}
          characterStyle={charStyle}
          bodyColor={cfg.characterBodyColor}
          shortsColor={cfg.characterShortsColor}
        />
      </div>

      {/* Ending Punchline ("继续投。") */}
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          top: 1492,
          textAlign: 'center',
          fontSize: 78,
          fontWeight: 900,
          color: palette.ink,
          lineHeight: 1.15,
          opacity: showPunchline ? punchlineSpring : 0,
          transform: `translateY(${showPunchline ? Math.round((1 - punchlineSpring) * 18) : 18}px)`,
        }}
      >
        {cfg.endingPunchline}
      </div>

      {/* Permanent Narrative Disclaimer */}
      {cfg.footerDisclaimer ? (
        <div
          style={{
            position: 'absolute',
            left: 80,
            right: 80,
            top: 1620,
            textAlign: 'center',
            fontSize: 25,
            fontWeight: 500,
            color: palette.subInk,
            letterSpacing: '0.02em',
          }}
        >
          {cfg.footerDisclaimer}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * 3:4 (1080x1440) High-CTR Cover Poster showing the iconic climax frame:
 * 1 clean make on top vs trajectory web + 1,000 misses + punchline at bottom.
 */
export const RealityContrastCover: React.FC<{
  config?: Partial<BasketballContrastConfig>;
}> = ({ config }) => {
  const cfg = resolveConfig(config);
  const palette = getPalette(cfg.theme);
  const visualLayout: RealityContrastVisualLayout =
    cfg.visualLayout === 'court_drift' ? 'court_drift' : 'trajectory_web';

  const courtDrift = useMemo(() => buildCourtDriftBalls(RC_BOTTOM_FLOOR_Y), []);
  const webData = useMemo(
    () => buildTrajectoryWebData(RC_BOTTOM_FLOOR_Y, RC_BOTTOM_RIM_Y),
    []
  );
  const schedule = useMemo(
    () =>
      buildRealityContrastSchedule(cfg.bottomTargetCount || 1000, visualLayout),
    [cfg.bottomTargetCount, visualLayout]
  );

  const climaxFrame = Math.min(RC_TOTAL_FRAMES - 12, 462);
  const state = useComputedFrameState(
    climaxFrame,
    cfg,
    visualLayout,
    courtDrift,
    webData,
    schedule,
    true
  );

  const headerAvatarSrc = cfg.creatorAvatarAsset
    ? resolveMediaSrc(cfg.creatorAvatarAsset)
    : null;
  const trimmedBrand = (cfg.brandName || '').trim();
  const showBrandHeader = Boolean(headerAvatarSrc || trimmedBrand);
  const charStyle: CharacterStyleId = cfg.characterStyle || 'comic_athlete';

  const panelScale = 0.89;
  const scaledW = Math.round(RC_PANEL_WIDTH * panelScale);
  const leftOffset = Math.round((1080 - scaledW) * 0.5);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.canvasBg,
        fontFamily: FONT_FAMILY,
        overflow: 'hidden',
      }}
    >
      {/* Top Creator Brand Header (shown only when brand name or avatar is provided) */}
      {showBrandHeader ? (
        <div
          style={{
            position: 'absolute',
            left: leftOffset,
            top: 56,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          {headerAvatarSrc ? (
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                overflow: 'hidden',
                border: `2.5px solid ${palette.border}`,
                backgroundColor: cfg.characterBodyColor,
                flexShrink: 0,
              }}
            >
              <Img
                src={headerAvatarSrc}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: '50% 50%',
                }}
              />
            </div>
          ) : (
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                backgroundColor: cfg.characterBodyColor,
                border: `2.5px solid ${palette.border}`,
                flexShrink: 0,
              }}
            />
          )}
          {trimmedBrand ? (
            <div
              style={{
                fontSize: 32,
                fontWeight: 900,
                color: palette.ink,
              }}
            >
              {trimmedBrand}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Main Headline */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          top: 122,
          textAlign: 'center',
          fontSize: cfg.mainTitle.length > 9 ? 54 : 66,
          fontWeight: 900,
          color: palette.ink,
          lineHeight: 1.15,
        }}
      >
        {cfg.mainTitle}
      </div>

      {/* Top Panel ("Imagine") */}
      <div style={{ position: 'absolute', left: leftOffset, top: 224 }}>
        <ContrastPanel
          panel="top"
          panelWidth={RC_PANEL_WIDTH}
          panelHeight={RC_TOP_PANEL_HEIGHT}
          floorY={RC_TOP_FLOOR_Y}
          rimY={RC_TOP_RIM_Y}
          label={cfg.topLabel}
          badgeText={cfg.topResultBadge}
          showBadge={state.showTopBadge}
          arcCaptionText={cfg.topCountText}
          showDottedArc
          dottedArcProgress={1}
          settledBalls={state.topSettled}
          activeBallPositions={[]}
          frame={climaxFrame}
          schedule={schedule}
          palette={palette}
          characterStyle={charStyle}
          bodyColor={cfg.characterBodyColor}
          shortsColor={cfg.characterShortsColor}
          scale={panelScale}
        />
      </div>

      {/* Bottom Panel ("Reality") */}
      <div style={{ position: 'absolute', left: leftOffset, top: 700 }}>
        <ContrastPanel
          panel="bottom"
          panelWidth={RC_PANEL_WIDTH}
          panelHeight={RC_BOTTOM_PANEL_HEIGHT}
          floorY={RC_BOTTOM_FLOOR_Y}
          rimY={RC_BOTTOM_RIM_Y}
          label={cfg.bottomLabel}
          badgeText={cfg.bottomResultBadge}
          showBadge
          topLeftSubText={state.bottomCounterText}
          backBalls={state.bottomBackBalls}
          settledBalls={state.bottomSettledBalls}
          trajectoryOverlay={state.trajectoryOverlay}
          activeBallPositions={state.bottomActiveBalls}
          frame={climaxFrame}
          schedule={schedule}
          palette={palette}
          characterStyle={charStyle}
          bodyColor={cfg.characterBodyColor}
          shortsColor={cfg.characterShortsColor}
          scale={panelScale}
        />
      </div>

      {/* Punchline */}
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          top: 1216,
          textAlign: 'center',
          fontSize: 70,
          fontWeight: 900,
          color: palette.ink,
        }}
      >
        {cfg.endingPunchline}
      </div>

      {cfg.footerDisclaimer ? (
        <div
          style={{
            position: 'absolute',
            left: 80,
            right: 80,
            top: 1326,
            textAlign: 'center',
            fontSize: 23,
            fontWeight: 500,
            color: palette.subInk,
          }}
        >
          {cfg.footerDisclaimer}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildRealityContrastSchedule,
  RC_FPS,
  RC_TOTAL_FRAMES,
  RealityContrastVisualLayout,
} from './sim.js';

const SAMPLE_RATE = 44100;

function seededRand(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Adds a warm upright/felt piano note with fast hammer attack, natural upper-harmonic decay,
 * and gentle stereo placement into stereo float buffers.
 */
function addPianoNote(
  bufL: Float32Array,
  bufR: Float32Array,
  startSec: number,
  midi: number,
  velocity: number,
  durationSec: number
): void {
  const startIdx = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.min(
    bufL.length - startIdx,
    Math.round(durationSec * SAMPLE_RATE)
  );
  if (len <= 0) return;

  const freq = midiToFreq(midi);
  const pan = Math.max(-0.35, Math.min(0.35, (midi - 60) / 36));
  const gainL = velocity * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = velocity * Math.sin(((pan + 1) * Math.PI) / 4);
  const attackSamples = Math.max(1, Math.round(0.008 * SAMPLE_RATE));

  const w1 = (2 * Math.PI * freq) / SAMPLE_RATE;
  const w2 = w1 * 2;
  const w3 = w1 * 3;
  const w4 = w1 * 4;

  // Higher notes decay slightly faster, matching real acoustic strings
  const pitchFactor = Math.max(0.65, Math.min(1.4, 64 / Math.max(36, midi)));
  const d1 = 1.45 * pitchFactor;
  const d2 = 0.55 * pitchFactor;
  const d3 = 0.24 * pitchFactor;
  const d4 = 0.12 * pitchFactor;

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = i < attackSamples ? i / attackSamples : 1;
    const releaseTail = i > len - 1800 ? Math.max(0, (len - i) / 1800) : 1;

    const e1 = Math.exp(-t / d1);
    const e2 = Math.exp(-t / d2);
    const e3 = Math.exp(-t / d3);
    const e4 = Math.exp(-t / d4);

    // Subtle soft hammer thud at onset
    const hammer =
      t < 0.015 ? Math.exp(-t / 0.004) * 0.08 * Math.sin(2 * Math.PI * 120 * t) : 0;

    const sample =
      attack *
      releaseTail *
      (Math.sin(w1 * i) * e1 * 0.62 +
        Math.sin(w2 * i + 0.2) * e2 * 0.24 +
        Math.sin(w3 * i + 0.5) * e3 * 0.09 +
        Math.sin(w4 * i + 0.8) * e4 * 0.03 +
        hammer);

    const outIdx = startIdx + i;
    bufL[outIdx] += sample * gainL;
    bufR[outIdx] += sample * gainR;
  }
}

/**
 * Adds a tactile breathy release / whoosh SFX for each basketball shot launch.
 */
function addShotWhoosh(
  bufL: Float32Array,
  bufR: Float32Array,
  startSec: number,
  gain: number,
  compact: boolean,
  rand: () => number
): void {
  const startIdx = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const dur = compact ? 0.075 : 0.11;
  const len = Math.min(bufL.length - startIdx, Math.round(dur * SAMPLE_RATE));
  if (len <= 0) return;

  let lp1 = 0;
  let lp2 = 0;
  const pitchShift = 0.92 + rand() * 0.16;

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env =
      (i < 440 ? i / 440 : 1) *
      Math.exp(-t / (compact ? 0.022 : 0.036));
    const white = rand() * 2 - 1;
    lp1 += 0.24 * (white - lp1);
    lp2 += 0.065 * (white - lp2);
    const airBand = lp1 - lp2;

    const fPush = (105 - (t / dur) * 35) * pitchShift;
    const push = Math.sin(2 * Math.PI * fPush * t) * Math.exp(-t / 0.028) * 0.35;

    const sample = (airBand * 1.15 + push) * env * gain;
    const outIdx = startIdx + i;
    bufL[outIdx] += sample * 0.96;
    bufR[outIdx] += sample * 0.96;
  }
}

/**
 * Adds a soft basketball landing/bounce thud onto the growing floor mound.
 */
function addPileThud(
  bufL: Float32Array,
  bufR: Float32Array,
  startSec: number,
  gain: number,
  rand: () => number
): void {
  const startIdx = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const dur = 0.08;
  const len = Math.min(bufL.length - startIdx, Math.round(dur * SAMPLE_RATE));
  if (len <= 0) return;

  const pitchScale = 0.9 + rand() * 0.22;
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const freq = (118 * Math.exp(-t / 0.025) + 46) * pitchScale;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t / 0.022);
    const tap = (rand() * 2 - 1) * Math.exp(-t / 0.004) * 0.14;
    const s = (Math.sin(phase) * env + tap) * gain;
    const outIdx = startIdx + i;
    bufL[outIdx] += s * 0.95;
    bufR[outIdx] += s * 1.02;
  }
}

/**
 * Adds a crisp nylon basketball net swish when a shot drops cleanly through the hoop.
 */
function addNetSwish(
  bufL: Float32Array,
  bufR: Float32Array,
  startSec: number,
  gain: number,
  isFinale: boolean,
  rand: () => number
): void {
  const startIdx = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const dur = 0.22;
  const len = Math.min(bufL.length - startIdx, Math.round(dur * SAMPLE_RATE));
  if (len <= 0) return;

  let lpA = 0;
  let lpB = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const norm = t / dur;
    const env =
      Math.sin(Math.min(1, norm * 2.4) * (Math.PI / 2)) *
      Math.exp(-t / 0.075);
    const noise = rand() * 2 - 1;
    const alphaHigh = 0.62 - norm * 0.25;
    const alphaLow = 0.24 - norm * 0.1;
    lpA += alphaHigh * (noise - lpA);
    lpB += alphaLow * (noise - lpB);
    const swish = (lpA - lpB) * 1.65;

    const rimSoftClick =
      t < 0.012 ? Math.sin(2 * Math.PI * 520 * t) * Math.exp(-t / 0.004) * 0.25 : 0;
    const sample = (swish + rimSoftClick) * env * gain;
    const outIdx = startIdx + i;
    bufL[outIdx] += sample * 0.78;
    bufR[outIdx] += sample * 1.05;
  }

  if (isFinale) {
    addPianoNote(bufL, bufR, startSec + 0.02, 72, 0.2, 2.2); // C5
    addPianoNote(bufL, bufR, startSec + 0.08, 76, 0.16, 2.1); // E5
  }
}

/**
 * Generates a simple warm multi-tap room reflection tail over the piano layer only
 * so sound effects stay dry and punchy.
 */
function applyRoomReverbToStereo(bufL: Float32Array, bufR: Float32Array): void {
  const taps = [
    { delayMs: 41, gainL: 0.12, gainR: 0.07 },
    { delayMs: 83, gainL: 0.07, gainR: 0.11 },
    { delayMs: 147, gainL: 0.06, gainR: 0.08 },
    { delayMs: 229, gainL: 0.04, gainR: 0.05 },
  ];
  const wetL = new Float32Array(bufL.length);
  const wetR = new Float32Array(bufR.length);

  for (const tap of taps) {
    const d = Math.round((tap.delayMs / 1000) * SAMPLE_RATE);
    for (let i = d; i < bufL.length; i++) {
      wetL[i] += bufR[i - d] * tap.gainL;
      wetR[i] += bufL[i - d] * tap.gainR;
    }
  }

  let prevL = 0;
  let prevR = 0;
  for (let i = 0; i < bufL.length; i++) {
    prevL += 0.25 * (wetL[i] - prevL);
    prevR += 0.25 * (wetR[i] - prevR);
    bufL[i] += prevL;
    bufR[i] += prevR;
  }
}

function encodeStereoWav(bufL: Float32Array, bufR: Float32Array): Buffer {
  const numFrames = bufL.length;
  const dataBytes = numFrames * 4;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  const fadeInSamples = Math.round(0.05 * SAMPLE_RATE);
  const fadeOutSamples = Math.round(0.4 * SAMPLE_RATE);

  for (let i = 0; i < numFrames; i++) {
    let env = 1;
    if (i < fadeInSamples) {
      env = i / fadeInSamples;
    } else if (i > numFrames - fadeOutSamples) {
      env = Math.max(0, (numFrames - i) / fadeOutSamples);
    }

    const l = Math.tanh(bufL[i] * 0.88) * env;
    const r = Math.tanh(bufR[i] * 0.88) * env;

    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), offset);
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), offset + 2);
    offset += 4;
  }

  return buffer;
}

/**
 * Generates a 16.2s 44.1kHz stereo WAV containing an emotional minimalist piano loop
 * tightly synchronized with every shot launch, pile bounce, and net swish.
 */
export async function generateRealityContrastAudioWav(
  outPath: string,
  targetMissCount: number = 1000,
  visualLayout: RealityContrastVisualLayout = 'trajectory_web'
): Promise<void> {
  const durationSec = RC_TOTAL_FRAMES / RC_FPS;
  const totalSamples = Math.round(durationSec * SAMPLE_RATE);

  const pianoL = new Float32Array(totalSamples);
  const pianoR = new Float32Array(totalSamples);
  const sfxL = new Float32Array(totalSamples);
  const sfxR = new Float32Array(totalSamples);

  const stepSec = 0.34;
  const chords = [
    { bass: 45, arp: [64, 69, 71, 72, 76, 72] },
    { bass: 41, arp: [60, 64, 69, 72, 69, 64] },
    { bass: 48, arp: [67, 71, 72, 76, 72, 67] },
    { bass: 43, arp: [62, 67, 71, 76, 74, 71] },
  ];

  const totalSteps = Math.floor((durationSec - 0.8) / stepSec);
  for (let step = 0; step < totalSteps; step++) {
    const t = 0.08 + step * stepSec;
    const chordIdx = Math.floor(step / 6) % chords.length;
    const noteInBar = step % 6;
    const chord = chords[chordIdx];

    if (noteInBar === 0) {
      addPianoNote(pianoL, pianoR, t, chord.bass, 0.24, 2.2);
      addPianoNote(pianoL, pianoR, t + 0.02, chord.bass + 12, 0.14, 1.8);
    }
    const midi = chord.arp[noteInBar];
    const frameAtT = t * RC_FPS;
    const vel =
      frameAtT > 395 ? 0.22 : frameAtT > 160 && frameAtT < 350 ? 0.15 : 0.18;
    addPianoNote(pianoL, pianoR, t, midi, vel, 1.35);
  }

  addPianoNote(pianoL, pianoR, 13.45, 45, 0.24, 2.7);
  addPianoNote(pianoL, pianoR, 13.47, 64, 0.17, 2.6);
  addPianoNote(pianoL, pianoR, 13.49, 69, 0.18, 2.6);
  addPianoNote(pianoL, pianoR, 13.52, 72, 0.17, 2.6);

  applyRoomReverbToStereo(pianoL, pianoR);

  const schedule = buildRealityContrastSchedule(targetMissCount, visualLayout);
  const rand = seededRand(20261213);

  schedule.forEach((shot, idx) => {
    const launchSec = shot.launchFrame / RC_FPS;
    const hitSec = shot.hitFrame / RC_FPS;
    const isRapid =
      shot.panel === 'bottom' &&
      shot.launchFrame >= 160 &&
      shot.launchFrame <= 360;
    const isFinal = shot.panel === 'bottom' && shot.launchFrame >= 362;

    addShotWhoosh(
      sfxL,
      sfxR,
      launchSec,
      isRapid ? 0.32 : 0.48,
      isRapid,
      rand
    );

    if (shot.isMake) {
      addNetSwish(
        sfxL,
        sfxR,
        hitSec,
        isFinal ? 0.68 : 0.54,
        isFinal,
        rand
      );
    } else {
      addPileThud(
        sfxL,
        sfxR,
        hitSec,
        idx < 4 ? 0.34 : 0.22,
        rand
      );
    }
  });

  const masterL = new Float32Array(totalSamples);
  const masterR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    masterL[i] = pianoL[i] + sfxL[i];
    masterR[i] = pianoR[i] + sfxR[i];
  }

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, encodeStereoWav(masterL, masterR));
}

import {easeOutCubicApply} from '@helpers/easing/easeOutCubic';
import {lerp} from '@helpers/lerp';
import clamp from '@helpers/number/clamp';

export const FRAME_INTERVAL = 1000 / 60;

// * Spoiler 2.0. As the wave from the tap goes over a point, the point's phase runs from 0 to the end of its
// * transition: the dust there gives way to the particles flying onto the letters or the picture (*_DUST_OUT), the
// * content comes in under them (*_IN_START to *_IN_END) and they fade into it.
export const DUST_JITTER = 0.35;
export const PARTICLE_IN = 0.1;

// * Text spoiler wave parameters
export const TEXT_FRONT_WIDTH = 0.5;
export const TEXT_DUST_OUT = 0.3;
export const TEXT_PARTICLE_ARRIVE = 0.7;
export const TEXT_IN_START = 0.5;
export const TEXT_IN_END = 0.8;
export const TEXT_PARTICLE_OUT = 0.6;
export const TEXT_SHIFT = 1 / TEXT_FRONT_WIDTH + TEXT_IN_END + DUST_JITTER / 2;

// * Media spoiler focus-from-blur wave parameters
export const MEDIA_FRONT_WIDTH = 0.32;
export const MEDIA_EDGE_WOBBLE = 0.45;
export const MEDIA_EDGE_CELL = 14;
export const MEDIA_EDGE_JITTER = 0.1;
export const MEDIA_DUST_OUT = 0.2;
export const MEDIA_PARTICLE_ARRIVE = 0.35;
export const MEDIA_COVER_START = 0.1;
export const MEDIA_COVER_END = 0.36;
export const MEDIA_FOCUS_START = 0.26;
export const MEDIA_FOCUS_END = 0.56;
export const MEDIA_FOCUS_BLUR = 5;
export const MEDIA_PARTICLE_OUT = 0.4;
export const MEDIA_PARTICLE_END = 0.7;
export const MEDIA_EDGE_SPREAD = (MEDIA_EDGE_WOBBLE + MEDIA_EDGE_JITTER) / 2;
export const MEDIA_EDGE_FROM = 0.1;
export const MEDIA_SHIFT = 1 / MEDIA_FRONT_WIDTH + MEDIA_PARTICLE_END + MEDIA_EDGE_SPREAD;
export const MEDIA_DUST_PUSH = 0.3;
export const MEDIA_FLIGHT = 30;
export const MEDIA_SCATTER = 8;

export const MEDIA_GRAIN = 2;
export const MEDIA_SAMPLE_STEP = 3;
export const MEDIA_ASSEMBLY_MIN = 2500;
export const MEDIA_ASSEMBLY_MAX = 32000;
export const MEDIA_ASSEMBLY_DENSITY = 14;
export const MEDIA_DUST_WHITE = 0.6;
export const MEDIA_DUST_FILTER = 'saturate(1.4) brightness(2.2)';
export const MEDIA_DOT_LIGHT = 1.2;
export const MEDIA_DOT_LIFT = 28;
export const MEDIA_COLOR_BUCKETS = 4096;
export const MEDIA_KEY_LEVELS = 1024;
export const MEDIA_KEY_MIN = 0;
export const MEDIA_KEY_STEP = (1 / MEDIA_FRONT_WIDTH + MEDIA_EDGE_SPREAD) / MEDIA_KEY_LEVELS;

export const ASSEMBLY_MAX = 20000;
export const ASSEMBLY_SHARE = 1;
export const GLYPH_INSIDE = 170;
export const ASSEMBLY_ALPHA = 0.9;
export const ASSEMBLY_STRIDE = 6;

export const getParticleAlpha = (local, out, end) =>
  local < PARTICLE_IN ? 0.3 + 0.7 * local / PARTICLE_IN : local > out ? clamp((end - local) / (end - out), 0, 1) : 1;

export const createParticleAlpha = (context) => {
  let current = -1;
  return (alpha) => {
    alpha = Math.round(alpha * 255) / 255;
    if(alpha <= 0) return false;
    if(alpha !== current) context.globalAlpha = current = alpha;
    return true;
  };
};

export const drawGatheringParticle = (context, data, offset, local, arrive) => {
  const move = easeOutCubicApply(clamp(local / arrive, 0, 1), 1);
  const size = data[offset + 5];
  context.fillRect(
    lerp(data[offset], data[offset + 2], move) - size / 2,
    lerp(data[offset + 1], data[offset + 3], move) - size / 2,
    size,
    size
  );
};

export const createDustMask = (width, height) => {
  const mask = new OffscreenCanvas(width, height);
  const context = mask.getContext('2d');
  return {image: context.createImageData(width, height), mask, context};
};

export const createNoise = (length) => {
  const noise = new Float32Array(length);
  for(let index = 0; index < length; ++index) {
    noise[index] = Math.random();
  }
  return noise;
};

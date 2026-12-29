import applyColorOnContext from '@helpers/canvas/applyColorOnContext';
import {simpleEasing} from '@helpers/easings';
import {lerp} from '@helpers/lerp';
import smoothstep01 from '@helpers/number/smoothstep01';
import {drawClippingCircle} from '@components/dotRendererCore';
import {lowerBound} from '@components/dynamicVirtualList/lowerBound';
import {drawImageFromSource} from '@components/messageSpoilerOverlay/drawImageFromSource';
import {
  ASSEMBLY_STRIDE,
  createDustMask,
  createNoise,
  createParticleAlpha,
  drawGatheringParticle,
  getParticleAlpha,
  MEDIA_ASSEMBLY_DENSITY,
  MEDIA_ASSEMBLY_MAX,
  MEDIA_ASSEMBLY_MIN,
  MEDIA_COLOR_BUCKETS,
  MEDIA_COVER_END,
  MEDIA_COVER_START,
  MEDIA_DOT_LIFT,
  MEDIA_DOT_LIGHT,
  MEDIA_DUST_FILTER,
  MEDIA_DUST_OUT,
  MEDIA_DUST_PUSH,
  MEDIA_DUST_WHITE,
  MEDIA_EDGE_CELL,
  MEDIA_EDGE_FROM,
  MEDIA_EDGE_JITTER,
  MEDIA_EDGE_WOBBLE,
  MEDIA_FLIGHT,
  MEDIA_FOCUS_BLUR,
  MEDIA_FOCUS_END,
  MEDIA_FOCUS_START,
  MEDIA_FRONT_WIDTH,
  MEDIA_GRAIN,
  MEDIA_KEY_LEVELS,
  MEDIA_KEY_MIN,
  MEDIA_KEY_STEP,
  MEDIA_PARTICLE_ARRIVE,
  MEDIA_PARTICLE_END,
  MEDIA_PARTICLE_OUT,
  MEDIA_SAMPLE_STEP,
  MEDIA_SCATTER,
  MEDIA_SHIFT
} from '@components/spoilerRenderer/shared';

const MEDIA_DUST_ALPHA = 255 / MEDIA_DUST_OUT;
const MEDIA_FOCUS_ALPHA = 255 / (MEDIA_FOCUS_END - MEDIA_FOCUS_START);

const scaleRect = (rect, scale) => ({
  x: rect.x * scale,
  y: rect.y * scale,
  width: rect.width * scale,
  height: rect.height * scale
});

const drawPlaced = (context, image, {rect, clip}) => {
  context.save();
  context.beginPath();
  context.rect(clip.x, clip.y, clip.width, clip.height);
  context.clip();
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  context.restore();
};

const getImagePlacement = (target, scale) => {
  if(target.imagePlacement) {
    return {rect: scaleRect(target.imagePlacement.rect, scale), clip: scaleRect(target.imagePlacement.clip, scale)};
  }
  const {image, canvas} = target;
  const clip = {x: 0, y: 0, width: canvas.width * scale, height: canvas.height * scale};
  const cover = Math.max(clip.width / image.width, clip.height / image.height);
  const width = image.width * cover;
  const height = image.height * cover;
  return {rect: {x: (clip.width - width) / 2, y: (clip.height - height) / 2, width, height}, clip};
};

const buildEdgeNoise = (grainsX, grainsY) => {
  const edge = new Float32Array(grainsX * grainsY);
  for(const [cell, weight] of [[MEDIA_EDGE_CELL, 0.75], [MEDIA_EDGE_CELL / 3, 0.25]]) {
    const cellsX = Math.ceil(grainsX / cell) + 2;
    const lattice = new Float32Array(cellsX * (Math.ceil(grainsY / cell) + 2));
    for(let index = 0; index < lattice.length; ++index) {
      lattice[index] = Math.random() - 0.5;
    }

    let index = 0;
    for(let grainY = 0; grainY < grainsY; ++grainY) {
      const cellY = Math.floor(grainY / cell);
      const ty = smoothstep01(grainY / cell - cellY);
      const row = cellY * cellsX;
      for(let grainX = 0; grainX < grainsX; ++grainX, ++index) {
        const cellX = Math.floor(grainX / cell);
        const tx = smoothstep01(grainX / cell - cellX);
        const top = lerp(lattice[row + cellX], lattice[row + cellX + 1], tx);
        const bottom = lerp(lattice[row + cellsX + cellX], lattice[row + cellsX + cellX + 1], tx);
        edge[index] += lerp(top, bottom, ty) * weight;
      }
    }
  }
  return edge;
};

const ensureMediaDust = (target) => {
  const {width, height} = target.canvas;
  const dust = target.mediaDust;
  if(dust && dust.width === width && dust.height === height) return dust;

  const grainsX = Math.ceil(width / MEDIA_GRAIN);
  const grainsY = Math.ceil(height / MEDIA_GRAIN);
  return target.mediaDust = {
    width,
    height,
    grainsX,
    grainsY,
    noise: createNoise(grainsX * grainsY),
    edge: buildEdgeNoise(grainsX, grainsY),
    dust: createDustMask(grainsX, grainsY),
    cover: createDustMask(grainsX, grainsY),
    focus: createDustMask(grainsX, grainsY)
  };
};

const ensureSoftImage = (target, dpr) => {
  const {image} = target;
  if(!image) return;

  const width = Math.ceil(target.canvas.width / 2);
  const height = Math.ceil(target.canvas.height / 2);
  const soft = target.softImage;
  if(soft && soft.width === width && soft.height === height) return soft;

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  const placement = getImagePlacement(target, width / target.canvas.width);
  drawPlaced(context, image, placement);
  context.filter = 'blur(' + (MEDIA_FOCUS_BLUR * dpr / 2) + 'px)';
  drawPlaced(context, image, placement);
  return target.softImage = canvas;
};

const ensureTintedThumbnail = (target, width, height) => {
  const tinted = target.tintedThumbnail;
  if(tinted && tinted.width === width && tinted.height === height) return tinted;

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  context.filter = MEDIA_DUST_FILTER;
  context.drawImage(target.thumbnail, 0, 0, width, height);
  context.filter = 'none';
  context.globalAlpha = MEDIA_DUST_WHITE;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  return target.tintedThumbnail = canvas;
};

const sortByBuckets = (order, buckets, bucketsCount) => {
  const starts = new Uint32Array(bucketsCount + 1);
  for(let position = 0; position < order.length; ++position) {
    ++starts[buckets[order[position]] + 1];
  }
  for(let bucket = 1; bucket <= bucketsCount; ++bucket) {
    starts[bucket] += starts[bucket - 1];
  }

  const sorted = new Uint32Array(order.length);
  for(let position = 0; position < order.length; ++position) {
    const particle = order[position];
    sorted[starts[buckets[particle]]++] = particle;
  }
  return sorted;
};

const getKeyLevel = (key) => Math.min(MEDIA_KEY_LEVELS - 1, Math.max(0, Math.floor((key - MEDIA_KEY_MIN) / MEDIA_KEY_STEP)));

const bucketColor = (bucket) => {
  const red = ((bucket >> 8) & 15) * 16 + 8;
  const green = ((bucket >> 4) & 15) * 16 + 8;
  const blue = (bucket & 15) * 16 + 8;
  return 'rgb(' + red + ',' + green + ',' + blue + ')';
};

const buildMediaAssembly = (target, dust, dpr) => {
  const source = target.image || target.thumbnail;
  const {reveal} = target;
  if(!source || !reveal) return;

  const {width, height} = target.canvas;
  const sampleWidth = Math.max(1, Math.ceil(width / MEDIA_SAMPLE_STEP));
  const sampleHeight = Math.max(1, Math.ceil(height / MEDIA_SAMPLE_STEP));
  const sampler = new OffscreenCanvas(sampleWidth, sampleHeight);
  const samplerContext = sampler.getContext('2d', {willReadFrequently: true});
  const full = {x: 0, y: 0, width: sampleWidth, height: sampleHeight};
  const placement = source === target.image ? getImagePlacement(target, sampleWidth / width) : {rect: full, clip: full};
  drawPlaced(samplerContext, source, placement);
  const pixels = samplerContext.getImageData(0, 0, sampleWidth, sampleHeight).data;

  const shown = Math.min(placement.rect.width, placement.clip.width) * Math.min(placement.rect.height, placement.clip.height);
  const area = Math.min(width * height, shown * MEDIA_SAMPLE_STEP * MEDIA_SAMPLE_STEP);
  const count = Math.max(MEDIA_ASSEMBLY_MIN, Math.min(MEDIA_ASSEMBLY_MAX, Math.round(area / MEDIA_ASSEMBLY_DENSITY)));
  const radius = Math.max(reveal.maxDist, 1);
  const flight = MEDIA_FLIGHT * dpr;
  const scatter = MEDIA_SCATTER * dpr;
  const {grainsX, edge} = dust;

  const weights = new Float32Array(sampleWidth * sampleHeight);
  let total = 0;
  for(let index = 0; index < weights.length; ++index) {
    const luminance = (pixels[index * 4] * 0.299 + pixels[index * 4 + 1] * 0.587 + pixels[index * 4 + 2] * 0.114) / 255;
    total += (0.1 + luminance ** 1.5) * pixels[index * 4 + 3] / 255;
    weights[index] = total;
  }

  if(!total) {
    target.mediaAssembly = {data: new Float32Array(0), buckets: [], lastKey: -Infinity};
    return;
  }

  const pickSample = () => lowerBound(0, weights.length - 1, Math.random() * total, (index) => weights[index]);

  const values = new Float32Array(count * ASSEMBLY_STRIDE);
  const colorBuckets = new Uint16Array(count);
  const keyLevels = new Uint16Array(count);
  const order = new Uint32Array(count);

  for(let particle = 0; particle < count; ++particle) {
    const sample = pickSample();
    const targetX = Math.min(width - 1, ((sample % sampleWidth) + Math.random()) * MEDIA_SAMPLE_STEP);
    const targetY = Math.min(height - 1, (Math.floor(sample / sampleWidth) + Math.random()) * MEDIA_SAMPLE_STEP);
    const sampleIndex = sample * 4;
    const red = Math.min(255, pixels[sampleIndex] * MEDIA_DOT_LIGHT + MEDIA_DOT_LIFT);
    const green = Math.min(255, pixels[sampleIndex + 1] * MEDIA_DOT_LIGHT + MEDIA_DOT_LIFT);
    const blue = Math.min(255, pixels[sampleIndex + 2] * MEDIA_DOT_LIGHT + MEDIA_DOT_LIFT);
    const dx = targetX - reveal.coords.x;
    const dy = targetY - reveal.coords.y;
    const distance = Math.hypot(dx, dy) || 1;
    const grain = Math.floor(targetY / MEDIA_GRAIN) * grainsX + Math.floor(targetX / MEDIA_GRAIN);
    const wander = (edge[grain] * MEDIA_EDGE_WOBBLE + (Math.random() - 0.5) * MEDIA_EDGE_JITTER) * Math.min(1, distance / radius / MEDIA_EDGE_FROM);
    const key = distance / radius / MEDIA_FRONT_WIDTH - wander;
    const thrown = flight * (0.35 + Math.random() * 0.65);
    const offset = particle * ASSEMBLY_STRIDE;
    values[offset] = targetX - dx / distance * thrown + (Math.random() - 0.5) * 2 * scatter;
    values[offset + 1] = targetY - dy / distance * thrown + (Math.random() - 0.5) * 2 * scatter;
    values[offset + 2] = targetX;
    values[offset + 3] = targetY;
    values[offset + 4] = key;
    values[offset + 5] = (0.9 + Math.random() * 0.7) * dpr;
    colorBuckets[particle] = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
    keyLevels[particle] = getKeyLevel(key);
    order[particle] = particle;
  }

  const sorted = sortByBuckets(sortByBuckets(order, keyLevels, MEDIA_KEY_LEVELS), colorBuckets, MEDIA_COLOR_BUCKETS);

  const data = new Float32Array(count * ASSEMBLY_STRIDE);
  const buckets = [];
  let lastBucket = -1;
  for(let position = 0; position < count; ++position) {
    const particle = sorted[position];
    const offset = particle * ASSEMBLY_STRIDE;
    data.set(values.subarray(offset, offset + ASSEMBLY_STRIDE), position * ASSEMBLY_STRIDE);
    const bucket = colorBuckets[particle];
    if(bucket === lastBucket) {
      buckets[buckets.length - 1].end = position + 1;
    } else {
      buckets.push({color: bucketColor(bucket), start: position, end: position + 1});
      lastBucket = bucket;
    }
  }

  let lastKey = -Infinity;
  for(let particle = 0; particle < count; ++particle) {
    lastKey = Math.max(lastKey, values[particle * ASSEMBLY_STRIDE + 4]);
  }

  target.mediaAssembly = {data, buckets, lastKey};
};

const drawMediaAssembly = (target, dust, progress, dpr) => {
  if(!target.mediaAssembly) buildMediaAssembly(target, dust, dpr);
  const assembly = target.mediaAssembly;
  if(!assembly) return;

  const {context} = target;
  const {data, buckets} = assembly;
  const front = progress * MEDIA_SHIFT;
  const lastKey = front + MEDIA_KEY_STEP;
  const setAlpha = createParticleAlpha(context);
  context.save();

  for(const bucket of buckets) {
    let styled = false;
    for(let particle = bucket.start; particle < bucket.end; ++particle) {
      const offset = particle * ASSEMBLY_STRIDE;
      const key = data[offset + 4];
      if(key >= lastKey) break;
      const local = front - key;
      if(local <= 0 || local >= MEDIA_PARTICLE_END) continue;
      if(!setAlpha(getParticleAlpha(local, MEDIA_PARTICLE_OUT, MEDIA_PARTICLE_END))) continue;
      if(!styled) {
        context.fillStyle = bucket.color;
        styled = true;
      }
      drawGatheringParticle(context, data, offset, local, MEDIA_PARTICLE_ARRIVE);
    }
  }

  context.restore();
};

const getMediaRevealBase = (dust, reveal) => {
  const key = reveal.coords.x + ',' + reveal.coords.y + ',' + reveal.maxDist;
  if(dust.base && dust.baseKey === key) return dust.base;

  const {grainsX, grainsY, noise, edge} = dust;
  const base = dust.base ??= new Float32Array(grainsX * grainsY);
  const radius = Math.max(reveal.maxDist, 1);
  const centerX = reveal.coords.x;
  const centerY = reveal.coords.y;

  let index = 0;
  let lowest = 0;
  for(let grainY = 0; grainY < grainsY; ++grainY) {
    const dy = (grainY + 0.5) * MEDIA_GRAIN - centerY;
    for(let grainX = 0; grainX < grainsX; ++grainX, ++index) {
      const dx = (grainX + 0.5) * MEDIA_GRAIN - centerX;
      const distance = Math.sqrt(dx * dx + dy * dy) / radius;
      const wander = (edge[index] * MEDIA_EDGE_WOBBLE + (noise[index] - 0.5) * MEDIA_EDGE_JITTER) * Math.min(1, distance / MEDIA_EDGE_FROM);
      lowest = Math.min(lowest, base[index] = wander - distance / MEDIA_FRONT_WIDTH);
    }
  }

  dust.baseKey = key;
  dust.lastKey = -lowest;
  return base;
};

const applyMediaReveal = (target, dust, progress, focused) => {
  const {reveal, context} = target;
  const {grainsX, grainsY, cover, focus} = dust;
  const dustPixels = dust.dust.image.data;
  const coverPixels = cover.image.data;
  const focusPixels = focus.image.data;
  const base = getMediaRevealBase(dust, reveal);
  const shift = progress * MEDIA_SHIFT;
  const coverEnd = focused ? MEDIA_COVER_END : MEDIA_FOCUS_END;
  const coverAlpha = 255 / (coverEnd - MEDIA_COVER_START);

  for(let index = 0, length = base.length; index < length; ++index) {
    const local = shift + base[index];
    dustPixels[index * 4 + 3] = local * MEDIA_DUST_ALPHA;
    coverPixels[index * 4 + 3] = (coverEnd - local) * coverAlpha;
    if(focused) focusPixels[index * 4 + 3] = (MEDIA_FOCUS_END - local) * MEDIA_FOCUS_ALPHA;
  }

  dust.dust.context.putImageData(dust.dust.image, 0, 0);
  cover.context.putImageData(cover.image, 0, 0);
  if(focused) focus.context.putImageData(focus.image, 0, 0);

  context.save();
  context.globalCompositeOperation = 'destination-out';
  context.drawImage(dust.dust.mask, 0, 0, grainsX, grainsY, 0, 0, grainsX * MEDIA_GRAIN, grainsY * MEDIA_GRAIN);
  context.restore();
};

const drawMediaLayer = (target, dust, layer, source) => {
  const {context} = target;
  const {width, height} = target.canvas;
  const {grainsX, grainsY} = dust;
  layer.context.globalCompositeOperation = 'source-in';
  layer.context.drawImage(source, 0, 0, width / MEDIA_GRAIN, height / MEDIA_GRAIN);
  context.save();
  context.globalCompositeOperation = 'destination-over';
  context.drawImage(layer.mask, 0, 0, grainsX, grainsY, 0, 0, grainsX * MEDIA_GRAIN, grainsY * MEDIA_GRAIN);
  context.restore();
};

const drawMediaDust = (sim, target, dpr) => {
  const {canvas, context, x, y, reveal, thumbnail} = target;
  const {width, height} = canvas;
  if(!width || !height) return;

  const progress = reveal ? simpleEasing(Math.min((Date.now() - reveal.startTime) / reveal.duration, 1)) : 0;

  context.clearRect(0, 0, width, height);

  if(progress >= 1 || reveal?.over) {
    target.revealed = true;
    target.mediaDust = undefined;
    target.mediaAssembly = undefined;
    target.tintedThumbnail = undefined;
    target.softImage = undefined;
    return;
  }

  const push = progress * progress * MEDIA_DUST_PUSH;
  drawImageFromSource(
    context,
    sim.canvas,
    x + (reveal ? reveal.coords.x * push : 0),
    y + (reveal ? reveal.coords.y * push : 0),
    width * (1 - push),
    height * (1 - push),
    0, 0, width, height
  );

  if(thumbnail) {
    context.save();
    context.globalCompositeOperation = 'source-in';
    context.drawImage(ensureTintedThumbnail(target, width, height), 0, 0);
    context.restore();
  } else if(target.color) {
    applyColorOnContext(context, target.color, 0, 0, width, height);
  }

  if(!reveal) return;

  const dust = ensureMediaDust(target);
  const softImage = ensureSoftImage(target, dpr);
  applyMediaReveal(target, dust, progress, !!softImage);

  if(thumbnail) drawMediaLayer(target, dust, dust.cover, thumbnail);
  if(softImage) drawMediaLayer(target, dust, dust.focus, softImage);

  drawMediaAssembly(target, dust, progress, dpr);

  const lastKey = Math.max(dust.lastKey, target.mediaAssembly?.lastKey ?? -Infinity);
  if(progress * MEDIA_SHIFT - lastKey >= MEDIA_PARTICLE_END) {
    reveal.over = true;
  }
};

export const drawMediaTarget = (sim, target, dpr) => {
  if(target.dust) {
    drawMediaDust(sim, target, dpr);
    return;
  }

  const {canvas, context, x, y, reveal} = target;
  const {width, height} = canvas;

  context.clearRect(0, 0, width, height);

  if(!reveal) {
    drawImageFromSource(context, sim.canvas, x, y, width, height, 0, 0, width, height);
  } else {
    const progress = simpleEasing(Math.min((Date.now() - reveal.startTime) / reveal.duration, 1));
    const scaledProgress = progress ** 2 * 0.5;
    drawImageFromSource(
      context,
      sim.canvas,
      x + reveal.coords.x * scaledProgress,
      y + reveal.coords.y * scaledProgress,
      width * (1 - scaledProgress),
      height * (1 - scaledProgress),
      0, 0, width, height
    );
    drawClippingCircle(context, progress, reveal.coords, reveal.maxDist, dpr);
    if(progress >= 1) {
      target.revealed = true;
    }
  }

  if(target.color) {
    applyColorOnContext(context, target.color, 0, 0, width, height);
  }
};

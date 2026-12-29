import applyColorOnContext from '@helpers/canvas/applyColorOnContext';
import {drawImageFromSource} from '@components/messageSpoilerOverlay/drawImageFromSource';
import {
  ASSEMBLY_ALPHA,
  ASSEMBLY_MAX,
  ASSEMBLY_SHARE,
  ASSEMBLY_STRIDE,
  createDustMask,
  createNoise,
  createParticleAlpha,
  drawGatheringParticle,
  DUST_JITTER,
  getParticleAlpha,
  GLYPH_INSIDE,
  TEXT_DUST_OUT,
  TEXT_FRONT_WIDTH,
  TEXT_IN_END,
  TEXT_IN_START,
  TEXT_PARTICLE_ARRIVE,
  TEXT_PARTICLE_OUT,
  TEXT_SHIFT
} from '@components/spoilerRenderer/shared';

const RECT_GROUP_GAP = 4;
const TEXT_IN_ALPHA = 255 / (TEXT_IN_END - TEXT_IN_START);
const TEXT_DUST_ALPHA = 255 / TEXT_DUST_OUT;

export const getUnwrapProgress = (unwrap) => {
  const linear = Math.min((Date.now() - unwrap.startTime) / unwrap.duration, 1);
  return unwrap.from + (unwrap.to - unwrap.from) * unwrap.easing(linear);
};

export const isUnwrapSettled = (unwrap) => (Date.now() - unwrap.startTime) >= unwrap.duration;

const getRectGroups = (rects, dpr, width, height) => {
  const groups = [];
  for(const rect of rects.slice().sort((a, b) => a.top - b.top)) {
    const left = Math.max(0, Math.floor(rect.left * dpr));
    const top = Math.max(0, Math.floor(rect.top * dpr));
    const right = Math.min(width, Math.ceil((rect.left + rect.width) * dpr));
    const bottom = Math.min(height, Math.ceil((rect.top + rect.height) * dpr));
    if(right <= left || bottom <= top) continue;

    const group = groups[groups.length - 1];
    if(group && top <= group.bottom + RECT_GROUP_GAP * dpr) {
      group.left = Math.min(group.left, left);
      group.right = Math.max(group.right, right);
      group.bottom = Math.max(group.bottom, bottom);
      group.rects.push(rect);
    } else {
      groups.push({left, top, right, bottom, rects: [rect]});
    }
  }
  return groups.map(({left, top, right, bottom, rects}) => ({left, top, width: right - left, height: bottom - top, rects}));
};

const ensureOverlayDust = (target, index, group) => {
  const {width, height} = group;
  const list = target.overlayDust ??= [];
  const dust = list[index];
  if(dust && dust.width === width && dust.height === height) return dust;

  return list[index] = {
    width,
    height,
    noise: createNoise(width * height),
    fill: createDustMask(width, height),
    dust: createDustMask(width, height)
  };
};

const getOverlayRevealBase = (dust, rects, bounds, dpr, centerX, centerY, maxDist) => {
  let key = centerX + ',' + centerY + ',' + maxDist + ',' + dpr + ',' + bounds.left + ',' + bounds.top;
  for(const rect of rects) {
    key += ';' + rect.left + ',' + rect.top + ',' + rect.width + ',' + rect.height;
  }
  if(dust.base && dust.baseKey === key) return dust.base;

  const {noise} = dust;
  const base = dust.base ??= new Float32Array(bounds.width * bounds.height);
  base.fill(-Infinity);
  const radius = Math.max(maxDist, 1);

  for(const rect of rects) {
    const left = Math.max(bounds.left, Math.floor(rect.left * dpr));
    const right = Math.min(bounds.left + bounds.width, Math.ceil((rect.left + rect.width) * dpr));
    const top = Math.max(bounds.top, Math.floor(rect.top * dpr));
    const bottom = Math.min(bounds.top + bounds.height, Math.ceil((rect.top + rect.height) * dpr));
    if(right <= left || bottom <= top) continue;

    for(let y = top; y < bottom; ++y) {
      const dy = y - centerY;
      const row = (y - bounds.top) * bounds.width - bounds.left;
      for(let x = left; x < right; ++x) {
        const index = row + x;
        const dx = x - centerX;
        const distance = Math.sqrt(dx * dx + dy * dy) / radius;
        base[index] = (noise[index] - 0.5) * DUST_JITTER - distance / TEXT_FRONT_WIDTH;
      }
    }
  }

  dust.baseKey = key;
  return base;
};

const applyDustReveal = (target, index, bounds, centerX, centerY, maxDist, progress) => {
  const {context, scratchContext, dpr} = target;
  const dust = ensureOverlayDust(target, index, bounds);
  const fillPixels = dust.fill.image.data;
  const dustPixels = dust.dust.image.data;
  const base = getOverlayRevealBase(dust, bounds.rects, bounds, dpr, centerX, centerY, maxDist);
  const shift = progress * TEXT_SHIFT;

  for(let i = 0, length = base.length; i < length; ++i) {
    const local = shift + base[i];
    fillPixels[i * 4 + 3] = (local - TEXT_IN_START) * TEXT_IN_ALPHA;
    dustPixels[i * 4 + 3] = local * TEXT_DUST_ALPHA;
  }

  dust.fill.context.putImageData(dust.fill.image, 0, 0);
  dust.dust.context.putImageData(dust.dust.image, 0, 0);

  context.save();
  context.globalCompositeOperation = 'destination-out';
  context.drawImage(dust.fill.mask, bounds.left, bounds.top);
  context.restore();

  scratchContext.save();
  scratchContext.globalCompositeOperation = 'destination-out';
  scratchContext.drawImage(dust.dust.mask, bounds.left, bounds.top);
  scratchContext.restore();
};

const buildAssembly = (target) => {
  const {glyphs, rects, dpr, unwrap} = target;
  if(!unwrap?.coords) return;

  const {width, height} = target.canvas;
  const glyphAlpha = glyphs && glyphs.width === width && glyphs.height === height ? glyphs.alpha : undefined;
  const candidates = [];

  for(const rect of rects) {
    const left = Math.max(0, Math.floor(rect.left * dpr));
    const right = Math.min(width, Math.ceil((rect.left + rect.width) * dpr));
    const top = Math.max(0, Math.floor(rect.top * dpr));
    const bottom = Math.min(height, Math.ceil((rect.top + rect.height) * dpr));
    for(let y = top; y < bottom; ++y) {
      for(let x = left; x < right; ++x) {
        const index = y * width + x;
        if(glyphAlpha ? glyphAlpha[index] > GLYPH_INSIDE : Math.random() < 0.08) {
          candidates.push(index);
        }
      }
    }
  }

  if(!candidates.length) {
    target.assembly = undefined;
    return;
  }

  const count = Math.min(ASSEMBLY_MAX, Math.max(1, Math.round(candidates.length * ASSEMBLY_SHARE)));
  const data = new Float32Array(count * ASSEMBLY_STRIDE);
  const centerX = unwrap.coords[0] * dpr;
  const centerY = unwrap.coords[1] * dpr;
  const radius = Math.max(unwrap.maxDist * dpr, 1);
  const spreadX = 28 * dpr;
  const spreadY = 12 * dpr;

  for(let particle = 0; particle < count; ++particle) {
    const index = candidates[Math.floor(Math.random() * candidates.length)];
    const targetX = index % width;
    const targetY = Math.floor(index / width);
    const offset = particle * ASSEMBLY_STRIDE;
    data[offset] = targetX + (Math.random() - 0.5) * 2 * spreadX;
    data[offset + 1] = targetY + (Math.random() - 0.5) * 2 * spreadY;
    data[offset + 2] = targetX + 0.5;
    data[offset + 3] = targetY + 0.5;
    data[offset + 4] = (Math.hypot(targetX - centerX, targetY - centerY) / radius + (Math.random() - 0.5) * 0.12) / TEXT_FRONT_WIDTH;
    data[offset + 5] = (0.55 + Math.random() * 0.35) * dpr;
  }

  target.assembly = {data, count};
};

const drawAssembly = (target, progress) => {
  if(!target.assembly) buildAssembly(target);
  const {assembly, context, particleColor} = target;
  if(!assembly) return;

  const {data, count} = assembly;
  const front = progress * TEXT_SHIFT;
  const setAlpha = createParticleAlpha(context);
  context.save();
  context.fillStyle = particleColor;

  for(let particle = 0; particle < count; ++particle) {
    const offset = particle * ASSEMBLY_STRIDE;
    const local = front - data[offset + 4];
    if(local <= 0 || local >= TEXT_IN_END) continue;
    if(!setAlpha(getParticleAlpha(local, TEXT_PARTICLE_OUT, TEXT_IN_END) * ASSEMBLY_ALPHA)) continue;
    drawGatheringParticle(context, data, offset, local, TEXT_PARTICLE_ARRIVE);
  }

  context.restore();
};

const paintOverlayRect = (target, rect, sourceCanvas, clearScratch, zoom = 0, coords) => {
  const {context, scratchContext, dpr} = target;
  const left = rect.left;
  const top = Math.max(0, rect.top);
  const x = left * dpr;
  const y = top * dpr;
  const width = rect.width * dpr;
  const height = rect.height * dpr;

  context.fillStyle = rect.color || target.backgroundColor;
  context.fillRect(x, y, width, height);
  if(!sourceCanvas) return;

  if(clearScratch) scratchContext.clearRect(x, y, width, height);
  const [centerX, centerY] = coords || [left, top];
  drawImageFromSource(
    scratchContext,
    sourceCanvas,
    (left + (centerX - left) * zoom) * dpr,
    (top + (centerY - top) * zoom) * dpr,
    rect.width * (1 - zoom) * dpr,
    rect.height * (1 - zoom) * dpr,
    x,
    y,
    width,
    height
  );
  applyColorOnContext(scratchContext, target.particleColor, x, y, width, height);
  return {x, y, width, height};
};

const drawDustOverlay = (sim, target) => {
  const {canvas, context, scratchContext, dpr, rects} = target;
  const sourceCanvas = sim?.core.inited ? sim.canvas : undefined;

  let {unwrap} = target;
  if(unwrap && !unwrap.to && isUnwrapSettled(unwrap)) {
    unwrap = target.unwrap = undefined;
  }

  if(!unwrap) {
    target.overlayDust = target.assembly = undefined;
    return false;
  }

  const progress = getUnwrapProgress(unwrap);
  const {coords} = unwrap;

  if(!canvas.width || !canvas.height) {
    target.needsRedraw = false;
    return true;
  }

  const {scratch} = target;
  if(scratch.width !== canvas.width || scratch.height !== canvas.height) {
    scratch.width = canvas.width;
    scratch.height = canvas.height;
  }

  context.clearRect(0, 0, canvas.width, canvas.height);

  if(progress <= 0 || progress >= 1) {
    target.overlayDust = undefined;
  }

  const groups = getRectGroups(rects, dpr, canvas.width, canvas.height);
  if(!groups.length || (progress >= 1 && unwrap.to)) {
    target.assembly = undefined;
    target.needsRedraw = false;
    return true;
  }

  const revealing = coords && unwrap.maxDist && progress > 0;
  groups.forEach((group, index) => {
    const {left, top, width, height} = group;
    scratchContext.clearRect(left, top, width, height);
    for(const rect of group.rects) {
      paintOverlayRect(target, rect, sourceCanvas, false);
    }

    if(revealing) {
      applyDustReveal(target, index, group, coords[0] * dpr, coords[1] * dpr, unwrap.maxDist * dpr, progress);
    }

    context.drawImage(scratch, left, top, width, height, left, top, width, height);
  });

  if(target.overlayDust?.length > groups.length) {
    target.overlayDust.length = groups.length;
  }

  if(revealing) {
    drawAssembly(target, progress);
  }

  target.needsRedraw = false;
  return true;
};

export const drawOverlayTarget = (sim, target, reportDustError) => {
  if(target.dust) {
    try {
      if(drawDustOverlay(sim, target)) return;
    } catch(err) {
      reportDustError(err);
      target.dust = false;
      target.overlayDust = undefined;
      target.assembly = undefined;
      target.glyphs = undefined;
    }
  }

  const {canvas, context, scratch, dpr, rects} = target;
  const sourceCanvas = sim?.core.inited ? sim.canvas : undefined;

  let {unwrap} = target;
  if(unwrap && !unwrap.to && isUnwrapSettled(unwrap)) {
    unwrap = target.unwrap = undefined;
  }

  const progress = unwrap ? getUnwrapProgress(unwrap) : 0;
  const coords = unwrap?.coords;

  context.clearRect(0, 0, canvas.width, canvas.height);

  const zoom = coords ? progress ** 2 * 0.4 : 0;
  for(const rect of rects) {
    const painted = paintOverlayRect(target, rect, sourceCanvas, true, zoom, coords);
    if(!painted) continue;
    const {x, y, width, height} = painted;
    context.drawImage(scratch, x, y, width, height, x, y, width, height);
  }

  if(coords && unwrap.maxDist) {
    context.save();
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = 'white';
    context.shadowBlur = unwrap.maxDist / 3.5 * dpr * progress;
    context.shadowColor = 'white';
    context.beginPath();
    context.arc(coords[0] * dpr, coords[1] * dpr, unwrap.maxDist * progress * dpr, 0, 2 * Math.PI);
    context.fill();
    context.globalCompositeOperation = 'source-over';
    context.restore();
  }

  target.needsRedraw = false;
};

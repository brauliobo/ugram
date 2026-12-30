import {ObjectURLScope} from '@helpers/objectUrl';

let cachedWebpSupport = null;

function supportsWebpDataUrl() {
  if(cachedWebpSupport !== null) {
    return cachedWebpSupport;
  }
  if(typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const url = canvas.toDataURL('image/webp', 0.8);
    cachedWebpSupport = typeof url === 'string' && url.startsWith('data:image/webp');
  } catch(_err) {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

export function createThumbnailCanvas(width, height = width) {
  if(typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export function canvasToThumbnailDataUrl(canvas, quality = 0.82) {
  if(!canvas || typeof canvas.toDataURL !== 'function') {
    return null;
  }
  try {
    const mime = supportsWebpDataUrl() ? 'image/webp' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mime, quality);
    if(dataUrl && dataUrl.startsWith('data:image/')) {
      return dataUrl;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } catch(_err) {
    return null;
  }
}

export function drawImageCoverToDataUrl(source, sourceWidth, sourceHeight, size = 108, {align = 'center', fillBg = '#ffffff'} = {}) {
  if(!source || !sourceWidth || !sourceHeight) {
    return null;
  }
  const canvas = createThumbnailCanvas(size, size);
  if(!canvas) {
    return null;
  }
  const ctx = canvas.getContext('2d');
  if(!ctx) {
    return null;
  }
  if(fillBg) {
    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, size, size);
  }
  const scale = Math.max(size / sourceWidth, size / sourceHeight);
  const drawW = sourceWidth * scale;
  const drawH = sourceHeight * scale;
  const dx = (size - drawW) / 2;
  const dy = align === 'top' ? 0 : (size - drawH) / 2;
  ctx.imageSmoothingEnabled = true;
  if('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(source, dx, dy, drawW, drawH);
  return canvasToThumbnailDataUrl(canvas);
}

export async function blobToThumbnailDataUrl(input, size = 108, options = {}) {
  if(!input || typeof document === 'undefined') {
    return null;
  }
  const blob = input instanceof Blob
    ? input
    : new Blob([input], {type: options.mimeType || 'image/jpeg'});

  if(typeof createImageBitmap === 'function' && blob.type !== 'image/svg+xml') {
    try {
      const bitmap = await createImageBitmap(blob);
      try {
        return drawImageCoverToDataUrl(bitmap, bitmap.width, bitmap.height, size, options);
      } finally {
        bitmap.close?.();
      }
    } catch(_err) {
      // Fall through to HTMLImageElement
    }
  }

  const scope = new ObjectURLScope();
  try {
    const url = scope.create(blob);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.decoding = 'async';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      el.src = url;
    });
    const w = img.naturalWidth || img.width || size;
    const h = img.naturalHeight || img.height || size;
    return drawImageCoverToDataUrl(img, w, h, size, options);
  } catch(_err) {
    return null;
  } finally {
    scope.dispose();
  }
}

export function renderTextCardThumbnail({title = '', lines = [], badge = '', size = 108} = {}) {
  const canvas = createThumbnailCanvas(size, size);
  if(!canvas) {
    return null;
  }
  const ctx = canvas.getContext('2d');
  if(!ctx) {
    return null;
  }

  // Crisp light paper background
  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, size, size);

  // Subtle top accent bar
  const barHeight = Math.max(4, Math.round(size * 0.055));
  ctx.fillStyle = '#3390ec';
  ctx.fillRect(0, 0, size, barHeight);

  const padX = Math.round(size * 0.09);
  let y = barHeight + Math.round(size * 0.12);
  const maxWidth = size - padX * 2;

  if(title) {
    const titleSize = Math.max(9, Math.round(size * 0.105));
    ctx.font = `600 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillStyle = '#18222d';
    const trimmedTitle = title.length > 22 ? title.slice(0, 21) + '…' : title;
    ctx.fillText(trimmedTitle, padX, y, maxWidth);
    y += Math.round(titleSize * 1.35);
  }

  const lineSize = Math.max(7, Math.round(size * 0.072));
  const lineHeight = Math.round(lineSize * 1.35);
  ctx.font = `400 ${lineSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#4e5d6c';

  const cleanLines = (lines || [])
    .map((line) => String(line || '').replace(/\t/g, '  ').trimEnd())
    .filter((line) => line.length > 0)
    .slice(0, 10);

  for(const line of cleanLines) {
    if(y > size - Math.round(size * 0.16)) {
      break;
    }
    const clipped = line.length > 36 ? line.slice(0, 35) + '…' : line;
    ctx.fillText(clipped, padX, y, maxWidth);
    y += lineHeight;
  }

  if(badge) {
    const badgeText = String(badge).toUpperCase().slice(0, 5);
    const badgeFontSize = Math.max(7, Math.round(size * 0.08));
    ctx.font = `700 ${badgeFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const textW = ctx.measureText(badgeText).width;
    const bx = size - padX - textW - 8;
    const by = size - Math.round(size * 0.18);
    const bw = textW + 8;
    const bh = badgeFontSize + 5;
    ctx.fillStyle = 'rgba(51, 144, 236, 0.14)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#2474c4';
    ctx.fillText(badgeText, bx + 4, by + badgeFontSize + 1);
  }

  return canvasToThumbnailDataUrl(canvas, 0.85);
}

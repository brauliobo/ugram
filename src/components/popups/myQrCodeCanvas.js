import {DEFAULT_BACKGROUND_SLUG} from '@config/app';
import backend from '@backend';
import {FontFamily, FontWeightBold} from '@config/font';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import ChatBackgroundPatternRenderer from '@components/chat/patternRenderer';
import roundRect from '@helpers/canvas/roundRect';
import {getColorsFromWallPaper} from '@helpers/wallPaperColors';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import appDownloadManager from '@lib/appDownloadManager';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import {AVATAR_SIZE, darkenQrInkStops, pickUsernameFontSize} from '@components/popups/myQrCodeModel';

const AVATAR_RING = 4;
const AVATAR_RADIUS = AVATAR_SIZE / 2;
const USERNAME_MIN_FONT = 12;

function getWallpaperUrl(wallPaper) {
  const colors = getColorsFromWallPaper(wallPaper);
  const slug = wallPaper?.slug;
  const colorOnly = !!colors && !slug && !wallPaper?.settings?.intensity;
  if(colorOnly || !slug)
    return undefined;
  if(slug === DEFAULT_BACKGROUND_SLUG)
    return 'assets/img/pattern.svg';
  return ChatBackgroundStore.getBackground({
    appDownloadManager,
    blur: backend.model.wallpaper.isBlur(wallPaper),
    canDownload: true,
    slug
  });
}

function drawCover(context, source, width, height) {
  const sourceWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sourceHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if(!sourceWidth || !sourceHeight)
    return;
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;
  const sourceRatio = sourceWidth / sourceHeight;
  const destinationRatio = width / height;
  if(sourceRatio > destinationRatio) {
    sw = sourceHeight * destinationRatio;
    sx = (sourceWidth - sw) / 2;
  } else if(sourceRatio < destinationRatio) {
    sh = sourceWidth / destinationRatio;
    sy = (sourceHeight - sh) / 2;
  }
  context.drawImage(source, sx, sy, sw, sh, 0, 0, width, height);
}

export async function createQrWallpaperSource(options) {
  const wallPaper = options.wallPaper;
  const colors = getColorsFromWallPaper(wallPaper);
  const intensity = wallPaper?.settings?.intensity ? wallPaper.settings.intensity / 100 : 0;
  const isPattern = backend.model.wallpaper.isPattern(wallPaper);
  const isDarkPattern = isPattern && intensity < 0;
  const gradient = colors ? ChatBackgroundGradientRenderer.create(colors) : undefined;
  let pattern;
  let patternCanvas;
  let image;
  const url = await getWallpaperUrl(wallPaper);
  if(url && isPattern) {
    pattern = ChatBackgroundPatternRenderer.getInstance({
      element: options.element,
      height: options.height,
      mask: isDarkPattern,
      url,
      width: options.width
    });
    patternCanvas = pattern.createCanvas();
    await pattern.renderToCanvas(patternCanvas);
  } else if(url) {
    image = document.createElement('img');
    await renderImageFromUrlPromise(image, url, false);
  }

  return {
    dispose() {
      if(pattern && patternCanvas)
        pattern.cleanup(patternCanvas);
      gradient?.gradientRenderer.cleanup();
      image?.removeAttribute('src');
    },
    draw(context, width, height) {
      context.save();
      if(isDarkPattern)
        context.fillStyle = '#000000';
      else
        context.fillStyle = '#000000';
      if(isDarkPattern)
        context.fillRect(0, 0, width, height);
      if(gradient?.canvas) {
        context.globalAlpha = isDarkPattern ? Math.max(.3, Math.abs(intensity) * .5) : 1;
        drawCover(context, gradient.canvas, width, height);
        context.globalAlpha = 1;
      }
      if(patternCanvas) {
        if(!isDarkPattern) {
          context.globalAlpha = Math.abs(intensity) || 1;
          context.globalCompositeOperation = 'soft-light';
        }
        drawCover(context, patternCanvas, width, height);
      } else if(image) {
        context.globalAlpha = Math.max(.3, 1 - intensity);
        drawCover(context, image, width, height);
      }
      context.restore();
    }
  };
}

function fitUsernameFontSize(context, text, maxWidth) {
  let size = pickUsernameFontSize(text);
  while(size > USERNAME_MIN_FONT) {
    context.font = `${FontWeightBold} ${size}px ${FontFamily}`;
    if(context.measureText(text).width <= maxWidth)
      return size;
    size--;
  }
  context.font = `${FontWeightBold} ${USERNAME_MIN_FONT}px ${FontFamily}`;
  return USERNAME_MIN_FONT;
}

function ellipsizeToWidth(context, text, maxWidth) {
  if(context.measureText(text).width <= maxWidth)
    return text;
  const ellipsis = '…';
  let low = 0;
  let high = text.length;
  while(low < high) {
    const middle = Math.ceil((low + high) / 2);
    if(context.measureText(text.slice(0, middle) + ellipsis).width <= maxWidth)
      low = middle;
    else
      high = middle - 1;
  }
  return text.slice(0, low) + ellipsis;
}

function drawAvatar(context, host, centerX, centerY) {
  context.save();
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(centerX, centerY, AVATAR_RADIUS + AVATAR_RING, 0, Math.PI * 2);
  context.fill();
  context.restore();
  const photo = host?.querySelector('img.avatar-photo');
  if(photo?.complete && photo.naturalWidth > 0) {
    context.save();
    context.beginPath();
    context.arc(centerX, centerY, AVATAR_RADIUS, 0, Math.PI * 2);
    context.clip();
    const sourceRatio = photo.naturalWidth / photo.naturalHeight;
    let sx = 0;
    let sy = 0;
    let sw = photo.naturalWidth;
    let sh = photo.naturalHeight;
    if(sourceRatio > 1) {
      sw = photo.naturalHeight;
      sx = (photo.naturalWidth - sw) / 2;
    } else if(sourceRatio < 1) {
      sh = photo.naturalWidth;
      sy = (photo.naturalHeight - sh) / 2;
    }
    context.drawImage(photo, sx, sy, sw, sh, centerX - AVATAR_RADIUS, centerY - AVATAR_RADIUS, AVATAR_SIZE, AVATAR_SIZE);
    context.restore();
    return;
  }
  const avatar = host?.querySelector('.avatar');
  const style = avatar ? window.getComputedStyle(avatar) : undefined;
  const colors = style?.backgroundImage.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/gi) || [];
  context.save();
  context.beginPath();
  context.arc(centerX, centerY, AVATAR_RADIUS, 0, Math.PI * 2);
  context.clip();
  if(colors.length >= 2) {
    const gradient = context.createLinearGradient(centerX, centerY - AVATAR_RADIUS, centerX, centerY + AVATAR_RADIUS);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(1, colors.at(-1));
    context.fillStyle = gradient;
  } else {
    const background = style?.backgroundColor;
    context.fillStyle = background && background !== 'rgba(0, 0, 0, 0)' ? background : 'rgb(51, 144, 236)';
  }
  context.fillRect(centerX - AVATAR_RADIUS, centerY - AVATAR_RADIUS, AVATAR_SIZE, AVATAR_SIZE);
  const abbreviation = avatar?.textContent?.trim() || '';
  if(abbreviation) {
    context.fillStyle = '#ffffff';
    context.font = `600 ${Math.round(AVATAR_RADIUS * .8)}px system-ui, -apple-system, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(abbreviation, centerX, centerY);
  }
  context.restore();
}

function composeQrWithGradient(qrCanvas, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = qrCanvas.width;
  canvas.height = qrCanvas.height;
  const context = canvas.getContext('2d');
  if(!context)
    return qrCanvas;
  const darkStops = darkenQrInkStops(stops);
  if(darkStops.length >= 2) {
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    darkStops.forEach((stop, index) => gradient.addColorStop(index / (darkStops.length - 1), stop));
    context.fillStyle = gradient;
  } else {
    context.fillStyle = darkStops[0] || '#000000';
  }
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'destination-in';
  context.drawImage(qrCanvas, 0, 0);
  return canvas;
}

export function paintQrCard(options) {
  const {avatarHost, layout, peer, qrCanvas, stops, target, username, wallpaper} = options;
  const context = target.getContext('2d');
  if(!context)
    return;
  target.width = layout.canvasW * layout.dpr;
  target.height = layout.canvasH * layout.dpr;
  context.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
  context.clearRect(0, 0, layout.canvasW, layout.canvasH);
  wallpaper?.draw(context, layout.canvasW, layout.canvasH);
  context.save();
  context.fillStyle = '#ffffff';
  roundRect(context, layout.cardX, layout.cardY, layout.cardW, layout.cardH, layout.cardR, true);
  context.restore();
  drawAvatar(context, avatarHost, layout.avatarCx, layout.avatarCy);
  if(qrCanvas) {
    context.drawImage(
      composeQrWithGradient(qrCanvas, stops),
      layout.qrX,
      layout.qrY,
      layout.qrSize,
      layout.qrSize
    );
  }
  const text = username ? `@${username.toUpperCase()}` : backend.model.peer.firstName(peer) || backend.model.peer.title(peer) || '';
  if(!text)
    return;
  context.save();
  context.textAlign = 'center';
  context.textBaseline = 'top';
  const qrInset = (layout.cardW - layout.qrSize) / 2;
  const maxWidth = layout.cardW - Math.floor(qrInset * 1.2);
  const size = fitUsernameFontSize(context, text, maxWidth);
  const shown = ellipsizeToWidth(context, text, maxWidth);
  const width = context.measureText(shown).width;
  const darkStops = darkenQrInkStops(stops);
  if(darkStops.length >= 2) {
    const gradient = context.createLinearGradient(
      layout.avatarCx - width / 2,
      layout.usernameY,
      layout.avatarCx + width / 2,
      layout.usernameY + size
    );
    darkStops.forEach((stop, index) => gradient.addColorStop(index / (darkStops.length - 1), stop));
    context.fillStyle = gradient;
  } else {
    context.fillStyle = darkStops[0] || '#000000';
  }
  context.fillText(shown, layout.avatarCx, layout.usernameY);
  context.restore();
}

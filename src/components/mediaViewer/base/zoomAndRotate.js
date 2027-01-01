import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import ButtonIcon from '@components/buttonIcon';
import SwipeHandler from '@components/swipeHandler';
import findUpClassName from '@helpers/dom/findUpClassName';
import RangeSelector from '@components/rangeSelector';
import windowSize from '@helpers/windowSize';
import {isFullScreen} from '@helpers/dom/fullScreen';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import clamp from '@helpers/number/clamp';
import debounce from '@helpers/schedulers/debounce';
import isBetween from '@helpers/number/isBetween';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import {replaceButtonIcon} from '@components/button';
import createContextMenu from '@helpers/dom/createContextMenu';
import copyMediaToClipboard, {canCopyMediaToClipboard} from '@helpers/copyMediaToClipboard';
import {canWriteClipboardItem, writeClipboardItem} from '@helpers/clipboard';
import canvasToBlob from '@helpers/canvas/canvasToBlob';
import {toastNew} from '@components/toast';
import appDownloadManager from '@lib/appDownloadManager';
import downloadsRegistry from '@lib/downloadsRegistry';
import {MIME_TYPE_EXTENSION_MAP} from '@environment/mimeTypeMap';
import {getPlatformDownloads} from '@/ugram/platform';
import backend from '@backend';
import {PhotoSizeKind} from '@backend/model';
import {
  normalizeRotation,
  ZOOM_INITIAL_VALUE,
  ZOOM_MAX_VALUE,
  ZOOM_MIN_VALUE
} from '@components/mediaViewer/base/constants';

export function initZoomControls(viewer) {
  viewer.zoomElements.container = document.createElement('div');
  viewer.zoomElements.container.classList.add('zoom-container');
  viewer.zoomElements.btnOut = ButtonIcon('zoomout', {noRipple: true});
  attachClickEvent(viewer.zoomElements.btnOut, () => viewer.addZoomStep(false));
  viewer.zoomElements.btnIn = ButtonIcon('zoomin', {noRipple: true});
  attachClickEvent(viewer.zoomElements.btnIn, () => viewer.addZoomStep(true));
  viewer.zoomElements.rangeSelector = new RangeSelector({
    step: 0.01,
    min: ZOOM_MIN_VALUE,
    max: ZOOM_MAX_VALUE,
    withTransition: true
  }, ZOOM_INITIAL_VALUE);
  viewer.zoomElements.rangeSelector.setListeners();
  viewer.zoomElements.rangeSelector.setHandlers({
    onScrub: (value) => {
      const add = value - viewer.transform.scale;
      viewer.addZoom(add);
      viewer.clampZoomDebounced?.clearTimeout();
    },
    onMouseDown: () => {
      viewer.onSwipeFirst();
    },
    onMouseUp: () => {
      viewer.onSwipeReset();
    }
  });
  viewer.zoomElements.container.append(
    viewer.zoomElements.btnOut,
    viewer.zoomElements.rangeSelector.container,
    viewer.zoomElements.btnIn
  );
  if(!IS_TOUCH_SUPPORTED) {
    viewer.wholeDiv.append(viewer.zoomElements.container);
  }
}

export function setupSwipeHandler(viewer) {
  const adjustPosition = (xDiff, yDiff) => {
    const [x, y] = [xDiff - viewer.lastDragOffset.x, yDiff - viewer.lastDragOffset.y];
    const [transform, inBoundsX, inBoundsY] = viewer.calculateOffsetBoundaries({
      x: viewer.transform.x + x,
      y: viewer.transform.y + y,
      scale: viewer.transform.scale
    });
    viewer.lastDragDelta = {x, y};
    viewer.lastDragOffset = {x: xDiff, y: yDiff};
    viewer.setTransform(transform);
    return {inBoundsX, inBoundsY};
  };
  const setLastGestureTime = debounce(() => {
    viewer.lastGestureTime = Date.now();
  }, 500, false, true);
  viewer.clampZoomDebounced = debounce(() => {
    viewer.onSwipeReset();
  }, 300, false, true);

  viewer.swipeHandler = new SwipeHandler({
    element: viewer.wholeDiv,
    onReset: viewer.onSwipeReset,
    onFirstSwipe: viewer.onSwipeFirst,
    onSwipe: (xDiff, yDiff, e, cancelDrag) => {
      if(isFullScreen()) {
        return;
      }
      if(viewer.isZooming && !viewer.isZoomingNow) {
        setLastGestureTime();
        viewer.draggingType = e.type;
        const {inBoundsX, inBoundsY} = adjustPosition(xDiff, yDiff);
        cancelDrag?.(!inBoundsX, !inBoundsY);
        return;
      }
      if(viewer.isZoomingNow || !IS_TOUCH_SUPPORTED) {
        return;
      }
      const percents = Math.abs(xDiff) / windowSize.width;
      if(percents > 0.2 || Math.abs(xDiff) > 125) {
        if(xDiff > 0) {
          viewer.buttons.prev.click();
        } else {
          viewer.buttons.next.click();
        }
        return true;
      }
      const percentsY = Math.abs(yDiff) / windowSize.height;
      if(percentsY > 0.2 || Math.abs(yDiff) > 125) {
        viewer.close();
        return true;
      }
      return false;
    },
    onZoom: viewer.onZoom,
    onDoubleClick: ({centerX, centerY}) => {
      if(viewer.isZooming) {
        viewer.resetZoom();
      } else {
        viewer.changeZoomByPosition(centerX, centerY, ZOOM_INITIAL_VALUE + 2);
      }
    },
    verifyTouchTarget: (e) => {
      if(isFullScreen() ||
        findUpAsChild(e.target, viewer.zoomElements.container) ||
        findUpClassName(e.target, 'ckin__controls') ||
        findUpClassName(e.target, 'media-viewer-caption') ||
        findUpClassName(e.target, 'media-viewer-album-thumbs') ||
        (findUpClassName(e.target, 'media-viewer-topbar') && e.type !== 'wheel')) {
        return false;
      }
      return true;
    },
    cursor: ''
  });
}

export function onSwipeFirst(viewer, e) {
  viewer.lastDragOffset = viewer.lastDragDelta = {x: 0, y: 0};
  viewer.lastTransform = Object.assign({}, viewer.transform);
  if(e?.type !== 'wheel' || !viewer.ctrlKeyDown) {
    viewer.moversContainer.classList.add('no-transition');
    viewer.zoomElements.rangeSelector.container.classList.remove('with-transition');
  }
  viewer.isGesturingNow = true;
  viewer.lastGestureTime = Date.now();
  viewer.clampZoomDebounced.clearTimeout();
  if(!viewer.lastTransform.x && !viewer.lastTransform.y && !viewer.isZooming) {
    viewer.initialContentRect = viewer.content.media.getBoundingClientRect();
  }
}

export function onSwipeReset(viewer, e) {
  viewer.moversContainer.classList.remove('no-transition');
  viewer.zoomElements.rangeSelector.container.classList.add('with-transition');
  viewer.clampZoomDebounced.clearTimeout();
  if(e?.type === 'mouseup' && viewer.draggingType === 'mousemove') {
    viewer.ignoreNextClick = true;
  }
  const {draggingType} = viewer;
  viewer.isZoomingNow = false;
  viewer.isGesturingNow = false;
  viewer.draggingType = undefined;
  if(viewer.closing) {
    return;
  }
  if(viewer.transform.scale > ZOOM_INITIAL_VALUE) {
    const s1 = Math.min(viewer.transform.scale, ZOOM_MAX_VALUE);
    const scaleFactor = s1 / viewer.transform.scale;
    let x1 = viewer.transform.x * scaleFactor + (viewer.lastZoomCenter.x - scaleFactor * viewer.lastZoomCenter.x);
    let y1 = viewer.transform.y * scaleFactor + (viewer.lastZoomCenter.y - scaleFactor * viewer.lastZoomCenter.y);
    if(draggingType && draggingType !== 'wheel' && viewer.lastTransform.scale === viewer.transform.scale) {
      const k = 0.1;
      const elapsedTime = Math.max(1, Date.now() - viewer.lastGestureTime);
      const Vx = Math.abs(viewer.lastDragOffset.x) / elapsedTime;
      const Vy = Math.abs(viewer.lastDragOffset.y) / elapsedTime;
      x1 -= Math.abs(viewer.lastDragOffset.x) * Vx * k * -viewer.lastDragDelta.x;
      y1 -= Math.abs(viewer.lastDragOffset.y) * Vy * k * -viewer.lastDragDelta.y;
    }
    const [transform] = viewer.calculateOffsetBoundaries({x: x1, y: y1, scale: s1});
    viewer.lastTransform = transform;
    viewer.setTransform(transform);
  } else if(viewer.transform.scale < ZOOM_INITIAL_VALUE) {
    viewer.resetZoom();
  }
}

export function onZoom(viewer, {
  initialCenterX,
  initialCenterY,
  zoom,
  zoomAdd,
  currentCenterX,
  currentCenterY,
  dragOffsetX,
  dragOffsetY,
  zoomFactor
}) {
  initialCenterX ||= windowSize.width / 2;
  initialCenterY ||= windowSize.height / 2;
  currentCenterX ||= windowSize.width / 2;
  currentCenterY ||= windowSize.height / 2;
  viewer.isZoomingNow = true;
  const zoomMaxBounceValue = ZOOM_MAX_VALUE * 3;
  const scale = zoomAdd !== undefined ?
    clamp(viewer.lastTransform.scale + zoomAdd, ZOOM_MIN_VALUE, zoomMaxBounceValue) :
    (zoom ?? clamp(viewer.lastTransform.scale * zoomFactor, ZOOM_MIN_VALUE, zoomMaxBounceValue));
  const scaleFactor = scale / viewer.lastTransform.scale;
  const offsetX = Math.abs(Math.min(viewer.lastTransform.x, 0));
  const offsetY = Math.abs(Math.min(viewer.lastTransform.y, 0));
  viewer.lastZoomCenter = {x: currentCenterX, y: currentCenterY};
  const scaledCenterX = offsetX + initialCenterX;
  const scaledCenterY = offsetY + initialCenterY;
  const {scaleOffsetX, scaleOffsetY} = viewer.calculateScaleOffset({x: scaledCenterX, y: scaledCenterY, scale: scaleFactor});
  const [transform] = viewer.calculateOffsetBoundaries({
    x: viewer.lastTransform.x + scaleOffsetX + dragOffsetX,
    y: viewer.lastTransform.y + scaleOffsetY + dragOffsetY,
    scale
  });
  viewer.setTransform(transform);
}

export function calculateOffsetBoundaries(viewer, {x, y, scale}, offsetTop = 0) {
  if(!viewer.initialContentRect) {
    return [{x, y, scale}, true, true];
  }
  const {minX, maxX, minY, maxY} = viewer.getZoomBoundaries(scale, offsetTop);
  const inBoundsX = isBetween(x, maxX, minX);
  x = clamp(x, maxX, minX);
  const inBoundsY = isBetween(y, maxY, minY);
  y = clamp(y, maxY, minY);
  return [{x, y, scale}, inBoundsX, inBoundsY];
}

export function setZoomValue(viewer, value = viewer.transform.scale) {
  viewer.initialContentRect ??= viewer.content.media.getBoundingClientRect();
  if(value === ZOOM_INITIAL_VALUE) {
    viewer.transform.x = 0;
    viewer.transform.y = 0;
  }
  viewer.applyMoversTransform(value);
  viewer.zoomElements.btnOut.classList.toggle('inactive', value <= ZOOM_MIN_VALUE);
  viewer.zoomElements.btnIn.classList.toggle('inactive', value >= ZOOM_MAX_VALUE);
  viewer.toggleZoom(value !== ZOOM_INITIAL_VALUE);
}

export function toggleZoom(viewer, enable) {
  const isVisible = viewer.isZooming;
  const auto = enable === undefined;
  if(viewer.zoomElements.rangeSelector.mousedown || viewer.ctrlKeyDown) {
    enable = true;
  }
  enable ??= !isVisible;
  if(isVisible === enable) {
    return;
  }
  replaceButtonIcon(viewer.buttons.zoomin, !enable ? 'zoomin' : 'zoomout');
  viewer.zoomElements.container.classList.toggle('is-visible', viewer.isZooming = enable);
  viewer.wholeDiv.classList.toggle('is-zooming', enable);
  if(auto || !enable) {
    const zoomValue = enable ? viewer.transform.scale : ZOOM_INITIAL_VALUE;
    viewer.setZoomValue(zoomValue);
    viewer.zoomElements.rangeSelector.setProgress(zoomValue);
  }
  viewer.updateVideoControlsLock();
}

export function getZoomBoundaries(viewer, scale = viewer.transform.scale, offsetTop = 0) {
  if(!viewer.initialContentRect) {
    return {minX: 0, maxX: 0, minY: 0, maxY: 0};
  }
  const centerX = (windowSize.width - windowSize.width * scale) / 2;
  const centerY = (windowSize.height - windowSize.height * scale) / 2;
  const rect = viewer.getDisplayRect();
  const minX = Math.max(-rect.left * scale, centerX);
  const maxX = windowSize.width - rect.right * scale;
  const minY = Math.max(-rect.top * scale + offsetTop, centerY);
  const maxY = windowSize.height - rect.bottom * scale;
  return {minX, maxX, minY, maxY};
}

export function buildMoversTransform(viewer, scaleValue = viewer.transform.scale) {
  const {x, y} = viewer.transform;
  const fit = viewer.getRotationFitScale();
  const {x: cx, y: cy} = viewer.getMediaCenter();
  const flipScaleX = viewer.flipX ? -1 : 1;
  const flipScaleY = viewer.flipY ? -1 : 1;
  const flipPart = flipScaleX !== 1 || flipScaleY !== 1 ? ` scale(${flipScaleX}, ${flipScaleY})` : '';
  return `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0px) scale(${scaleValue.toFixed(3)}) ` +
    `translate(${cx.toFixed(3)}px, ${cy.toFixed(3)}px)${flipPart} rotate(${viewer.rotation}deg) scale(${fit.toFixed(5)}) translate(${(-cx).toFixed(3)}px, ${(-cy).toFixed(3)}px)`;
}

export function getMediaCenter(viewer) {
  const rect = viewer.initialContentRect ?? viewer.content.media.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2
  };
}

export function getRotationFitScale(viewer, rotation = viewer.rotation) {
  const normalized = normalizeRotation(rotation);
  if(normalized !== 90 && normalized !== 270) {
    return 1;
  }
  const rect = viewer.initialContentRect ?? viewer.content.media.getBoundingClientRect();
  const {width, height} = rect;
  if(!width || !height) {
    return 1;
  }
  const box = viewer.mediaBoxSize;
  return Math.min(box.width / height, box.height / width);
}

export function getDisplayRect(viewer) {
  const rect = viewer.initialContentRect ?? viewer.content.media.getBoundingClientRect();
  if(!viewer.rotation) {
    return rect;
  }
  const normalized = normalizeRotation(viewer.rotation);
  const swap = normalized === 90 || normalized === 270;
  const fit = viewer.getRotationFitScale();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const width = (swap ? rect.height : rect.width) * fit;
  const height = (swap ? rect.width : rect.height) * fit;
  return {
    left: cx - width / 2,
    right: cx + width / 2,
    top: cy - height / 2,
    bottom: cy + height / 2,
    width,
    height
  };
}

function ensureMoversTransformInitialized(viewer) {
  if(!viewer.moversContainer.style.transform) {
    viewer.moversContainer.classList.add('no-transition');
    viewer.applyMoversTransform();
    void viewer.moversContainer.offsetLeft;
    viewer.moversContainer.classList.remove('no-transition');
  }
}

export function rotateMedia(viewer) {
  ensureMoversTransformInitialized(viewer);
  viewer.rotation -= 90;
  viewer.applyMoversTransform();
  viewer.updateVideoControlsLock();
}

export function flipMedia(viewer, axis) {
  ensureMoversTransformInitialized(viewer);
  if(axis === 'x' || axis === 'horizontal') {
    viewer.flipX = !viewer.flipX;
  } else if(axis === 'y' || axis === 'vertical') {
    viewer.flipY = !viewer.flipY;
  }
  viewer.applyMoversTransform();
  viewer.updateVideoControlsLock();
}

export function flipMediaHorizontal(viewer) {
  flipMedia(viewer, 'x');
}

export function flipMediaVertical(viewer) {
  flipMedia(viewer, 'y');
}

export function resetFlip(viewer, noTransition = true) {
  if(!viewer.flipX && !viewer.flipY) {
    return;
  }
  viewer.flipX = false;
  viewer.flipY = false;
  if(noTransition) {
    viewer.moversContainer.classList.add('no-transition');
  }
  if(!viewer.isZooming && !viewer.isRotated()) {
    viewer.moversContainer.style.transform = '';
  } else {
    viewer.applyMoversTransform();
  }
  if(noTransition) {
    void viewer.moversContainer.offsetLeft;
    viewer.moversContainer.classList.remove('no-transition');
  }
  viewer.updateVideoControlsLock();
}

function hasShowInFolderMethod(downloads) {
  return !!downloads && (
    typeof downloads.showInFolder === 'function' ||
    typeof downloads.showItemInFolder === 'function' ||
    typeof downloads.openFolder === 'function'
  );
}

export function getPlatformDownloadsHelper() {
  const downloads = getPlatformDownloads();
  if(!downloads || typeof downloads !== 'object') {
    return undefined;
  }
  if(
    typeof downloads.saveFileAs === 'function' ||
    typeof downloads.saveToDownloads === 'function' ||
    hasShowInFolderMethod(downloads)
  ) {
    return downloads;
  }
  return undefined;
}

export {getPlatformDownloadsHelper as getElectronDownloadsHelper};

function resolveTargetMedia(viewer) {
  const target = viewer.target;
  if(!target) {
    return undefined;
  }
  if(target.media) {
    return target.media;
  }
  if(target.photo) {
    return target.photo;
  }
  if(target.message) {
    return backend.model.message.media(target.message, true, target.index);
  }
  return undefined;
}

function resolveExplicitMediaFileName(media) {
  const directName = backend.model.media.documentName(media);
  if(typeof directName === 'string' && directName.trim()) {
    return directName.trim();
  }
  const attrName = backend.model.media.fileName(media);
  if(typeof attrName === 'string' && attrName.trim()) {
    return attrName.trim();
  }
  return '';
}

function resolveMediaFilePathOrName(target, media) {
  if(target?.filePath) {
    return target.filePath;
  }
  if(target?.path) {
    return target.path;
  }
  return resolveExplicitMediaFileName(media);
}

function isAbsolutePath(filePath) {
  if(typeof filePath !== 'string') {
    return false;
  }
  const trimmed = filePath.trim();
  if(!trimmed) {
    return false;
  }
  return trimmed.startsWith('/') ||
    /^[a-zA-Z]:[\\/]/.test(trimmed) ||
    trimmed.startsWith('\\\\');
}

function resolveDirectAbsolutePath(target) {
  if(isAbsolutePath(target?.filePath)) {
    return target.filePath.trim();
  }
  if(isAbsolutePath(target?.path)) {
    return target.path.trim();
  }
  return '';
}

function resolvePhotoThumb(media) {
  if(!backend.model.media.isPhoto(media)) {
    return undefined;
  }
  const chosen = backend.model.media.choosePhotoSize(media, 2560, 2560);
  if(chosen && backend.model.media.photoSizeKind(chosen) !== PhotoSizeKind.EMPTY) {
    return chosen;
  }
  const sizes = media.sizes || media.thumbs;
  if(Array.isArray(sizes)) {
    for(let i = sizes.length - 1; i >= 0; --i) {
      const size = sizes[i];
      if(size && backend.model.media.photoSizeKind(size) !== PhotoSizeKind.EMPTY) {
        return size;
      }
    }
  }
  return undefined;
}

function resolveExtensionFromMimeType(mimeType) {
  if(typeof mimeType !== 'string' || !mimeType.trim()) {
    return '';
  }
  const normalized = mimeType.split(';')[0].trim().toLowerCase();
  return MIME_TYPE_EXTENSION_MAP[normalized] || '';
}

function resolveMediaMimeType(viewer, media, blob) {
  if(typeof blob?.type === 'string' && blob.type.trim()) {
    return blob.type.trim();
  }
  const mediaMimeType = backend.model.media.mimeType(media);
  if(typeof mediaMimeType === 'string' && mediaMimeType.trim()) {
    return mediaMimeType.trim();
  }
  if(backend.model.media.isPhoto(media)) {
    return 'image/jpeg';
  }
  const rendered = viewer.content?.mover?.querySelector('video, img, canvas');
  if(rendered instanceof HTMLVideoElement) {
    return 'video/mp4';
  }
  if(rendered instanceof HTMLImageElement || rendered instanceof HTMLCanvasElement) {
    return 'image/png';
  }
  return '';
}

function buildMediaFileName(media, mimeType) {
  const explicit = resolveExplicitMediaFileName(media);
  if(explicit) {
    return explicit;
  }
  const ext = resolveExtensionFromMimeType(mimeType);
  const mediaId = media?.id !== undefined && media?.id !== null && String(media.id).trim()
    ? String(media.id).trim()
    : '';
  if(backend.model.media.isPhoto(media)) {
    return `photo_${mediaId || Date.now()}.${ext || 'jpg'}`;
  }
  if(mimeType.startsWith('video/')) {
    return `video_${mediaId || Date.now()}.${ext || 'mp4'}`;
  }
  return `media_${mediaId || Date.now()}${ext ? `.${ext}` : ''}`;
}

async function renderedElementToPngBlob(viewer) {
  const source = viewer.content?.mover?.querySelector('img, canvas');
  if(!source) {
    return null;
  }
  if(source instanceof HTMLCanvasElement) {
    return await canvasToBlob(source, 'image/png');
  }
  const canvas = document.createElement('canvas');
  const width = source instanceof HTMLImageElement ? (source.naturalWidth || source.width) : source.width;
  const height = source instanceof HTMLImageElement ? (source.naturalHeight || source.height) : source.height;
  if(!width || !height) {
    return null;
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if(!ctx) {
    return null;
  }
  ctx.drawImage(source, 0, 0, width, height);
  return await canvasToBlob(canvas, 'image/png');
}

async function resolveMediaBlobFromDom(viewer) {
  const mediaEl = viewer.content?.mover?.querySelector('img, video');
  const src = mediaEl?.currentSrc || mediaEl?.getAttribute?.('src') || mediaEl?.src;
  if(typeof src === 'string' && src.trim() && typeof fetch === 'function') {
    try {
      const response = await fetch(src);
      if(response?.ok) {
        const blob = await response.blob();
        if(blob && blob.size > 0) {
          return blob;
        }
      }
    } catch{}
  }
  try {
    return await renderedElementToPngBlob(viewer);
  } catch{
    return null;
  }
}

async function blobToUint8Array(blob) {
  if(!blob) {
    return null;
  }
  if(blob instanceof Uint8Array) {
    return blob;
  }
  if(typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if(typeof Response === 'function') {
    return new Uint8Array(await new Response(blob).arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

async function resolveMediaBlobAndName(viewer) {
  const media = resolveTargetMedia(viewer);
  let blob = null;

  if(media && typeof appDownloadManager?.downloadMedia === 'function') {
    const thumb = resolvePhotoThumb(media);
    try {
      const downloaded = await appDownloadManager.downloadMedia({
        media,
        ...(thumb ? {thumb} : {})
      });
      if(downloaded instanceof Blob || (downloaded && typeof downloaded.arrayBuffer === 'function')) {
        blob = downloaded;
      }
    } catch{}
  }

  if(!blob) {
    blob = await resolveMediaBlobFromDom(viewer);
  }

  const mimeType = resolveMediaMimeType(viewer, media, blob);
  const fileName = buildMediaFileName(media, mimeType);
  return {blob, fileName, mimeType, media};
}

function isCompletedHistoryEntry(entry) {
  if(!entry || !isAbsolutePath(entry.filePath)) {
    return false;
  }
  if(entry.status && entry.status !== 'completed') {
    return false;
  }
  if(entry.state && entry.state !== 'completed') {
    return false;
  }
  return true;
}

function findMatchingEntryFilePath(entries, target, media) {
  if(!Array.isArray(entries) || !entries.length) {
    return '';
  }
  const hasPeerMid = target?.peerId !== undefined && target?.mid !== undefined;
  const targetPeerId = hasPeerMid ? String(target.peerId) : '';
  const targetMid = hasPeerMid ? Number(target.mid) : NaN;

  if(hasPeerMid && Number.isFinite(targetMid)) {
    const peerMatch = entries.find((entry) =>
      isCompletedHistoryEntry(entry) &&
      entry.peerId !== undefined &&
      entry.mid !== undefined &&
      String(entry.peerId) === targetPeerId &&
      Number(entry.mid) === targetMid
    );
    if(peerMatch) {
      return peerMatch.filePath.trim();
    }
  }

  const candidateNames = new Set();
  const explicitName = resolveExplicitMediaFileName(media);
  if(explicitName) {
    candidateNames.add(explicitName);
  }
  if(backend.model.media.isPhoto(media) && media.id !== undefined && media.id !== null) {
    candidateNames.add(`photo_${String(media.id).trim()}.jpg`);
  }
  if(!candidateNames.size) {
    return '';
  }

  const nameMatch = entries.find((entry) =>
    isCompletedHistoryEntry(entry) && (
      candidateNames.has(entry.displayName?.trim?.() || '') ||
      candidateNames.has(entry.fileName?.trim?.() || '')
    )
  );
  return nameMatch ? nameMatch.filePath.trim() : '';
}

function findRegisteredFilePath(target, media) {
  const items = typeof downloadsRegistry?.getItems === 'function'
    ? downloadsRegistry.getItems()
    : downloadsRegistry?.getSnapshot?.()?.items;
  return findMatchingEntryFilePath(items, target, media);
}

async function findHistoryFilePath(downloads, target, media) {
  if(typeof downloads?.getHistory !== 'function') {
    return '';
  }
  try {
    const history = await downloads.getHistory();
    return findMatchingEntryFilePath(history, target, media);
  } catch{
    return '';
  }
}

function invokeShowInFolder(downloads, targetPath) {
  if(typeof downloads.showInFolder === 'function') {
    return downloads.showInFolder(targetPath);
  }
  if(typeof downloads.showItemInFolder === 'function') {
    return downloads.showItemInFolder(targetPath);
  }
  if(typeof downloads.openFolder === 'function') {
    return downloads.openFolder(targetPath);
  }
  return {ok: false, error: 'Show in folder unavailable'};
}

async function copyRenderedImageFallback(viewer) {
  const blob = await renderedElementToPngBlob(viewer);
  if(!blob) {
    return;
  }
  await writeClipboardItem({'image/png': blob});
}

export function canCopyCurrentImage(viewer) {
  if(viewer.live || viewer.wholeDiv.classList.contains('no-forwards')) {
    return false;
  }
  if(viewer.buttons.copy) {
    return !viewer.buttons.copy.classList.contains('hide');
  }
  const media = resolveTargetMedia(viewer);
  if(media) {
    return canCopyMediaToClipboard(media);
  }
  return !!viewer.content.mover?.querySelector('img, canvas') && canWriteClipboardItem('image/png');
}

export function copyCurrentImage(viewer, e) {
  if(typeof viewer.onCopyMediaClick === 'function') {
    viewer.onCopyMediaClick(e);
    return;
  }
  const media = resolveTargetMedia(viewer);
  const copyPromise = media && canCopyMediaToClipboard(media) ?
    copyMediaToClipboard(media) :
    copyRenderedImageFallback(viewer);
  void Promise.resolve(copyPromise).then(() => {
    toastNew({langPackKey: 'MediaCopied'});
  }).catch(() => {
    toastNew({langPackKey: 'MediaCopyFailed'});
  });
}

async function saveCurrentMediaAs(viewer, e) {
  const downloads = getPlatformDownloadsHelper();
  if(typeof downloads?.saveFileAs !== 'function') {
    viewer.onDownloadClick?.(e);
    return undefined;
  }

  try {
    const {blob, fileName, mimeType} = await resolveMediaBlobAndName(viewer);
    if(!blob) {
      viewer.onDownloadClick?.(e);
      return undefined;
    }

    const data = await blobToUint8Array(blob);
    const res = await downloads.saveFileAs({
      fileName,
      displayName: fileName,
      mimeType,
      data,
      ...(viewer.target?.peerId !== undefined ? {peerId: viewer.target.peerId} : {}),
      ...(viewer.target?.mid !== undefined ? {mid: viewer.target.mid} : {})
    });

    if(res?.ok && res.filePath) {
      if(viewer.target) {
        viewer.target.filePath = res.filePath;
      }
      return res;
    }
    if(res?.canceled && !res?.error) {
      return res;
    }
    if(res?.ok === false) {
      viewer.onDownloadClick?.(e);
    }
    return res;
  } catch{
    viewer.onDownloadClick?.(e);
    return undefined;
  }
}

export async function showCurrentMediaInFolder(viewer) {
  const downloads = getPlatformDownloadsHelper();
  if(!hasShowInFolderMethod(downloads)) {
    return false;
  }

  const media = resolveTargetMedia(viewer);
  const existingPath = resolveDirectAbsolutePath(viewer.target) ||
    findRegisteredFilePath(viewer.target, media) ||
    await findHistoryFilePath(downloads, viewer.target, media);

  if(existingPath) {
    try {
      const res = await invokeShowInFolder(downloads, existingPath);
      if(res?.ok !== false) {
        if(viewer.target) {
          viewer.target.filePath = existingPath;
        }
        return true;
      }
    } catch{}
    if(viewer.target?.filePath === existingPath) {
      delete viewer.target.filePath;
    }
  }

  if(typeof downloads.saveToDownloads === 'function') {
    try {
      const {blob, fileName, mimeType} = await resolveMediaBlobAndName(viewer);
      if(!blob) {
        return false;
      }
      const data = await blobToUint8Array(blob);
      const saved = await downloads.saveToDownloads({
        fileName,
        displayName: fileName,
        mimeType,
        data,
        ...(viewer.target?.peerId !== undefined ? {peerId: viewer.target.peerId} : {}),
        ...(viewer.target?.mid !== undefined ? {mid: viewer.target.mid} : {})
      });
      if(saved?.ok !== false && saved?.filePath) {
        if(viewer.target) {
          viewer.target.filePath = saved.filePath;
        }
        const revealRes = await invokeShowInFolder(downloads, saved.filePath);
        return revealRes?.ok !== false;
      }
    } catch{
      return false;
    }
    return false;
  }

  try {
    const fallbackTarget = resolveMediaFilePathOrName(viewer.target, media);
    const res = await invokeShowInFolder(downloads, fallbackTarget);
    return res?.ok !== false;
  } catch{
    return false;
  }
}

export function attachedPacksButton(viewer) {
  return {
    icon: 'stickers_face',
    text: 'Context.ViewStickerSet',
    verify: () => backend.supports('stickers') && backend.model.media.hasAttachedPacks(resolveTargetMedia(viewer)),
    onClick: async() => {
      const media = resolveTargetMedia(viewer);
      try {
        const packs = await backend.stickers.getAttachedPacks(media);
        if(media !== resolveTargetMedia(viewer)) return;
        if(!packs.length) return toastNew({langPackKey: 'NoStickersFound'});
        const {default: showStickersPopup} = await import('@components/popups/stickers');
        showStickersPopup(packs.map(({set}) => backend.model.input.stickerSetBySet(set)));
      } catch{
        toastNew({langPackKey: 'Error.AnError'});
      }
    }
  };
}

export function buildMediaViewerContextMenuButtons(viewer) {
  return [{
    icon: 'copy',
    regularText: 'Copy Image',
    className: 'media-viewer-context-copy',
    verify: () => canCopyCurrentImage(viewer),
    onClick: (e) => copyCurrentImage(viewer, e)
  }, attachedPacksButton(viewer), {
    icon: 'flip_image_horizontal',
    regularText: 'Flip Horizontal',
    className: 'media-viewer-context-flip-x',
    separator: true,
    verify: () => !viewer.live,
    onClick: () => viewer.flipMediaHorizontal()
  }, {
    icon: 'flip',
    regularText: 'Flip Vertical',
    className: 'media-viewer-context-flip-y',
    verify: () => !viewer.live,
    onClick: () => viewer.flipMediaVertical()
  }, {
    icon: 'rotate_left',
    regularText: 'Rotate Left',
    className: 'media-viewer-context-rotate',
    verify: () => !viewer.live,
    onClick: () => viewer.rotateMedia()
  }, {
    icon: 'download',
    regularText: 'Save As',
    className: 'media-viewer-context-download',
    separator: true,
    verify: () => !viewer.live &&
      !viewer.wholeDiv.classList.contains('no-forwards') &&
      !viewer.buttons.download?.classList.contains('hide') &&
      (typeof viewer.onDownloadClick === 'function' || typeof getPlatformDownloadsHelper()?.saveFileAs === 'function'),
    onClick: (e) => {
      void saveCurrentMediaAs(viewer, e);
    }
  }, {
    icon: 'folder',
    regularText: 'Show in Folder',
    className: 'media-viewer-context-show-in-folder',
    verify: () => !viewer.live &&
      !viewer.wholeDiv.classList.contains('no-forwards') &&
      hasShowInFolderMethod(getPlatformDownloadsHelper()),
    onClick: () => {
      void showCurrentMediaInFolder(viewer);
    }
  }];
}

export function setupMediaViewerContextMenu(viewer) {
  viewer.contextMenu?.destroy();
  viewer.contextMenu = createContextMenu({
    listenTo: viewer.wholeDiv,
    middleware: viewer.middlewareHelper.get(),
    findElement: (e) => {
      const target = e.target;
      if(!target ||
        findUpClassName(target, 'media-viewer-topbar') ||
        findUpClassName(target, 'media-viewer-caption') ||
        findUpClassName(target, 'media-viewer-album-thumbs') ||
        findUpClassName(target, 'zoom-container') ||
        findUpClassName(target, 'btn-menu') ||
        findUpClassName(target, 'popup') ||
        findUpClassName(target, 'ckin__controls') ||
        findUpClassName(target, 'admin-popup-container')) {
        return null;
      }
      return viewer.content.mover || viewer.moversContainer || viewer.wholeDiv;
    },
    buttons: viewer.getContextMenuButtons()
  });
}

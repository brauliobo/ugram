import backend from '@backend';
import appDownloadManager from '@lib/appDownloadManager';
import {loadMediaViewerStoryboard} from '@components/mediaViewer/storyboard';

export const ZOOM_STEP = 0.5;
export const ZOOM_INITIAL_VALUE = 1;
export const ZOOM_MIN_VALUE = 0.5;
export const ZOOM_MAX_VALUE = 4;
export const OPEN_TRANSITION_TIME = 200;
export const MOVE_TRANSITION_TIME = 350;
export const USE_MEDIA_VIEWER_CLIP_PATH = true;
export const NO_MEDIA_VIEWER_CLIP_PATH = 'inset(0px)';

export const RESERVE_TOP_DESKTOP = 80;
export const RESERVE_BOTTOM_DESKTOP = 110;
export const RESERVE_TOP_MOBILE = 0;
export const RESERVE_BOTTOM_MOBILE = 0;
export const VIDEO_MIN_WIDTH = 420;
export const MEDIA_VIEWER_CLASSNAME = 'media-viewer';

export const FLOATING_CONTEXTS = [{
  trigger: 'profile-avatars-container',
  layers: [
    {containerClass: 'profile-avatars-container', selectors: '.profile-avatars-info, .profile-avatars-gradient, .profile-music-container'},
    {containerClass: 'sidebar-slider-item', selectors: ':scope > .sidebar-header'}
  ]
}, {
  trigger: 'bubble',
  layers: [{containerClass: 'bubble', selectors: '.video-time, .time.is-floating, .video-play'}]
}, {
  trigger: 'grid-item',
  layers: [{containerClass: 'grid-item', selectors: '.video-time, .time.is-floating, .video-play'}]
}];

export function normalizeRotation(rotation) {
  return ((rotation % 360) + 360) % 360;
}

export async function prepareStoryboard({message, middleware}) {
  if(!message?.media) {
    return;
  }
  const altDocuments = backend.model.media.alternativeDocuments(message.media);
  const mapDoc = altDocuments.find((d) => backend.model.media.mimeType(d) === 'application/x-tgstoryboardmap');
  if(!mapDoc) {
    return;
  }
  const docId = (backend.model.media.documentName(mapDoc) || backend.model.media.fileName(mapDoc))?.split(':')[1];
  const doc = altDocuments.find((d) => d.id === docId);
  if(!doc) {
    return;
  }
  try {
    const [imageUrl, mapFile] = await Promise.all([
      appDownloadManager.downloadMediaURL({media: doc}),
      appDownloadManager.downloadMedia({media: mapDoc})
    ]);
    if(!middleware() || !imageUrl || !mapFile) {
      return;
    }
    return loadMediaViewerStoryboard({imageUrl, mapFile, middleware});
  } catch{
    return;
  }
}

export function computeEffectiveCornerRadii(element, elementRect, clippingBoundary) {
  const TOLERANCE = 1.5;
  const radii = [0, 0, 0, 0];
  const elementStyle = window.getComputedStyle(element);
  radii[0] = parseFloat(elementStyle.borderTopLeftRadius) || 0;
  radii[1] = parseFloat(elementStyle.borderTopRightRadius) || 0;
  radii[2] = parseFloat(elementStyle.borderBottomRightRadius) || 0;
  radii[3] = parseFloat(elementStyle.borderBottomLeftRadius) || 0;
  let ancestor = element.parentElement;
  let depth = 0;
  while(ancestor && ancestor !== document.body && depth++ < 12) {
    const aStyle = window.getComputedStyle(ancestor);
    if(aStyle.overflow !== 'visible') {
      const aTL = parseFloat(aStyle.borderTopLeftRadius) || 0;
      const aTR = parseFloat(aStyle.borderTopRightRadius) || 0;
      const aBR = parseFloat(aStyle.borderBottomRightRadius) || 0;
      const aBL = parseFloat(aStyle.borderBottomLeftRadius) || 0;
      if(aTL || aTR || aBR || aBL) {
        const aRect = ancestor.getBoundingClientRect();
        const sameLeft = Math.abs(elementRect.left - aRect.left) < TOLERANCE;
        const sameRight = Math.abs(elementRect.right - aRect.right) < TOLERANCE;
        const sameTop = Math.abs(elementRect.top - aRect.top) < TOLERANCE;
        const sameBottom = Math.abs(elementRect.bottom - aRect.bottom) < TOLERANCE;
        if(aTL && sameLeft && sameTop) radii[0] = Math.max(radii[0], aTL);
        if(aTR && sameRight && sameTop) radii[1] = Math.max(radii[1], aTR);
        if(aBR && sameRight && sameBottom) radii[2] = Math.max(radii[2], aBR);
        if(aBL && sameLeft && sameBottom) radii[3] = Math.max(radii[3], aBL);
      }
    }
    if(ancestor === clippingBoundary) {
      break;
    }
    ancestor = ancestor.parentElement;
  }
  return radii;
}

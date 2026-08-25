import clamp from '@helpers/number/clamp';
import {getSnappedViewportsScale, snapToViewport} from '@components/mediaEditor/utils';

export const MEDIA_EDITOR_CROP_MARGIN = Object.freeze({bottom: 120, side: 60, top: 60});
export const MEDIA_EDITOR_MAX_SCALE = 20;

export function getMediaEditorCropViewport(canvasSize) {
  const [width = 0, height = 0] = canvasSize || [];
  return {
    height: Math.max(0, height - MEDIA_EDITOR_CROP_MARGIN.top - MEDIA_EDITOR_CROP_MARGIN.bottom),
    left: MEDIA_EDITOR_CROP_MARGIN.side,
    top: MEDIA_EDITOR_CROP_MARGIN.top,
    width: Math.max(0, width - MEDIA_EDITOR_CROP_MARGIN.side * 2)
  };
}

export function getMediaEditorCropRect(canvasSize, ratio) {
  const viewport = getMediaEditorCropViewport(canvasSize);
  const [width, height] = snapToViewport(ratio || 1, viewport.width, viewport.height);
  return {
    height,
    left: viewport.left + (viewport.width - width) / 2,
    top: viewport.top + (viewport.height - height) / 2,
    width
  };
}

export function normalizeMediaEditorPoint(point, canvasSize, pixelRatio, transform) {
  const [width, height] = canvasSize.map(value => value * pixelRatio);
  const local = [
    (point[0] * pixelRatio - transform.translation[0] - width / 2) / transform.scale,
    (point[1] * pixelRatio - transform.translation[1] - height / 2) / transform.scale
  ];
  const sine = Math.sin(transform.rotation);
  const cosine = Math.cos(transform.rotation);
  return [local[0] * cosine + local[1] * sine, local[1] * cosine - local[0] * sine];
}

export function processMediaEditorPoint(point, canvasSize, pixelRatio, transform, densityAware = true) {
  const [width, height] = canvasSize.map(value => value * pixelRatio);
  const sine = Math.sin(-transform.rotation);
  const cosine = Math.cos(-transform.rotation);
  const rotated = [point[0] * cosine + point[1] * sine, point[1] * cosine - point[0] * sine];
  const density = densityAware ? 1 : pixelRatio;
  return [
    (rotated[0] * transform.scale + width / 2 + transform.translation[0]) / density,
    (rotated[1] * transform.scale + height / 2 + transform.translation[1]) / density
  ];
}

export function deriveMediaEditorFinalTransform({canvasSize, cropProgress = 0, mediaSize, mediaState, pixelRatio = 1}) {
  if(!canvasSize || !mediaSize || canvasSize[0] <= 0 || canvasSize[1] <= 0) return undefined;
  const crop = getMediaEditorCropViewport(canvasSize);
  const mediaRatio = mediaSize[0] / mediaSize[1];
  const currentImageRatio = mediaState.currentImageRatio || mediaRatio;
  const toCropScale = getSnappedViewportsScale(mediaRatio, crop.width, crop.height, canvasSize[0], canvasSize[1]);
  const fromCroppedScale = 1 / getSnappedViewportsScale(currentImageRatio, crop.width, crop.height, canvasSize[0], canvasSize[1]);
  const snappedScale = Math.min(canvasSize[0] / mediaSize[0], canvasSize[1] / mediaSize[1]);
  const animatedCropScale = fromCroppedScale + (1 - fromCroppedScale) * cropProgress;
  const outsideCropTranslation = mediaState.translation.map(value => value * fromCroppedScale - value);
  const insideCropTranslation = [0, crop.top + crop.height / 2 - canvasSize[1] / 2];
  const cropTranslation = outsideCropTranslation.map((value, index) =>
    value + (insideCropTranslation[index] - value) * cropProgress
  );
  return {
    flip: [...mediaState.flip],
    rotation: mediaState.rotation,
    scale: mediaState.scale * pixelRatio * snappedScale * toCropScale * animatedCropScale,
    translation: [
      (cropTranslation[0] + mediaState.translation[0]) * pixelRatio,
      (cropTranslation[1] + mediaState.translation[1]) * pixelRatio
    ]
  };
}

export function resizeMediaEditorLayer({center, handle, height, pointer, rotation, width}) {
  const initial = [(width / 2) * handle[0], (height / 2) * handle[1]];
  const resized = [center[0] - pointer[0], center[1] - pointer[1]];
  const initialLength = Math.max(1, Math.hypot(...initial));
  return {
    rotation: Math.atan2(resized[1], resized[0]) - Math.atan2(initial[1], initial[0]) + Math.PI + rotation,
    scale: Math.max(0.05, Math.hypot(...resized) / initialLength)
  };
}

export function resizeMediaEditorCrop(rect, handle, delta, fixedRatio, viewport) {
  const minimum = 40;
  let left = rect.left;
  let top = rect.top;
  let width = rect.width + delta[0] * handle[0];
  let height = rect.height + delta[1] * handle[1];
  if(fixedRatio) {
    if(handle[0] === 0) {
      height = Math.max(minimum, height);
      width = height * fixedRatio;
    } else if(handle[1] === 0) {
      width = Math.max(minimum, width);
      height = width / fixedRatio;
    } else {
      const scale = Math.max(width / rect.width, height / rect.height, minimum / rect.width, minimum / rect.height);
      width = rect.width * scale;
      height = rect.height * scale;
    }
    const fitScale = Math.min(1, viewport.width / width, viewport.height / height);
    width *= fitScale;
    height *= fitScale;
  } else {
    width = clamp(width, minimum, viewport.width);
    height = clamp(height, minimum, viewport.height);
  }
  if(handle[0] < 0) left = rect.left + rect.width - width;
  else if(handle[0] === 0) left = rect.left + (rect.width - width) / 2;
  if(handle[1] < 0) top = rect.top + rect.height - height;
  else if(handle[1] === 0) top = rect.top + (rect.height - height) / 2;
  left = clamp(left, viewport.left, viewport.left + viewport.width - width);
  top = clamp(top, viewport.top, viewport.top + viewport.height - height);
  return {height, left, top, width};
}

export function normalizeMediaEditorRotation(rotation) {
  const turn = Math.PI * 2;
  const normalized = rotation % turn;
  return Object.is(normalized, -0) ? 0 : normalized;
}

export function rotationFromMediaEditorWheel(delta, direction = 'ltr') {
  return clamp(delta / 42 * 15, -90, 90) * Math.PI / 180 * (direction === 'rtl' ? -1 : 1);
}

export function getMediaEditorFineRotation(rotation) {
  const quarter = Math.PI / 2;
  return rotation - Math.round(rotation / quarter) * quarter;
}

export function getMediaEditorConvenientPositioning({
  canvasSize,
  currentImageRatio,
  extendCrop = [[0, 0], [0, 0]],
  mediaSize,
  rotation,
  scale,
  translation
}) {
  const viewport = getMediaEditorCropViewport(canvasSize);
  const [imageWidth, imageHeight] = snapToViewport(mediaSize[0] / mediaSize[1], viewport.width, viewport.height);
  const imagePoints = [
    [-imageWidth / 2, imageHeight / 2],
    [imageWidth / 2, imageHeight / 2],
    [imageWidth / 2, -imageHeight / 2],
    [-imageWidth / 2, -imageHeight / 2]
  ].map(point => {
    const sine = Math.sin(rotation);
    const cosine = Math.cos(rotation);
    const rotated = [point[0] * cosine - point[1] * sine, point[1] * cosine + point[0] * sine]
      .map((value, index) => value * scale + translation[index]);
    return [
      rotated[0] * cosine + rotated[1] * sine,
      rotated[1] * cosine - rotated[0] * sine
    ];
  });
  const [cropWidth, cropHeight] = snapToViewport(currentImageRatio, viewport.width, viewport.height);
  const cropPoints = [
    [-cropWidth / 2 + extendCrop[0][0], cropHeight / 2 + extendCrop[0][1]],
    [cropWidth / 2 + extendCrop[1][0], cropHeight / 2 + extendCrop[0][1]],
    [cropWidth / 2 + extendCrop[1][0], -cropHeight / 2 + extendCrop[1][1]],
    [-cropWidth / 2 + extendCrop[0][0], -cropHeight / 2 + extendCrop[1][1]]
  ].map(point => {
    const sine = Math.sin(-rotation);
    const cosine = Math.cos(-rotation);
    return [point[0] * cosine - point[1] * sine, point[1] * cosine + point[0] * sine];
  });
  const cropX = cropPoints.map(point => point[0]);
  const cropY = cropPoints.map(point => point[1]);
  return {
    cropMaxX: Math.max(...cropX),
    cropMaxY: Math.max(...cropY),
    cropMinX: Math.min(...cropX),
    cropMinY: Math.min(...cropY),
    imageMaxX: imagePoints[2][0],
    imageMaxY: imagePoints[0][1],
    imageMinX: imagePoints[0][0],
    imageMinY: imagePoints[2][1]
  };
}

export function fitMediaEditorTransformToCrop(options) {
  const bounds = getMediaEditorConvenientPositioning(options);
  const halfImageWidth = (bounds.imageMaxX - bounds.imageMinX) / 2;
  const halfImageHeight = (bounds.imageMaxY - bounds.imageMinY) / 2;
  const imageCenter = [bounds.imageMinX + halfImageWidth, bounds.imageMinY + halfImageHeight];
  let additionalScale = 1;
  if(bounds.imageMinX > bounds.cropMinX) additionalScale = Math.max(additionalScale, (imageCenter[0] - bounds.cropMinX) / halfImageWidth);
  if(bounds.imageMaxX < bounds.cropMaxX) additionalScale = Math.max(additionalScale, (bounds.cropMaxX - imageCenter[0]) / halfImageWidth);
  if(bounds.imageMinY > bounds.cropMinY) additionalScale = Math.max(additionalScale, (imageCenter[1] - bounds.cropMinY) / halfImageHeight);
  if(bounds.imageMaxY < bounds.cropMaxY) additionalScale = Math.max(additionalScale, (bounds.cropMaxY - imageCenter[1]) / halfImageHeight);
  return Math.min(MEDIA_EDITOR_MAX_SCALE, options.scale * additionalScale);
}

export function commitMediaEditorCropResize({handle, initialRect, mediaState, rect, viewport}) {
  const widthDelta = rect.width - initialRect.width;
  const heightDelta = rect.height - initialRect.height;
  const scaleFactor = Math.min(viewport.width / rect.width, viewport.height / rect.height);
  return {
    currentImageRatio: rect.width / rect.height,
    scale: Math.min(MEDIA_EDITOR_MAX_SCALE, mediaState.scale * scaleFactor),
    translation: [
      scaleFactor * (mediaState.translation[0] - widthDelta * handle[0] / 2),
      scaleFactor * (mediaState.translation[1] - heightDelta * handle[1] / 2)
    ]
  };
}

export function rotateMediaEditorQuarter({canvasSize, fixedImageRatioKey, mediaSize, mediaState}) {
  const viewport = getMediaEditorCropViewport(canvasSize);
  const rotation = Math.round(mediaState.rotation / Math.PI * 2) * Math.PI / 2 - Math.PI / 2;
  const reversedRatio = Math.abs(Math.round(rotation / Math.PI * 2)) % 2 === 1;
  const fixedRatioParts = fixedImageRatioKey?.includes('x') ? fixedImageRatioKey.split('x').map(Number) : undefined;
  const currentImageRatio = fixedRatioParts ? fixedRatioParts[0] / fixedRatioParts[1] :
    (reversedRatio ? mediaSize[1] / mediaSize[0] : mediaSize[0] / mediaSize[1]);
  const [imageWidth, imageHeight] = snapToViewport(mediaSize[0] / mediaSize[1], viewport.width, viewport.height);
  const [cropWidth, cropHeight] = snapToViewport(currentImageRatio, viewport.width, viewport.height);
  return {
    currentImageRatio,
    rotation: normalizeMediaEditorRotation(rotation),
    scale: reversedRatio ? Math.max(cropWidth / imageHeight, cropHeight / imageWidth) :
      Math.max(cropWidth / imageWidth, cropHeight / imageHeight),
    translation: [0, 0]
  };
}

export function flipMediaEditorImage(flip, rotation) {
  const reversedRatio = Math.abs(Math.round(rotation / Math.PI * 2)) % 2 === 1;
  const sign = value => value < 0 ? -1 : 1;
  return [
    sign(flip[0]) * (reversedRatio ? 1 : -1),
    sign(flip[1]) * (reversedRatio ? -1 : 1)
  ];
}

export function duplicateMediaEditorLayer(layer, id) {
  return {
    ...structuredClone(layer),
    id,
    position: [layer.position[0] + 16, layer.position[1] + 16]
  };
}

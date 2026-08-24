import {getShellScreen} from '@/ugram/ux/shellGeometry';

export const DEFAULT_MESSAGE_TEXT_SIZE = 16;

const REGULAR_MESSAGE_GEOMETRY = Object.freeze({
  bubbleMax: 540,
  bubbleMin: 200,
  captionMin: 400,
  fileMin: 335,
  gifMax: 400,
  mediaMax: 540,
  mediaMin: 100,
  roundMax: 300,
  stickerMax: 280
});

export const MESSAGE_GEOMETRY = Object.freeze({
  desktop: Object.freeze({
    ...REGULAR_MESSAGE_GEOMETRY,
    laneGutter: 32,
    laneMax: 1204
  }),
  tablet: Object.freeze({
    ...REGULAR_MESSAGE_GEOMETRY,
    laneGutter: 24
  }),
  mobile: Object.freeze({
    bubbleMax: 340,
    bubbleMin: 96,
    captionMin: 340,
    fileMin: 340,
    gifMax: 320,
    laneGutter: 16,
    mediaMax: 340,
    mediaMin: 96,
    roundMax: 240,
    stickerMax: 180
  })
});

export function getMessageGeometryScreen(viewportWidth) {
  return getShellScreen(viewportWidth);
}

export function getMessageScale(messageTextSize = DEFAULT_MESSAGE_TEXT_SIZE) {
  return messageTextSize / DEFAULT_MESSAGE_TEXT_SIZE;
}

export function getMessageTargets(screen, messageTextSize = DEFAULT_MESSAGE_TEXT_SIZE) {
  const source = MESSAGE_GEOMETRY[screen];
  const scale = getMessageScale(messageTextSize);
  return Object.fromEntries(Object.entries(source).map(([key, value]) => [
    key,
    key === 'laneGutter' ? value : Math.round(value * scale)
  ]));
}

export function calculateMessageGeometry({
  paneWidth,
  safeAreaInline = 0,
  screen,
  messageTextSize = DEFAULT_MESSAGE_TEXT_SIZE
}) {
  const targets = getMessageTargets(screen, messageTextSize);
  const availableWidth = Math.max(0, paneWidth - targets.laneGutter - safeAreaInline);
  const laneWidth = screen === 'desktop' ? Math.min(availableWidth, targets.laneMax) : availableWidth;

  return {
    ...targets,
    bubbleMax: Math.min(targets.bubbleMax, laneWidth),
    captionMin: Math.min(targets.captionMin, laneWidth),
    fileMin: Math.min(targets.fileMin, laneWidth),
    laneWidth,
    mediaMax: Math.min(targets.mediaMax, laneWidth)
  };
}

export function getMessageGeometryCssVariables(geometry) {
  return {
    '--message-bubble-max-width': `${geometry.bubbleMax}px`,
    '--message-bubble-min-width': `${geometry.bubbleMin}px`,
    '--message-caption-min-width': `${geometry.captionMin}px`,
    '--message-file-min-width': `${geometry.fileMin}px`,
    '--message-gif-max-width': `${geometry.gifMax}px`,
    '--message-lane-width': `${geometry.laneWidth}px`,
    '--message-media-max-width': `${geometry.mediaMax}px`,
    '--message-media-min-size': `${geometry.mediaMin}px`,
    '--message-round-max-size': `${geometry.roundMax}px`,
    '--message-sticker-max-size': `${geometry.stickerMax}px`
  };
}

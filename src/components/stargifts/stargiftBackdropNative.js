import {rgbIntToHex} from '@helpers/color';
import classNames from '@helpers/string/classNames';
import wrapEmojiPattern from '@components/wrappers/emojiPattern';
import backend from '@backend';
import styles from '@components/stargifts/stargiftBackdrop.module.scss';

const MIN_OPACITY = 0.1;
const MID_OPACITY = 0.2;
const MAX_OPACITY = 0.3;
const CANVAS_WIDTH = 266;
const CANVAS_HEIGHT = 184;
const SMALL_CANVAS_WIDTH = 120;
const SMALL_CANVAS_HEIGHT = 120;

const POSITIONS = [
  [55, 47, 18, MAX_OPACITY],
  [23, 26, 18, MID_OPACITY],
  [0, 64, 18, MID_OPACITY],
  [0, 165, 18, MIN_OPACITY],
  [17, 125, 18, MID_OPACITY],
  [58, 141, 22, MAX_OPACITY],
  [81, 13, 24, MAX_OPACITY],
  [38, 82, 26, MAX_OPACITY],
  [187, 46, 18, MAX_OPACITY],
  [219, 26, 18, MID_OPACITY],
  [119, 5, 18, MAX_OPACITY],
  [242, 64, 18, MID_OPACITY],
  [245, 165, 18, MIN_OPACITY],
  [225, 125, 18, MID_OPACITY],
  [118, 151, 22, MAX_OPACITY],
  [180, 141, 22, MAX_OPACITY],
  [155, 13, 24, MAX_OPACITY],
  [196, 82, 26, MAX_OPACITY]
];

const POSITIONS_SMALL = [
  [49, 1, 20, MAX_OPACITY],
  [93, 12, 20, MAX_OPACITY],
  [99, 42, 20, MAX_OPACITY],
  [89, 86, 20, MAX_OPACITY],
  [49, 97, 20, MAX_OPACITY],
  [9, 86, 20, MAX_OPACITY],
  [0, 42, 20, MAX_OPACITY],
  [5, 12, 20, MAX_OPACITY]
];

export function applyStarGiftBackdropStyle(element, backdrop) {
  const colors = backend.model.gift.backdropColors(backdrop);
  element.style.setProperty('--stargift-backdrop-edge-color', rgbIntToHex(colors.edge));
  element.style.setProperty('--stargift-backdrop-center-color', rgbIntToHex(colors.center));
}

export async function renderStarGiftBackdropCanvas({backdrop, canvasClass, middleware, patternEmoji, small}) {
  if(!patternEmoji) return;
  const colors = backend.model.gift.backdropColors(backdrop);
  const canvas = await wrapEmojiPattern({
    canvasHeight: small ? SMALL_CANVAS_HEIGHT : CANVAS_HEIGHT,
    canvasWidth: small ? SMALL_CANVAS_WIDTH : CANVAS_WIDTH,
    color: rgbIntToHex(colors.pattern),
    docId: patternEmoji,
    emojiSize: 24,
    middleware,
    positions: small ? POSITIONS_SMALL : POSITIONS
  });
  if(!middleware() || !canvas) return;
  canvas.classList.add(styles.canvas);
  if(canvasClass) canvas.classList.add(canvasClass);
  return canvas;
}

export function createStarGiftBackdrop({backdrop, canvasClass, className, middleware, patternEmoji, small}) {
  const element = document.createElement('div');
  const halo = document.createElement('div');

  element.className = classNames(styles.wrap, className);
  halo.className = classNames(styles.halo, small && styles.haloSmall);
  applyStarGiftBackdropStyle(element, backdrop);
  element.append(halo);

  void renderStarGiftBackdropCanvas({backdrop, canvasClass, middleware, patternEmoji, small}).then(canvas => {
    if(canvas) element.prepend(canvas);
  });

  return element;
}

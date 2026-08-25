import {doubleRaf} from '@helpers/schedulers';
import liteMode from '@helpers/liteMode';
import {animateSingle} from '@helpers/animation';
import {easeInOutSineApply} from '@helpers/easing/easeInOutSine';
import clamp from '@helpers/number/clamp';
import styles from '@components/limitLineTsx.module.scss';
import RangeSelector from '@components/rangeSelector';
import I18n from '@lib/langPack';
import {lerp} from '@helpers/lerp';

function appendContent(element, content) {
  if(content === undefined || content === null) return;
  if(Array.isArray(content)) {
    element.append(...content);
  } else {
    element.append(content);
  }
}

export function createLimitLine(props = {}) {
  let progress = props.progress || 0;
  let disposed = false;
  let hintRef;
  let tailRef;
  let tailContainerRef;
  let resizeObserver;
  const isSlider = props.onScrub !== undefined;
  const isReverse = props.reverse ?? I18n.getIsRTL();
  const element = document.createElement('div');
  element.className = [
    styles.container,
    props.hintJustIcon && styles.justIcon,
    ('hint' in props || props.hintIcon) && styles.hasHint,
    isReverse && styles.reverse,
    props.class
  ].filter(Boolean).join(' ');

  const updatePosition = () => {
    if(disposed || !hintRef?.parentElement) return;
    const hintWidth = hintRef.clientWidth;
    const parentWidth = hintRef.parentElement.getBoundingClientRect().width;
    let sliderTipPosition = progress * parentWidth;
    if(isSlider) sliderTipPosition += 30 * (1 - progress) - 15;
    if(isReverse) sliderTipPosition = parentWidth - sliderTipPosition;
    const hintLeft = sliderTipPosition - hintWidth / 2;
    const hintPadding = isSlider ? 8 : 0;
    const minHintLeft = hintPadding;
    const maxHintLeft = parentWidth - hintWidth - hintPadding;
    const hintLeftClamped = clamp(hintLeft, minHintLeft, maxHintLeft);
    if(hintLeftClamped < parentWidth / 2) {
      hintRef.style.setProperty('--left', hintLeftClamped + 'px');
      hintRef.style.setProperty('--right', 'auto');
    } else {
      hintRef.style.setProperty('--left', 'auto');
      hintRef.style.setProperty('--right', parentWidth - hintWidth - hintLeftClamped + 'px');
    }
    const tailWidth = 46;
    const halfTailWidth = tailWidth / 2;
    const extra = 15;
    const extraHalf = extra / 2;
    const tailLeft = sliderTipPosition - halfTailWidth;
    let tailLeft2 = tailLeft;
    const tailLeftMin = isSlider ? -extra : -halfTailWidth;
    const tailLeftMax = isSlider ? parentWidth - tailWidth + extra : parentWidth;
    if(isSlider) {
      if(tailLeftMax - tailLeft < extra) tailLeft2 += lerp(0, extra, 1 - (tailLeftMax - tailLeft) / extra);
      if(tailLeft < extraHalf) tailLeft2 -= lerp(0, extra, 1 - -(-extraHalf - tailLeft) / extra);
    }
    const tailLeftClamped = clamp(tailLeft2, tailLeftMin, tailLeftMax);
    tailContainerRef.style.setProperty('--tail-left', tailLeftClamped - hintLeftClamped + 'px');
    tailRef.style.setProperty('--tail-left-relative', String(clamp((sliderTipPosition - hintLeftClamped) / hintWidth, 0, 1)));
    const cutoffStart = isSlider ? 8 : 0;
    const tailCutoffLeft = tailLeft2 > cutoffStart ? 0 : clamp(Math.abs(tailLeft2 - cutoffStart) / tailWidth * 100, 0, 50);
    const tailRight = parentWidth - tailLeft2 - tailWidth;
    const tailCutoffRight = tailRight > cutoffStart ? 0 : clamp(Math.abs(tailRight - cutoffStart) / tailWidth * 100, 0, 50);
    tailContainerRef.style.clipPath = `inset(0 ${tailCutoffRight}% 0 ${tailCutoffLeft}%)`;
    const borderRadius = 24;
    const roundingAt = isSlider ? 20 : 14;
    const roundingStart = borderRadius - roundingAt;
    const leftProgress = tailLeft2 < roundingAt ? Math.max(0, roundingStart + tailLeft2) / borderRadius : 1;
    const rightProgress = tailRight < roundingAt ? Math.max(0, roundingStart + tailRight) / borderRadius : 1;
    const radiusLeftBottom = leftProgress === 1 ? borderRadius : lerp(0, borderRadius, leftProgress);
    const radiusRightBottom = rightProgress === 1 ? borderRadius : lerp(0, borderRadius, rightProgress);
    hintRef.style.setProperty('--border-radius', `${borderRadius}px ${borderRadius}px ${radiusRightBottom}px ${radiusLeftBottom}px`);
  };

  const setProgress = (value, animate = false) => {
    const next = clamp(Number(value) || 0, 0, 1);
    const previous = progress;
    if(animate && previous !== next && liteMode.isAvailable('animations') && !isSlider && props.animateProgress !== false) {
      const startTime = performance.now();
      const diff = next - previous;
      animateSingle(() => {
        const value = clamp((performance.now() - startTime) / 200, 0, 1);
        progress = previous + easeInOutSineApply(value, 1) * diff;
        element.style.setProperty('--limit-progress', progress * 100 + '%');
        updatePosition();
        return value < 1;
      }, element);
      return;
    }
    progress = next;
    element.style.setProperty('--limit-progress', progress * 100 + '%');
    range?.setProgress(progress);
    updatePosition();
  };

  let range;
  if(isSlider) {
    range = new RangeSelector({
      step: 0.0001,
      min: 0,
      max: 1,
      useProperty: true,
      offsetAxisValue: 30
    }, progress);
    range.setListeners();
    range.setHandlers({onScrub: (value) => {
      setProgress(value);
      props.onScrub?.(value);
    }});
    range.container.classList.add(styles.line, styles.slider);
    if(props.filledProgressElement) range.container.querySelector('.progress-line__filled').append(props.filledProgressElement);
    element.append(range.container);
  } else {
    const line = document.createElement('div');
    line.className = styles.line;
    if(props.progressFrom || props.progressTo) {
      const empty = document.createElement('div');
      empty.className = [styles.linePart, props.progressClass].filter(Boolean).join(' ');
      appendContent(empty, props.progressFrom);
      appendContent(empty, props.progressTo);
      const filled = document.createElement('div');
      filled.className = [styles.linePart, styles.lineFilled, props.progressFilledClass].filter(Boolean).join(' ');
      appendContent(filled, props.progressFrom);
      appendContent(filled, props.progressTo);
      line.append(empty, filled);
    }
    element.append(line);
  }

  if('hint' in props || props.hintIcon) {
    hintRef = document.createElement('div');
    hintRef.className = [styles.hint, styles.active].filter(Boolean).join(' ');
    if(props.hintIcon) {
      const icon = document.createElement('span');
      icon.className = `tgico tgico-${props.hintIcon}`;
      hintRef.append(icon);
    }
    appendContent(hintRef, props.hint);
    tailContainerRef = document.createElement('div');
    tailContainerRef.className = styles.hintTailContainer;
    tailRef = document.createElement('div');
    tailRef.className = styles.hintTail;
    tailContainerRef.append(tailRef);
    hintRef.append(tailContainerRef);
    element.prepend(hintRef);
    resizeObserver = new ResizeObserver(updatePosition);
    resizeObserver.observe(hintRef);
    doubleRaf().then(updatePosition);
  }
  setProgress(progress);

  return {
    element,
    setProgress,
    dispose() {
      disposed = true;
      resizeObserver?.disconnect();
      range?.removeListeners();
    }
  };
}

export default createLimitLine;

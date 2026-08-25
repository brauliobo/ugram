export const DEFAULT_STROKE_WIDTH = 3.5;

export function getProgressRingRadius(size, strokeWidth = DEFAULT_STROKE_WIDTH) {
  return size / 2 - strokeWidth * 2;
}

export function getProgressRingCircumference(size, strokeWidth = DEFAULT_STROKE_WIDTH) {
  return 2 * Math.PI * getProgressRingRadius(size, strokeWidth);
}

export default function ProgressRing(props = {}) {
  const strokeWidth = props.strokeWidth ?? DEFAULT_STROKE_WIDTH;
  const circumference = getProgressRingCircumference(props.size, strokeWidth);
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.classList.add('progress-ring', ...(props.class || '').split(' ').filter(Boolean));
  element.setAttribute('width', props.size);
  element.setAttribute('height', props.size);
  element.style.transform = 'rotate(-90deg)';
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.classList.add('progress-ring__circle');
  circle.setAttribute('stroke', props.stroke ?? 'white');
  circle.setAttribute('stroke-opacity', props.strokeOpacity ?? '0.3');
  circle.setAttribute('stroke-width', strokeWidth);
  circle.setAttribute('cx', props.size / 2);
  circle.setAttribute('cy', props.size / 2);
  circle.setAttribute('r', getProgressRingRadius(props.size, strokeWidth));
  circle.setAttribute('fill', 'transparent');
  circle.style.strokeDasharray = `${circumference} ${circumference}`;
  circle.style.strokeDashoffset = `${circumference * (1 - Math.max(0, Math.min(1, props.progress || 0)))}`;
  element.append(circle);
  props.ref?.(element);
  props.circleRef?.(circle);
  return element;
}

export function createProgressRing(opts) {
  let progress = opts.progress ?? 0;
  let size = opts.size;
  const element = ProgressRing({...opts, progress, size});
  const circle = element.querySelector('.progress-ring__circle');
  const update = () => {
    const circumference = getProgressRingCircumference(size, opts.strokeWidth);
    circle.style.strokeDasharray = `${circumference} ${circumference}`;
    circle.style.strokeDashoffset = `${circumference * (1 - progress)}`;
  };
  return {
    element,
    circle,
    setProgress(value) {
      progress = Math.max(0, Math.min(1, value || 0));
      update();
    },
    setSize(value) {
      size = value;
      element.setAttribute('width', size);
      element.setAttribute('height', size);
      circle.setAttribute('cx', size / 2);
      circle.setAttribute('cy', size / 2);
      circle.setAttribute('r', getProgressRingRadius(size, opts.strokeWidth));
      update();
    },
    destroy() {
      element.remove();
    }
  };
}

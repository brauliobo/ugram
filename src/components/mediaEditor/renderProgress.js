import clamp from '@helpers/number/clamp';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export function mountMediaEditorProgress(target, creationProgress) {
  const [getProgress] = creationProgress;
  const container = document.createElement('div');
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  const circle = document.createElementNS(SVG_NAMESPACE, 'circle');
  const label = document.createElementNS(SVG_NAMESPACE, 'text');
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  Object.assign(container.style, {
    aspectRatio: '1 / 1',
    backgroundColor: 'rgba(0, 0, 0, .25)',
    borderRadius: '64px',
    display: 'flex',
    left: '50%',
    maxHeight: '80%',
    maxWidth: '80%',
    position: 'absolute',
    top: '50%',
    transform: 'translate(-50%, -50%)',
    width: '64px',
    zIndex: 2
  });
  svg.setAttribute('viewBox', '0 0 120 120');
  circle.setAttribute('cx', '60');
  circle.setAttribute('cy', '60');
  circle.setAttribute('fill', 'none');
  circle.setAttribute('r', String(radius));
  circle.setAttribute('stroke', 'white');
  circle.setAttribute('stroke-dasharray', String(circumference));
  circle.setAttribute('stroke-linecap', 'round');
  circle.setAttribute('stroke-width', '6');
  circle.style.transform = 'rotate(-90deg)';
  circle.style.transformOrigin = '50% 50%';
  label.setAttribute('dy', '.3em');
  label.setAttribute('fill', 'white');
  label.setAttribute('font-size', '30');
  label.setAttribute('font-weight', '700');
  label.setAttribute('text-anchor', 'middle');
  label.setAttribute('x', '50%');
  label.setAttribute('y', '50%');
  svg.append(circle, label);
  container.append(svg);
  target.append(container);

  let frame;
  let disposed = false;
  const update = () => {
    if(disposed) return;
    const progress = clamp(getProgress(), 0, 1);
    circle.setAttribute('stroke-dashoffset', String(circumference * (1 - progress)));
    label.textContent = `${Math.round(progress * 100)}%`;
    frame = requestAnimationFrame(update);
  };
  update();
  return () => {
    if(disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    container.remove();
  };
}

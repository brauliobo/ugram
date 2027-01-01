import liteMode from '@helpers/liteMode';

const moves = new WeakMap();

export function rowPosition(element, top) {
  const move = moves.get(element);
  if(!move) return top;
  const progress = move.animation.effect.getComputedTiming().progress;
  return progress === null ? top : top + move.distance * (1 - progress);
}

export function moveRow(element, from, to) {
  moves.get(element)?.animation.cancel();
  const distance = from - to;
  if(!distance || !liteMode.isAvailable('animations') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const animation = element.animate([
    {transform: `translateY(${distance}px)`},
    {transform: 'translateY(0)'}
  ], {duration: 220, easing: 'cubic-bezier(.4, 0, .2, 1)'});
  moves.set(element, {animation, distance});
  const clear = () => {
    if(moves.get(element)?.animation === animation) moves.delete(element);
  };
  animation.finished.then(clear, clear);
}

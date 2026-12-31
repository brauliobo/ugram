import {getOverlayRoot} from '@helpers/appWindow';
import liteMode from '@helpers/liteMode';

export const AVATAR_HERO_OPEN_DURATION_MS = 280;
export const AVATAR_HERO_CLOSE_DURATION_MS = 220;
export const AVATAR_HERO_OPEN_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const AVATAR_HERO_CLOSE_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch(_err) {
    return false;
  }
}

export function canRunAvatarHeroTransition() {
  if(typeof document === 'undefined' || typeof Element === 'undefined') {
    return false;
  }
  if(typeof Element.prototype.animate !== 'function') {
    return false;
  }
  if(!liteMode.isAvailable('animations') || prefersReducedMotion()) {
    return false;
  }
  return true;
}

export function hasMeasurableRect(rect) {
  return Boolean(
    rect &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

/**
 * Computes the FLIP transform needed to move an element positioned at `toRect`
 * back to `fromRect` (transform-origin: top left) so GPU-composited `transform`
 * animates smoothly between any two viewport coordinates and sizes.
 */
export function computeAvatarFlipTransform(fromRect, toRect) {
  const dx = fromRect.left - toRect.left;
  const dy = fromRect.top - toRect.top;
  const sx = fromRect.width / toRect.width;
  const sy = fromRect.height / toRect.height;
  return `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
}

function resolveVisualAvatarNode(element) {
  if(!element) {
    return null;
  }
  return element.querySelector?.('.profile-avatar, .avatar, avatar-element') || element;
}

function findLoadedAvatarImage(element) {
  const visual = resolveVisualAvatarNode(element) || element;
  const img = visual?.querySelector?.('img.avatar-photo');
  if(img && img.src && (!img.complete || img.naturalWidth > 0)) {
    return img;
  }
  return null;
}

function createFlyingAvatarClone(sourceEl, fallbackEl, baseRect, borderRadius) {
  const visualSource = resolveVisualAvatarNode(sourceEl) || sourceEl || resolveVisualAvatarNode(fallbackEl) || fallbackEl;
  const clone = document.createElement('div');
  clone.className = 'ugram-avatar-hero-clone';
  clone.dataset.testid = 'avatar-hero-transition';
  clone.setAttribute('aria-hidden', 'true');
  clone.style.position = 'fixed';
  clone.style.left = `${baseRect.left}px`;
  clone.style.top = `${baseRect.top}px`;
  clone.style.width = `${baseRect.width}px`;
  clone.style.height = `${baseRect.height}px`;
  clone.style.borderRadius = borderRadius || '50%';
  clone.style.overflow = 'hidden';
  clone.style.pointerEvents = 'none';
  clone.style.transformOrigin = 'top left';
  clone.style.willChange = 'transform, border-radius';
  clone.style.zIndex = '2147483640';

  const sourceImg = findLoadedAvatarImage(sourceEl) || findLoadedAvatarImage(fallbackEl);
  if(sourceImg) {
    const img = document.createElement('img');
    img.src = sourceImg.src;
    img.alt = '';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    img.style.display = 'block';
    clone.append(img);
    return clone;
  }

  // Fallback for gradient + initials / icon avatars (e.g. Saved Messages, no-photo peers)
  const inner = visualSource.cloneNode(true);
  if(inner instanceof HTMLElement) {
    const rootFontSize = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
    const logicalWidth = baseRect.width / (rootFontSize / 16);
    inner.style.width = '100%';
    inner.style.height = '100%';
    inner.style.display = 'flex';
    inner.style.alignItems = 'center';
    inner.style.justifyContent = 'center';
    inner.style.setProperty('--size', `${baseRect.width}px`);
    inner.style.setProperty('--multiplier', String(54 / Math.max(1, logicalWidth)));
    inner.style.visibility = 'visible';
    inner.style.margin = '0';
  }
  clone.append(inner);
  return clone;
}

function readBorderRadius(element) {
  try {
    const visual = resolveVisualAvatarNode(element) || element;
    const radius = window.getComputedStyle(visual).borderRadius;
    return radius && radius !== '0px' ? radius : '50%';
  } catch(_err) {
    return '50%';
  }
}

export function isRectVisibleInBounds(rect, bounds) {
  if(!hasMeasurableRect(rect)) {
    return false;
  }
  const top = bounds ? bounds.top : 0;
  const bottom = bounds ? bounds.bottom : (typeof window !== 'undefined' ? window.innerHeight : Infinity);
  const left = bounds ? bounds.left : 0;
  const right = bounds ? bounds.right : (typeof window !== 'undefined' ? window.innerWidth : Infinity);
  return rect.bottom > top && rect.top < bottom && rect.right > left && rect.left < right;
}

export function runAvatarHeroFlight({
  fromEl,
  toEl,
  fromRect: explicitFromRect,
  toRect: explicitToRect,
  visualEl,
  duration = AVATAR_HERO_OPEN_DURATION_MS,
  easing = AVATAR_HERO_OPEN_EASING,
  hideFrom = true,
  hideTo = true,
  root = getOverlayRoot() || document.body
} = {}) {
  if(!canRunAvatarHeroTransition()) {
    return null;
  }
  const fromRect = explicitFromRect || fromEl?.getBoundingClientRect?.();
  const toRect = explicitToRect || toEl?.getBoundingClientRect?.();
  if(!hasMeasurableRect(fromRect) || !hasMeasurableRect(toRect)) {
    return null;
  }

  const fromRadius = fromEl ? readBorderRadius(fromEl) : '50%';
  const toRadius = toEl ? readBorderRadius(toEl) : '50%';
  // Always lay out the clone at the larger rect so photos and initials stay sharp
  // throughout both expand (open) and shrink (close) flights.
  const anchorAtFrom = fromRect.width * fromRect.height > toRect.width * toRect.height;
  const baseRect = anchorAtFrom ? fromRect : toRect;
  const clone = createFlyingAvatarClone(
    visualEl || fromEl || toEl,
    visualEl === fromEl ? toEl : fromEl,
    baseRect,
    anchorAtFrom ? fromRadius : toRadius
  );
  const startTransform = anchorAtFrom
    ? 'translate3d(0, 0, 0) scale(1, 1)'
    : computeAvatarFlipTransform(fromRect, toRect);
  const endTransform = anchorAtFrom
    ? computeAvatarFlipTransform(toRect, fromRect)
    : 'translate3d(0, 0, 0) scale(1, 1)';

  const prevFromVis = hideFrom && fromEl ? fromEl.style.visibility : undefined;
  const prevToVis = hideTo && toEl ? toEl.style.visibility : undefined;
  if(hideFrom && fromEl) {
    fromEl.style.visibility = 'hidden';
  }
  if(hideTo && toEl) {
    toEl.style.visibility = 'hidden';
  }

  root.append(clone);

  let cleaned = false;
  let failsafeTimer = 0;
  const cleanup = () => {
    if(cleaned) {
      return;
    }
    cleaned = true;
    if(failsafeTimer) {
      clearTimeout(failsafeTimer);
      failsafeTimer = 0;
    }
    clone.remove();
    if(hideFrom && fromEl) {
      fromEl.style.visibility = prevFromVis || '';
    }
    if(hideTo && toEl) {
      toEl.style.visibility = prevToVis || '';
    }
  };

  const animation = clone.animate(
    [
      {transform: startTransform, borderRadius: fromRadius},
      {transform: endTransform, borderRadius: toRadius}
    ],
    {
      duration,
      easing,
      fill: 'forwards'
    }
  );

  let resolveFinished;
  const finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });
  const settle = () => {
    cleanup();
    resolveFinished();
  };
  failsafeTimer = setTimeout(() => {
    try {
      animation.cancel();
    } catch(_err) {}
    settle();
  }, duration + 180);

  Promise.resolve(animation.finished)
    .catch(() => {})
    .finally(settle);

  return {
    clone,
    animation,
    finished,
    cancel() {
      try {
        animation.cancel();
      } catch(_err) {}
      settle();
    }
  };
}

export function animateModalSurface({
  backdropEl,
  cardEl,
  direction = 'open',
  duration = direction === 'open' ? AVATAR_HERO_OPEN_DURATION_MS : AVATAR_HERO_CLOSE_DURATION_MS,
  easing = direction === 'open' ? AVATAR_HERO_OPEN_EASING : AVATAR_HERO_CLOSE_EASING
} = {}) {
  if(!canRunAvatarHeroTransition()) {
    return null;
  }
  const animations = [];
  const isOpen = direction === 'open';
  const fill = isOpen ? 'none' : 'forwards';
  if(backdropEl) {
    animations.push(backdropEl.animate(
      isOpen ? [{opacity: 0}, {opacity: 1}] : [{opacity: 1}, {opacity: 0}],
      {duration, easing, fill}
    ));
  }
  if(cardEl) {
    animations.push(cardEl.animate(
      isOpen
        ? [
          {opacity: 0, transform: 'translate3d(0, 10px, 0) scale(0.97)'},
          {opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)'}
        ]
        : [
          {opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)'},
          {opacity: 0, transform: 'translate3d(0, 8px, 0) scale(0.97)'}
        ],
      {duration, easing, fill}
    ));
  }
  if(!animations.length) {
    return null;
  }
  let settled = false;
  let failsafeTimer = 0;
  let resolveFinished;
  const finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });
  const settle = () => {
    if(settled) {
      return;
    }
    settled = true;
    if(failsafeTimer) {
      clearTimeout(failsafeTimer);
      failsafeTimer = 0;
    }
    resolveFinished();
  };
  failsafeTimer = setTimeout(() => {
    for(const anim of animations) {
      try {
        anim.cancel();
      } catch(_err) {}
    }
    settle();
  }, duration + 180);

  Promise.all(animations.map((a) => Promise.resolve(a.finished).catch(() => {})))
    .finally(settle);

  return {
    animations,
    finished,
    cancel() {
      for(const anim of animations) {
        try {
          anim.cancel();
        } catch(_err) {}
      }
      settle();
    }
  };
}

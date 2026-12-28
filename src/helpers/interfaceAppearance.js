import clamp from '@helpers/number/clamp';
import {THEME_HINT_KEY, readThemeHint} from '@helpers/themeHint';

export const INTERFACE_SCALE_MIN = 75;
export const INTERFACE_SCALE_MAX = 150;
export const INTERFACE_SCALE_STEP = 5;
export const INTERFACE_SCALE_DEFAULT = 100;
export const INTERFACE_BASE_FONT_SIZE_PX = 16;

export const INTERFACE_FONT_FAMILY_STACKS = Object.freeze({
  default: '',
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  roboto: '"Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  inter: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: '"Roboto Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
});

export function clampInterfaceScale(value) {
  const numeric = Number(value);
  if(!Number.isFinite(numeric)) {
    return INTERFACE_SCALE_DEFAULT;
  }
  const snapped = Math.round(numeric / INTERFACE_SCALE_STEP) * INTERFACE_SCALE_STEP;
  return clamp(snapped, INTERFACE_SCALE_MIN, INTERFACE_SCALE_MAX);
}

export function getInterfaceScaleProgress(scale) {
  const clamped = clampInterfaceScale(scale);
  return clamp(
    ((clamped - INTERFACE_SCALE_MIN) / (INTERFACE_SCALE_MAX - INTERFACE_SCALE_MIN)) * 100,
    0,
    100
  );
}

export function normalizeInterfaceFontFamily(fontFamily) {
  if(typeof fontFamily === 'string' && Object.prototype.hasOwnProperty.call(INTERFACE_FONT_FAMILY_STACKS, fontFamily)) {
    return fontFamily;
  }
  return 'default';
}

export function resolveInterfaceFontStack(fontFamily) {
  return INTERFACE_FONT_FAMILY_STACKS[normalizeInterfaceFontFamily(fontFamily)];
}

export function applyInterfaceScale({defaultInterfaceScale = true, interfaceScale = INTERFACE_SCALE_DEFAULT} = {}, root = document.documentElement) {
  const effectiveScale = defaultInterfaceScale ? INTERFACE_SCALE_DEFAULT : clampInterfaceScale(interfaceScale);
  if(root?.style) {
    root.style.fontSize = defaultInterfaceScale ?
      `${INTERFACE_BASE_FONT_SIZE_PX}px` :
      `${INTERFACE_BASE_FONT_SIZE_PX * (effectiveScale / 100)}px`;
  }
  return effectiveScale;
}

export function applyInterfaceFontFamily(fontFamily = 'default', root = document.documentElement) {
  const normalized = normalizeInterfaceFontFamily(fontFamily);
  const stack = INTERFACE_FONT_FAMILY_STACKS[normalized];
  if(root?.style) {
    if(stack) {
      root.style.setProperty('--ds-font-sans', stack);
    } else {
      root.style.removeProperty('--ds-font-sans');
    }
  }
  return normalized;
}

export function saveInterfaceAppearanceHint({defaultInterfaceScale = true, interfaceScale = INTERFACE_SCALE_DEFAULT, fontFamily = 'default'} = {}) {
  try {
    const existing = readThemeHint() || {};
    localStorage.setItem(THEME_HINT_KEY, JSON.stringify({
      ...existing,
      defaultInterfaceScale: Boolean(defaultInterfaceScale),
      interfaceScale: clampInterfaceScale(interfaceScale),
      fontFamily: normalizeInterfaceFontFamily(fontFamily)
    }));
  } catch(_err) {
    // Ignore storage access failures
  }
}

export function applyInterfaceAppearance(settings = {}, root = document.documentElement, {persistHint = true} = {}) {
  const defaultInterfaceScale = settings?.defaultInterfaceScale !== false;
  const interfaceScale = clampInterfaceScale(settings?.interfaceScale);
  const fontFamily = normalizeInterfaceFontFamily(settings?.fontFamily);
  const effectiveScale = applyInterfaceScale({defaultInterfaceScale, interfaceScale}, root);
  applyInterfaceFontFamily(fontFamily, root);
  if(persistHint) {
    saveInterfaceAppearanceHint({defaultInterfaceScale, interfaceScale, fontFamily});
  }
  return {defaultInterfaceScale, interfaceScale: effectiveScale, fontFamily};
}

export function applyInterfaceAppearanceFromHint(root = document.documentElement) {
  const hint = readThemeHint();
  if(!hint) {
    return null;
  }
  return applyInterfaceAppearance({
    defaultInterfaceScale: hint.defaultInterfaceScale !== false,
    interfaceScale: hint.interfaceScale ?? INTERFACE_SCALE_DEFAULT,
    fontFamily: hint.fontFamily ?? 'default'
  }, root, {persistHint: false});
}

export function parseInterfaceScaleShortcut(event) {
  if(!event || (!event.ctrlKey && !event.metaKey) || event.altKey) {
    return null;
  }
  const key = event.key;
  const code = event.code;
  if(key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
    return INTERFACE_SCALE_STEP;
  }
  if(key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
    return -INTERFACE_SCALE_STEP;
  }
  if(key === '0' || code === 'Digit0' || code === 'Numpad0') {
    return 0;
  }
  return null;
}

export function computeNextInterfaceScale(settings = {}, delta) {
  if(delta === 0) {
    return {
      defaultInterfaceScale: true,
      interfaceScale: INTERFACE_SCALE_DEFAULT
    };
  }
  const currentScale = settings?.defaultInterfaceScale !== false ?
    INTERFACE_SCALE_DEFAULT :
    clampInterfaceScale(settings?.interfaceScale);
  const nextScale = clampInterfaceScale(currentScale + delta);
  return {
    defaultInterfaceScale: false,
    interfaceScale: nextScale
  };
}

export function installInterfaceScaleShortcuts({
  getSettings,
  setScale,
  target = typeof window !== 'undefined' ? window : null
} = {}) {
  if(!target || typeof target.addEventListener !== 'function' || typeof setScale !== 'function') {
    return () => {};
  }

  const applyDelta = (delta) => {
    const current = typeof getSettings === 'function' ? getSettings() : {};
    const next = computeNextInterfaceScale(current, delta);
    setScale(next);
    return next;
  };

  const onKeyDown = (event) => {
    const delta = parseInterfaceScaleShortcut(event);
    if(delta === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    applyDelta(delta);
  };

  const onWheel = (event) => {
    if((!event.ctrlKey && !event.metaKey) || event.altKey || !event.deltaY) {
      return;
    }
    event.preventDefault();
    applyDelta(event.deltaY < 0 ? INTERFACE_SCALE_STEP : -INTERFACE_SCALE_STEP);
  };

  target.addEventListener('keydown', onKeyDown, true);
  target.addEventListener('wheel', onWheel, {capture: true, passive: false});
  target.__ugramApplyScaleShortcut = applyDelta;

  return () => {
    target.removeEventListener('keydown', onKeyDown, true);
    target.removeEventListener('wheel', onWheel, {capture: true, passive: false});
    if(target.__ugramApplyScaleShortcut === applyDelta) {
      delete target.__ugramApplyScaleShortcut;
    }
  };
}

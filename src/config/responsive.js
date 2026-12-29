export const RESPONSIVE_BREAKPOINTS = Object.freeze({
  mobileXs: 319,
  containerCompact: 320,
  mobileNarrow: 374,
  compactMax: 420,
  mobileSm: 480,
  mobileMd: 560,
  heightEsgMin: 570,
  mobileBelow: 599,
  mobileMax: 600,
  mobileMin: 601,
  tabletSm: 640,
  heightShortMax: 670,
  floatingSidebarMax: 680,
  tabletMd: 700,
  heightStoryMax: 759,
  editorMobileMax: 800,
  editorDesktopMin: 801,
  shellCompactMax: 860,
  desktopSm: 900,
  tabletLg: 1024
});

export function getResponsiveScreen(width) {
  if(width <= RESPONSIVE_BREAKPOINTS.mobileMax) return 'mobile';
  if(width <= RESPONSIVE_BREAKPOINTS.floatingSidebarMax) return 'tablet';
  return 'desktop';
}

export function getResponsiveBreakpointVarName(key) {
  return `$${key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`;
}

export function getResponsiveScssSource() {
  return Object.entries(RESPONSIVE_BREAKPOINTS)
    .map(([key, value]) => `${getResponsiveBreakpointVarName(key)}: ${value}px;`)
    .join('\n');
}

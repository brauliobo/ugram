export const RESPONSIVE_BREAKPOINTS = Object.freeze({
  mobileMax: 600,
  floatingSidebarMax: 680
});

export function getResponsiveScreen(width) {
  if(width <= RESPONSIVE_BREAKPOINTS.mobileMax) return 'mobile';
  if(width <= RESPONSIVE_BREAKPOINTS.floatingSidebarMax) return 'tablet';
  return 'desktop';
}

export function getResponsiveScssSource() {
  return [
    `$mobile-max: ${RESPONSIVE_BREAKPOINTS.mobileMax}px;`,
    `$floating-sidebar-max: ${RESPONSIVE_BREAKPOINTS.floatingSidebarMax}px;`
  ].join('\n');
}

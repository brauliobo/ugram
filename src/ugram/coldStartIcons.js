/**
 * Shared inline SVG icon definitions for the cold-start static HTML shell
 * (`coldStartSnapshot.js`) and Pure Vue Vapor takeover (`ColdChatlistVapor.vue`).
 */
export const COLD_ICON_PATHS = Object.freeze({
  pin: 'M16 3l5 5-2 2-2-1-4 4 1 4-2 2-4-4-5 5-1-1 5-5-4-4 2-2 4 1 4-4-1-2 2-2z',
  bookmark: 'M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4V4z',
  composeLine: 'M12 20h9',
  composePen: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'
});

export const COLD_LOGO_WHITE_RECTS = Object.freeze([
  [116, 116], [116, 174], [116, 232], [116, 290],
  [174, 348], [232, 348], [290, 348],
  [348, 174], [348, 232], [348, 290]
]);

export function buildColdLogoSvg(size = 26) {
  const rects = COLD_LOGO_WHITE_RECTS
    .map(([x, y]) => `<rect x="${x}" y="${y}" width="48" height="48" rx="12" fill="#F8FAFC"/>`)
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 512 512"><rect x="24" y="24" width="464" height="464" rx="112" fill="#090D16"/>${rects}<rect x="348" y="116" width="48" height="48" rx="12" fill="#10B981"/></svg>`;
}

export const COLD_SVG = Object.freeze({
  burger: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>',
  pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="${COLD_ICON_PATHS.pin}"/></svg>`,
  bookmark: `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="${COLD_ICON_PATHS.bookmark}"/></svg>`,
  compose: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${COLD_ICON_PATHS.composeLine}"/><path d="${COLD_ICON_PATHS.composePen}"/></svg>`,
  logo: buildColdLogoSvg(26)
});

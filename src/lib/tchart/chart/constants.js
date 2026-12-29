export const DAY_COLORS = {
  background: '#FFFFFF',
  backgroundRgb: [255, 255, 255],
  text: '#000000',
  dates: '#000',
  grid: 'rgba(24, 45, 59, 0.1)',
  axis: {
    x: 'rgba(37,37,41,0.5)',
    y: 'rgba(37,37,41,0.5)'
  },
  barsSelectionBackground: 'rgba(255, 255, 255, 0.5)',
  miniMask: 'rgba(226, 238, 249, 0.6)',
  miniFrame: '#C0D1E1'
};

export const NIGHT_COLORS = {
  background: '#242F3E',
  backgroundRgb: [36, 47, 62],
  text: '#FFFFFF',
  dates: '#fff',
  grid: 'rgba(255, 255, 255, 0.1)',
  axis: {
    x: 'rgba(163,177,194,0.6)',
    y: 'rgba(236,242,248,0.5)'
  },
  barsSelectionBackground: 'rgba(36, 47, 62, 0.5)',
  miniMask: 'rgba(48, 66, 89, 0.6)',
  miniFrame: '#56626D'
};

export function buildChartSettings(opts) {
  const isIEOld = ((!!window.ActiveXObject && +(/msie\s(\d+)/i.exec(navigator.userAgent)[1])) || NaN - 0) < 11;
  const isIE11 = navigator.userAgent.indexOf('Trident/') !== -1 && (navigator.userAgent.indexOf('rv:') !== -1 || navigator.appName.indexOf('Netscape') !== -1);
  const darkMode = !!document.documentElement.classList.contains('dark');
  return Object.assign({
    isIE: isIEOld || isIE11,
    isEdge: /Edge\/\d./i.test(navigator.userAgent),
    dpi: Math.min(window.devicePixelRatio || 1, 2),
    darkMode: darkMode,
    ALL_LABEL: 'All',
    Y_AXIS_RANGE: 5.3,
    PADD: [20, 16, 20, 16],
    PADD_MINI: [2, 0, 2, 0],
    PADD_MINI_BAR: [0, 0, 0, 0],
    PADD_MINI_AREA: [0, 0, 0, 0],
    Y_LABELS_WIDTH: 50,
    X_LABELS_HEIGHT: 12,
    DATES_HEIGHT: 18,
    DATES_WIDTH: 300,
    DATES_SIDE: 'right',
    DATES_WEIGHT: 'bold',
    ZOOM_TEXT: 'Zoom Out',
    MINI_GRAPH_HEIGHT: 40,
    MINI_GRAPH_TOP: 14,
    MINI_GRAPH_BOTTOM: 2,
    FADE_HEIGHT: 16,
    PIE_RADIUS: 130,
    FONT: {
      family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      bold: 'bold',
      normal: 'normal'
    },
    COLORS: darkMode ? NIGHT_COLORS : DAY_COLORS
  }, opts.settings || {});
}

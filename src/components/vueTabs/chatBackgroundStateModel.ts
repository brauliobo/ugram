import type {WallPaper} from '@layer';

export const BACKGROUND_COLORS = [
  '#E6EBEE',
  '#B2CEE1',
  '#008DD0',
  '#C6E7CB',
  '#C4E1A6',
  '#60B16E',
  '#CCD0AF',
  '#A6A997',
  '#7A7072',
  '#FDD7AF',
  '#FDB76E',
  '#DD8851'
] as const;

export const needBlur = (wallPaper: WallPaper, respectPattern = true) => {
  const blur = (wallPaper as WallPaper.wallPaper)?.settings?.pFlags?.blur;
  return !!(blur && (!respectPattern || !(wallPaper as WallPaper.wallPaper).pFlags.pattern));
};

export function getWallPaperColorHex(wallPaper: WallPaper | undefined) {
  const color = wallPaper?.settings?.background_color;
  return typeof color === 'number' ? '#' + color.toString(16).padStart(6, '0') : undefined;
}

export function isColorWallPaper(wallPaper: WallPaper | undefined) {
  return wallPaper?._ === 'wallPaperNoFile' && getWallPaperColorHex(wallPaper) !== undefined;
}

export function createColorWallPaper(hex: string): WallPaper.wallPaperNoFile {
  return {
    _: 'wallPaperNoFile',
    id: 0,
    pFlags: {},
    settings: {
      _: 'wallPaperSettings',
      background_color: parseInt(hex.slice(1), 16),
      pFlags: {}
    }
  };
}

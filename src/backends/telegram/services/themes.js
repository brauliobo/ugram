import {createManagerService} from '../transport';

export const themesBindings = Object.freeze({
  getThemes: ['appThemesManager', 'getThemes'],
  getWallpaperBySlug: ['appThemesManager', 'getWallPaperBySlug'],
  getWallpapers: ['appThemesManager', 'getWallPapers']
});

export function createThemesService(context) {
  return createManagerService(themesBindings, context);
}

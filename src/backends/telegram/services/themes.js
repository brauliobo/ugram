import makeError from '@helpers/makeError';
import {createManagerService, invokeTelegramManager} from '../transport';

export const themesBindings = Object.freeze({
  getChatThemes: ['appThemesManager', 'getChatThemes', undefined, ({themes}) => themes],
  getGiftThemes: ['appThemesManager', 'getUniqueGiftChatThemes', undefined,
    ({themes, next_offset}) => ({themes, nextCursor: next_offset})],
  setChatTheme: ['appMessagesManager', 'setChatTheme'],
  setChatWallpaper: ['appMessagesManager', 'setChatWallPaper'],
  getTheme: ['appThemesManager', 'getTheme'],
  createTheme: ['appThemesManager', 'createTheme'],
  updateTheme: ['appThemesManager', 'updateTheme'],
  setThemeSaved: ['appThemesManager', 'saveThemeToAccount', (theme, saved) => [theme, !saved]],
  installTheme: ['appThemesManager', 'installTheme', (theme, dark) => [theme, {dark, format: 'tdesktop'}]],
  getThemes: ['appThemesManager', 'getThemes'],
  getWallpaperBySlug: ['appThemesManager', 'getWallPaperBySlug'],
  refreshWallpapers: ['appThemesManager', 'getMultiWallPapers'],
  installWallpaper: ['appThemesManager', 'installWallPaper'],
  setWallpaperSaved: ['appThemesManager', 'saveWallPaperToAccount', (paper, saved) => [paper, !saved]],
  resetWallpapers: ['appThemesManager', 'resetWallPapers'],
  getWallpapers: ['appThemesManager', 'getWallPapers']
});

export function createThemesService(context) {
  const service = createManagerService(themesBindings, context);
  return Object.assign(service, {
    uploadWallpaper: async({file, forChat, onPrepared, signal} = {}) => {
      if(signal?.aborted) {
        throw makeError('UPLOAD_CANCELED');
      }
      const wallPaper = await invokeTelegramManager('appDocsManager', 'prepareWallPaperUpload', [file], context);
      const onAbort = () => {
        void invokeTelegramManager('apiFileManager', 'cancelDownload', [file.name], context);
      };
      signal?.addEventListener('abort', onAbort, {once: true});
      try {
        if(onPrepared) {
          await onPrepared(wallPaper);
        }
        if(signal?.aborted) {
          await invokeTelegramManager('appDocsManager', 'cancelWallPaperUpload', [wallPaper.id], context);
          throw makeError('UPLOAD_CANCELED');
        }
        return await invokeTelegramManager('appDocsManager', 'uploadWallPaper', [wallPaper.id, forChat], context);
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
    }
  });
}

import makeError from '@helpers/makeError';
import {createManagerService, invokeTelegramManager} from '../transport';

export const themesBindings = Object.freeze({
  getThemes: ['appThemesManager', 'getThemes'],
  getWallpaperBySlug: ['appThemesManager', 'getWallPaperBySlug'],
  getWallpapers: ['appThemesManager', 'getWallPapers']
});

export function createThemesService(context) {
  const service = createManagerService(themesBindings, context);
  return Object.assign(service, {
    uploadWallpaper: async({file, onPrepared, signal} = {}) => {
      if(signal?.aborted) {
        throw makeError('UPLOAD_CANCELED');
      }
      const wallPaper = await invokeTelegramManager('appDocsManager', 'prepareWallPaperUpload', [file], context);
      let aborted = Boolean(signal?.aborted);
      const onAbort = () => {
        aborted = true;
        if(file?.name) {
          void invokeTelegramManager('apiFileManager', 'cancelDownload', [file.name], context).catch(() => undefined);
        }
      };
      signal?.addEventListener('abort', onAbort, {once: true});
      try {
        if(onPrepared) {
          await onPrepared(wallPaper);
        }
        if(aborted) {
          await invokeTelegramManager('appDocsManager', 'cancelWallPaperUpload', [wallPaper.id], context);
          throw makeError('UPLOAD_CANCELED');
        }
        return await invokeTelegramManager('appDocsManager', 'uploadWallPaper', [wallPaper.id], context);
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
    }
  });
}

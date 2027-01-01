import {createManagerService} from '../transport';

export const filesBindings = Object.freeze({
  cancelDownload: ['apiFileManager', 'cancelDownload'],
  download: ['apiFileManager', 'download'],
  getMediaUrl: ['apiFileManager', 'downloadMediaURL'],
  getAltDocuments: ['appDocsManager', 'getAltDocsByDocument'],
  getDocument: ['appDocsManager', 'getDoc'],
  getPhoto: ['appPhotosManager', 'getPhoto'],
  isDownloading: ['apiFileManager', 'isDownloading'],
  upload: ['apiFileManager', 'upload']
});

export function createFilesService(context) {
  return createManagerService(filesBindings, context);
}

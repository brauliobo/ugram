import {createManagerService} from '../transport';

export const filesBindings = Object.freeze({
  cancelDownload: ['apiFileManager', 'cancelDownload'],
  download: ['apiFileManager', 'download'],
  downloadDoc: ['appDocsManager', 'downloadDoc'],
  downloadMedia: ['apiFileManager', 'downloadMedia'],
  getMediaUrl: ['apiFileManager', 'downloadMediaURL'],
  downloadMediaVoid: ['apiFileManager', 'downloadMediaVoid'],
  getAltDocuments: ['appDocsManager', 'getAltDocsByDocument'],
  getDocument: ['appDocsManager', 'getDoc'],
  getPhoto: ['appPhotosManager', 'getPhoto'],
  getUserPhotos: ['appPhotosManager', 'getUserPhotos'],
  isDownloading: ['apiFileManager', 'isDownloading'],
  prepareWallPaperUpload: ['appDocsManager', 'prepareWallPaperUpload'],
  upload: ['apiFileManager', 'upload'],
  uploadWallPaper: ['appDocsManager', 'uploadWallPaper']
});

export function createFilesService(context) {
  return createManagerService(filesBindings, context);
}

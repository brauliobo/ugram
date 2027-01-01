import {createManagerService} from '../transport';

export const filesBindings = Object.freeze({
  getDownloadPresets: ['appAccountManager', 'getAutoDownloadSettings', undefined, ({low, medium, high}) => ({low, medium, high})],
  saveDownloadPreset: ['appAccountManager', 'saveAutoDownloadSettings', (preset, settings) => [
    settings, {low: preset === 'low', high: preset === 'high'}
  ]],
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

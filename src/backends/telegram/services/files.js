import {createManagerService} from '../transport';

export const filesBindings = Object.freeze({
  getDownloadPresets: ['appAccountManager', 'getAutoDownloadSettings', undefined, ({low, medium, high}) => ({low, medium, high})],
  saveDownloadPreset: ['appAccountManager', 'saveAutoDownloadSettings', (preset, settings) => [
    settings, {low: preset === 'low', high: preset === 'high'}
  ]],
  getAutoSaveSettings: ['appAccountManager', 'getAutoSaveSettings'],
  saveAutoSaveSettings: ['appAccountManager', 'saveAutoSaveSettings', ({scope, peerId, photos, videos, videoLimit}) => [
    {_: 'autoSaveSettings', pFlags: {photos, videos}, video_max_size: videoLimit},
    {users: scope === 'private', chats: scope === 'groups', broadcasts: scope === 'channels', peerId}
  ]],
  clearAutoSaveExceptions: ['appAccountManager', 'deleteAutoSaveExceptions'],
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

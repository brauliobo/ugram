import type {AutoDownloadPeerTypeSettings} from '@config/state';
import type {LangPackKey} from '@lib/langPack';
import type {AutoDownloadKind} from '@components/vueTabs/dataStorageModel';

export const AUTO_DOWNLOAD_PEER_OPTIONS = [
  {key: 'contacts', label: 'AutodownloadContacts'},
  {key: 'private', label: 'AutodownloadPrivateChats'},
  {key: 'groups', label: 'AutodownloadGroupChats'},
  {key: 'channels', label: 'AutodownloadChannels'}
] as const satisfies ReadonlyArray<{
  key: keyof AutoDownloadPeerTypeSettings,
  label: LangPackKey
}>;

export const AUTO_DOWNLOAD_KIND_TITLES: Record<AutoDownloadKind, LangPackKey> = {
  photo: 'AutoDownloadPhotosTitle',
  video: 'AutoDownloadVideosTitle',
  file: 'AutoDownloadFilesTitle'
};

export const AUTO_DOWNLOAD_FILE_SIZE_MIN = 512 * 1024;
export const AUTO_DOWNLOAD_FILE_SIZE_MAX = 20 * 1024 * 1024;

const AUTO_DOWNLOAD_FILE_SIZE_RANGE = AUTO_DOWNLOAD_FILE_SIZE_MAX - AUTO_DOWNLOAD_FILE_SIZE_MIN;

export function setAutoDownloadPeerType(
  settings: Readonly<AutoDownloadPeerTypeSettings>,
  key: keyof AutoDownloadPeerTypeSettings,
  enabled: boolean
): AutoDownloadPeerTypeSettings {
  return {
    ...settings,
    [key]: enabled
  };
}

export function getAutoDownloadFileSizeProgress(sizeMax: number) {
  return Math.sqrt(Math.sqrt((sizeMax - AUTO_DOWNLOAD_FILE_SIZE_MIN) / AUTO_DOWNLOAD_FILE_SIZE_RANGE));
}

export function getAutoDownloadFileSize(progress: number) {
  return (progress ** 4 * AUTO_DOWNLOAD_FILE_SIZE_RANGE + AUTO_DOWNLOAD_FILE_SIZE_MIN) | 0;
}

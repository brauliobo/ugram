import {SETTINGS_INIT, type AutoDownloadPeerTypeSettings, type StateSettings} from '@config/state';
import formatBytes from '@helpers/formatBytes';
import deepEqual from '@helpers/object/deepEqual';
import type {LangPackKey} from '@lib/langPack';

export const AUTO_DOWNLOAD_FOR_KEYS: {[key in keyof AutoDownloadPeerTypeSettings]: LangPackKey} = {
  contacts: 'AutoDownloadContacts',
  private: 'AutoDownloadPm',
  groups: 'AutoDownloadGroups',
  channels: 'AutoDownloadChannels'
};

export type AutoDownloadKind = 'photo' | 'video' | 'file';

export type AutoDownloadSummary = {
  key: LangPackKey,
  sizeMax?: number,
  peerKeys: LangPackKey[]
};

export function getAutoDownloadSummary(
  settings: Readonly<AutoDownloadPeerTypeSettings>,
  sizeMax?: number
): AutoDownloadSummary {
  const peerKeys = Object.keys(AUTO_DOWNLOAD_FOR_KEYS) as (keyof AutoDownloadPeerTypeSettings)[];
  const enabledKeys = peerKeys
  .filter((key) => settings[key])
  .map((key) => AUTO_DOWNLOAD_FOR_KEYS[key]);

  if(!enabledKeys.length || sizeMax === 0) {
    return {key: 'AutoDownloadOff', peerKeys: []};
  }

  const isAll = enabledKeys.length === peerKeys.length;
  return {
    key: sizeMax !== undefined ?
      (isAll ? 'AutoDownloadUpToOnAllChats' : 'AutoDownloadOnUpToFor') :
      (isAll ? 'AutoDownloadOnAllChats' : 'AutoDownloadOnFor'),
    sizeMax,
    peerKeys: isAll ? [] : enabledKeys
  };
}

export function isAutomaticMediaDownloadEnabled(settings: Pick<StateSettings, 'autoDownloadNew'>) {
  return !settings.autoDownloadNew.pFlags.disabled;
}

export function setAutomaticMediaDownloadEnabled(
  settings: StateSettings['autoDownloadNew'],
  enabled: boolean
): StateSettings['autoDownloadNew'] {
  const next = structuredClone(settings);
  if(enabled) {
    delete next.pFlags.disabled;
  } else {
    next.pFlags.disabled = true;
  }

  return next;
}

export function hasAutoDownloadChanges(settings: Pick<StateSettings, 'autoDownload' | 'autoDownloadNew'>) {
  return !deepEqual(settings.autoDownload, SETTINGS_INIT.autoDownload) ||
    !deepEqual(settings.autoDownloadNew, SETTINGS_INIT.autoDownloadNew);
}

export function formatAutoDownloadSize(size: number) {
  return formatBytes(size);
}

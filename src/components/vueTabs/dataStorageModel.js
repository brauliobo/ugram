import formatBytesPure from '@helpers/formatBytesPure';
import deepEqual from '@helpers/object/deepEqual';
import backend from '@backend';
export const AUTO_DOWNLOAD_FOR_KEYS = {
    contacts: 'AutoDownloadContacts',
    private: 'AutoDownloadPm',
    groups: 'AutoDownloadGroups',
    channels: 'AutoDownloadChannels'
};
export function getAutoDownloadSummary(settings, sizeMax) {
    const peerKeys = Object.keys(AUTO_DOWNLOAD_FOR_KEYS);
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
export function isAutomaticMediaDownloadEnabled(settings) {
    return !backend.model.privacy.isAutoDownloadDisabled(settings.autoDownloadNew);
}
export function setAutomaticMediaDownloadEnabled(settings, enabled) {
    return backend.model.privacy.setAutoDownloadDisabled(settings, !enabled);
}
export function hasAutoDownloadChanges(settings) {
    return !deepEqual(settings.autoDownload, backend.model.localSettings.defaults().autoDownload) ||
        !deepEqual(settings.autoDownloadNew, backend.model.localSettings.defaults().autoDownloadNew);
}
export function formatAutoDownloadSize(size) {
    return formatBytesPure(size);
}

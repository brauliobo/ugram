import {SETTINGS_INIT} from '@config/state';
import formatBytesPure from '@helpers/formatBytesPure';
import deepEqual from '@helpers/object/deepEqual';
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
    return !settings.autoDownloadNew.pFlags.disabled;
}
export function setAutomaticMediaDownloadEnabled(settings, enabled) {
    const next = structuredClone(settings);
    if(enabled) {
        delete next.pFlags.disabled;
    }
    else {
        next.pFlags.disabled = true;
    }
    return next;
}
export function hasAutoDownloadChanges(settings) {
    return !deepEqual(settings.autoDownload, SETTINGS_INIT.autoDownload) ||
        !deepEqual(settings.autoDownloadNew, SETTINGS_INIT.autoDownloadNew);
}
export function formatAutoDownloadSize(size) {
    return formatBytesPure(size);
}

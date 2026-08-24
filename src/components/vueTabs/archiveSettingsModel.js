export const createArchiveSettingsDraft = () => ({
    keepArchivedUnmutedChats: false,
    keepArchiveFromFolders: false,
    archiveNonContactChats: false
});
export function readArchiveSettings(settings) {
    var _a, _b, _c;
    return {
        keepArchivedUnmutedChats: !!((_a = settings.pFlags) === null || _a === void 0 ? void 0 : _a.keep_archived_unmuted),
        keepArchiveFromFolders: !!((_b = settings.pFlags) === null || _b === void 0 ? void 0 : _b.keep_archived_folders),
        archiveNonContactChats: !!((_c = settings.pFlags) === null || _c === void 0 ? void 0 : _c.archive_and_mute_new_noncontact_peers)
    };
}
export function archiveSettingsEqual(first, second) {
    return first.keepArchivedUnmutedChats === second.keepArchivedUnmutedChats &&
        first.keepArchiveFromFolders === second.keepArchiveFromFolders &&
        first.archiveNonContactChats === second.archiveNonContactChats;
}
export function applyArchiveSettings(settings, draft) {
    var _a;
    const next = structuredClone(settings);
    (_a = next.pFlags) !== null && _a !== void 0 ? _a : (next.pFlags = {});
    if (draft.keepArchivedUnmutedChats)
        next.pFlags.keep_archived_unmuted = true;
    else
        delete next.pFlags.keep_archived_unmuted;
    if (draft.keepArchivedUnmutedChats || draft.keepArchiveFromFolders)
        next.pFlags.keep_archived_folders = true;
    else
        delete next.pFlags.keep_archived_folders;
    if (draft.archiveNonContactChats)
        next.pFlags.archive_and_mute_new_noncontact_peers = true;
    else
        delete next.pFlags.archive_and_mute_new_noncontact_peers;
    return next;
}

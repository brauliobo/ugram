import backend from '@backend';

export const createArchiveSettingsDraft = () => ({
  keepArchivedUnmutedChats: false,
  keepArchiveFromFolders: false,
  archiveNonContactChats: false
});
export function readArchiveSettings(settings) {
  return {
    keepArchivedUnmutedChats: backend.model.privacy.isKeepArchivedUnmuted(settings),
    keepArchiveFromFolders: backend.model.privacy.isKeepArchivedFolders(settings),
    archiveNonContactChats: backend.model.privacy.isArchiveAndMuteNonContacts(settings)
  };
}
export function archiveSettingsEqual(first, second) {
  return first.keepArchivedUnmutedChats === second.keepArchivedUnmutedChats &&
    first.keepArchiveFromFolders === second.keepArchiveFromFolders &&
    first.archiveNonContactChats === second.archiveNonContactChats;
}
export function applyArchiveSettings(settings, draft) {
  return backend.model.privacy.applyGlobalSettings(settings, {
    keepArchivedUnmuted: draft.keepArchivedUnmutedChats,
    keepArchivedFolders: draft.keepArchivedUnmutedChats || draft.keepArchiveFromFolders,
    archiveAndMuteNonContacts: draft.archiveNonContactChats
  });
}

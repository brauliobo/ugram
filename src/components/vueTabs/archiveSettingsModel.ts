import type {GlobalPrivacySettings} from '@layer';

export type ArchiveSettingsDraft = {
  keepArchivedUnmutedChats: boolean,
  keepArchiveFromFolders: boolean,
  archiveNonContactChats: boolean
};

export const createArchiveSettingsDraft = (): ArchiveSettingsDraft => ({
  keepArchivedUnmutedChats: false,
  keepArchiveFromFolders: false,
  archiveNonContactChats: false
});

export function readArchiveSettings(settings: GlobalPrivacySettings): ArchiveSettingsDraft {
  return {
    keepArchivedUnmutedChats: !!settings.pFlags?.keep_archived_unmuted,
    keepArchiveFromFolders: !!settings.pFlags?.keep_archived_folders,
    archiveNonContactChats: !!settings.pFlags?.archive_and_mute_new_noncontact_peers
  };
}

export function archiveSettingsEqual(first: ArchiveSettingsDraft, second: ArchiveSettingsDraft) {
  return first.keepArchivedUnmutedChats === second.keepArchivedUnmutedChats &&
    first.keepArchiveFromFolders === second.keepArchiveFromFolders &&
    first.archiveNonContactChats === second.archiveNonContactChats;
}

export function applyArchiveSettings(
  settings: GlobalPrivacySettings,
  draft: ArchiveSettingsDraft
): GlobalPrivacySettings {
  const next = structuredClone(settings);
  next.pFlags ??= {};

  if(draft.keepArchivedUnmutedChats) next.pFlags.keep_archived_unmuted = true;
  else delete next.pFlags.keep_archived_unmuted;

  if(draft.keepArchivedUnmutedChats || draft.keepArchiveFromFolders) next.pFlags.keep_archived_folders = true;
  else delete next.pFlags.keep_archived_folders;

  if(draft.archiveNonContactChats) next.pFlags.archive_and_mute_new_noncontact_peers = true;
  else delete next.pFlags.archive_and_mute_new_noncontact_peers;

  return next;
}

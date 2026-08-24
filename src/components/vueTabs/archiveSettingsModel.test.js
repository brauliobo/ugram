import { applyArchiveSettings, archiveSettingsEqual, createArchiveSettingsDraft, readArchiveSettings } from '@components/vueTabs/archiveSettingsModel';
const settings = {
    _: 'globalPrivacySettings',
    pFlags: {
        keep_archived_unmuted: true,
        archive_and_mute_new_noncontact_peers: true
    }
};
describe('archiveSettingsModel', () => {
    it('reads the privacy flags into the Vue draft shape', () => {
        expect(readArchiveSettings(settings)).toEqual({
            keepArchivedUnmutedChats: true,
            keepArchiveFromFolders: false,
            archiveNonContactChats: true
        });
    });
    it('keeps archived folders when unmuted chats are kept', () => {
        const next = applyArchiveSettings(settings, {
            keepArchivedUnmutedChats: true,
            keepArchiveFromFolders: false,
            archiveNonContactChats: false
        });
        expect(next.pFlags).toEqual({
            keep_archived_unmuted: true,
            keep_archived_folders: true
        });
        expect(settings.pFlags.archive_and_mute_new_noncontact_peers).toBe(true);
    });
    it('compares drafts by value', () => {
        const first = createArchiveSettingsDraft();
        const second = createArchiveSettingsDraft();
        expect(archiveSettingsEqual(first, second)).toBe(true);
        second.archiveNonContactChats = true;
        expect(archiveSettingsEqual(first, second)).toBe(false);
    });
});

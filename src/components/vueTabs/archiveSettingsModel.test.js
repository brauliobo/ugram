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
    it('builds deep-equal TL payload and round-trips through neutral draft', () => {
        const base = {
            _: 'globalPrivacySettings',
            pFlags: {
                hide_read_marks: true,
                archive_and_mute_new_noncontact_peers: true
            },
            noncontact_peers_paid_stars: 50
        };
        const draft = readArchiveSettings(base);
        expect(draft).toEqual({
            keepArchivedUnmutedChats: false,
            keepArchiveFromFolders: false,
            archiveNonContactChats: true
        });
        const next = applyArchiveSettings(base, {
            keepArchivedUnmutedChats: false,
            keepArchiveFromFolders: true,
            archiveNonContactChats: false
        });
        expect(next).toStrictEqual({
            _: 'globalPrivacySettings',
            pFlags: {
                hide_read_marks: true,
                keep_archived_folders: true
            },
            noncontact_peers_paid_stars: 50
        });
        expect('archive_and_mute_new_noncontact_peers' in next.pFlags).toBe(false);
        expect('keep_archived_unmuted' in next.pFlags).toBe(false);
        expect(readArchiveSettings(next)).toEqual({
            keepArchivedUnmutedChats: false,
            keepArchiveFromFolders: true,
            archiveNonContactChats: false
        });
    });
});

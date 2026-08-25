import {SETTINGS_INIT} from '@config/state';
import {formatAutoDownloadSize, getAutoDownloadSummary, isAutomaticMediaDownloadEnabled, setAutomaticMediaDownloadEnabled} from '@components/vueTabs/dataStorageModel';
describe('dataStorageModel', () => {
    it('summarizes enabled peer types and toggles automatic media download without mutation', () => {
        const summary = getAutoDownloadSummary({
            contacts: true,
            private: false,
            groups: true,
            channels: false
        });
        expect(summary).toEqual({
            key: 'AutoDownloadOnFor',
            peerKeys: ['AutoDownloadContacts', 'AutoDownloadGroups']
        });
        const original = structuredClone(SETTINGS_INIT.autoDownloadNew);
        const disabled = setAutomaticMediaDownloadEnabled(original, false);
        expect(isAutomaticMediaDownloadEnabled({autoDownloadNew: original})).toBe(true);
        expect(isAutomaticMediaDownloadEnabled({autoDownloadNew: disabled})).toBe(false);
        expect(original.pFlags.disabled).toBeUndefined();
        const enabled = setAutomaticMediaDownloadEnabled(disabled, true);
        expect(isAutomaticMediaDownloadEnabled({autoDownloadNew: enabled})).toBe(true);
        expect(enabled.pFlags.disabled).toBeUndefined();
        expect(formatAutoDownloadSize(1024 * 1024)).toBe('1.0 MB');
    });
});

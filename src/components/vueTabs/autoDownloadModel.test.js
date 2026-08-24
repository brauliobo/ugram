import { SETTINGS_INIT } from '@config/state';
import { AUTO_DOWNLOAD_FILE_SIZE_MAX, AUTO_DOWNLOAD_FILE_SIZE_MIN, getAutoDownloadFileSize, getAutoDownloadFileSizeProgress, setAutoDownloadPeerType } from '@components/vueTabs/autoDownloadModel';
describe('autoDownloadModel', () => {
    it('updates one peer type without mutating the current settings', () => {
        const original = SETTINGS_INIT.autoDownload.photo;
        const next = setAutoDownloadPeerType(original, 'groups', false);
        expect(next.groups).toBe(false);
        expect(original.groups).toBe(true);
        expect(next.contacts).toBe(original.contacts);
    });
    it('keeps the file-size range endpoints and quartic mapping', () => {
        expect(getAutoDownloadFileSizeProgress(AUTO_DOWNLOAD_FILE_SIZE_MIN)).toBe(0);
        expect(getAutoDownloadFileSizeProgress(AUTO_DOWNLOAD_FILE_SIZE_MAX)).toBe(1);
        expect(getAutoDownloadFileSize(0)).toBe(AUTO_DOWNLOAD_FILE_SIZE_MIN);
        expect(getAutoDownloadFileSize(1)).toBe(AUTO_DOWNLOAD_FILE_SIZE_MAX);
        const initialSize = SETTINGS_INIT.autoDownloadNew.file_size_max;
        const progress = getAutoDownloadFileSizeProgress(initialSize);
        expect(getAutoDownloadFileSize(progress)).toBe(initialSize);
    });
});

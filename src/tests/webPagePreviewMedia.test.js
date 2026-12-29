import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const bubblesSource = readFileSync(resolve(process.cwd(), 'src/components/chat/bubbles/renderWebPage.js'), 'utf8');
describe('web page preview media loading', () => {
    it('loads web-page thumbnails independently from chat photo auto-download settings', () => {
        const webPagePhotoStart = bubblesSource.indexOf('if(willHaveSponsoredPhoto || (photo && !doc && !starGiftAttribute))');
        const webPagePhotoBranch = bubblesSource.slice(webPagePhotoStart, bubblesSource.indexOf('if(storyAttribute)', webPagePhotoStart));
        expect(webPagePhotoStart).toBeGreaterThanOrEqual(0);
        expect(webPagePhotoBranch).toContain('autoDownloadSize: undefined');
        expect(webPagePhotoBranch).not.toContain('autoDownloadSize: this.chat.autoDownload.photo');
    });
});

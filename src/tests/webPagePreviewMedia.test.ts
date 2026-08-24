import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const bubblesSource = readFileSync(resolve(process.cwd(), 'src/components/chat/bubbles.ts'), 'utf8');

describe('web page preview media loading', () => {
  it('loads web-page thumbnails independently from chat photo auto-download settings', () => {
    const webPagePhotoBranch = bubblesSource.slice(
      bubblesSource.indexOf('if(willHaveSponsoredPhoto || (photo && !doc && !starGiftAttribute))'),
      bubblesSource.indexOf('if(storyAttribute)', bubblesSource.indexOf('if(willHaveSponsoredPhoto || (photo && !doc && !starGiftAttribute))'))
    );

    expect(webPagePhotoBranch).toContain('autoDownloadSize: undefined');
    expect(webPagePhotoBranch).not.toContain('autoDownloadSize: this.chat.autoDownload.photo');
  });
});

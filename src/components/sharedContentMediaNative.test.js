import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  class IntersectionObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/webp;base64,';
});

vi.mock('@lib/lottie/lottieLoader', () => ({default: {}}));
import Badge from '@components/badge';
import {Spinner} from '@components/spinner';
import MediaHeader from '@components/mediaHeader';
import {MediaTsx} from '@components/wrappers/mediaTsx';

const root = resolve(process.cwd(), 'src/components');
const nativeOwners = [
  'avatarNew.js',
  'badge.js',
  'browser.js',
  'businessHours.js',
  'clientPip.js',
  'currencyStarIcon.js',
  'emojiDocumentIcon.js',
  'featureDetailsIconSticker.js',
  'geoPin.js',
  'instantView.js',
  'instantViewMath.js',
  'lottieAnimation.js',
  'mediaHeader.js',
  'slideshow.js',
  'spinner.js',
  'webApp.js',
  'wrappers/documentTsx.js',
  'wrappers/mediaTsx.js',
  'wrappers/peerTitle.js',
  'wrappers/photoTsx.js',
  'wrappers/videoTsx.js'
];

afterEach(() => document.body.replaceChildren());

describe('shared content/media native boundaries', () => {
  it('keeps migrated owners free of direct Solid and JSX ownership', () => {
    nativeOwners.forEach((file) => {
      const source = readFileSync(resolve(root, file), 'utf8');
      expect(source, file).not.toMatch(/from ['"]solid-js(?:\/web)?['"]|jsxImportSource/);
    });
  });

  it('renders shared leaf surfaces through ordinary DOM elements', () => {
    const badge = Badge({children: '3', color: 'primary'});
    const spinner = Spinner();
    const header = MediaHeader({children: 'Media'});
    document.body.append(badge, spinner, header);

    expect(badge).toMatchObject({tagName: 'SPAN'});
    expect(badge.textContent).toBe('3');
    expect(spinner.tagName).toBe('svg');
    expect(header.textContent).toBe('Media');
  });

  it('preserves the async media wrapper contract and disposes its middleware', async() => {
    let resolve;
    const loaded = new Promise((result) => resolve = result);
    const results = [];
    const container = MediaTsx({
      doc: {id: 1},
      itemKey: 'doc',
      loader: async({container: target, item}) => {
        const element = document.createElement('span');
        element.textContent = String(item.id);
        target.append(element);
        await loaded;
        return element;
      },
      onResult: (result) => results.push(result)
    });
    document.body.append(container);
    resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(container.textContent).toBe('1');
    expect(results).toHaveLength(1);
    container.dispose();
  });
});

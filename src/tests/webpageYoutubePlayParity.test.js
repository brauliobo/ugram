import {readFileSync} from 'node:fs';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import ChatBubbles from '@components/chat/bubbles';
import PopupElement from '@components/popups';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import {
  decorateWebPageVideoPreview,
  extractYouTubeVideoInfo,
  parseYouTubeTimestamp,
  playWebPageVideo,
  PopupWebPageVideo,
  resolveWebPageVideo
} from '@components/popups/webPageVideo';

vi.hoisted(() => {
  if(!window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    });
  }
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: new Proxy({}, {get: () => vi.fn()})
}));

const rootDir = process.cwd();

function makePhoto() {
  return {
    _: 'photo',
    id: '123456',
    sizes: [{_: 'photoSize', type: 'x', w: 1280, h: 720, size: 1024}]
  };
}

describe('tdesktop parity: YouTube & video webpage thumbnail play button and embedded playback', () => {
  let openSpy;

  beforeEach(() => {
    openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    PopupElement.getPopups(PopupWebPageVideo).forEach((popup) => popup.forceHide());
    openSpy?.mockRestore();
    openSpy = undefined;
    document.body.innerHTML = '';
  });

  it('parses numeric and h/m/s YouTube start timestamps', () => {
    expect(parseYouTubeTimestamp('42')).toBe(42);
    expect(parseYouTubeTimestamp('1m30s')).toBe(90);
    expect(parseYouTubeTimestamp('1h2m3s')).toBe(3723);
    expect(parseYouTubeTimestamp('0')).toBe(0);
    expect(parseYouTubeTimestamp('invalid')).toBe(0);
  });

  it('extracts YouTube video IDs across watch, youtu.be, shorts, live, m.youtube, music.youtube, and embed URLs', () => {
    expect(extractYouTubeVideoInfo('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s')).toMatchObject({
      videoId: 'dQw4w9WgXcQ',
      startSeconds: 90,
      isShort: false
    });
    expect(extractYouTubeVideoInfo('https://youtu.be/dQw4w9WgXcQ?t=42')).toMatchObject({
      videoId: 'dQw4w9WgXcQ',
      startSeconds: 42,
      isShort: false
    });
    expect(extractYouTubeVideoInfo('https://youtube.com/shorts/abcDEF12345')).toMatchObject({
      videoId: 'abcDEF12345',
      startSeconds: 0,
      isShort: true
    });
    expect(extractYouTubeVideoInfo('https://m.youtube.com/watch?v=abcDEF12345&start=15')).toMatchObject({
      videoId: 'abcDEF12345',
      startSeconds: 15
    });
    expect(extractYouTubeVideoInfo('https://music.youtube.com/watch?v=abcDEF12345')).toMatchObject({
      videoId: 'abcDEF12345',
      startSeconds: 0
    });
    expect(extractYouTubeVideoInfo('https://www.youtube.com/live/abcDEF12345?t=12')).toMatchObject({
      videoId: 'abcDEF12345',
      startSeconds: 12
    });
    expect(extractYouTubeVideoInfo('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('renders play overlay and duration badge for a YouTube webPage with photo + embed_url and no document', () => {
    const webPage = {
      _: 'webPage',
      id: '1',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      display_url: 'youtube.com/watch?v=dQw4w9WgXcQ',
      type: 'video',
      site_name: 'YouTube',
      title: 'Never Gonna Give You Up',
      photo: makePhoto(),
      embed_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      embed_width: 1280,
      embed_height: 720,
      duration: 213
    };

    const preview = document.createElement('div');
    preview.className = 'webpage-preview';

    const info = decorateWebPageVideoPreview(preview, webPage);
    expect(info).not.toBeNull();
    expect(info.isYouTube).toBe(true);
    expect(info.embedUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0');
    expect(info.duration).toBe(213);
    expect(info.durationText).toBe('3:33');

    expect(preview.classList.contains('is-playable-video')).toBe(true);
    expect(preview.classList.contains('is-youtube-video')).toBe(true);

    const playBtn = preview.querySelector('.video-play.webpage-video-play');
    expect(playBtn).not.toBeNull();
    expect(playBtn.classList.contains('is-youtube')).toBe(true);

    const durationEl = preview.querySelector('.video-time.webpage-video-duration');
    expect(durationEl).not.toBeNull();
    expect(durationEl.textContent).toBe('3:33');
  });

  it('resolves embed URL with start=42&autoplay=1 and renders play overlay for youtu.be/ID?t=42 even when embed_url is omitted', () => {
    const webPage = {
      _: 'webPage',
      id: '2',
      url: 'https://youtu.be/dQw4w9WgXcQ?t=42',
      display_url: 'youtu.be/dQw4w9WgXcQ?t=42',
      site_name: 'YouTube',
      title: 'Clip With Timestamp',
      photo: makePhoto()
    };

    const preview = document.createElement('div');
    preview.className = 'webpage-preview';

    const info = decorateWebPageVideoPreview(preview, webPage);
    expect(info).not.toBeNull();
    expect(info.isYouTube).toBe(true);
    expect(info.embedUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&start=42');

    const playBtn = preview.querySelector('.video-play.webpage-video-play');
    expect(playBtn).not.toBeNull();
    expect(preview.querySelector('.webpage-video-duration')).toBeNull();
  });

  it('merges start timestamp from webPage.url when Telegram omits start from webPage.embed_url', () => {
    const webPage = {
      _: 'webPage',
      id: '3',
      url: 'https://youtu.be/dQw4w9WgXcQ?t=95',
      type: 'video',
      site_name: 'YouTube',
      photo: makePhoto(),
      embed_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
    };

    const info = resolveWebPageVideo(webPage);
    expect(info.embedUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&start=95');
  });

  it('supports generic non-YouTube embeddable video webPages (e.g. Vimeo)', () => {
    const webPage = {
      _: 'webPage',
      id: '4',
      url: 'https://vimeo.com/123456789',
      type: 'video',
      site_name: 'Vimeo',
      title: 'Sample Vimeo Clip',
      photo: makePhoto(),
      embed_url: 'https://player.vimeo.com/video/123456789',
      duration: 65
    };

    const preview = document.createElement('div');
    preview.className = 'webpage-preview';
    const info = decorateWebPageVideoPreview(preview, webPage);

    expect(info).not.toBeNull();
    expect(info.isYouTube).toBe(false);
    expect(info.embedUrl).toBe('https://player.vimeo.com/video/123456789?autoplay=1');
    const playBtn = preview.querySelector('.video-play.webpage-video-play');
    expect(playBtn).not.toBeNull();
    expect(playBtn.classList.contains('is-youtube')).toBe(false);
    expect(preview.querySelector('.webpage-video-duration')?.textContent).toBe('1:05');
  });

  it('does NOT render a play button for non-video article webPages or webPages with a document', () => {
    const articlePage = {
      _: 'webPage',
      id: '5',
      url: 'https://example.com/news/post',
      type: 'article',
      site_name: 'Example News',
      title: 'Breaking Article',
      photo: makePhoto()
    };

    const preview = document.createElement('div');
    preview.className = 'webpage-preview';
    expect(decorateWebPageVideoPreview(preview, articlePage)).toBeNull();
    expect(preview.classList.contains('is-playable-video')).toBe(false);
    expect(preview.querySelector('.video-play')).toBeNull();
    expect(preview.querySelector('.webpage-video-duration')).toBeNull();

    const docVideoPage = {
      _: 'webPage',
      id: '6',
      url: 'https://t.me/channel/10',
      type: 'video',
      photo: makePhoto(),
      document: {_: 'document', id: '999', type: 'video'}
    };
    expect(resolveWebPageVideo(docVideoPage)).toBeNull();
  });

  it('opens embedded iframe popup on thumbnail/play-button click and closes cleanly on Escape and close button', () => {
    const webPage = {
      _: 'webPage',
      id: '7',
      url: 'https://youtu.be/dQw4w9WgXcQ?t=42',
      type: 'video',
      site_name: 'YouTube',
      title: 'Demo Video',
      photo: makePhoto(),
      embed_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      duration: 125
    };

    const bubble = document.createElement('div');
    bubble.className = 'bubble has-webpage photo';
    const webPageEl = document.createElement('a');
    webPageEl.className = 'webpage';
    webPageEl.href = webPage.url;
    const titleEl = document.createElement('div');
    titleEl.className = 'webpage-title';
    titleEl.textContent = webPage.title;
    const resizer = document.createElement('div');
    resizer.className = 'webpage-preview-resizer';
    const preview = document.createElement('div');
    preview.className = 'webpage-preview';
    const img = document.createElement('img');
    img.className = 'media-photo';
    preview.append(img);
    const videoInfo = decorateWebPageVideoPreview(preview, webPage);
    resizer.append(preview);
    webPageEl.append(titleEl, resizer);
    bubble.append(webPageEl);
    document.body.append(bubble);

    const linkCallback = vi.fn();
    const fakeBubbles = {
      chat: {type: 'chat'},
      webPageVideoInfo: new WeakMap([[preview, videoInfo]]),
      webPageClickCallbacks: new WeakMap([[webPageEl, linkCallback]])
    };

    // 1. Clicking the play button intercepts before MediaViewer and opens embedded player
    const playBtn = preview.querySelector('.webpage-video-play');
    const playClickEvent = new MouseEvent('click', {bubbles: true, cancelable: true});
    Object.defineProperty(playClickEvent, 'target', {value: playBtn});
    const handled = ChatBubbles.prototype.checkTargetForMediaViewer.call(fakeBubbles, playBtn, playClickEvent);

    expect(handled).toBe(true);
    expect(playClickEvent.defaultPrevented).toBe(true);
    expect(linkCallback).not.toHaveBeenCalled();

    const popupEl = document.querySelector('.popup-webpage-video');
    expect(popupEl).not.toBeNull();
    expect(popupEl.classList.contains('active')).toBe(true);

    const iframe = popupEl.querySelector('iframe.webpage-video-iframe');
    expect(iframe).not.toBeNull();
    expect(iframe.src).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&start=42');
    expect(iframe.getAttribute('allowfullscreen')).not.toBeNull();
    expect(iframe.referrerPolicy).toBe('strict-origin-when-cross-origin');

    // External fallback button opens YouTube externally
    const openExternalBtn = popupEl.querySelector('.webpage-video-open-external');
    expect(openExternalBtn).not.toBeNull();
    simulateClickEvent(openExternalBtn);
    expect(openSpy).toHaveBeenCalledWith(webPage.url, '_blank', 'noopener,noreferrer');

    // 2. Pressing Escape closes the popup and immediately tears down the iframe
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    expect(popupEl.classList.contains('active')).toBe(false);
    expect(popupEl.querySelector('iframe.webpage-video-iframe')).toBeNull();
    expect(PopupElement.getPopups(PopupWebPageVideo)).toHaveLength(0);

    // 3. Clicking the thumbnail <img> via dispatchWebPageClick also plays the video and closes via close button
    const imgClickEvent = new MouseEvent('click', {bubbles: true, cancelable: true});
    Object.defineProperty(imgClickEvent, 'target', {value: img});
    const dispatched = ChatBubbles.prototype.dispatchWebPageClick.call(fakeBubbles, webPageEl, imgClickEvent);
    expect(dispatched).toBe(true);
    expect(imgClickEvent.defaultPrevented).toBe(true);
    expect(linkCallback).not.toHaveBeenCalled();

    const secondPopup = document.querySelectorAll('.popup-webpage-video');
    const activePopup = secondPopup[secondPopup.length - 1];
    expect(activePopup.classList.contains('active')).toBe(true);
    expect(activePopup.querySelector('iframe.webpage-video-iframe')?.src).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&start=42'
    );

    const closeBtn = activePopup.querySelector('.popup-close');
    expect(closeBtn).not.toBeNull();
    simulateClickEvent(closeBtn);
    expect(activePopup.classList.contains('active')).toBe(false);
    expect(activePopup.querySelector('iframe.webpage-video-iframe')).toBeNull();

    // 4. Clicking the webpage title text still triggers normal external link handling
    const titleClickEvent = new MouseEvent('click', {bubbles: true, cancelable: true});
    Object.defineProperty(titleClickEvent, 'target', {value: titleEl});
    const titleHandledByMediaViewer = ChatBubbles.prototype.checkTargetForMediaViewer.call(fakeBubbles, titleEl, titleClickEvent);
    expect(titleHandledByMediaViewer).toBeFalsy();
    ChatBubbles.prototype.dispatchWebPageClick.call(fakeBubbles, webPageEl, titleClickEvent);
    expect(linkCallback).toHaveBeenCalledTimes(1);
    expect(PopupElement.getPopups(PopupWebPageVideo)).toHaveLength(0);
  });

  it('falls back to safeWindowOpen when a video webPage has no embed_url', () => {
    const info = resolveWebPageVideo({
      _: 'webPage',
      id: '8',
      url: 'https://example.com/videos/42',
      type: 'video',
      photo: makePhoto()
    });
    expect(info).not.toBeNull();
    expect(info.embedUrl).toBeNull();
    expect(playWebPageVideo(info)).toBeNull();
    expect(openSpy).toHaveBeenCalledWith('https://example.com/videos/42', '_blank', 'noopener,noreferrer');
  });

  it('wires webpage video decoration & styles in bubbles.js and _chatBubble.scss', () => {
    const bubblesSrc = [
      readFileSync(path.join(rootDir, 'src/components/chat/bubbles/renderWebPage.js'), 'utf8'),
      readFileSync(path.join(rootDir, 'src/components/chat/bubbles/interactions.js'), 'utf8')
    ].join('\n');
    expect(bubblesSrc).toContain('decorateWebPageVideoPreview');
    expect(bubblesSrc).toContain('playWebPageVideo');
    expect(bubblesSrc).toContain('is-playable-video');

    const scssSrc = readFileSync(path.join(rootDir, 'src/scss/partials/_chatBubble.scss'), 'utf8');
    expect(scssSrc).toContain('.webpage-video-play');
    expect(scssSrc).toContain('.webpage-video-duration');
  });
});

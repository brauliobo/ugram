import backend from '@backend';
import Button from '@components/button';
import Icon from '@components/icon';
import PopupElement from '@components/popups';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import toHHMMSS from '@helpers/string/toHHMMSS';
import {i18n} from '@lib/langPack';
import styles from '@components/popups/webPageVideo.module.scss';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be'
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;
const VIDEO_IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';

function parseSafeHttpUrl(rawUrl) {
  if(!rawUrl || typeof rawUrl !== 'string') {
    return null;
  }
  try {
    const url = new URL(rawUrl.trim());
    if(url.protocol !== 'https:' && url.protocol !== 'http:') {
      return null;
    }
    return url;
  } catch(err) {
    return null;
  }
}

export function parseYouTubeTimestamp(raw) {
  if(raw === undefined || raw === null || raw === '') {
    return 0;
  }
  const value = String(raw).trim().toLowerCase();
  if(/^\d+$/.test(value)) {
    const secs = parseInt(value, 10);
    return Number.isFinite(secs) && secs > 0 ? secs : 0;
  }
  const match = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if(!match) {
    return 0;
  }
  const hours = match[1] ? parseInt(match[1], 10) : 0;
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const seconds = match[3] ? parseInt(match[3], 10) : 0;
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 ? total : 0;
}

function extractTimestampFromUrl(url) {
  const fromQuery = parseYouTubeTimestamp(url.searchParams.get('start') || url.searchParams.get('t'));
  if(fromQuery > 0) {
    return fromQuery;
  }
  if(url.hash) {
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
    const fromHash = parseYouTubeTimestamp(hashParams.get('t') || hashParams.get('start'));
    if(fromHash > 0) {
      return fromHash;
    }
  }
  return 0;
}

export function extractYouTubeVideoInfo(rawUrl) {
  const url = parseSafeHttpUrl(rawUrl);
  if(!url) {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if(!YOUTUBE_HOSTS.has(host)) {
    return null;
  }
  const segments = url.pathname.split('/').filter(Boolean);
  let videoId = '';
  let isShort = false;

  if(host === 'youtu.be' || host === 'www.youtu.be') {
    videoId = segments[0] || '';
  } else if(segments[0] === 'watch') {
    videoId = url.searchParams.get('v') || '';
  } else if(segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live' || segments[0] === 'v') {
    videoId = segments[1] || '';
    isShort = segments[0] === 'shorts';
  }

  if(!videoId || !YOUTUBE_ID_RE.test(videoId)) {
    return null;
  }

  return {
    videoId,
    startSeconds: extractTimestampFromUrl(url),
    isShort,
    useNoCookie: host.includes('youtube-nocookie.com')
  };
}

function buildYouTubeEmbedUrl({videoId, startSeconds = 0, useNoCookie = false}) {
  const host = useNoCookie ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com';
  const embedUrl = new URL(`${host}/embed/${encodeURIComponent(videoId)}`);
  embedUrl.searchParams.set('autoplay', '1');
  embedUrl.searchParams.set('rel', '0');
  if(startSeconds > 0) {
    embedUrl.searchParams.set('start', String(startSeconds));
  }
  return embedUrl.toString();
}

function normalizeGenericEmbedUrl(rawEmbedUrl) {
  const url = parseSafeHttpUrl(rawEmbedUrl);
  if(!url || url.protocol !== 'https:') {
    return null;
  }
  if(!url.searchParams.has('autoplay')) {
    url.searchParams.set('autoplay', '1');
  }
  return url.toString();
}

function resolveAspectRatio(details, ytInfo) {
  const width = Number(details?.embed?.width);
  const height = Number(details?.embed?.height);
  if(Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    return Math.min(21 / 9, Math.max(9 / 16, width / height));
  }
  if(ytInfo?.isShort) {
    return 9 / 16;
  }
  return 16 / 9;
}

/**
 * Mirrors tdesktop's WebPageType::Video detection (`data_web_page.cpp:ParseWebPageType` +
 * `history_view_web_page.cpp`) and resolves a playable embed URL for YouTube and generic
 * embeddable video webpages when the webpage renders a photo thumbnail without a document.
 */
export function resolveWebPageVideo(webPage) {
  if(!backend.model.media.isWebPage(webPage)) {
    return null;
  }
  if(webPage.document || !webPage.photo) {
    return null;
  }

  const details = backend.model.media.webPageDetails(webPage);
  const embedUrlRaw = details?.embed?.url;
  const ytFromEmbed = extractYouTubeVideoInfo(embedUrlRaw);
  const ytFromUrl = extractYouTubeVideoInfo(webPage.url);
  const ytInfo = ytFromEmbed || ytFromUrl;
  const genericEmbedUrl = !ytInfo ? normalizeGenericEmbedUrl(embedUrlRaw) : null;
  const isVideoType = webPage.type === 'video' || webPage.type === 'gif';

  if(!ytInfo && !genericEmbedUrl && !isVideoType) {
    return null;
  }

  const isYouTube = !!(ytInfo || (typeof details?.siteName === 'string' && details.siteName.toLowerCase() === 'youtube'));
  let embedUrl = null;
  if(ytInfo) {
    embedUrl = buildYouTubeEmbedUrl({
      videoId: ytInfo.videoId,
      startSeconds: ytFromEmbed?.startSeconds || ytFromUrl?.startSeconds || 0,
      useNoCookie: !!ytFromEmbed?.useNoCookie
    });
  } else if(genericEmbedUrl) {
    embedUrl = genericEmbedUrl;
  }

  const rawDuration = Number(webPage.duration);
  const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.floor(rawDuration) : 0;
  const durationText = duration > 0 ? toHHMMSS(duration, false) : '';

  return {
    embedUrl,
    externalUrl: webPage.url || '',
    isYouTube,
    duration,
    durationText,
    aspectRatio: resolveAspectRatio(details, ytInfo),
    title: webPage.title || '',
    siteName: details?.siteName || (isYouTube ? 'YouTube' : '')
  };
}

/**
 * Decorates a `.webpage-preview` thumbnail container with a centered tdesktop-style play
 * button overlay and optional duration pill when `webPage` is a playable video webpage.
 */
export function decorateWebPageVideoPreview(preview, webPage) {
  const videoInfo = resolveWebPageVideo(webPage);
  if(!videoInfo || !preview) {
    return null;
  }

  preview.classList.add('is-playable-video');
  if(videoInfo.isYouTube) {
    preview.classList.add('is-youtube-video');
  }
  preview.dataset.webpageVideo = '1';
  if(videoInfo.embedUrl) {
    preview.dataset.webpageEmbedUrl = videoInfo.embedUrl;
  }

  const playButton = Button('btn-circle video-play webpage-video-play position-center', {
    icon: 'largeplay',
    noRipple: true
  });
  playButton.type = 'button';
  if(videoInfo.isYouTube) {
    playButton.classList.add('is-youtube');
  }
  playButton.setAttribute('aria-label', videoInfo.title || videoInfo.siteName || 'Play video');
  preview.append(playButton);

  if(videoInfo.durationText) {
    const durationBadge = document.createElement('span');
    durationBadge.className = 'video-time webpage-video-duration';
    durationBadge.textContent = videoInfo.durationText;
    preview.append(durationBadge);
  }

  return videoInfo;
}

export class PopupWebPageVideo extends PopupElement {
  constructor(videoInfo) {
    super(`popup-webpage-video ${styles.popup}`, {
      closable: true,
      overlayClosable: true,
      body: true,
      title: true
    });

    this.videoInfo = videoInfo;

    const titleText = document.createElement('span');
    titleText.className = styles.titleText;
    titleText.textContent = videoInfo.title || videoInfo.siteName || 'Video';
    this.title.append(titleText);

    if(videoInfo.siteName && videoInfo.siteName !== titleText.textContent) {
      const siteNameEl = document.createElement('span');
      siteNameEl.className = styles.siteName;
      siteNameEl.textContent = videoInfo.siteName;
      this.title.append(siteNameEl);
    }

    if(videoInfo.externalUrl) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = `webpage-video-open-external ${styles.openExternal}`;
      const label = videoInfo.isYouTube ? 'Open on YouTube' : i18n('OpenInNewTab');
      openBtn.append(label, Icon('arrow_next', styles.openExternalIcon));
      attachClickEvent(openBtn, () => {
        safeWindowOpen(videoInfo.externalUrl);
      }, {listenerSetter: this.listenerSetter});
      this.header.append(openBtn);
    }

    const playerWrap = document.createElement('div');
    playerWrap.className = `webpage-video-player ${styles.playerWrap}`;
    playerWrap.style.setProperty('--webpage-video-aspect-ratio', String(videoInfo.aspectRatio || 16 / 9));

    const iframe = document.createElement('iframe');
    iframe.className = `webpage-video-iframe ${styles.iframe}`;
    iframe.src = videoInfo.embedUrl;
    iframe.title = videoInfo.title || videoInfo.siteName || 'Video player';
    iframe.allow = VIDEO_IFRAME_ALLOW;
    iframe.allowFullscreen = true;
    iframe.setAttribute('allowfullscreen', '');
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.frameBorder = '0';

    this.iframe = iframe;
    playerWrap.append(iframe);
    this.body.append(playerWrap);
  }

  destroy() {
    if(this.iframe) {
      try {
        this.iframe.src = 'about:blank';
      } catch(err) {}
      this.iframe.remove();
      this.iframe = undefined;
    }
    return super.destroy();
  }
}

export function playWebPageVideo(videoInfo) {
  if(!videoInfo) {
    return null;
  }
  if(!videoInfo.embedUrl) {
    if(videoInfo.externalUrl) {
      safeWindowOpen(videoInfo.externalUrl);
    }
    return null;
  }
  PopupElement.getPopups(PopupWebPageVideo).forEach((popup) => popup.forceHide());
  const popup = PopupElement.createPopup(PopupWebPageVideo, videoInfo);
  popup.show();
  return popup;
}

export default playWebPageVideo;

let ipcRenderer = null;
try {
  ({ipcRenderer} = require('electron'));
} catch(_error) {
  ipcRenderer = null;
}

const X_LIKE_ARIA_RE = /\b(?:like|likes|liked|curtir|curtiu|curtida|curtidas|me gusta|gusta|j'aime|aime|gefällt|piace|нравит|좋아요|いいね|喜欢)\b/i;
const X_UNLIKE_ARIA_RE = /\b(?:unlike|descurtir|ya no me gusta|je n'aime plus)\b/i;
const X_BOOKMARK_ARIA_RE = /\b(?:bookmark|bookmarks|bookmarked|salvar|salvo|guardar|guardado|enregistrer|lesezeichen|salva|закладк|ブックマーク|书签)\b/i;
const X_UNBOOKMARK_ARIA_RE = /\b(?:remove from bookmarks|remover dos itens salvos|eliminar de elementos guardados|unbookmark)\b/i;
const X_REPOST_ARIA_RE = /\b(?:repost|reposts|retweet|retweets|repostar|repostado)\b/i;

// Sandboxed service preload for external WebContentsView services (X, WhatsApp, Reddit).
// Exposes nothing to page scripts; communicates with Electron main only over internal IPC.
const SERVICE_INTERNAL_CHANNELS = {
  badge:              'ugram-service-badge',
  share:              'ugram-service-share',
  receiveShare:       'ugram-service-receive-share',
  receiveShareResult: 'ugram-service-receive-share-result',
  automationEvent:    'ugram-service-automation-event',
  notificationClick:  'ugram-service-notification-click'
};

function parseUnreadCountFromTitle(title) {
  if(typeof title !== 'string') {
    return 0;
  }

  const match = title.match(/^\s*[(\[](\d+)\+?[)\]]\s*/);
  if(!match) {
    return 0;
  }

  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function detectServiceMode(href) {
  try {
    const host = new URL(href || window.location.href).hostname.toLowerCase();
    if(host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
      return 'x';
    }
    if(host === 'web.whatsapp.com' || host === 'whatsapp.com' || host.endsWith('.whatsapp.com')) {
      return 'whatsapp';
    }
    if(host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it' || host.endsWith('.redd.it')) {
      return 'reddit';
    }
  } catch(error) {}

  return 'external';
}

function buildShareText(item) {
  if(!item || typeof item !== 'object') {
    return '';
  }

  const text = typeof item.text === 'string' ? item.text.trim() : '';
  const url = typeof item.url === 'string' ? item.url.trim() : '';

  if(text && url) {
    if(text.includes(url)) {
      return text;
    }
    return `${text}\n${url}`;
  }

  return text || url || (typeof item.title === 'string' ? item.title.trim() : '');
}

function dataUrlToFile(fileDescriptor) {
  if(!fileDescriptor || typeof fileDescriptor.dataUrl !== 'string') {
    return null;
  }

  const commaIndex = fileDescriptor.dataUrl.indexOf(',');
  if(commaIndex === -1) {
    return null;
  }

  const header = fileDescriptor.dataUrl.slice(0, commaIndex);
  const body = fileDescriptor.dataUrl.slice(commaIndex + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mime = fileDescriptor.mime || (mimeMatch ? mimeMatch[1] : 'application/octet-stream');
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);

  for(let i = 0; i < binary.length; ++i) {
    bytes[i] = binary.charCodeAt(i);
  }

  const name = fileDescriptor.name || `ugram-share.${mime.split('/')[1] || 'bin'}`;
  return new File([bytes], name, {type: mime});
}

function findFocusedTweetInfo() {
  const selection = window.getSelection();
  const anchorNode = selection?.anchorNode || document.activeElement;
  const anchorEl = anchorNode && anchorNode.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
  const article = anchorEl?.closest?.('article');

  if(!article) {
    return {url: window.location.href, author: ''};
  }

  const permalink = article.querySelector('a[href*="/status/"]');
  const handleLink = article.querySelector('[data-testid="User-Name"] a[href^="/"]');
  const url = permalink?.href || window.location.href;
  const handlePath = handleLink?.getAttribute('href') || '';
  const author = handlePath && !handlePath.includes('/status/') ? `@${handlePath.replace(/^\/+/, '').split('/')[0]}` : '';

  return {url, author};
}

function findFocusedRedditInfo() {
  const selection = window.getSelection();
  const anchorNode = selection?.anchorNode || document.activeElement;
  const anchorEl = anchorNode && anchorNode.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
  const post = anchorEl?.closest?.('shreddit-post, article, [data-testid="post-container"], .thing.link') ||
    document.querySelector('shreddit-post');

  if(!post) {
    return {url: window.location.href, title: document.title || '', author: ''};
  }

  const rawPermalink = post.getAttribute?.('permalink') ||
    post.querySelector?.('a[slot="full-post-link"], a[data-click-id="body"], a[href*="/comments/"]')?.getAttribute?.('href') ||
    '';
  let url = window.location.href;
  if(rawPermalink) {
    try {
      url = new URL(rawPermalink, window.location.origin).toString();
    } catch(error) {}
  }

  const postTitle = (
    post.getAttribute?.('post-title') ||
    post.querySelector?.('[slot="title"], h1, a[data-click-id="body"], a.title')?.textContent ||
    document.title ||
    ''
  ).trim();

  const rawAuthor = post.getAttribute?.('author') ||
    post.querySelector?.('a[href*="/user/"], a[href*="/u/"]')?.textContent ||
    '';
  const cleanAuthor = rawAuthor.trim().replace(/^\/?u\//i, '');
  const author = cleanAuthor ? `u/${cleanAuthor}` : '';

  return {url, title: postTitle, author};
}

function captureCurrentSelectionPayload() {
  const mode = detectServiceMode(window.location.href);
  const text = window.getSelection()?.toString()?.trim() || '';
  let url = window.location.href;
  let title = document.title || '';
  let author = '';

  if(mode === 'x') {
    const info = findFocusedTweetInfo();
    url = info.url;
    author = info.author;
  } else if(mode === 'reddit') {
    const info = findFocusedRedditInfo();
    url = info.url;
    title = info.title || title;
    author = info.author;
  }

  return {
    source: mode,
    target: 'telegram',
    text,
    url,
    title,
    author
  };
}

function focusAndMoveCaretToEnd(element) {
  element.focus();

  if(element.isContentEditable) {
    const selection = window.getSelection();
    if(selection) {
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
}

function readElementText(element) {
  return element.value !== undefined ? String(element.value) : (element.textContent || '');
}

function insertTextIntoComposer(element, text) {
  if(!element || !text) {
    return false;
  }

  focusAndMoveCaretToEnd(element);

  const beforeText = readElementText(element);
  let inserted = false;

  try {
    inserted = document.execCommand('insertText', false, text);
  } catch(error) {
    inserted = false;
  }

  if(inserted && readElementText(element) !== beforeText) {
    return true;
  }

  try {
    const beforeInput = new InputEvent('beforeinput', {
      inputType:  'insertText',
      data:       text,
      bubbles:    true,
      cancelable: true
    });
    element.dispatchEvent(beforeInput);
  } catch(error) {}

  if(readElementText(element) !== beforeText) {
    return true;
  }

  try {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    const pasteEvent = new ClipboardEvent('paste', {
      clipboardData: dt,
      bubbles:       true,
      cancelable:    true
    });
    element.dispatchEvent(pasteEvent);
  } catch(error) {}

  return readElementText(element) !== beforeText || inserted;
}

function attachFilesToComposer(element, fileDescriptors) {
  if(!element || !Array.isArray(fileDescriptors) || !fileDescriptors.length) {
    return 0;
  }

  const files = fileDescriptors.map(dataUrlToFile).filter(Boolean);
  if(!files.length) {
    return 0;
  }

  focusAndMoveCaretToEnd(element);

  const dt = new DataTransfer();
  for(const file of files) {
    dt.items.add(file);
  }

  try {
    const pasteEvent = new ClipboardEvent('paste', {
      clipboardData: dt,
      bubbles:       true,
      cancelable:    true
    });
    element.dispatchEvent(pasteEvent);
  } catch(error) {}

  try {
    const dropEvent = new DragEvent('drop', {
      dataTransfer: dt,
      bubbles:      true,
      cancelable:   true
    });
    element.dispatchEvent(dropEvent);
  } catch(error) {}

  return files.length;
}

function deliverToComposer(composer, composeText, files) {
  const attachedCount = attachFilesToComposer(composer, files);
  if(composeText) {
    insertTextIntoComposer(composer, composeText);
  }

  return {
    delivered: true,
    method:    attachedCount > 0 ? 'composer+files' : 'composer',
    reason:    null
  };
}

function deliverToX(item) {
  const composeText = buildShareText(item);
  const files = Array.isArray(item?.files) ? item.files : [];
  const composer = document.querySelector(
    '[data-testid="tweetTextarea_0"], [role="textbox"][data-testid*="tweet"], [data-testid="dmComposerTextInput"]'
  );

  if(composer) {
    return deliverToComposer(composer, composeText, files);
  }

  if(files.length > 0) {
    return {
      delivered: false,
      method:    'clipboard-fallback',
      reason:    'No X composer is visible. Open a post composer and paste from clipboard.'
    };
  }

  const intentUrl = `https://x.com/intent/post?text=${encodeURIComponent(composeText)}`;
  window.location.assign(intentUrl);

  return {
    delivered: true,
    method:    'intent-url',
    reason:    null
  };
}

function deliverToWhatsApp(item) {
  const composeText = buildShareText(item);
  const files = Array.isArray(item?.files) ? item.files : [];
  const composer = document.querySelector(
    'footer [contenteditable="true"][role="textbox"], [data-testid="conversation-compose-box-input"], div[contenteditable="true"][data-tab="10"]'
  );

  if(!composer) {
    return {
      delivered: false,
      method:    'none',
      reason:    'No active WhatsApp chat is selected. Open a chat and paste from clipboard or retry.'
    };
  }

  return deliverToComposer(composer, composeText, files);
}

function buildRedditSubmitUrl(item) {
  const cleanTitle = typeof item?.title === 'string' ? item.title.trim() : '';
  const cleanText = typeof item?.text === 'string' ? item.text.trim() : '';
  const cleanUrl = typeof item?.url === 'string' ? item.url.trim() : '';
  const params = new URLSearchParams();

  if(cleanUrl) {
    params.set('url', cleanUrl);
    const titleVal = cleanTitle || cleanText;
    if(titleVal) {
      params.set('title', titleVal);
    }
  } else {
    if(cleanTitle) {
      params.set('title', cleanTitle);
    }
    if(cleanText) {
      params.set('text', cleanText);
    }
  }

  const qs = params.toString();
  return qs ? `https://www.reddit.com/submit?${qs}` : 'https://www.reddit.com/submit';
}

function deliverToReddit(item) {
  const composeText = buildShareText(item);
  const files = Array.isArray(item?.files) ? item.files : [];
  const composer = document.querySelector(
    'shreddit-composer [contenteditable="true"], [data-testid="comment-submission-form-richtext"] [contenteditable="true"], div[contenteditable="true"][role="textbox"], textarea[name="body"], textarea[name="text"]'
  );

  if(composer) {
    return deliverToComposer(composer, composeText, files);
  }

  if(files.length > 0) {
    return {
      delivered: false,
      method:    'clipboard-fallback',
      reason:    'No Reddit composer is visible. Open a post or comment box and paste from clipboard.'
    };
  }

  const intentUrl = buildRedditSubmitUrl(item);
  window.location.assign(intentUrl);

  return {
    delivered: true,
    method:    'intent-url',
    reason:    null
  };
}

function handleIncomingShare({mode, item}) {
  const resolvedMode = mode || detectServiceMode(window.location.href);

  if(resolvedMode === 'x') {
    return deliverToX(item);
  }

  if(resolvedMode === 'whatsapp') {
    return deliverToWhatsApp(item);
  }

  if(resolvedMode === 'reddit') {
    return deliverToReddit(item);
  }

  return {
    delivered: false,
    method:    'none',
    reason:    `Unsupported share target mode: ${resolvedMode}`
  };
}

function installTitleObserver() {
  let lastTitle = null;
  let lastCount = null;

  const report = () => {
    const title = document.title || '';
    const unreadCount = parseUnreadCountFromTitle(title);

    if(title === lastTitle && unreadCount === lastCount) {
      return;
    }

    lastTitle = title;
    lastCount = unreadCount;
    ipcRenderer.send(SERVICE_INTERNAL_CHANNELS.badge, {unreadCount, title});
  };

  const attachObservers = () => {
    report();

    if(typeof MutationObserver === 'undefined') {
      return;
    }

    const head = document.head || document.documentElement;
    if(head) {
      const observer = new MutationObserver(report);
      observer.observe(head, {childList: true, subtree: true, characterData: true});
    }
  };

  if(document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', attachObservers, {once: true});
  } else {
    attachObservers();
  }

  window.addEventListener('load', report, {once: true});
  setInterval(report, 3000);
}

function installShareShortcut() {
  window.addEventListener('keydown', (event) => {
    if(!(event.ctrlKey || event.metaKey) || !event.shiftKey) {
      return;
    }

    if(typeof event.key !== 'string' || event.key.toLowerCase() !== 's') {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const payload = captureCurrentSelectionPayload();
    ipcRenderer.send(SERVICE_INTERNAL_CHANNELS.share, payload);
  }, true);
}

function canonicalizeAutomationUrl(rawUrl, baseOrigin = '') {
  if(typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return '';
  }

  try {
    const parsed = baseOrigin ? new URL(rawUrl.trim(), baseOrigin) : new URL(rawUrl.trim());
    if(parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    const host = parsed.hostname.toLowerCase();
    if(host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
      const statusMatch = parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/i);
      if(statusMatch) {
        return `https://x.com/${statusMatch[1]}/status/${statusMatch[2]}`;
      }
    }
    if(host === 'reddit.com' || host.endsWith('.reddit.com')) {
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString();
    }
    return parsed.toString();
  } catch(_error) {
    return '';
  }
}

function classifyXActionButton(button, article) {
  if(!button || typeof button.getAttribute !== 'function') {
    return null;
  }

  const testId = button.getAttribute('data-testid');
  if(testId === 'like') {
    return {type: 'x.like', active: false};
  }
  if(testId === 'unlike') {
    return {type: 'x.like', active: true};
  }
  if(testId === 'bookmark') {
    return {type: 'x.bookmark', active: false};
  }
  if(testId === 'removeBookmark') {
    return {type: 'x.bookmark', active: true};
  }

  const ariaPressed = button.getAttribute('aria-pressed');
  const active = ariaPressed === 'true';
  const ariaLabel = button.getAttribute('aria-label') || '';

  if(ariaLabel && !X_REPOST_ARIA_RE.test(ariaLabel)) {
    if(X_UNLIKE_ARIA_RE.test(ariaLabel)) {
      return {type: 'x.like', active: true};
    }
    if(X_LIKE_ARIA_RE.test(ariaLabel)) {
      return {type: 'x.like', active};
    }
    if(X_UNBOOKMARK_ARIA_RE.test(ariaLabel)) {
      return {type: 'x.bookmark', active: true};
    }
    if(X_BOOKMARK_ARIA_RE.test(ariaLabel)) {
      return {type: 'x.bookmark', active};
    }
  }

  if(ariaPressed !== null && article && typeof article.querySelectorAll === 'function') {
    const toggleButtons = Array.from(article.querySelectorAll('button[aria-pressed]'));
    const idx = toggleButtons.indexOf(button);
    if(toggleButtons.length >= 3 && idx === toggleButtons.length - 2) {
      return {type: 'x.like', active};
    }
    if(toggleButtons.length >= 3 && idx === toggleButtons.length - 1) {
      return {type: 'x.bookmark', active};
    }
  }

  return null;
}

function findXActionButton(article, actionType) {
  if(!article || typeof article.querySelectorAll !== 'function') {
    return null;
  }
  const candidates = article.querySelectorAll(
    '[data-testid="like"], [data-testid="unlike"], [data-testid="bookmark"], [data-testid="removeBookmark"], button[aria-pressed], button[aria-label]'
  );
  for(const btn of candidates) {
    const classified = classifyXActionButton(btn, article);
    if(classified && classified.type === actionType) {
      return {button: btn, active: classified.active};
    }
  }
  return null;
}

function extractXTweetFromArticle(article, fallbackHref = '', baseOrigin = 'https://x.com') {
  if(!article || typeof article.querySelector !== 'function') {
    return null;
  }

  const timeEl = article.querySelector('time');
  const permalinkEl = timeEl?.closest?.('a[href*="/status/"]') || article.querySelector('a[href*="/status/"]');
  const rawHref = permalinkEl?.getAttribute?.('href') || permalinkEl?.href || fallbackHref || '';
  const url = canonicalizeAutomationUrl(rawHref, baseOrigin);
  if(!url) {
    return null;
  }

  let handle = '';
  let author = '';
  const userEl = article.querySelector('[data-testid="User-Name"]');
  if(userEl) {
    const userLines = (userEl.innerText || userEl.textContent || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    author = userLines[0] || '';
    handle = userLines.find((s) => s.startsWith('@')) || '';
    if(!handle) {
      const handleLink = userEl.querySelector?.('a[href^="/"]') || article.querySelector('[data-testid="User-Name"] a[href^="/"]');
      const handlePath = handleLink?.getAttribute?.('href') || '';
      if(handlePath && !handlePath.includes('/status/')) {
        const seg = handlePath.replace(/^\/+/, '').split('/')[0];
        if(seg) {
          handle = `@${seg}`;
        }
      }
    }
  }

  if(!handle && typeof article.querySelectorAll === 'function') {
    const links = Array.from(article.querySelectorAll('a[href^="/"]'));
    const atLink = links.find((a) => /^@[A-Za-z0-9_]+$/.test((a.textContent || '').trim()));
    if(atLink) {
      handle = (atLink.textContent || '').trim();
    }
  }
  if(!handle) {
    const statusMatch = url.match(/x\.com\/([^/]+)\/status\//i);
    if(statusMatch && statusMatch[1] && statusMatch[1] !== 'i') {
      handle = `@${statusMatch[1]}`;
    }
  }
  if(!author && typeof article.querySelectorAll === 'function') {
    const handlePath = handle ? `/${handle.slice(1)}` : '';
    const profileLinks = handlePath
      ? Array.from(article.querySelectorAll(`a[href="${handlePath}" i]`))
      : [];
    const nameLink = profileLinks.find((a) => {
      const t = (a.textContent || '').trim();
      return t && !t.startsWith('@');
    });
    author = (nameLink?.textContent || '').trim() || handle;
  }

  const explicitTextEl = article.querySelector('[data-testid="tweetText"]');
  let text = (explicitTextEl?.innerText || explicitTextEl?.textContent || '').trim();
  if(!text) {
    const langBlock = article.querySelector('[lang]');
    text = (langBlock?.innerText || langBlock?.textContent || '').trim();
  }

  const hasMedia = Boolean(
    article.querySelector(
      'video, [data-testid="tweetPhoto"], [data-testid="videoPlayer"], [data-testid="card.wrapper"] img, img[src*="pbs.twimg.com/media"], img[src*="pbs.twimg.com/ext_tw_video_thumb"], img[src*="pbs.twimg.com/amplify_video_thumb"]'
    )
  );
  const time = timeEl?.getAttribute?.('datetime') || timeEl?.textContent?.trim() || permalinkEl?.textContent?.trim() || '';

  return {
    url,
    author: author || handle,
    handle: handle || author,
    text,
    hasMedia,
    time
  };
}

function findXLoggedInProfileHandle(doc) {
  if(!doc || typeof doc.querySelector !== 'function') {
    return '';
  }
  const tabProfile = doc.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
  const tabHref = tabProfile?.getAttribute?.('href') || '';
  if(tabHref && tabHref.startsWith('/')) {
    const seg = tabHref.slice(1).split('/')[0];
    if(seg) {
      return `@${seg}`;
    }
  }
  const reserved = new Set(['home', 'explore', 'notifications', 'messages', 'i', 'compose', 'search', 'settings', 'jobs', 'communities', 'grok']);
  const navLinks = Array.from(doc.querySelectorAll('header nav a[href^="/"], nav a[href^="/"]'));
  for(const link of navLinks) {
    const href = (link.getAttribute('href') || '').trim();
    const match = href.match(/^\/([A-Za-z0-9_]{1,30})$/);
    if(match && !reserved.has(match[1].toLowerCase())) {
      return `@${match[1]}`;
    }
  }
  return '';
}

function extractRedditPost(post, fallbackHref = '', baseOrigin = 'https://www.reddit.com') {
  if(!post) {
    return null;
  }

  const rawPermalink = post.getAttribute?.('permalink') ||
    post.querySelector?.('a[slot="full-post-link"], a[data-click-id="body"], a[href*="/comments/"]')?.getAttribute?.('href') ||
    fallbackHref ||
    '';
  const url = canonicalizeAutomationUrl(rawPermalink, baseOrigin);
  if(!url) {
    return null;
  }

  const title = (
    post.getAttribute?.('post-title') ||
    post.querySelector?.('[slot="title"], h1, a[data-click-id="body"], a.title')?.textContent ||
    ''
  ).trim();

  const rawAuthor = post.getAttribute?.('author') ||
    post.querySelector?.('a[href*="/user/"], a[href*="/u/"]')?.textContent ||
    '';
  const cleanAuthor = rawAuthor.trim().replace(/^\/?u\//i, '');
  const author = cleanAuthor ? `u/${cleanAuthor}` : '';

  const subreddit = (
    post.getAttribute?.('subreddit-prefixed-name') ||
    post.getAttribute?.('subreddit-name') ||
    post.querySelector?.('a.subreddit')?.textContent ||
    ''
  ).trim();

  const scoreAttr = post.getAttribute?.('score');
  const score = scoreAttr !== null && scoreAttr !== undefined && scoreAttr !== '' ? Number(scoreAttr) : null;

  const hasMedia = Boolean(
    post.querySelector?.(
      'shreddit-player, video, [slot="post-media-container"] img, img[src*="i.redd.it"], img[src*="preview.redd.it"]'
    )
  );

  return {
    url,
    title,
    subreddit,
    author,
    score: Number.isFinite(score) ? score : null,
    hasMedia
  };
}

function getServiceDomHelpersScript() {
  return [
    `const X_LIKE_ARIA_RE = ${X_LIKE_ARIA_RE.toString()};`,
    `const X_UNLIKE_ARIA_RE = ${X_UNLIKE_ARIA_RE.toString()};`,
    `const X_BOOKMARK_ARIA_RE = ${X_BOOKMARK_ARIA_RE.toString()};`,
    `const X_UNBOOKMARK_ARIA_RE = ${X_UNBOOKMARK_ARIA_RE.toString()};`,
    `const X_REPOST_ARIA_RE = ${X_REPOST_ARIA_RE.toString()};`,
    canonicalizeAutomationUrl.toString(),
    classifyXActionButton.toString(),
    findXActionButton.toString(),
    extractXTweetFromArticle.toString(),
    findXLoggedInProfileHandle.toString(),
    extractRedditPost.toString()
  ].join('\n');
}

function extractTweetAutomationPayload(article, actionType, fallbackHref = '', baseOrigin = 'https://x.com') {
  const tweet = extractXTweetFromArticle(article, fallbackHref, baseOrigin);
  if(!tweet) {
    return null;
  }

  return {
    type:      actionType,
    itemKey:   tweet.url,
    url:       tweet.url,
    text:      tweet.text,
    title:     '',
    author:    tweet.handle || tweet.author,
    hasMedia:  tweet.hasMedia,
    source:    'x',
    timestamp: Date.now()
  };
}

function extractRedditAutomationPayload(post, actionType, fallbackHref = '', baseOrigin = 'https://www.reddit.com') {
  const parsed = extractRedditPost(post, fallbackHref, baseOrigin);
  if(!parsed) {
    return null;
  }

  return {
    type:      actionType,
    itemKey:   parsed.url,
    url:       parsed.url,
    text:      '',
    title:     parsed.title,
    author:    parsed.author,
    hasMedia:  parsed.hasMedia,
    source:    'reddit',
    timestamp: Date.now()
  };
}

function emitAutomationEvent(payload) {
  if(!payload || !payload.type || !ipcRenderer || typeof ipcRenderer.send !== 'function') {
    return;
  }
  ipcRenderer.send(SERVICE_INTERNAL_CHANNELS.automationEvent, payload);
}

function installAutomationListeners() {
  if(typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const seenLikesPageKeys = new Set();
  let likesScanTimer = null;

  const scanXLikesPage = () => {
    if(detectServiceMode(window.location.href) !== 'x') {
      return;
    }
    if(!/\/likes(?:\/|\?|$)/i.test(window.location.pathname || '')) {
      return;
    }

    const articles = document.querySelectorAll('article');
    for(const article of articles) {
      const likeState = findXActionButton(article, 'x.like');
      if(!likeState || !likeState.active) {
        continue;
      }
      const payload = extractTweetAutomationPayload(article, 'x.like', '', window.location.origin);
      if(!payload || seenLikesPageKeys.has(payload.itemKey)) {
        continue;
      }
      seenLikesPageKeys.add(payload.itemKey);
      if(seenLikesPageKeys.size > 1000) {
        const first = seenLikesPageKeys.values().next().value;
        seenLikesPageKeys.delete(first);
      }
      emitAutomationEvent({...payload, fromLikesPage: true});
    }
  };

  const scheduleLikesScan = () => {
    if(likesScanTimer) {
      return;
    }
    likesScanTimer = setTimeout(() => {
      likesScanTimer = null;
      scanXLikesPage();
    }, 1500);
  };

  document.addEventListener('click', (event) => {
    const target = event?.target;
    const el = target && target.nodeType === 1 ? target : target?.parentElement;
    if(!el || typeof el.closest !== 'function') {
      return;
    }

    const mode = detectServiceMode(window.location.href);
    if(mode === 'x') {
      const btn = el.closest('[data-testid="like"], [data-testid="unlike"], [data-testid="bookmark"], [data-testid="removeBookmark"], button');
      if(btn) {
        const article = btn.closest('article');
        const action = classifyXActionButton(btn, article);
        if(action && (action.type === 'x.like' || action.type === 'x.bookmark')) {
          if(!action.active) {
            const payload = extractTweetAutomationPayload(article, action.type, window.location.href, window.location.origin);
            if(payload) {
              emitAutomationEvent(payload);
            }
          } else {
            const tweet = extractXTweetFromArticle(article, window.location.href, window.location.origin);
            if(tweet?.url) {
              if(action.type === 'x.like') {
                seenLikesPageKeys.delete(tweet.url);
              }
              emitAutomationEvent({
                type:      action.type === 'x.like' ? 'x.unlike' : 'x.unbookmark',
                itemKey:   tweet.url,
                url:       tweet.url,
                source:    'x',
                timestamp: Date.now()
              });
            }
          }
        }
      }
      return;
    }

    if(mode === 'reddit') {
      const upvoteBtn = el.closest('button[upvote], [data-testid="upvote-button"], button[aria-label*="upvote" i], .arrow.up');
      if(upvoteBtn) {
        const alreadyUpvoted = upvoteBtn.getAttribute?.('aria-pressed') === 'true' ||
          upvoteBtn.classList?.contains('upmod') ||
          (upvoteBtn.hasAttribute?.('pressed') && upvoteBtn.getAttribute('pressed') !== 'false');
        if(!alreadyUpvoted) {
          const post = upvoteBtn.closest('shreddit-post, article, [data-testid="post-container"], .thing.link');
          const payload = extractRedditAutomationPayload(post, 'reddit.upvote', window.location.href, window.location.origin);
          if(payload) {
            emitAutomationEvent(payload);
          }
        }
        return;
      }

      const saveBtn = el.closest('button[aria-label*="save" i], [data-testid="save-button"], .save-button a');
      if(saveBtn) {
        const label = `${saveBtn.getAttribute?.('aria-label') || ''} ${saveBtn.textContent || ''}`;
        if(!/unsave|remove/i.test(label)) {
          const post = saveBtn.closest('shreddit-post, article, [data-testid="post-container"], .thing.link');
          const payload = extractRedditAutomationPayload(post, 'reddit.save', window.location.href, window.location.origin);
          if(payload) {
            emitAutomationEvent(payload);
          }
        }
      }
    }
  }, true);

  window.addEventListener('scroll', () => {
    if(detectServiceMode(window.location.href) === 'x' && /\/likes(?:\/|\?|$)/i.test(window.location.pathname || '')) {
      scheduleLikesScan();
    }
  }, {passive: true});

  // Lightweight incoming WhatsApp message observer (only active on web.whatsapp.com)
  const installWhatsAppObserver = () => {
    if(detectServiceMode(window.location.href) !== 'whatsapp' || typeof MutationObserver === 'undefined') {
      return;
    }

    const seenWaIds = new Set();
    let initialized = false;
    setTimeout(() => {
      document.querySelectorAll('.message-in[data-id], [data-id] .message-in').forEach((node) => {
        const idNode = node.closest?.('[data-id]') || node;
        const id = idNode.getAttribute?.('data-id');
        if(id) {
          seenWaIds.add(id);
        }
      });
      initialized = true;
    }, 3000);

    const observer = new MutationObserver((mutations) => {
      if(!initialized) {
        return;
      }
      for(const mutation of mutations) {
        for(const added of mutation.addedNodes) {
          if(!added || added.nodeType !== 1) {
            continue;
          }
          const incomingNodes = added.matches?.('.message-in')
            ? [added]
            : Array.from(added.querySelectorAll?.('.message-in') || []);
          for(const msgEl of incomingNodes) {
            const idEl = msgEl.closest?.('[data-id]') || msgEl;
            const dataId = idEl.getAttribute?.('data-id') || '';
            if(!dataId || seenWaIds.has(dataId)) {
              continue;
            }
            seenWaIds.add(dataId);
            if(seenWaIds.size > 1000) {
              const first = seenWaIds.values().next().value;
              seenWaIds.delete(first);
            }
            const text = (msgEl.querySelector?.('span.selectable-text, .copyable-text')?.textContent || '').trim();
            const linkEl = msgEl.querySelector?.('a[href^="http"]');
            const url = linkEl?.href || '';
            const author = (
              msgEl.querySelector?.('[data-pre-plain-text]')?.getAttribute?.('data-pre-plain-text')?.replace(/^\[[^\]]*\]\s*/, '').replace(/:\s*$/, '') ||
              document.querySelector?.('#main header [dir="auto"]')?.textContent ||
              ''
            ).trim();
            const hasMedia = Boolean(msgEl.querySelector?.('img[src^="blob:"], video, [data-testid*="media"], [data-testid*="image"]'));
            if(text || url || hasMedia) {
              emitAutomationEvent({
                type:      'whatsapp.incoming',
                itemKey:   `wa:${dataId}`,
                url,
                text,
                title:     '',
                author,
                hasMedia,
                source:    'whatsapp',
                timestamp: Date.now()
              });
            }
          }
        }
      }
    });

    const target = document.body || document.documentElement;
    if(target) {
      observer.observe(target, {childList: true, subtree: true});
    }
  };

  if(document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => {
      scheduleLikesScan();
      installWhatsAppObserver();
    }, {once: true});
  } else {
    scheduleLikesScan();
    installWhatsAppObserver();
  }
}

if(ipcRenderer && typeof ipcRenderer.on === 'function') {
  ipcRenderer.on(SERVICE_INTERNAL_CHANNELS.receiveShare, (_event, payload) => {
    const requestId = payload?.requestId;
    let result;

    try {
      result = handleIncomingShare(payload || {});
    } catch(error) {
      result = {
        delivered: false,
        method:    'error',
        reason:    error?.message || 'Failed to deliver share to service'
      };
    }

    ipcRenderer.send(SERVICE_INTERNAL_CHANNELS.receiveShareResult, {requestId, result});
  });
}

function installNotificationClickRelay() {
  if(typeof window === 'undefined' || !ipcRenderer || typeof ipcRenderer.send !== 'function') {
    return;
  }

  window.addEventListener('message', (event) => {
    if(event?.source !== window) {
      return;
    }
    if(!event?.data || event.data.__ugramServiceNotificationClick !== true) {
      return;
    }
    ipcRenderer.send(SERVICE_INTERNAL_CHANNELS.notificationClick);
  });
}

if(ipcRenderer && typeof ipcRenderer.send === 'function' && typeof window !== 'undefined' && typeof document !== 'undefined') {
  installTitleObserver();
  installShareShortcut();
  installAutomationListeners();
  installNotificationClickRelay();
}

if(typeof module !== 'undefined' && module.exports) {
  module.exports = {
    canonicalizeAutomationUrl,
    classifyXActionButton,
    detectServiceMode,
    extractRedditAutomationPayload,
    extractRedditPost,
    extractTweetAutomationPayload,
    extractXTweetFromArticle,
    findXActionButton,
    findXLoggedInProfileHandle,
    getServiceDomHelpersScript,
    installNotificationClickRelay,
    SERVICE_INTERNAL_CHANNELS
  };
}

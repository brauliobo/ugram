const {ipcRenderer} = require('electron');

// Sandboxed service preload for external WebContentsView services (X, WhatsApp).
// Exposes nothing to page scripts; communicates with Electron main only over internal IPC.
const SERVICE_INTERNAL_CHANNELS = {
  badge:              'ugram-service-badge',
  share:              'ugram-service-share',
  receiveShare:       'ugram-service-receive-share',
  receiveShareResult: 'ugram-service-receive-share-result'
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

function captureCurrentSelectionPayload() {
  const mode = detectServiceMode(window.location.href);
  const text = window.getSelection()?.toString()?.trim() || '';
  let url = window.location.href;
  let author = '';

  if(mode === 'x') {
    const info = findFocusedTweetInfo();
    url = info.url;
    author = info.author;
  }

  return {
    source: mode,
    target: 'telegram',
    text,
    url,
    title:  document.title || '',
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

function insertTextIntoComposer(element, text) {
  if(!element || !text) {
    return false;
  }

  focusAndMoveCaretToEnd(element);

  const beforeText = element.value !== undefined ? String(element.value) : (element.textContent || '');
  let inserted = false;

  try {
    inserted = document.execCommand('insertText', false, text);
  } catch(error) {
    inserted = false;
  }

  const afterExecText = element.value !== undefined ? String(element.value) : (element.textContent || '');
  if(inserted && afterExecText !== beforeText) {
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

  const afterInputText = element.value !== undefined ? String(element.value) : (element.textContent || '');
  if(afterInputText !== beforeText) {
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

  const afterPasteText = element.value !== undefined ? String(element.value) : (element.textContent || '');
  return afterPasteText !== beforeText || inserted;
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

function deliverToX(item) {
  const composeText = buildShareText(item);
  const files = Array.isArray(item?.files) ? item.files : [];
  const composer = document.querySelector(
    '[data-testid="tweetTextarea_0"], [role="textbox"][data-testid*="tweet"], [data-testid="dmComposerTextInput"]'
  );

  if(composer) {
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

function handleIncomingShare({mode, item}) {
  const resolvedMode = mode || detectServiceMode(window.location.href);

  if(resolvedMode === 'x') {
    return deliverToX(item);
  }

  if(resolvedMode === 'whatsapp') {
    return deliverToWhatsApp(item);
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

installTitleObserver();
installShareShortcut();

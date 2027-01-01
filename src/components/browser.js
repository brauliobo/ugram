import {albumMessageIds} from '@/ui/messages/album';
import styles from '@components/browser.module.scss';
import ButtonIcon from '@components/buttonIcon';
import Icon from '@components/icon';
import InputSearch from '@components/inputSearch';
import WebApp from '@components/webApp';
import TelegramWebView from '@components/telegramWebView';
import {avatarNew} from '@components/avatarNew';
import {getMiddleware} from '@helpers/middleware';
import {InstantView, richTextToString} from '@components/instantView';
import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import limitSymbols from '@helpers/string/limitSymbols';
import classNames from '@helpers/string/classNames';
import {getPeerDisplayName, getUserFullName} from '@helpers/peerDisplayName';
import {INTERNAL_LINK_TYPE} from '@lib/internalLink';
import {appendContent} from '@components/sharedMedia/dom';
import showForwardPopup from '@components/popups/forward';
import internalLinkProcessor from '@lib/internalLinkProcessor';
import parseArticleUrl from '@helpers/string/parseArticleUrl';
import backend from '@backend';
import {TopPeerCategory, RichBlockKind} from '@backend/model';

let lastContext;

function titleText(title) {
  if(title instanceof Node) return title.textContent || '';
  return String(title || '');
}

function pageTitle(page) {
  return typeof page.title === 'function' ? page.title() : page.title;
}

function makePage(props = {}) {
  const page = {...props};
  page.id ||= Math.random().toString(36).slice(2);
  page.menuButtons ||= [];
  return page;
}

function createButton(icon, onClick, className) {
  const button = ButtonIcon(classNames(icon, className), {noRipple: true});
  if(onClick) button.addEventListener('click', onClick);
  return button;
}

function createBrowserContext() {
  const root = document.createElement('div');
  root.className = styles.Browser;
  root.dataset.testid = 'in-app-browser';
  const header = document.createElement('div');
  header.className = styles.BrowserHeader;
  const back = createButton('back', () => {
    const page = context.pages[context.index];
    if(page?.needBackButton) page.onBackClick?.();
    else void context.close(page);
  }, styles.BrowserHeaderButton);
  const tabs = document.createElement('div');
  tabs.className = styles.BrowserHeaderTabs;
  const tabsScrollable = document.createElement('div');
  tabsScrollable.className = styles.BrowserHeaderTabsScrollable;
  const add = createButton('plus', () => openCatalogueInAppBrowser(), classNames(styles.BrowserHeaderButton, styles.BrowserHeaderNewButton));
  const collapse = createButton('app_shrink', () => context.toggleCollapsed(), styles.BrowserHeaderButton);
  tabsScrollable.append(tabs);
  header.append(back, tabsScrollable, add, collapse);
  const body = document.createElement('div');
  body.className = styles.BrowserBody;
  root.append(header, body);
  document.body.append(root);

  const context = {
    root,
    pages: [],
    index: 0,
    collapsed: false,
    destroyed: false,
    add(page) {
      page = makePage(page);
      this.pages.push(page);
      this.select(this.pages.length - 1);
      return page;
    },
    async close(page) {
      const index = this.pages.findIndex((item) => item.id === page?.id);
      if(index < 0) return;
      await page.isConfirmationNeededOnClose?.();
      if(this.pages.length === 1) {
        this.destroy();
        return;
      }
      this.pages.splice(index, 1);
      this.index = Math.min(this.index, this.pages.length - 1);
      if(index < this.index) this.index--;
      page.dispose?.();
      this.render();
    },
    destroy() {
      if(this.destroyed) return;
      this.destroyed = true;
      this.pages.splice(0).forEach((page) => page.dispose?.());
      root.remove();
      if(lastContext === this) lastContext = undefined;
    },
    replace(page, original) {
      const index = this.pages.findIndex((item) => item.id === original.id);
      if(index < 0) return this.add(page);
      original.dispose?.();
      page = makePage(page);
      page.id = original.id;
      this.pages[index] = page;
      this.index = index;
      this.render();
      return page;
    },
    select(page) {
      const index = typeof page === 'number' ? page : this.pages.findIndex((item) => item.id === page?.id);
      if(index < 0 || index >= this.pages.length) return;
      this.index = index;
      this.collapsed = false;
      this.render();
    },
    toggleCollapsed(value) {
      this.collapsed = value === undefined ? !this.collapsed : !!value;
      root.classList.toggle(styles.collapsed, this.collapsed);
      this.render();
      this.pages[this.index]?.notifyVisible?.(!this.collapsed);
    },
    render() {
      root.classList.toggle(styles.collapsed, this.collapsed);
      const icon = this.pages[this.index]?.displayCloseButton ? 'close' : 'back';
      back.querySelector('.button-icon')?.replaceWith(Icon(icon, 'button-icon'));
      tabs.replaceChildren();
      this.pages.forEach((page, index) => {
        const tab = document.createElement('div');
        tab.className = classNames(styles.BrowserHeaderTab, index === this.index && styles.active, index === 0 && styles.first);
        tab.style.zIndex = String(Math.max(1, 4 - index));
        const tabIcon = document.createElement('span');
        tabIcon.className = styles.BrowserHeaderTabIconInner;
        appendContent(tabIcon, page.icon || Icon('boostcircle'));
        const title = document.createElement('div');
        title.className = styles.BrowserHeaderTabTitle;
        title.textContent = titleText(pageTitle(page));
        const close = createButton('close', (event) => {
          event.stopPropagation();
          void this.close(page);
        }, styles.BrowserHeaderTabClose);
        tab.append(tabIcon, title, close);
        tab.addEventListener('click', () => this.select(index));
        tabs.append(tab);
      });
      body.replaceChildren();
      this.pages.forEach((page, index) => {
        const pageElement = document.createElement('div');
        pageElement.className = classNames(styles.BrowserPage, index !== this.index && 'hide');
        appendContent(pageElement, typeof page.content === 'function' ? page.content() : page.content);
        body.append(pageElement);
      });
      back.classList.toggle('state-back', !!this.pages[this.index]?.needBackButton);
      collapse.classList.toggle('hide', !this.pages.length);
      collapse.querySelector('.button-icon')?.replaceWith(Icon(this.collapsed ? 'app_expand' : 'app_shrink', 'button-icon'));
    }
  };
  lastContext = context;
  return context;
}

export function openInAppBrowser(page) {
  if(!page) return;
  const context = lastContext || createBrowserContext();
  const result = context.add(page);
  context.toggleCollapsed(false);
  return result;
}

export async function openWebAppInAppBrowser(options) {
  if(lastContext && options.cacheKey) {
    const existing = lastContext.pages.find((page) => page.cacheKey === options.cacheKey);
    if(existing) {
      lastContext.select(existing);
      return existing;
    }
  }
  const pageRef = {value: undefined};
  let destroyRequested = false;
  const header = document.createElement('div');
  const titleElement = document.createElement('div');
  const body = document.createElement('div');
  const webApp = new WebApp({...options, header, title: titleElement, body, forceHide: () => {
    destroyRequested = true;
    void lastContext?.close(pageRef.value);
  }, onBackStatus: (visible) => {
    if(pageRef.value) {
      pageRef.value.needBackButton = visible;
      lastContext?.render();
    }
  }});
  const title = await webApp.getTitle(true);
  if(destroyRequested) {
    webApp.destroy();
    options.onClose?.();
    return;
  }
  const middlewareHelper = getMiddleware();
  const avatar = avatarNew({peerId: webApp.getPeerId(), size: 24, middleware: middlewareHelper.get()});
  await avatar.readyThumbPromise;
  if(destroyRequested) {
    webApp.destroy();
    avatar.dispose();
    middlewareHelper.destroy();
    options.onClose?.();
    return;
  }
  const page = makePage({
    title,
    icon: avatar.node,
    menuButtons: webApp.getMenuButtons(),
    cacheKey: webApp.cacheKey,
    content: webApp.body,
    isConfirmationNeededOnClose: () => webApp.isConfirmationNeededOnClose(),
    onBackClick: webApp.onBackClick,
    notifyVisible: (visible) => webApp.notifyVisible(visible),
    dispose: () => {
      webApp.destroy();
      avatar.dispose();
      middlewareHelper.destroy();
      options.onClose?.();
    }
  });
  pageRef.value = page;
  let result;
  await webApp.init(() => {
    if(destroyRequested) return;
    const existing = lastContext?.pages.find((item) => item.isCatalogue);
    result = existing ? lastContext.replace(page, existing) : openInAppBrowser(page);
  });
  if(destroyRequested) {
    webApp.destroy();
    avatar.dispose();
    middlewareHelper.destroy();
    options.onClose?.();
    return;
  }
  return result;
}

const GAME_SANDBOX_ATTRIBUTES = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals allow-orientation-lock allow-pointer-lock';
const GAME_ALLOW_ATTRIBUTES = 'accelerometer; gyroscope; magnetometer; gamepad; fullscreen; autoplay; clipboard-write;';

export async function openGameInAppBrowser(options) {
  const {game, message, url} = options;
  const cacheKey = `game-${game.id}-${message.peerId}-${backend.model.message.id(message)}`;
  const existing = lastContext?.pages.find((page) => page.cacheKey === cacheKey);
  if(existing) {
    lastContext.select(existing);
    return existing;
  }
  const share = async() => {
    const mids = await albumMessageIds(message);
    showForwardPopup({[message.peerId]: mids});
  };
  const body = document.createElement('div');
  body.className = styles.BrowserGameBody;
  const view = new TelegramWebView({url, sandbox: GAME_SANDBOX_ATTRIBUTES, allow: GAME_ALLOW_ATTRIBUTES, onLoad: () => view.iframe.style.opacity = '1'});
  view.iframe.className = styles.BrowserGameIframe;
  view.iframe.style.opacity = '0';
  body.append(view.iframe);
  view.addEventListener('share_game', share);
  view.addEventListener('share_score', share);
  const middlewareHelper = getMiddleware();
  const avatar = avatarNew({peerId: (message.viaBotId || backend.model.message.senderPeerId(message))?.toPeerId?.(false) || message.peerId, size: 24, middleware: middlewareHelper.get()});
  await avatar.readyThumbPromise;
  const page = {
    title: game.title || '',
    icon: avatar.node,
    menuButtons: [{icon: 'forward', text: 'ShareFile', onClick: share, verify: () => true}],
    content: body,
    cacheKey,
    dispose: () => {
      view.destroy();
      avatar.dispose();
      middlewareHelper.destroy();
    }
  };
  const opened = openInAppBrowser(page);
  view.onMount();
  return opened;
}

function createCataloguePage() {
  const content = document.createElement('div');
  content.className = styles.BrowserCatalogue;
  let peers = [];
  const list = document.createElement('div');
  list.className = styles.BrowserCatalogueList;
  const render = (rawQuery = '') => {
    const query = rawQuery.trim().toLocaleLowerCase();
    list.replaceChildren();
    peers.filter((peerId) => {
      const peer = backend.peers.peek(peerId);
      const names = [getUserFullName(peer), ...backend.model.peer.activeUsernames(peer)].filter(Boolean).join(' ').toLocaleLowerCase();
      return !query || names.includes(query);
    }).forEach((peerId) => {
      const button = document.createElement('button');
      button.className = 'similar-channels-channel';
      const peer = backend.peers.peek(peerId);
      button.textContent = getPeerDisplayName(peer, {fallback: String(peerId), includeUsername: false});
      button.addEventListener('click', async() => {
        internalLinkProcessor.processWebAppLink({type: INTERNAL_LINK_TYPE.WEB_APP, appname: '', domain: backend.model.peer.activeUsernames(peer)[0]});
      });
      list.append(button);
    });
  };
  const inputSearch = new InputSearch({
    placeholder: 'Search',
    debounceTime: 0,
    onChange: render
  });
  inputSearch.container.classList.add(styles.BrowserCatalogueSearch);
  content.append(inputSearch.container, list);
  void Promise.resolve(backend.contacts.getTopPeers(TopPeerCategory.APPS)).then((result) => {
    peers = result.map((peer) => peer.id);
    render(inputSearch.value);
  });
  return {title: 'Open App', icon: Icon('plus'), content, isCatalogue: true, dispose: () => inputSearch.remove()};
}

export function openCatalogueInAppBrowser() {
  const existing = lastContext?.pages.find((page) => page.isCatalogue);
  if(existing) {
    lastContext.select(existing);
    return existing;
  }
  return openInAppBrowser(createCataloguePage());
}

export async function openInstantViewInAppBrowser({webPageId, cachedPage: page, siteName, anchor, url = page?.url}) {
  if(!page && url) {
    const result = await backend.messages.getWebPage({url});
    if(!result) return;
    webPageId = result.id;
    ({instantView: page, siteName} = backend.model.media.webPageDetails(result));
  }
  if(!page) return;
  if(!url) url = page.url;
  const article = parseArticleUrl(url);
  let displayCloseButton = false;
  if(webPageId && article && backend.supports('account.browser')) {
    const settings = await backend.account.getBrowserSettings();
    const preference = settings.exceptions.find(({domain}) => domain === article.hostname);
    if(preference?.external ?? settings.openExternalBrowser) return safeWindowOpen(url);
    displayCloseButton = settings.displayCloseButton;
  }
  const titleBlock = page.blocks?.find((block) => backend.model.richDocument.blockKind(block) === RichBlockKind.TITLE);
  const title = titleBlock ? limitSymbols(richTextToString(titleBlock.text), 20) : siteName || 'Instant View';
  const content = InstantView({webPageId, page, anchor, collapse: () => lastContext?.toggleCollapsed(true)});
  const pageState = {
    title,
    displayCloseButton,
    icon: Icon('boostcircle'),
    content,
    url,
    setAnchor: (value) => {
      const target = Array.from(content.querySelectorAll('[id]')).find((item) => item.id.endsWith(value));
      target?.scrollIntoView({behavior: 'smooth', block: 'start'});
    },
    menuButtons: [
      {icon: 'newtab', text: 'OpenInNewTab', onClick: () => safeWindowOpen(url), verify: () => !!article},
      {icon: 'copy', text: 'CopyLink', onClick: async() => {
        copyTextToClipboard(url);
        const {toastNew} = await import('@components/toast');
        toastNew({langPackKey: 'LinkCopied'});
      }, verify: () => !!url}
    ],
    dispose: () => content.remove()
  };
  const current = lastContext?.pages.find((item) => item.url === url);
  if(current && anchor) {
    current.setAnchor?.(anchor);
    lastContext.select(current);
    return current;
  }
  return openInAppBrowser(pageState);
}

export {lastContext};

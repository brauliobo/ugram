import {SliderSuperTab} from '@components/slider';
import wrapDocument from '@components/wrappers/document';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appDownloadManager from '@lib/appDownloadManager';
import showForwardPopup from '@components/popups/forward';
import LazyLoadQueue from '@components/lazyLoadQueue';
import createContextMenu from '@helpers/dom/createContextMenu';
import {getMiddleware} from '@helpers/middleware';
import styles from '@components/sidebarRight/tabs/savedMusic.module.scss';
import backend from '@backend';

function createFakeMessage(doc, peerId, mid) {
  return Promise.resolve(backend.model.message.buildLocal({
    id: mid,
    mid,
    peerEntity: backend.peers.peek(peerId),
    peerId,
    fromId: peerId,
    date: doc.date,
    text: '',
    fakeForSavedMusic: true,
    mediaDocument: doc
  }));
}

class SavedMusicListLoader {
  constructor(peerId) {
    this.peerId = peerId;
    this.offset = 0;
    this.mid = 0;
    this.loading = false;
    this.finished = false;
  }

  async load(target, middleware) {
    if(this.loading || this.finished)
      return;
    this.loading = true;
    try {
      const result = await backend.profile.getSavedMusic({peerId: this.peerId, offset: this.offset, limit: 50});
      if(!middleware())
        return;
      this.offset += result.documents.length;
      this.finished = this.offset >= result.count;
      const queue = new LazyLoadQueue();
      const startMid = this.mid;
      this.mid -= result.documents.length;
      const elements = await Promise.all(result.documents.map(async(doc, idx) => {
        const message = await createFakeMessage(doc, this.peerId, startMid - idx - 1);
        if(!middleware())
          return;
        appMediaPlaybackController.addMedia({message, autoload: false, clean: false, middleware});
        const element = await wrapDocument({message, middleware, fontWeight: 400, voiceAsMusic: true, lazyLoadQueue: queue, autoDownloadSize: 0, getSize: () => 320});
        if(!middleware())
          return;
        element.classList.add('audio-48', 'search-super-item');
        element.message = message;
        return element;
      }));
      queue.clear();
      if(!middleware())
        return;
      const fragment = document.createDocumentFragment();
      for(const element of elements) {
        if(element) fragment.append(element);
      }
      target.append(fragment);
      target.closest('.scrollable')?.checkForTriggers?.();
    }
    finally {
      this.loading = false;
    }
  }
}

function createContent(peerId, scrollable) {
  const content = document.createElement('div');
  content.className = styles.content;
  const list = document.createElement('div');
  list.className = styles.list;
  content.append(list);
  const middlewareHelper = getMiddleware();
  const loader = new SavedMusicListLoader(peerId);
  const load = () => loader.load(list, middlewareHelper.get());
  scrollable.onScrolledBottom = load;
  createContextMenu({
    listenTo: list,
    buttons: [{
      icon: 'forward',
      text: 'Forward',
      onClick: () => {
        const message = list.querySelector('.context-menu-target')?.message;
        if(!message)
          return;
        showForwardPopup({[message.peerId]: [{savedMusic: message}]});
      }
    }, {
      icon: 'download',
      text: 'MediaViewer.Context.Download',
      onClick: () => {
        const message = list.querySelector('.context-menu-target')?.message;
        const doc = message?.media?.document;
        if(doc)
          appDownloadManager.downloadToDisc({media: doc});
      }
    }],
    findElement: event => {
      const element = event.target.closest('.audio');
      list.querySelectorAll('.context-menu-target').forEach(item => item.classList.remove('context-menu-target'));
      element?.classList.add('context-menu-target');
      return element;
    }
  });
  void load();
  return {content, destroy: () => {
    scrollable.onScrolledBottom = undefined;
    middlewareHelper.destroy();
    list.replaceChildren();
  }};
}

export async function openSavedMusic(sidebar, peerId) {
  const current = sidebar.getTab(AppSavedMusicTab);
  if(current?.peerId === peerId) {
    await sidebar.closeTabsUntilTab(current);
  } else {
    await sidebar.createTab(AppSavedMusicTab).open(peerId);
    current?.close();
  }
  sidebar.toggleSidebar(true);
}

class AppSavedMusicTab extends SliderSuperTab {
  init(peerId) {
    this.peerId = peerId;
    this.container.classList.add(styles.container);
    this.setTitle('SavedMusicTab');
    const content = createContent(this.peerId, this.scrollable);
    this.scrollable.container.append(content.content);
    this.destroyContent = content.destroy;
  }

  onCloseAfterTimeout() {
    super.onCloseAfterTimeout();
    this.destroyContent?.();
  }
}

import {SliderSuperTab} from '@components/slider';
import rootScope from '@lib/rootScope';
import wrapDocument from '@components/wrappers/document';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appDownloadManager from '@lib/appDownloadManager';
import showForwardPopup from '@components/popups/forward';
import LazyLoadQueue from '@components/lazyLoadQueue';
import createContextMenu from '@helpers/dom/createContextMenu';
import {getMiddleware} from '@helpers/middleware';
import styles from '@components/sidebarRight/tabs/savedMusic.module.scss';

function createFakeMessage(doc, peerId, mid) {
  return rootScope.managers.appPeersManager.getOutputPeer(peerId).then(peer => ({
    _: 'message',
    id: mid,
    mid,
    peer_id: peer,
    peerId,
    fromId: peerId,
    date: doc.date,
    message: '',
    pFlags: {local: true, fakeForSavedMusic: true},
    media: {_: 'messageMediaDocument', document: doc, pFlags: {}}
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
      const result = await rootScope.managers.appProfileManager.getSavedMusic(this.peerId.toUserId(), this.offset, 50);
      this.offset += result.documents.length;
      this.finished = this.offset >= result.count;
      const queue = new LazyLoadQueue();
      for(const doc of result.documents) {
        const message = await createFakeMessage(doc, this.peerId, --this.mid);
        appMediaPlaybackController.addMedia({message, autoload: false, clean: false, middleware});
        const element = await wrapDocument({message, middleware, fontWeight: 400, voiceAsMusic: true, lazyLoadQueue: queue, autoDownloadSize: 0, getSize: () => 320});
        element.classList.add('audio-48', 'search-super-item');
        element.message = message;
        target.append(element);
      }
      queue.clear();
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
  const middleware = getMiddleware();
  const loader = new SavedMusicListLoader(peerId);
  const load = () => loader.load(list, middleware);
  scrollable.onScrolledBottom = load;
  createContextMenu({
    listenTo: list,
    buttons: [{
      icon: 'forward',
      text: 'Forward',
      onClick: async() => {
        const message = list.querySelector('.context-menu-target')?.message;
        if(!message)
          return;
        await rootScope.managers.appMessagesManager.saveMessages([message]);
        showForwardPopup({[message.peerId]: [message.mid]});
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
    list.replaceChildren();
  }};
}

export default class AppSavedMusicTab extends SliderSuperTab {
  init() {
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

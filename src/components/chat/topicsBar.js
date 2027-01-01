import {getForumTopics} from '@stores/dialogs';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import Icon from '@components/icon';
import ButtonIcon from '@components/buttonIcon';
import {i18n} from '@lib/langPack';
import {getMiddleware} from '@helpers/middleware';
import ListenerSetter from '@helpers/listenerSetter';
import {ChatType} from '@components/chat/chatType';
import appDialogsManager from '@lib/appDialogsManager';
import styles from './topicsBar.module.scss';
import backend, {BACKEND_EVENTS} from '@backend';

const MODE_STORAGE_KEY = 'ugram:topicsBarMode';

function readTopicsBarMode() {
  try {
    return localStorage.getItem(MODE_STORAGE_KEY) === 'left' ? 'left' : 'top';
  } catch(_err) {
    return 'top';
  }
}

function saveTopicsBarMode(mode) {
  try {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch(_err) {
    // ignore storage errors
  }
}

function sortForumTopics(topics) {
  return topics
    .filter((topic) => topic && !backend.model.dialog.isHidden(topic))
    .slice()
    .sort((a, b) => {
      const pinDiff = (backend.model.dialog.isPinned(b) ? 1 : 0) - (backend.model.dialog.isPinned(a) ? 1 : 0);
      if(pinDiff) return pinDiff;
      const idxA = a.index_0 ?? a.date ?? 0;
      const idxB = b.index_0 ?? b.date ?? 0;
      return (idxB - idxA) || (b.id - a.id);
    });
}

export default class ChatTopicsBar {
  constructor(chat) {
    this.chat = chat;
    this.peerId = undefined;
    this.threadId = undefined;
    this.mode = readTopicsBarMode();
    this.renderVersion = 0;
    this.renderMiddlewareHelper = getMiddleware();
    this.listenerSetter = new ListenerSetter();
    this.fetchedPeers = new Set();

    this.container = document.createElement('div');
    this.container.className = styles.bar;
    this.container.dataset.testid = 'chat-topics-bar';
    this.container.hidden = true;

    this.scroll = document.createElement('div');
    this.scroll.className = styles.scroll;

    this.actions = document.createElement('div');
    this.actions.className = styles.actions;

    this.toggleModeBtn = ButtonIcon('rightpanel', {noRipple: true});
    this.toggleModeBtn.classList.add(styles.actionBtn);
    this.toggleModeBtn.addEventListener('click', () => {
      this.setMode(this.mode === 'top' ? 'left' : 'top');
    });

    this.openDrawerBtn = ButtonIcon('topics', {noRipple: true});
    this.openDrawerBtn.classList.add(styles.actionBtn);
    this.openDrawerBtn.title = 'Topics list';
    this.openDrawerBtn.addEventListener('click', () => {
      if(this.peerId) {
        void appDialogsManager.toggleForumTabByPeerId(this.peerId, true);
      }
    });

    this.actions.append(this.toggleModeBtn, this.openDrawerBtn);
    this.container.append(this.scroll, this.actions);

    this.applyModeClass();

    const refreshIfMatching = (peerId) => {
      if(this.peerId && String(peerId) === String(this.peerId)) {
        this.scheduleRender();
      }
    };

    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_FLUSH, ({dialog}) => {
      if(backend.model.dialog.isForumTopic(dialog)) refreshIfMatching(dialog.peerId);
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_UNREAD, ({dialog}) => {
      if(backend.model.dialog.isForumTopic(dialog)) refreshIfMatching(dialog.peerId);
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, (dialogs) => {
      if(!this.peerId || !dialogs) return;
      for(const [, entry] of dialogs) {
        if(entry?.topics?.size && String(entry.dialog?.peerId) === String(this.peerId)) {
          this.scheduleRender();
          return;
        }
      }
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.FORUM_TOPIC_EDIT, ({peerId}) => refreshIfMatching(peerId)));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.FORUM_TOPIC_DELETED, ({peerId}) => refreshIfMatching(peerId)));
  }

  applyModeClass() {
    const isLeft = this.mode === 'left';
    this.container.classList.toggle(styles.isLeft, isLeft);
    this.chat.container?.classList.toggle('has-topics-bar-top', !this.container.hidden && !isLeft);
    this.chat.container?.classList.toggle('has-topics-bar-left', !this.container.hidden && isLeft);
    this.toggleModeBtn.title = isLeft ? 'Show topics on top' : 'Show topics on left';
  }

  setMode(nextMode) {
    this.mode = nextMode === 'left' ? 'left' : 'top';
    saveTopicsBarMode(this.mode);
    this.applyModeClass();
  }

  setPeer(peerId, threadId) {
    this.peerId = peerId;
    this.threadId = threadId;
    const isSupportedType = this.chat.type === ChatType.Chat || this.chat.type === ChatType.Scheduled;
    const isForum = Boolean(peerId && !this.chat.isPreview && isSupportedType && backend.model.peer.isForum(backend.peers.peekPeer(peerId)));

    if(!isForum) {
      this.container.hidden = true;
      this.applyModeClass();
      this.renderMiddlewareHelper.clean();
      this.scroll.replaceChildren();
      return;
    }

    this.container.hidden = false;
    this.applyModeClass();
    this.scheduleRender();

    // Fetch topics lazily in background if not yet cached for this peer (never blocks chat open)
    const cached = getForumTopics(peerId);
    if(!cached.length || !this.fetchedPeers.has(peerId)) {
      this.fetchedPeers.add(peerId);
      void backend.dialogs.getDialogs({filterId: peerId, limit: 50}).then(() => {
        if(this.peerId === peerId) {
          this.scheduleRender();
        }
      }).catch(() => {});
    }
  }

  scheduleRender() {
    if(this.renderRaf) return;
    this.renderRaf = requestAnimationFrame(() => {
      this.renderRaf = 0;
      void this.render();
    });
  }

  async render() {
    const peerId = this.peerId;
    if(!peerId || this.container.hidden) return;
    const version = ++this.renderVersion;
    this.renderMiddlewareHelper.clean();
    const middleware = this.renderMiddlewareHelper.get();

    const topics = sortForumTopics(getForumTopics(peerId));
    const fragment = document.createDocumentFragment();

    // "All Messages" tab
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = styles.tab;
    allBtn.classList.toggle(styles.isActive, !this.threadId);
    allBtn.dataset.topicId = 'all';
    const allIcon = document.createElement('span');
    allIcon.className = styles.tabIcon;
    allIcon.append(Icon('comments'));
    const allLabel = document.createElement('span');
    allLabel.className = styles.tabLabel;
    allLabel.append(i18n('AllMessages'));
    allBtn.append(allIcon, allLabel);
    allBtn.addEventListener('click', () => {
      if(this.threadId) {
        void this.chat.appImManager.setInnerPeer({peerId, threadId: undefined});
      }
    });
    fragment.append(allBtn);

    const renderedTopics = await Promise.all(topics.map(async(topic) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = styles.tab;
      btn.classList.toggle(styles.isActive, Number(this.threadId) === Number(topic.id));
      btn.dataset.topicId = String(topic.id);
      btn.title = topic.title || '';

      const iconWrap = document.createElement('span');
      iconWrap.className = styles.tabIcon;
      try {
        const iconNode = await wrapTopicIcon({topic, middleware});
        if(iconNode) iconWrap.append(iconNode);
      } catch(_err) {
        iconWrap.append(Icon('topics'));
      }

      const label = document.createElement('span');
      label.className = styles.tabLabel;
      label.textContent = topic.title || '';

      btn.append(iconWrap, label);

      const unread = backend.model.dialog.unreadCount(topic) || 0;
      if(unread > 0) {
        const badge = document.createElement('span');
        badge.className = styles.badge;
        const muteUntil = backend.model.notification.mutedUntil(backend.model.dialog.notifySettings(topic));
        const isMuted = Boolean(muteUntil > Math.floor(Date.now() / 1000));
        if(isMuted) badge.classList.add(styles.isMuted);
        badge.textContent = unread > 999 ? '999+' : String(unread);
        btn.append(badge);
      }

      btn.addEventListener('click', () => {
        if(Number(this.threadId) !== Number(topic.id)) {
          void this.chat.appImManager.setInnerPeer({peerId, threadId: topic.id});
        }
      });
      return btn;
    }));

    if(version !== this.renderVersion || !middleware()) return;

    for(const btn of renderedTopics) {
      fragment.append(btn);
    }
    this.scroll.replaceChildren(fragment);

    const activeEl = this.scroll.querySelector(`.${styles.isActive}`);
    activeEl?.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
  }

  destroy() {
    if(this.renderRaf) {
      cancelAnimationFrame(this.renderRaf);
      this.renderRaf = 0;
    }
    this.listenerSetter.removeAll();
    this.renderMiddlewareHelper.destroy();
    this.chat.container?.classList.remove('has-topics-bar-top', 'has-topics-bar-left');
    this.container.remove();
  }
}

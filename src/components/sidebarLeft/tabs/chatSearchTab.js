import SliderSuperTab from '@components/sliderTab';
import InputSearch from '@components/inputSearch';
import ButtonIcon from '@components/buttonIcon';
import showDatePickerPopup from '@components/popups/datePicker';
import {avatarNew} from '@components/avatarNew';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import attachListNavigation from '@helpers/dom/attachListNavigation';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import cancelEvent from '@helpers/dom/cancelEvent';
import replaceContent from '@helpers/dom/replaceContent';
import {i18n} from '@lib/langPack';
import {createSearchController} from '@components/chat/topbarSearch';
import {isAppOffline, subscribeConnectivity} from '@/ugram/storage/localHistorySyncer';
import styles from './chatSearchTab.module.scss';

const SEARCH_TYPES = [
  {id: 'this', langKey: 'Search.Types.ThisChat'},
  {id: 'my', langKey: 'Search.Types.MyMessages'},
  {id: 'public', langKey: 'Search.Types.PublicPosts'}
];

export default class AppChatSearchTab extends SliderSuperTab {
  init(options) {
    this.options = options;
    this.container.classList.add(styles.tab, 'chat-search-sidebar-tab');
    this.header.classList.add(styles.header);
    this.title.remove();

    this.results = document.createElement('div');
    this.results.className = `chatlist ${styles.results}`;

    this.controller = createSearchController({
      ...options,
      keepFocusOnSelect: true,
      onStateChange: () => this.updateStatus(),
      onFilterPeerChange: () => {
        this.renderContextPeer();
        this.updateStatus();
      }
    }, null, this.results);

    this.inputSearch = new InputSearch({
      placeholder: 'Search',
      alwaysShowClear: true,
      onChange: (value) => this.controller.state.setQuery(value),
      onClear: (event, wasEmpty) => {
        if(this.controller.state.selectingSender || this.controller.state.filterPeerId) {
          event && cancelEvent(event);
          if(wasEmpty) {
            this.controller.state.setFilter(undefined);
            this.renderContextPeer();
          }
          return;
        }
        if(wasEmpty) {
          this.close();
        }
      },
      verifyDebounce: (value) => value === '#' || !!value.trim()
    });
    this.controller.inputSearch = this.inputSearch;
    this.inputSearch.container.classList.add(styles.searchInput);
    this.header.append(this.inputSearch.container);

    // Context bar (tdesktop-style "Search in [Chat]" + filter/date actions)
    this.contextBar = document.createElement('div');
    this.contextBar.className = styles.contextBar;
    this.contextPeer = document.createElement('div');
    this.contextPeer.className = styles.contextPeer;
    this.contextActions = document.createElement('div');
    this.contextActions.className = styles.contextActions;

    if(options.canFilterSender) {
      this.senderBtn = ButtonIcon('newprivate', {noRipple: true});
      this.senderBtn.classList.add(styles.actionBtn);
      this.senderBtn.title = i18n('Search').textContent;
      this.senderBtn.addEventListener('click', (event) => {
        cancelEvent(event);
        if(this.controller.state.selectingSender) {
          this.controller.state.selectingSender = false;
          this.controller.state.filteringSender = false;
          void this.controller.reset();
        } else {
          this.inputSearch.value = '';
          this.controller.state.query = '';
          this.controller.state.startSelectingSender();
          placeCaretAtEnd(this.inputSearch.input, true);
        }
        this.renderContextPeer();
        this.updateStatus();
      });
      this.contextActions.append(this.senderBtn);
    }

    if(options.onDatePick) {
      this.dateBtn = ButtonIcon('calendar', {noRipple: true});
      this.dateBtn.classList.add(styles.actionBtn);
      this.dateBtn.addEventListener('click', (event) => {
        cancelEvent(event);
        showDatePickerPopup({initDate: new Date(), onPick: options.onDatePick});
      });
      this.contextActions.append(this.dateBtn);
    }

    this.contextBar.append(this.contextPeer, this.contextActions);

    // Hashtag scope bar
    this.typeBar = document.createElement('div');
    this.typeBar.className = styles.typeBar;
    this.typeBar.hidden = true;
    this.typeButtons = new Map();
    for(const {id, langKey} of SEARCH_TYPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = styles.typeBtn;
      btn.textContent = i18n(langKey).textContent;
      btn.addEventListener('click', () => {
        const next = this.controller.state.searchType === id ? undefined : id;
        this.controller.state.setSearchType(next);
        this.updateTypeButtons();
      });
      this.typeButtons.set(id, btn);
      this.typeBar.append(btn);
    }

    // Offline indicator
    this.offlineBadge = document.createElement('div');
    this.offlineBadge.className = 'ugram-offline-search-badge';
    this.offlineBadge.hidden = true;
    this.offlineBadge.setAttribute('role', 'status');
    const offlineDot = document.createElement('span');
    offlineDot.className = 'ugram-offline-status-dot';
    offlineDot.setAttribute('aria-hidden', 'true');
    this.offlineBadge.append(offlineDot, i18n('Ugram.Offline.SearchingLocalHistory'));

    // Status + prev/next navigation bar
    this.statusBar = document.createElement('div');
    this.statusBar.className = styles.statusBar;
    this.statusBar.hidden = true;
    this.statusText = document.createElement('span');
    this.statusText.className = styles.statusText;
    this.navControls = document.createElement('div');
    this.navControls.className = styles.navControls;
    this.prevBtn = ButtonIcon('up', {noRipple: true});
    this.prevBtn.classList.add(styles.navBtn);
    this.nextBtn = ButtonIcon('down', {noRipple: true});
    this.nextBtn.classList.add(styles.navBtn);
    this.prevBtn.addEventListener('click', () => {
      const nextIdx = this.controller.state.selectedIndex < 0 ? 0 : this.controller.state.selectedIndex + 1;
      this.controller.selectByIndex(nextIdx);
    });
    this.nextBtn.addEventListener('click', () => {
      const prevIdx = this.controller.state.selectedIndex <= 0 ? 0 : this.controller.state.selectedIndex - 1;
      this.controller.selectByIndex(prevIdx);
    });
    this.navControls.append(this.prevBtn, this.nextBtn);
    this.statusBar.append(this.statusText, this.navControls);

    // Empty state
    this.emptyState = document.createElement('div');
    this.emptyState.className = styles.emptyState;
    this.emptyState.hidden = true;

    this.content.prepend(this.contextBar, this.typeBar, this.offlineBadge, this.statusBar);
    this.scrollable.append(this.results, this.emptyState);
    this.scrollable.onScrolledBottom = () => {
      void this.controller.loadMore();
    };

    this.detachNavigation = attachListNavigation({
      list: this.results,
      type: 'y',
      activeClassName: 'menu-open',
      cancelMouseDown: true,
      onSelect: (target) => target?.click()
    });

    this.onKeyDown = (event) => {
      if(event.key === 'Escape') {
        cancelEvent(event);
        this.close();
        return;
      }
      if(event.key === 'Enter' && this.controller.state.count > 0 && !this.controller.state.selectingSender) {
        if(!this.results.querySelector('.menu-open')) {
          cancelEvent(event);
          const cur = this.controller.state.selectedIndex;
          const nextIdx = event.shiftKey ? Math.max(0, cur - 1) : (cur < 0 ? 0 : cur + 1);
          this.controller.selectByIndex(nextIdx);
        }
      }
    };
    this.inputSearch.input.addEventListener('keydown', this.onKeyDown);

    this.unsubscribeConnectivity = subscribeConnectivity(({transitionedOnline}) => {
      this.updateStatus();
      if(transitionedOnline && this.controller.state.query.trim()) {
        void this.controller.reset();
      }
    });

    this.renderContextPeer();
    this.applyOptions(options);
  }

  applyOptions(options) {
    this.options = options;
    const query = options.query?.() || '';
    const filterPeerId = options.filterPeerId?.();
    const reaction = options.reaction?.();
    this.controller.state.filterPeerId = filterPeerId;
    this.controller.state.reaction = reaction;
    this.controller.state.selectingSender = false;
    this.controller.state.filteringSender = false;
    if(this.inputSearch.value !== query) {
      this.inputSearch.value = query;
    }
    this.controller.state.setQuery(query);
    this.renderContextPeer();
    this.updateStatus();
    queueMicrotask(() => {
      if(this.inputSearch?.input) {
        placeCaretAtEnd(this.inputSearch.input, true);
      }
    });
  }

  renderContextPeer() {
    this.contextPeer.replaceChildren();
    const middleware = this.middlewareHelper.get();
    const filterPeerId = this.controller.state.filterPeerId;

    this.senderBtn?.classList.toggle(styles.isActive, Boolean(this.controller.state.selectingSender || filterPeerId));

    if(filterPeerId) {
      const chip = document.createElement('div');
      chip.className = styles.senderChip;
      const avatar = avatarNew({peerId: filterPeerId, size: 20, middleware});
      const text = document.createElement('span');
      text.className = styles.senderChipText;
      const fromLabel = i18n('ReactionsNotifyFrom').textContent;
      text.textContent = `${fromLabel}: `;
      void wrapPeerTitle({peerId: filterPeerId, middleware}).then((titleNode) => {
        if(middleware()) {
          text.append(titleNode);
        }
      });
      const clearBtn = ButtonIcon('close', {noRipple: true});
      clearBtn.classList.add(styles.senderChipClear);
      clearBtn.addEventListener('click', (event) => {
        cancelEvent(event);
        this.controller.state.setFilter(undefined);
        this.renderContextPeer();
        this.updateStatus();
        placeCaretAtEnd(this.inputSearch.input, true);
      });
      chip.append(avatar.node, text, clearBtn);
      this.contextPeer.append(chip);
      return;
    }

    const avatar = avatarNew({peerId: this.options.peerId, size: 24, middleware});
    avatar.node.classList.add(styles.contextAvatar);
    const meta = document.createElement('div');
    meta.className = styles.contextMeta;
    const title = document.createElement('div');
    title.className = styles.contextTitle;
    void wrapPeerTitle({peerId: this.options.peerId, middleware}).then((titleNode) => {
      if(middleware()) {
        title.replaceChildren(titleNode);
      }
    });
    meta.append(title);
    this.contextPeer.append(avatar.node, meta);
  }

  updateTypeButtons() {
    const active = this.controller.state.searchType;
    for(const [id, btn] of this.typeButtons) {
      btn.classList.toggle(styles.isActive, active === id);
    }
  }

  updateStatus() {
    const st = this.controller.state;
    const query = st.query.trim();
    this.typeBar.hidden = !st.query.startsWith('#');
    this.updateTypeButtons();
    this.offlineBadge.hidden = !(isAppOffline() && Boolean(query));

    if(st.selectingSender) {
      this.statusBar.hidden = false;
      this.navControls.hidden = true;
      this.statusText.textContent = i18n('ReactionsNotifyFrom').textContent;
      this.emptyState.hidden = st.count !== 0;
      if(st.count === 0) {
        replaceContent(this.emptyState, i18n('NoResult'));
      }
      return;
    }

    if(st.count === undefined) {
      this.statusBar.hidden = true;
      this.emptyState.hidden = true;
      return;
    }

    if(st.count === 0) {
      this.statusBar.hidden = true;
      this.emptyState.hidden = false;
      replaceContent(this.emptyState, i18n('NoResult'));
      return;
    }

    this.emptyState.hidden = true;
    this.statusBar.hidden = false;
    this.navControls.hidden = false;
    const total = st.totalCount ?? st.count;
    if(st.selectedIndex >= 0) {
      replaceContent(this.statusText, i18n('Of', [st.selectedIndex + 1, total]));
    } else {
      replaceContent(this.statusText, i18n('messages', [total]));
    }
    this.prevBtn.disabled = st.selectedIndex >= st.count - 1;
    this.nextBtn.disabled = st.selectedIndex <= 0;
  }

  onOpenAfterTimeout() {
    if(this.inputSearch?.input) {
      placeCaretAtEnd(this.inputSearch.input, true);
    }
  }

  onCloseAfterTimeout() {
    this.inputSearch?.input?.removeEventListener('keydown', this.onKeyDown);
    this.unsubscribeConnectivity?.();
    this.detachNavigation?.detach?.();
    this.controller?.destroy();
    this.inputSearch?.remove();
    if(!this.closedProgrammatically) {
      this.options?.onClose?.();
    }
    super.onCloseAfterTimeout();
  }
}

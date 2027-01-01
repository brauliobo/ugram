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
import {
  SEARCH_MEDIA_FILTERS,
  createSearchFilterChip,
  createSearchFilterToggleButton,
  createSearchFiltersPanel,
  formatShortDate
} from '@components/search/searchFiltersPanel';
import styles from './chatSearchTab.module.scss';
import backend from '@backend';
import {SearchFilterKind} from '@backend/model';

const SEARCH_TYPES = [
  {id: 'this', langKey: 'Search.Types.ThisChat'},
  {id: 'my', langKey: 'Search.Types.MyMessages'},
  {id: 'public', langKey: 'Search.Types.PublicPosts'}
];

export default class AppChatSearchTab extends SliderSuperTab {
  init(options) {
    this.options = options;
    this.datePreset = 'any';
    this.customDateLabel = '';
    this.filtersOpen = false;
    this.container.classList.add(styles.tab, 'chat-search-sidebar-tab');
    this.header.classList.add(styles.header);
    this.content.classList.add(styles.content);
    this.title.remove();

    this.results = document.createElement('div');
    this.results.className = `chatlist ${styles.results}`;

    this.controller = createSearchController({
      ...options,
      keepFocusOnSelect: true,
      onStateChange: () => {
        this.renderTopLine();
        this.updateFilterUI();
        this.updateStatus();
      },
      onFilterPeerChange: () => {
        this.renderTopLine();
        this.updateFilterUI();
        this.updateStatus();
      }
    }, null, this.results);

    this.inputSearch = new InputSearch({
      placeholder: 'Search',
      alwaysShowClear: true,
      onChange: (value) => {
        // tdesktop-style `from:` prefix triggers sender picker in groups
        if(options.canFilterSender && !this.controller.state.selectingSender && /^from:\s*/i.test(value)) {
          const rest = value.replace(/^from:\s*/i, '');
          this.inputSearch.value = rest;
          this.controller.state.query = rest;
          this.controller.state.startSelectingSender();
          this.renderTopLine();
          this.updateStatus();
          return;
        }
        this.controller.state.setQuery(value);
      },
      onClear: (event, wasEmpty) => {
        if(this.controller.state.selectingSender || this.controller.state.filterPeerId) {
          event && cancelEvent(event);
          if(wasEmpty) {
            this.controller.state.setFilter(undefined);
            this.renderTopLine();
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

    // Unified right-input Filters button + collapsible panel
    this.filterToggle = createSearchFilterToggleButton({
      onToggle: () => {
        this.filtersOpen = !this.filtersOpen;
        this.filtersPanel.setOpen(this.filtersOpen);
        this.updateFilterUI();
      }
    });
    this.header.append(this.inputSearch.container, this.filterToggle.button);

    // Single-line top bar (tdesktop-style: chat/from/date chips + from: & calendar actions)
    this.topLine = document.createElement('div');
    this.topLine.className = styles.topLine;
    this.topLineMain = document.createElement('div');
    this.topLineMain.className = styles.topLineMain;
    this.topLineActions = document.createElement('div');
    this.topLineActions.className = styles.topLineActions;

    if(options.canFilterSender) {
      this.senderBtn = ButtonIcon('newprivate', {noRipple: true});
      this.senderBtn.classList.add(styles.actionBtn);
      this.senderBtn.title = 'Filter by member (from:)';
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
        this.renderTopLine();
        this.updateStatus();
      });
      this.topLineActions.append(this.senderBtn);
    }

    if(options.onDatePick) {
      this.dateBtn = ButtonIcon('calendar', {noRipple: true});
      this.dateBtn.classList.add(styles.actionBtn);
      this.dateBtn.title = 'Jump to date';
      this.dateBtn.addEventListener('click', (event) => {
        cancelEvent(event);
        showDatePickerPopup({initDate: new Date(), onPick: options.onDatePick});
      });
      this.topLineActions.append(this.dateBtn);
    }

    this.topLine.append(this.topLineMain, this.topLineActions);

    this.filtersPanel = createSearchFiltersPanel({
      showMediaFilters: true,
      showChatScope: false,
      showDateFilters: true,
      onMediaChange: (item) => this.controller.state.setInputFilter(item.id),
      onDateChange: ({preset, minDate, maxDate, customLabel}) => {
        this.datePreset = preset;
        this.customDateLabel = customLabel || '';
        this.controller.state.setDateRange(minDate, maxDate);
      },
      onReset: () => {
        this.datePreset = 'any';
        this.customDateLabel = '';
        this.controller.state.filterPeerId = undefined;
        this.controller.state.selectingSender = false;
        this.controller.state.filteringSender = false;
        this.controller.state.inputFilter = backend.model.input.searchFilter(SearchFilterKind.EMPTY);
        this.controller.state.minDate = undefined;
        this.controller.state.maxDate = undefined;
        this.renderTopLine();
        this.updateFilterUI();
        void this.controller.reset();
      }
    });

    // Hashtag scope bar
    this.typeBar = document.createElement('div');
    this.typeBar.className = styles.typeBar;
    this.typeBar.hidden = true;
    this.typeButtons = new Map();
    for(const {id, langKey} of SEARCH_TYPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-pill ds-pill--subtle ds-pill--sm';
      btn.textContent = i18n(langKey).textContent;
      btn.addEventListener('click', () => {
        const next = this.controller.state.searchType === id ? undefined : id;
        this.controller.state.setSearchType(next);
        this.updateTypeButtons();
      });
      this.typeButtons.set(id, btn);
      this.typeBar.append(btn);
    }

    if(backend.supports('stories')) {
      const stories = document.createElement('button');
      stories.type = 'button';
      stories.className = 'ds-pill ds-pill--subtle ds-pill--sm';
      stories.append(i18n('Stories'));
      stories.onclick = async() => {
        const {searchStories} = await import('@components/stories/search');
        searchStories({hashtag: this.controller.state.query.trim().slice(1)});
      };
      this.typeBar.append(stories);
      this.storySearch = stories;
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

    this.container.insertBefore(this.topLine, this.content);
    this.container.insertBefore(this.filtersPanel.element, this.content);
    this.container.insertBefore(this.typeBar, this.content);
    this.container.insertBefore(this.offlineBadge, this.content);
    this.container.insertBefore(this.statusBar, this.content);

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

    this.renderTopLine();
    this.updateFilterUI();
    this.applyOptions(options);
  }

  hasActiveFilters() {
    const st = this.controller.state;
    const hasMedia = Boolean(st.inputFilter && !backend.model.message.isEmptySearchFilter(st.inputFilter));
    return Boolean(st.filterPeerId || hasMedia || st.minDate || st.maxDate);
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
    this.renderTopLine();
    this.updateFilterUI();
    this.updateStatus();
    queueMicrotask(() => {
      if(this.inputSearch?.input) {
        placeCaretAtEnd(this.inputSearch.input, true);
      }
    });
  }

  renderTopLine() {
    this.topLineMain.replaceChildren();
    const middleware = this.middlewareHelper.get();
    const st = this.controller.state;
    const filterPeerId = st.filterPeerId;

    this.senderBtn?.classList.toggle(styles.isActive, Boolean(st.selectingSender || filterPeerId));

    let hasChips = false;
    if(filterPeerId) {
      hasChips = true;
      const avatar = avatarNew({peerId: filterPeerId, size: 18, middleware});
      const label = document.createElement('span');
      const fromLabel = i18n('ReactionsNotifyFrom').textContent;
      label.textContent = `${fromLabel}: `;
      void wrapPeerTitle({peerId: filterPeerId, middleware}).then((titleNode) => {
        if(middleware()) {
          label.append(titleNode);
        }
      });
      this.topLineMain.append(createSearchFilterChip({
        labelNode: label,
        leadingNode: avatar.node,
        onRemove: () => {
          this.controller.state.setFilter(undefined);
          this.renderTopLine();
          this.updateFilterUI();
          placeCaretAtEnd(this.inputSearch.input, true);
        }
      }));
    }

    if(st.minDate || st.maxDate) {
      hasChips = true;
      const dateText = this.customDateLabel ||
        (this.datePreset === 'today' ? 'Today' : this.datePreset === 'week' ? 'Last 7d' : this.datePreset === 'month' ? 'Last 30d' : formatShortDate(st.minDate || st.maxDate));
      this.topLineMain.append(createSearchFilterChip({
        labelNode: dateText,
        onRemove: () => {
          this.datePreset = 'any';
          this.customDateLabel = '';
          this.controller.state.setDateRange(undefined, undefined);
        }
      }));
    }

    if(st.inputFilter && !backend.model.message.isEmptySearchFilter(st.inputFilter)) {
      hasChips = true;
      const filterKind = backend.model.message.searchFilterKind(st.inputFilter);
      const media = SEARCH_MEDIA_FILTERS.find((m) => m.id === filterKind);
      if(media) {
        this.topLineMain.append(createSearchFilterChip({
          labelNode: media.label,
          onRemove: () => {
            this.controller.state.setInputFilter(SearchFilterKind.EMPTY);
          }
        }));
      }
    }

    if(!hasChips) {
      const avatar = avatarNew({peerId: this.options.peerId, size: 22, middleware});
      avatar.node.classList.add(styles.contextAvatar);
      const title = document.createElement('div');
      title.className = styles.contextTitle;
      void wrapPeerTitle({peerId: this.options.peerId, middleware}).then((titleNode) => {
        if(middleware()) {
          title.replaceChildren(titleNode);
        }
      });
      this.topLineMain.append(avatar.node, title);
    }
  }

  updateFilterUI() {
    const st = this.controller.state;
    const active = this.hasActiveFilters();
    const activeKind = backend.model.message.searchFilterKind(st.inputFilter);
    const activeMedia = SEARCH_MEDIA_FILTERS.some((m) => m.id === activeKind) ? activeKind : SearchFilterKind.EMPTY;
    this.filtersPanel.sync({
      activeMedia,
      datePreset: this.datePreset,
      customDateLabel: this.customDateLabel,
      hasActiveFilters: active
    });
    this.filterToggle.setState({open: this.filtersOpen, active});
  }

  updateTypeButtons() {
    const active = this.controller.state.searchType;
    for(const [id, btn] of this.typeButtons) {
      btn.classList.toggle('is-active', active === id);
    }
  }

  updateStatus() {
    const st = this.controller.state;
    const query = st.query.trim();
    this.typeBar.hidden = !st.query.startsWith('#');
    if(this.storySearch) this.storySearch.disabled = query.length < 2;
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

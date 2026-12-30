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

const MEDIA_FILTERS = [
  {id: 'inputMessagesFilterEmpty', label: 'All'},
  {id: 'inputMessagesFilterPhotos', label: 'Photos'},
  {id: 'inputMessagesFilterVideo', label: 'Videos'},
  {id: 'inputMessagesFilterDocument', label: 'Files'},
  {id: 'inputMessagesFilterUrl', label: 'Links'},
  {id: 'inputMessagesFilterMusic', label: 'Music'},
  {id: 'inputMessagesFilterRoundVoice', label: 'Voice'}
];

const DATE_PRESETS = [
  {id: 'any', label: 'Any time', days: 0},
  {id: 'today', label: 'Today', days: 1},
  {id: 'week', label: '7 days', days: 7},
  {id: 'month', label: '30 days', days: 30}
];

function formatShortDate(tsSeconds) {
  if(!tsSeconds) return '';
  return new Date(tsSeconds * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(tsSeconds * 1000).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  });
}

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

    // Right input button for filters panel
    this.filterToggleBtn = ButtonIcon('filter', {noRipple: true});
    this.filterToggleBtn.classList.add(styles.filterToggleBtn);
    this.filterToggleBtn.title = 'Search filters';
    this.filterDot = document.createElement('span');
    this.filterDot.className = styles.filterDot;
    this.filterDot.hidden = true;
    this.filterToggleBtn.append(this.filterDot);
    this.filterToggleBtn.addEventListener('click', (event) => {
      cancelEvent(event);
      this.filtersOpen = !this.filtersOpen;
      this.filterPanel.hidden = !this.filtersOpen;
      this.filterToggleBtn.classList.toggle(styles.isActive, this.filtersOpen || this.hasActiveFilters());
    });

    this.header.append(this.inputSearch.container, this.filterToggleBtn);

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

    // Collapsible filters panel (Media type + Date range + Local DB mode)
    this.filterPanel = document.createElement('div');
    this.filterPanel.className = styles.filterPanel;
    this.filterPanel.hidden = true;

    // Media filter pills
    const mediaGroup = document.createElement('div');
    mediaGroup.className = styles.filterGroup;
    const mediaLabel = document.createElement('div');
    mediaLabel.className = styles.filterGroupLabel;
    mediaLabel.textContent = 'Type';
    const mediaRow = document.createElement('div');
    mediaRow.className = styles.pillRow;
    this.mediaButtons = new Map();
    for(const item of MEDIA_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = styles.pillBtn;
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        this.controller.state.setInputFilter(item.id);
      });
      this.mediaButtons.set(item.id, btn);
      mediaRow.append(btn);
    }
    mediaGroup.append(mediaLabel, mediaRow);

    // Date filter pills
    const dateGroup = document.createElement('div');
    dateGroup.className = styles.filterGroup;
    const dateLabel = document.createElement('div');
    dateLabel.className = styles.filterGroupLabel;
    dateLabel.textContent = 'Date';
    const dateRow = document.createElement('div');
    dateRow.className = styles.pillRow;
    this.dateButtons = new Map();
    for(const preset of DATE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = styles.pillBtn;
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        this.datePreset = preset.id;
        this.customDateLabel = '';
        if(!preset.days) {
          this.controller.state.setDateRange(undefined, undefined);
        } else {
          const now = Math.floor(Date.now() / 1000);
          const minDate = preset.id === 'today' ?
            Math.floor(new Date().setHours(0, 0, 0, 0) / 1000) :
            now - preset.days * 86400;
          this.controller.state.setDateRange(minDate, undefined);
        }
      });
      this.dateButtons.set(preset.id, btn);
      dateRow.append(btn);
    }
    this.pickDateFilterBtn = document.createElement('button');
    this.pickDateFilterBtn.type = 'button';
    this.pickDateFilterBtn.className = styles.pillBtn;
    this.pickDateFilterBtn.textContent = 'Pick day…';
    this.pickDateFilterBtn.addEventListener('click', () => {
      showDatePickerPopup({
        initDate: new Date(),
        onPick: (timestamp) => {
          const d = new Date(timestamp * 1000);
          const startOfDay = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime() / 1000);
          const endOfDay = startOfDay + 86400 - 1;
          this.datePreset = 'custom';
          this.customDateLabel = formatShortDate(startOfDay);
          this.controller.state.setDateRange(startOfDay, endOfDay);
        }
      });
    });
    dateRow.append(this.pickDateFilterBtn);
    dateGroup.append(dateLabel, dateRow);

    // Source selector (Auto API+Local vs Local DB only) + Clear button
    const sourceGroup = document.createElement('div');
    sourceGroup.className = styles.filterGroup;
    const sourceLabel = document.createElement('div');
    sourceLabel.className = styles.filterGroupLabel;
    sourceLabel.textContent = 'Source';
    const footerRow = document.createElement('div');
    footerRow.className = styles.filterFooter;
    const sourcePills = document.createElement('div');
    sourcePills.className = styles.pillRow;
    this.sourceAutoBtn = document.createElement('button');
    this.sourceAutoBtn.type = 'button';
    this.sourceAutoBtn.className = styles.pillBtn;
    this.sourceAutoBtn.textContent = 'API + Local DB';
    this.sourceAutoBtn.addEventListener('click', () => this.controller.state.setLocalOnly(false));
    this.sourceLocalBtn = document.createElement('button');
    this.sourceLocalBtn.type = 'button';
    this.sourceLocalBtn.className = styles.pillBtn;
    this.sourceLocalBtn.textContent = 'Local DB only';
    this.sourceLocalBtn.addEventListener('click', () => this.controller.state.setLocalOnly(true));
    sourcePills.append(this.sourceAutoBtn, this.sourceLocalBtn);

    this.clearFiltersBtn = document.createElement('button');
    this.clearFiltersBtn.type = 'button';
    this.clearFiltersBtn.className = styles.clearFiltersBtn;
    this.clearFiltersBtn.textContent = 'Reset';
    this.clearFiltersBtn.hidden = true;
    this.clearFiltersBtn.addEventListener('click', () => {
      this.datePreset = 'any';
      this.customDateLabel = '';
      this.controller.state.filterPeerId = undefined;
      this.controller.state.selectingSender = false;
      this.controller.state.filteringSender = false;
      this.controller.state.inputFilter = {_: 'inputMessagesFilterEmpty'};
      this.controller.state.minDate = undefined;
      this.controller.state.maxDate = undefined;
      this.controller.state.localOnly = false;
      this.renderTopLine();
      this.updateFilterUI();
      void this.controller.reset();
    });
    footerRow.append(sourcePills, this.clearFiltersBtn);
    sourceGroup.append(sourceLabel, footerRow);

    this.filterPanel.append(mediaGroup, dateGroup, sourceGroup);

    // Hashtag scope bar
    this.typeBar = document.createElement('div');
    this.typeBar.className = styles.typeBar;
    this.typeBar.hidden = true;
    this.typeButtons = new Map();
    for(const {id, langKey} of SEARCH_TYPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = styles.pillBtn;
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

    // Insert stacked top bars directly inside container before .sidebar-content
    this.container.insertBefore(this.topLine, this.content);
    this.container.insertBefore(this.filterPanel, this.content);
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
    const hasMedia = Boolean(st.inputFilter && st.inputFilter._ !== 'inputMessagesFilterEmpty');
    return Boolean(st.filterPeerId || hasMedia || st.minDate || st.maxDate || st.localOnly);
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

  createChip(labelNode, onRemove, leadingNode) {
    const chip = document.createElement('div');
    chip.className = styles.chip;
    if(leadingNode) chip.append(leadingNode);
    const text = document.createElement('span');
    text.className = styles.chipText;
    if(typeof labelNode === 'string') {
      text.textContent = labelNode;
    } else {
      text.append(labelNode);
    }
    const clearBtn = ButtonIcon('close', {noRipple: true});
    clearBtn.classList.add(styles.chipClear);
    clearBtn.addEventListener('click', (event) => {
      cancelEvent(event);
      onRemove();
    });
    chip.append(text, clearBtn);
    return chip;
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
      this.topLineMain.append(this.createChip(label, () => {
        this.controller.state.setFilter(undefined);
        this.renderTopLine();
        this.updateFilterUI();
        placeCaretAtEnd(this.inputSearch.input, true);
      }, avatar.node));
    }

    if(st.minDate || st.maxDate) {
      hasChips = true;
      const dateText = this.customDateLabel ||
        (this.datePreset === 'today' ? 'Today' : this.datePreset === 'week' ? 'Last 7d' : this.datePreset === 'month' ? 'Last 30d' : formatShortDate(st.minDate || st.maxDate));
      this.topLineMain.append(this.createChip(dateText, () => {
        this.datePreset = 'any';
        this.customDateLabel = '';
        this.controller.state.setDateRange(undefined, undefined);
      }));
    }

    if(st.inputFilter && st.inputFilter._ !== 'inputMessagesFilterEmpty') {
      hasChips = true;
      const media = MEDIA_FILTERS.find((m) => m.id === st.inputFilter._);
      if(media) {
        this.topLineMain.append(this.createChip(media.label, () => {
          this.controller.state.setInputFilter('inputMessagesFilterEmpty');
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
    const activeMedia = st.inputFilter?._ || 'inputMessagesFilterEmpty';
    for(const [id, btn] of this.mediaButtons) {
      btn.classList.toggle(styles.isActive, activeMedia === id);
    }
    for(const [id, btn] of this.dateButtons) {
      btn.classList.toggle(styles.isActive, this.datePreset === id);
    }
    this.pickDateFilterBtn.classList.toggle(styles.isActive, this.datePreset === 'custom');
    this.pickDateFilterBtn.textContent = this.customDateLabel || 'Pick day…';
    this.sourceAutoBtn.classList.toggle(styles.isActive, !st.localOnly);
    this.sourceLocalBtn.classList.toggle(styles.isActive, !!st.localOnly);

    const active = this.hasActiveFilters();
    this.filterDot.hidden = !active;
    this.clearFiltersBtn.hidden = !active;
    this.filterToggleBtn.classList.toggle(styles.isActive, this.filtersOpen || active);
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
    const localSuffix = st.localOnly ? ' · Local DB' : (st.localHitCount > 0 ? ` (+${st.localHitCount} local)` : '');
    if(st.selectedIndex >= 0) {
      this.statusText.textContent = `${i18n('Of', [st.selectedIndex + 1, total]).textContent}${localSuffix}`;
    } else {
      this.statusText.textContent = `${i18n('messages', [total]).textContent}${localSuffix}`;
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

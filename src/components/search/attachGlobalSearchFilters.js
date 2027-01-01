import {
  SEARCH_CHAT_SCOPES,
  SEARCH_MEDIA_FILTERS,
  createSearchChipsStrip,
  createSearchFilterChip,
  createSearchFilterToggleButton,
  createSearchFiltersPanel,
  formatShortDate
} from '@components/search/searchFiltersPanel';
import {SearchFilterKind} from '@backend/model';

const TAB_TO_MEDIA_FILTER = {
  chats: SearchFilterKind.EMPTY,
  media: SearchFilterKind.PHOTOS,
  files: SearchFilterKind.DOCUMENT,
  links: SearchFilterKind.URL,
  music: SearchFilterKind.MUSIC,
  voice: SearchFilterKind.ROUND_VOICE
};

export function attachGlobalSearchFilters({
  sidebar,
  searchSuper,
  searchContainer,
  getState,
  onSelectMediaTab,
  onSelectScope,
  onSelectDate,
  onReset,
  onClose
}) {
  let filtersOpen = false;
  let datePreset = 'any';
  let customDateLabel = '';

  const chipsStrip = createSearchChipsStrip();

  const sync = () => {
    const st = getState();
    const activeMedia = TAB_TO_MEDIA_FILTER[st.mediaTabType] || SearchFilterKind.EMPTY;
    const activeScope = st.selectedArchive ? 'archive' : (st.chatType || 'all');
    const hasDate = Boolean(st.minDate || st.maxDate);
    const hasActiveFilters = Boolean(
      activeMedia !== SearchFilterKind.EMPTY ||
      activeScope !== 'all' ||
      hasDate
    );

    filtersPanel.sync({
      activeMedia,
      activeScope,
      datePreset: hasDate ? datePreset : 'any',
      customDateLabel: hasDate ? customDateLabel : '',
      hasActiveFilters
    });
    filterToggle.setState({open: filtersOpen, active: hasActiveFilters});

    const chips = [];
    if(activeMedia !== SearchFilterKind.EMPTY) {
      const media = SEARCH_MEDIA_FILTERS.find((m) => m.id === activeMedia);
      if(media) {
        chips.push(createSearchFilterChip({
          labelNode: media.label,
          onRemove: () => onSelectMediaTab('chats')
        }));
      }
    }
    if(activeScope !== 'all') {
      const scope = SEARCH_CHAT_SCOPES.find((s) => s.id === activeScope);
      if(scope) {
        chips.push(createSearchFilterChip({
          labelNode: scope.label,
          onRemove: () => onSelectScope('all')
        }));
      }
    }
    if(hasDate) {
      const dateText = customDateLabel ||
        (datePreset === 'today' ? 'Today' : datePreset === 'week' ? 'Last 7d' : datePreset === 'month' ? 'Last 30d' : formatShortDate(st.minDate || st.maxDate));
      chips.push(createSearchFilterChip({
        labelNode: dateText,
        onRemove: () => {
          datePreset = 'any';
          customDateLabel = '';
          onSelectDate(0, 0);
        }
      }));
    }
    chipsStrip.setChips(chips);
  };

  const filterToggle = createSearchFilterToggleButton({
    onToggle: () => {
      filtersOpen = !filtersOpen;
      filtersPanel.setOpen(filtersOpen);
      sync();
    }
  });

  const filtersPanel = createSearchFiltersPanel({
    showMediaFilters: true,
    showChatScope: true,
    showDateFilters: true,
    onMediaChange: (item) => {
      onSelectMediaTab(item.tabType || 'chats');
      sync();
    },
    onChatScopeChange: (scopeId) => {
      onSelectScope(scopeId);
      sync();
    },
    onDateChange: ({preset, minDate, maxDate, customLabel}) => {
      datePreset = preset;
      customDateLabel = customLabel || '';
      onSelectDate(minDate || 0, maxDate || 0);
      sync();
    },
    onReset: () => {
      datePreset = 'any';
      customDateLabel = '';
      onReset();
      sync();
    }
  });

  // Mount filter toggle button right next to the general search input in the sidebar header
  const header = sidebar.inputSearch.container.parentElement;
  if(header) {
    sidebar.inputSearch.container.after(filterToggle.button);
  }

  // Mount collapsible filters panel + active chips strip at top of #search-container
  const firstChild = searchContainer.firstElementChild;
  if(firstChild) {
    searchContainer.insertBefore(filtersPanel.element, firstChild);
    searchContainer.insertBefore(chipsStrip.element, firstChild);
  } else {
    searchContainer.append(filtersPanel.element, chipsStrip.element);
  }

  const onKeyDown = (event) => {
    if(event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };
  sidebar.inputSearch.input.addEventListener('keydown', onKeyDown);

  const origOnChangeTab = searchSuper.onChangeTab;
  searchSuper.onChangeTab = (tab) => {
    origOnChangeTab?.(tab);
    sync();
  };

  sync();

  return {
    sync,
    destroy() {
      sidebar.inputSearch.input.removeEventListener('keydown', onKeyDown);
      filterToggle.button.remove();
      filtersPanel.element.remove();
      chipsStrip.element.remove();
    }
  };
}

import ButtonIcon from '@components/buttonIcon';
import cancelEvent from '@helpers/dom/cancelEvent';
import {SearchFilterKind} from '@backend/model';
import styles from './searchFiltersPanel.module.scss';

export const SEARCH_MEDIA_FILTERS = [
  {id: SearchFilterKind.EMPTY, tabType: 'chats', label: 'All'},
  {id: SearchFilterKind.PHOTOS, tabType: 'media', label: 'Photos'},
  {id: SearchFilterKind.VIDEO, tabType: 'media', label: 'Videos'},
  {id: SearchFilterKind.DOCUMENT, tabType: 'files', label: 'Files'},
  {id: SearchFilterKind.URL, tabType: 'links', label: 'Links'},
  {id: SearchFilterKind.MUSIC, tabType: 'music', label: 'Music'},
  {id: SearchFilterKind.ROUND_VOICE, tabType: 'voice', label: 'Voice'}
];

export const SEARCH_CHAT_SCOPES = [
  {id: 'all', label: 'All'},
  {id: 'users', label: 'Users'},
  {id: 'groups', label: 'Groups'},
  {id: 'channels', label: 'Channels'},
  {id: 'archive', label: 'Archived'}
];

export const SEARCH_DATE_PRESETS = [
  {id: 'any', label: 'Any time', days: 0},
  {id: 'today', label: 'Today', days: 1},
  {id: 'week', label: '7 days', days: 7},
  {id: 'month', label: '30 days', days: 30}
];

export function formatShortDate(tsSeconds) {
  if(!tsSeconds) return '';
  const date = new Date(tsSeconds * 1000);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  });
}

export function createSearchFilterChip({labelNode, onRemove, leadingNode}) {
  const chip = document.createElement('div');
  chip.className = 'ds-pill ds-pill--subtle ds-pill--sm ds-pill--removable';
  if(leadingNode) chip.append(leadingNode);
  const text = document.createElement('span');
  text.className = 'ds-pill__label';
  if(typeof labelNode === 'string') {
    text.textContent = labelNode;
  } else {
    text.append(labelNode);
  }
  const clearBtn = ButtonIcon('close', {noRipple: true});
  clearBtn.classList.add('ds-pill__remove');
  clearBtn.addEventListener('click', (event) => {
    cancelEvent(event);
    onRemove();
  });
  chip.append(text, clearBtn);
  return chip;
}

export function createSearchFilterToggleButton({onToggle, title = 'Search filters'}) {
  const button = ButtonIcon('filter', {noRipple: true});
  button.classList.add(styles.filterToggleBtn);
  button.title = title;
  button.setAttribute('aria-label', title);
  const dot = document.createElement('span');
  dot.className = styles.filterDot;
  dot.hidden = true;
  button.append(dot);
  button.addEventListener('click', (event) => {
    cancelEvent(event);
    onToggle();
  });
  return {
    button,
    setState({open, active}) {
      dot.hidden = !active;
      button.classList.toggle(styles.isActive, Boolean(open || active));
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  };
}

export function createSearchFiltersPanel({
  showMediaFilters = true,
  showChatScope = false,
  showDateFilters = true,
  onMediaChange,
  onChatScopeChange,
  onDateChange,
  onReset
} = {}) {
  const panel = document.createElement('div');
  panel.className = styles.filterPanel;
  panel.hidden = true;

  const mediaButtons = new Map();
  const scopeButtons = new Map();
  const dateButtons = new Map();
  let pickDateBtn;

  if(showMediaFilters) {
    const mediaGroup = document.createElement('div');
    mediaGroup.className = styles.filterGroup;
    const mediaLabel = document.createElement('div');
    mediaLabel.className = styles.filterGroupLabel;
    mediaLabel.textContent = 'Type';
    const mediaRow = document.createElement('div');
    mediaRow.className = styles.pillRow;
    for(const item of SEARCH_MEDIA_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-pill ds-pill--subtle ds-pill--sm';
      btn.textContent = item.label;
      btn.addEventListener('click', () => onMediaChange?.(item));
      mediaButtons.set(item.id, btn);
      mediaRow.append(btn);
    }
    mediaGroup.append(mediaLabel, mediaRow);
    panel.append(mediaGroup);
  }

  if(showChatScope) {
    const scopeGroup = document.createElement('div');
    scopeGroup.className = styles.filterGroup;
    const scopeLabel = document.createElement('div');
    scopeLabel.className = styles.filterGroupLabel;
    scopeLabel.textContent = 'Scope';
    const scopeRow = document.createElement('div');
    scopeRow.className = styles.pillRow;
    for(const scope of SEARCH_CHAT_SCOPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-pill ds-pill--subtle ds-pill--sm';
      btn.textContent = scope.label;
      btn.addEventListener('click', () => onChatScopeChange?.(scope.id));
      scopeButtons.set(scope.id, btn);
      scopeRow.append(btn);
    }
    scopeGroup.append(scopeLabel, scopeRow);
    panel.append(scopeGroup);
  }

  if(showDateFilters) {
    const dateGroup = document.createElement('div');
    dateGroup.className = styles.filterGroup;
    const dateLabel = document.createElement('div');
    dateLabel.className = styles.filterGroupLabel;
    dateLabel.textContent = 'Date';
    const dateRow = document.createElement('div');
    dateRow.className = styles.pillRow;
    for(const preset of SEARCH_DATE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-pill ds-pill--subtle ds-pill--sm';
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        if(!preset.days) {
          onDateChange?.({preset: 'any', minDate: undefined, maxDate: undefined, customLabel: ''});
        } else {
          const now = Math.floor(Date.now() / 1000);
          const minDate = preset.id === 'today' ?
            Math.floor(new Date().setHours(0, 0, 0, 0) / 1000) :
            now - preset.days * 86400;
          onDateChange?.({preset: preset.id, minDate, maxDate: undefined, customLabel: ''});
        }
      });
      dateButtons.set(preset.id, btn);
      dateRow.append(btn);
    }
    pickDateBtn = document.createElement('button');
    pickDateBtn.type = 'button';
    pickDateBtn.className = 'ds-pill ds-pill--subtle ds-pill--sm';
    pickDateBtn.textContent = 'Pick day…';
    pickDateBtn.addEventListener('click', async() => {
      const {default: showDatePickerPopup} = await import('@components/popups/datePicker');
      showDatePickerPopup({
        initDate: new Date(),
        onPick: (timestamp) => {
          const d = new Date(timestamp * 1000);
          const startOfDay = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime() / 1000);
          const endOfDay = startOfDay + 86400 - 1;
          onDateChange?.({
            preset: 'custom',
            minDate: startOfDay,
            maxDate: endOfDay,
            customLabel: formatShortDate(startOfDay)
          });
        }
      });
    });
    dateRow.append(pickDateBtn);
    dateGroup.append(dateLabel, dateRow);
    panel.append(dateGroup);
  }

  const footerRow = document.createElement('div');
  footerRow.className = styles.filterFooter;
  footerRow.hidden = true;
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = styles.clearFiltersBtn;
  resetBtn.textContent = 'Reset filters';
  resetBtn.addEventListener('click', () => onReset?.());
  footerRow.append(resetBtn);
  panel.append(footerRow);

  return {
    element: panel,
    setOpen(open) {
      panel.hidden = !open;
    },
    sync({activeMedia = SearchFilterKind.EMPTY, activeScope = 'all', datePreset = 'any', customDateLabel = '', hasActiveFilters = false} = {}) {
      for(const [id, btn] of mediaButtons) {
        btn.classList.toggle('is-active', activeMedia === id);
      }
      for(const [id, btn] of scopeButtons) {
        btn.classList.toggle('is-active', activeScope === id);
      }
      for(const [id, btn] of dateButtons) {
        btn.classList.toggle('is-active', datePreset === id);
      }
      if(pickDateBtn) {
        pickDateBtn.classList.toggle('is-active', datePreset === 'custom');
        pickDateBtn.textContent = customDateLabel || 'Pick day…';
      }
      footerRow.hidden = !hasActiveFilters;
    }
  };
}

export function createSearchChipsStrip() {
  const strip = document.createElement('div');
  strip.className = styles.chipsStrip;
  strip.hidden = true;
  return {
    element: strip,
    setChips(chips) {
      strip.replaceChildren(...chips);
      strip.hidden = !chips.length;
    }
  };
}

import contextMenuController from '@helpers/contextMenuController';
import noop from '@helpers/noop';
import {isDialog} from '@appManagers/utils/dialogs/isDialog';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import showTooltip from '@components/tooltip';
import styles from '@components/addToFolderDropdownMenu/styles.module.scss';
import {addToFilter, removeFromFilter} from '@components/addToFolderDropdownMenu/utils';
import backend from '@backend';

export const MIN_FUZZY_SCORE = 0.25;

export function applyHighlightTextNodes(nodeGroups, indices) {
  let acc = 0;
  const toCleanup = [];
  for(const nodeGroup of nodeGroups) {
    const n = nodeGroup.length;
    const localIndices = indices.filter((i) => i >= acc && i < acc + n).map((i) => i - acc);
    const m = localIndices.length;
    acc += n;
    for(let i = 0; i < m; i++) {
      let j = i;
      while(j < m - 1 && localIndices[j + 1] - 1 === localIndices[j]) {
        j++;
      }
      if(j === i) {
        const li = localIndices[i];
        const nodeSingle = nodeGroup[li];
        nodeSingle.classList.add(styles.Char, styles.single);
        toCleanup.push(nodeSingle);
        continue;
      }
      const nodeStart = nodeGroup[localIndices[i]];
      const nodeEnd = nodeGroup[localIndices[j]];
      nodeStart.classList.add(styles.Char, styles.start);
      nodeEnd.classList.add(styles.Char, styles.end);
      toCleanup.push(nodeStart, nodeEnd);
      for(let k = i + 1; k < j; k++) {
        const nodeMiddle = nodeGroup[localIndices[k]];
        nodeMiddle.classList.add(styles.Char, styles.middle);
        toCleanup.push(nodeMiddle);
      }
      i = j;
    }
  }
  return () => {
    toCleanup.forEach((el) => {
      el.className = '';
    });
  };
}

export function useToggleDialogInFilter({dialog, onNewDialog, isInFilter}) {
  let hasRequestInProgress = false;
  return async(filter) => {
    if(hasRequestInProgress || !filter) {
      return;
    }
    hasRequestInProgress = true;
    try {
      const currentDialog = dialog();
      await (isInFilter(filter) ?
        removeFromFilter(filter, currentDialog.peerId) :
        addToFilter(filter, currentDialog.peerId));
      const newDialog = await backend.dialogs.getAnyDialog(currentDialog.peerId);
      if(!isDialog(newDialog)) {
        return;
      }
      onNewDialog(newDialog);
    } catch{
      // ignore failed toggle
    } finally {
      hasRequestInProgress = false;
    }
  };
}

export function useTooltipHint({pivot}) {
  let closeTooltip = noop;
  const openTimer = setTimeout(() => {
    closeTooltip = undefined;
  }, 200);

  const showHint = () => {
    if(closeTooltip || !pivot()) {
      return;
    }
    closeTooltip = showTooltip({
      element: pivot(),
      vertical: 'top',
      textElement: i18n('AddToFolderTip'),
      lighter: true,
      auto: true,
      useOverlay: false,
      onClose: () => {
        closeTooltip = undefined;
      }
    }).close;
  };

  const closeAndDisableTooltip = () => {
    clearTimeout(openTimer);
    closeTooltip?.();
    closeTooltip = noop;
  };

  const cleanup = () => {
    clearTimeout(openTimer);
    closeTooltip?.();
  };

  return {
    showHint,
    closeAndDisableTooltip,
    cleanup
  };
}

export function useInputKeydown({
  search,
  setSearch,
  selected,
  setSelected,
  selectedFilter,
  currentFilter,
  onToggle,
  visibleFoldersCount
}) {
  return (e) => {
    if(['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Enter'].includes(e.code)) {
      e.preventDefault();
    }
    if(e.code === 'Escape') {
      if(search()) {
        setSearch('');
      } else {
        contextMenuController.close();
      }
    }
    if(e.code === 'Enter' && selectedFilter()) {
      onToggle(selectedFilter());
      if(!e.shiftKey || currentFilter?.() === selectedFilter().id) {
        contextMenuController.close();
      }
      return;
    }
    if(typeof selected() !== 'number') {
      return;
    }
    const count = visibleFoldersCount();
    if(!count) {
      return;
    }
    const increment = ['ArrowUp', 'ArrowLeft'].includes(e.code) ?
      -1 :
      ['ArrowDown', 'ArrowRight'].includes(e.code) ? 1 : 0;
    setSelected((prev) => (prev + increment + count) % count);
  };
}

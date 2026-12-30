import Icon from '@components/icon';
import {formatSystemDateTime} from '@helpers/date/systemDateTime';
import {getMediaPreviewLabel, truncatePreviewText} from '@helpers/mediaPreviewLabel';
import rootScope from '@lib/rootScope';

const COLLAPSED_BAR_META = {
  error: {icon: 'sendingerror', label: 'Failed to send'},
  deleted: {icon: 'delete', label: 'Deleted message'},
  scheduled: {icon: 'schedule', label: 'Scheduled'}
};

const deletedRunByLeader = new WeakMap();
const deletedLeaderByBubble = new WeakMap();

let invalidateSummaryCacheCallback = null;

export function setInvalidateSummaryCacheCallback(callback) {
  invalidateSummaryCacheCallback = callback;
}

function parseNumericId(value) {
  if(value === undefined || value === null || value === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : value;
}

function formatScheduledDateLabel(dateValue) {
  const num = Number(dateValue);
  if(!Number.isFinite(num) || num <= 0) {
    return '';
  }
  const ms = num > 1e12 ? num : num * 1000;
  return formatSystemDateTime(ms, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function extractMessagePreviewText(input) {
  if(typeof input === 'string') {
    return truncatePreviewText(input);
  }
  if(!input || typeof input !== 'object') {
    return '';
  }
  if(typeof input.previewText === 'string') {
    const direct = truncatePreviewText(input.previewText);
    if(direct) {
      return direct;
    }
  }
  if(typeof input.message === 'string') {
    const text = truncatePreviewText(input.message);
    if(text) {
      return text;
    }
  }
  if(input.media) {
    return getMediaPreviewLabel(input.media);
  }
  return '';
}

function extractBubbleDomPreviewText(bubble) {
  if(!bubble) {
    return '';
  }
  const messageEl = bubble.querySelector?.('.message');
  if(messageEl) {
    let text = '';
    for(const node of messageEl.childNodes) {
      if(node.nodeType === 3) {
        text += node.textContent || '';
      } else if(node.nodeType === 1) {
        const cls = node.classList;
        if(
          cls?.contains('time') ||
          cls?.contains('time-inner') ||
          cls?.contains('clearfix') ||
          cls?.contains('reactions-block') ||
          cls?.contains('ugram-collapsed-bar')
        ) {
          continue;
        }
        text += node.textContent || '';
      }
    }
    const truncated = truncatePreviewText(text);
    if(truncated) {
      return truncated;
    }
  }
  if(bubble.classList?.contains('is-round')) return 'Video message';
  if(bubble.classList?.contains('video')) return 'Video';
  if(bubble.classList?.contains('photo')) return 'Photo';
  if(bubble.classList?.contains('voice-message')) return 'Voice message';
  if(bubble.classList?.contains('audio-message')) return 'Audio';
  if(bubble.classList?.contains('document-message')) return 'File';
  if(bubble.classList?.contains('sticker')) return 'Sticker';
  if(bubble.classList?.contains('poll')) return 'Poll';
  return '';
}

function updateCollapsedBarToggleState(bar, isExpanded) {
  if(!bar) {
    return;
  }
  const expandedAttr = isExpanded ? 'true' : 'false';
  const titleText = isExpanded ? 'Hide message' : 'Show message';
  bar.setAttribute('aria-expanded', expandedAttr);
  bar.title = titleText;
  const mainBtn = bar.querySelector?.('.ugram-collapsed-bar__main');
  if(mainBtn) {
    mainBtn.setAttribute('aria-expanded', expandedAttr);
    mainBtn.title = titleText;
  }
  const toggleText = bar.querySelector?.('.ugram-collapsed-bar__toggle-text');
  if(toggleText) {
    toggleText.textContent = isExpanded ? 'Hide' : 'Show';
  }
}

function collectOrderedBubbles(dateGroup) {
  const ordered = [];
  const children = Array.from(dateGroup.children || []);
  for(const child of children) {
    if(child.classList?.contains('bubbles-group')) {
      for(const sub of Array.from(child.children || [])) {
        if(sub.classList?.contains('bubble') && !sub.classList.contains('is-date')) {
          ordered.push(sub);
        }
      }
    } else if(child.classList?.contains('bubble') && !child.classList.contains('is-date')) {
      ordered.push(child);
    }
  }
  if(!ordered.length && dateGroup.querySelectorAll) {
    return Array.from(dateGroup.querySelectorAll('.bubble:not(.is-date)'));
  }
  return ordered;
}

function syncGroupHiddenClasses(dateGroup) {
  if(!dateGroup?.querySelectorAll) {
    return;
  }
  const groups = Array.from(dateGroup.querySelectorAll('.bubbles-group'));
  if(dateGroup.classList?.contains('bubbles-group')) {
    groups.unshift(dateGroup);
  }
  for(const group of groups) {
    const bubbles = Array.from(group.children || []).filter(
      (el) => el.classList?.contains('bubble') && !el.classList.contains('is-date')
    );
    const allHidden = bubbles.length > 0 && bubbles.every(
      (b) => b.classList.contains('is-ugram-deleted-grouped-hidden')
    );
    group.classList.toggle('is-ugram-deleted-group-hidden', allHidden);
  }
}

function toggleCollapsedBubble(bubble, bar) {
  const expanded = bubble.classList.toggle('is-ugram-collapsed-expanded');
  updateCollapsedBarToggleState(bar, expanded);

  const run = deletedRunByLeader.get(bubble);
  if(run && run.length > 1) {
    for(let i = 1; i < run.length; ++i) {
      const follower = run[i];
      follower.classList.toggle('is-ugram-collapsed-expanded', expanded);
      follower.classList.toggle('is-ugram-deleted-grouped-hidden', !expanded);
      updateCollapsedBarToggleState(follower.querySelector?.('.ugram-collapsed-bar'), expanded);
    }
    const dateGroup = bubble.closest?.('.bubbles-date-group') || bubble.parentElement;
    if(dateGroup) {
      syncGroupHiddenClasses(dateGroup);
    }
  }
}

function resolveClearTargetMetadata(bubble, targetBubbles) {
  let peerId = parseNumericId(bubble.dataset?.peerId ?? bubble._ugramContext?.message?.peerId);
  const mids = [];
  for(const item of targetBubbles) {
    if(peerId === undefined) {
      peerId = parseNumericId(item.dataset?.peerId ?? item._ugramContext?.message?.peerId);
    }
    const mid = parseNumericId(item.dataset?.mid ?? item._ugramContext?.message?.mid);
    if(mid !== undefined) {
      mids.push(mid);
    }
  }
  const managers = bubble._ugramContext?.managers || rootScope.managers;
  return {peerId, mids, managers};
}

function removeCollapsedBubblesFromDom(targetBubbles, affectedGroups, dateGroup) {
  for(const item of targetBubbles) {
    deletedRunByLeader.delete(item);
    deletedLeaderByBubble.delete(item);
    item.remove();
  }

  for(const group of affectedGroups) {
    if(group.isConnected && !group.querySelector('.bubble:not(.is-date)')) {
      group.remove();
    }
  }

  if(dateGroup) {
    if(dateGroup.classList?.contains('bubbles-date-group') && !dateGroup.querySelector('.bubble:not(.is-date)')) {
      dateGroup.remove();
    } else {
      syncGroupedDeletedBubbles(dateGroup);
    }
  }
}

async function handleClearDeletedBubble(bubble, clearBtn) {
  if(!bubble || clearBtn?.disabled) {
    return;
  }
  const run = deletedRunByLeader.get(bubble);
  const targetBubbles = run && run.length > 1 ? [...run] : [bubble];
  const {peerId, mids, managers} = resolveClearTargetMetadata(bubble, targetBubbles);

  const dateGroup = bubble.closest?.('.bubbles-date-group') || bubble.parentElement;
  const affectedGroups = new Set();
  for(const item of targetBubbles) {
    const group = item.closest?.('.bubbles-group');
    if(group) {
      affectedGroups.add(group);
    }
  }

  if(clearBtn) {
    clearBtn.disabled = true;
  }

  try {
    const appUgramManager = managers?.appUgramManager;
    if(appUgramManager?.clearMessageDeletions && peerId !== undefined && mids.length) {
      await appUgramManager.clearMessageDeletions(peerId, mids);
    }
  } catch(_err) {
    if(clearBtn) {
      clearBtn.disabled = false;
    }
    return;
  }

  if(invalidateSummaryCacheCallback && peerId !== undefined) {
    invalidateSummaryCacheCallback(peerId);
  }

  removeCollapsedBubblesFromDom(targetBubbles, affectedGroups, dateGroup);

  if(peerId !== undefined && mids.length) {
    rootScope.dispatchEventSingle?.('ugram_deletions_cleared', {peerId, mids});
  }
}

async function handleClearErrorBubble(bubble, clearBtn) {
  if(!bubble || clearBtn?.disabled) {
    return;
  }
  const targetBubbles = [bubble];
  const {peerId, mids, managers} = resolveClearTargetMetadata(bubble, targetBubbles);
  const dateGroup = bubble.closest?.('.bubbles-date-group') || bubble.parentElement;
  const affectedGroups = new Set();
  const group = bubble.closest?.('.bubbles-group');
  if(group) {
    affectedGroups.add(group);
  }

  if(clearBtn) {
    clearBtn.disabled = true;
  }

  try {
    const appMessagesManager = managers?.appMessagesManager;
    if(appMessagesManager?.deleteMessages && peerId !== undefined && mids.length) {
      await appMessagesManager.deleteMessages(peerId, mids, false);
    }
  } catch(_err) {
    // Still dismiss local error bubble from the UI even if server/manager rejects.
  }

  removeCollapsedBubblesFromDom(targetBubbles, affectedGroups, dateGroup);

  if(peerId !== undefined && mids.length) {
    rootScope.dispatchEventSingle?.('ugram_deletions_cleared', {peerId, mids});
  }
}

export function setBubbleUgramSenderId(bubble, message) {
  if(!bubble || !message || typeof message !== 'object') {
    return;
  }
  const senderId = message.fromId ?? message.peerId;
  if(senderId !== undefined && senderId !== null && senderId !== '') {
    bubble.dataset.ugramSenderId = String(senderId);
  }
  if(message.peerId !== undefined && message.peerId !== null && !bubble.dataset.peerId) {
    bubble.dataset.peerId = String(message.peerId);
  }
  if(message.mid !== undefined && message.mid !== null && !bubble.dataset.mid) {
    bubble.dataset.mid = String(message.mid);
  }
}

export function syncGroupedDeletedBubbles(container) {
  if(!container || (!container.classList?.contains('is-ugram-deleted') && !container.querySelector?.('.is-ugram-deleted'))) {
    return;
  }
  const dateGroups = container.classList?.contains('bubbles-date-group') ?
    [container] :
    Array.from(container.querySelectorAll?.('.bubbles-date-group') || []);
  const targets = dateGroups.length ? dateGroups : [container];

  for(const dateGroup of targets) {
    const bubbles = collectOrderedBubbles(dateGroup);

    for(const bubble of bubbles) {
      deletedRunByLeader.delete(bubble);
      deletedLeaderByBubble.delete(bubble);
      bubble.classList.remove('is-ugram-deleted-grouped-hidden');
      delete bubble.dataset.ugramDeletedRunCount;
      if(bubble.classList.contains('is-ugram-deleted')) {
        const deletedBar = bubble.querySelector?.('.ugram-collapsed-bar--deleted');
        const labelEl = deletedBar?.querySelector?.('.ugram-collapsed-bar__label');
        if(labelEl) {
          labelEl.textContent = COLLAPSED_BAR_META.deleted.label;
        }
        if(deletedBar) {
          deletedBar.dataset.ugramCollapsedLabel = COLLAPSED_BAR_META.deleted.label;
        }
      }
    }

    const runs = [];
    let currentRun = null;
    for(const bubble of bubbles) {
      const isDeleted = bubble.classList.contains('is-ugram-deleted') &&
        !bubble.classList.contains('is-error');
      const senderId = isDeleted ? bubble.dataset?.ugramSenderId : '';
      if(isDeleted && senderId) {
        if(currentRun && currentRun.senderId === senderId) {
          currentRun.bubbles.push(bubble);
        } else {
          currentRun = {senderId, bubbles: [bubble]};
          runs.push(currentRun);
        }
      } else {
        currentRun = null;
      }
    }

    for(const {bubbles: run} of runs) {
      if(run.length <= 1) {
        continue;
      }
      const leader = run[0];
      deletedRunByLeader.set(leader, run);
      for(const item of run) {
        deletedLeaderByBubble.set(item, leader);
      }
      leader.dataset.ugramDeletedRunCount = String(run.length);

      let leaderBar = leader.querySelector?.('.ugram-collapsed-bar--deleted');
      if(!leaderBar) {
        leaderBar = ensureCollapsedBubbleBar(leader, 'deleted');
      }
      const runLabel = `${run.length} deleted messages`;
      const labelEl = leaderBar?.querySelector?.('.ugram-collapsed-bar__label');
      if(labelEl) {
        labelEl.textContent = runLabel;
      }
      if(leaderBar) {
        leaderBar.dataset.ugramCollapsedLabel = runLabel;
      }

      const isExpanded = leader.classList.contains('is-ugram-collapsed-expanded');
      for(let i = 1; i < run.length; ++i) {
        const follower = run[i];
        follower.classList.toggle('is-ugram-deleted-grouped-hidden', !isExpanded);
        follower.classList.toggle('is-ugram-collapsed-expanded', isExpanded);
        updateCollapsedBarToggleState(follower.querySelector?.('.ugram-collapsed-bar'), isExpanded);
      }
    }

    syncGroupHiddenClasses(dateGroup);
  }
}

export function ensureCollapsedBubbleBar(bubble, kind, previewText, options) {
  const meta = COLLAPSED_BAR_META[kind];
  if(!bubble || !meta || bubble.classList?.contains('is-date')) {
    return null;
  }
  const doc = bubble.ownerDocument || document;
  const container =
    bubble.querySelector?.(':scope > .bubble-content-wrapper > .bubble-content') ||
    bubble.querySelector?.('.bubble-content') ||
    bubble;

  const preview = extractMessagePreviewText(previewText) || extractBubbleDomPreviewText(bubble);
  const scheduledDate = options?.scheduledDate ?? (
    previewText && typeof previewText === 'object' ?
      (previewText.scheduledDate ?? previewText.date) :
      undefined
  );
  let labelText = meta.label;
  if(kind === 'scheduled') {
    const formattedDate = formatScheduledDateLabel(scheduledDate);
    if(formattedDate) {
      labelText = `${meta.label} · ${formattedDate}`;
    }
  } else if(kind === 'deleted') {
    const run = deletedRunByLeader.get(bubble);
    if(run && run.length > 1) {
      labelText = `${run.length} deleted messages`;
    }
  }

  bubble.classList.add('is-ugram-collapsed');

  let bar = container.querySelector?.(':scope > .ugram-collapsed-bar') || bubble.querySelector?.('.ugram-collapsed-bar');
  const existingMainBtn = bar?.querySelector?.(':scope > .ugram-collapsed-bar__main');
  const sameKind = Boolean(bar && existingMainBtn && bar.dataset.ugramCollapsedKind === kind);
  if(!bar) {
    bar = doc.createElement('div');
    bar.className = 'ugram-collapsed-bar';
    bar.setAttribute('role', 'group');
    container.prepend(bar);
  } else if(bar.parentElement !== container) {
    container.prepend(bar);
  }

  const normalizedPreview = preview || '';
  if(sameKind) {
    if(
      bar.dataset.ugramCollapsedLabel !== labelText ||
      (bar.dataset.ugramCollapsedPreview || '') !== normalizedPreview
    ) {
      const labelEl = existingMainBtn.querySelector('.ugram-collapsed-bar__label');
      if(labelEl && labelEl.textContent !== labelText) {
        labelEl.textContent = labelText;
      }
      let previewEl = existingMainBtn.querySelector('.ugram-collapsed-bar__preview');
      if(normalizedPreview) {
        if(!previewEl) {
          previewEl = doc.createElement('span');
          previewEl.className = 'ugram-collapsed-bar__preview';
          const toggleEl = existingMainBtn.querySelector('.ugram-collapsed-bar__toggle');
          if(toggleEl) {
            toggleEl.before(previewEl);
          } else {
            existingMainBtn.append(previewEl);
          }
        }
        if(previewEl.textContent !== normalizedPreview) {
          previewEl.textContent = normalizedPreview;
        }
      } else if(previewEl) {
        previewEl.remove();
      }
      bar.dataset.ugramCollapsedLabel = labelText;
      bar.dataset.ugramCollapsedPreview = normalizedPreview;
    }
    updateCollapsedBarToggleState(bar, bubble.classList.contains('is-ugram-collapsed-expanded'));
    return bar;
  }

  bar.classList.remove(
    'ugram-collapsed-bar--error',
    'ugram-collapsed-bar--deleted',
    'ugram-collapsed-bar--scheduled'
  );
  bar.classList.add(`ugram-collapsed-bar--${kind}`);
  bar.dataset.ugramCollapsedKind = kind;
  bar.dataset.ugramCollapsedLabel = labelText;
  bar.dataset.ugramCollapsedPreview = normalizedPreview;

  const mainBtn = doc.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = 'ugram-collapsed-bar__main';

  const labelEl = doc.createElement('span');
  labelEl.className = 'ugram-collapsed-bar__label';
  labelEl.textContent = labelText;

  const toggleEl = doc.createElement('span');
  toggleEl.className = 'ugram-collapsed-bar__toggle';
  const toggleTextEl = doc.createElement('span');
  toggleTextEl.className = 'ugram-collapsed-bar__toggle-text';
  toggleEl.append(toggleTextEl, Icon('down', 'ugram-collapsed-bar__chevron'));

  const mainChildren = [Icon(meta.icon, 'ugram-collapsed-bar__icon'), labelEl];
  if(preview) {
    const previewEl = doc.createElement('span');
    previewEl.className = 'ugram-collapsed-bar__preview';
    previewEl.textContent = preview;
    mainChildren.push(previewEl);
  }
  mainChildren.push(toggleEl);
  mainBtn.replaceChildren(...mainChildren);

  const barChildren = [mainBtn];
  if(kind === 'deleted' || kind === 'error') {
    const isDeleted = kind === 'deleted';
    const clearBtn = doc.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'ugram-collapsed-bar__clear';
    if(isDeleted) {
      clearBtn.dataset.ugramClearDeleted = '1';
    } else {
      clearBtn.dataset.ugramClearError = '1';
    }
    const clearTitle = isDeleted ? 'Permanently clear deleted message(s)' : 'Clear failed message';
    clearBtn.title = clearTitle;
    clearBtn.setAttribute('aria-label', clearTitle);
    const clearTextEl = doc.createElement('span');
    clearTextEl.className = 'ugram-collapsed-bar__clear-text';
    clearTextEl.textContent = 'Clear';
    clearBtn.append(Icon('close', 'ugram-collapsed-bar__clear-icon'), clearTextEl);
    clearBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      if(isDeleted) {
        handleClearDeletedBubble(bubble, clearBtn);
      } else {
        handleClearErrorBubble(bubble, clearBtn);
      }
    });
    barChildren.push(clearBtn);
  }

  bar.replaceChildren(...barChildren);
  updateCollapsedBarToggleState(bar, bubble.classList.contains('is-ugram-collapsed-expanded'));

  if(bar.dataset.ugramCollapsedBound !== '1') {
    bar.dataset.ugramCollapsedBound = '1';
    bar.addEventListener('click', (event) => {
      if(event.target?.closest?.('.ugram-collapsed-bar__clear')) {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      toggleCollapsedBubble(bubble, bar);
    });
  }

  return bar;
}

export function clearCollapsedBubbleBar(bubble, kind) {
  if(!bubble) {
    return;
  }
  const bar = bubble.querySelector?.('.ugram-collapsed-bar');
  if(kind && bar?.dataset?.ugramCollapsedKind && bar.dataset.ugramCollapsedKind !== kind) {
    return;
  }
  if(kind) {
    if(kind !== 'error' && bubble.classList.contains('is-error')) {
      ensureCollapsedBubbleBar(bubble, 'error');
      return;
    }
    if(kind !== 'deleted' && bubble.classList.contains('is-ugram-deleted')) {
      ensureCollapsedBubbleBar(bubble, 'deleted');
      return;
    }
    if(kind !== 'scheduled' && bubble.classList.contains('is-ugram-scheduled')) {
      ensureCollapsedBubbleBar(bubble, 'scheduled');
      return;
    }
  }
  bar?.remove();
  bubble.classList.remove('is-ugram-collapsed', 'is-ugram-collapsed-expanded');
}

export function applyScheduledBubbleCollapse(bubble, message) {
  if(!bubble) {
    return;
  }
  if(message?.pFlags?.is_scheduled) {
    bubble.classList.add('is-ugram-scheduled');
    if(!bubble.classList.contains('is-error') && !bubble.classList.contains('is-ugram-deleted')) {
      ensureCollapsedBubbleBar(bubble, 'scheduled', message);
    }
    return;
  }
  bubble.classList.remove('is-ugram-scheduled');
  clearCollapsedBubbleBar(bubble, 'scheduled');
}

import PopupElement from '@components/popups';
import Icon from '@components/icon';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {appSettings} from '@stores/appSettings';
import {matchesShadowHide} from '@/ugram/features/shadowHide';
import {
  applyScheduledBubbleCollapse,
  clearCollapsedBubbleBar,
  ensureCollapsedBubbleBar,
  setBubbleUgramSenderId,
  setInvalidateSummaryCacheCallback,
  syncGroupedDeletedBubbles
} from '@components/chat/bubbles/ugramCollapsedBars';

export {
  applyScheduledBubbleCollapse,
  clearCollapsedBubbleBar,
  ensureCollapsedBubbleBar,
  setBubbleUgramSenderId,
  syncGroupedDeletedBubbles
};

let activeHistoryTooltip = null;
let activeHistoryTooltipOwner = null;
let activeHistoryTooltipInterval = null;
const managerSummaryCaches = new WeakMap();
const peerInvalidationVersions = new Map();
let globalInvalidationVersion = 0;
let summaryInvalidationListenersInited = false;

export function invalidateUgramHistorySummaryCache(peerId) {
    if(peerId === undefined || peerId === null) {
        ++globalInvalidationVersion;
        peerInvalidationVersions.clear();
        return;
    }
    const key = String(peerId);
    peerInvalidationVersions.set(key, (peerInvalidationVersions.get(key) || 0) + 1);
}

setInvalidateSummaryCacheCallback(invalidateUgramHistorySummaryCache);

function ensureSummaryInvalidationListeners() {
    if(summaryInvalidationListenersInited || !rootScope?.addEventListener) {
        return;
    }
    summaryInvalidationListenersInited = true;
    rootScope.addEventListener('history_delete', (payload) => {
        invalidateUgramHistorySummaryCache(payload?.peerId);
    });
    rootScope.addEventListener('history_edit', (payload) => {
        invalidateUgramHistorySummaryCache(payload?.peerId ?? payload?.message?.peerId);
    });
    rootScope.addEventListener('message_edit', (payload) => {
        invalidateUgramHistorySummaryCache(payload?.message?.peerId ?? payload?.peerId);
    });
    rootScope.addEventListener('ugram_history_updated', (payload) => {
        invalidateUgramHistorySummaryCache(payload?.peerId);
    });
    rootScope.addEventListener('ugram_history_cleared', () => {
        invalidateUgramHistorySummaryCache();
    });
    rootScope.addEventListener('state_cleared', () => {
        invalidateUgramHistorySummaryCache();
    });
}

function getManagerSummaryState(appUgramManager) {
    let state = managerSummaryCaches.get(appUgramManager);
    if(!state) {
        state = {
            cache: new Map(),
            inFlight: new Map()
        };
        managerSummaryCaches.set(appUgramManager, state);
    }
    return state;
}

function getPeerHistorySummaryMapCached(appUgramManager, peerId) {
    ensureSummaryInvalidationListeners();
    const state = getManagerSummaryState(appUgramManager);
    const peerKey = String(peerId);
    const currentGlobalVersion = globalInvalidationVersion;
    const currentPeerVersion = peerInvalidationVersions.get(peerKey) || 0;
    const cached = state.cache.get(peerKey);
    if(
        cached &&
        cached.globalVersion === currentGlobalVersion &&
        cached.peerVersion === currentPeerVersion
    ) {
        return cached.data;
    }
    const pending = state.inFlight.get(peerKey);
    if(
        pending &&
        pending.globalVersion === currentGlobalVersion &&
        pending.peerVersion === currentPeerVersion
    ) {
        return pending.promise;
    }
    const promise = Promise.resolve(appUgramManager.getPeerHistorySummaryMap(peerId)).then((map) => {
        const normalized = map || {};
        if(
            globalInvalidationVersion === currentGlobalVersion &&
            (peerInvalidationVersions.get(peerKey) || 0) === currentPeerVersion
        ) {
            state.cache.set(peerKey, {
                data: normalized,
                globalVersion: currentGlobalVersion,
                peerVersion: currentPeerVersion
            });
        }
        return normalized;
    }).finally(() => {
        if(state.inFlight.get(peerKey)?.promise === promise) {
            state.inFlight.delete(peerKey);
        }
    });
    state.inFlight.set(peerKey, {
        promise,
        globalVersion: currentGlobalVersion,
        peerVersion: currentPeerVersion
    });
    return promise;
}

function hideHistoryTooltip() {
    if(activeHistoryTooltipInterval !== null) {
        clearInterval(activeHistoryTooltipInterval);
        activeHistoryTooltipInterval = null;
    }
    if(activeHistoryTooltip) {
        activeHistoryTooltip.remove();
        activeHistoryTooltip = null;
    }
    activeHistoryTooltipOwner = null;
}

function positionHistoryTooltip(tip, anchor) {
    const doc = anchor.ownerDocument || document;
    doc.body.append(tip);
    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const viewW = doc.defaultView?.innerWidth || 1280;
    const left = Math.max(8, Math.min(viewW - tipRect.width - 8, rect.left + rect.width / 2 - tipRect.width / 2));
    const top = Math.max(8, rect.top - tipRect.height - 8);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    activeHistoryTooltip = tip;
    activeHistoryTooltipOwner = anchor;
}

function formatHistoryDetailsSummary(records, isDeleted) {
    const targetType = isDeleted ? 'messageDeletion' : 'messageEdit';
    const matching = (records || []).filter((record) => record?.type === targetType);
    if(!matching.length) {
        return [];
    }
    return matching.slice(-5).reverse().map((record) => {
        const when = record.createdAt ? new Date(record.createdAt).toLocaleString() : '';
        if(isDeleted) {
            return {when, text: getMessageText(record.payload?.message || {_: 'messageEmpty'})};
        }
        const before = getMessageText(record.payload?.before || {_: 'messageEmpty'});
        const after = getMessageText(record.payload?.after || {_: 'messageEmpty'});
        return {when, text: `${before} → ${after}`};
    });
}

function normalizeHistorySummary(summary) {
    return {
        edits: Math.max(0, Number(summary?.edits) || 0),
        deletions: Math.max(0, Number(summary?.deletions) || 0)
    };
}

function mergeHistorySummary(prevSummary, nextSummary) {
    const prev = normalizeHistorySummary(prevSummary);
    const next = normalizeHistorySummary(nextSummary);
    return {
        edits: Math.max(prev.edits, next.edits),
        deletions: Math.max(prev.deletions, next.deletions)
    };
}

function showHistoryDetailsTooltip(anchor, summary, details, isDeleted = Boolean(summary?.deletions)) {
    hideHistoryTooltip();
    if(!anchor || !anchor.isConnected) {
        return;
    }
    const doc = anchor.ownerDocument || document;
    const tip = doc.createElement('div');
    tip.className = 'ugram-history-tooltip';
    const header = doc.createElement('div');
    header.className = 'ugram-history-tooltip__title';
    if(isDeleted) {
        header.textContent = 'Deleted message (kept locally)';
    } else {
        const count = summary?.edits || details.length || 1;
        header.textContent = count === 1 ? 'Edited 1 time' : `Edited ${count} times`;
    }
    tip.append(header);

    if(details.length) {
        for(const entry of details) {
            const row = doc.createElement('div');
            row.className = 'ugram-history-tooltip__entry';
            if(entry.when) {
                const ts = doc.createElement('div');
                ts.className = 'ugram-history-tooltip__time';
                ts.textContent = entry.when;
                row.append(ts);
            }
            const body = doc.createElement('div');
            body.className = 'ugram-history-tooltip__diff';
            body.textContent = entry.text;
            row.append(body);
            tip.append(row);
        }
    }

    positionHistoryTooltip(tip, anchor);
}

function attachHistoryHoverHandlers(badge, context, summary, isDeleted) {
    if(!badge) {
        return;
    }
    badge._ugramHistorySummary = summary;
    badge._ugramHistoryContext = context;
    badge._ugramHistoryIsDeleted = Boolean(isDeleted);
    if(badge.dataset.ugramHoverBound === '1') {
        return;
    }
    badge.dataset.ugramHoverBound = '1';
    let isHovering = false;

    badge.addEventListener('mouseenter', async() => {
        isHovering = true;
        const currentSummary = badge._ugramHistorySummary;
        const currentContext = badge._ugramHistoryContext;
        const isDeletedMode = Boolean(badge._ugramHistoryIsDeleted);
        let details = [];
        if(currentContext?.managers?.appUgramManager?.getMessageHistory && currentContext?.message) {
            try {
                const records = await currentContext.managers.appUgramManager.getMessageHistory(currentContext.message.peerId, currentContext.message.mid);
                details = formatHistoryDetailsSummary(records, isDeletedMode);
            } catch(_error) {
                details = [];
            }
        }
        if(isHovering) {
            showHistoryDetailsTooltip(badge, currentSummary, details, isDeletedMode);
        }
    });

    badge.addEventListener('mouseleave', () => {
        isHovering = false;
        hideHistoryTooltip();
    });

    badge.addEventListener('click', (event) => {
        const currentContext = badge._ugramHistoryContext;
        if(!currentContext?.managers?.appUgramManager || !currentContext?.message) {
            return;
        }
        event.stopPropagation();
        hideHistoryTooltip();
        showUgramMessageHistoryPopup({
            managers: currentContext.managers,
            peerId: currentContext.message.peerId,
            mid: currentContext.message.mid
        });
    });
}

function removeHistoryBadgeFromTarget(target, selector) {
    const badge = target?.querySelector?.(selector);
    if(!badge) {
        return;
    }
    if(activeHistoryTooltipOwner === badge) {
        hideHistoryTooltip();
    }
    badge.remove();
}

function shouldBindHistoryBadgeEvents(target) {
    return Boolean(target.classList?.contains('time-inner') || !target.querySelector('.time-inner'));
}

function upsertEditedBadge(target, summary, className, context) {
    const selector = `:scope > .${className}-edited`;
    if(!summary.edits) {
        removeHistoryBadgeFromTarget(target, selector);
        return null;
    }
    const doc = target.ownerDocument || document;
    let badge = target.querySelector(selector);
    const deletedBadge = target.querySelector(`:scope > .${className}-deleted`);
    if(!badge) {
        badge = doc.createElement('span');
        badge.classList.add('time-part', className, `${className}-edited`);
        if(deletedBadge) {
            deletedBadge.before(badge);
        } else {
            target.append(badge);
        }
    } else if(deletedBadge && badge.nextElementSibling !== deletedBadge) {
        deletedBadge.before(badge);
    }
    badge.dataset.ugramEdits = String(summary.edits);
    delete badge.dataset.ugramDeleted;
    const editLabel = summary.edits === 1 ? 'Edited (1 edit)' : `Edited (${summary.edits} edits)`;
    badge.title = editLabel;
    badge.setAttribute('aria-label', editLabel);
    badge.replaceChildren(Icon('edit', 'time-ugram-history-icon'));
    if(shouldBindHistoryBadgeEvents(target)) {
        attachHistoryHoverHandlers(badge, context, summary, false);
    }
    return badge;
}

function upsertDeletedBadge(target, summary, className, context, editedBadge) {
    const selector = `:scope > .${className}-deleted`;
    if(!summary.deletions) {
        removeHistoryBadgeFromTarget(target, selector);
        return null;
    }
    const doc = target.ownerDocument || document;
    let badge = target.querySelector(selector);
    if(!badge) {
        badge = doc.createElement('span');
        badge.classList.add('time-part', className, `${className}-deleted`);
        if(editedBadge) {
            editedBadge.after(badge);
        } else {
            target.append(badge);
        }
    } else if(editedBadge && editedBadge.nextElementSibling !== badge) {
        editedBadge.after(badge);
    }
    badge.dataset.ugramDeleted = '1';
    delete badge.dataset.ugramEdits;
    const deleteLabel = 'Deleted message (kept locally)';
    badge.title = deleteLabel;
    badge.setAttribute('aria-label', deleteLabel);
    badge.replaceChildren(Icon('delete', 'time-ugram-history-icon'));
    if(shouldBindHistoryBadgeEvents(target)) {
        attachHistoryHoverHandlers(badge, context, summary, true);
    }
    return badge;
}

function upsertBadge(target, summary, className, context) {
    if(!target) {
        return;
    }
    const editedBadge = upsertEditedBadge(target, summary, className, context);
    upsertDeletedBadge(target, summary, className, context, editedBadge);
}

export function applyUgramHistoryBadge(bubble, timeSpan, summary, context) {
    if(!bubble) {
        return;
    }
    const mergedSummary = mergeHistorySummary(bubble._ugramHistorySummary, summary);
    if(!(mergedSummary.edits || mergedSummary.deletions)) {
        return;
    }
    bubble._ugramHistorySummary = mergedSummary;
    const mergedContext = context || bubble._ugramContext ? {
        ...(bubble._ugramContext || {}),
        ...(context || {}),
        message: context?.message || bubble._ugramContext?.message,
        managers: context?.managers || bubble._ugramContext?.managers
    } : undefined;
    if(mergedContext) {
        bubble._ugramContext = mergedContext;
        if(mergedContext.message) {
            setBubbleUgramSenderId(bubble, mergedContext.message);
        }
    }
    bubble.classList.add('has-ugram-history');
    if(mergedSummary.edits) {
        bubble.classList.add('has-ugram-edit');
    }
    if(mergedSummary.deletions) {
        bubble.classList.add('has-ugram-deletion', 'is-ugram-deleted');
        ensureCollapsedBubbleBar(bubble, 'deleted', mergedContext?.message);
        if(bubble.isConnected) {
            const groupRoot = bubble.closest?.('.bubbles-date-group') || bubble.parentElement;
            if(groupRoot) {
                syncGroupedDeletedBubbles(groupRoot);
            }
        }
    }
    const targetTimeSpan = timeSpan || bubble.timeSpan;
    if(!targetTimeSpan) {
        return;
    }
    upsertBadge(targetTimeSpan, mergedSummary, 'time-ugram-history', mergedContext);
    const inner = targetTimeSpan.querySelector('.time-inner');
    if(inner) {
        upsertBadge(inner, mergedSummary, 'time-ugram-history', mergedContext);
    }
}

function resolveExistingEditCount(bubble, message) {
    let edits = Math.max(0, Number(bubble?._ugramHistorySummary?.edits) || 0);
    const existingBadge = bubble?.timeSpan?.querySelector?.('.time-ugram-history-edited') ||
        bubble?.querySelector?.('.time-ugram-history-edited');
    if(existingBadge?.dataset?.ugramEdits) {
        edits = Math.max(edits, Number(existingBadge.dataset.ugramEdits) || 0);
    }
    if(edits > 0) {
        return edits;
    }
    const hasMessageEditDate = Boolean(message?.edit_date && !message?.pFlags?.edit_hide);
    const hasNativeEditedUi = Boolean(
        bubble?.classList?.contains('is-edited') ||
        bubble?.classList?.contains('has-ugram-edit') ||
        bubble?.timeSpan?.querySelector?.('.time-edited') ||
        bubble?.querySelector?.('.time-edited')
    );
    return hasMessageEditDate || hasNativeEditedUi ? 1 : 0;
}

export function markBubbleUgramDeleted(bubble, message) {
    const prevContext = bubble?._ugramContext;
    const context = message ? {
        ...(prevContext || {}),
        message
    } : prevContext;
    const edits = resolveExistingEditCount(bubble, message || prevContext?.message);
    const deletions = Math.max(1, Number(bubble?._ugramHistorySummary?.deletions) || 0);
    applyUgramHistoryBadge(bubble, bubble?.timeSpan, {edits, deletions}, context);
}

function formatSlowModeQueueText({sendAtMs, position}) {
    const remainingSec = Math.max(0, Math.ceil((sendAtMs - Date.now()) / 1000));
    const timing = remainingSec > 0 ? `Sending in ${remainingSec}s` : 'Sending now...';
    const positionText = position > 1 ? `Position #${position} in queue` : '';
    const title = positionText ?
        `Queued for slow mode · ${timing} · ${positionText}` :
        `Queued for slow mode · ${timing}`;
    return {remainingSec, timing, positionText, title};
}

function updateSlowModeQueueTooltipContent(tip, badge) {
    const info = badge._slowModeQueueInfo;
    if(!info) {
        return;
    }
    const {timing, positionText, title} = formatSlowModeQueueText(info);
    badge.title = title;
    badge.setAttribute('aria-label', title);

    const diffEl = tip.querySelector('.ugram-history-tooltip__diff');
    if(diffEl) {
        diffEl.textContent = timing;
    }
    let posEl = tip.querySelector('.ugram-history-tooltip__time');
    if(positionText) {
        if(!posEl) {
            const doc = tip.ownerDocument || document;
            posEl = doc.createElement('div');
            posEl.className = 'ugram-history-tooltip__time';
            const entry = tip.querySelector('.ugram-history-tooltip__entry');
            if(entry) {
                entry.prepend(posEl);
            }
        }
        posEl.textContent = positionText;
    } else if(posEl) {
        posEl.remove();
    }
}

function showSlowModeQueueTooltip(anchor) {
    hideHistoryTooltip();
    if(!anchor || !anchor.isConnected || !anchor._slowModeQueueInfo) {
        return;
    }
    const doc = anchor.ownerDocument || document;
    const tip = doc.createElement('div');
    tip.className = 'ugram-history-tooltip';

    const header = doc.createElement('div');
    header.className = 'ugram-history-tooltip__title';
    header.textContent = 'Queued for slow mode';
    tip.append(header);

    const entry = doc.createElement('div');
    entry.className = 'ugram-history-tooltip__entry';
    const body = doc.createElement('div');
    body.className = 'ugram-history-tooltip__diff';
    entry.append(body);
    tip.append(entry);

    updateSlowModeQueueTooltipContent(tip, anchor);
    positionHistoryTooltip(tip, anchor);

    activeHistoryTooltipInterval = setInterval(() => {
        if(!anchor.isConnected || activeHistoryTooltipOwner !== anchor || !activeHistoryTooltip) {
            hideHistoryTooltip();
            return;
        }
        updateSlowModeQueueTooltipContent(activeHistoryTooltip, anchor);
    }, 1000);
}

function attachSlowModeQueueHoverHandlers(badge, info) {
    if(!badge) {
        return;
    }
    badge._slowModeQueueInfo = info;
    if(activeHistoryTooltipOwner === badge && activeHistoryTooltip) {
        updateSlowModeQueueTooltipContent(activeHistoryTooltip, badge);
    }
    if(badge.dataset.slowmodeHoverBound === '1') {
        return;
    }
    badge.dataset.slowmodeHoverBound = '1';
    badge.addEventListener('mouseenter', () => {
        showSlowModeQueueTooltip(badge);
    });
    badge.addEventListener('mouseleave', () => {
        if(activeHistoryTooltipOwner === badge) {
            hideHistoryTooltip();
        }
    });
}

function upsertSlowModeQueueBadge(target, info) {
    if(!target) {
        return;
    }
    let badge = target.querySelector(':scope > .time-slowmode-queue');
    if(!badge) {
        const doc = target.ownerDocument || document;
        badge = doc.createElement('span');
        badge.classList.add('time-part', 'time-ugram-history', 'time-slowmode-queue');
        badge.replaceChildren(Icon('hourglass', 'time-ugram-history-icon'));
        target.append(badge);
    }
    const {title} = formatSlowModeQueueText(info);
    badge.title = title;
    badge.setAttribute('aria-label', title);
    badge.dataset.slowmodeSendAt = String(info.sendAtMs);
    if(info.position > 0) {
        badge.dataset.slowmodePosition = String(info.position);
    } else {
        delete badge.dataset.slowmodePosition;
    }
    if(target.classList?.contains('time-inner') || !target.querySelector('.time-inner')) {
        attachSlowModeQueueHoverHandlers(badge, info);
    }
}

function removeSlowModeQueueBadgeFromTarget(target) {
    if(!target) {
        return;
    }
    const badge = target.querySelector(':scope > .time-slowmode-queue');
    if(!badge) {
        return;
    }
    if(activeHistoryTooltipOwner === badge) {
        hideHistoryTooltip();
    }
    badge.remove();
}

export function clearSlowModeQueueBadge(bubble, timeSpan) {
    if(!bubble) {
        return;
    }
    bubble.classList.remove('is-slowmode-queued');
    const targetTimeSpan = timeSpan || bubble.timeSpan || bubble.querySelector?.('.time');
    if(!targetTimeSpan) {
        return;
    }
    removeSlowModeQueueBadgeFromTarget(targetTimeSpan);
    const inner = targetTimeSpan.querySelector('.time-inner');
    if(inner) {
        removeSlowModeQueueBadgeFromTarget(inner);
    }
}

export function applySlowModeQueueBadge(bubble, timeSpan, info) {
    if(!bubble) {
        return;
    }
    const sendAtMs = Number(info?.sendAtMs) || 0;
    const position = Number(info?.position) || 0;
    const targetTimeSpan = timeSpan || bubble.timeSpan || bubble.querySelector?.('.time');
    if(sendAtMs <= 0) {
        clearSlowModeQueueBadge(bubble, targetTimeSpan);
        return;
    }
    bubble.classList.add('is-slowmode-queued');
    if(!targetTimeSpan) {
        return;
    }
    const normalized = {sendAtMs, position};
    upsertSlowModeQueueBadge(targetTimeSpan, normalized);
    const inner = targetTimeSpan.querySelector('.time-inner');
    if(inner) {
        upsertSlowModeQueueBadge(inner, normalized);
    }
}

export function decorateUgramHistoryBadge(options) {
    const {managers, bubble, message, timeSpan, middleware} = options;
    if(bubble && message) {
        setBubbleUgramSenderId(bubble, message);
    }
    const historySettings = appSettings.ugram?.history;
    if(historySettings && !historySettings.keepDeletedMessages && !historySettings.keepEditHistory) {
        return;
    }
    const appUgramManager = managers?.appUgramManager;
    if(!appUgramManager) {
        return;
    }
    const applyIfRelevant = (summary) => {
        if(!middleware() || !(summary?.edits || summary?.deletions)) {
            return;
        }
        const normalized = normalizeHistorySummary(summary);
        if(normalized.deletions && !normalized.edits && message?.edit_date && !message?.pFlags?.edit_hide) {
            normalized.edits = 1;
        }
        applyUgramHistoryBadge(bubble, timeSpan, normalized, {managers, message});
    };
    if(typeof appUgramManager.getPeerHistorySummaryMap === 'function') {
        const result = getPeerHistorySummaryMapCached(appUgramManager, message.peerId);
        const midKey = String(message.mid);
        if(result && typeof result.then === 'function') {
            result.then((summaryMap) => {
                applyIfRelevant(summaryMap?.[midKey]);
            }).catch(() => {});
        } else {
            applyIfRelevant(result?.[midKey]);
        }
        return;
    }
    appUgramManager.getMessageHistorySummary(message.peerId, message.mid).then((summary) => {
        applyIfRelevant(summary);
    }).catch(() => {});
}
export function decorateUgramShadowHide(bubble, message) {
    var _a;
    const text = message._ === 'message' ? message.message : '';
    bubble.classList.toggle('is-ugram-shadow-hidden', !!((_a = appSettings.ugram) === null || _a === void 0 ? void 0 : _a.filters.enabled) && matchesShadowHide(appSettings.ugram.filters.rules, text));
}
function getFriendlyMediaLabel(media) {
    if(!media || typeof media !== 'object') {
        return 'Empty message';
    }
    switch(media._) {
        case 'messageMediaPhoto':
            return 'Photo';
        case 'messageMediaDocument': {
            const attributes = media.document?.attributes || [];
            for(const attr of attributes) {
                if(attr?._ === 'documentAttributeSticker') {
                    return 'Sticker';
                }
                if(attr?._ === 'documentAttributeAnimated') {
                    return 'GIF';
                }
                if(attr?._ === 'documentAttributeVideo') {
                    return attr.pFlags?.round_message ? 'Video message' : 'Video';
                }
                if(attr?._ === 'documentAttributeAudio') {
                    return attr.pFlags?.voice ? 'Voice message' : 'Audio';
                }
            }
            return 'Document';
        }
        case 'messageMediaGeo':
        case 'messageMediaGeoLive':
        case 'messageMediaVenue':
            return 'Location';
        case 'messageMediaContact':
            return 'Contact';
        case 'messageMediaPoll':
            return 'Poll';
        case 'messageMediaDice':
            return media.emoticon || 'Dice';
        case 'messageMediaStory':
            return 'Story';
        case 'messageMediaWebPage':
            return 'Link';
        case 'messageMediaEmpty':
            return 'Empty message';
        default:
            return 'Media';
    }
}
function getMessageText(message) {
    if(!message || message._ === 'messageEmpty') {
        return 'Empty message';
    }
    if(message._ === 'message') {
        return message.message || getFriendlyMediaLabel(message.media);
    }
    return 'Service message';
}
class PopupUgramMessageHistory extends PopupElement {
    constructor(ugramManagers, peerId, mid) {
        super('popup-ugram-message-history', {
            title: 'Ugram.History.Show',
            body: true,
            scrollable: true,
            overlayClosable: true,
            closable: true,
            buttons: [{langKey: 'OK', isCancel: true}]
        });
        this.ugramManagers = ugramManagers;
        this.peerId = peerId;
        this.mid = mid;
        this.render();
    }
    async render() {
        const records = await this.ugramManagers.appUgramManager.getMessageHistory(this.peerId, this.mid);
        if(!records.length) {
            const empty = document.createElement('div');
            empty.classList.add('row', 'no-subtitle');
            empty.style.display = 'block';
            empty.style.padding = '0.75rem 1rem';
            empty.append(i18n('ChatHistory.NoMessageHistory'));
            this.body.append(empty);
            this.onContentUpdate();
            return;
        }
        for(const record of records) {
            const item = document.createElement('div');
            item.classList.add('row', 'no-subtitle');
            item.style.display = 'block';
            item.style.padding = '0.75rem 1rem';
            const title = document.createElement('div');
            title.style.fontWeight = '600';
            title.textContent = `${record.type === 'messageDeletion' ? 'Deleted' : 'Edited'} · ${new Date(record.createdAt).toLocaleString()}`;
            item.append(title);
            const payload = record.payload;
            const text = document.createElement('div');
            text.style.marginTop = '0.35rem';
            text.style.whiteSpace = 'pre-wrap';
            text.textContent = record.type === 'messageDeletion' ?
                getMessageText(payload.message) :
                `${getMessageText(payload.before)}\n→ ${getMessageText(payload.after)}`;
            item.append(text);
            this.body.append(item);
        }
        this.onContentUpdate();
    }
}
export function showUgramMessageHistoryPopup(options) {
    PopupElement.createPopup(PopupUgramMessageHistory, options.managers, options.peerId, options.mid).show();
}

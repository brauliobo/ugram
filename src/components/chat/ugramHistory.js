import PopupElement from '@components/popups';
import Icon from '@components/icon';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {appSettings} from '@stores/appSettings';
import {matchesShadowHide} from '@/ugram/features/shadowHide';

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

function showHistoryDetailsTooltip(anchor, summary, details) {
    hideHistoryTooltip();
    if(!anchor || !anchor.isConnected) {
        return;
    }
    const isDeleted = Boolean(summary?.deletions);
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

function attachHistoryHoverHandlers(badge, context, summary) {
    if(!badge) {
        return;
    }
    badge._ugramHistorySummary = summary;
    badge._ugramHistoryContext = context;
    if(badge.dataset.ugramHoverBound === '1') {
        return;
    }
    badge.dataset.ugramHoverBound = '1';
    let isHovering = false;

    badge.addEventListener('mouseenter', async() => {
        isHovering = true;
        const currentSummary = badge._ugramHistorySummary;
        const currentContext = badge._ugramHistoryContext;
        const isDeleted = Boolean(currentSummary?.deletions);
        let details = [];
        if(currentContext?.managers?.appUgramManager?.getMessageHistory && currentContext?.message) {
            try {
                const records = await currentContext.managers.appUgramManager.getMessageHistory(currentContext.message.peerId, currentContext.message.mid);
                details = formatHistoryDetailsSummary(records, isDeleted);
            } catch(_error) {
                details = [];
            }
        }
        if(isHovering) {
            showHistoryDetailsTooltip(badge, currentSummary, details);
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

function upsertBadge(target, summary, className, context) {
    if(!target) {
        return;
    }
    let badge = target.querySelector(`:scope > .${className}`);
    if(!badge) {
        badge = document.createElement('span');
        badge.classList.add('time-part', className);
        target.append(badge);
    }
    if(summary.deletions) {
        badge.classList.remove('time-ugram-history-edited');
        badge.classList.add('time-ugram-history-deleted');
        badge.dataset.ugramDeleted = '1';
        delete badge.dataset.ugramEdits;
        const deleteLabel = 'Deleted message (kept locally)';
        badge.title = deleteLabel;
        badge.setAttribute('aria-label', deleteLabel);
        badge.replaceChildren(Icon('delete', 'time-ugram-history-icon'));
    } else {
        badge.classList.remove('time-ugram-history-deleted');
        badge.classList.add('time-ugram-history-edited');
        badge.dataset.ugramEdits = String(summary.edits);
        delete badge.dataset.ugramDeleted;
        const editLabel = summary.edits === 1 ? 'Edited (1 edit)' : `Edited (${summary.edits} edits)`;
        badge.title = editLabel;
        badge.setAttribute('aria-label', editLabel);
        badge.replaceChildren(Icon('edit', 'time-ugram-history-icon'));
    }
    if(target.classList?.contains('time-inner') || !target.querySelector('.time-inner')) {
        attachHistoryHoverHandlers(badge, context, summary);
    }
}

const COLLAPSED_PREVIEW_MAX_LEN = 60;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COLLAPSED_BAR_META = {
    error: {icon: 'sendingerror', label: 'Failed to send'},
    deleted: {icon: 'delete', label: 'Deleted message'},
    scheduled: {icon: 'schedule', label: 'Scheduled'}
};

function truncateCollapsedPreview(raw) {
    if(typeof raw !== 'string') {
        return '';
    }
    const normalized = raw.replace(/\s+/g, ' ').trim();
    if(!normalized) {
        return '';
    }
    if(normalized.length <= COLLAPSED_PREVIEW_MAX_LEN) {
        return normalized;
    }
    return `${normalized.slice(0, COLLAPSED_PREVIEW_MAX_LEN - 1).trimEnd()}…`;
}

function formatScheduledDateLabel(dateValue) {
    const num = Number(dateValue);
    if(!Number.isFinite(num) || num <= 0) {
        return '';
    }
    const ms = num > 1e12 ? num : num * 1000;
    const date = new Date(ms);
    if(Number.isNaN(date.getTime())) {
        return '';
    }
    const month = SHORT_MONTHS[date.getMonth()];
    const day = date.getDate();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${month} ${day}, ${hours}:${minutes}`;
}

function extractMediaPreviewLabel(media) {
    if(!media || typeof media !== 'object') {
        return '';
    }
    switch(media._) {
        case 'messageMediaPhoto':
            return 'Photo';
        case 'messageMediaDocument': {
            const attributes = media.document?.attributes || [];
            let fileName = '';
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
                if(attr?._ === 'documentAttributeFilename' && attr.file_name) {
                    fileName = attr.file_name;
                }
            }
            return truncateCollapsedPreview(fileName) || 'File';
        }
        case 'messageMediaPoll': {
            const question = media.poll?.question;
            const questionText = typeof question === 'string' ? question : question?.text;
            return truncateCollapsedPreview(questionText) || 'Poll';
        }
        case 'messageMediaContact':
            return 'Contact';
        case 'messageMediaGeo':
        case 'messageMediaGeoLive':
        case 'messageMediaVenue':
            return 'Location';
        case 'messageMediaDice':
            return truncateCollapsedPreview(media.emoticon) || 'Dice';
        case 'messageMediaStory':
            return 'Story';
        case 'messageMediaGiveaway':
        case 'messageMediaGiveawayResults':
            return 'Giveaway';
        case 'messageMediaEmpty':
        case 'messageMediaWebPage':
            return '';
        default:
            return 'Media';
    }
}

function extractMessagePreviewText(input) {
    if(typeof input === 'string') {
        return truncateCollapsedPreview(input);
    }
    if(!input || typeof input !== 'object') {
        return '';
    }
    if(typeof input.previewText === 'string') {
        const direct = truncateCollapsedPreview(input.previewText);
        if(direct) {
            return direct;
        }
    }
    if(typeof input.message === 'string') {
        const text = truncateCollapsedPreview(input.message);
        if(text) {
            return text;
        }
    }
    if(input.media) {
        return extractMediaPreviewLabel(input.media);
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
        const truncated = truncateCollapsedPreview(text);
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
    bar.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
    bar.title = isExpanded ? 'Hide message' : 'Show message';
    const toggleText = bar.querySelector('.ugram-collapsed-bar__toggle-text');
    if(toggleText) {
        toggleText.textContent = isExpanded ? 'Hide' : 'Show';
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
    }

    bubble.classList.add('is-ugram-collapsed');

    let bar = container.querySelector?.(':scope > .ugram-collapsed-bar') || bubble.querySelector?.('.ugram-collapsed-bar');
    if(!bar) {
        bar = doc.createElement('button');
        bar.type = 'button';
        bar.className = 'ugram-collapsed-bar';
        container.prepend(bar);
    } else if(bar.parentElement !== container) {
        container.prepend(bar);
    }

    bar.classList.remove(
        'ugram-collapsed-bar--error',
        'ugram-collapsed-bar--deleted',
        'ugram-collapsed-bar--scheduled'
    );
    bar.classList.add(`ugram-collapsed-bar--${kind}`);
    bar.dataset.ugramCollapsedKind = kind;

    const labelEl = doc.createElement('span');
    labelEl.className = 'ugram-collapsed-bar__label';
    labelEl.textContent = labelText;

    const toggleEl = doc.createElement('span');
    toggleEl.className = 'ugram-collapsed-bar__toggle';
    const toggleTextEl = doc.createElement('span');
    toggleTextEl.className = 'ugram-collapsed-bar__toggle-text';
    toggleEl.append(toggleTextEl, Icon('down', 'ugram-collapsed-bar__chevron'));

    const children = [Icon(meta.icon, 'ugram-collapsed-bar__icon'), labelEl];
    if(preview) {
        const previewEl = doc.createElement('span');
        previewEl.className = 'ugram-collapsed-bar__preview';
        previewEl.textContent = preview;
        children.push(previewEl);
    }
    children.push(toggleEl);
    bar.replaceChildren(...children);

    updateCollapsedBarToggleState(bar, bubble.classList.contains('is-ugram-collapsed-expanded'));

    if(bar.dataset.ugramCollapsedBound !== '1') {
        bar.dataset.ugramCollapsedBound = '1';
        bar.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            const expanded = bubble.classList.toggle('is-ugram-collapsed-expanded');
            updateCollapsedBarToggleState(bar, expanded);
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

export function applyUgramHistoryBadge(bubble, timeSpan, summary, context) {
    if(!bubble || !(summary?.edits || summary?.deletions)) {
        return;
    }
    bubble.classList.add('has-ugram-history');
    if(summary.deletions) {
        bubble.classList.add('has-ugram-deletion', 'is-ugram-deleted');
        ensureCollapsedBubbleBar(bubble, 'deleted', context?.message);
    }
    if(!timeSpan) {
        return;
    }
    upsertBadge(timeSpan, summary, 'time-ugram-history', context);
    const inner = timeSpan.querySelector('.time-inner');
    if(inner) {
        upsertBadge(inner, summary, 'time-ugram-history', context);
    }
}

export function markBubbleUgramDeleted(bubble) {
    applyUgramHistoryBadge(bubble, bubble?.timeSpan, {edits: 0, deletions: 1});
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
        applyUgramHistoryBadge(bubble, timeSpan, summary, {managers, message});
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
function getMessageText(message) {
    var _a, _b, _c, _d;
    if (message._ === 'message') {
        return message.message || `[${(_b = (_a = message.media) === null || _a === void 0 ? void 0 : _a._) !== null && _b !== void 0 ? _b : 'message'}]`;
    }
    if (message._ === 'messageEmpty') {
        return '[empty message]';
    }
    return `[${(_d = (_c = message.action) === null || _c === void 0 ? void 0 : _c._) !== null && _d !== void 0 ? _d : 'service message'}]`;
}
class PopupUgramMessageHistory extends PopupElement {
    constructor(ugramManagers, peerId, mid) {
        super('popup-ugram-message-history', {
            title: 'Ugram.History.Show',
            body: true,
            scrollable: true,
            overlayClosable: true,
            closable: true,
            buttons: [{ langKey: 'OK', isCancel: true }]
        });
        this.ugramManagers = ugramManagers;
        this.peerId = peerId;
        this.mid = mid;
        this.render();
    }
    async render() {
        const records = await this.ugramManagers.appUgramManager.getMessageHistory(this.peerId, this.mid);
        if (!records.length) {
            this.body.append(i18n('Ugram.History.Show'));
            return;
        }
        for (const record of records) {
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

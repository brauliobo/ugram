import PopupElement from '@components/popups';
import Icon from '@components/icon';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {appSettings} from '@stores/appSettings';
import {matchesShadowHide} from '@/ugram/features/shadowHide';

let activeHistoryTooltip = null;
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
    if(activeHistoryTooltip) {
        activeHistoryTooltip.remove();
        activeHistoryTooltip = null;
    }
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

    doc.body.append(tip);
    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const viewW = doc.defaultView?.innerWidth || 1280;
    const left = Math.max(8, Math.min(viewW - tipRect.width - 8, rect.left + rect.width / 2 - tipRect.width / 2));
    const top = Math.max(8, rect.top - tipRect.height - 8);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    activeHistoryTooltip = tip;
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

export function applyUgramHistoryBadge(bubble, timeSpan, summary, context) {
    if(!bubble || !(summary?.edits || summary?.deletions)) {
        return;
    }
    bubble.classList.add('has-ugram-history');
    if(summary.deletions) {
        bubble.classList.add('has-ugram-deletion', 'is-ugram-deleted');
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

import PopupElement from '@components/popups';
import Icon from '@components/icon';
import {i18n} from '@lib/langPack';
import {appSettings} from '@stores/appSettings';
import {matchesShadowHide} from '@/ugram/features/shadowHide';

let activeHistoryTooltip = null;

function hideHistoryTooltip() {
    if(activeHistoryTooltip) {
        activeHistoryTooltip.remove();
        activeHistoryTooltip = null;
    }
}

function formatEditDetailsSummary(records) {
    const edits = (records || []).filter((record) => record?.type === 'messageEdit');
    if(!edits.length) {
        return [];
    }
    return edits.slice(-5).reverse().map((record) => {
        const when = record.createdAt ? new Date(record.createdAt).toLocaleString() : '';
        const before = getMessageText(record.payload?.before || {_: 'messageEmpty'});
        const after = getMessageText(record.payload?.after || {_: 'messageEmpty'});
        return {when, before, after};
    });
}

function showEditDetailsTooltip(anchor, summary, details) {
    hideHistoryTooltip();
    if(!anchor || !anchor.isConnected) {
        return;
    }
    const doc = anchor.ownerDocument || document;
    const tip = doc.createElement('div');
    tip.className = 'ugram-history-tooltip';
    const header = doc.createElement('div');
    header.className = 'ugram-history-tooltip__title';
    const count = summary?.edits || details.length || 1;
    header.textContent = count === 1 ? 'Edited 1 time' : `Edited ${count} times`;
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
            body.textContent = `${entry.before} → ${entry.after}`;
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

function attachEditHoverHandlers(badge, context, summary) {
    if(!badge || badge.dataset.ugramHoverBound === '1') {
        return;
    }
    badge.dataset.ugramHoverBound = '1';
    let cachedDetails = null;
    let isHovering = false;

    badge.addEventListener('mouseenter', async() => {
        isHovering = true;
        if(!cachedDetails && context?.managers?.appUgramManager?.getMessageHistory && context?.message) {
            try {
                const records = await context.managers.appUgramManager.getMessageHistory(context.message.peerId, context.message.mid);
                cachedDetails = formatEditDetailsSummary(records);
            } catch(_error) {
                cachedDetails = [];
            }
        }
        if(isHovering) {
            showEditDetailsTooltip(badge, summary, cachedDetails || []);
        }
    });

    badge.addEventListener('mouseleave', () => {
        isHovering = false;
        hideHistoryTooltip();
    });

    badge.addEventListener('click', (event) => {
        if(!context?.managers?.appUgramManager || !context?.message) {
            return;
        }
        event.stopPropagation();
        hideHistoryTooltip();
        showUgramMessageHistoryPopup({
            managers: context.managers,
            peerId: context.message.peerId,
            mid: context.message.mid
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
        badge.textContent = 'deleted';
        badge.title = 'Deleted message (kept locally)';
        delete badge.dataset.ugramEdits;
        return;
    }
    badge.classList.remove('time-ugram-history-deleted');
    badge.classList.add('time-ugram-history-edited');
    badge.dataset.ugramEdits = String(summary.edits);
    const editLabel = summary.edits === 1 ? 'Edited (1 edit)' : `Edited (${summary.edits} edits)`;
    badge.title = editLabel;
    badge.setAttribute('aria-label', editLabel);
    badge.replaceChildren(Icon('edit', 'time-ugram-history-icon'));
    if(target.classList?.contains('time-inner') || !target.querySelector('.time-inner')) {
        attachEditHoverHandlers(badge, context, summary);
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
    managers.appUgramManager.getMessageHistorySummary(message.peerId, message.mid).then((summary) => {
        if(!middleware() || !(summary.edits || summary.deletions)) {
            return;
        }
        applyUgramHistoryBadge(bubble, timeSpan, summary, {managers, message});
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

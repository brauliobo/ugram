var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '@components/popups';
import { i18n } from '@lib/langPack';
import { appSettings } from '@helpers/solid/appSettings';
import { matchesShadowHide } from '@/ugram/features/shadowHide';
function appendBadge(target, text, className) {
    const badge = document.createElement('span');
    badge.classList.add('time-part', className);
    badge.textContent = text;
    target.append(badge);
}
export function decorateUgramHistoryBadge(options) {
    const { managers, bubble, message, timeSpan, middleware } = options;
    managers.appUgramManager.getMessageHistorySummary(message.peerId, message.mid).then((summary) => {
        if (!middleware() || !(summary.edits || summary.deletions)) {
            return;
        }
        bubble.classList.add('has-ugram-history');
        if (summary.deletions) {
            bubble.classList.add('has-ugram-deletion');
        }
        const text = summary.deletions ? 'deleted' : `edited ${summary.edits}`;
        appendBadge(timeSpan, text, 'time-ugram-history');
        const inner = timeSpan.querySelector('.time-inner');
        if (inner) {
            appendBadge(inner, text, 'time-ugram-history');
        }
    }).catch(() => { });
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
    render() {
        return __awaiter(this, void 0, void 0, function* () {
            const records = yield this.ugramManagers.appUgramManager.getMessageHistory(this.peerId, this.mid);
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
        });
    }
}
export function showUgramMessageHistoryPopup(options) {
    PopupElement.createPopup(PopupUgramMessageHistory, options.managers, options.peerId, options.mid).show();
}

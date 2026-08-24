var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createMemo, batch, untrack, createRoot, createEffect, on } from 'solid-js';
import { createStore } from 'solid-js/store';
import apiManagerProxy from '@lib/apiManagerProxy';
import detectLanguage from '@lib/tinyld/detect';
import { useAppSettings } from '@stores/appSettings';
import useLanguageSnapshot from '@helpers/solid/useLanguageSnapshot';
// https://core.telegram.org/api/translation
export const MIN_TOTAL_PROCESSED_MESSAGES = 8;
export const MIN_FOREIGN_PERCENTAGE = 0.65;
let state, setState, myLanguages;
let _createStore = () => {
    _createStore = undefined;
    [state, setState] = createStore({});
    createRoot(() => {
        const [appSettings] = useAppSettings();
        const languageSnapshot = useLanguageSnapshot();
        myLanguages = createMemo(() => {
            const myLanguages = new Set(appSettings.translations.doNotTranslate.concat(navigator.language.split('-')[0], languageSnapshot().normalizedLanguageCode));
            return myLanguages;
        });
        createEffect(on(myLanguages, (myLanguages) => batch(() => {
            for (const peerId in state) {
                const current = state[peerId];
                if (!current) {
                    continue;
                }
                let newTotalForeign = 0;
                for (const lang in current.languages) {
                    if (!myLanguages.has(lang)) {
                        newTotalForeign += current.languages[lang];
                    }
                }
                setState(peerId.toPeerId(), 'totalForeign', newTotalForeign);
            }
        }), { defer: true }));
    });
};
function createEmpty() {
    return {
        messages: {},
        languages: {},
        language: undefined,
        total: 0,
        totalForeign: 0
    };
}
export function setPeerLanguageLoaded(peerId) {
    _createStore === null || _createStore === void 0 ? void 0 : _createStore();
    if (!untrack(() => state[peerId])) {
        setState(peerId, createEmpty());
    }
    setState(peerId, 'isFull', true);
}
export function processMessageForTranslation(peerId, mid) {
    return __awaiter(this, void 0, void 0, function* () {
        _createStore === null || _createStore === void 0 ? void 0 : _createStore();
        if (state[peerId] && state[peerId].messages[mid]) {
            return;
        }
        const message = apiManagerProxy.getMessageByPeer(peerId, mid);
        const text = message === null || message === void 0 ? void 0 : message.message;
        if (!text) {
            return;
        }
        const lang = yield detectLanguage(text);
        const isForeign = !myLanguages().has(lang);
        batch(() => {
            var _a;
            let previous = untrack(() => state[peerId]);
            if (!previous) {
                setState(peerId, previous = createEmpty());
            }
            else if (previous.messages[mid]) {
                return;
            }
            const newLanguageLength = ((_a = previous.languages[lang]) !== null && _a !== void 0 ? _a : 0) + 1;
            const newTotal = previous.total + 1;
            const newTotalForeign = previous.totalForeign + (isForeign ? 1 : 0);
            setState(peerId, 'messages', mid, lang);
            setState(peerId, 'languages', lang, newLanguageLength);
            setState(peerId, 'total', newTotal);
            if (isForeign)
                setState(peerId, 'totalForeign', newTotalForeign);
            const previousLanguage = previous.language;
            if ((previous.languages[previousLanguage] || 0) < newLanguageLength) {
                setState(peerId, 'language', lang);
            }
        });
    });
}
export default function usePeerLanguage(peerId, onlyIfForeign) {
    return createMemo(() => {
        const _peerId = peerId();
        if (!_peerId) {
            return;
        }
        _createStore === null || _createStore === void 0 ? void 0 : _createStore();
        const current = state[_peerId];
        if (current && current.total < MIN_TOTAL_PROCESSED_MESSAGES && !current.isFull) {
            return;
        }
        if (onlyIfForeign && current && (current.totalForeign / current.total) < MIN_FOREIGN_PERCENTAGE) {
            return;
        }
        return current === null || current === void 0 ? void 0 : current.language;
    });
}

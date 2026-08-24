var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import { modifyAckedPromise } from '@helpers/modifyAckedResult';
import usePeerTranslation from '@helpers/solid/usePeerTranslation';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import { createRoot, createSignal, createMemo, onCleanup, createEffect, untrack } from 'solid-js';
import rootScope from '@lib/rootScope';
import { processMessageForTranslation } from '@stores/peerLanguage';
import createMiddleware from '@helpers/solid/createMiddleware';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
const USE_OBSERVER = false;
export function TranslatableMessageTsx(props) {
    var _a, _b;
    const useObserver = USE_OBSERVER && props.observer && props.enabled === undefined;
    const [visible, setVisible] = createSignal(!useObserver);
    const wasVisible = createMemo((prev) => prev || visible());
    const [textWithEntities, setTextWithEntities] = createSignal();
    const translation = usePeerTranslation(props.peerId);
    const deferred = deferredPromise();
    let originalText = props.textWithEntities;
    let first = true, hadText = false;
    const dontShowOriginalFirst = props.enabled;
    const container = (_a = props.container) !== null && _a !== void 0 ? _a : document.createElement('span');
    container.classList.add('translatable-message');
    if (props.message) {
        processMessageForTranslation(props.peerId, props.message.mid);
        originalText = {
            _: 'textWithEntities',
            text: props.message.message,
            entities: props.message.totalEntities
        };
    }
    if ((_b = props.richTextOptions) === null || _b === void 0 ? void 0 : _b.loadPromises) {
        props.richTextOptions.loadPromises.push(deferred);
    }
    const translate = (lang, onlyCache) => {
        return modifyAckedPromise(rootScope.managers.acknowledged.appTranslationsManager.translateText(Object.assign(Object.assign({}, (props.message ? {
            peerId: props.message.peerId,
            mid: props.message.mid
        } : {
            text: props.textWithEntities
        })), { lang,
            onlyCache })));
    };
    const summarizeText = (lang) => {
        return modifyAckedPromise(rootScope.managers.acknowledged.appTranslationsManager.summarizeText({
            peerId: props.peerId,
            mid: props.message.mid,
            lang
        }));
    };
    const setOriginalText = (loading) => {
        setTextWithEntities(originalText);
        container.classList.toggle('text-loading', !!loading);
    };
    if (props.observer && props.observeElement && useObserver) {
        const onVisible = (entry) => {
            setVisible(entry.isIntersecting);
        };
        props.observer.observe(props.observeElement, onVisible);
        onCleanup(() => {
            props.observer.unobserve(props.observeElement, onVisible);
        });
    }
    createEffect(() => __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const middleware = createMiddleware().get();
        const _first = first;
        first = false;
        const summarizing = (_a = props.summarizing) === null || _a === void 0 ? void 0 : _a.call(props);
        // if the message is invisible and it's not the first time we're opening the chat
        if (!summarizing && ((!translation.enabled() && !props.enabled) || (!wasVisible() && !_first))) {
            setOriginalText();
            return;
        }
        const r = yield (summarizing ?
            summarizeText(translation.enabled() ? translation.language() : undefined) :
            translate(translation.language(), _first && useObserver));
        if (!middleware()) {
            return;
        }
        if (!r.cached) {
            if (!dontShowOriginalFirst && !untrack(textWithEntities)) {
                setOriginalText(true);
            }
            else {
                container.classList.add('text-loading');
            }
        }
        else if (!r.result) {
            setOriginalText();
            return;
        }
        try {
            const textWithEntities$ = yield r.result;
            if (!middleware()) {
                return;
            }
            if (!textWithEntities$) {
                setOriginalText();
                return;
            }
            setTextWithEntities(textWithEntities$);
        }
        catch (err) {
            if (!middleware()) {
                return;
            }
            setOriginalText();
            (_b = props.onError) === null || _b === void 0 ? void 0 : _b.call(props, err);
        }
    }));
    createEffect(() => {
        let r = textWithEntities();
        if (!r) {
            return;
        }
        if (props.onTextWithEntities) {
            r = props.onTextWithEntities(r);
        }
        if (originalText !== r || !props.message) {
            r = wrapTextWithEntities(r);
        }
        const middleware = createMiddleware().get();
        const loadPromises = [];
        let wrapped = wrapRichText(r.text, Object.assign(Object.assign({}, (props.richTextOptions || {})), { loadPromises, entities: r.entities }));
        Promise.all(loadPromises).then(() => {
            if (!middleware())
                return;
            const set = () => {
                if (!middleware())
                    return;
                deferred.resolve();
                if (props.onFragment) {
                    wrapped = props.onFragment(wrapped);
                }
                container.replaceChildren(wrapped);
                if (hadText || dontShowOriginalFirst)
                    container.classList.remove('text-loading');
                hadText = true;
            };
            if (hadText && props.onTranslation) {
                props.onTranslation(set);
                return;
            }
            set();
        });
    });
    return container;
}
export default function TranslatableMessage(props) {
    return createRoot((dispose) => {
        props.middleware.onDestroy(dispose);
        return TranslatableMessageTsx(props);
    });
}

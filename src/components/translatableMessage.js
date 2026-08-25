var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import {modifyAckedPromise} from '@helpers/modifyAckedResult';
import getPeerTranslation from '@hooks/usePeerTranslation';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import rootScope from '@lib/rootScope';
import {processMessageForTranslation} from '@stores/peerLanguage';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';

export function TranslatableMessageTsx(props) {
    var _a, _b;
    const translation = getPeerTranslation(props.peerId);
    const deferred = deferredPromise();
    const container = (_a = props.container) !== null && _a !== void 0 ? _a : document.createElement('span');
    const subscriptions = [];
    let requestRevision = 0;
    let originalText = props.textWithEntities;
    let hadText = false;
    const dontShowOriginalFirst = props.enabled;
    container.classList.add('translatable-message');
    if(props.message) {
        processMessageForTranslation(props.peerId, props.message.mid);
        originalText = {
            _: 'textWithEntities',
            text: props.message.message,
            entities: props.message.totalEntities
        };
    }
    if((_b = props.richTextOptions) === null || _b === void 0 ? void 0 : _b.loadPromises) {
        props.richTextOptions.loadPromises.push(deferred);
    }

    const renderText = (textWithEntities, loading = false, revision = requestRevision) => {
        if(!props.middleware() || revision !== requestRevision || !textWithEntities) return;
        let value = props.onTextWithEntities ? props.onTextWithEntities(textWithEntities) : textWithEntities;
        if(value !== originalText || !props.message) value = wrapTextWithEntities(value);
        const loadPromises = [];
        let wrapped = wrapRichText(value.text, Object.assign(Object.assign({}, props.richTextOptions || {}), {
            loadPromises,
            entities: value.entities
        }));
        Promise.all(loadPromises).then(() => {
            if(!props.middleware() || revision !== requestRevision) return;
            const set = () => {
                if(!props.middleware() || revision !== requestRevision) return;
                deferred.resolve();
                if(props.onFragment) wrapped = props.onFragment(wrapped);
                container.replaceChildren(wrapped);
                container.classList.toggle('text-loading', loading);
                hadText = true;
            };
            if(hadText && props.onTranslation) props.onTranslation(set);
            else set();
        });
    };
    const setOriginalText = (loading = false, revision = requestRevision) => {
        renderText(originalText, loading, revision);
    };
    const translate = (lang, onlyCache) => modifyAckedPromise(rootScope.managers.acknowledged.appTranslationsManager.translateText(Object.assign(Object.assign({}, props.message ? {
        peerId: props.message.peerId,
        mid: props.message.mid
    } : {
        text: props.textWithEntities
    }), {lang, onlyCache})));
    const summarize = lang => modifyAckedPromise(rootScope.managers.acknowledged.appTranslationsManager.summarizeText({
        peerId: props.peerId,
        mid: props.message.mid,
        lang
    }));
    const refresh = () => __awaiter(this, void 0, void 0, function* () {
        const revision = ++requestRevision;
        const summarizing = !!props.summarizing?.();
        if(!summarizing && ((!translation.enabled() && !props.enabled))) {
            setOriginalText(false, revision);
            return;
        }
        const result = yield (summarizing ? summarize(translation.enabled() ? translation.language() : undefined) : translate(translation.language(), false));
        if(!props.middleware() || revision !== requestRevision) return;
        if(!result.cached) {
            if(!dontShowOriginalFirst && !hadText) setOriginalText(true, revision);
            else container.classList.add('text-loading');
        }
        else if(!result.result) {
            setOriginalText(false, revision);
            return;
        }
        try {
            const translated = yield result.result;
            if(!props.middleware() || revision !== requestRevision) return;
            if(!translated) {
                setOriginalText(false, revision);
                return;
            }
            renderText(translated, false, revision);
        }
        catch(error) {
            if(!props.middleware() || revision !== requestRevision) return;
            setOriginalText(false, revision);
            props.onError?.(error);
        }
    });

    subscriptions.push(translation.subscribe(refresh));
    if(props.summarizing?.subscribe) subscriptions.push(props.summarizing.subscribe(refresh));
    props.middleware.onDestroy(() => {
        requestRevision++;
        subscriptions.forEach(unsubscribe => unsubscribe());
    });
    void refresh();
    return container;
}

export default function TranslatableMessage(props) {
    return TranslatableMessageTsx(props);
}

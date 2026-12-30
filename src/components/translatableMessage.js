import deferredPromise from '@helpers/cancellablePromise';
import {readSwrThenFetch} from '@helpers/fromLocalThenFetch';
import {summarizedTextStore, translatedTextStore} from '@stores/uiQueries';
import getPeerTranslation from '@hooks/usePeerTranslation';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import rootScope from '@lib/rootScope';
import {processMessageForTranslation} from '@stores/peerLanguage';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import isLocalMessage from '@appManagers/utils/messages/isLocalMessage';

export function TranslatableMessageTsx(props) {
    var _a, _b;
    const translation = getPeerTranslation(props.peerId);
    const deferred = deferredPromise();
    const container = (_a = props.container) !== null && _a !== void 0 ? _a : document.createElement('span');
    const subscriptions = [];
    let requestRevision = 0;
    let currentMessage = props.message;
    let originalText = props.textWithEntities;
    let hadText = false;
    const dontShowOriginalFirst = props.enabled;
    container.classList.add('translatable-message');
    if(currentMessage) {
        processMessageForTranslation(props.peerId, currentMessage.mid);
        originalText = {
            _: 'textWithEntities',
            text: currentMessage.message,
            entities: currentMessage.totalEntities
        };
    }
    if((_b = props.richTextOptions) === null || _b === void 0 ? void 0 : _b.loadPromises) {
        props.richTextOptions.loadPromises.push(deferred);
    }

    const renderText = (textWithEntities, loading = false, revision = requestRevision) => {
        if(!props.middleware() || revision !== requestRevision || !textWithEntities) return;
        let value = props.onTextWithEntities ? props.onTextWithEntities(textWithEntities) : textWithEntities;
        if(value !== originalText || !currentMessage) value = wrapTextWithEntities(value);
        const loadPromises = [];
        let wrapped = wrapRichText(value.text, Object.assign(Object.assign({}, props.richTextOptions || {}), {
            loadPromises,
            entities: value.entities
        }));
        const applyWrapped = () => {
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
        };
        if(!loadPromises.length) {
            applyWrapped();
        } else {
            Promise.all(loadPromises).then(applyWrapped);
        }
    };
    const setOriginalText = (loading = false, revision = requestRevision) => {
        renderText(originalText, loading, revision);
    };
    const translate = (lang, onlyCache) => {
        const args = Object.assign(Object.assign({}, currentMessage ? {
            peerId: currentMessage.peerId,
            mid: currentMessage.mid
        } : {
            text: props.textWithEntities
        }), {lang, onlyCache});
        if(onlyCache) {
            const cached = translatedTextStore.getCached(args);
            return Promise.resolve({cached: cached !== undefined, result: Promise.resolve(cached)});
        }
        return Promise.resolve(readSwrThenFetch(translatedTextStore, args));
    };
    const summarize = (lang) => Promise.resolve(readSwrThenFetch(summarizedTextStore, {
        peerId: props.peerId,
        mid: currentMessage.mid,
        lang
    }));
    const refresh = async() => {
        const revision = ++requestRevision;
        const summarizing = !!props.summarizing?.();
        if(
            (!summarizing && ((!translation.enabled() && !props.enabled))) ||
            // * a message on its way has no id on the server yet: its temporary one names the message before it
            (currentMessage && isLocalMessage(currentMessage))
        ) {
            setOriginalText(false, revision);
            return;
        }
        const result = await (summarizing ? summarize(translation.enabled() ? translation.language() : undefined) : translate(translation.language(), false));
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
            const translated = await result.result;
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
    };

    container.updateMessage = (nextMessage) => {
        if(!props.middleware() || !nextMessage) {
            return;
        }
        currentMessage = nextMessage;
        processMessageForTranslation(props.peerId, currentMessage.mid);
        originalText = {
            _: 'textWithEntities',
            text: currentMessage.message,
            entities: currentMessage.totalEntities
        };
        void refresh();
    };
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

var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import setInnerHTML from '@helpers/dom/setInnerHTML';
import getMediaDurationFromMessage from '@appManagers/utils/messages/getMediaDurationFromMessage';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import TranslatableMessage from '@components/translatableMessage';
import wrapDocument from '@components/wrappers/document';
export default function wrapGroupedDocuments(_a) {
    return __awaiter(this, arguments, void 0, function* ({ albumMustBeRenderedFull, middleware, message, bubble, messageDiv, chat, loadPromises, autoDownloadSize, lazyLoadQueue, searchContext, useSearch, sizeType, managers, fontWeight, fontSize, richTextFragment, richTextOptions, canTranscribeVoice, translatableParams, factCheckBox, isOut }) {
        let nameContainer;
        const { peerId } = message;
        const mids = albumMustBeRenderedFull ? yield chat.getMidsByMid(message.peerId, message.mid) : [message.mid];
        /* if(isPending) {
          mids.reverse();
        } */
        const promises = mids.map((mid, idx, arr) => __awaiter(this, void 0, void 0, function* () {
            const message = chat.getMessageByPeer(peerId, mid);
            const div = yield wrapDocument({
                message,
                middleware,
                loadPromises,
                autoDownloadSize,
                lazyLoadQueue,
                searchContext,
                sizeType,
                managers,
                fontWeight,
                fontSize,
                canTranscribeVoice,
                isOut
            });
            const container = document.createElement('div');
            container.classList.add('document-container');
            container.dataset.mid = '' + mid;
            container.dataset.peerId = '' + message.peerId;
            const wrapper = document.createElement('div');
            wrapper.classList.add('document-wrapper');
            const isFirst = idx === 0;
            const isLast = idx === (arr.length - 1);
            if (isFirst)
                container.classList.add('is-first');
            if (isLast)
                container.classList.add('is-last');
            // if(!(isFirst && isLast)) container.classList.add('has-sibling');
            let messageDiv;
            if (message.message || (isLast && factCheckBox)) {
                messageDiv = document.createElement('div');
                messageDiv.classList.add('document-message');
            }
            if (message.message) {
                let fragment = richTextFragment;
                if (!fragment) {
                    if (translatableParams) {
                        fragment = TranslatableMessage(Object.assign(Object.assign({}, translatableParams), { message, richTextOptions: Object.assign(Object.assign({}, translatableParams.richTextOptions), { maxMediaTimestamp: getMediaDurationFromMessage(message) }) }));
                    }
                    else {
                        fragment = wrapRichText(message.message, Object.assign(Object.assign({}, richTextOptions), { entities: message.totalEntities, maxMediaTimestamp: getMediaDurationFromMessage(message) }));
                    }
                }
                setInnerHTML(messageDiv, fragment);
            }
            if (factCheckBox && messageDiv && isLast) {
                messageDiv.append(factCheckBox);
            }
            if (mids.length > 1) {
                const selection = document.createElement('div');
                selection.classList.add('document-selection');
                container.append(selection);
                container.classList.add('grouped-item');
                if (idx === 0) {
                    nameContainer = wrapper;
                }
            }
            wrapper.append(...[div, messageDiv].filter(Boolean));
            container.append(wrapper);
            return container;
        }));
        const containers = yield Promise.all(promises);
        messageDiv.append(...containers);
        if (mids.length > 1) {
            bubble.classList.add('is-multiple-documents', 'is-grouped');
        }
        return nameContainer;
    });
}

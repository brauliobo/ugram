import setInnerHTML from '@helpers/dom/setInnerHTML';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import TranslatableMessage from '@components/translatableMessage';
import wrapDocument from '@components/wrappers/document';
import backend from '@backend';
export default async function wrapGroupedDocuments({ albumMustBeRenderedFull, middleware, message, bubble, messageDiv, chat, loadPromises, autoDownloadSize, lazyLoadQueue, searchContext, useSearch, sizeType, fontWeight, fontSize, richTextFragment, richTextOptions, canTranscribeVoice, translatableParams, factCheckBox, isOut }) {
        let nameContainer;
        const { peerId } = message;
        const mids = albumMustBeRenderedFull ? await chat.getMidsByMid(message.peerId, backend.model.message.id(message)) : [backend.model.message.id(message)];
        /* if(isPending) {
          mids.reverse();
        } */
        const promises = mids.map(async(mid, idx, arr) => {
            const message = chat.getMessageByPeer(peerId, mid);
            const div = await wrapDocument({
                message,
                middleware,
                loadPromises,
                autoDownloadSize,
                lazyLoadQueue,
                searchContext,
                sizeType,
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
            if (backend.model.message.text(message) || (isLast && factCheckBox)) {
                messageDiv = document.createElement('div');
                messageDiv.classList.add('document-message');
            }
            if (backend.model.message.text(message)) {
                let fragment = richTextFragment;
                if (!fragment) {
                    if (translatableParams) {
                        fragment = TranslatableMessage(Object.assign(Object.assign({}, translatableParams), { message, richTextOptions: Object.assign(Object.assign({}, translatableParams.richTextOptions), { maxMediaTimestamp: backend.model.message.mediaDuration(message) }) }));
                    }
                    else {
                        fragment = wrapRichText(backend.model.message.text(message), Object.assign(Object.assign({}, richTextOptions), { entities: message.totalEntities, maxMediaTimestamp: backend.model.message.mediaDuration(message) }));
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
        });
        const containers = await Promise.all(promises);
        messageDiv.append(...containers);
        if (mids.length > 1) {
            bubble.classList.add('is-multiple-documents', 'is-grouped');
        }
        return nameContainer;
    }

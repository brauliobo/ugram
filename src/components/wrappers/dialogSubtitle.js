import Icon from '@components/icon';
import defaultWrapMessageForReply from '@components/wrappers/messageForReply';
import defaultWrapPeerTitle from '@components/wrappers/peerTitle';
import { i18n } from '@lib/langPack';
import backend from '@backend';
import {ReplyHeaderKind} from '@backend/model';
const PLAIN_ASCII_SUBTITLE_RE = /^[\x20-\x7e\u00a0-\u024f]*$/;

export default async function renderDialogSubtitleParts(options) {
        var _a, _b;
        const { peerId, isSaved, lastMessage, draftMessage, noForwardIcon, middleware, textColor } = options;
        if(
            !draftMessage &&
            lastMessage &&
            !options.prependPeerId &&
            !options.mediaParts?.length &&
            !peerId.isAnyChat() &&
            backend.model.message.isRegular(lastMessage) &&
            !lastMessage.media &&
            !lastMessage.fwdFromId &&
            !backend.model.message.replyHeaderKind(lastMessage) &&
            !lastMessage.totalEntities?.length &&
            !lastMessage.entities?.length &&
            typeof lastMessage.message === 'string' &&
            PLAIN_ASCII_SUBTITLE_RE.test(lastMessage.message)
        ) {
            const span = document.createElement('span');
            span.classList.add('dialog-subtitle-span', 'dialog-subtitle-span-overflow', 'dialog-subtitle-span-last');
            span.dir = 'auto';
            span.textContent = lastMessage.message.replace(/\r?\n/g, ' ');
            return [span];
        }
        const wrapMessageForReply = options.messageRenderer || defaultWrapMessageForReply;
        const wrapPeerTitle = options.peerTitleRenderer || defaultWrapPeerTitle;
        const willPrepend = [];
        let icon;
        if (draftMessage) {
        }
        else if (backend.model.message.isRegular(lastMessage) &&
            lastMessage.fwdFromId &&
            !isSaved &&
            !noForwardIcon) {
            icon = 'forward_filled';
        }
        else if (backend.model.message.isRegular(lastMessage) &&
            backend.model.message.replyHeaderKind(lastMessage) === ReplyHeaderKind.STORY) {
            icon = 'storyreply';
        }
        if (icon) {
            willPrepend.push(Icon(icon, 'dialog-subtitle-ico', 'dialog-subtitle-ico-' + icon));
        }
        if ((_b = options.mediaParts) === null || _b === void 0 ? void 0 : _b.length) {
            willPrepend.push(...options.mediaParts);
        }
        if (draftMessage) {
            const span = document.createElement('span');
            span.classList.add('danger');
            span.append(i18n('Draft'), ': ');
            willPrepend.unshift(span);
        }
        else if (lastMessage &&
            peerId.isAnyChat() &&
            peerId !== backend.model.message.senderPeerId(lastMessage) &&
            backend.model.message.isRegular(lastMessage)) {
            const span = document.createElement('span');
            span.classList.add('primary-text');
            if (backend.model.message.senderPeerId(lastMessage) === backend.session.peekMyId()) {
                span.append(i18n('FromYou'));
                willPrepend.unshift(span);
            }
            else {
                const title = Promise.resolve()
                    .then(() => {
                    return middleware(wrapPeerTitle({
                        peerId: backend.model.message.senderPeerId(lastMessage),
                        onlyFirstName: true
                    }));
                })
                    .then((element) => {
                    span.prepend(element);
                    return span;
                });
                willPrepend.unshift(title);
            }
            span.append(': ');
        }
        if (options.prependPeerId) {
            const span = document.createElement('span');
            span.classList.add('primary-text');
            const title = Promise.resolve()
                .then(() => {
                return middleware(wrapPeerTitle({
                    peerId: options.prependPeerId,
                    dialog: true
                }));
            })
                .then((element) => {
                span.prepend(element);
                return span;
            });
            span.append(': ');
            willPrepend.unshift(title);
        }
        const wrapOptions = { textColor };
        let fragment;
        let wrapResult;
        if (draftMessage) {
            wrapResult = wrapMessageForReply({...wrapOptions, message: draftMessage, text: draftMessage.message});
        }
        else if (lastMessage) {
            wrapResult = wrapMessageForReply(Object.assign(Object.assign({}, wrapOptions), { message: lastMessage, withoutMediaType: options.withoutMediaType }));
        }
        else {
            fragment = document.createDocumentFragment();
        }
        if (wrapResult) {
            fragment = await middleware(wrapResult);
        }
        const resolvedPrepend = willPrepend.length ?
            await middleware(Promise.all(willPrepend)) :
            [];
        return [...resolvedPrepend, fragment].map((part, idx, parts) => {
            const span = document.createElement('span');
            span.classList.add('dialog-subtitle-span', 'dialog-subtitle-span-overflow');
            if (idx === parts.length - 1) {
                span.classList.add('dialog-subtitle-span-last');
                span.dir = 'auto';
            }
            span.append(part);
            return span;
        });
    }

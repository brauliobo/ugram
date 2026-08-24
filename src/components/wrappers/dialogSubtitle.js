var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import Icon from '@components/icon';
import rootScope from '@lib/rootScope';
import { i18n } from '@lib/langPack';
export default function renderDialogSubtitleParts(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const { peerId, isSaved, lastMessage, draftMessage, noForwardIcon, middleware, textColor } = options;
        const wrapMessageForReply = options.messageRenderer ||
            (yield import('@components/wrappers/messageForReply')).default;
        const willPrepend = [];
        let icon;
        if (draftMessage) {
        }
        else if ((lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage._) === 'message' &&
            lastMessage.fwdFromId &&
            !isSaved &&
            !noForwardIcon) {
            icon = 'forward_filled';
        }
        else if ((lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage._) === 'message' &&
            ((_a = lastMessage.reply_to) === null || _a === void 0 ? void 0 : _a._) === 'messageReplyStoryHeader') {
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
            peerId !== lastMessage.fromId &&
            lastMessage._ === 'message') {
            const span = document.createElement('span');
            span.classList.add('primary-text');
            if (lastMessage.fromId === rootScope.myId) {
                span.append(i18n('FromYou'));
                willPrepend.unshift(span);
            }
            else {
                const title = Promise.resolve(options.peerTitleRenderer)
                    .then((wrapPeerTitle) => __awaiter(this, void 0, void 0, function* () {
                    return wrapPeerTitle ||
                        (yield import('@components/wrappers/peerTitle')).default;
                }))
                    .then((wrapPeerTitle) => {
                    return middleware(wrapPeerTitle({
                        peerId: lastMessage.fromId,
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
            const title = Promise.resolve(options.peerTitleRenderer)
                .then((wrapPeerTitle) => __awaiter(this, void 0, void 0, function* () {
                return wrapPeerTitle ||
                    (yield import('@components/wrappers/peerTitle')).default;
            }))
                .then((wrapPeerTitle) => {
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
            wrapResult = wrapMessageForReply(Object.assign(Object.assign({}, wrapOptions), { message: draftMessage }));
        }
        else if (lastMessage) {
            wrapResult = wrapMessageForReply(Object.assign(Object.assign({}, wrapOptions), { message: lastMessage, withoutMediaType: options.withoutMediaType }));
        }
        else {
            fragment = document.createDocumentFragment();
        }
        if (wrapResult) {
            fragment = yield middleware(wrapResult);
        }
        const resolvedPrepend = willPrepend.length ?
            yield middleware(Promise.all(willPrepend)) :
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
    });
}

import rootScope from '@lib/rootScope';
import { i18n } from '@lib/langPack';
import replaceContent from '@helpers/dom/replaceContent';
import { HIDDEN_PEER_ID, NULL_PEER_ID } from '@appManagers/constants';
import limitSymbols from '@helpers/string/limitSymbols';
import setInnerHTML, { setDirection } from '@helpers/dom/setInnerHTML';
import safeAssign from '@helpers/object/safeAssign';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import generateTitleIcons from '@components/generateTitleIcons';
import { wrapTopicIcon } from '@components/wrappers/messageActionTextNewUnsafe';
import lottieLoader from '@lib/lottie/lottieLoader';
import apiManagerProxy from '@lib/apiManagerProxy';
const weakMap = new WeakMap();
const pendingPeerTitles = new Set();
let pendingPeerTitlesRaf = 0;

function flushPendingPeerTitles(updatedPeerId) {
    if(!pendingPeerTitles.size) {
        return;
    }
    for(const peerTitle of Array.from(pendingPeerTitles)) {
        if(!peerTitle.element?.isConnected) {
            pendingPeerTitles.delete(peerTitle);
            continue;
        }
        const targetPeerId = peerTitle.options?.peerId;
        if(!targetPeerId || (updatedPeerId !== undefined && targetPeerId !== updatedPeerId)) {
            continue;
        }
        if(apiManagerProxy.getPeer(targetPeerId)) {
            pendingPeerTitles.delete(peerTitle);
            void peerTitle.update();
        }
    }
}

rootScope.addEventListener('peer_cache_update', (peerId) => {
    if(!pendingPeerTitles.size) {
        return;
    }
    if(peerId !== undefined) {
        flushPendingPeerTitles(peerId);
        return;
    }
    if(pendingPeerTitlesRaf) {
        return;
    }
    pendingPeerTitlesRaf = typeof requestAnimationFrame === 'function' ?
        requestAnimationFrame(() => {
            pendingPeerTitlesRaf = 0;
            flushPendingPeerTitles();
        }) :
        setTimeout(() => {
            pendingPeerTitlesRaf = 0;
            flushPendingPeerTitles();
        }, 0);
});
rootScope.addEventListener('peer_title_edit', ({ peerId, threadId }) => {
    let query = `.peer-title[data-peer-id="${peerId}"]`;
    if (threadId) {
        query += `[data-thread-id="${threadId}"]`;
    }
    const elements = Array.from(document.querySelectorAll(query));
    elements.forEach((element) => {
        const peerTitle = weakMap.get(element);
        peerTitle === null || peerTitle === void 0 ? void 0 : peerTitle.update();
    });
});
rootScope.addEventListener('botforum_pending_topic_created', ({ peerId, tempId, newId }) => {
    if (!newId)
        return;
    const query = `.peer-title[data-peer-id="${peerId}"][data-thread-id="${tempId}"]`;
    const elements = Array.from(document.querySelectorAll(query));
    elements.forEach((element) => {
        const peerTitle = weakMap.get(element);
        peerTitle === null || peerTitle === void 0 ? void 0 : peerTitle.update(Object.assign(Object.assign({}, peerTitle.options), { threadId: newId }));
    });
});
export default class PeerTitle {
    constructor(options) {
        this.element = document.createElement('span');
        this.element.classList.add('peer-title');
        setDirection(this.element);
        this.options = {};
        if (options) {
            this.update(options);
        }
        weakMap.set(this.element, this);
    }
    setOptions(options) {
        if (!options) {
            return;
        }
        safeAssign(this.options, options);
        for (const i in options) {
            // @ts-ignore
            const value = options[i];
            if (typeof (value) !== 'object' && typeof (value) !== 'function') {
                // @ts-ignore
                this.element.dataset[i] = value ? '' + (typeof (value) === 'boolean' ? +value : value) : '0';
            }
        }
    }
    setHasInner(hasInner) {
        if (this.hasInner !== hasInner) {
            this.hasInner = hasInner;
            this.element.classList.toggle('with-icons', hasInner);
        }
    }
    async update(options) {
            var _a, _b, _c, _d, _e;
            var _f;
            this.setOptions(options);
            let fromName = this.options.fromName;
            if (fromName !== undefined) {
                if (this.options.limitSymbols !== undefined) {
                    fromName = limitSymbols(fromName, this.options.limitSymbols, this.options.limitSymbols);
                }
                setInnerHTML(this.element, wrapEmojiText(fromName));
                return;
            }
            (_a = (_f = this.options).peerId) !== null && _a !== void 0 ? _a : (_f.peerId = NULL_PEER_ID);
            let hasInner;
            let { peerId, threadId } = this.options;
            if (this.options.asAllChats === 'topics') {
                const title = i18n('AllMessages');
                const inner = document.createElement('span');
                inner.classList.add('peer-title-inner');
                hasInner = true;
                setInnerHTML(inner, title);
                const fragment = document.createDocumentFragment();
                const emojiText = document.createElement('span');
                /* !IS_EMOJI_SUPPORTED && */ emojiText.classList.add('emoji-topic-icon');
                emojiText.append(wrapEmojiText('💬'));
                fragment.append(emojiText, inner);
                setInnerHTML(this.element, fragment);
            }
            else if (this.options.asAllChats === 'monoforum') {
                const element = i18n('AllChats');
                replaceContent(this.element, element);
            }
            else if (peerId === rootScope.myId && this.options.dialog) {
                let element;
                if (this.options.meAsNotes) {
                    element = i18n(this.options.onlyFirstName ? 'MyNotesShort' : 'MyNotes');
                }
                else {
                    element = i18n(this.options.onlyFirstName ? 'Saved' : 'SavedMessages');
                }
                replaceContent(this.element, element);
            }
            else if (peerId === HIDDEN_PEER_ID) {
                replaceContent(this.element, i18n(this.options.onlyFirstName ? 'AuthorHiddenShort' : 'AuthorHidden'));
            }
            else {
                if (threadId) {
                    const [topic, isForum, isBotforum, isMonoforum] = await Promise.all([
                        rootScope.managers.dialogsStorage.getForumTopic(peerId, threadId),
                        rootScope.managers.appPeersManager.isForum(peerId),
                        rootScope.managers.appPeersManager.isBotforum(peerId),
                        rootScope.managers.appPeersManager.isMonoforum(peerId)
                    ]);
                    // * fix monoforum
                    if (isMonoforum) {
                        peerId = threadId;
                        threadId = undefined;
                    }
                    else if (!topic && (isForum || isBotforum)) {
                        rootScope.managers.dialogsStorage.getForumTopicById(peerId, threadId).then((forumTopic) => {
                            if (!forumTopic && this.options.threadId === threadId) {
                                this.options.threadId = undefined;
                                this.update({ threadId: undefined });
                                return;
                            }
                            this.update();
                        }, () => {
                            if (this.options.threadId === threadId) {
                                this.options.threadId = undefined;
                                this.update({ threadId: undefined });
                            }
                        });
                        setInnerHTML(this.element, i18n('Loading'));
                        this.setHasInner(false);
                        return;
                    }
                }
                const getTopicIconPromise = threadId && this.options.withIcons ?
                    rootScope.managers.dialogsStorage.getForumTopic(peerId, threadId).then((topic) => { var _a; return wrapTopicIcon(Object.assign(Object.assign({}, ((_a = this.options.wrapOptions) !== null && _a !== void 0 ? _a : {})), { topic })); }) :
                    undefined;
                if(!threadId && peerId && !apiManagerProxy.getPeer(peerId)) {
                    pendingPeerTitles.add(this);
                } else {
                    pendingPeerTitles.delete(this);
                }
                const [title, icons, topicIcon] = await Promise.all([
                    getPeerTitle(Object.assign(Object.assign({}, this.options), { peerId,
                        threadId })),
                    (this.options.withIcons && generateTitleIcons({ peerId, clickableEmojiStatus: this.options.clickableEmojiStatus, wrapOptions: Object.assign(Object.assign({}, this.options.wrapOptions), { textColor: this.options.iconsColor || ((_b = this.options.wrapOptions) === null || _b === void 0 ? void 0 : _b.textColor) }) })) ||
                        (this.options.withPremiumIcon && generateTitleIcons({ peerId, wrapOptions: Object.assign(Object.assign({}, this.options.wrapOptions), { textColor: this.options.iconsColor || ((_c = this.options.wrapOptions) === null || _c === void 0 ? void 0 : _c.textColor) }), noVerifiedIcon: true, noFakeIcon: true })),
                    getTopicIconPromise
                ]);
                const createInnerTitleSpan = () => {
                    const inner = document.createElement('span');
                    inner.classList.add('peer-title-inner');
                    hasInner = true;
                    setInnerHTML(inner, title);
                    return inner;
                };
                const setElementContent = (nodes) => {
                    const fragment = document.createDocumentFragment();
                    fragment.append(...nodes);
                    setInnerHTML(this.element, fragment);
                };
                if (topicIcon) {
                    setElementContent([topicIcon, createInnerTitleSpan()].filter(Boolean));
                }
                else if (((_d = icons === null || icons === void 0 ? void 0 : icons.elements) === null || _d === void 0 ? void 0 : _d.length) || (icons === null || icons === void 0 ? void 0 : icons.botVerification)) {
                    setElementContent([
                        icons.botVerification, topicIcon, createInnerTitleSpan(), ...((_e = icons.elements) !== null && _e !== void 0 ? _e : [])
                    ].filter(Boolean));
                }
                else {
                    setInnerHTML(this.element, title);
                }
            }
            this.setHasInner(hasInner);
    }
}
export function changeTitleEmojiColor(element, color) {
    const elements = element.querySelectorAll('.emoji-status-text-color');
    elements.forEach((emojiStatus) => {
        const player = emojiStatus && lottieLoader.getAnimation(emojiStatus);
        if (player) {
            player.setColor(color, true);
        }
    });
}

import {getTargetActionPrefs, saveTargetActionPrefs} from '@helpers/perTargetActionPrefs';

export function shouldOpenForumTopicSelector(options) {
    return !!options.useTopics && (options.isForum ||
        options.isBotforum ||
        options.isMonoforum);
}
export function getForwardUseTopics(noTopics) {
    return noTopics !== true;
}
export function updateForwardSelection(selected, item, adding) {
    const next = selected.filter((selectedItem) => {
        if (selectedItem.key === item.key) {
            return false;
        }
        if (!adding && selectedItem.peerId === item.peerId) {
            return false;
        }
        if (adding && item.threadId !== undefined && selectedItem.peerId === item.peerId) {
            return false;
        }
        return true;
    });
    if (adding) {
        next.push(item);
    }
    return next;
}
export function getForwardSelectionPeerIds(selected) {
    return [...new Set(selected.map(({ peerId }) => peerId))];
}
export function getForwardForumParentPeerIds(keys) {
    return [...new Set(keys.map((key) => Number(('' + key).split('_')[0])))];
}
export function getForwardFooterMode(options) {
    if (options.canCopyLink && !options.hasSelection && !options.hasMessage) {
        return 'copy-link';
    }
    if (options.hasSelection || options.hasMessage) {
        return 'send';
    }
    return 'hidden';
}
export function createForwardFooterController(options) {
    const listeners = new Set();
    let inputField;
    let messageLength = 0;
    let selectedPeerIds = [];
    const defaultDropCaptions = Boolean(options.initialDropCaptions);
    const defaultDropAuthor = Boolean(options.initialDropAuthor) || defaultDropCaptions;
    let dropCaptions = defaultDropCaptions;
    let dropAuthor = defaultDropAuthor;
    let userCustomizedForwardOptions = false;
    const hasCaptions = options.hasCaptions !== false;
    const showForwardOptions = options.showForwardOptions !== false;
    const persistPrefs = (peerIds = selectedPeerIds) => {
        if(!showForwardOptions || !peerIds.length) {
            return;
        }
        saveTargetActionPrefs('forward', peerIds, {
            dropAuthor,
            dropCaptions
        }, {storage: options.storage});
    };
    const getSnapshot = () => {
        const messageCount = options.messageCount + (messageLength ? Math.max(1, Math.ceil(messageLength / options.maxMessageLength)) : 0);
        const starsAmountByPeer = options.getStarsAmountByPeer();
        const totalStars = starsAmountByPeer ? selectedPeerIds.reduce((sum, peerId) => {
            return sum + (starsAmountByPeer.get(peerId) || 0) * messageCount;
        }, 0) : 0;
        return {
            canCopyLink: Boolean(options.canCopyLink),
            dropAuthor,
            dropCaptions,
            hasCaptions,
            hasMessage: !!messageLength,
            mode: getForwardFooterMode({
                canCopyLink: options.canCopyLink,
                hasSelection: !!selectedPeerIds.length,
                hasMessage: !!messageLength
            }),
            selectedCount: selectedPeerIds.length,
            showForwardOptions,
            totalStars
        };
    };
    const notify = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    return {
        copyLink: options.copyLink,
        getForwardParams: () => ({
            ...(dropAuthor ? {dropAuthor: true} : {}),
            ...(dropCaptions ? {dropCaptions: true} : {})
        }),
        getInputField: () => inputField,
        getSnapshot,
        persistForwardPrefs: persistPrefs,
        send: options.send,
        setDropAuthor(value) {
            userCustomizedForwardOptions = true;
            dropAuthor = Boolean(value);
            if(!dropAuthor) {
                dropCaptions = false;
            }
            persistPrefs();
            notify();
        },
        setDropCaptions(value) {
            userCustomizedForwardOptions = true;
            dropCaptions = Boolean(value);
            if(dropCaptions) {
                dropAuthor = true;
            }
            persistPrefs();
            notify();
        },
        setInputField(value) {
            inputField = value;
        },
        setMessageLength(value) {
            messageLength = value;
            notify();
        },
        setSelectedPeerIds(value) {
            selectedPeerIds = value.slice();
            if(showForwardOptions && !userCustomizedForwardOptions) {
                if(selectedPeerIds.length) {
                    const saved = getTargetActionPrefs('forward', selectedPeerIds, {storage: options.storage});
                    if(saved) {
                        dropCaptions = Boolean(saved.dropCaptions);
                        dropAuthor = Boolean(saved.dropAuthor) || dropCaptions;
                    } else {
                        dropCaptions = defaultDropCaptions;
                        dropAuthor = defaultDropAuthor;
                    }
                } else {
                    dropCaptions = defaultDropCaptions;
                    dropAuthor = defaultDropAuthor;
                }
            }
            notify();
        },
        setSendButton: options.setSendButton,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        updateStars: notify
    };
}
export function createForwardShareSelectionController(options) {
    const useTopics = options.useTopics !== false;
    const recipients = options.recipients || [];
    const topicsByPeerId = options.topicsByPeerId || {};
    let activeForumPeerId;
    let selected = [];
    let sending = false;
    let closed = false;
    const findRecipient = (peerId) => recipients.find((recipient) => recipient.peerId === peerId);
    const getSnapshot = () => ({
        activeForumPeerId,
        closed,
        recipients,
        selected: selected.map((item) => Object.assign({}, item)),
        sending,
        topics: activeForumPeerId === undefined ? [] : topicsByPeerId[activeForumPeerId] || [],
        view: activeForumPeerId === undefined ? 'recipients' : 'topics'
    });
    const notify = () => {
        var _a;
        (_a = options.onChange) === null || _a === void 0 ? void 0 : _a.call(options, getSnapshot());
    };
    const toggle = (item) => {
        const adding = !selected.some(({key}) => key === item.key);
        selected = updateForwardSelection(selected, item, adding);
        notify();
    };
    return {
        activateRecipient(peerId) {
            const recipient = findRecipient(peerId);
            if(!recipient) {
                throw new Error(`Unknown forward recipient: ${peerId}`);
            }
            if(shouldOpenForumTopicSelector({
                useTopics,
                isForum: !!recipient.isForum,
                isBotforum: !!recipient.isBotforum,
                isMonoforum: !!recipient.isMonoforum
            })) {
                activeForumPeerId = peerId;
                notify();
                return;
            }
            toggle({key: `${peerId}`, peerId});
        },
        activateTopic(threadId) {
            if(activeForumPeerId === undefined) {
                throw new Error('A forum must be active before selecting a topic');
            }
            const topics = topicsByPeerId[activeForumPeerId] || [];
            if(!topics.some((topic) => topic.threadId === threadId)) {
                throw new Error(`Unknown forum topic: ${threadId}`);
            }
            toggle({
                key: `${activeForumPeerId}_${threadId}`,
                peerId: activeForumPeerId,
                threadId
            });
        },
        back() {
            activeForumPeerId = undefined;
            notify();
        },
        getSnapshot,
        async send() {
            if(sending || !selected.length) {
                return;
            }
            sending = true;
            notify();
            const payload = selected.map((item) => Object.assign({}, item));
            await options.onSend(payload);
            closed = true;
            sending = false;
            notify();
            options.onClose();
            return payload;
        }
    };
}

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
function getForwardFooterMode(options) {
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

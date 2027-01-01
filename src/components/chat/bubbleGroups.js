import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import { SERVICE_AS_REGULAR, STICKY_OFFSET } from '@components/chat/bubbles';
import forEachReverse from '@helpers/array/forEachReverse';
import partition from '@helpers/array/partition';
import { avatarNew } from '@components/avatarNew';
import { ChatType } from './chatType';
import { getGuestChatViaFromId, getMid, getTimelineDate, isMessage, isMessageForVerificationBot } from '@components/chat/utils';
import { canHaveSuggestedPostReplyMarkup } from '@components/chat/bubbleParts/suggestedPostReplyMarkup';
import ChatThreadSeparator from '@components/chat/bubbleParts/chatThreadSeparator';
import compareBubbleTimelineMessages from '@components/chat/compareBubbleTimelineMessages';
import filterReplyMarkupRows from '@components/chat/bubbleParts/filterReplyMarkupRows';
import {i18n} from '@lib/langPack';
import {configureConversationSenderAvatar} from '@components/chat/userProfileRouting';
import backend from '@backend';
import {KeyboardMarkupKind, MessageKind, SpecialPeerKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';
function insertSomething(to, what, sortKey, reverse, compare) {
    if (!sortKey) {
        indexOfAndSplice(to, what);
        return (reverse ? to.push(what) : to.unshift(what)) - 1;
    }
    else if (compare) {
        indexOfAndSplice(to, what);
        let left = 0;
        let right = to.length;
        while (left < right) {
            const middle = (left + right) >> 1;
            if (compare(what, to[middle]) > 0) {
                right = middle;
            }
            else {
                left = middle + 1;
            }
        }
        to.splice(left, 0, what);
        return left;
    }
    else {
        // @ts-ignore
        return insertInDescendSortedArray(to, what, sortKey);
    }
}
function compareTimelineItems(item1, item2) {
    return compareBubbleTimelineMessages(item1.message, item2.message);
}
function getReplyMarkupRows(message) {
    const replyMarkup = backend.model.message.replyMarkup(message);
    return backend.model.keyboard.markupKind(replyMarkup) === KeyboardMarkupKind.INLINE ? filterReplyMarkupRows(replyMarkup.rows) : [];
}
export class BubbleGroup {
    constructor(chat, groups, dateTimestamp) {
        this.container = document.createElement('div');
        this.container.classList.add('bubbles-group');
        this.chat = chat;
        this.groups = groups;
        this.items = [];
        this.dateTimestamp = dateTimestamp;
        this.offset = 0;
        this.middlewareHelper = chat.bubbles.getMiddleware().create();
    }
    getAvatarOptions(message) {
        const msgModel = backend.model.message;
        const peerModel = backend.model.peer;
        const isRegularOrService = isMessage(message);
        const isForwarded = isRegularOrService && msgModel.isForwarded(message);
        const fwdFromId = isRegularOrService ? message.fwdFromId : undefined;
        const fwdFromName = isForwarded ? msgModel.fwdFromName(message) : undefined;
        const isForwardFromChannel = isRegularOrService && msgModel.isForwardFromSenderChannel(message);
        const currentPeerId = this.chat.peerId;
        const specialKind = peerModel.specialKind(currentPeerId);
        const getPeerIdForLog = (log) => {
            const entry = this.chat.bubbles.resolveAdminLogUnsafe({ log, noJsx: true });
            if ((entry === null || entry === void 0 ? void 0 : entry.type) === 'default') {
                if (msgModel.isRegular(entry.message))
                    return msgModel.senderPeerId(entry.message);
            }
            return backend.model.participant.peerId(log);
        };
        const peerId = (isRegularOrService ?
            ((isForwarded && (specialKind === SpecialPeerKind.REPLIES || specialKind === SpecialPeerKind.VERIFICATION_CODES) && !fwdFromName) || isForwardFromChannel ? fwdFromId : backend.model.message.senderPeerId(message)) :
            getPeerIdForLog(message)) ||
            NULL_PEER_ID;
        return {
            // peerId: fwdFromName ? NULL_PEER_ID : peerId,
            peerId,
            // peerTitle: !fwdFromId && fwdFrom && fwdFromName && peerId === NULL_PEER_ID ? /* '🔥 FF 🔥' */fwdFromName : undefined
            peerTitle: peerId === NULL_PEER_ID ? fwdFromName : undefined
        };
    }
    destroyAvatar() {
        if (!this.avatar) {
            return;
        }
        this.avatarContainer.remove();
        this.avatarLoadPromise = this.avatar = this.avatarContainer = undefined;
        --this.offset;
    }
    createAvatar(message, options) {
        if (this.avatarLoadPromise) {
            return this.avatarLoadPromise;
        }
        else if (backend.model.message.isService(message)) {
            return;
        }
        this.avatarContainer = document.createElement('div');
        this.avatarContainer.classList.add('bubbles-group-avatar-container');
        ++this.offset;
        this.avatar = avatarNew(Object.assign({ middleware: this.middlewareHelper.get(), size: 33, lazyLoadQueue: this.chat.bubbles.lazyLoadQueue }, (options || this.getAvatarOptions(message))));
        configureConversationSenderAvatar(this.avatar.node, i18n('VoiceChat.OpenProfile').textContent);
        this.updateAvatarClassNames(message);
        // this.avatarLoadPromise = Promise.all([
        //   avatarLoadPromise,
        //   peerId && peerId.isUser() ? this.chat.managers.appUsersManager.getUser(peerId.toUserId()) : undefined
        // ]).then(([result, user]) => {
        //   if(user?.pFlags?.premium) {
        //     avatar.classList.add('is-premium', 'tgico-star');
        //   }
        //   return result;
        // });
        this.avatarLoadPromise = this.avatar.readyThumbPromise;
        this.avatarContainer.append(this.avatar.node);
        this.container.append(this.avatarContainer);
        return this.avatarLoadPromise;
    }
    updateAvatarClassNames(message = this.lastItem.message) {
        if (!this.avatar || !backend.model.message.isRegular(message)) {
            return;
        }
        const replyMarkupRows = getReplyMarkupRows(message);
        this.avatarContainer.classList.toggle('avatar-for-reply-markup', !!replyMarkupRows.length);
        if (replyMarkupRows.length) {
            this.avatarContainer.style.setProperty('--reply-markup-row-count', replyMarkupRows.length.toString());
        }
        else {
            this.avatarContainer.style.removeProperty('--reply-markup-row-count');
        }
        this.avatar.node.classList.toggle('avatar-for-suggested-reply-markup', canHaveSuggestedPostReplyMarkup(message));
    }
    get firstTimestamp() {
        return this.firstItem.timestamp;
    }
    get firstMid() {
        return this.firstItem.mid;
    }
    get firstItem() {
        return this.items[this.items.length - 1];
    }
    get lastTimestamp() {
        return this.lastItem.timestamp;
    }
    get lastMid() {
        return this.lastItem.mid;
    }
    get lastItem() {
        return this.items[0];
    }
    updateClassNames() {
        const items = this.items;
        const length = items.length;
        if (!length) {
            return;
        }
        // const elements = Array.from(this.container.children);
        // if(this.offset) elements.splice(0, this.offset);
        // const length = elements.length;
        // if(!length) {
        //   return;
        // }
        const first = items[length - 1].bubble;
        this.updateAvatarClassNames();
        if (items.length === 1) {
            first.classList.add('is-group-first', 'is-group-last');
            // this.setClipIfNeeded(first);
            return;
        }
        else {
            first.classList.remove('is-group-last');
            first.classList.add('is-group-first');
            // this.setClipIfNeeded(first, true);
        }
        for (let i = 1, _length = length - 1; i < _length; ++i) {
            const bubble = items[i].bubble;
            bubble.classList.remove('is-group-last', 'is-group-first');
            // this.setClipIfNeeded(bubble, true);
        }
        const last = items[0].bubble;
        last.classList.remove('is-group-first');
        last.classList.add('is-group-last');
        // this.setClipIfNeeded(last);
    }
    insertItem(item) {
        const { items } = this;
        insertSomething(items, item, this.groups.sortGroupItemsKey, this.groups.reverse = item.reverse, this.groups.compareGroupItems);
        item.group = this;
        if (items.length === 1) {
            this.groups.insertGroup(this);
        }
    }
    removeItem(item) {
        indexOfAndSplice(this.items, item);
        if (!this.items.length) {
            indexOfAndSplice(this.groups.groups, this);
        }
        item.group = undefined;
    }
    mount(updateClassNames, skipUpdateGroupsClassNames) {
        if(!this.groups.groups.includes(this) || !this.items.length) { // group can be already removed
            debugger;
            if(this.mounted) {
                this.onItemUnmount(skipUpdateGroupsClassNames);
            }
            return;
        }
        const {offset, items} = this;
        const {length} = items;
        forEachReverse(items, (item, idx) => {
            this.mountItem(item, length - 1 - idx, offset);
        });
        if(updateClassNames) {
            this.updateClassNames();
        }
        this.onItemMount(skipUpdateGroupsClassNames);
    }
    mountItem(item, idx = this.items.indexOf(item), offset = this.offset) {
        const targetPos = offset + idx;
        if(item.mounted && this.container.children[targetPos] === item.bubble) {
            return;
        }
        positionElementByIndex(item.bubble, this.container, targetPos);
        item.mounted = true;
    }
    unmountItem(item) {
        if (!item.mounted) {
            return;
        }
        item.bubble.remove();
        item.mounted = false;
        this.onItemUnmount();
    }
    onItemMount(skipUpdateGroupsClassNames) {
        var _a;
        const dateContainer = this.dateContainer || (this.dateContainer = this.chat.bubbles.getDateContainerByTimestamp(this.dateTimestamp / 1000));
        const allGroups = this.groups.groups;
        let seenSelf = false;
        let mountedAfterCount = 0;
        for(let i = 0, length = allGroups.length; i < length; ++i) {
            const _group = allGroups[i];
            if(_group === this) {
                seenSelf = true;
            }
            else if(seenSelf && _group.dateTimestamp === this.dateTimestamp && _group.mounted) {
                ++mountedAfterCount;
            }
        }
        const targetPos = STICKY_OFFSET + mountedAfterCount;
        if(this.mounted) {
            if(dateContainer.container.children[targetPos] !== this.container) {
                positionElementByIndex(this.container, dateContainer.container, targetPos);
            }
            return;
        }
        positionElementByIndex(this.container, dateContainer.container, targetPos);
        ++dateContainer.groupsLength;
        this.mounted = true;
        if(!skipUpdateGroupsClassNames) {
            (_a = this.groups) === null || _a === void 0 ? void 0 : _a.updateGroupsClassNames();
        }
    }
    onItemUnmount(skipUpdateGroupsClassNames) {
        var _a;
        if(!this.mounted) {
            return;
        }
        if(!this.items.length) {
            this.container.remove();
            this.dateContainer && --this.dateContainer.groupsLength;
            this.dateContainer = undefined;
            this.chat.bubbles.deleteEmptyDateGroups();
            this.mounted = false;
            this.middlewareHelper.clean();
            if(!skipUpdateGroupsClassNames) {
                (_a = this.groups) === null || _a === void 0 ? void 0 : _a.updateGroupsClassNames();
            }
        }
        else {
            this.updateClassNames();
        }
    }
}
// class BubbleGroupItem implements GroupItem {
//   bubble: HTMLElement;
//   fromId: PeerId;
//   mid: number;
//   timestamp: number;
//   dateTimestamp: number;
//   mounted: boolean;
//   single: boolean;
//   group: BubbleGroup;
//   constructor(details: GroupItem) {
//     Object.assign(this, details);
//   }
// }
export function resolveBubbleSenderId(message, peerId) {
    if(!message) {
        return undefined;
    }
    if(backend.model.participant.isAdminLogEvent(message)) {
        return peerId;
    }
    let fromId = backend.model.message.senderPeerId(message);
    // fix for saved messages forward to self
    if(fromId === backend.session.peekMyId() && message.peerId === backend.session.peekMyId() && message.fwdFromId === fromId) {
        fromId = fromId.toPeerId(true);
    }
    return fromId;
}

export default class BubbleGroups {
    constructor(chat) {
        this.chat = chat;
        this.itemsArr = []; // descend sorted
        this.itemsMap = new Map();
        this.groups = []; // descend sorted
        // Group all consecutive same-sender messages within the same day (dateTimestamp)
        // so neither profile circles nor author headers repeat on unbroken sequences;
        // keep 121s window only for scheduled chats where distinct send times matter.
        this.newGroupDiff = chat.type === ChatType.Scheduled ? 121 : Infinity;
        if (chat.type !== ChatType.Search) {
            this.sortItemsKey = chat.type === ChatType.Scheduled ? 'timestamp' : 'mid';
            this.sortGroupsKey = chat.type === ChatType.Scheduled ? 'lastTimestamp' : 'lastMid';
            this.sortGroupItemsKey = /* chat.type === 'scheduled' ? 'timestamp' :  */ 'groupMid';
            if (chat.type === ChatType.Chat || chat.type === ChatType.Discussion) {
                this.compareItems = this.compareGroupItems = compareTimelineItems;
                this.compareGroups = (group1, group2) => compareTimelineItems(group1.lastItem, group2.lastItem);
            }
        }
    }
    removeItem(item) {
        var _a;
        (_a = item.group) === null || _a === void 0 ? void 0 : _a.removeItem(item);
        this.removeItemFromCache(item);
    }
    removeAndUnmountBubble(bubble) {
        const item = this.getItemByBubble(bubble);
        if (!item) { // * can be a placeholder
            const parentElement = bubble.parentElement;
            if (parentElement) {
                if (parentElement.classList.contains('bubbles-group')) {
                    parentElement.remove();
                }
                else {
                    bubble.remove();
                }
            }
            return false;
        }
        const items = this.itemsArr;
        const index = items.indexOf(item);
        const siblings = this.getSiblingsAtIndex(index, items);
        const group = item.group;
        this.removeItem(item);
        const modifiedGroups = new Set();
        if (group) {
            group.unmountItem(item);
            modifiedGroups.add(group);
        }
        const [previousSibling, nextSibling] = siblings;
        if (previousSibling &&
            nextSibling &&
            this.canItemsBeGrouped(previousSibling, nextSibling) &&
            previousSibling.group !== nextSibling.group) {
            const group = nextSibling.group;
            this.f(nextSibling.group.items);
            group.onItemUnmount();
            modifiedGroups.add(previousSibling.group);
            this.groupUngrouped();
        }
        this.mountUnmountGroups(Array.from(modifiedGroups));
        return true;
    }
    mountUnmountGroups(groups) {
        // groups.sort((a, b) => (b.lastItem?.mid ?? 0) - (a.lastItem?.mid ?? 0));
        const [toMount, toUnmount] = partition(groups, (group) => !!group.items.length);
        toUnmount.forEach((group) => {
            group.onItemUnmount(true);
        });
        toMount.forEach((group) => {
            group.mount(true, true);
        });
        this.updateGroupsClassNames();
        this.addChatThreadSeparators();
        this.addContinueLastTopicReplyMarkup();
    }
    addChatThreadSeparators() {
        const isMonoforum = this.chat.isMonoforum && this.chat.canManageDirectMessages && !this.chat.monoforumThreadId;
        const isBotforum = this.chat.isBotforum && !this.chat.threadId;
        const canHaveSeparators = isMonoforum || isBotforum;
        if (!canHaveSeparators)
            return;
        let prevKey;
        const partModel = backend.model.participant;
        const peerModel = backend.model.peer;
        const msgModel = backend.model.message;
        forEachReverse(this.itemsArr, (item, i) => {
            var _a;
            const message = item.message;
            if (partModel.isAdminLogEvent(message))
                return;
            const savedPeerId = isMonoforum ? msgModel.savedPeerId(message) : undefined;
            const threadId = isBotforum ? msgModel.threadId(message, { isBotforum: true }) : undefined;
            const key = savedPeerId || threadId;
            if (!key)
                return;
            const bubbleAddons = item.bubble;
            if (prevKey === key) {
                item.bubble.classList.remove('has-chat-thread-separator');
                (_a = bubbleAddons.chatThreadSeparator) === null || _a === void 0 ? void 0 : _a.remove();
                return;
            }
            prevKey = key;
            if (bubbleAddons.chatThreadSeparator) {
                bubbleAddons.chatThreadSeparator.feedProps({
                    index: -i
                });
                return;
            }
            bubbleAddons.chatThreadSeparator = new ChatThreadSeparator;
            bubbleAddons.chatThreadSeparator.feedProps({
                chat: this.chat,
                bubbles: this.chat.bubbles,
                peerId: savedPeerId || this.chat.peerId,
                threadId: savedPeerId ? undefined : threadId,
                lastMsgId: message === null || message === void 0 ? void 0 : backend.model.message.id(message),
                index: -i
            });
            item.bubble.classList.add('has-chat-thread-separator');
            item.bubble.prepend(bubbleAddons.chatThreadSeparator);
        });
    }
    /**
     * Makes the reply markup of the last message bubble visible
     */
    addContinueLastTopicReplyMarkup() {
        if (!this.chat.isBotforum)
            return;
        let visible = true;
        const msgModel = backend.model.message;
        this.itemsArr.forEach((item) => {
            var _a;
            const bubbleAddons = item.bubble;
            if (!msgModel.isRegular(item.message))
                return;
            if (!bubbleAddons.continueLastTopicReplyMarkup)
                return;
            if (!msgModel.threadId(item.message, { isBotforum: this.chat.isBotforum }))
                return;
            const replyMarkup = msgModel.replyMarkup(item.message);
            bubbleAddons.continueLastTopicReplyMarkup.feedProps({
                visible: visible && !(replyMarkup && replyMarkup.rows)
            });
            visible = false;
        });
    }
    f(items, index = 0, length = items.length) {
        for (; index < length; ++index) {
            const item = items[index];
            item.mounted = false;
            item.group.removeItem(item);
            --length;
            --index;
        }
    }
    getItemByBubble(bubble) {
        return this.itemsMap.get(bubble);
    }
    get firstGroup() {
        return this.groups[this.groups.length - 1];
    }
    get lastGroup() {
        return this.groups[0];
    }
    changeBubbleMessage(bubble, message) {
        const item = this.getItemByBubble(bubble);
        if (!item) {
            return;
        }
        item.mid = /* item.groupMid =  */ getMid(message);
        item.message = message;
        item.groupMid = this.generateGroupMid(message, item.dateTimestamp);
        // indexOfAndSplice(item.group.items, item);
        // // const canChangeGroupMid = !item.group.items.length || item.group.items.every((item) => item.groupMid === item.mid);
        // // if(canChangeGroupMid) item.groupMid = mid;
        // item.group.insertItem(item);
        indexOfAndSplice(this.itemsArr, item);
        this.insertItemToArray(item, this.itemsArr);
    }
    changeItemBubble(item, bubble) {
        this.itemsMap.delete(item.bubble);
        item.bubble = bubble;
        this.itemsMap.set(bubble, item);
    }
    changeBubbleByBubble(from, to) {
        const item = this.getItemByBubble(from);
        if (!item) {
            return;
        }
        this.changeItemBubble(item, to);
    }
    canItemsBeGrouped(item1, item2) {
        const partModel = backend.model.participant;
        const msgModel = backend.model.message;
        if (partModel.isAdminLogEvent(item1.message) || partModel.isAdminLogEvent(item2.message))
            return false;
        if (isMessageForVerificationBot(item1.message))
            return false;
        if (msgModel.isEphemeral(item1.message) !== msgModel.isEphemeral(item2.message))
            return false;
        if ((msgModel.isRegular(item1.message) && msgModel.suggestedPost(item1.message)) ||
            (msgModel.isRegular(item2.message) && msgModel.suggestedPost(item2.message)))
            return false;
        if(msgModel.isPost(item1.message) || msgModel.isPost(item2.message)) {
            return false;
        }
        const isOut1 = this.chat.isOutMessage(item1.message);
        return item2.fromId === item1.fromId &&
            // * keep guest-chat messages from different visitors in separate groups (own avatar + "for <visitor>")
            getGuestChatViaFromId(item1.message) === getGuestChatViaFromId(item2.message) &&
            item1.dateTimestamp === item2.dateTimestamp &&
            Math.abs(item2.timestamp - item1.timestamp) <= this.newGroupDiff &&
            !item1.single &&
            !item2.single &&
            isOut1 === this.chat.isOutMessage(item2.message) &&
            (!this.chat.isAllMessagesForum || msgModel.threadId(item1.message, { isForum: true }) === msgModel.threadId(item2.message, { isForum: true })) &&
            (!this.chat.isBotforum || msgModel.threadId(item1.message, { isBotforum: true }) === msgModel.threadId(item2.message, { isBotforum: true })) &&
            (!this.chat.isMonoforum || msgModel.threadId(item1.message) === msgModel.threadId(item2.message)) &&
            (!isOut1 || backend.model.message.senderPeerId(item1.message) === backend.session.peekMyId() || this.chat.isMonoforum) && // * group anonymous sending
            item1.message.peerId === item2.message.peerId &&
            msgModel.postAuthor(item1.message) === msgModel.postAuthor(item2.message);
    }
    getSiblingsAtIndex(itemIndex, items) {
        return [items[itemIndex - 1], items[itemIndex + 1]];
    }
    // findGroupSiblingInSiblings(item: GroupItem, siblings: ReturnType<BubbleGroups['getSiblingsAtIndex']>) {
    //   return siblings.find((sibling) => sibling && this.canItemsBeGrouped(item, sibling));
    // }
    findGroupSiblingByItem(item, items) {
        items = items.slice();
        const idx = this.insertItemToArray(item, items);
        // return this.findGroupSiblingInSiblings(item, this.getSiblingsAtIndex(idx, items));
        return this.findGroupSiblingInItems(item, items, idx);
    }
    findGroupSiblingInItems(item, items, index = items.indexOf(item), length = items.length) {
        const previousItem = items[index - 1];
        let siblingGroupedItem;
        if ((previousItem === null || previousItem === void 0 ? void 0 : previousItem.group) && this.canItemsBeGrouped(item, previousItem)) {
            siblingGroupedItem = previousItem;
        }
        else {
            for (let k = index + 1; k < length; ++k) {
                const nextItem = items[k];
                if (this.canItemsBeGrouped(item, nextItem)) {
                    if (nextItem.group) {
                        siblingGroupedItem = nextItem;
                    }
                }
                else {
                    break;
                }
            }
        }
        return siblingGroupedItem;
    }
    addItemToGroup(item, group) {
        group.insertItem(item);
        this.addItemToCache(item);
    }
    insertItemToArray(item, array) {
        return insertSomething(array, item, this.sortItemsKey, this.reverse = item.reverse, this.compareItems);
    }
    insertGroup(group) {
        const idx = insertSomething(this.groups, group, this.sortGroupsKey, this.reverse, this.compareGroups);
        // this.updateGroupsClassNames();
        return idx;
    }
    updateGroupsClassNames() {
        const lastGroup = this.groups[0];
        const firstGroup = this.groups[this.groups.length - 1];
        if(this.prevLastGroup && this.prevLastGroup !== lastGroup) {
            this.prevLastGroup.container.classList.remove('bubbles-group-last');
        }
        if(this.prevFirstGroup && this.prevFirstGroup !== firstGroup) {
            this.prevFirstGroup.container.classList.remove('bubbles-group-first');
        }
        if(lastGroup) {
            lastGroup.container.classList.add('bubbles-group-last');
        }
        if(firstGroup) {
            firstGroup.container.classList.add('bubbles-group-first');
        }
        this.prevLastGroup = lastGroup;
        this.prevFirstGroup = firstGroup;
    }
    addItemToCache(item) {
        this.insertItemToArray(item, this.itemsArr);
        this.itemsMap.set(item.bubble, item);
    }
    removeItemFromCache(item) {
        indexOfAndSplice(this.itemsArr, item);
        this.itemsMap.delete(item.bubble);
    }
    getMessageFromId(message) {
        return resolveBubbleSenderId(message, this.chat.peerId);
    }
    generateGroupMid(message, dateTimestamp) {
        const timestamp = getTimelineDate(message);
        const mid = getMid(message);
        return this.chat.type === ChatType.Scheduled ? +`${(timestamp * 1000 - dateTimestamp) / 1000}.${+('' + mid).replace('.', '')}` : mid;
    }
    createItem(bubble, message, reverse) {
        const messageKind = backend.model.message.kind(message);
        const single = !(messageKind === MessageKind.REGULAR || (messageKind === MessageKind.SERVICE && message.action && SERVICE_AS_REGULAR.has(backend.model.message.actionKind(message.action))));
        const timestamp = getTimelineDate(message);
        const mid = getMid(message);
        const { dateTimestamp } = this.chat.bubbles.getDateForDateContainer(timestamp);
        const item = {
            mid,
            groupMid: this.generateGroupMid(message, dateTimestamp),
            fromId: this.getMessageFromId(message),
            bubble,
            // timestamp: this.chat.type === 'scheduled' ? +`${(timestamp * 1000 - dateTimestamp) / 1000}.${mid}` : timestamp,
            timestamp,
            dateTimestamp,
            mounted: false,
            single,
            message,
            reverse
        };
        return item;
    }
    splitSiblingsOnGrouping(siblings) {
        const [previousSibling, nextSibling] = siblings;
        const previousGroup = previousSibling === null || previousSibling === void 0 ? void 0 : previousSibling.group;
        const nextGroup = nextSibling === null || nextSibling === void 0 ? void 0 : nextSibling.group;
        if (!previousGroup) {
            return;
        }
        // will refresh group
        // if(previousGroup === nextGroup) {
        const items = previousGroup.items;
        const index = items.indexOf(previousSibling) + 1;
        const length = items.length;
        if (index === length) {
            return;
        }
        const modifiedGroups = [previousGroup];
        // if(previousGroup !== nextGroup && nextGroup) {
        //   modifiedGroups.push(nextGroup);
        // }
        this.f(items, index, length);
        return modifiedGroups;
        // }
    }
    prepareForGrouping(bubble, message, reverse) {
        const foundItem = this.getItemByBubble(bubble);
        if (foundItem) { // should happen only on edit
            // debugger;
            return;
        }
        const item = this.createItem(bubble, message, reverse);
        this.addItemToCache(item);
    }
    groupUngrouped() {
        var _a;
        const items = this.itemsArr;
        const length = items.length;
        const modifiedGroups = new Set();
        // for(let i = length - 1; i >= 0; --i) {
        for (let i = 0; i < length; ++i) {
            const item = items[i];
            if (item.group) {
                continue;
            }
            let hadGroup = true;
            const siblings = this.getSiblingsAtIndex(i, items);
            const siblingGroupedItem = this.findGroupSiblingInItems(item, items, i, length);
            // const foundItem = this.findGroupSiblingInSiblings(item, siblings);
            const foundItem = siblingGroupedItem;
            const group = (_a = foundItem === null || foundItem === void 0 ? void 0 : foundItem.group) !== null && _a !== void 0 ? _a : (hadGroup = false, new BubbleGroup(this.chat, this, item.dateTimestamp));
            modifiedGroups.add(group);
            group.insertItem(item);
            if (!hadGroup) {
                const splittedGroups = this.splitSiblingsOnGrouping(siblings);
                if (splittedGroups) {
                    splittedGroups.forEach((group) => modifiedGroups.add(group));
                }
            }
        }
        return modifiedGroups;
    }
    // addBubble(bubble: HTMLElement, message: MyMessage, unmountIfFound?: boolean) {
    //   const oldItem = this.getItemByBubble(bubble);
    //   if(unmountIfFound) { // updating position
    //     this.removeAndUnmountBubble(bubble);
    //   } else if(oldItem) { // editing
    //     const group = oldItem.group;
    //     this.changeItemBubble(oldItem, bubble);
    //     oldItem.mounted = false;
    //     return {item: oldItem, group};
    //   }
    //   const item = this.createItem(bubble, message);
    //   const foundItem = this.findSameGroupItem(item, this.itemsArr);
    //   const group = foundItem?.group ?? new BubbleGroup(this.chat, this, item.dateTimestamp);
    //   this.addItemToGroup(item, group);
    //   return {item, group};
    // }
    /* setClipIfNeeded(bubble: HTMLDivElement, remove = false) {
      //console.log('setClipIfNeeded', bubble, remove);
      const className = bubble.className;
      if(className.includes('is-message-empty') && (className.includes('photo') || className.includes('video'))) {
        let container = bubble.querySelector('.bubble__media-container') as SVGSVGElement;
        //console.log('setClipIfNeeded', bubble, remove, container);
        if(!container) return;
  
        try {
          Array.from(container.children).forEach((object) => {
            if(object instanceof SVGDefsElement) return;
  
            if(remove) {
              object.removeAttributeNS(null, 'clip-path');
            } else {
              let clipId = container.dataset.clipId;
              let path = container.firstElementChild.firstElementChild.lastElementChild as SVGPathElement;
              let width = +object.getAttributeNS(null, 'width');
              let height = +object.getAttributeNS(null, 'height');
              let isOut = className.includes('is-out');
              let isReply = className.includes('is-reply');
              let d = '';
  
              //console.log('setClipIfNeeded', object, width, height, isOut);
  
              let tr: number, tl: number;
              if(className.includes('forwarded') || isReply) {
                tr = tl = 0;
              } else if(isOut) {
                tr = className.includes('is-group-first') ? 12 : 6;
                tl = 12;
              } else {
                tr = 12;
                tl = className.includes('is-group-first') ? 12 : 6;
              }
  
              if(isOut) {
                d = generatePathData(0, 0, width - 9, height, tl, tr, 0, 12);
              } else {
                d = generatePathData(9, 0, width - 9, height, tl, tr, 12, 0);
              }
  
              path.setAttributeNS(null, 'd', d);
              object.setAttributeNS(null, 'clip-path', 'url(#' + clipId + ')');
            }
          });
        } catch(err) {}
      }
    } */
    // updateGroupByMessageId(mid: number) {
    //   const item = this.itemsArr.find((g) => g.mid === mid);
    //   if(item) {
    //     item.group.updateGroup();
    //   }
    // }
    cleanup() {
        this.itemsArr = [];
        this.groups = [];
        this.itemsMap.clear();
        this.prevFirstGroup = undefined;
        this.prevLastGroup = undefined;
    }
}

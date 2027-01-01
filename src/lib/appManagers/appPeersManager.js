/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import isObject from '@helpers/object/isObject';
import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import isUser from '@appManagers/utils/peers/isUser';
import isAnyChat from '@appManagers/utils/peers/isAnyChat';
import { NULL_PEER_ID } from '@appManagers/constants';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import isPeerRestricted from '@appManagers/utils/peers/isPeerRestricted';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import callbackify from '@helpers/callbackify';
export class AppPeersManager extends AppManager {
    get peerId() {
        return this.appUsersManager.userId.toPeerId();
    }
    /* public savePeerInstance(peerId: PeerId, instance: any) {
      if(peerId < 0) appChatsManager.saveApiChat(instance);
      else appUsersManager.saveApiUser(instance);
    } */
    saveApiPeers(object) {
        if(!object) {
            return;
        }
        if(object.chats?.length) {
            this.appChatsManager.saveApiChats(object.chats);
        }
        if(object.users?.length) {
            this.appUsersManager.saveApiUsers(object.users);
        }
    }
    canPinMessage(peerId) {
        return peerId.isUser() || this.appChatsManager.hasRights(peerId.toChatId(), 'pin_messages');
    }
    getPeerPhoto(peerId) {
        const peer = this.getPeer(peerId);
        return getPeerPhoto(peer);
    }
    getPeerMigratedTo(peerId) {
        if (peerId.isUser()) {
            return;
        }
        const chat = this.appChatsManager.getChat(peerId.toChatId());
        const migratedTo = chat === null || chat === void 0 ? void 0 : chat.migrated_to;
        if (migratedTo && chat.pFlags.deactivated) {
            return getPeerId(migratedTo);
        }
    }
    getOutputPeer(peerId) {
        if (peerId.isUser()) {
            return { _: 'peerUser', user_id: peerId.toUserId() };
        }
        const chatId = peerId.toChatId();
        if (this.appChatsManager.isChannel(chatId) || this.isCommunity(peerId)) {
            return { _: 'peerChannel', channel_id: chatId };
        }
        return { _: 'peerChat', chat_id: chatId };
    }
    getPeerString(peerId) {
        if (peerId.isUser()) {
            return this.appUsersManager.getUserString(peerId.toUserId());
        }
        return this.appChatsManager.getChatString(peerId.toChatId(), this.isCommunity(peerId));
    }
    getPeerUsername(peerId) {
        return this.getPeerActiveUsernames(peerId)[0] || '';
    }
    getPeerActiveUsernames(peerId) {
        const peer = this.getPeer(peerId);
        return getPeerActiveUsernames(peer);
    }
    getPeer(peerId) {
        return peerId.isUser() ?
            this.appUsersManager.getUser(peerId.toUserId()) :
            this.appChatsManager.getChat(peerId.toChatId());
    }
    resolveFromMessage({peerId, sourcePeerId, messageId}) {
        const peer = this.getInputPeerById(sourcePeerId);
        if (peerId.isUser()) {
            return this.appUsersManager.getApiUsers([{
                _: 'inputUserFromMessage',
                peer,
                msg_id: messageId,
                user_id: peerId.toUserId()
            }]);
        }
        return this.appChatsManager.resolveChannel({
            _: 'inputChannelFromMessage',
            peer,
            msg_id: messageId,
            channel_id: peerId.toChatId()
        });
    }
    getPeerId(peerId) {
        return getPeerId(peerId) || (isObject(peerId) && peerId._ === 'inputPeerSelf' && this.peerId) || NULL_PEER_ID;
    }
    getDialogPeer(peerId) {
        if (this.isCommunity(peerId)) {
            return {
                _: 'dialogPeerCommunity',
                community_id: peerId.toChatId()
            };
        }
        return {
            _: 'dialogPeer',
            peer: this.getOutputPeer(peerId)
        };
    }
    isChannel(peerId) {
        return !peerId.isUser() && this.appChatsManager.isChannel(peerId.toChatId());
    }
    isCommunity(peerId) {
        return !peerId.isUser() && this.appCommunitiesManager.isCommunity(peerId.toChatId());
    }
    isMegagroup(peerId) {
        return !peerId.isUser() && this.appChatsManager.isMegagroup(peerId.toChatId());
    }
    isForum(peerId) {
        return !peerId.isUser() && this.appChatsManager.isForum(peerId.toChatId());
    }
    isAnyGroup(peerId) {
        return !peerId.isUser() &&
            !this.isCommunity(peerId) &&
            !this.appChatsManager.isBroadcast(peerId.toChatId());
    }
    isLikeGroup(peerId) {
        if (this.isAnyGroup(peerId)) {
            return true;
        }
        const peer = this.getPeer(peerId);
        if (!peer) {
            return false;
        }
        return !!peer.pFlags.signature_profiles;
    }
    isBroadcast(peerId) {
        return this.isChannel(peerId) && !this.isMegagroup(peerId);
    }
    isBroadcastGroup(peerId) {
        return !peerId.isUser() && this.appChatsManager.isBroadcastGroup(peerId.toChatId());
    }
    isBot(peerId) {
        return peerId.isUser() && this.appUsersManager.isBot(peerId.toUserId());
    }
    isContact(peerId) {
        return peerId.isUser() && this.appUsersManager.isContact(peerId.toUserId());
    }
    isUser(peerId) {
        return isUser(peerId);
    }
    isRegularUser(peerId) {
        return this.isUser(peerId) && this.appUsersManager.isRegularUser(peerId);
    }
    isAnyChat(peerId) {
        return isAnyChat(peerId);
    }
    getPeerRestrictions(peerId) {
        var _a;
        const peer = this.getPeer(peerId);
        return (_a = peer === null || peer === void 0 ? void 0 : peer.restriction_reason) !== null && _a !== void 0 ? _a : [];
    }
    isPeerRestricted(peerId) {
        return callbackify(this.appPrivacyManager.getContentSettings(), (settings) => {
            return isPeerRestricted(this.getPeer(peerId), !!settings.pFlags.sensitive_can_change);
        });
    }
    isPeerPublic(peerId) {
        return !!getPeerActiveUsernames(this.getPeer(peerId))[0];
    }
    isSavedDialog(peerId, threadId) {
        return !!(peerId === this.peerId && threadId);
    }
    isMonoforum(peerId) {
        return !peerId.isUser() && this.appChatsManager.isMonoforum(peerId.toChatId());
    }
    isBotforum(peerId) {
        return (peerId === null || peerId === void 0 ? void 0 : peerId.isUser()) && this.appUsersManager.isBotforum(peerId.toChatId());
    }
    canManageBotforumTopics(peerId) {
        return (peerId === null || peerId === void 0 ? void 0 : peerId.isUser()) && this.appUsersManager.canManageBotforumTopics(peerId.toChatId());
    }
    canManageDirectMessages(peerId) {
        return peerId && !peerId.isUser() && this.appChatsManager.canManageDirectMessages(peerId.toChatId());
    }
    /**
     * The amount of stars necessary to be paid for every message if the target peer had enabled it
     */
    getStarsAmount(peerId, onlyCached, fresh) {
        if (peerId.isUser())
            return this.appUsersManager.getStarsAmount(peerId.toUserId(), fresh, onlyCached);
        return this.appChatsManager.getStarsAmount(peerId.toChatId());
    }
    getPeerStarsAmount({peerId, fresh, onlyCached}) {
        if (peerId.isUser()) {
            const userId = peerId.toUserId();
            return callbackify(this.appUsersManager.getStarsAmount(userId, fresh, onlyCached), (starsAmount) => {
                if (fresh) {
                    this.appUsersManager.updateCachedUserFullStarsAmount(userId, starsAmount);
                }
                return starsAmount;
            });
        }
        return this.appChatsManager.getStarsAmount(peerId.toChatId());
    }
    /* public getInputPeer(peerString: string): InputPeer {
      var firstChar = peerString.charAt(0);
      var peerParams = peerString.substr(1).split('_');
      let id = +peerParams[0];
  
      if(firstChar === 'u') {
        //appUsersManager.saveUserAccess(id, peerParams[1]);
  
        return {
          _: 'inputPeerUser',
          user_id: id,
          access_hash: peerParams[1]
        };
      } else if(firstChar === 'c' || firstChar === 's') {
        //appChatsManager.saveChannelAccess(id, peerParams[1]);
        if(firstChar === 's') {
          appChatsManager.saveIsMegagroup(id);
        }
  
        return {
          _: 'inputPeerChannel',
          channel_id: id,
          access_hash: peerParams[1] || '0'
        };
      } else {
        return {
          _: 'inputPeerChat',
          chat_id: id
        };
      }
    } */
    // public getInputNotifyPeerById(peerId: PeerId, ignorePeerId: true): Exclude<InputNotifyPeer, InputNotifyPeer.inputNotifyPeer>;
    // public getInputNotifyPeerById(peerId: PeerId, ignorePeerId?: false): InputNotifyPeer.inputNotifyPeer;
    // public getInputNotifyPeerById(peerId: PeerId, ignorePeerId?: boolean): InputNotifyPeer {
    getInputNotifyPeerById({ peerId, ignorePeerId, threadId }) {
        if (ignorePeerId) {
            if (peerId.isUser()) {
                return { _: 'inputNotifyUsers' };
            }
            else {
                if (this.isBroadcast(peerId)) {
                    return { _: 'inputNotifyBroadcasts' };
                }
                else {
                    return { _: 'inputNotifyChats' };
                }
            }
        }
        else if (this.isCommunity(peerId)) {
            return {
                _: 'inputNotifyCommunity',
                community: this.appChatsManager.getChannelInput(peerId.toChatId())
            };
        }
        else if (threadId) {
            return {
                _: 'inputNotifyForumTopic',
                peer: this.getInputPeerById(peerId),
                top_msg_id: getServerMessageId(threadId)
            };
        }
        else {
            return {
                _: 'inputNotifyPeer',
                peer: this.getInputPeerById(peerId)
            };
        }
    }
    getInputPeerById(peerId) {
        if (!peerId) {
            return { _: 'inputPeerEmpty' };
        }
        if (!peerId.isUser()) {
            const chatId = peerId.toChatId();
            if (this.isCommunity(peerId)) {
                return this.appChatsManager.getChannelInputPeer(chatId);
            }
            return this.appChatsManager.getInputPeer(chatId);
        }
        const userId = peerId.toUserId();
        return this.appUsersManager.getUserInputPeer(userId);
    }
    /**
     * ! use it only in safe places like requests
     */
    getInputPeerSelf() {
        return { _: 'inputPeerSelf' };
    }
    getInputDialogPeerById(peerId) {
        if (!isObject(peerId) && this.isCommunity(peerId)) {
            return {
                _: 'inputDialogPeerCommunity',
                community: this.appChatsManager.getChannelInput(peerId.toChatId())
            };
        }
        return {
            _: 'inputDialogPeer',
            peer: isObject(peerId) ? peerId : this.getInputPeerById(peerId)
        };
    }
    getPeerSearchText(peerId) {
        let text;
        if (this.isUser(peerId)) {
            text = '%pu ' + this.appUsersManager.getUserSearchText(peerId.toUserId());
        }
        else {
            text = '%pg ' + this.appChatsManager.getChatSearchText(peerId.toChatId());
        }
        return text;
    }
    getDialogType(peerId, threadId) {
        if (this.peerId === peerId && threadId) {
            return 'savedDialog';
        }
        else if (this.isCommunity(peerId)) {
            return 'community';
        }
        else if (this.isMonoforum(peerId)) {
            return threadId ? 'monoforum_thread' : 'monoforum';
        }
        else if (this.isBotforum(peerId) && threadId) {
            return 'botforum_thread';
        }
        else if (this.isMegagroup(peerId)) {
            return 'megagroup';
        }
        else if (this.isChannel(peerId)) {
            return 'channel';
        }
        else if (!this.isUser(peerId)) {
            return 'group';
        }
        else {
            return peerId === this.peerId ? 'saved' : 'chat';
        }
    }
    getDeleteButtonText(peerId) {
        switch (this.getDialogType(peerId)) {
            case 'channel':
                return this.appChatsManager.hasRights(peerId.toChatId(), 'delete_chat') ? 'ChannelDelete' : 'ChatList.Context.LeaveChannel';
            case 'megagroup':
            case 'group':
                return this.appChatsManager.hasRights(peerId.toChatId(), 'delete_chat') ? 'DeleteMega' : 'ChatList.Context.LeaveGroup';
            case 'monoforum':
                return 'ChatList.Context.LeaveMonoforum';
            default:
                return 'ChatList.Context.DeleteChat';
        }
    }
    noForwards(peerId) {
        var _a, _b, _c;
        if (peerId.isUser()) {
            const userFull = this.appProfileManager.getCachedFullUser(peerId.toUserId());
            return !!(((_a = userFull === null || userFull === void 0 ? void 0 : userFull.pFlags) === null || _a === void 0 ? void 0 : _a.noforwards_my_enabled) || ((_b = userFull === null || userFull === void 0 ? void 0 : userFull.pFlags) === null || _b === void 0 ? void 0 : _b.noforwards_peer_enabled));
        }
        else {
            const chat = this.appChatsManager.getChat(peerId.toChatId());
            return !!((_c = chat.pFlags) === null || _c === void 0 ? void 0 : _c.noforwards);
        }
    }
    mirrorAllPeers(port) {
        const peers = Object.assign({}, this.appUsersManager.getUsers());
        const chats = this.appChatsManager.getChats();
        for (const chatId in chats) {
            peers[chatId.toPeerId(true)] = chats[chatId];
        }
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'peers',
            value: peers,
            accountNumber: this.getAccountNumber()
        }, port);
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'communityFull',
            value: this.appProfileManager.getCommunityFullMirror(),
            accountNumber: this.getAccountNumber()
        }, port);
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'communityDialogs',
            value: this.appCommunitiesManager.getCommunityDialogsMirror(),
            accountNumber: this.getAccountNumber()
        }, port);
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'communityPeerLinkRequests',
            value: this.appCommunitiesManager.getCommunityPeerLinkRequestsMirror(),
            accountNumber: this.getAccountNumber()
        }, port);
        this.dialogsStorage?.mirrorAllDialogs?.(port);
        this.monoforumDialogsStorage?.mirrorAll?.(port);
    }
}

import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import confirmationPopup from '@components/confirmationPopup';
import { handleChannelsTooMuch } from '@components/popups/channelsTooMuch';
import { i18n } from '@lib/langPack';
import { toast, toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import { getCommunityLinkedChatKind, getCommunityLinkedChatOpenAction } from '@components/forumTab/communityChatsModel';
import handleCommunityChatJoinError from '@components/communities/handleCommunityChatJoinError';
import backend from '@backend';
import {ChatInviteKind} from '@backend/model';
export default async function openCommunityLinkedChat(options) {
    const peer = apiManagerProxy.getPeer(options.peerId);
    const kind = 'kind' in options ?
        options.kind :
        getCommunityLinkedChatKind(peer, options.linked, options.dialog);
    const visible = 'kind' in options ?
        options.visible :
        options.linked.visible;
    const action = getCommunityLinkedChatOpenAction({
      kind,
      peerType: backend.model.peer.kind(peer),
      visible
    });
    if (action === 'open') {
        return options.openPeer ?
            options.openPeer(options.peerId) :
            appImManager.setInnerPeer({ peerId: options.peerId });
    }
    if(action === 'hidden') {
      toast(i18n(backend.model.peer.isBot(peer) ?
        'Community.HiddenBotInfo' :
        (backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer) && backend.model.peer.hasBroadcastFlag(peer) ?
          'Community.HiddenChannelInfo' :
          'Community.HiddenChatInfo')));
      return;
    }
    if (options.joiningPeerIds.has(options.peerId)) {
        return;
    }
    options.joiningPeerIds.add(options.peerId);
    const isBroadcast = backend.model.peer.isChannel(peer) && backend.model.peer.hasBroadcastFlag(peer);
    try {
        try {
            await confirmationPopup({
                descriptionLangKey: 'Community.RequestJoinConfirm',
                descriptionLangArgs: [
                    await getPeerTitle({ peerId: options.peerId, plainText: true })
                ],
                button: {
                    langKey: 'RequestJoin.Button'
                }
            });
        }
        catch (_a) {
            return;
        }
        const result = await handleChannelsTooMuch(() => {
            return backend.chats.joinChannel(options.peerId.toChatId());
        });
        if(backend.model.chatInvite.kind(result) === ChatInviteKind.WEB_VIEW) {
            void appImManager.openJoinChatWebView(result);
        }
    }
    catch (error) {
        const apiError = error;
        if (handleCommunityChatJoinError({
            error: apiError,
            isBroadcast,
            communityId: options.communityId
        })) {
            return;
        }
        console.error('join Community chat error', error);
        toastNew({ langPackKey: 'Error.AnError' });
    }
    finally {
        options.joiningPeerIds.delete(options.peerId);
    }
}

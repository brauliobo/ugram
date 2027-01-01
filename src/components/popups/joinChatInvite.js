
import PopupElement, { addCancelButton } from '.';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import appImManager from '@lib/appImManager';
import { i18n, _i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { avatarNew, wrapPhotoToAvatar } from '@components/avatarNew';
import generateTitleIcons from '@components/generateTitleIcons';
import { toastNew } from '@components/toast';
import PopupPeer from '@components/popups/peer';
import '@components/popups/joinChatInvite.scss';
import backend from '@backend';
import {BackendErrorKind,  ChatInviteKind } from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';
// const FAKE_CHAT_ID = Number.MAX_SAFE_INTEGER - 0x1000;
const getJoinLangKey = (chatInvite) => {
    if (backend.model.chatInvite.kind(chatInvite) === ChatInviteKind.PEEK) {
        const chat = chatInvite.chat;
        return backend.model.peer.isBroadcast(chat) ? 'JoinByPeekChannelTitle' : 'JoinByPeekGroupTitle';
    }
    if (backend.model.chatInvite.isRequestNeeded(chatInvite)) {
        return 'RequestJoin.Button';
    }
    if (backend.model.chatInvite.isBroadcast(chatInvite)) {
        return 'JoinByPeekChannelTitle';
    }
    return 'JoinByPeekGroupTitle';
};
export async function wrapChatInviteTitle(chatInvite, middleware) {
    
        const title = document.createElement('div');
        title.classList.add('peer-title', 'chat-title');
        const icons = await generateTitleIcons({
            peerId: NULL_PEER_ID,
            noVerifiedIcon: false,
            noFakeIcon: false,
            noPremiumIcon: false,
            peer: backend.model.chatInvite.toTitlePeer(chatInvite),
            wrapOptions: {
                middleware
            }
        });
        const titleFragment = wrapEmojiText(chatInvite.title);
        if (icons.elements.length || icons.botVerification) {
            title.classList.add('with-icons');
            const titleInner = document.createElement('span');
            titleInner.classList.add('peer-title-inner');
            titleInner.append(titleFragment);
            if (icons.botVerification)
                titleInner.append(icons.botVerification);
            title.append(titleInner, ...icons.elements);
        }
        else {
            setInnerHTML(title, titleFragment);
        }
        return title;
    
}
export async function wrapChatInviteAvatar(chatInvite, middleware, size) {
        const isSubscribed = !!backend.model.chatInvite.linkDetails(chatInvite)?.subscription;
        const avatarElem = avatarNew({
            middleware,
            size,
            isDialog: false,
            isSubscribed: isSubscribed || undefined
        });
        if (backend.model.media.isPhoto(chatInvite.photo)) {
            await wrapPhotoToAvatar(avatarElem, chatInvite.photo);
            if (isSubscribed) {
                avatarElem.setIsSubscribed(true);
            }
        }
        else {
            avatarElem.render({
                peerTitle: chatInvite.title
            });
            await avatarElem.readyThumbPromise;
        }
        return avatarElem;
    
}
export default class PopupJoinChatInvite extends PopupPeer {
    constructor(hash, chatInvite) {
        super('popup-join-chat-invite', {
            closable: true,
            overlayClosable: true,
            body: true,
            buttons: addCancelButton([{
                    langKey: getJoinLangKey(chatInvite),
                    callback: () => {
                        PopupJoinChatInvite.import(hash, chatInvite.title);
                    }
                }]),
            description: true
        });
        this.hash = hash;
        this.chatInvite = chatInvite;
        this.construct();
    }
    static openChat(chatId) {
        const peerId = chatId.toPeerId(true);
        // Use `open` (not `setInnerPeer`) so forums route through `op`, which opens the topics
        // tab in the left sidebar instead of just dropping the user into the chat view.
        appImManager.open({ peerId });
    }
    static import(hash, chatTitle) {
        backend.invites.join(hash)
            .then((result) => {
            if (typeof (result) === 'object') {
                void appImManager.openJoinChatWebView(result, chatTitle);
                return;
            }
            if (result) {
                this.openChat(result);
            }
        }, (error) => {
            if (backend.model.error.kind(error) === BackendErrorKind.INVITE_PENDING) {
                toastNew({ langPackKey: 'RequestToJoinSent' });
            }
        });
    }
    static async open(hash, chatInvite) {
        
            const inviteKind = backend.model.chatInvite.kind(chatInvite);
            if (inviteKind === ChatInviteKind.ALREADY) {
                // load missing chat
                await backend.invites.check(hash);
                this.openChat(chatInvite.chat.id);
            }
            else if (inviteKind === ChatInviteKind.PEEK) {
                this.openChat(chatInvite.chat.id);
            }
            else {
                PopupElement.createPopup(PopupJoinChatInvite, hash, chatInvite);
            }
        
    }
    async construct() {
        
            this.header.remove();
            /* const fakeChat: Chat.channel | Chat.chat = {
              _: chatInvite.pFlags.channel ? 'channel' : 'chat',
              id: FAKE_CHAT_ID,
              title: chatInvite.title,
              photo: chatInvite.photo as any,
              date: Date.now() / 1000 | 0,
              version: 0,
              participants_count: chatInvite.participants_count,
              pFlags: chatInvite.pFlags as any
            };
        
            appChatsManager.saveApiChat(fakeChat); */
            const { chatInvite } = this;
            const avatarElem = await wrapChatInviteAvatar(chatInvite, this.middlewareHelper.get(), 100);
            const title = await wrapChatInviteTitle(chatInvite, this.middlewareHelper.get());
            // avatarElem.setAttribute('peer', '' + -fakeChat.id);
            if (chatInvite.about) {
                this.description.replaceChildren(wrapEmojiText(chatInvite.about));
            }
            else {
                this.description.remove();
                this.description = undefined;
            }
            const isBroadcast = backend.model.chatInvite.isBroadcast(chatInvite);
            const peopleCount = i18n(isBroadcast ? 'Subscribers' : 'Members', [numberThousandSplitter(backend.model.chatInvite.participantsCount(chatInvite))]);
            peopleCount.classList.add('chat-participants-count');
            this.body.append(...[avatarElem.node, title, peopleCount, this.description].filter(Boolean));
            if (backend.model.chatInvite.isRequestNeeded(chatInvite)) {
                const caption = document.createElement('div');
                _i18n(caption, isBroadcast ? 'RequestToJoinChannelDescription' : 'RequestToJoinGroupDescription');
                caption.classList.add('chat-participants-count', 'request-caption');
                this.body.append(caption);
            }
            this.show();
        
    }
}

import { i18n } from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import { InviteLink } from '@components/sidebarLeft/tabs/inviteLink';
import { isActiveInvite } from '@components/vueTabs/inviteLinkSharedModel';
import backend from '@backend';
import { ChatRight } from '@backend/model';
export { isActiveInvite };
export class ChatInviteLink extends InviteLink {
    constructor(options) {
        super(Object.assign({}, options));
        this.options = options;
        if (options.withSubtitle) {
            this.subtitle = document.createElement('div');
            this.subtitle.classList.add('invite-link-subtitle', 'hide');
            this.container.append(this.subtitle);
        }
    }
    setChatInvite(chatInvite) {
        const isUsername = typeof (chatInvite) === 'string';
        const username = typeof (chatInvite) === 'string' ? chatInvite : undefined;
        this.setUrl(isUsername ? 't.me/' + username : chatInvite.link);
        if (this.subtitle) {
            if (!isUsername && (chatInvite === null || chatInvite === void 0 ? void 0 : chatInvite.usage)) {
                this.subtitle.replaceChildren(i18n('InviteLink.JoinedNew', [chatInvite.usage]));
            }
            this.subtitle.classList.toggle('hide', isUsername || !(chatInvite === null || chatInvite === void 0 ? void 0 : chatInvite.usage));
        }
        let hasSomething;
        if (!isUsername) {
            if (backend.model.chatInvite.isRevoked(chatInvite)) {
                this.onButtonClick = () => this.options.actions.deleteLink();
                hasSomething = 'DeleteLink';
            }
            else if (!isActiveInvite(chatInvite)) {
                this.onButtonClick = () => this.options.actions.editLink();
                hasSomething = 'InviteLinks.Reactivate';
            }
        }
        if (!hasSomething) {
            hasSomething = 'ShareLink';
            this.onButtonClick = undefined;
        }
        this.buttonText.replaceChildren(i18n(hasSomething));
    }
}
export function getImportersLoader({ chatId, link, requested }) {
    const importers = [];
    const importersMap = new Map();
    let lastQuery = '';
    const load = async(q) => {
        if (lastQuery !== q) {
            importers.length = 0;
            importersMap.clear();
            lastQuery = q;
        }
        const limit = 50;
        const lastImporter = importers[importers.length - 1];
        const result = await backend.invites.getImporters({
            peerId: chatId.toPeerId(true),
            limit,
            link,
            requested,
            offsetDate: lastImporter === null || lastImporter === void 0 ? void 0 : lastImporter.date,
            offsetPeerId: backend.model.chatInvite.importerPeerId(lastImporter),
            query: q
        });
        importers.push(...result.importers);
        return {
            result: result.importers.map((importer) => {
                const peerId = backend.model.chatInvite.importerPeerId(importer);
                importersMap.set(peerId, importer);
                return peerId;
            }),
            isEnd: result.importers.length < limit
        };
    };
    const deleteImporter = (peerId) => {
        importers.splice(importers.findIndex((importer) => backend.model.chatInvite.importerPeerId(importer) === peerId), 1);
        importersMap.delete(peerId);
    };
    return {
        importers,
        importersMap,
        load,
        deleteImporter
    };
}
export function getChatInviteLinksInitArgs(chatId, adminId) {
    return {
        animationData: !adminId && lottieLoader.loadAnimationFromURLManually('UtyanLinks'),
        invites: backend.invites.list({ peerId: chatId.toPeerId(true), adminPeerId: adminId }),
        invitesRevoked: backend.invites.list({ peerId: chatId.toPeerId(true), adminPeerId: adminId, revoked: true }),
        adminsInvites: !adminId && backend.model.peer.hasRights(backend.chats.peekChat(chatId), ChatRight.CHANGE_TYPE) && backend.invites.getAdmins(chatId.toPeerId(true)),
        chatFull: backend.profile.getFull({peerId: chatId.toPeerId(true)})
    };
}

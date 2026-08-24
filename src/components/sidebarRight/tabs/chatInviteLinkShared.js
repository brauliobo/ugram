var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { i18n } from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import hasRights from '@lib/appManagers/utils/chats/hasRights';
import apiManagerProxy from '@lib/apiManagerProxy';
import { InviteLink } from '@components/sidebarLeft/tabs/inviteLink';
import { isActiveInvite } from '@components/vueTabs/inviteLinkSharedModel';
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
            if (chatInvite.pFlags.revoked) {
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
export function getImportersLoader({ chatId, managers, link, requested }) {
    const importers = [];
    const importersMap = new Map();
    let lastQuery = '';
    const load = (q) => __awaiter(this, void 0, void 0, function* () {
        if (lastQuery !== q) {
            importers.length = 0;
            importersMap.clear();
            lastQuery = q;
        }
        const limit = 50;
        const lastImporter = importers[importers.length - 1];
        const result = yield managers.appChatInvitesManager.getChatInviteImporters({
            chatId,
            limit,
            link,
            requested,
            offsetDate: lastImporter === null || lastImporter === void 0 ? void 0 : lastImporter.date,
            offsetUserId: lastImporter === null || lastImporter === void 0 ? void 0 : lastImporter.user_id,
            q
        });
        importers.push(...result.importers);
        return {
            result: result.importers.map((importer) => {
                const peerId = importer.user_id.toPeerId(false);
                importersMap.set(peerId, importer);
                return peerId;
            }),
            isEnd: result.importers.length < limit
        };
    });
    const deleteImporter = (peerId) => {
        importers.splice(importers.findIndex((importer) => importer.user_id.toPeerId(false) === peerId), 1);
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
        invites: rootScope.managers.appChatInvitesManager.getExportedChatInvites({ chatId, adminId }),
        invitesRevoked: rootScope.managers.appChatInvitesManager.getExportedChatInvites({ chatId, adminId, revoked: true }),
        adminsInvites: !adminId && hasRights(apiManagerProxy.getChat(chatId), 'change_type') && rootScope.managers.appChatInvitesManager.getAdminsWithInvites(chatId),
        chatFull: rootScope.managers.appProfileManager.getChatFull(chatId)
    };
}

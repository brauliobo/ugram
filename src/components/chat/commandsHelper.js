var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import AutocompletePeerHelper from '@components/chat/autocompletePeerHelper';
import processPeerFullForCommands from '@components/chat/processPeerFullForCommands';
import hideCommandAutocomplete from '@components/chat/hideCommandAutocomplete';
import apiManagerProxy from '@lib/apiManagerProxy';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
export default class CommandsHelper extends AutocompletePeerHelper {
    constructor(appendTo, controller, chatInput, managers) {
        super(appendTo, controller, 'commands-helper', (target) => {
            const targetElement = target;
            const botPeerId = targetElement.dataset.peerId.toPeerId();
            let innerHTML = target.querySelector(`.${AutocompletePeerHelper.BASE_CLASS_LIST_ELEMENT}-name`).innerHTML;
            if (chatInput.chat.peerId.isAnyChat()) {
                const username = getPeerActiveUsernames(apiManagerProxy.getPeer(botPeerId))[0];
                if (username) {
                    innerHTML += '@' + username;
                }
            }
            const ephemeralReceiverId = chatInput.chat.peerId.isAnyChat() &&
                targetElement.dataset.ephemeral === '1' ?
                botPeerId.toUserId() :
                undefined;
            hideCommandAutocomplete(controller);
            return chatInput.getReadyToSend(() => {
                chatInput.messageInput.innerHTML = innerHTML;
                chatInput.sendMessage(true, ephemeralReceiverId);
            });
        });
        this.managers = managers;
    }
    checkQuery(query, peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            const [isBot, isGroup] = yield Promise.all([
                this.managers.appUsersManager.isBot(peerId),
                this.managers.appPeersManager.isAnyGroup(peerId)
            ]);
            if (!isBot && !isGroup) {
                return false;
            }
            const middleware = this.controller.getMiddleware();
            this.managers.appProfileManager.getProfileByPeerId(peerId).then((full) => {
                if (!middleware()) {
                    return;
                }
                const filtered = processPeerFullForCommands(peerId, full, query);
                this.render(filtered, middleware);
                // console.log('found commands', found, filtered);
            });
            return true;
        });
    }
}

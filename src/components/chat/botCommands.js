import callbackify from '@helpers/callbackify';
import AutocompletePeerHelper from '@components/chat/autocompletePeerHelper';
import processPeerFullForCommands from '@components/chat/processPeerFullForCommands';
import backend from '@backend';
const CLASS_NAME = 'bot-commands';
export default class ChatBotCommands extends AutocompletePeerHelper {
    constructor(appendTo, chatInput, managers) {
        super(appendTo, undefined, CLASS_NAME, (target) => {
            const innerHTML = target.querySelector(`.${AutocompletePeerHelper.BASE_CLASS_LIST_ELEMENT}-name`).innerHTML;
            return chatInput.getReadyToSend(() => {
                chatInput.messageInput.innerHTML = innerHTML;
                chatInput.sendMessage(true);
                this.toggle(true);
            });
        });
        this.managers = managers;
    }
    setUserId(userId, middleware) {
        var _a;
        if (this.userId === userId && ((_a = this.list) === null || _a === void 0 ? void 0 : _a.childElementCount)) {
            this.toggle(false);
            return;
        }
        this.userId = userId;
        return callbackify(backend.profile.getProfile(userId), (full) => {
            if (!middleware())
                return;
            const filtered = processPeerFullForCommands(userId.toPeerId(false), full);
            const PADDING_TOP = 8;
            // const PADDING_BOTTOM = 8;
            const PADDING_BOTTOM = 24;
            const height = filtered.length * 50 + PADDING_TOP + PADDING_BOTTOM;
            this.container.style.setProperty('--height', height + 'px');
            this.render(filtered, middleware);
            // this.container.style.top =
        });
    }
}

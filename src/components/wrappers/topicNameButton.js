var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import wrapTopicThreadAnchor from '@lib/richTextProcessor/wrapTopicThreadAnchor';
import { avatarNew } from '@components/avatarNew';
import Icon from '@components/icon';
import wrapPeerTitle from '@components/wrappers/peerTitle';
export default function wrapTopicNameButton(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { peerId, threadId, lastMsgId } = options;
        let loadPromise = Promise.resolve();
        let element;
        if (options.noAvatarAndLink) {
            element = document.createElement('span');
        }
        else if (options.noLink) {
            element = document.createElement('span');
            element.dataset.savedFrom = `${options.peerId}_${options.lastMsgId}`;
            element.classList.add('has-avatar');
            const avatar = avatarNew({
                peerId: options.peerId,
                isDialog: true,
                middleware: options.wrapOptions.middleware,
                size: 30
            });
            avatar.node.classList.add('topic-name-button-avatar');
            element.append(avatar.node, Icon('next', 'topic-name-button-arrow'));
            loadPromise = avatar.readyThumbPromise;
            options.withIcons = false;
        }
        else {
            element = wrapTopicThreadAnchor({ peerId, threadId, lastMsgId });
        }
        element.classList.add('topic-name', 'topic-name-button');
        // if(threadId) {
        //   const topic = await rootScope.managers.dialogsStorage.getForumTopic(peerId, threadId);
        //   if(!topic) {
        //     element.append(i18n('Loading'));
        //     loadPromise = rootScope.managers.dialogsStorage.getForumTopicById(peerId, threadId)
        //   }
        // } else {
        element.append(yield wrapPeerTitle(options));
        // }
        return {
            cached: true,
            element,
            loadPromise
        };
    });
}

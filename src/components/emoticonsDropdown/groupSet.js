var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import getGroupStickerSet from '@appManagers/utils/chats/getGroupStickerSet';
import hasRights from '@appManagers/utils/chats/hasRights';
/**
 * The category the group's own set is filed under. It is deliberately not the set's id:
 * the same set may also sit in the user's own list, and the install / delete / reorder
 * events address those by id.
 */
export const GROUP_SET_CATEGORY_ID = 'megagroup';
/**
 * Tracks the sticker set / custom emoji pack the open group offers to everyone chatting in
 * it, so a tab can show it even when the user hasn't installed it.
 *
 * Resolving reads the chat's full info, so it is deliberately kept off the chat-open path:
 * {@link update} runs when the dropdown opens, and afterwards only when that chat's full
 * info changes.
 */
export default class GroupSetController {
    constructor(options) {
        this.options = options;
        this.requestId = 0;
        options.listenerSetter.add(rootScope)('chat_full_update', (chatId) => {
            if (this.getChatId() === chatId) {
                this.update();
            }
        });
    }
    getChatId() {
        const peerId = this.options.getPeerId();
        return (peerId === null || peerId === void 0 ? void 0 : peerId.isAnyChat()) ? peerId.toChatId() : undefined;
    }
    getCurrentChatId() {
        return this.chatId;
    }
    getCurrentSet() {
        var _a;
        return (_a = this.state) === null || _a === void 0 ? void 0 : _a.set;
    }
    update() {
        return __awaiter(this, void 0, void 0, function* () {
            const chatId = this.getChatId();
            const requestId = ++this.requestId;
            const state = chatId ? yield this.resolve(chatId) : undefined;
            if (requestId !== this.requestId) {
                return;
            }
            this.chatId = chatId;
            this.setState(state);
        });
    }
    resolve(chatId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const [chatFull, chat] = yield Promise.all([
                this.options.managers.appProfileManager.getChatFull(chatId),
                this.options.managers.appChatsManager.getChat(chatId)
            ]);
            const set = getGroupStickerSet(chatFull, this.options.isEmoji);
            // a sticker set is the server's call (it reports when the group is big enough), an emoji
            // pack follows from being able to edit the group — the same split tdesktop makes.
            // `change_info` on its own reads a plain member's default rights, so it answers true for
            // everyone the group hasn't muted: the admin-ness has to be established first, which is
            // what tdesktop's canEditEmoji() = amCreator() || (adminRights & ChangeInfo) amounts to.
            // Only a supergroup can carry a pack at all, so an admin elsewhere has nothing to set
            const canEdit = this.options.isEmoji ?
                !!((_a = chat.pFlags) === null || _a === void 0 ? void 0 : _a.megagroup) &&
                    hasRights(chat, 'just_admin') &&
                    hasRights(chat, 'change_info') :
                !!((_b = chatFull === null || chatFull === void 0 ? void 0 : chatFull.pFlags) === null || _b === void 0 ? void 0 : _b.can_set_stickers);
            // nothing offered and nothing to offer it with
            if (!set) {
                return canEdit ? { canEdit, hidden: false } : undefined;
            }
            // already in the user's own list and not theirs to change — a second copy is just noise
            if (!canEdit && this.options.isInstalled(set)) {
                return undefined;
            }
            // an admin always sees the section, so a stale collapsed flag never hides it from them
            const hidden = !canEdit && this.options.isHidden(chatId, set);
            return { set, canEdit, hidden };
        });
    }
    /** Drops the section without resolving a new one — for leaving the chat it belonged to. */
    clear() {
        ++this.requestId;
        this.chatId = undefined;
        this.setState(undefined);
    }
    setState(state) {
        var _a, _b;
        const previous = this.state;
        if (((_a = previous === null || previous === void 0 ? void 0 : previous.set) === null || _a === void 0 ? void 0 : _a.id) === ((_b = state === null || state === void 0 ? void 0 : state.set) === null || _b === void 0 ? void 0 : _b.id) &&
            (previous === null || previous === void 0 ? void 0 : previous.canEdit) === (state === null || state === void 0 ? void 0 : state.canEdit) &&
            (previous === null || previous === void 0 ? void 0 : previous.hidden) === (state === null || state === void 0 ? void 0 : state.hidden) &&
            !!previous === !!state) {
            return;
        }
        if (previous) {
            this.options.remove();
        }
        this.state = state;
        if (state) {
            this.options.render(state);
        }
    }
}

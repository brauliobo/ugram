import CheckboxFields from '@components/checkboxFields';
import deepEqual from '@helpers/object/deepEqual';
import backend from '@backend';
import {ChatRight} from '@backend/model';
import {BANNED_RIGHTS_UNTIL_FOREVER} from '@backend/constants';

const CHAT_LEGACY_VISIBLE_ADMIN_FLAGS = {
  [ChatRight.CHANGE_INFO]: true,
  [ChatRight.DELETE_MESSAGES]: true,
  [ChatRight.BAN_USERS]: true,
  [ChatRight.INVITE_USERS]: true,
  [ChatRight.PIN_MESSAGES]: true,
  [ChatRight.MANAGE_CALL]: true
};
export class ChatPermissions extends CheckboxFields {
    constructor(options) {
        super({
            listenerSetter: options.listenerSetter,
            fields: [],
            asRestrictions: true
        });
        this.options = options;
        this.construct();
    }
    async construct() {
            const options = this.options;
            const peerId = options.chatId.toPeerId(true);
            const chat = this.chat = backend.chats.peekChat(options.chatId);
            const isForum = backend.peers.peekIsForum(peerId);
            const defaultBannedRights = this.defaultBannedRights = backend.model.peer.defaultBannedRights(chat);
            const rights = this.rights = options.participant ? backend.model.participant.combineBannedRights(chat, backend.model.participant.bannedRights(options.participant)) : defaultBannedRights;
            this.untilDate = backend.model.participant.bannedUntil(rights) || BANNED_RIGHTS_UNTIL_FOREVER;
            const mediaNested = [
                { flags: [ChatRight.SEND_PHOTOS], text: 'UserRestrictionsSendPhotos', exceptionText: 'UserRestrictionsNoSendPhotos' },
                { flags: [ChatRight.SEND_VIDEOS], text: 'UserRestrictionsSendVideos', exceptionText: 'UserRestrictionsNoSendVideos' },
                { flags: [ChatRight.SEND_STICKERS, ChatRight.SEND_GIFS], text: 'UserRestrictionsSendStickers', exceptionText: 'UserRestrictionsNoSendStickers' },
                { flags: [ChatRight.SEND_AUDIOS], text: 'UserRestrictionsSendMusic', exceptionText: 'UserRestrictionsNoSendMusic' },
                { flags: [ChatRight.SEND_DOCUMENTS], text: 'UserRestrictionsSendFiles', exceptionText: 'UserRestrictionsNoSendDocs' },
                { flags: [ChatRight.SEND_VOICES], text: 'UserRestrictionsSendVoices', exceptionText: 'UserRestrictionsNoSendVoice' },
                { flags: [ChatRight.SEND_ROUND_VIDEOS], text: 'UserRestrictionsSendRound', exceptionText: 'UserRestrictionsNoSendRound' },
                { flags: [ChatRight.EMBED_LINKS], text: 'UserRestrictionsEmbedLinks', exceptionText: 'UserRestrictionsNoEmbedLinks' },
                { flags: [ChatRight.SEND_POLLS], text: 'UserRestrictionsSendPolls', exceptionText: 'UserRestrictionsNoSendPolls' }
            ];
            let v = [
                { flags: [ChatRight.SEND_TEXT], text: 'UserRestrictionsSend', exceptionText: 'UserRestrictionsNoSend' },
                { flags: [ChatRight.SEND_MEDIA], text: 'UserRestrictionsSendMedia', exceptionText: 'UserRestrictionsNoSendMedia', nested: mediaNested },
                { flags: [ChatRight.INVITE_USERS], text: 'UserRestrictionsInviteUsers', exceptionText: 'UserRestrictionsNoInviteUsers' },
                { flags: [ChatRight.PIN_MESSAGES], text: 'UserRestrictionsPinMessages', exceptionText: 'UserRestrictionsNoPinMessages' },
                isForum && { flags: [ChatRight.MANAGE_TOPICS], text: 'CreateTopicsPermission', exceptionText: 'UserRestrictionsNoChangeInfo' },
                { flags: [ChatRight.CHANGE_INFO], text: 'UserRestrictionsChangeInfo', exceptionText: 'UserRestrictionsNoChangeInfo' }
            ];
            v = v.filter(Boolean);
            const map = {};
            v.push(...mediaNested);
            v.forEach((info) => {
                const mainFlag = info.flags[0];
                map[mainFlag] = info;
                info.checked = backend.model.peer.hasRights(chat, mainFlag, rights);
            });
            mediaNested.forEach((info) => info.nestedTo = map[ChatRight.SEND_MEDIA]);
            map[ChatRight.SEND_MEDIA].toggleWith = { unchecked: mediaNested, checked: mediaNested };
            map[ChatRight.EMBED_LINKS].toggleWith = { checked: [map[ChatRight.SEND_TEXT]] };
            map[ChatRight.SEND_TEXT].toggleWith = { unchecked: [map[ChatRight.EMBED_LINKS]] };
            this.fields = v;
            for(const info of this.fields) {
                if(!options.forChat && backend.model.participant.hasRightFlag(defaultBannedRights, info.flags[0])) {
                    info.restrictionText = 'UserRestrictionsDisabled';
                }
                else if(backend.model.peer.activeUsernames(chat)[0] && (info.flags.includes(ChatRight.PIN_MESSAGES) || info.flags.includes(ChatRight.CHANGE_INFO))) {
                    info.restrictionText = options.participant ? 'UserRestrictionsDisabled' : 'EditCantEditPermissionsPublic';
                }
            }
            for (const info of this.fields) {
                if (info.nestedTo) {
                    continue;
                }
                const { nodes } = this.createField(info);
                options.appendTo.append(...nodes);
            }
            this.fields.forEach((field) => {
                field.checkboxField.listenerSetter.add(field.checkboxField.input)('change', () => {
                    var _a, _b;
                    (_b = (_a = this.options) === null || _a === void 0 ? void 0 : _a.onSomethingChanged) === null || _b === void 0 ? void 0 : _b.call(_a);
                });
            });
        }
    setUntilDate(untilDate) {
        var _a, _b;
        this.untilDate = untilDate;
        (_b = (_a = this.options).onSomethingChanged) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    takeOut() {
        const flags = {};
        const IGNORE_FLAGS = new Set([
            ChatRight.SEND_MEDIA
        ]);
        for(const info of this.fields) {
            const banned = !info.checkboxField.checked;
            if(!banned) {
                continue;
            }
            info.flags.forEach((flag) => {
                if(IGNORE_FLAGS.has(flag)) {
                    return;
                }
                flags[flag] = true;
            });
        }
        if(backend.model.participant.hasRightFlag(this.rights, ChatRight.MANAGE_LINKED_PEERS)) {
            flags[ChatRight.MANAGE_LINKED_PEERS] = true;
        }
        return backend.model.input.chatBannedRights({
            untilDate: this.untilDate,
            flags
        });
    }
}
export class ChatAdministratorRights extends CheckboxFields {
    constructor(options) {
        super({
            listenerSetter: options.listenerSetter,
            fields: [],
            asRestrictions: true
        });
        this.options = options;
        this.construct();
    }
    construct() {
        var _a, _b;
        const options = this.options;
        const chat = options.chat;
        const isBroadcast = backend.model.peer.isBroadcast(chat);
        const isForum = backend.model.peer.isForum(chat);
        const rights = this.rights = (_a = options.rights) !== null && _a !== void 0 ? _a : (options.participant ? backend.model.participant.adminRights(options.participant) : undefined);
        const manageMessagesNested = isBroadcast && [
            { flags: [ChatRight.POST_MESSAGES], text: 'EditAdminPostMessages' },
            { flags: [ChatRight.EDIT_MESSAGES], text: 'EditAdminEditMessages' },
            { flags: [ChatRight.DELETE_MESSAGES], text: 'EditAdminDeleteMessages' }
        ];
        const manageStoriesNested = isBroadcast && [
            { flags: [ChatRight.POST_STORIES], text: 'AdminRights.PostStories' },
            { flags: [ChatRight.EDIT_STORIES], text: 'AdminRights.EditStories' },
            { flags: [ChatRight.DELETE_STORIES], text: 'AdminRights.DeleteStories' }
        ];
        const isCreator = backend.model.participant.isCreator(options.participant);
        const manageMessagesNestedKey = 'manageMessagesGroup';
        const manageStoriesNestedKey = 'manageStoriesGroup';
        let v = ((_b = options.fields) === null || _b === void 0 ? void 0 : _b.map((field) => (Object.assign(Object.assign({}, field), { flags: [...field.flags] })))) || [
            { flags: [ChatRight.CHANGE_INFO], text: isBroadcast ? 'EditAdminChangeChannelInfo' : 'EditAdminChangeGroupInfo' },
            isBroadcast && { flags: [manageMessagesNestedKey], text: 'AdminRights.ManageMessages', nested: manageMessagesNested },
            isBroadcast && { flags: [manageStoriesNestedKey], text: 'AdminRights.ManageStories', nested: manageStoriesNested },
            !isBroadcast && { flags: [ChatRight.DELETE_MESSAGES], text: isBroadcast ? 'EditAdminDeleteMessages' : 'EditAdminGroupDeleteMessages' },
            !isBroadcast && { flags: [ChatRight.BAN_USERS], text: 'EditAdminBanUsers' },
            !isBroadcast && { flags: [ChatRight.INVITE_USERS], text: 'EditAdminAddUsersViaLink' },
            !isBroadcast && { flags: [ChatRight.PIN_MESSAGES], text: 'EditAdminPinMessages' },
            isForum && { flags: [ChatRight.MANAGE_TOPICS], text: 'ManageTopicsPermission' },
            { flags: [ChatRight.MANAGE_CALL], text: isBroadcast ? 'StartVoipChatPermission' : 'Channel.EditAdmin.ManageCalls' },
            isBroadcast && { flags: [ChatRight.INVITE_USERS], text: 'Channel.EditAdmin.PermissionInviteSubscribers' },
            isBroadcast && { flags: [ChatRight.MANAGE_DIRECT_MESSAGES], text: 'Channel.EditAdmin.ManageDirectMessages' },
            !isBroadcast && { flags: [ChatRight.ANONYMOUS], text: 'EditAdminSendAnonymously', checked: rights ? undefined : false },
            { flags: [ChatRight.ADD_ADMINS], text: 'EditAdminAddAdmins', checked: rights ? undefined : isCreator }
        ];
        const map = {};
        v = v.filter(Boolean);
        if (manageMessagesNested)
            v.push(...manageMessagesNested);
        if (manageStoriesNested)
            v.push(...manageStoriesNested);
        v.forEach((info) => {
            var _a;
            const mainFlag = info.flags[0];
            map[mainFlag] = info;
            (_a = info.checked) !== null && _a !== void 0 ? _a : (info.checked = options.canGrant ?
                backend.model.participant.hasRightFlag(rights, mainFlag) :
                backend.model.peer.hasRights(chat, mainFlag, rights));
        });
        if (manageMessagesNested) {
            manageMessagesNested.forEach((info) => info.nestedTo = map[manageMessagesNestedKey]);
            map[manageMessagesNestedKey].toggleWith = { unchecked: manageMessagesNested, checked: manageMessagesNested };
        }
        if (manageStoriesNested) {
            manageStoriesNested.forEach((info) => info.nestedTo = map[manageStoriesNestedKey]);
            map[manageStoriesNestedKey].toggleWith = { unchecked: manageStoriesNested, checked: manageStoriesNested };
        }
        this.fields = v;
        const CREATOR_EXCEPTIONS = new Set([
            ChatRight.ANONYMOUS
        ]);
        for (const info of this.fields) {
            const mainFlag = info.flags[0];
            if (!options.canEdit) {
                info.restrictionText = 'EditAdminCantEdit';
            }
            else if(options.canGrant ?
                !options.canGrant(mainFlag) :
                (isCreator && !CREATOR_EXCEPTIONS.has(mainFlag)) || !backend.model.peer.hasRights(chat, mainFlag)) {
                info.restrictionText = 'EditCantEditPermissions';
            }
        }
        for (const info of this.fields) {
            if (info.nestedTo) {
                continue;
            }
            const { nodes } = this.createField(info);
            options.appendTo.append(...nodes);
        }
        this.fields.forEach((field) => {
            field.checkboxField.listenerSetter.add(field.checkboxField.input)('change', () => {
                var _a, _b;
                (_b = (_a = this.options) === null || _a === void 0 ? void 0 : _a.onSomethingChanged) === null || _b === void 0 ? void 0 : _b.call(_a);
            });
        });
    }
    takeOut() {
        const flags = this.options.preserveUnhandledRights ?
            {...(backend.model.participant.rightsFlags(this.rights) || {})} :
            {};
        for(const info of this.fields) {
            info.flags.forEach((flag) => {
                delete flags[flag];
            });
            if(!info.checkboxField.checked) {
                continue;
            }
            info.flags.forEach((flag) => {
                flags[flag] = true;
            });
        }
        if(backend.model.participant.hasRightFlag(this.rights, ChatRight.MANAGE_LINKED_PEERS) &&
            !this.fields.some((field) => field.flags.includes(ChatRight.MANAGE_LINKED_PEERS))) {
            flags[ChatRight.MANAGE_LINKED_PEERS] = true;
        }
        // * fix missing flags
        if(backend.model.peer.isChat(this.options.chat) &&
            !backend.model.peer.isForbidden(this.options.chat) &&
            deepEqual(flags, CHAT_LEGACY_VISIBLE_ADMIN_FLAGS)) {
            flags[ChatRight.MANAGE_TOPICS] = true;
        }
        // Keep the participant an administrator even when every visible right is
        // disabled. An actually empty rights object is reserved for dismissal.
        flags[ChatRight.OTHER] = true;
        return backend.model.input.chatAdminRights(flags);
    }
}

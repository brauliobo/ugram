var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import combineParticipantBannedRights from '@appManagers/utils/chats/combineParticipantBannedRights';
import hasRights from '@appManagers/utils/chats/hasRights';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import CheckboxFields from '@components/checkboxFields';
import apiManagerProxy from '@lib/apiManagerProxy';
import deepEqual from '@helpers/object/deepEqual';
import { isParticipantCreator } from '@lib/appManagers/utils/chats/isParticipantAdmin';
import { CHAT_LEGACY_ADMIN_RIGHTS } from '@lib/appManagers/utils/chats/constants';
import { BANNED_RIGHTS_UNTIL_FOREVER } from '@lib/appManagers/constants';
export class ChatPermissions extends CheckboxFields {
    constructor(options, managers) {
        super({
            listenerSetter: options.listenerSetter,
            fields: [],
            asRestrictions: true
        });
        this.options = options;
        this.managers = managers;
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const options = this.options;
            const peerId = options.chatId.toPeerId(true);
            const chat = this.chat = apiManagerProxy.getChat(options.chatId);
            const isForum = apiManagerProxy.isForum(peerId);
            const defaultBannedRights = this.defaultBannedRights = chat.default_banned_rights;
            const rights = this.rights = options.participant ? combineParticipantBannedRights(chat, options.participant.banned_rights) : defaultBannedRights;
            this.untilDate = rights.until_date || BANNED_RIGHTS_UNTIL_FOREVER;
            const mediaNested = [
                { flags: ['send_photos'], text: 'UserRestrictionsSendPhotos', exceptionText: 'UserRestrictionsNoSendPhotos' },
                { flags: ['send_videos'], text: 'UserRestrictionsSendVideos', exceptionText: 'UserRestrictionsNoSendVideos' },
                { flags: ['send_stickers', 'send_gifs'], text: 'UserRestrictionsSendStickers', exceptionText: 'UserRestrictionsNoSendStickers' },
                { flags: ['send_audios'], text: 'UserRestrictionsSendMusic', exceptionText: 'UserRestrictionsNoSendMusic' },
                { flags: ['send_docs'], text: 'UserRestrictionsSendFiles', exceptionText: 'UserRestrictionsNoSendDocs' },
                { flags: ['send_voices'], text: 'UserRestrictionsSendVoices', exceptionText: 'UserRestrictionsNoSendVoice' },
                { flags: ['send_roundvideos'], text: 'UserRestrictionsSendRound', exceptionText: 'UserRestrictionsNoSendRound' },
                { flags: ['embed_links'], text: 'UserRestrictionsEmbedLinks', exceptionText: 'UserRestrictionsNoEmbedLinks' },
                { flags: ['send_polls'], text: 'UserRestrictionsSendPolls', exceptionText: 'UserRestrictionsNoSendPolls' }
            ];
            let v = [
                { flags: ['send_plain'], text: 'UserRestrictionsSend', exceptionText: 'UserRestrictionsNoSend' },
                { flags: ['send_media'], text: 'UserRestrictionsSendMedia', exceptionText: 'UserRestrictionsNoSendMedia', nested: mediaNested },
                { flags: ['invite_users'], text: 'UserRestrictionsInviteUsers', exceptionText: 'UserRestrictionsNoInviteUsers' },
                { flags: ['pin_messages'], text: 'UserRestrictionsPinMessages', exceptionText: 'UserRestrictionsNoPinMessages' },
                isForum && { flags: ['manage_topics'], text: 'CreateTopicsPermission', exceptionText: 'UserRestrictionsNoChangeInfo' },
                { flags: ['change_info'], text: 'UserRestrictionsChangeInfo', exceptionText: 'UserRestrictionsNoChangeInfo' }
            ];
            v = v.filter(Boolean);
            const map = {};
            v.push(...mediaNested);
            v.forEach((info) => {
                const mainFlag = info.flags[0];
                map[mainFlag] = info;
                info.checked = hasRights(chat, mainFlag, rights);
            });
            mediaNested.forEach((info) => info.nestedTo = map.send_media);
            map.send_media.toggleWith = { unchecked: mediaNested, checked: mediaNested };
            map.embed_links.toggleWith = { checked: [map.send_plain] };
            map.send_plain.toggleWith = { unchecked: [map.embed_links] };
            this.fields = v;
            for (const info of this.fields) {
                if (!options.forChat && defaultBannedRights.pFlags[info.flags[0]]) {
                    info.restrictionText = 'UserRestrictionsDisabled';
                }
                else if (getPeerActiveUsernames(chat)[0] && (info.flags.includes('pin_messages') || info.flags.includes('change_info'))) {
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
        });
    }
    setUntilDate(untilDate) {
        var _a, _b;
        this.untilDate = untilDate;
        (_b = (_a = this.options).onSomethingChanged) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    takeOut() {
        var _a;
        const rights = {
            _: 'chatBannedRights',
            until_date: this.untilDate,
            pFlags: {}
        };
        const IGNORE_FLAGS = new Set([
            'send_media'
        ]);
        for (const info of this.fields) {
            const banned = !info.checkboxField.checked;
            if (!banned) {
                continue;
            }
            info.flags.forEach((flag) => {
                if (IGNORE_FLAGS.has(flag)) {
                    return;
                }
                // @ts-ignore
                rights.pFlags[flag] = true;
            });
        }
        if ((_a = this.rights) === null || _a === void 0 ? void 0 : _a.pFlags.manage_linked_peers) {
            rights.pFlags.manage_linked_peers = true;
        }
        return rights;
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
        const isBroadcast = !!(chat === null || chat === void 0 ? void 0 : chat.pFlags.broadcast);
        const isForum = !!(chat === null || chat === void 0 ? void 0 : chat.pFlags.forum);
        const rights = this.rights = (_a = options.rights) !== null && _a !== void 0 ? _a : (options.participant ? options.participant.admin_rights : undefined);
        const manageMessagesNested = isBroadcast && [
            { flags: ['post_messages'], text: 'EditAdminPostMessages' },
            { flags: ['edit_messages'], text: 'EditAdminEditMessages' },
            { flags: ['delete_messages'], text: 'EditAdminDeleteMessages' }
        ];
        const manageStoriesNested = isBroadcast && [
            { flags: ['post_stories'], text: 'AdminRights.PostStories' },
            { flags: ['edit_stories'], text: 'AdminRights.EditStories' },
            { flags: ['delete_stories'], text: 'AdminRights.DeleteStories' }
        ];
        const isCreator = isParticipantCreator(options.participant);
        const manageMessagesNestedKey = 'post_messages_nested';
        const manageStoriesNestedKey = 'post_stories_nested';
        let v = ((_b = options.fields) === null || _b === void 0 ? void 0 : _b.map((field) => (Object.assign(Object.assign({}, field), { flags: [...field.flags] })))) || [
            { flags: ['change_info'], text: isBroadcast ? 'EditAdminChangeChannelInfo' : 'EditAdminChangeGroupInfo' },
            isBroadcast && { flags: [manageMessagesNestedKey], text: 'AdminRights.ManageMessages', nested: manageMessagesNested },
            isBroadcast && { flags: [manageStoriesNestedKey], text: 'AdminRights.ManageStories', nested: manageStoriesNested },
            !isBroadcast && { flags: ['delete_messages'], text: isBroadcast ? 'EditAdminDeleteMessages' : 'EditAdminGroupDeleteMessages' },
            !isBroadcast && { flags: ['ban_users'], text: 'EditAdminBanUsers' },
            !isBroadcast && { flags: ['invite_users'], text: 'EditAdminAddUsersViaLink' },
            !isBroadcast && { flags: ['pin_messages'], text: 'EditAdminPinMessages' },
            isForum && { flags: ['manage_topics'], text: 'ManageTopicsPermission' },
            { flags: ['manage_call'], text: isBroadcast ? 'StartVoipChatPermission' : 'Channel.EditAdmin.ManageCalls' },
            isBroadcast && { flags: ['invite_users'], text: 'Channel.EditAdmin.PermissionInviteSubscribers' },
            isBroadcast && { flags: ['manage_direct_messages'], text: 'Channel.EditAdmin.ManageDirectMessages' },
            !isBroadcast && { flags: ['anonymous'], text: 'EditAdminSendAnonymously', checked: rights ? undefined : false },
            { flags: ['add_admins'], text: 'EditAdminAddAdmins', checked: rights ? undefined : isCreator }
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
                !!(rights === null || rights === void 0 ? void 0 : rights.pFlags[mainFlag]) :
                hasRights(chat, mainFlag, rights));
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
            'anonymous'
        ]);
        for (const info of this.fields) {
            const mainFlag = info.flags[0];
            if (!options.canEdit) {
                info.restrictionText = 'EditAdminCantEdit';
            }
            else if (options.canGrant ?
                !options.canGrant(mainFlag) :
                (isCreator && !CREATOR_EXCEPTIONS.has(mainFlag)) || !hasRights(chat, mainFlag)) {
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
        var _a, _b, _c;
        let rights = {
            _: 'chatAdminRights',
            pFlags: this.options.preserveUnhandledRights ? Object.assign({}, (_a = this.rights) === null || _a === void 0 ? void 0 : _a.pFlags) :
                {}
        };
        for (const info of this.fields) {
            info.flags.forEach((flag) => {
                delete rights.pFlags[flag];
            });
            if (!info.checkboxField.checked) {
                continue;
            }
            info.flags.forEach((flag) => {
                // @ts-ignore
                rights.pFlags[flag] = true;
            });
        }
        if (((_b = this.rights) === null || _b === void 0 ? void 0 : _b.pFlags.manage_linked_peers) &&
            !this.fields.some((field) => {
                return field.flags.includes('manage_linked_peers');
            })) {
            rights.pFlags.manage_linked_peers = true;
        }
        // * fix missing flags
        if (((_c = this.options.chat) === null || _c === void 0 ? void 0 : _c._) === 'chat' &&
            deepEqual(rights, ChatAdministratorRights.CHAT_LEGACY_ADMIN_RIGHTS)) {
            rights = CHAT_LEGACY_ADMIN_RIGHTS;
        }
        // Keep the participant an administrator even when every visible right is
        // disabled. An actually empty rights object is reserved for dismissal.
        rights.pFlags.other = true;
        return rights;
    }
}
ChatAdministratorRights.CHAT_LEGACY_ADMIN_RIGHTS = {
    _: 'chatAdminRights',
    pFlags: {
        change_info: true,
        delete_messages: true,
        ban_users: true,
        invite_users: true,
        pin_messages: true,
        manage_call: true
    }
};

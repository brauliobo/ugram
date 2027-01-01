import CheckboxFields from '@components/checkboxFields';
import deepEqual from '@helpers/object/deepEqual';
import backend from '@backend';
import {BANNED_RIGHTS_UNTIL_FOREVER} from '@backend/constants';

const CHAT_LEGACY_VISIBLE_ADMIN_FLAGS = {
  change_info: true,
  delete_messages: true,
  ban_users: true,
  invite_users: true,
  pin_messages: true,
  manage_call: true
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
                info.checked = backend.model.peer.hasRights(chat, mainFlag, rights);
            });
            mediaNested.forEach((info) => info.nestedTo = map.send_media);
            map.send_media.toggleWith = { unchecked: mediaNested, checked: mediaNested };
            map.embed_links.toggleWith = { checked: [map.send_plain] };
            map.send_plain.toggleWith = { unchecked: [map.embed_links] };
            this.fields = v;
            for(const info of this.fields) {
                if(!options.forChat && backend.model.participant.hasRightFlag(defaultBannedRights, info.flags[0])) {
                    info.restrictionText = 'UserRestrictionsDisabled';
                }
                else if(backend.model.peer.activeUsernames(chat)[0] && (info.flags.includes('pin_messages') || info.flags.includes('change_info'))) {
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
            'send_media'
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
        if(backend.model.participant.hasRightFlag(this.rights, 'manage_linked_peers')) {
            flags.manage_linked_peers = true;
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
            { flags: ['post_messages'], text: 'EditAdminPostMessages' },
            { flags: ['edit_messages'], text: 'EditAdminEditMessages' },
            { flags: ['delete_messages'], text: 'EditAdminDeleteMessages' }
        ];
        const manageStoriesNested = isBroadcast && [
            { flags: ['post_stories'], text: 'AdminRights.PostStories' },
            { flags: ['edit_stories'], text: 'AdminRights.EditStories' },
            { flags: ['delete_stories'], text: 'AdminRights.DeleteStories' }
        ];
        const isCreator = backend.model.participant.isCreator(options.participant);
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
            'anonymous'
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
        if(backend.model.participant.hasRightFlag(this.rights, 'manage_linked_peers') &&
            !this.fields.some((field) => field.flags.includes('manage_linked_peers'))) {
            flags.manage_linked_peers = true;
        }
        // * fix missing flags
        if(backend.model.peer.isChat(this.options.chat) &&
            !backend.model.peer.isForbidden(this.options.chat) &&
            deepEqual(flags, CHAT_LEGACY_VISIBLE_ADMIN_FLAGS)) {
            flags.manage_topics = true;
        }
        // Keep the participant an administrator even when every visible right is
        // disabled. An actually empty rights object is reserved for dismissal.
        flags.other = true;
        return backend.model.input.chatAdminRights(flags);
    }
}

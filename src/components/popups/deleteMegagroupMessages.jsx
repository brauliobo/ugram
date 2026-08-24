var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement, { addCancelButton } from '.';
import filterUnique from '@helpers/array/filterUnique';
import I18n, { i18n } from '@lib/langPack';
import Section from '@components/section';
import StackedAvatars from '@components/stackedAvatars';
import { createEffect, createSignal, Show } from 'solid-js';
import CheckboxFields from '@components/checkboxFields';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import flatten from '@helpers/array/flatten';
import { avatarNew } from '@components/avatarNew';
import PeerTitle from '@components/peerTitle';
import Row from '@components/rowTsx';
import { IconTsx } from '@components/iconTsx';
import classNames from '@helpers/string/classNames';
import { ChatPermissions } from '@components/sidebarRight/tabs/groupPermissions/sharedPermissions';
import { animate } from '@helpers/animation';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import rootScope from '@lib/rootScope';
import confirmationPopup from '@components/confirmationPopup';
import { toastNew } from '@components/toast';
const className = 'popup-delete-megagroup-messages';
const getNoModerateOptions = () => ({
    reportSpam: false,
    reportReaction: false,
    deleteAllMessages: false,
    deleteAllReactions: false,
    banOrRestrict: false
});
function getCommunityId(managers, peerId) {
    var _a;
    return (_a = managers.appCommunitiesManager) === null || _a === void 0 ? void 0 : _a.getPeerLinkedCommunityId(peerId);
}
function getCommunityModerateOptions(managers, peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        const communitiesManager = managers.appCommunitiesManager;
        if (!communitiesManager) {
            return {};
        }
        const communityId = yield getCommunityId(managers, peerId);
        const canBanFromCommunity = !!communityId &&
            (yield communitiesManager.hasRights(communityId, 'ban_users')
                .catch(() => false));
        if (!canBanFromCommunity) {
            return {};
        }
        const communityFull = yield Promise.resolve(managers.appProfileManager
            .getChatFull(communityId))
            .catch(() => undefined);
        return {
            communityId,
            communityChatsCount: (communityFull === null || communityFull === void 0 ? void 0 : communityFull._) === 'communityFull' ?
                communityFull.linked_peers.length :
                undefined
        };
    });
}
export default class PopupDeleteMegagroupMessages extends PopupElement {
    updateReactionTitle() {
        if (!this.reaction || !this.fields) {
            return;
        }
        const isChecked = (action) => this.fields.some((field) => {
            var _a;
            return field.peerId === this.reaction.participantPeerId &&
                field.action === action &&
                ((_a = field.checkboxField) === null || _a === void 0 ? void 0 : _a.checked);
        });
        const key = isChecked('delete') ?
            'DeleteAllMessages' :
            (isChecked('deleteReactions') ? 'DeleteAllReactions' : 'DeleteReaction');
        this.title.replaceChildren(i18n(key));
    }
    constructor(options) {
        const reaction = 'reaction' in options ? options.reaction : undefined;
        const messages = 'messages' in options ? options.messages : [];
        super(className, {
            body: true,
            scrollable: true,
            title: reaction ? i18n('DeleteReaction') : i18n('DeleteOptionsTitle', [messages.length]),
            overlayClosable: true,
            buttons: addCancelButton([{
                    langKey: 'DeleteProceedBtn',
                    isDanger: true,
                    callback: () => this.onConfirmClick(),
                    iconLeft: 'delete_filled'
                }])
        });
        this.messages = messages;
        this.reaction = reaction;
        this.onConfirm = options.onConfirm;
        this.construct();
    }
    onConfirmClick() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e;
            const byPeers = this.fields.reduce((acc, field) => {
                if (field.peerId === undefined || field.action === 'deleteOptions' || !field.checkboxField.checked) {
                    return acc;
                }
                let set = acc.get(field.peerId);
                if (!set) {
                    acc.set(field.peerId, set = new Set());
                }
                set.add(field.action);
                return acc;
            }, new Map());
            const mids = this.messages.length ?
                this.messages.map(({ mid }) => mid) :
                [this.reaction.message.mid];
            const peerId = (_b = (_a = this.reaction) === null || _a === void 0 ? void 0 : _a.message.peerId) !== null && _b !== void 0 ? _b : this.messages[0].peerId;
            const deleteOriginReactions = !!this.reaction &&
                ((_c = byPeers.get(this.reaction.participantPeerId)) === null || _c === void 0 ? void 0 : _c.has('deleteReactions'));
            const { restricting, managers } = this;
            for (const [fromId, actions] of byPeers) {
                if (actions.has('communityBan')) {
                    const communityId = yield getCommunityId(managers, peerId);
                    if (!communityId || !(yield this.banFromCommunity(communityId, fromId))) {
                        return false;
                    }
                }
                const promises = [];
                if (actions.has('ban') && restricting) {
                    const rights = this.chatPermissions.takeOut();
                    promises.push(managers.appChatsManager.editBanned(peerId.toChatId(), fromId, rights));
                }
                else if (actions.has('ban')) {
                    promises.push(managers.appChatsManager.kickFromChannel(peerId.toChatId(), fromId));
                }
                if (actions.has('report')) {
                    if (this.reaction && this.reportReaction && fromId === this.reaction.participantPeerId) {
                        promises.push(managers.appReactionsManager.reportParticipantReaction({
                            peerId,
                            mid: this.reaction.message.mid,
                            participantPeerId: fromId
                        }));
                    }
                    else {
                        promises.push(managers.appMessagesManager.reportSpamMessages(peerId, fromId, mids));
                    }
                }
                if (actions.has('delete')) {
                    promises.push(managers.appMessagesManager.doFlushHistory({ peerId, justClear: false, revoke: true, participantPeerId: fromId }));
                }
                if (actions.has('deleteReactions')) {
                    promises.push(managers.appReactionsManager.deleteParticipantReactions(Object.assign({ peerId, participantPeerId: fromId }, (((_d = this.reaction) === null || _d === void 0 ? void 0 : _d.participantPeerId) === fromId ? {
                        originMid: this.reaction.message.mid,
                        knownReaction: this.reaction.knownReaction
                    } : {}))));
                }
            }
            if (this.reaction && !deleteOriginReactions) {
                managers.appReactionsManager.deleteParticipantReaction({
                    peerId,
                    mid: this.reaction.message.mid,
                    participantPeerId: this.reaction.participantPeerId,
                    knownReaction: this.reaction.knownReaction
                });
            }
            if (this.messages.length) {
                managers.appMessagesManager.deleteMessages(peerId, mids, true);
            }
            (_e = this.onConfirm) === null || _e === void 0 ? void 0 : _e.call(this);
            return true;
        });
    }
    banFromCommunity(communityId, participantId) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const joinedChats = yield this.managers.appCommunitiesManager
                    .getParticipantJoinedChats({ communityId, participantId });
                if (joinedChats.creator_chat_ids.length) {
                    const title = yield getPeerTitle({
                        peerId: participantId,
                        plainText: true,
                        onlyFirstName: true
                    });
                    try {
                        yield confirmationPopup({
                            titleLangKey: 'Community.BanWarningTitle',
                            descriptionLangKey: 'Community.BanWarning',
                            descriptionLangArgs: [
                                title,
                                joinedChats.creator_chat_ids.length
                            ],
                            button: {
                                langKey: 'Community.Ban',
                                isDanger: true
                            }
                        });
                    }
                    catch (_a) {
                        return false;
                    }
                }
                yield this.managers.appCommunitiesManager.toggleParticipantBanned({
                    communityId,
                    participantId
                });
                toastNew({
                    langPackKey: 'Community.Banned',
                    langPackArguments: [
                        yield getPeerTitle({
                            peerId: participantId,
                            plainText: true,
                            onlyFirstName: true
                        })
                    ]
                });
                return true;
            }
            catch (error) {
                console.error('ban participant from community error', error);
                toastNew({ langPackKey: 'Error.AnError' });
                return false;
            }
        });
    }
    getModerateOptions(peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.reaction) {
                return Object.assign({ reportSpam: true, reportReaction: false, deleteAllMessages: true, deleteAllReactions: true, banOrRestrict: true }, yield getCommunityModerateOptions(this.managers, peerId));
            }
            const participantPeerId = this.reaction.participantPeerId;
            if (participantPeerId === peerId || participantPeerId === rootScope.myId) {
                return getNoModerateOptions();
            }
            const chatId = peerId.toChatId();
            if (participantPeerId.isAnyChat()) {
                const participantFull = yield this.managers.appProfileManager
                    .getChatFull(participantPeerId.toChatId())
                    .catch(() => undefined);
                if ((participantFull === null || participantFull === void 0 ? void 0 : participantFull.linked_chat_id) === chatId) {
                    return getNoModerateOptions();
                }
            }
            const [chat, canDeleteMessages, canBanUsers, isPublic] = yield Promise.all([
                this.managers.appChatsManager.getChat(chatId),
                this.managers.appChatsManager.hasRights(chatId, 'delete_messages'),
                this.managers.appChatsManager.hasRights(chatId, 'ban_users'),
                this.managers.appChatsManager.isPublic(chatId)
            ]);
            const isChannel = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel';
            const isMegagroup = isChannel && !!chat.pFlags.megagroup;
            let banOrRestrict = false;
            if (isChannel && canBanUsers) {
                if (chat.pFlags.creator) {
                    banOrRestrict = true;
                }
                else {
                    const participant = yield this.managers.appProfileManager.getParticipant(chatId, participantPeerId).catch(() => undefined);
                    banOrRestrict = !!participant && canEditAdmin(chat, participant, rootScope.myId);
                }
            }
            return Object.assign({ reportSpam: isChannel, reportReaction: isMegagroup && isPublic, deleteAllMessages: isChannel && canDeleteMessages, deleteAllReactions: canDeleteMessages, banOrRestrict }, (isChannel ? yield getCommunityModerateOptions(this.managers, peerId) : {}));
        });
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const fromPeerIds = this.reaction ?
                [this.reaction.participantPeerId] :
                filterUnique(this.messages.map(({ fromId }) => fromId));
            const peerId = (_b = (_a = this.reaction) === null || _a === void 0 ? void 0 : _a.message.peerId) !== null && _b !== void 0 ? _b : this.messages[0].peerId;
            const stackedAvatars = new StackedAvatars({
                middleware: this.middlewareHelper.get(),
                avatarSize: 32
            });
            const loadPromises = [];
            stackedAvatars.render(fromPeerIds.slice(0, 3), loadPromises);
            stackedAvatars.container.classList.add(`${className}-avatars`);
            this.header.prepend(stackedAvatars.container);
            const isSinglePeer = fromPeerIds.length === 1;
            const moderateOptions = yield this.getModerateOptions(peerId);
            this.reportReaction = moderateOptions.reportReaction;
            const deletePeerTitle = isSinglePeer ?
                yield wrapPeerTitle({ peerId: fromPeerIds[0], onlyFirstName: true }) :
                undefined;
            const actions = [];
            if (moderateOptions.reportSpam) {
                actions.push({
                    action: 'report',
                    peerIds: fromPeerIds,
                    langKey: 'DeleteReportSpam'
                });
            }
            if (!isSinglePeer) {
                if (moderateOptions.deleteAllMessages) {
                    actions.push({
                        action: 'delete',
                        peerIds: fromPeerIds,
                        langKey: 'DeleteAllMessages'
                    });
                }
                if (moderateOptions.deleteAllReactions) {
                    actions.push({
                        action: 'deleteReactions',
                        peerIds: fromPeerIds,
                        langKey: 'DeleteAllReactions'
                    });
                }
            }
            if (moderateOptions.banOrRestrict) {
                actions.push({
                    action: 'ban',
                    peerIds: fromPeerIds,
                    langKey: isSinglePeer ? 'DeleteBan' : 'DeleteBanUsers',
                    langArgs: isSinglePeer ? [yield wrapPeerTitle({ peerId: fromPeerIds[0], onlyFirstName: true })] : undefined
                });
            }
            if (isSinglePeer &&
                fromPeerIds[0].isUser() &&
                fromPeerIds[0] !== rootScope.myId &&
                moderateOptions.communityId) {
                actions.push({
                    action: 'communityBan',
                    peerIds: fromPeerIds,
                    langKey: 'Community.BanFromCommunity'
                });
            }
            const nameStart = 'delete-fields';
            const join = (...args) => [nameStart, ...args].join('-');
            const wrap = (item) => {
                const nested = isSinglePeer ? [] : item.peerIds.map((peerId) => {
                    const name = join(item.action, '' + peerId);
                    const field = {
                        action: item.action,
                        name,
                        peerId,
                        peerRow: true
                    };
                    return field;
                });
                return [{
                        action: item.action,
                        text: item.langKey,
                        textArgs: item.langArgs,
                        nested: isSinglePeer ? undefined : nested,
                        name: isSinglePeer ? join(item.action, '' + peerId) : join(item.action),
                        peerId: isSinglePeer ? item.peerIds[0] : undefined
                    }, ...nested];
            };
            const fields = flatten(actions.map(wrap));
            if (isSinglePeer) {
                const nested = [];
                if (moderateOptions.deleteAllMessages) {
                    nested.push({
                        action: 'delete',
                        text: 'DeleteAllMessages',
                        name: join('delete', '' + fromPeerIds[0]),
                        peerId: fromPeerIds[0]
                    });
                }
                if (moderateOptions.deleteAllReactions) {
                    nested.push({
                        action: 'deleteReactions',
                        text: 'DeleteAllReactions',
                        name: join('deleteReactions', '' + fromPeerIds[0]),
                        peerId: fromPeerIds[0]
                    });
                }
                if (nested.length) {
                    const useDeleteOptions = nested.length > 1;
                    const deleteOptionsField = useDeleteOptions ? {
                        action: 'deleteOptions',
                        text: 'DeleteAllFrom',
                        textArgs: [deletePeerTitle],
                        nested,
                        name: join('deleteOptions'),
                        nestedRightButtonIcon: false
                    } : nested[0];
                    if (useDeleteOptions) {
                        deleteOptionsField.setNestedCounter = (count) => {
                            deleteOptionsField.nestedCounter.textContent = `${count}/${nested.length}`;
                        };
                    }
                    const reportIndex = fields.findIndex((field) => field.action === 'report');
                    fields.splice(reportIndex + 1, 0, deleteOptionsField, ...(useDeleteOptions ? nested : []));
                }
            }
            this.fields = fields;
            const checkboxFields = new CheckboxFields({
                fields,
                listenerSetter: this.listenerSetter,
                round: true,
                onRowCreation: (row, info) => {
                    if (!info.nestedTo || !info.peerRow) {
                        return;
                    }
                    row.container.classList.add(`${className}-row`);
                    const div = document.createElement('div');
                    div.classList.add(`${className}-row-title`);
                    const title = row.createTitle();
                    const avatar = avatarNew({
                        peerId: info.peerId,
                        middleware: this.middlewareHelper.get(),
                        size: 32
                    });
                    const peerTitle = new PeerTitle();
                    const peerTitlePromise = peerTitle.update({
                        peerId: info.peerId,
                        onlyFirstName: true
                    });
                    title.append(peerTitle.element);
                    loadPromises.push(avatar.readyThumbPromise, peerTitlePromise);
                    div.append(avatar.node, title);
                    row.container.append(div);
                },
                rightButtonIcon: 'group_filled',
                onAnyChange: () => {
                    this.updateReactionTitle();
                    onAnyChange();
                },
                onExpand: () => {
                    const duration = 300;
                    const startTime = Date.now();
                    animate(() => {
                        this.scrollable.onScroll();
                        const progress = Math.min((Date.now() - startTime) / duration, 1);
                        return progress < 1;
                    });
                }
            });
            const createdFields = fields.map((field) => {
                const created = checkboxFields.createField(field);
                return created === null || created === void 0 ? void 0 : created.nodes;
            }).filter(Boolean);
            const hasBanAction = fields.some((field) => field.action === 'ban');
            let chatPermissionsContainer;
            if (hasBanAction) {
                chatPermissionsContainer = document.createElement('div');
                this.chatPermissions = new ChatPermissions({
                    appendTo: chatPermissionsContainer,
                    chatId: peerId.toChatId(),
                    listenerSetter: this.listenerSetter
                }, this.managers);
            }
            let onAnyChange;
            this.appendSolid(() => {
                const [banning, setBanning] = createSignal([]);
                const [communityBanning, setCommunityBanning] = createSignal(false);
                const [collapsed, setCollapsed] = createSignal(true);
                const collapsedName = () => collapsed() ?
                    (banning().length === 1 ? 'DeleteToggleRestrictUser' : 'DeleteToggleRestrictUsers') :
                    (banning().length === 1 ? 'DeleteToggleBanUser' : 'DeleteToggleBanUsers');
                onAnyChange = () => {
                    const peerIds = fields
                        .filter((field) => field.action === 'ban' && field.checkboxField.checked && field.peerId)
                        .map(({ peerId }) => peerId);
                    setBanning(peerIds);
                    setCommunityBanning(fields.some((field) => {
                        return field.action === 'communityBan' &&
                            field.checkboxField.checked;
                    }));
                };
                createEffect(() => {
                    if (!banning().length) {
                        setCollapsed(true);
                    }
                });
                createEffect(() => {
                    if (!hasBanAction) {
                        return;
                    }
                    const field = fields.find((field) => field.action === 'ban' && (isSinglePeer ? true : !field.peerId));
                    const i18nElement = I18n.weakMap.get(field.row.title.firstElementChild);
                    this.restricting = !collapsed();
                    i18nElement.compareAndUpdate({
                        key: collapsed() ?
                            (isSinglePeer ? 'DeleteBan' : 'DeleteBanUsers') :
                            (isSinglePeer ? 'DeleteRestrict' : 'DeleteRestrictUsers')
                    });
                });
                createEffect(() => {
                    if (!collapsed()) {
                        const duration = 300;
                        const startTime = Date.now();
                        const scrollPosition = this.scrollable.scrollPosition + this.scrollable.clientSize;
                        const scrollHeight = this.scrollable.scrollSize;
                        const path = 712 + scrollHeight - scrollPosition;
                        animate(() => {
                            const progress = Math.min((Date.now() - startTime) / duration, 1);
                            const newScrollPosition = scrollPosition + path * progress;
                            this.scrollable.scrollPosition = newScrollPosition;
                            return progress < 1;
                        });
                    }
                });
                // let lastRowRef: HTMLElement;
                return (<>
          {!!createdFields.length &&
                        <Section name="DeleteAdditionalActions" noShadow noDelimiter>
              {flatten(createdFields)}
            </Section>}
          <Show when={communityBanning() &&
                        moderateOptions.communityChatsCount}>
            <Section noShadow noDelimiter>
              <Row>
                <Row.Subtitle>
                  {i18n('Community.BanFromCommunityInfo', [
                        moderateOptions.communityChatsCount
                    ])}
                </Row.Subtitle>
              </Row>
            </Section>
          </Show>
          {hasBanAction && <>
            <Section class={`${className}-permissions`} name="UserRestrictionsCanDoUsers" nameArgs={[banning().length]} noShadow style={{
                            // 'max-height': collapsed() ? '0px' : ((chatPermissionsContainer.childElementCount - 1) * 48) + 40 + 'px'
                            'max-height': collapsed() ? '0px' : '712px'
                        }}>
              {chatPermissionsContainer}
            </Section>
            <Section classList={{ hide: !banning().length }}>
              <Row ref={(e) => {
                            // lastRowRef = e;
                            e.classList.add('primary');
                        }} clickable={() => {
                            setCollapsed((v) => !v);
                        }} color="primary">
                <Row.Title>
                  <div class={classNames(`${className}-expand-row`, !collapsed() && 'is-expanded')}>
                    {i18n(collapsedName())}
                    <IconTsx icon="down" class={`${className}-expand-row-icon`}/>
                  </div>
                </Row.Title>
              </Row>
            </Section>
          </>}
        </>);
            });
            yield Promise.all(loadPromises);
            this.show();
        });
    }
}

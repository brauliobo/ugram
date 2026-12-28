import {mountVueRegion} from '@/vue';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import {avatarNew} from '@components/avatarNew';
import CheckboxFields from '@components/checkboxFields';
import confirmationPopup from '@components/confirmationPopup';
import PeerTitle from '@components/peerTitle';
import PopupElement, {addCancelButton} from '@components/popups';
import DeleteMegagroupMessagesPopup from '@components/popups/DeleteMegagroupMessagesPopup.vue';
import {ChatPermissions} from '@components/sidebarRight/tabs/groupPermissions/sharedPermissions';
import StackedAvatars from '@components/stackedAvatars';
import {toastNew} from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {animate} from '@helpers/animation';
import filterUnique from '@helpers/array/filterUnique';
import flatten from '@helpers/array/flatten';
import I18n, {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';

const className = 'popup-delete-megagroup-messages';

const getNoModerateOptions = () => ({
  reportSpam: false,
  reportReaction: false,
  deleteAllMessages: false,
  deleteAllReactions: false,
  banOrRestrict: false
});

function getCommunityId(managers, peerId) {
  return managers.appCommunitiesManager?.getPeerLinkedCommunityId(peerId);
}

async function getCommunityModerateOptions(managers, peerId) {
  const communitiesManager = managers.appCommunitiesManager;
  if(!communitiesManager) {
    return {};
  }
  const communityId = await getCommunityId(managers, peerId);
  const canBanFromCommunity = !!communityId &&
    (await communitiesManager.hasRights(communityId, 'ban_users').catch(() => false));
  if(!canBanFromCommunity) {
    return {};
  }
  const communityFull = await Promise.resolve(
    managers.appProfileManager.getChatFull(communityId)
  ).catch(() => undefined);
  return {
    communityId,
    communityChatsCount: communityFull?._ === 'communityFull' ?
      communityFull.linked_peers.length :
      undefined
  };
}

export default class PopupDeleteMegagroupMessages extends PopupElement {
  updateReactionTitle() {
    if(!this.reaction || !this.fields) {
      return;
    }
    const isChecked = (action) => this.fields.some((field) => {
      return field.peerId === this.reaction.participantPeerId &&
        field.action === action &&
        field.checkboxField?.checked;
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
    void this.construct();
  }

  async onConfirmClick() {
    const byPeers = this.fields.reduce((acc, field) => {
      if(field.peerId === undefined || field.action === 'deleteOptions' || !field.checkboxField.checked) {
        return acc;
      }
      let set = acc.get(field.peerId);
      if(!set) {
        acc.set(field.peerId, set = new Set());
      }
      set.add(field.action);
      return acc;
    }, new Map());

    const mids = this.messages.length ?
      this.messages.map(({mid}) => mid) :
      [this.reaction.message.mid];
    const peerId = this.reaction?.message.peerId ?? this.messages[0].peerId;
    const deleteOriginReactions = !!this.reaction &&
      byPeers.get(this.reaction.participantPeerId)?.has('deleteReactions');
    const {restricting, managers} = this;

    for(const [fromId, actions] of byPeers) {
      if(actions.has('communityBan')) {
        const communityId = await getCommunityId(managers, peerId);
        if(!communityId || !(await this.banFromCommunity(communityId, fromId))) {
          return false;
        }
      }
      const promises = [];
      if(actions.has('ban') && restricting) {
        const rights = this.chatPermissions.takeOut();
        promises.push(managers.appChatsManager.editBanned(peerId.toChatId(), fromId, rights));
      } else if(actions.has('ban')) {
        promises.push(managers.appChatsManager.kickFromChannel(peerId.toChatId(), fromId));
      }
      if(actions.has('report')) {
        if(this.reaction && this.reportReaction && fromId === this.reaction.participantPeerId) {
          promises.push(managers.appReactionsManager.reportParticipantReaction({
            peerId,
            mid: this.reaction.message.mid,
            participantPeerId: fromId
          }));
        } else {
          promises.push(managers.appMessagesManager.reportSpamMessages(peerId, fromId, mids));
        }
      }
      if(actions.has('delete')) {
        promises.push(managers.appMessagesManager.doFlushHistory({
          peerId,
          justClear: false,
          revoke: true,
          participantPeerId: fromId
        }));
      }
      if(actions.has('deleteReactions')) {
        promises.push(managers.appReactionsManager.deleteParticipantReactions({
          peerId,
          participantPeerId: fromId,
          ...(this.reaction?.participantPeerId === fromId ? {
            originMid: this.reaction.message.mid,
            knownReaction: this.reaction.knownReaction
          } : {})
        }));
      }
    }

    if(this.reaction && !deleteOriginReactions) {
      managers.appReactionsManager.deleteParticipantReaction({
        peerId,
        mid: this.reaction.message.mid,
        participantPeerId: this.reaction.participantPeerId,
        knownReaction: this.reaction.knownReaction
      });
    }
    if(this.messages.length) {
      managers.appMessagesManager.deleteMessages(peerId, mids, true);
    }
    this.onConfirm?.();
    return true;
  }

  async banFromCommunity(communityId, participantId) {
    try {
      const joinedChats = await this.managers.appCommunitiesManager
        .getParticipantJoinedChats({communityId, participantId});
      if(joinedChats.creator_chat_ids.length) {
        const title = await getPeerTitle({
          peerId: participantId,
          plainText: true,
          onlyFirstName: true
        });
        try {
          await confirmationPopup({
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
        } catch(_) {
          return false;
        }
      }
      await this.managers.appCommunitiesManager.toggleParticipantBanned({
        communityId,
        participantId
      });
      toastNew({
        langPackKey: 'Community.Banned',
        langPackArguments: [
          await getPeerTitle({
            peerId: participantId,
            plainText: true,
            onlyFirstName: true
          })
        ]
      });
      return true;
    } catch(error) {
      console.error('ban participant from community error', error);
      toastNew({langPackKey: 'Error.AnError'});
      return false;
    }
  }

  async getModerateOptions(peerId) {
    if(!this.reaction) {
      return {
        reportSpam: true,
        reportReaction: false,
        deleteAllMessages: true,
        deleteAllReactions: true,
        banOrRestrict: true,
        ...(await getCommunityModerateOptions(this.managers, peerId))
      };
    }
    const participantPeerId = this.reaction.participantPeerId;
    if(participantPeerId === peerId || participantPeerId === rootScope.myId) {
      return getNoModerateOptions();
    }
    const chatId = peerId.toChatId();
    if(participantPeerId.isAnyChat()) {
      const participantFull = await this.managers.appProfileManager
        .getChatFull(participantPeerId.toChatId())
        .catch(() => undefined);
      if(participantFull?.linked_chat_id === chatId) {
        return getNoModerateOptions();
      }
    }
    const [chat, canDeleteMessages, canBanUsers, isPublic] = await Promise.all([
      this.managers.appChatsManager.getChat(chatId),
      this.managers.appChatsManager.hasRights(chatId, 'delete_messages'),
      this.managers.appChatsManager.hasRights(chatId, 'ban_users'),
      this.managers.appChatsManager.isPublic(chatId)
    ]);
    const isChannel = chat?._ === 'channel';
    const isMegagroup = isChannel && !!chat.pFlags.megagroup;
    let banOrRestrict = false;
    if(isChannel && canBanUsers) {
      if(chat.pFlags.creator) {
        banOrRestrict = true;
      } else {
        const participant = await this.managers.appProfileManager
          .getParticipant(chatId, participantPeerId)
          .catch(() => undefined);
        banOrRestrict = !!participant && canEditAdmin(chat, participant, rootScope.myId);
      }
    }
    return {
      reportSpam: isChannel,
      reportReaction: isMegagroup && isPublic,
      deleteAllMessages: isChannel && canDeleteMessages,
      deleteAllReactions: canDeleteMessages,
      banOrRestrict,
      ...(isChannel ? await getCommunityModerateOptions(this.managers, peerId) : {})
    };
  }

  async construct() {
    const fromPeerIds = this.reaction ?
      [this.reaction.participantPeerId] :
      filterUnique(this.messages.map(({fromId}) => fromId));
    const peerId = this.reaction?.message.peerId ?? this.messages[0].peerId;
    const stackedAvatars = new StackedAvatars({
      middleware: this.middlewareHelper.get(),
      avatarSize: 32
    });
    const loadPromises = [];
    stackedAvatars.render(fromPeerIds.slice(0, 3), loadPromises);
    stackedAvatars.container.classList.add(`${className}-avatars`);
    this.header.prepend(stackedAvatars.container);

    const isSinglePeer = fromPeerIds.length === 1;
    const moderateOptions = await this.getModerateOptions(peerId);
    this.reportReaction = moderateOptions.reportReaction;
    const deletePeerTitle = isSinglePeer ?
      await wrapPeerTitle({peerId: fromPeerIds[0], onlyFirstName: true}) :
      undefined;

    const actions = [];
    if(moderateOptions.reportSpam) {
      actions.push({
        action: 'report',
        peerIds: fromPeerIds,
        langKey: 'DeleteReportSpam'
      });
    }
    if(!isSinglePeer) {
      if(moderateOptions.deleteAllMessages) {
        actions.push({
          action: 'delete',
          peerIds: fromPeerIds,
          langKey: 'DeleteAllMessages'
        });
      }
      if(moderateOptions.deleteAllReactions) {
        actions.push({
          action: 'deleteReactions',
          peerIds: fromPeerIds,
          langKey: 'DeleteAllReactions'
        });
      }
    }
    if(moderateOptions.banOrRestrict) {
      actions.push({
        action: 'ban',
        peerIds: fromPeerIds,
        langKey: isSinglePeer ? 'DeleteBan' : 'DeleteBanUsers',
        langArgs: isSinglePeer ? [await wrapPeerTitle({peerId: fromPeerIds[0], onlyFirstName: true})] : undefined
      });
    }
    if(
      isSinglePeer &&
      fromPeerIds[0].isUser() &&
      fromPeerIds[0] !== rootScope.myId &&
      moderateOptions.communityId
    ) {
      actions.push({
        action: 'communityBan',
        peerIds: fromPeerIds,
        langKey: 'Community.BanFromCommunity'
      });
    }

    const nameStart = 'delete-fields';
    const join = (...args) => [nameStart, ...args].join('-');
    const wrap = (item) => {
      const nested = isSinglePeer ? [] : item.peerIds.map((itemPeerId) => ({
        action: item.action,
        name: join(item.action, '' + itemPeerId),
        peerId: itemPeerId,
        peerRow: true
      }));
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
    if(isSinglePeer) {
      const nested = [];
      if(moderateOptions.deleteAllMessages) {
        nested.push({
          action: 'delete',
          text: 'DeleteAllMessages',
          name: join('delete', '' + fromPeerIds[0]),
          peerId: fromPeerIds[0]
        });
      }
      if(moderateOptions.deleteAllReactions) {
        nested.push({
          action: 'deleteReactions',
          text: 'DeleteAllReactions',
          name: join('deleteReactions', '' + fromPeerIds[0]),
          peerId: fromPeerIds[0]
        });
      }
      if(nested.length) {
        const useDeleteOptions = nested.length > 1;
        const deleteOptionsField = useDeleteOptions ? {
          action: 'deleteOptions',
          text: 'DeleteAllFrom',
          textArgs: [deletePeerTitle],
          nested,
          name: join('deleteOptions'),
          nestedRightButtonIcon: false
        } : nested[0];
        if(useDeleteOptions) {
          deleteOptionsField.setNestedCounter = (count) => {
            deleteOptionsField.nestedCounter.textContent = `${count}/${nested.length}`;
          };
        }
        const reportIndex = fields.findIndex((field) => field.action === 'report');
        fields.splice(reportIndex + 1, 0, deleteOptionsField, ...(useDeleteOptions ? nested : []));
      }
    }

    this.fields = fields;
    const stateListeners = new Set();
    const notifyState = () => {
      const banningCount = fields.filter(
        (field) => field.action === 'ban' && field.checkboxField.checked && field.peerId
      ).length;
      const communityBanning = fields.some(
        (field) => field.action === 'communityBan' && field.checkboxField.checked
      );
      for(const listener of stateListeners) {
        listener({banningCount, communityBanning});
      }
    };

    const checkboxFields = new CheckboxFields({
      fields,
      listenerSetter: this.listenerSetter,
      round: true,
      onRowCreation: (row, info) => {
        if(!info.nestedTo || !info.peerRow) {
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
        notifyState();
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

    const createdFields = flatten(
      fields.map((field) => checkboxFields.createField(field)?.nodes).filter(Boolean)
    );
    const hasBanAction = fields.some((field) => field.action === 'ban');
    let chatPermissionsContainer;
    if(hasBanAction) {
      chatPermissionsContainer = document.createElement('div');
      this.chatPermissions = new ChatPermissions({
        appendTo: chatPermissionsContainer,
        chatId: peerId.toChatId(),
        listenerSetter: this.listenerSetter
      }, this.managers);
    }

    const host = document.createElement('div');
    host.style.display = 'contents';
    this.scrollable.append(host);

    const mounted = mountVueRegion({
      component: DeleteMegagroupMessagesPopup,
      target: host,
      props: {
        className,
        createdFields,
        hasBanAction,
        communityChatsCount: moderateOptions.communityChatsCount,
        chatPermissionsContainer,
        subscribeState: (listener) => {
          stateListeners.add(listener);
          return () => stateListeners.delete(listener);
        },
        onRestrictingChange: (isRestricting) => {
          this.restricting = isRestricting;
          if(!hasBanAction) return;
          const banField = fields.find(
            (field) => field.action === 'ban' && (isSinglePeer ? true : !field.peerId)
          );
          const i18nElement = banField?.row?.title?.firstElementChild &&
            I18n.weakMap.get(banField.row.title.firstElementChild);
          i18nElement?.compareAndUpdate({
            key: !isRestricting ?
              (isSinglePeer ? 'DeleteBan' : 'DeleteBanUsers') :
              (isSinglePeer ? 'DeleteRestrict' : 'DeleteRestrictUsers')
          });
        },
        onExpandPermissions: () => {
          const duration = 300;
          const startTime = Date.now();
          const scrollPosition = this.scrollable.scrollPosition + this.scrollable.clientSize;
          const scrollHeight = this.scrollable.scrollSize;
          const path = 712 + scrollHeight - scrollPosition;
          animate(() => {
            const progress = Math.min((Date.now() - startTime) / duration, 1);
            this.scrollable.scrollPosition = scrollPosition + path * progress;
            return progress < 1;
          });
        }
      }
    });

    this.addEventListener('closeAfterTimeout', () => {
      mounted.unmount();
    });

    await Promise.all(loadPromises);
    this.show();
  }
}

import {mountVueRegion} from '@/vue';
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
import backend from '@backend';
import {ChatRight, PeerFullKind} from '@backend/model';

const className = 'popup-delete-megagroup-messages';

const getNoModerateOptions = () => ({
  reportSpam: false,
  reportReaction: false,
  deleteAllMessages: false,
  deleteAllReactions: false,
  banOrRestrict: false
});

function getCommunityId(peerId) {
  return backend.communities.getPeerLinkedCommunityId(peerId);
}

async function getCommunityModerateOptions(peerId) {
  const communityId = await getCommunityId(peerId);
  const canBanFromCommunity = !!communityId &&
    (await backend.communities.can(communityId.toPeerId(true), ChatRight.BAN_USERS));
  if(!canBanFromCommunity) {
    return {};
  }
  const communityFull = await Promise.resolve(
    backend.profile.getFull({peerId: communityId.toPeerId(true)})
  ).catch(() => undefined);
  return {
    communityId,
    communityChatsCount: backend.model.peer.fullKind(communityFull) === PeerFullKind.COMMUNITY ?
      backend.model.peer.communityLinkedPeers(communityFull).length :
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
      [backend.model.message.id(this.reaction.message)];
    const peerId = this.reaction?.message.peerId ?? this.messages[0].peerId;
    const deleteOriginReactions = !!this.reaction &&
      byPeers.get(this.reaction.participantPeerId)?.has('deleteReactions');
    const {restricting} = this;

    for(const [fromId, actions] of byPeers) {
      if(actions.has('communityBan')) {
        const communityId = await getCommunityId(peerId);
        if(!communityId || !(await this.banFromCommunity(communityId, fromId))) {
          return false;
        }
      }
      const promises = [];
      if(actions.has('ban') && restricting) {
        const rights = this.chatPermissions.takeOut();
        promises.push(backend.chats.editBanned({peerId, member: fromId, restrictions: rights}));
      } else if(actions.has('ban')) {
        promises.push(backend.chats.removeMember(peerId, fromId));
      }
      if(actions.has('report')) {
        if(this.reaction && this.reportReaction && fromId === this.reaction.participantPeerId) {
          promises.push(backend.reactions.reportParticipantReaction({
            peerId,
            mid: backend.model.message.id(this.reaction.message),
            participantPeerId: fromId
          }));
        } else {
          promises.push(backend.messages.reportSpamMessages({peerId, participantPeerId: fromId, messageIds: mids}));
        }
      }
      if(actions.has('delete')) {
        promises.push(backend.messages.clearHistory({
          peerId,
          justClear: false,
          revoke: true,
          participantPeerId: fromId
        }));
      }
      if(actions.has('deleteReactions')) {
        promises.push(backend.reactions.deleteParticipantReactions({
          peerId,
          participantPeerId: fromId,
          ...(this.reaction?.participantPeerId === fromId ? {
            originMid: backend.model.message.id(this.reaction.message),
            knownReaction: this.reaction.knownReaction
          } : {})
        }));
      }
    }

    if(this.reaction && !deleteOriginReactions) {
      backend.reactions.deleteParticipantReaction({
        peerId,
        mid: backend.model.message.id(this.reaction.message),
        participantPeerId: this.reaction.participantPeerId,
        knownReaction: this.reaction.knownReaction
      });
    }
    if(this.messages.length) {
      backend.messages.delete({peerId, messageIds: mids, forEveryone: true});
    }
    this.onConfirm?.();
    return true;
  }

  async banFromCommunity(communityId, participantId) {
    try {
      const joinedChats = await backend.communities.getParticipantJoinedChats({communityId, participantId});
      if(joinedChats.creatorChatIds.length) {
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
              joinedChats.creatorChatIds.length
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
      await backend.communities.toggleParticipantBanned({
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
        ...(await getCommunityModerateOptions(peerId))
      };
    }
    const participantPeerId = this.reaction.participantPeerId;
    if(participantPeerId === peerId || participantPeerId === backend.session.peekMyId()) {
      return getNoModerateOptions();
    }
    const chatId = peerId.toChatId();
    if(participantPeerId.isAnyChat()) {
      const participantFull = await backend.profile.getFull({peerId: participantPeerId})
        .catch(() => undefined);
      if(backend.model.peer.linkedDiscussionPeerId(participantFull) === peerId) {
        return getNoModerateOptions();
      }
    }
    const chat = await backend.peers.get(peerId);
    const canDeleteMessages = backend.model.peer.hasRights(chat, ChatRight.DELETE_MESSAGES);
    const canBanUsers = backend.model.peer.hasRights(chat, ChatRight.BAN_USERS);
    const isPublic = backend.model.peer.activeUsernames(chat).length > 0;
    const isChannel = backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat);
    const isMegagroup = isChannel && backend.model.peer.isMegagroup(chat);
    let banOrRestrict = false;
    if(isChannel && canBanUsers) {
      if(backend.model.peer.isCreator(chat)) {
        banOrRestrict = true;
      } else {
        const participant = await backend.chats.getParticipant(chatId.toPeerId(true), participantPeerId)
          .catch(() => undefined);
        banOrRestrict = !!participant && backend.model.participant.canEditAdmin(chat, participant, backend.session.peekMyId());
      }
    }
    return {
      reportSpam: isChannel,
      reportReaction: isMegagroup && isPublic,
      deleteAllMessages: isChannel && canDeleteMessages,
      deleteAllReactions: canDeleteMessages,
      banOrRestrict,
      ...(isChannel ? await getCommunityModerateOptions(peerId) : {})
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
      fromPeerIds[0] !== backend.session.peekMyId() &&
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
      });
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

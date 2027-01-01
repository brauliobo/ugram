import {appImManager} from '@lib/appImManagerInstance';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {scaffoldVueTabEventable} from '@components/vueTabs/scaffoldVueTabEventable';
import rootScope from '@lib/rootScope';
import {getChatInviteLinksInitArgs} from '@components/sidebarRight/tabs/chatInviteLinkShared';
import {createAppGroupPermissionsVueTab} from '@components/vueTabs/groupPermissionsRegistration';
import PopupElement from '@components/popups';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import {openUserPermissionsTab} from '@components/vueTabs/userPermissionsNavigation';
import {createTabBridge} from '@components/solidJsTabs/tabs/tabBridge';
import backend from '@backend';

function createParticipantListTabProps(tab, payload) {
  return {
    tab: createTabBridge(tab, {
      container: tab.container,
      content: tab.content,
      middleware: tab.middlewareHelper.get(),
      slider: tab.slider
    }),
    payload
  };
}

export const AppDirectMessagesTab = scaffoldVueTab({
  title: 'ChannelDirectMessages.Settings.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/DirectMessagesTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        title: this.title,
        listenerSetter: this.listenerSetter,
        scrollable: this.scrollable
      }),
      payload
    };
  }
});

export const AppNewChannelTab = scaffoldVueTab({
  title: 'NewChannel',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/NewChannelTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        slider: this.slider
      }),
      payload
    };
  }
});
AppNewChannelTab.noSame = true;

export const AppNewGroupTab = scaffoldVueTab({
  title: 'NewGroup',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/NewGroupTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        title: this.title,
        container: this.container,
        content: this.content,
        slider: this.slider,
        middleware: this.middlewareHelper.get()
      }),
      payload,
      navigation: {
        openChat: (chatId) => appImManager.setInnerPeer({peerId: chatId.toPeerId(true)})
      }
    };
  }
});
AppNewGroupTab.noSame = true;

export const AppRemovedUsersTab = scaffoldVueTabEventable({
  title: 'ChannelBlacklist',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/RemovedUsersTab.vue'),
  getComponentProps: function(payload) {
    return createParticipantListTabProps(this, payload);
  }
});

export const AppChatRequestsTab = scaffoldVueTabEventable({
  title: 'MemberRequests',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChatRequestsTab.vue'),
  getComponentProps: function(chatId) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        title: this.title,
        middleware: this.middlewareHelper.get(),
        eventListener: this.eventListener
      }),
      chatId,
      navigation: {
        openPeer: async(peerId) => {
          await appImManager.setInnerPeer({peerId});
        }
      }
    };
  }
});

export const AppChatReactionsTab = scaffoldVueTabEventable({
  title: 'Reactions',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChatReactionsTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {container: this.container}),
      chatId: payload.chatId
    };
  }
});

export const AppChatMembersTab = scaffoldVueTabEventable({
  title: 'GroupMembers',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChatMembersTab.vue'),
  getComponentProps: function(chatId) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        title: this.title,
        scrollable: this.scrollable,
        slider: this.slider,
        middleware: this.middlewareHelper.get(),
        listenerSetter: this.listenerSetter
      }),
      chatId
    };
  }
});

export const AppChatAdministratorsTab = scaffoldVueTabEventable({
  title: 'PeerInfo.Administrators',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChatAdministratorsTab.vue'),
  getComponentProps: function(payload) {
    return createParticipantListTabProps(this, payload);
  }
});

export const AppEditTopicTab = scaffoldVueTab({
  title: (p) => p.threadId ? 'ForumTopic.Title.Edit' : 'NewTopic',
  getComponentModule: () => import('@components/vueTabs/EditTopicTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {container: this.container}),
      payload,
      navigation: {
        openTopic: (peerId, threadId) => appImManager.setInnerPeer({peerId, threadId})
      }
    };
  }
});

export const AppChatDiscussionTab = scaffoldVueTabEventable({
  title: 'DiscussionController.Channel.Title',
  getComponentModule: () => import('@components/vueTabs/ChatDiscussionTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        title: this.title,
        container: this.container,
        content: this.content,
        middleware: this.middlewareHelper.get()
      }),
      payload,
      navigation: {
        openPeer: async(peerId) => {
          await appImManager.setInnerPeer({peerId});
        }
      },
      handleChannelsTooMuch,
      createGroup: async({title, onCreated}) => {
        const subTab = this.slider.createTab(AppNewGroupTab);
        await subTab.open({
          peerIds: [],
          onCreate: onCreated,
          openAfter: false,
          title,
          asChannel: true
        });
      },
      removeFromHistory: () => this.slider.removeTabFromHistory(this)
    };
  }
});

export const AppChatTypeTab = scaffoldVueTabEventable({
  title: 'ChannelType',
  getComponentModule: () => import('@components/vueTabs/ChatTypeTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        title: this.title,
        scrollable: this.scrollable,
        listenerSetter: this.listenerSetter,
        middleware: this.middlewareHelper.get(),
        slider: this.slider
      }),
      payload
    };
  }
});

export const AppIncludedChatsTab = scaffoldVueTab({
  title: (p) => p.type === 'included' ? 'FilterAlwaysShow' : 'FilterNeverShow',
  getComponentModule: () => import('@components/vueTabs/IncludedChatsTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        title: this.title,
        listenerSetter: this.listenerSetter,
        middleware: this.middlewareHelper.get()
      }),
      filter: payload.filter,
      type: payload.type,
      onSetFilter: payload.onSetFilter
    };
  }
});

export const AppSharedFolderTab = scaffoldVueTabEventable({
  title: 'SharedFolder.Edit.Title',
  getComponentModule: () => import('@components/vueTabs/SharedFolderTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        title: this.title,
        listenerSetter: this.listenerSetter,
        middleware: this.middlewareHelper.get()
      }),
      payload,
      onDelete: () => this.eventListener.dispatchEvent('delete'),
      onEdit: (chatlistInvite) => this.eventListener.dispatchEvent('edit', chatlistInvite)
    };
  }
});

export const AppGroupPermissionsTab = createAppGroupPermissionsVueTab({
  openPermissions: openUserPermissionsTab
});

export const AppEditChatInviteLinkTab = scaffoldVueTabEventable({
  title: (p) => p.invite ? 'InviteLinks.Edit' : 'NewLink',
  getComponentModule: () => import('@components/vueTabs/EditChatInviteLinkTab.vue'),
  getComponentProps: async function(payload) {
    const limits = await backend.session.getLimits();
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content
      }),
      payload,
      config: {
        starsSubscriptionAmountMax: limits.subscriptionStars,
        starsUsdSellRate: limits.starsUsdSellRate
      },
      onFinish: (chatInvite) => this.eventListener.dispatchEvent('finish', chatInvite)
    };
  }
});

export const AppChatInviteLinkTab = scaffoldVueTabEventable({
  title: 'InviteLink',
  getComponentModule: () => import('@components/vueTabs/ChatInviteLinkTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        title: this.title
      }),
      payload,
      navigation: {
        openEditor: (invite) => {
          const editor = this.slider.createTab(AppEditChatInviteLinkTab);
          return editor.open({chatId: payload.chatId, invite});
        },
        openPeer: async(peerId) => {
          await appImManager.setInnerPeer({peerId});
        }
      }
    };
  }
});

function openChatInviteEditor(slider, chatId, invite, onFinish) {
  const editor = slider.createTab(AppEditChatInviteLinkTab);
  if(onFinish) {
    editor.eventListener.addEventListener('finish', onFinish, {once: true});
  }
  return editor.open({chatId, invite});
}

function openChatInviteDetail(slider, chatId, chatInvite, onChanged) {
  const detail = slider.createTab(AppChatInviteLinkTab);
  const actions = {
    editLink: () => {
      void openChatInviteEditor(slider, chatId, chatInvite, () => {
        onChanged?.();
        detail.close();
      });
    },
    revokeLink: async() => {
      await backend.invites.edit({
        peerId: chatId.toPeerId(true),
        link: chatInvite.link,
        revoked: true
      });
      onChanged?.();
      detail.close();
    },
    deleteLink: async() => {
      await backend.invites.delete(chatId.toPeerId(true), chatInvite.link);
      onChanged?.();
      detail.close();
    }
  };
  return detail.open({
    chatId,
    chatInvite,
    menuButtons: [],
    actions
  });
}

export const AppChatInviteLinksTab = Object.assign(scaffoldVueTabEventable({
  title: 'InviteLinks',
  getComponentModule: () => import('@components/vueTabs/ChatInviteLinksTab.vue'),
  getComponentProps: function(payload) {
    const notifyRefresh = () => this.eventListener.dispatchEvent('refresh');
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        scrollable: {container: this.scrollable.container},
        eventListener: this.eventListener
      }),
      payload,
      navigation: {
        openInvite: (invite) => openChatInviteDetail(this.slider, payload.chatId, invite, notifyRefresh),
        openEditor: (invite) => openChatInviteEditor(this.slider, payload.chatId, invite, notifyRefresh),
        createInvite: () => openChatInviteEditor(this.slider, payload.chatId, undefined, notifyRefresh),
        openAdmin: (adminId) => {
          const constructor = this.constructor;
          return this.slider.createTab(constructor).open({
            chatId: payload.chatId,
            adminId,
            p: getChatInviteLinksInitArgs(payload.chatId, adminId)
          });
        }
      }
    };
  }
}), {getInitArgs: getChatInviteLinksInitArgs});

export const AppEditChatTab = scaffoldVueTab({
  title: 'Edit',
  getComponentModule: () => import('@components/vueTabs/EditChatTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        slider: this.slider
      }),
      payload,
      navigation: {
        openInviteLinks: (chatId) => this.slider.createTab(AppChatInviteLinksTab).open({
          chatId,
          p: getChatInviteLinksInitArgs(chatId)
        }),
        openChatType: (chatId, chatFull) => this.slider.createTab(AppChatTypeTab).open({chatId, chatFull}),
        openAdministrators: (chatId) => this.slider.createTab(AppChatAdministratorsTab).open({chatId}),
        openMembers: (chatId) => this.slider.createTab(AppChatMembersTab).open(chatId),
        openRemovedUsers: (chatId) => this.slider.createTab(AppRemovedUsersTab).open({chatId}),
        openRequests: (chatId) => this.slider.createTab(AppChatRequestsTab).open(chatId),
        openReactions: (chatId) => this.slider.createTab(AppChatReactionsTab).open({chatId})
      },
      onDelete: async() => {
        PopupElement.createPopup(PopupDeleteDialog, payload.chatId.toPeerId(true), undefined, (promise) => {
          promise.then(() => this.close(), () => {});
        });
      }
    };
  }
});

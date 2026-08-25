import {mountVueRegion, VueRegionMode} from '@/vue';
import {ForumTab} from '@components/forumTab/forumTab';
import CommunityForumSurface from '@components/forumTab/CommunityForumSurface.vue';
import appSidebarLeft from '@components/sidebarLeft';
import appImManager from '@lib/appImManager';
import {toast} from '@components/toast';
import {i18n} from '@lib/langPack';
import {showCommunityMutePopup, unmuteCommunity} from '@components/communities/communityMute';
import openCommunityPendingRequests from '@components/communities/openCommunityPendingRequests';
import openCommunityLinkedChat from '@components/communities/openCommunityLinkedChat';
import {AppAddChatToCommunityTab, AppEditCommunityTab} from '@components/solidJsTabs/tabs';

export class CommunityForumTab extends ForumTab {
  constructor() {
    super(...arguments);
    this.joiningPeerIds = new Set();
    this.openLinkedChat = (options) => openCommunityLinkedChat({
      ...options,
      communityId: this.peerId.toChatId(),
      managers: this.managers,
      joiningPeerIds: this.joiningPeerIds,
      openPeer: this.openChat
    });
    this.openPendingRequests = () => openCommunityPendingRequests({
      slider: appSidebarLeft,
      communityId: this.peerId.toChatId()
    });
    this.openAddChat = () => appSidebarLeft.createTab(AppAddChatToCommunityTab).open({
      communityId: this.peerId.toChatId()
    });
    this.openChat = (peerId) => appImManager.setPeer({peerId});
    this.openEdit = async() => {
      if(!await this.managers.appCommunitiesManager.canEditCommunity(this.peerId.toChatId())) return;
      appSidebarLeft.createTab(AppEditCommunityTab).open({communityId: this.peerId.toChatId()});
    };
    this.toggleAsOne = async() => {
      try {
        await this.managers.appCommunitiesManager.toggleCollapsedInDialogs(this.peerId.toChatId(), true);
      } catch(error) {
        toast(error?.type || i18n('Error.AnError'));
      }
    };
    this.isMuted = () => this.managers.appCommunitiesManager.isCommunityMuted(this.peerId.toChatId());
    this.openMute = () => showCommunityMutePopup(this.peerId.toChatId());
    this.unmute = () => unmuteCommunity(this.peerId.toChatId(), this.managers);
  }

  syncInit() {
    super.syncInit();
    this.container.classList.add('community-forum-tab');
    this.createHeaderAvatar();
    const host = document.createElement('div');
    this.scrollable.append(host);
    this.mountHandle = mountVueRegion({
      component: CommunityForumSurface,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        communityId: this.peerId.toChatId(),
        managers: this.managers,
        middleware: this.middlewareHelper.get(),
        openLinkedChat: this.openLinkedChat,
        openPendingRequests: this.openPendingRequests,
        openAddChat: this.openAddChat,
        openEdit: this.openEdit,
        openMute: this.openMute,
        unmute: this.unmute,
        isMuted: this.isMuted,
        close: this._close
      }
    });
  }

  onCloseAfterTimeout() {
    this.mountHandle?.unmount();
    this.mountHandle = undefined;
    super.onCloseAfterTimeout();
  }
}

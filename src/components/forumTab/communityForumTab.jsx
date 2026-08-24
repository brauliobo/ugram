var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createRoot, on } from 'solid-js';
import { render } from 'solid-js/web';
import appDialogsManager from '@lib/appDialogsManager';
import appImManager from '@lib/appImManager';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import { AutonomousCommunityDialogList } from '@components/autonomousDialogList/communityDialogs';
import appSidebarLeft from '@components/sidebarLeft';
import ButtonMenuToggle, { createButtonMenuVisibility } from '@components/buttonMenuToggle';
import { i18n } from '@lib/langPack';
import { toast } from '@components/toast';
import CommunityChats from '@components/forumTab/communityChats';
import { shouldCloseCommunityForum } from '@components/forumTab/communityChatsModel';
import { ForumTab } from '@components/forumTab/forumTab';
import { AppAddChatToCommunityTab, AppEditCommunityTab } from '@components/solidJsTabs/tabs';
import { useCommunity, useCommunityDialog, useJoinedCommunities } from '@stores/communities';
import { showCommunityMutePopup, unmuteCommunity } from '@components/communities/communityMute';
import openCommunityPendingRequests from '@components/communities/openCommunityPendingRequests';
import openCommunityLinkedChat from '@components/communities/openCommunityLinkedChat';
export class CommunityForumTab extends ForumTab {
    constructor() {
        super(...arguments);
        this.membershipCloseRequested = false;
        this.joiningPeerIds = new Set();
        this.openLinkedChat = (options) => __awaiter(this, void 0, void 0, function* () {
            return openCommunityLinkedChat(Object.assign(Object.assign({}, options), { communityId: this.peerId.toChatId(), managers: this.managers, joiningPeerIds: this.joiningPeerIds, openPeer: this.openChat }));
        });
        this.loadPendingRequests = () => {
            if (this.pendingRequestsPromise) {
                return this.pendingRequestsPromise;
            }
            const promise = this.managers.appCommunitiesManager
                .getPeerLinkRequests({
                communityId: this.peerId.toChatId(),
                limit: 100
            })
                .then(() => { })
                .finally(() => {
                if (this.pendingRequestsPromise === promise) {
                    this.pendingRequestsPromise = undefined;
                }
            });
            this.pendingRequestsPromise = promise;
            return promise;
        };
        this.openPendingRequests = () => {
            void openCommunityPendingRequests({
                slider: appSidebarLeft,
                communityId: this.peerId.toChatId()
            });
        };
        this.openAddChat = () => {
            appSidebarLeft.createTab(AppAddChatToCommunityTab).open({
                communityId: this.peerId.toChatId()
            });
        };
        this.openChat = (peerId) => __awaiter(this, void 0, void 0, function* () {
            yield appImManager.setPeer({ peerId });
        });
        this.toggleAsOne = (collapsed) => __awaiter(this, void 0, void 0, function* () {
            try {
                yield this.managers.appCommunitiesManager.toggleCollapsedInDialogs(this.peerId.toChatId(), collapsed);
            }
            catch (error) {
                toast((error === null || error === void 0 ? void 0 : error.type) || i18n('Error.AnError'));
            }
        });
        this.canEditCommunity = () => {
            return this.managers.appCommunitiesManager.canEditCommunity(this.peerId.toChatId());
        };
        this.isMuted = () => {
            return this.managers.appCommunitiesManager.isCommunityMuted(this.peerId.toChatId());
        };
        this.openMute = () => {
            showCommunityMutePopup(this.peerId.toChatId());
        };
        this.unmute = () => {
            void unmuteCommunity(this.peerId.toChatId(), this.managers);
        };
        this.openEdit = () => __awaiter(this, void 0, void 0, function* () {
            if (!(yield this.canEditCommunity())) {
                return;
            }
            appSidebarLeft.createTab(AppEditCommunityTab).open({
                communityId: this.peerId.toChatId()
            });
        });
    }
    syncInit() {
        super.syncInit();
        this.container.classList.add('community-forum-tab');
        // the avatar goes next to both header rows: the title and the chats count
        this.createHeaderAvatar();
        this.xd = new AutonomousCommunityDialogList({
            appDialogsManager,
            communityId: this.peerId.toChatId(),
            middleware: this.middlewareHelper.get()
        });
        const mount = document.createElement('div');
        this.scrollable.append(mount);
        this.dispose = render(() => (<SolidJSHotReloadGuardProvider>
        <CommunityChats tab={this}/>
      </SolidJSHotReloadGuardProvider>), mount);
        const communityId = this.peerId.toChatId();
        this.membershipDispose = createRoot((dispose) => {
            const community = useCommunity(() => communityId);
            const communityDialog = useCommunityDialog(() => communityId);
            const joinedCommunities = useJoinedCommunities();
            let hadCommunityDialog = !!communityDialog();
            createEffect(() => {
                const currentDialog = communityDialog();
                hadCommunityDialog || (hadCommunityDialog = !!currentDialog);
                if (!this.membershipCloseRequested &&
                    shouldCloseCommunityForum({
                        communityId,
                        community: community(),
                        communityDialog: currentDialog,
                        joinedCommunities: joinedCommunities(),
                        hadCommunityDialog
                    })) {
                    this.membershipCloseRequested = true;
                    queueMicrotask(this._close);
                }
            });
            return dispose;
        });
    }
    init(options) {
        const result = super.init(options);
        const buttons = [{
                icon: 'edit',
                text: 'Community.Edit',
                onClick: this.openEdit,
                verify: this.canEditCommunity
            }, {
                icon: 'mute',
                text: 'ChatList.Context.Mute',
                onClick: this.openMute,
                verify: () => __awaiter(this, void 0, void 0, function* () { return !(yield this.isMuted()); })
            }, {
                icon: 'unmute',
                text: 'ChatList.Context.Unmute',
                onClick: this.unmute,
                verify: this.isMuted
            }];
        const menu = ButtonMenuToggle({
            listenerSetter: this.listenerSetter,
            direction: 'bottom-left',
            buttons
        });
        const updateMenuVisibility = createButtonMenuVisibility(menu, buttons);
        const communityId = this.peerId.toChatId();
        this.menuDispose = createRoot((dispose) => {
            const community = useCommunity(() => communityId);
            const communityDialog = useCommunityDialog(() => communityId);
            // our rights in the Community and its notify settings decide what the menu can show
            createEffect(on([community, communityDialog], () => updateMenuVisibility()));
            return dispose;
        });
        this.header.append(menu);
        return result;
    }
    asyncInit() {
        const _super = Object.create(null, {
            asyncInit: { get: () => super.asyncInit }
        });
        return __awaiter(this, void 0, void 0, function* () {
            yield _super.asyncInit.call(this);
        });
    }
    onCloseAfterTimeout() {
        var _a, _b, _c;
        (_a = this.menuDispose) === null || _a === void 0 ? void 0 : _a.call(this);
        this.menuDispose = undefined;
        (_b = this.membershipDispose) === null || _b === void 0 ? void 0 : _b.call(this);
        this.membershipDispose = undefined;
        (_c = this.dispose) === null || _c === void 0 ? void 0 : _c.call(this);
        this.dispose = undefined;
        super.onCloseAfterTimeout();
    }
}

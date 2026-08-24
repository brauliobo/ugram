import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appSidebarRight from '../sidebarRight';
import AppSavedMusicTab from '../sidebarRight/tabs/savedMusic';
import { ChatType } from './chatType';
import apiManagerProxy from '@lib/apiManagerProxy';
import { createChatAudioModel } from './audioModel';
import { mountChatAudioPlate } from './audioVue';
export default function createChatAudio(appImManager, managers) {
    const model = createChatAudioModel({
        playbackController: appMediaPlaybackController,
        openSource: ({ peerId, mid, savedMusicDocId }) => {
            if (savedMusicDocId) {
                const previousTab = appSidebarRight.getTab(AppSavedMusicTab);
                if ((previousTab === null || previousTab === void 0 ? void 0 : previousTab.peerId) === peerId) {
                    appSidebarRight.toggleSidebar(true);
                    return;
                }
                const tab = appSidebarRight.createTab(AppSavedMusicTab);
                tab.peerId = peerId;
                tab.open();
                appSidebarRight.toggleSidebar(true);
                if (previousTab) {
                    setTimeout(() => previousTab.close(), 300);
                }
                return;
            }
            const searchContext = appMediaPlaybackController.getSearchContext();
            appImManager.setInnerPeer({
                peerId,
                lastMsgId: mid,
                type: searchContext.isScheduled ? ChatType.Scheduled : undefined,
                threadId: searchContext.threadId
            });
        },
        toggleActivity: (active) => {
            apiManagerProxy.invokeVoid('toggleUninteruptableActivity', {
                activity: 'PlayingMedia',
                active
            });
        }
    });
    // Keep the legacy manager argument in the public factory signature. The
    // playback model deliberately talks to the framework-neutral controller
    // instead of reaching through the manager proxy from Vue.
    void managers;
    return mountChatAudioPlate(model);
}

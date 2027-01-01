import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appSidebarRight from '../sidebarRight';
import {openSavedMusic} from '@components/sidebarRight/tabs/savedMusic';
import {ChatType} from './chatType';
import {createChatAudioModel} from './audioModel';
import {attachAudioPlaylist} from './audioPlaylist';
import {mountChatAudioPlate} from './audioVue';
import host from '@/host';

export default function createChatAudio(appImManager) {
  const model = createChatAudioModel({
    playbackController: appMediaPlaybackController,
    openSource: ({peerId, mid, savedMusicDocId}) => {
      if(savedMusicDocId) {
        return openSavedMusic(appSidebarRight, peerId);
      }
      const searchContext = appMediaPlaybackController.getSearchContext();
      appImManager.setInnerPeer({
        peerId,
        lastMsgId: mid,
        type: searchContext.isScheduled ? ChatType.Scheduled : undefined,
        threadId: searchContext.threadId
      });
    },
    toggleActivity: (active) => host.workers.setUninterruptibleActivity({
      activity: 'PlayingMedia',
      active
    })
  });
  const plate = mountChatAudioPlate(model);
  const playlist = attachAudioPlaylist({
    host: plate.container,
    model
  });
  return {
    container: plate.container,
    playlist,
    destroy() {
      playlist.destroy();
      plate.destroy();
    }
  };
}

import { createChatAudioModel } from './audioModel';
import { createChatAudioPlaybackFixture } from './audioPlaybackFixture';
import { mountChatAudioPlate } from './audioVue';
export function mountChatAudioE2E() {
    const host = document.createElement('div');
    host.className = 'chat-audio-e2e-host';
    document.body.append(host);
    const fakePlayback = createChatAudioPlaybackFixture();
    let opened = false;
    const model = createChatAudioModel({
        playbackController: fakePlayback.playback,
        openSource: () => opened = true,
        toggleActivity: () => { }
    });
    const plate = mountChatAudioPlate(model);
    host.append(plate.container);
    fakePlayback.start();
    window.__chatAudioVueE2E = {
        setCurrentTime: fakePlayback.setCurrentTime,
        isSourceOpened: () => opened,
        getState: () => model.getState(),
        destroy() {
            plate.destroy();
            host.remove();
        }
    };
}

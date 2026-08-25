import { createChatAudioModel } from './audioModel';
import { createChatAudioPlaybackFixture } from './audioPlaybackFixture';
import { mountChatAudioPlate } from './audioVue';
export function mountChatAudioE2E() {
    const host = document.createElement('div');
    host.className = 'chat-audio-e2e-host';
    host.style.cssText = 'position:fixed;inset:0;width:100vw;z-index:1000;pointer-events:none';
    document.body.append(host);
    const fakePlayback = createChatAudioPlaybackFixture();
    let opened = false;
    const model = createChatAudioModel({
        playbackController: fakePlayback.playback,
        openSource: () => opened = true,
        toggleActivity: () => { }
    });
    const plate = mountChatAudioPlate(model);
    plate.container.style.pointerEvents = 'auto';
    host.append(plate.container);
    fakePlayback.start();
    window.__chatAudioVueE2E = {
        setCurrentTime: fakePlayback.setCurrentTime,
        setPlaybackParams: fakePlayback.setPlaybackParams,
        isSourceOpened: () => opened,
        getState: () => model.getState(),
        getCalls: () => fakePlayback.calls,
        destroy() {
            plate.destroy();
            host.remove();
        }
    };
}

import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@environment/webpSupport', () => ({ default: false }));
vi.mock('@components/peerTitle', () => ({
    default: class MockPeerTitle {
        constructor() {
            this.element = document.createElement('span');
        }
        update() {
            return Promise.resolve();
        }
    }
}));
vi.mock('@helpers/date', () => ({ formatFullSentTime: () => document.createTextNode('sent') }));
vi.mock('@lib/langPack', () => ({ i18n: (key) => document.createTextNode(key) }));
vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({
    default: (text) => {
        const fragment = document.createDocumentFragment();
        fragment.append(text || '');
        return fragment;
    }
}));
vi.mock('@appManagers/utils/messages/getFwdFromName', () => ({ default: () => '' }));
import { createChatAudioModel } from './audioModel';
import { createChatAudioPlaybackFixture } from './audioPlaybackFixture';
describe('chat audio plate model', () => {
    let model;
    afterEach(() => {
        model === null || model === void 0 ? void 0 : model.dispose();
        model = undefined;
    });
    it('tracks the active media, progress, playback speed, repeat, and source action', () => {
        const playbackData = createChatAudioPlaybackFixture();
        const openSource = vi.fn();
        const toggleActivity = vi.fn();
        model = createChatAudioModel({
            playbackController: playbackData.playback,
            openSource,
            toggleActivity
        });
        playbackData.start();
        expect(model.getState()).toMatchObject({
            visible: true,
            titleHtml: expect.stringContaining('E2E track'),
            subtitleHtml: expect.stringContaining('E2E artist'),
            duration: 180,
            progress: 0
        });
        expect(toggleActivity).toHaveBeenCalledWith(true);
        playbackData.setCurrentTime(45);
        expect(model.getState().progress).toBeCloseTo(.25);
        expect(model.getState().timeText).toBe('00:45');
        model.setPlaybackRate(2);
        expect(playbackData.playback.playbackRate).toBe(2);
        expect(model.getState().playbackRate).toBe(2);
        model.toggleRepeat();
        expect(playbackData.playback.round).toBe(true);
        expect(model.getState().repeatActive).toBe(true);
        model.openSource();
        expect(openSource).toHaveBeenCalledWith({ peerId: 10, mid: 20, savedMusicDocId: undefined });
    });
    it('seeks through the media element and cleans controller listeners on disposal', () => {
        const playbackData = createChatAudioPlaybackFixture();
        model = createChatAudioModel({
            playbackController: playbackData.playback,
            openSource: () => { },
            toggleActivity: () => { }
        });
        playbackData.start();
        model.beginSeek();
        model.seek(.5);
        expect(playbackData.media.currentTime).toBe(90);
        model.endSeek();
        model.dispose();
        playbackData.playback.toggle();
        expect(model.getState().visible).toBe(true);
    });
    it('drives transport, scrub pause/resume/cancel, repeat cycle, mute, and external params', async() => {
        const playbackData = createChatAudioPlaybackFixture();
        model = createChatAudioModel({
            playbackController: playbackData.playback,
            openSource: () => { },
            toggleActivity: () => { }
        });
        playbackData.start();
        model.previous();
        model.next();
        expect(playbackData.calls).toMatchObject({previous: 1, next: 1});
        model.toggle();
        expect(model.getState().playIcon).toBe('pause');
        model.beginSeek();
        expect(playbackData.media.paused).toBe(true);
        model.seek(.25);
        model.cancelSeek();
        await Promise.resolve();
        expect(playbackData.media.currentTime).toBe(45);
        expect(playbackData.media.paused).toBe(false);
        model.toggleRepeat();
        expect(model.getState()).toMatchObject({repeatActive: true, repeatIcon: 'audio_repeat'});
        model.toggleRepeat();
        expect(model.getState()).toMatchObject({repeatActive: true, repeatIcon: 'audio_repeat_single'});
        model.toggleRepeat();
        expect(model.getState()).toMatchObject({repeatActive: false, repeatIcon: 'audio_repeat'});
        model.toggleMute();
        expect(model.getState().muted).toBe(true);
        playbackData.setPlaybackParams({playbackRate: 1.7, muted: false});
        expect(model.getState()).toMatchObject({playbackRate: 1.7, muted: false});
        model.changePlaybackRate(-1);
        expect(model.getState().playbackRate).toBe(1.5);
        model.stop();
        expect(playbackData.calls.stop).toBe(1);
    });
    it('keeps voice boost separate and reports loading and media errors', () => {
        const playbackData = createChatAudioPlaybackFixture({type: 'voice'});
        model = createChatAudioModel({
            playbackController: playbackData.playback,
            openSource: () => { },
            toggleActivity: () => { }
        });
        playbackData.start();
        expect(model.getState().volumeMax).toBe(2);
        model.setVolume(1.6);
        expect(playbackData.playback.getPlaybackParams().volume).toBe(1);
        expect(playbackData.playback.getPlaybackParams().boost).toBeCloseTo(.6);
        playbackData.setLoadState(HTMLMediaElement.HAVE_CURRENT_DATA);
        expect(model.getState().loading).toBe(true);
        playbackData.setLoadState(HTMLMediaElement.HAVE_ENOUGH_DATA);
        expect(model.getState().loading).toBe(false);
        playbackData.setLoadState(HTMLMediaElement.HAVE_NOTHING, {code: 3});
        expect(model.getState().error).toBe(true);
    });
});

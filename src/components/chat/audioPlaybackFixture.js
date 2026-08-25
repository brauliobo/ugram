import EventListenerBase from '@helpers/eventListenerBase';
export function createChatAudioPlaybackFixture(options = {}) {
    const events = new EventListenerBase();
    const media = document.createElement('audio');
    let paused = true;
    let currentTime = 0;
    let readyState = HTMLMediaElement.HAVE_ENOUGH_DATA;
    let mediaError = null;
    const calls = {previous: 0, next: 0, stop: 0, play: 0, pause: 0};
    Object.defineProperty(media, 'paused', { configurable: true, get: () => paused });
    Object.defineProperty(media, 'duration', { configurable: true, get: () => 180 });
    Object.defineProperty(media, 'currentTime', {
        configurable: true,
        get: () => currentTime,
        set: (value) => currentTime = value
    });
    Object.defineProperty(media, 'readyState', {configurable: true, get: () => readyState});
    Object.defineProperty(media, 'error', {configurable: true, get: () => mediaError});
    const params = {
        volume: 1,
        boost: 0,
        muted: false,
        playbackRate: 1,
        playbackRates: { voice: 1, video: 1, audio: 1 },
        loop: false,
        round: false
    };
    const detailsRef = {};
    const playback = {
        muted: false,
        playbackRate: 1,
        loop: false,
        round: false,
        addEventListener: events.addEventListener.bind(events),
        removeEventListener: events.removeEventListener.bind(events),
        getPlayingDetails: () => detailsRef.current,
        getPlaybackParams: () => (Object.assign(Object.assign({}, params), { muted: playback.muted, playbackRate: playback.playbackRate, loop: playback.loop, round: playback.round })),
        previous: () => calls.previous++,
        next: () => calls.next++,
        toggle: () => {
            if (paused) {
                calls.play++;
                paused = false;
                media.dispatchEvent(new Event('play'));
                events.dispatchEvent('play', detailsRef.current);
            }
            else {
                calls.pause++;
                paused = true;
                media.dispatchEvent(new Event('pause'));
                events.dispatchEvent('pause');
            }
        },
        stop: (_media, force) => {
            calls.stop++;
            paused = true;
            media.dispatchEvent(new Event('pause'));
            if (force) {
                events.dispatchEvent('stop');
            }
        },
        getGlobalSliderVolume: () => options.type === 'voice' ? params.volume + params.boost : params.volume,
        setGlobalSliderVolume: (value) => {
            if(options.type === 'voice') {
                params.volume = Math.min(value, 1);
                params.boost = Math.max(value - 1, 0);
            } else {
                params.volume = value;
            }
        }
    };
    detailsRef.current = {
        doc: {
            _: 'document',
            id: 'e2e-audio',
            type: options.type || 'audio',
            file_name: 'E2E track',
            duration: 180,
            attributes: [{ _: 'documentAttributeAudio', title: 'E2E track', performer: 'E2E artist' }]
        },
        message: {
            peerId: 10,
            mid: 20,
            fromId: 10,
            date: 1,
            pFlags: {}
        },
        media,
        isSavedMusic: false,
        isSlotted: false,
        playbackParams: playback.getPlaybackParams()
    };
    media.play = () => {
        paused = false;
        media.dispatchEvent(new Event('play'));
        return Promise.resolve();
    };
    media.pause = () => {
        paused = true;
        media.dispatchEvent(new Event('pause'));
    };
    return {
        playback,
        media,
        calls,
        start() {
            events.dispatchEvent('play', detailsRef.current);
        },
        setCurrentTime(value) {
            currentTime = value;
            media.dispatchEvent(new Event('timeupdate'));
        },
        setPlaybackParams(patch) {
            Object.assign(params, patch);
            Object.keys(patch).forEach((key) => {
                if(key in playback) playback[key] = patch[key];
            });
            events.dispatchEvent('playbackParams', playback.getPlaybackParams());
        },
        setLoadState(nextReadyState, error = null) {
            readyState = nextReadyState;
            mediaError = error;
            media.dispatchEvent(new Event(error ? 'error' : nextReadyState < HTMLMediaElement.HAVE_FUTURE_DATA ? 'waiting' : 'canplay'));
        }
    };
}

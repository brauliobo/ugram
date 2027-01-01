import PeerTitle from '@components/peerTitle';
import { formatFullSentTime } from '@helpers/date';
import clamp from '@helpers/number/clamp';
import safePlay from '@helpers/dom/safePlay';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import toHHMMSS from '@helpers/string/toHHMMSS';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import backend from '@backend';
import {
    getAdjacentPlaybackSpeed,
    normalizePlaybackSpeed,
    PLAYBACK_SPEED_DEFAULT,
    PLAYBACK_SPEED_MAX,
    PLAYBACK_SPEED_MIN
} from '@components/playbackSpeedPolicy';
const emptyState = {
    visible: false,
    titleHtml: '',
    subtitleHtml: '',
    timeText: toHHMMSS(0, true),
    progress: 0,
    duration: 0,
    playIcon: 'play',
    repeatIcon: 'audio_repeat',
    repeatActive: false,
    shuffleActive: false,
    reverseActive: false,
    playlistOpen: false,
    playlistTracks: [],
    isMusic: false,
    playbackRate: PLAYBACK_SPEED_DEFAULT,
    playbackRateActive: false,
    volume: 1,
    volumeMax: 1,
    muted: false,
    previousDisabled: true,
    nextDisabled: true,
    nextActive: true,
    repeatHidden: true,
    loading: false,
    error: false
};
function serializeContent(content) {
    if (typeof content === 'string') {
        return content;
    }
    const container = document.createElement('span');
    container.append(content.cloneNode(true));
    return container.innerHTML;
}
function getDocumentAudioAttribute(doc) {
    return backend.model.media.audioAttribute(doc);
}
function getDuration(media, doc) {
    return Number.isFinite(media.duration) && media.duration > 0 ? media.duration : doc.duration || 0;
}
function getSourceKey(source) {
    return source && `${source.peerId}:${source.mid}:${source.savedMusicDocId || ''}`;
}
export function createChatAudioModel(options) {
    const playbackController = options.playbackController;
    let state = Object.assign({}, emptyState);
    let disposed = false;
    let media;
    let mediaDuration = 0;
    let seekWasPlaying = false;
    let sourceKey = '';
    const listeners = new Set();
    const update = (patch) => {
        if (disposed) {
            return;
        }
        state = Object.assign(Object.assign({}, state), patch);
        listeners.forEach((listener) => listener(state));
    };
    const updateMediaState = () => {
        if (!media) {
            return;
        }
        const currentTime = Number.isFinite(media.currentTime) ? media.currentTime : 0;
        const duration = mediaDuration || 0;
        update({
            timeText: toHHMMSS(currentTime, true),
            progress: duration ? clamp(currentTime / duration, 0, 1) : 0
        });
    };
    const onMediaPlay = () => {
        if (!media) {
            return;
        }
        update({ playIcon: media.paused ? 'play' : 'pause' });
        updateMediaState();
    };
    const onMediaPause = () => {
        update({ playIcon: 'play' });
        updateMediaState();
    };
    const onMediaEnded = () => {
        update({ playIcon: 'play' });
        updateMediaState();
    };
    const updateLoadState = () => update({
        loading: media ? media.readyState < HTMLMediaElement.HAVE_FUTURE_DATA : false,
        error: !!(media === null || media === void 0 ? void 0 : media.error)
    });
    const detachMedia = () => {
        if (!media) {
            return;
        }
        media.removeEventListener('timeupdate', updateMediaState);
        media.removeEventListener('durationchange', updateMediaState);
        media.removeEventListener('loadedmetadata', updateMediaState);
        media.removeEventListener('play', onMediaPlay);
        media.removeEventListener('pause', onMediaPause);
        media.removeEventListener('ended', onMediaEnded);
        media.removeEventListener('waiting', updateLoadState);
        media.removeEventListener('canplay', updateLoadState);
        media.removeEventListener('error', updateLoadState);
        media = undefined;
    };
    const attachMedia = (nextMedia, duration) => {
        detachMedia();
        media = nextMedia;
        mediaDuration = duration;
        media.addEventListener('timeupdate', updateMediaState);
        media.addEventListener('durationchange', updateMediaState);
        media.addEventListener('loadedmetadata', updateMediaState);
        media.addEventListener('play', onMediaPlay);
        media.addEventListener('pause', onMediaPause);
        media.addEventListener('ended', onMediaEnded);
        media.addEventListener('waiting', updateLoadState);
        media.addEventListener('canplay', updateLoadState);
        media.addEventListener('error', updateLoadState);
        updateMediaState();
        updateLoadState();
    };
    const readPlaylistTracks = () => {
        if(typeof playbackController.getPlaylistTracks === 'function') {
            return playbackController.getPlaylistTracks();
        }
        return [];
    };
    const updatePlaybackParams = (params) => {
        const playbackRate = params.playbackRate || PLAYBACK_SPEED_DEFAULT;
        update({
            playbackRate,
            playbackRateActive: playbackRate !== PLAYBACK_SPEED_DEFAULT,
            repeatIcon: params.loop ? 'audio_repeat_single' : 'audio_repeat',
            repeatActive: !!(params.loop || params.round),
            shuffleActive: !!params.shuffle,
            reverseActive: !!params.reverse,
            playlistTracks: readPlaylistTracks(),
            volume: playbackController.getGlobalSliderVolume(),
            muted: params.muted
        });
    };
    const onPlayingDetails = (details) => {
        var _a;
        if (!details) {
            return;
        }
        const { doc, message, media: nextMedia, playbackParams, isSavedMusic, isSlotted } = details;
        const isMusic = doc.type !== 'voice' && doc.type !== 'round';
        const source = {
            peerId: message.peerId,
            mid: backend.model.message.id(message),
            savedMusicDocId: isSavedMusic ? '' + doc.id : undefined
        };
        const nextSourceKey = getSourceKey(source);
        sourceKey = nextSourceKey;
        let titleHtml;
        let subtitleHtml;
        if (!isMusic) {
            const title = new PeerTitle({
                peerId: backend.model.message.senderPeerId(message),
                fromName: backend.model.message.fwdFromName(backend.model.message.forwardInfo(message))
            });
            titleHtml = title.element.outerHTML;
            void title.update().then(() => {
                if (!disposed && sourceKey === nextSourceKey) {
                    update({ titleHtml: title.element.outerHTML });
                }
            });
            subtitleHtml = serializeContent(formatFullSentTime(backend.model.message.date(message)));
        }
        else {
            const audioAttribute = getDocumentAudioAttribute(doc);
            titleHtml = serializeContent(wrapEmojiText((_a = audioAttribute === null || audioAttribute === void 0 ? void 0 : audioAttribute.title) !== null && _a !== void 0 ? _a : backend.model.media.documentName(doc)));
            subtitleHtml = serializeContent((audioAttribute === null || audioAttribute === void 0 ? void 0 : audioAttribute.performer) ?
                wrapEmojiText(audioAttribute.performer) :
                i18n('AudioUnknownArtist'));
        }
        mediaDuration = getDuration(nextMedia, doc);
        attachMedia(nextMedia, mediaDuration);
        updatePlaybackParams(playbackParams);
        update({
            visible: true,
            source,
            titleHtml,
            subtitleHtml,
            duration: mediaDuration,
            playIcon: nextMedia.paused ? 'play' : 'pause',
            volumeMax: isMusic ? 1 : 2,
            previousDisabled: !message.peerId,
            nextDisabled: !message.peerId,
            nextActive: !isSlotted,
            repeatHidden: !isMusic || isSlotted,
            isMusic,
            playlistTracks: readPlaylistTracks()
        });
        updateMediaState();
    };
    const onPlay = (details) => {
        options.toggleActivity(true);
        onPlayingDetails(details);
    };
    const onPause = () => {
        options.toggleActivity(false);
        update({playIcon: 'play', playlistTracks: readPlaylistTracks()});
    };
    const onStop = () => {
        options.toggleActivity(false);
        update({visible: false, playlistOpen: false, playlistTracks: []});
    };
    const onPlaylistChange = () => {
        update({playlistTracks: readPlaylistTracks()});
    };
    playbackController.addEventListener('play', onPlay);
    playbackController.addEventListener('pause', onPause);
    playbackController.addEventListener('stop', onStop);
    playbackController.addEventListener('playbackParams', updatePlaybackParams);
    playbackController.addEventListener('playlistChange', onPlaylistChange);
    const playingDetails = playbackController.getPlayingDetails();
    if (playingDetails) {
        onPlayingDetails(playingDetails);
        updatePlaybackParams(playingDetails.playbackParams);
    }
    else {
        updatePlaybackParams(playbackController.getPlaybackParams());
    }
    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener);
            listener(state);
            return () => listeners.delete(listener);
        },
        previous() {
            playbackController.previous();
        },
        next() {
            playbackController.next();
        },
        toggle() {
            playbackController.toggle();
        },
        stop() {
            playbackController.stop(undefined, true);
        },
        toggleRepeat() {
            const params = playbackController.getPlaybackParams();
            if (!params.round) {
                playbackController.round = true;
            }
            else if (params.loop) {
                playbackController.round = false;
                playbackController.loop = false;
            }
            else {
                playbackController.loop = !playbackController.loop;
            }
            updatePlaybackParams(playbackController.getPlaybackParams());
        },
        toggleShuffle() {
            playbackController.shuffle = !playbackController.shuffle;
            updatePlaybackParams(playbackController.getPlaybackParams());
        },
        toggleReverse() {
            playbackController.reverse = !playbackController.reverse;
            updatePlaybackParams(playbackController.getPlaybackParams());
        },
        getPlaylistTracks() {
            return readPlaylistTracks();
        },
        playTrackByIndex(idx) {
            if(typeof playbackController.playTrackByIndex !== 'function') {
                return undefined;
            }
            const result = playbackController.playTrackByIndex(idx);
            update({playlistTracks: readPlaylistTracks()});
            return result;
        },
        togglePlaylist(force) {
            const next = force === undefined ? !state.playlistOpen : !!force;
            if(state.playlistOpen === next) {
                return;
            }
            update({
                playlistOpen: next,
                playlistTracks: readPlaylistTracks()
            });
        },
        closePlaylist() {
            this.togglePlaylist(false);
        },
        setPlaybackRate(rate) {
            const normalized = normalizePlaybackSpeed(rate);
            if (rate < PLAYBACK_SPEED_MIN || rate > PLAYBACK_SPEED_MAX) {
                return;
            }
            playbackController.playbackRate = normalized;
            updatePlaybackParams(playbackController.getPlaybackParams());
        },
        changePlaybackRate(amount) {
            this.setPlaybackRate(getAdjacentPlaybackSpeed(state.playbackRate, amount));
        },
        toggleMute() {
            playbackController.muted = !playbackController.muted;
            updatePlaybackParams(playbackController.getPlaybackParams());
        },
        setVolume(volume) {
            playbackController.muted = false;
            playbackController.setGlobalSliderVolume(clamp(volume, 0, state.volumeMax));
            updatePlaybackParams(playbackController.getPlaybackParams());
        },
        beginSeek() {
            if (!media) {
                return;
            }
            seekWasPlaying = !media.paused;
            if (seekWasPlaying) {
                media.pause();
            }
        },
        seek(progress) {
            if (!media || !mediaDuration) {
                return;
            }
            setCurrentTime(media, clamp(progress, 0, 1) * mediaDuration);
            updateMediaState();
        },
        endSeek() {
            if (seekWasPlaying && media) {
                safePlay(media);
            }
            seekWasPlaying = false;
        },
        cancelSeek() {
            this.endSeek();
        },
        openSource() {
            if (state.source) {
                options.openSource(state.source);
            }
        },
        dispose() {
            if (disposed) {
                return;
            }
            disposed = true;
            playbackController.removeEventListener('play', onPlay);
            playbackController.removeEventListener('pause', onPause);
            playbackController.removeEventListener('stop', onStop);
            playbackController.removeEventListener('playbackParams', updatePlaybackParams);
            playbackController.removeEventListener('playlistChange', onPlaylistChange);
            detachMedia();
            listeners.clear();
        }
    };
}

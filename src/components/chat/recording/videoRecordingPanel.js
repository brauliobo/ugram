import {reactive} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import VideoRecordingPanel from '@/vue/chat/VideoRecordingPanel.vue';
export function createVideoRecordingPanelModel() {
    const state = reactive({
        mode: undefined,
        playing: false,
        progress: 0
    });
    return {
        state,
        setMode(mode) {
            state.mode = mode;
            if(mode === 'recording')
                state.playing = false;
        },
        getMode: () => state.mode,
        reset() {
            state.mode = undefined;
            state.playing = false;
            state.progress = 0;
        },
        setPlaying: (isPlaying) => state.playing = isPlaying,
        getIsPlaying: () => state.playing,
        setProgress: (progress) => state.progress = progress
    };
}
export function createVideoRecordingPanel() {
    const model = createVideoRecordingPanelModel();
    const host = document.createElement('div');
    const mountHandle = mountVueRegion({
        component: VideoRecordingPanel,
        target: host,
        props: {state: model.state},
        mode: VueRegionMode.PURE_VAPOR
    });
    const element = host.firstElementChild;
    const previewVideo = element.querySelector('.video-recording-preview');
    previewVideo.muted = true;
    previewVideo.autoplay = true;
    previewVideo.playsInline = true;
    let liveToken = 0;
    let clearVideoTimer;
    const clearVideoReleaseTimer = () => {
        if(clearVideoTimer !== undefined) {
            window.clearTimeout(clearVideoTimer);
            clearVideoTimer = undefined;
        }
    };
    const setMode = (mode) => {
        clearVideoReleaseTimer();
        model.setMode(mode);
    };
    const releasePreview = () => {
        previewVideo.srcObject = null;
        if(previewVideo.src) {
            previewVideo.removeAttribute('src');
            try {
                previewVideo.load();
            }
            catch(e) { }
        }
    };
    const startLivePreview = (stream) => {
        clearVideoReleaseTimer();
        const token = ++liveToken;
        previewVideo.srcObject = stream;
        previewVideo.muted = true;
        previewVideo.play().catch(() => { });
        let safety;
        const reveal = () => {
            if(safety !== undefined) {
                window.clearTimeout(safety);
                safety = undefined;
            }
            if(liveToken !== token)
                return;
            setMode('recording');
        };
        const rvfc = previewVideo;
        if(typeof rvfc.requestVideoFrameCallback === 'function') {
            rvfc.requestVideoFrameCallback(() => reveal());
        }
        else {
            previewVideo.addEventListener('loadeddata', reveal, {once: true});
        }
        safety = window.setTimeout(reveal, 800);
    };
    const reset = () => {
        ++liveToken;
        model.reset();
        clearVideoReleaseTimer();
        clearVideoTimer = window.setTimeout(() => {
            clearVideoTimer = undefined;
            releasePreview();
        }, 250);
    };
    return {
        element,
        get previewVideo() {
            return previewVideo;
        },
        setMode,
        getMode: model.getMode,
        startLivePreview,
        reset,
        setPlaying: model.setPlaying,
        getIsPlaying: model.getIsPlaying,
        setProgress: model.setProgress,
        destroy: () => {
            ++liveToken;
            clearVideoReleaseTimer();
            releasePreview();
            mountHandle.unmount();
            element.remove();
            host.remove();
        }
    };
}

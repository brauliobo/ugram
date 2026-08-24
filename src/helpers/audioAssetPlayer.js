import safePlay from '@helpers/dom/safePlay';
import { getOverlayRoot } from '@helpers/appWindow';
import deepEqual from '@helpers/object/deepEqual';
import tsNow from '@helpers/tsNow';
const ASSETS_PATH = 'assets/audio/';
export default class AudioAssetPlayer {
    constructor(assets) {
        this.assets = assets;
        this.tempId = 0;
        if (!AudioAssetPlayer.container) {
            AudioAssetPlayer.container = document.createElement('div');
            AudioAssetPlayer.container.id = 'audio-asset-player';
            getOverlayRoot().append(AudioAssetPlayer.container);
        }
    }
    play(options) {
        var _a, _b;
        ++this.tempId;
        this.assetName = options.name;
        this.lastOptions = options;
        try {
            const audio = this.createAudio();
            audio.autoplay = true;
            audio.src = ASSETS_PATH + this.assets[options.name];
            audio.loop = (_a = options.loop) !== null && _a !== void 0 ? _a : false;
            audio.volume = (_b = options.volume) !== null && _b !== void 0 ? _b : 1;
            audio.setAttribute('name', options.name);
            AudioAssetPlayer.container.append(audio);
            safePlay(audio);
        }
        catch (e) {
            console.error('playSound', name, e);
        }
    }
    playWithThrottle(options, throttle) {
        const now = tsNow();
        if (this.nextAt && now < this.nextAt && deepEqual(this.lastOptions, options)) {
            return;
        }
        this.nextAt = now + throttle;
        this.play(options);
    }
    playIfDifferent(options) {
        if (this.assetName !== options.name) {
            this.play(options);
        }
    }
    createAudio() {
        let { audio } = this;
        if (audio) {
            return audio;
        }
        audio = this.audio = new Audio();
        safePlay(audio);
        return audio;
    }
    stop() {
        if (!this.audio) {
            return;
        }
        this.audio.pause();
    }
    cancelDelayedPlay() {
        ++this.tempId;
    }
    playWithTimeout(options, timeout) {
        // timeout = 0;
        const tempId = ++this.tempId;
        setTimeout(() => {
            if (this.tempId !== tempId) {
                return;
            }
            this.play(options);
        }, timeout);
    }
}

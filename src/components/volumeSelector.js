import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import safeAssign from '@helpers/object/safeAssign';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import { replaceButtonIcon } from '@components/button';
import RangeSelector from '@components/rangeSelector';
const className = 'player-volume';
class VolumeSelector extends RangeSelector {
    constructor(options) {
        var _a;
        super({
            step: 0.01,
            min: 0,
            max: (_a = options.maxVolume) !== null && _a !== void 0 ? _a : 1,
            vertical: options.vertical
        }, 1);
        this.setVolume = ({ volume, muted, eventType }) => {
            var _a;
            let iconIndex;
            if (!volume || muted) {
                iconIndex = 0;
            }
            else if (volume > .5) {
                iconIndex = 3;
            }
            else if (volume > 0 && volume < .25) {
                iconIndex = 1;
            }
            else {
                iconIndex = 2;
            }
            const newIcon = replaceButtonIcon(this.btn, VolumeSelector.ICONS[iconIndex]);
            newIcon.classList.add(className + '__icon');
            if (this.media) {
                // HTMLMediaElement only accepts [0, 1]; the master volume is already clamped, but a
                // boosted voice value (or a stale persisted >1) must never reach the element directly.
                this.media.volume = Math.min(volume, 1);
                this.media.muted = muted;
            }
            if (!this.mousedown) {
                this.setProgress(muted ? 0 : volume);
            }
            eventType && ((_a = this.onVolumeChange) === null || _a === void 0 ? void 0 : _a.call(this, eventType));
        };
        this.setGlobalVolume = (eventType) => {
            const volume = this.readGlobalVolume();
            const muted = appMediaPlaybackController.muted;
            return this.setVolume({ volume, muted, eventType });
        };
        this.setMaxVolume = (max) => {
            if (this.max === max)
                return;
            this.max = max;
            this.seek.max = '' + max;
            this.setFilled(+this.seek.value);
        };
        safeAssign(this, options);
        this.setListeners();
        this.setHandlers({
            onScrub: (_value) => {
                const value = Math.max(Math.min(_value, this.max), 0);
                if (this.useGlobalVolume) {
                    this.modifyGlobal(() => {
                        appMediaPlaybackController.muted = false;
                        this.writeGlobalVolume(value);
                    });
                }
                this.setVolume({ volume: value, muted: false, eventType: 'click' });
            }
            /* onMouseUp: (e) => {
              cancelEvent(e.event);
            } */
        });
        const btn = this.btn = document.createElement('div');
        btn.classList.add('btn-icon', className);
        attachClickEvent(btn, (e) => {
            if(!findUpClassName(e.target, className + '__icon') && e.target !== this.btn) {
                return;
            }
            this.onMuteClick(e);
        }, {listenerSetter: this.listenerSetter, ignoreMove: true});
        if (this.useGlobalVolume) {
            this.listenerSetter.add(appMediaPlaybackController)('playbackParams', (params) => {
                if (this.ignoreGlobalEvents) {
                    return;
                }
                this.setVolume({ volume: this.readGlobalVolume(), muted: params.muted, eventType: 'global' });
            });
            if (this.useGlobalVolume === 'no-init') {
                this.setVolume({ volume: this.readGlobalVolume(), muted: this.media.muted });
            }
            else {
                this.setGlobalVolume();
            }
        }
        else if (this.media) {
            this.setVolume({ volume: this.media.volume, muted: this.media.muted });
        }
        btn.append(this.container);
    }
    removeListeners() {
        super.removeListeners();
        this.onVolumeChange = undefined;
    }
    modifyGlobal(callback) {
        this.ignoreGlobalEvents = true;
        callback();
        this.ignoreGlobalEvents = false;
    }
    onMuteClick(e) {
        var _a;
        e && cancelEvent(e);
        const globalMuted = appMediaPlaybackController.muted;
        const { volume, muted } = (_a = this.media) !== null && _a !== void 0 ? _a : {};
        if (this.useGlobalVolume) {
            this.modifyGlobal(() => {
                appMediaPlaybackController.muted = !globalMuted;
            });
        }
        this.setVolume({
            volume: volume !== null && volume !== void 0 ? volume : this.readGlobalVolume(),
            muted: !(muted !== null && muted !== void 0 ? muted : globalMuted),
            eventType: 'click'
        });
    }
    /**
     * Read the global volume this selector tracks. A selector bound to a concrete media
     * element (the video player) always follows the shared master `volume`. The global-only
     * selector (pinned audio plate) follows the playing media: for voice that's `volume +
     * boost` (its 0–200% range), so the boost shows on the slider without leaking elsewhere.
     */
    readGlobalVolume() {
        return this.media ? appMediaPlaybackController.volume : appMediaPlaybackController.getGlobalSliderVolume();
    }
    /**
     * Write a slider value back to the controller. With a local media element it sets the
     * shared master directly; the global-only selector routes through the controller, which
     * splits a voice value into shared master (0–100%) + voice-only boost (100–200%).
     */
    writeGlobalVolume(value) {
        if (this.media) {
            appMediaPlaybackController.volume = value;
        }
        else {
            appMediaPlaybackController.setGlobalSliderVolume(value);
        }
    }
}
VolumeSelector.ICONS = ['volume_off', 'volume_mute', 'volume_down', 'volume_up'];
export default VolumeSelector;

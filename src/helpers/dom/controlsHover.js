import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import EventListenerBase from '@helpers/eventListenerBase';
import safeAssign from '@helpers/object/safeAssign';
import findUpClassName from '@helpers/dom/findUpClassName';
export default class ControlsHover extends EventListenerBase {
    constructor() {
        super(false);
        this.hideControls = (setHideTimeout = false) => {
            if (setHideTimeout) {
                if (!this.hideControlsTimeout) {
                    this.hideControlsTimeout = window.setTimeout(this.hideControls, 3e3);
                }
                return;
            }
            clearTimeout(this.hideControlsTimeout);
            this.hideControlsTimeout = 0;
            const isShown = this.element.classList.contains('show-controls');
            if (this.controlsLocked !== false) {
                if ((this.canHideControls ? !this.canHideControls() : false) || !isShown || this.controlsLocked) {
                    return;
                }
            }
            else if (!isShown) {
                return;
            }
            this.dispatchEvent('toggleControls', false);
            this.element.classList.remove('show-controls');
        };
        this.showControls = (setHideTimeout = true) => {
            var _a, _b;
            if (!((_b = (_a = this.canShowControls) === null || _a === void 0 ? void 0 : _a.call(this)) !== null && _b !== void 0 ? _b : true))
                return;
            if (this.hideControlsTimeout) {
                clearTimeout(this.hideControlsTimeout);
                this.hideControlsTimeout = 0;
            }
            else if (!this.element.classList.contains('show-controls') && this.controlsLocked !== false) {
                this.dispatchEvent('toggleControls', true);
                this.element.classList.add('show-controls');
            }
            if (!setHideTimeout || this.controlsLocked) {
                return;
            }
            this.hideControlsTimeout = window.setTimeout(this.hideControls, 3e3);
        };
        this.toggleControls = (show) => {
            const isShown = this.element.classList.contains('show-controls');
            if (show === undefined) {
                if (isShown)
                    this.hideControls();
                else
                    this.showControls();
            }
            else if (show === isShown)
                return;
            else if (show === false)
                this.hideControls();
            else
                this.showControls();
        };
        this.hideControlsTimeout = 0;
    }
    setup(options) {
        safeAssign(this, options);
        const { listenerSetter, element } = this;
        if (IS_TOUCH_SUPPORTED) {
            listenerSetter.add(element)('click', (e) => {
                if (this.ignoreClickClassName && findUpClassName(e.target, this.ignoreClickClassName)) {
                    return;
                }
                this.toggleControls();
            });
            /* listenerSetter.add(player)('touchstart', () => {
              showControls(false);
            });
      
            listenerSetter.add(player)('touchend', () => {
              if(player.classList.contains('is-playing')) {
                showControls();
              }
            }); */
        }
        else {
            listenerSetter.add(element)('mousemove', () => {
                this.showControls();
            });
            listenerSetter.add(element)('mouseenter', () => {
                this.showControls(false);
            });
            listenerSetter.add(element)('mouseleave', (e) => {
                // Leaving onto floating chrome (caption / topbar) must not start the hide —
                // those elements live outside the player, so hiding here would yank them from
                // under the cursor and bounce mouseenter↔mouseleave forever.
                const showOnLeaveClassNames = Array.isArray(this.showOnLeaveToClassName) ? this.showOnLeaveToClassName : [this.showOnLeaveToClassName];
                if (e.relatedTarget && showOnLeaveClassNames.some((className) => className && findUpClassName(e.relatedTarget, className))) {
                    this.showControls(false);
                    return;
                }
                this.hideControls();
            });
        }
    }
    lockControls(visible) {
        if (this.controlsLocked === visible) {
            return;
        }
        this.controlsLocked = visible;
        this.element.classList.toggle('disable-hover', visible === false);
        this.toggleControls(visible);
    }
}

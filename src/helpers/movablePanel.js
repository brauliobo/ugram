var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var _MovablePanel_movable;
import MovableElement from '@components/movableElement';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import mediaSizes, { ScreenSize } from '@helpers/mediaSizes';
import safeAssign from '@helpers/object/safeAssign';
class MovablePanel {
    constructor(options) {
        _MovablePanel_movable.set(this, void 0);
        safeAssign(this, options);
        this.toggleMovable(!IS_TOUCH_SUPPORTED);
        this.listenerSetter.add(mediaSizes)('changeScreen', (from, to) => {
            if (to === ScreenSize.mobile || from === ScreenSize.mobile) {
                this.toggleMovable(!IS_TOUCH_SUPPORTED);
            }
        });
    }
    destroy() {
        const movable = this.movable;
        if (movable) {
            movable.destroy();
        }
    }
    get movable() {
        return __classPrivateFieldGet(this, _MovablePanel_movable, "f");
    }
    get state() {
        return this.movable ? this.movable.state : this.previousState;
    }
    set state(state) {
        this.previousState = state;
    }
    toggleMovable(enabled) {
        let { movable } = this;
        if (enabled) {
            if (movable) {
                return;
            }
            movable = __classPrivateFieldSet(this, _MovablePanel_movable, new MovableElement(this.movableOptions), "f");
            movable.state = this.previousState;
            if (this.previousState.top === undefined) {
                movable.setPositionToCenter();
            }
            if (this.onResize) {
                this.listenerSetter.add(movable)('resize', this.onResize);
            }
        }
        else {
            if (!movable) {
                return;
            }
            this.previousState = movable.state;
            movable.destroyElements();
            movable.destroy();
            __classPrivateFieldSet(this, _MovablePanel_movable, undefined, "f");
        }
    }
}
_MovablePanel_movable = new WeakMap();
export default MovablePanel;

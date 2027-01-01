import {useAppSettings} from '@stores/appSettings';
import { MOUNT_CLASS_TO } from '@config/debug';
import isInDOM from '@helpers/dom/isInDOM';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import forEachReverse from '@helpers/array/forEachReverse';
import idleController from '@helpers/idleController';
import {canPlayVideoNow} from '@helpers/idleSuspension';
import { fastRaf } from '@helpers/schedulers';
import safePlay, {pauseMedia} from '@helpers/dom/safePlay';
import { getAppWindow, onAppWindowChange } from '@helpers/appWindow';
;
;
export class AnimationIntersector {
    constructor() {
        this.onObserve = (entries) => {
            // if(rootScope.idle.isIDLE) return;
            for (const entry of entries) {
                const target = entry.target;
                const items = this.byElement.get(target);
                if (!items) {
                    continue;
                }
                // Same semantics as the previous byGroups scan: act on the first item whose group is not
                // intersection-locked, then stop (the old loop `break`ed after the first match).
                const animation = items.find((p) => !this.intersectionLockedGroups[p.group]);
                if (animation) {
                    if (entry.isIntersecting) {
                        this.visible.add(animation);
                        this.checkAnimation(animation, false);
                        /* if(animation instanceof HTMLVideoElement && animation.dataset.src) {
                          animation.src = animation.dataset.src;
                          animation.load();
                        } */
                    }
                    else {
                        this.visible.delete(animation);
                        this.checkAnimation(animation, true);
                        const _animation = animation.animation;
                        if (animation.type === 'lottie' &&
                            _animation.paused
                        /*  && animation.cachingDelta === 2 */
                        ) {
                            // console.warn('will clear cache', player);
                            _animation.clearCacheWhenSafe();
                        } /*  else if(animation instanceof HTMLVideoElement && animation.src) {
                          animation.dataset.src = animation.src;
                          animation.src = '';
                          animation.load();
                        } */
                    }
                }
            }
        };
        this.createObserver();
        this.visible = new Set();
        this.overrideIdleGroups = new Set();
        this.byGroups = {};
        this.byPlayer = new Map();
        this.byElement = new Map();
        this.lockedGroups = {};
        this.onlyOnePlayableGroup = '';
        this.intersectionLockedGroups = {};
        this.videosLocked = false;
        // An IntersectionObserver's implicit root is the viewport of the realm that constructed it. When
        // the client pops into a Document PiP window the whole app DOM (incl. every observed sticker / gif
        // / media-spoiler canvas) moves there, so a main-realm observer reports them all as off-screen and
        // pauses them — most visibly, media spoilers (worker-rendered) freeze blank because they never get
        // a `play`. Rebuild the observer against the active window and re-observe everything on every
        // pop-in/out. When the app window never changes (no PiP) this never fires.
        onAppWindowChange(() => {
            this.observer.disconnect();
            this.createObserver();
            for (const group in this.byGroups) {
                for (const item of this.byGroups[group]) {
                    this.observer.observe(item.el);
                }
            }
        });
        idleController.addEventListener('change', (idle) => {
            this.checkAnimations2(idle);
        });
    }
    createObserver() {
        // Active window's constructor → its viewport is the observer's implicit root (see onAppWindowChange).
        const IO = getAppWindow().IntersectionObserver;
        this.observer = new IO(this.onObserve);
    }
    toggleMediaPause(paused) {
        if (paused) {
            if (this.videosLocked) {
                this.videosLocked = false;
                this.checkAnimations2();
            }
        }
        else {
            this.videosLocked = true;
            this.checkAnimations2();
        }
    }
    // Pause (or resume) every registered video whose observed element is inside
    // `element`, and lock/unlock it so the IntersectionObserver can't flip the
    // state back while it's meant to stay paused. The right sidebar is hidden with
    // a transform — the column stays mounted and the observer keeps reporting its
    // contents as "visible" (it only re-reads on the initial observe, not on an
    // ancestor transform), so off-screen detection alone never stops avatar videos
    // animating inside the closed panel. Driven by 'right_sidebar_toggle'.
    toggleVideosUnder(element, paused) {
        if (!element) {
            return;
        }
        this.byPlayer.forEach((item) => {
            if (item.type !== 'video' || !element.contains(item.el)) {
                return;
            }
            this.toggleItemLock(item, paused);
            if (paused) {
                pauseMedia(item.animation);
            }
            else {
                this.checkAnimation(item);
            }
        });
    }
    setOverrideIdleGroup(group, override) {
        if (override)
            this.overrideIdleGroups.add(group);
        else
            this.overrideIdleGroups.delete(group);
    }
    getAnimations(element) {
        const items = this.byElement.get(element);
        // Copy to preserve the previous contract (a fresh array each call, safe for callers to keep).
        return items ? items.slice() : [];
    }
    removeAnimation(player) {
        const { el, animation } = player;
        if (player.controlled !== true && player.type !== 'video') {
            animation.remove();
        }
        else if (player.type === 'video' && animation && !animation.paused) {
            pauseMedia(animation);
        }
        const group = this.byGroups[player.group];
        if (group) {
            indexOfAndSplice(group, player);
            if (!group.length) {
                delete this.byGroups[player.group];
            }
        }
        const elementItems = this.byElement.get(el);
        if (elementItems) {
            indexOfAndSplice(elementItems, player);
            if (!elementItems.length) {
                this.byElement.delete(el);
            }
        }
        this.observer.unobserve(el);
        this.visible.delete(player);
        this.byPlayer.delete(animation);
    }
    removeAnimationByPlayer(player) {
        const item = this.byPlayer.get(player);
        if (item) {
            this.removeAnimation(item);
        }
    }
    isVisible(animation) {
        const item = this.byPlayer.get(animation);
        return !!item && this.visible.has(item);
    }
    addAnimation(options) {
        var _a;
        var _b, _c;
        const { animation, group = '', observeElement, controlled, liteModeKey, type, locked } = options;
        if (group === 'none' || this.byPlayer.has(animation)) {
            return;
        }
        const item = {
            el: observeElement,
            animation: animation,
            group,
            controlled,
            liteModeKey,
            type,
            locked
        };
        if (controlled && typeof (controlled) !== 'boolean') {
            controlled.onClean(() => {
                this.removeAnimationByPlayer(animation);
            });
        }
        if (item.type === 'lottie') {
            const [appSettings] = useAppSettings();
            if (appSettings?.stickers && !appSettings.stickers.loop && animation.loop) {
                animation.loop = appSettings.stickers.loop;
            }
        }
        ((_a = (_b = this.byGroups)[_c = group]) !== null && _a !== void 0 ? _a : (_b[_c] = [])).push(item);
        let elementItems = this.byElement.get(item.el);
        if (!elementItems) {
            this.byElement.set(item.el, elementItems = []);
        }
        elementItems.push(item);
        this.observer.observe(item.el);
        this.byPlayer.set(animation, item);
    }
    checkAnimations(blurred, group, destroy, imitateIntersection, exceptGroup) {
        // if(rootScope.idle.isIDLE) return;
        if (group !== undefined && !this.byGroups[group]) {
            // console.warn('no animation group:', group);
            return;
        }
        const groups = group !== undefined /* && false */ ? [group] : Object.keys(this.byGroups);
        for (const group of groups) {
            if (group === exceptGroup) {
                continue;
            }
            if (imitateIntersection && !blurred && this.intersectionLockedGroups[group]) {
                continue;
            }
            const animations = this.byGroups[group];
            forEachReverse(animations, (animation) => {
                this.checkAnimation(animation, blurred, destroy);
            });
        }
    }
    checkAnimations2(blurred, exceptGroup) {
        this.checkAnimations(blurred, undefined, undefined, true, exceptGroup);
    }
    checkAnimation(player, blurred, destroy) {
        const { el, animation, group, locked } = player;
        if (destroy) {
            this.removeAnimation(player);
            return;
        }
        if (locked) {
            return;
        }
        // return;
        if (!this.lockedGroups[group] && !isInDOM(el)) {
            if (!player.controlled) {
                this.removeAnimation(player);
            }
            else if (animation && !animation.paused) {
                pauseMedia(animation);
            }
            return;
        }
        if (blurred ||
            (this.onlyOnePlayableGroup && this.onlyOnePlayableGroup !== group) ||
            (player.type === 'video' && (this.videosLocked || !canPlayVideoNow(animation)))) {
            if (!animation.paused) {
                // console.warn('pause animation:', animation);
                pauseMedia(animation);
            }
        }
        else if (animation.paused &&
            this.visible.has(player) &&
            animation.autoplay &&
            (!this.onlyOnePlayableGroup || this.onlyOnePlayableGroup === group) &&
            (player.type !== 'video' || canPlayVideoNow(animation)) &&
            (!idleController.isIdle || this.overrideIdleGroups.has(player.group))) {
            // console.warn('play animation:', animation);
            safePlay(animation);
        }
    }
    getOnlyOnePlayableGroup() {
        return this.onlyOnePlayableGroup;
    }
    setOnlyOnePlayableGroup(group = '') {
        this.onlyOnePlayableGroup = group;
    }
    lockGroup(group) {
        this.lockedGroups[group] = true;
    }
    unlockGroup(group) {
        delete this.lockedGroups[group];
        this.checkAnimations(undefined, group);
    }
    destroyGroup(group) {
        if (!group) {
            return;
        }
        delete this.lockedGroups[group];
        delete this.intersectionLockedGroups[group];
        this.overrideIdleGroups.delete(group);
        this.checkAnimations(true, group, true);
    }
    refreshGroup(group) {
        const animations = this.byGroups[group];
        if (!(animations === null || animations === void 0 ? void 0 : animations.length)) {
            return;
        }
        animations.forEach((animation) => {
            this.observer.unobserve(animation.el);
        });
        fastRaf(() => {
            animations.forEach((animation) => {
                this.observer.observe(animation.el);
            });
        });
    }
    lockIntersectionGroup(group) {
        this.intersectionLockedGroups[group] = true;
    }
    unlockIntersectionGroup(group) {
        delete this.intersectionLockedGroups[group];
        this.refreshGroup(group);
    }
    toggleIntersectionGroup(group, lock) {
        if (lock)
            this.lockIntersectionGroup(group);
        else
            this.unlockIntersectionGroup(group);
    }
    setAutoplay(play, liteModeKey) {
        const [appSettings] = useAppSettings();
        let changed = false;
        this.byPlayer.forEach((animationItem, animation) => {
            var _a;
            if (animationItem.liteModeKey === liteModeKey) {
                changed = true;
                animation.autoplay = play ? animation._autoplay : false;
                animation.loop = play ? appSettings.stickers.loop && animation._loop : false;
                (_a = animation.onPlaybackParamsMutated) === null || _a === void 0 ? void 0 : _a.call(animation);
            }
        });
        return changed;
    }
    setLoop(loop) {
        let changed = false;
        this.byPlayer.forEach((animationItem, animation) => {
            var _a;
            if (animation._loop &&
                animation.loop !== loop &&
                (animationItem.type === 'lottie' || animationItem.type === 'video')) {
                changed = true;
                animation.loop = loop;
                // if(animation._autoplay && animation.autoplay !== animation._autoplay) {
                animation.autoplay = animation._autoplay;
                // }
                (_a = animation.onPlaybackParamsMutated) === null || _a === void 0 ? void 0 : _a.call(animation);
            }
        });
        return changed;
    }
    toggleItemLock(animationItem, lock) {
        // const wasLocked = animationItem.locked;
        animationItem.locked = lock;
        // if(!!wasLocked !== lock) {
        //   this.checkAnimation(animationItem);
        // }
    }
}
const animationIntersector = new AnimationIntersector();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.animationIntersector = animationIntersector);
export default animationIntersector;

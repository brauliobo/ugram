import { isTouchDevice } from '@lib/tchart/utils';
export default class TDrag {
    constructor(opts) {
        this.onDragStart = (e) => {
            this.skipMoveEnd = true;
            clearTimeout(this.pointerTimeout);
            if (this.isTouch) {
                if (e.touches.length > 1)
                    return;
            }
            this.scroll = undefined;
            this.x = this.isTouch ? e.touches[0].pageX : e.pageX;
            this.y = this.isTouch ? e.touches[0].pageY : e.pageY;
            this.dX = 0;
            this.dY = 0;
            this.pageX = this.x;
            this.pageY = this.y;
            delete this.prevDx;
            delete this.prevDy;
            const cancelDrag = this.opts.onDragStart({
                pageX: this.x,
                pageY: this.y,
                isTouch: this.isTouch
            });
            if (cancelDrag)
                return;
            this.skipMoveEnd = false;
        };
        this.onDragMove = (e) => {
            if (this.skipMoveEnd)
                return;
            if (this.scroll === 'v') {
                return;
            }
            const x = this.isTouch ? e.touches[0].pageX : e.pageX;
            const y = this.isTouch ? e.touches[0].pageY : e.pageY;
            this.dX = x - this.x;
            this.dY = y - this.y;
            this.pageX = x;
            this.pageY = y;
            if (this.isTouch) {
                if (this.scroll === 'h') {
                    !this.opts.noPrevent && e.preventDefault();
                }
                else if (Math.abs(this.dX) > 5 || Math.abs(this.dY) > 5) {
                    this.scroll = Math.abs(this.dX) > Math.abs(this.dY) ? 'h' : 'v';
                }
            }
            if (this.prevDx !== this.dX || this.prevDy !== this.dY) {
                this.opts.onDragMove && this.opts.onDragMove({
                    canceled: this.scroll === 'v',
                    d: this.dX,
                    pageX: this.pageX,
                    pageY: this.pageY,
                    isTouch: this.isTouch
                });
                this.prevDx = this.dX;
                this.prevDy = this.dY;
            }
        };
        this.onDragEnd = (e) => {
            if (this.skipMoveEnd)
                return;
            this.skipMoveEnd = true;
            this.opts.onDragEnd && this.opts.onDragEnd({
                isTouch: this.isTouch,
                e: e
            });
        };
        this.opts = opts;
        this.isTouch = isTouchDevice();
        this.skipMoveEnd = true;
        const $global = opts.useElForMove ? opts.$el : window;
        this.$global = $global;
        this._startEvent = this.isTouch ? 'touchstart' : 'mousedown';
        this._moveEvent = this.isTouch ? 'touchmove' : 'mousemove';
        this._endEvent = this.isTouch ? 'touchend' : 'mouseup';
        opts.$el.addEventListener(this._startEvent, this.onDragStart, {
            passive: false
        });
        $global.addEventListener(this._moveEvent, this.onDragMove, {
            passive: false
        });
        $global.addEventListener(this._endEvent, this.onDragEnd, {
            passive: false
        });
    }
    destroy() {
        clearTimeout(this.pointerTimeout);
        this.opts.$el.removeEventListener(this._startEvent, this.onDragStart);
        this.$global.removeEventListener(this._moveEvent, this.onDragMove);
        this.$global.removeEventListener(this._endEvent, this.onDragEnd);
    }
}
